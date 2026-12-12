"""Verify credentials and capabilities with real calls. Prints a JSON report.

uv run python -m scripts.check_setup
"""

from __future__ import annotations

import json
import os
import time

from dotenv import find_dotenv, load_dotenv

load_dotenv(find_dotenv())

import anthropic  # noqa: E402
from tavily import TavilyClient  # noqa: E402

CANDIDATES = ["claude-fable-5-2", "claude-opus-5-5", "claude-sonnet-5-5", "claude-opus-5", "claude-haiku-5-5"]
report: dict = {"keys": {k: bool(os.getenv(k)) for k in ("ANTHROPIC_API_KEY", "TAVILY_API_KEY")}}

# --- Claude -------------------------------------------------------------
try:
    c = anthropic.Anthropic()
    listed = [m.id for m in c.models.list(limit=50)]
    report["models_listed"] = listed
    probes = {}
    for m in CANDIDATES:
        try:
            t = time.time()
            r = c.messages.create(model=m, max_tokens=64, output_config={"effort": "low"},
                                  messages=[{"role": "user", "content": "Reply with just: ok"}])
            probes[m] = {"ok": True, "reply": "".join(b.text for b in r.content if b.type == "text")[:20], "s": round(time.time() - t, 1)}
        except Exception as e:
            probes[m] = {"ok": False, "error": f"{type(e).__name__}: {str(e)[:160]}"}
    report["model_probes"] = probes
    # tool use round-trip
    r = c.messages.create(model="claude-opus-5-5", max_tokens=1024,
                          tools=[{"name": "get_weather", "description": "weather for a city",
                                  "input_schema": {"type": "object", "properties": {"city": {"type": "string"}}, "required": ["city"]}}],
                          messages=[{"role": "user", "content": "What's the weather in Detroit? Use the tool."}])
    report["tool_use"] = {"stop_reason": r.stop_reason, "calls": [b.input for b in r.content if b.type == "tool_use"]}
except Exception as e:
    report["claude_error"] = f"{type(e).__name__}: {e}"

# --- Tavily -------------------------------------------------------------
try:
    tv = TavilyClient()
    t = {}
    r = tv.search("Detroit small business grants", max_results=3)
    t["search"] = [x["url"] for x in r["results"]]
    r = tv.extract(urls=["https://detroitmi.gov/"])
    t["extract"] = {"ok": len(r["results"]), "chars": len(r["results"][0]["raw_content"]) if r["results"] else 0}
    r = tv.map(url="https://detroitmi.gov", max_depth=1, limit=10)
    t["map"] = r.get("results", [])[:5]
    r = tv.crawl(url="https://www.degc.org", max_depth=1, limit=3)
    t["crawl"] = [x["url"] for x in r.get("results", [])]
    start = tv.research(input="List three active small business support programs in Detroit, Michigan.", model="mini")
    t["research_started"] = start.get("request_id")
    report["tavily"] = t
except Exception as e:
    report["tavily_error"] = f"{type(e).__name__}: {e}"

print(json.dumps(report, indent=1))
