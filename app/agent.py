"""Claude research agent: native tool-use loop, streamed as events.

run_agent(...) is an async generator of plain-dict events, so the same code drives the
web UI (SSE), the CLI, and the e2e tests. Every run is persisted with its full trace.

Event types: run_started, thinking, text, tool_call, tool_result, turn, notice, final, error, run_finished
"""

from __future__ import annotations

import asyncio
import json
import os
import time
from typing import Any, AsyncIterator

import anthropic
from anthropic import AsyncAnthropic

from . import store
from .tools import TAVILY_TOOLS, TavilyTools, dumps, urls_in
from .workflows import workflow_prompt

DEFAULT_MODEL = os.getenv("AGENT_MODEL", "claude-fable-5-2")
DEFAULT_EFFORT = os.getenv("AGENT_EFFORT", "high")

SUBMIT_TOOL = {
    "name": "submit_answer",
    "description": (
        "Deliver the final grounded answer. Call exactly once, when research is done. "
        "Every claim must cite URLs you actually retrieved with tavily tools this run."
    ),
    "input_schema": {
        "type": "object",
        "properties": {
            "answer_markdown": {"type": "string", "description": "The answer for the user, markdown, with inline [n] or URL citations."},
            "key_findings": {
                "type": "array",
                "items": {
                    "type": "object",
                    "properties": {
                        "claim": {"type": "string"},
                        "source_urls": {"type": "array", "items": {"type": "string"}},
                        "confidence": {"type": "string", "enum": ["high", "medium", "low"]},
                        "verified_on_primary_source": {"type": "boolean"},
                    },
                    "required": ["claim", "source_urls", "confidence"],
                },
            },
            "open_questions": {"type": "array", "items": {"type": "string"}},
            "data": {"type": "object", "description": "Structured payload matching the requested output schema, if one was given."},
        },
        "required": ["answer_markdown", "key_findings"],
    },
}


def system_prompt(workflow: str, output_schema: dict | None) -> str:
    p = f"""Today is {time.strftime('%Y-%m-%d')}. You are a meticulous local-research agent with live web tools (Tavily).

How you work:
1. Plan briefly: state the sub-questions you need answered (1-4 short lines).
2. Search from several angles. Prefer primary sources: government (.gov), the organization's own site, official program pages, filings.
3. Follow up on what you discover: new names, programs or deadlines lead to new searches. Use tavily_map to find the right page on an official site.
4. Verify before you cite: tavily_extract the primary page for any date, amount, deadline, eligibility rule or contact. Snippets are leads, not proof.
5. If a tool errors or returns nothing useful, adjust the query or try another source. Never invent URLs or facts.
6. Distinguish what is verified, what is likely, and what is unknown. Flag stale info (check dates).
7. Finish by calling submit_answer once. Only cite URLs returned by your tools in this run.
Be efficient: run independent searches in parallel in one turn."""
    if output_schema:
        p += f"\n\nPut structured results in submit_answer.data matching this JSON Schema:\n{json.dumps(output_schema)}"
    return p + workflow_prompt(workflow)


def _block_to_dict(b: Any) -> dict:
    return b.model_dump(exclude_none=True) if hasattr(b, "model_dump") else b


async def run_agent(
    objective: str,
    context: str = "",
    *,
    workflow: str = "auto",
    model: str = DEFAULT_MODEL,
    effort: str = DEFAULT_EFFORT,
    max_turns: int = 14,
    output_schema: dict | None = None,
    persist: bool = True,
) -> AsyncIterator[dict]:
    run_id = store.new_id()
    started = time.time()
    client = AsyncAnthropic()
    tavily = TavilyTools()
    tools = TAVILY_TOOLS + [SUBMIT_TOOL]

    registry: dict[str, dict] = {}  # url -> {title, how: seen|read|listed, via}
    events: list[dict] = []
    stats = {"turns": 0, "tool_calls": {}, "input_tokens": 0, "output_tokens": 0}
    final: dict | None = None
    status = "running"

    def emit(ev: dict) -> dict:
        ev = {"t": round(time.time() - started, 2), **ev}
        if ev["type"] not in ("text", "thinking"):  # deltas are too chatty to persist
            events.append(ev)
        return ev

    user_text = objective if not context else f"{objective}\n\n<context>\n{context}\n</context>"
    messages: list[dict] = [{"role": "user", "content": user_text}]
    yield emit({"type": "run_started", "run_id": run_id, "model": model, "workflow": workflow, "objective": objective})

    try:
        for turn in range(max_turns):
            stats["turns"] = turn + 1
            yield emit({"type": "turn", "n": turn + 1})
            async with client.messages.stream(
                model=model,
                max_tokens=32000,
                system=system_prompt(workflow, output_schema),
                thinking={"type": "adaptive", "display": "summarized"},
                output_config={"effort": effort},
                tools=tools,
                cache_control={"type": "ephemeral"},  # auto-cache the growing prefix across turns
                messages=messages,
            ) as stream:
                async for ev in stream:
                    if ev.type == "text":
                        yield emit({"type": "text", "delta": ev.text})
                    elif ev.type == "thinking":
                        yield emit({"type": "thinking", "delta": ev.thinking})
                resp = await stream.get_final_message()

            stats["input_tokens"] += resp.usage.input_tokens
            stats["output_tokens"] += resp.usage.output_tokens
            stats["cache_read_tokens"] = stats.get("cache_read_tokens", 0) + (resp.usage.cache_read_input_tokens or 0)
            # Append content unchanged (preserves thinking blocks for the next turn).
            messages.append({"role": "assistant", "content": [_block_to_dict(b) for b in resp.content]})

            if resp.stop_reason == "refusal":
                yield emit({"type": "error", "message": f"Model refused: {getattr(resp.stop_details, 'category', None)}"})
                status = "refused"
                break

            calls = [b for b in resp.content if b.type == "tool_use"]
            if not calls:
                text = "".join(b.text for b in resp.content if b.type == "text").strip()
                final = {"answer_markdown": text, "key_findings": [], "note": "model ended without submit_answer"}
                break

            submit = next((c for c in calls if c.name == "submit_answer"), None)
            work = [c for c in calls if c.name != "submit_answer"]
            for c in work:
                stats["tool_calls"][c.name] = stats["tool_calls"].get(c.name, 0) + 1
                yield emit({"type": "tool_call", "id": c.id, "name": c.name, "input": c.input})

            results = await asyncio.gather(*(tavily.arun(c.name, c.input) for c in work))
            tool_results = []
            for c, (res, is_err) in zip(work, results):
                how = {"tavily_extract": "read", "tavily_crawl": "read", "tavily_research": "read",
                       "tavily_map": "listed"}.get(c.name, "seen")
                for s in urls_in(res):
                    prev = registry.get(s["url"])
                    rank = {"listed": 0, "seen": 1, "read": 2}
                    if not prev or rank[how] > rank[prev["how"]]:
                        registry[s["url"]] = {"url": s["url"], "title": s.get("title") or (prev or {}).get("title"), "how": how, "via": c.name}
                summary = {"count": len(res.get("results", []) or res.get("sources", []) or [])} if isinstance(res, dict) else {}
                yield emit({"type": "tool_result", "id": c.id, "name": c.name, "is_error": is_err,
                            "summary": summary, "urls": [s["url"] for s in urls_in(res)][:12],
                            "error": res.get("error") if is_err else None})
                tool_results.append({"type": "tool_result", "tool_use_id": c.id, "content": dumps(res), "is_error": is_err})

            if submit:
                final = dict(submit.input)
                if work:  # results must still be answered to keep history valid; we stop here anyway
                    pass
                break

            if turn == max_turns - 2:
                tool_results.append({"type": "text", "text": "Turn budget nearly exhausted: call submit_answer now with what you have, marking gaps as open questions."})
            messages.append({"role": "user", "content": tool_results})
        else:
            yield emit({"type": "notice", "message": f"hit max_turns={max_turns} without submit_answer"})

        if final:
            final["citation_check"] = _verify_citations(final, registry)
            yield emit({"type": "final", "result": final})
            status = "completed" if status == "running" else status
        elif status == "running":
            status = "incomplete"
    except anthropic.APIError as e:
        status = "error"
        yield emit({"type": "error", "message": f"{type(e).__name__}: {getattr(e, 'message', e)}"})
    except Exception as e:  # keep the stream well-formed for the UI
        status = "error"
        yield emit({"type": "error", "message": f"{type(e).__name__}: {e}"})

    stats["seconds"] = round(time.time() - started, 1)
    sources = sorted(registry.values(), key=lambda s: {"read": 0, "seen": 1, "listed": 2}[s["how"]])
    if persist:
        store.save_run({"id": run_id, "created_at": started, "objective": objective, "context": context,
                        "workflow": workflow, "model": model, "status": status,
                        "answer": (final or {}).get("answer_markdown"), "result": final,
                        "sources": sources, "events": events, "stats": stats})
    yield emit({"type": "run_finished", "run_id": run_id, "status": status, "stats": stats,
                "sources_read": sum(1 for s in sources if s["how"] == "read"), "sources_seen": len(sources)})


def _verify_citations(final: dict, registry: dict) -> dict:
    cited: set[str] = set()
    for f in final.get("key_findings", []) or []:
        cited.update(f.get("source_urls", []) or [])
    def norm(u: str) -> str:
        return u.rstrip("/").split("#")[0]
    reg = {norm(u): v for u, v in registry.items()}
    out = {"read": [], "seen_only": [], "not_retrieved": []}
    for u in sorted(cited):
        hit = reg.get(norm(u))
        key = "not_retrieved" if not hit else ("read" if hit["how"] == "read" else "seen_only")
        out[key].append(u)
    out["grounded_ratio"] = round((len(out["read"]) + len(out["seen_only"])) / len(cited), 2) if cited else None
    return out
