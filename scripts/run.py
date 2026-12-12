"""CLI for the agent: streams the same events the web UI gets, and saves an evidence log.

uv run python -m scripts.run "objective" [--workflow research] [--effort high] [--evidence evidence/x.jsonl]
"""

from __future__ import annotations

import argparse
import asyncio
import json
import sys
from pathlib import Path

from dotenv import find_dotenv, load_dotenv

load_dotenv(find_dotenv())

from app.agent import DEFAULT_EFFORT, DEFAULT_MODEL, run_agent  # noqa: E402


async def main(a) -> dict:
    out = open(a.evidence, "w") if a.evidence else None
    final: dict = {}
    async for ev in run_agent(a.objective, a.context, workflow=a.workflow, model=a.model, effort=a.effort, max_turns=a.max_turns):
        if out and ev["type"] not in ("text", "thinking"):
            out.write(json.dumps(ev, default=str) + "\n")
        t = ev["type"]
        if t == "text":
            sys.stdout.write(ev["delta"]); sys.stdout.flush()
        elif t == "tool_call":
            print(f"\n[{ev['t']}s] → {ev['name']} {json.dumps(ev['input'])[:220]}")
        elif t == "tool_result":
            print(f"[{ev['t']}s] ← {ev['name']} {'ERROR ' + str(ev['error']) if ev['is_error'] else ev['summary']} {ev['urls'][:3]}")
        elif t in ("error", "notice"):
            print(f"\n!! {ev['message']}")
        elif t == "final":
            final = ev["result"]
            print("\n\n===== ANSWER =====\n" + final.get("answer_markdown", ""))
            print("\n===== CITATION CHECK =====\n" + json.dumps(final.get("citation_check"), indent=1))
        elif t == "run_finished":
            print(f"\n===== {ev['status']} · run {ev['run_id']} · {ev['stats']} · read={ev['sources_read']} seen={ev['sources_seen']}")
            final["_run"] = ev
    if out:
        out.close()
    return final


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("objective")
    p.add_argument("--context", default="")
    p.add_argument("--workflow", default="auto")
    p.add_argument("--model", default=DEFAULT_MODEL)
    p.add_argument("--effort", default=DEFAULT_EFFORT)
    p.add_argument("--max-turns", type=int, default=14)
    p.add_argument("--evidence")
    a = p.parse_args()
    if a.evidence:
        Path(a.evidence).parent.mkdir(parents=True, exist_ok=True)
    asyncio.run(main(a))
