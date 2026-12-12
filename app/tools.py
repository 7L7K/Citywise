"""Tavily tools exposed to Claude, plus the executor that runs them.

Direct Tavily APIs: search, extract, crawl, map, research (async job, polled here).
The Build Day "skills" (entity, list, monitor, research) are prompt workflows; see workflows.py.
"""

from __future__ import annotations

import asyncio
import json
import time
from typing import Any

import tavily.errors
from tavily import TavilyClient

MAX_CONTENT_CHARS = 12_000  # per page, keeps context bounded

TAVILY_TOOLS: list[dict] = [
    {
        "name": "tavily_search",
        "description": (
            "Search the live web. Returns ranked results with url, title and a content snippet. "
            "Use focused queries; run several from different angles. Use include_domains to target "
            "primary sources (e.g. detroitmi.gov, michigan.gov). Use time_range for recent news."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Concise search query."},
                "topic": {"type": "string", "enum": ["general", "news"]},
                "time_range": {"type": "string", "enum": ["day", "week", "month", "year"]},
                "include_domains": {"type": "array", "items": {"type": "string"}},
                "exclude_domains": {"type": "array", "items": {"type": "string"}},
                "max_results": {"type": "integer", "minimum": 1, "maximum": 20},
                "max_age_hours": {
                    "type": "integer",
                    "description": "Only return cached pages fresher than this (for monitoring).",
                },
            },
            "required": ["query"],
        },
    },
    {
        "name": "tavily_extract",
        "description": (
            "Read the full content of specific URLs (max 10). Use this to verify facts from a "
            "primary source before citing it; a search snippet is not enough for dates, amounts or eligibility. "
            "Optional query focuses the returned chunks."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "urls": {"type": "array", "items": {"type": "string"}},
                "query": {"type": "string", "description": "Optional: what you are looking for on the page."},
                "extract_depth": {"type": "string", "enum": ["basic", "advanced"]},
            },
            "required": ["urls"],
        },
    },
    {
        "name": "tavily_map",
        "description": (
            "List the URLs of a website (site structure) without reading content. Use to find the "
            "right page on an official site (e.g. the grants or permits section)."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "url": {"type": "string"},
                "instructions": {"type": "string", "description": "Natural-language focus, e.g. 'small business grants'."},
                "select_paths": {"type": "array", "items": {"type": "string"}, "description": "Regex path filters."},
                "max_depth": {"type": "integer", "minimum": 1, "maximum": 3},
                "limit": {"type": "integer", "minimum": 1, "maximum": 100},
            },
            "required": ["url"],
        },
    },
    {
        "name": "tavily_crawl",
        "description": (
            "Crawl a website and return the content of matching pages. Heavier than map+extract; "
            "use when you need many pages of one site."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "url": {"type": "string"},
                "instructions": {"type": "string"},
                "select_paths": {"type": "array", "items": {"type": "string"}},
                "max_depth": {"type": "integer", "minimum": 1, "maximum": 3},
                "limit": {"type": "integer", "minimum": 1, "maximum": 30},
            },
            "required": ["url"],
        },
    },
    {
        "name": "tavily_research",
        "description": (
            "Delegate a whole research question to Tavily's own research agent (slow: 30s-3min). "
            "Returns a cited report. Use for broad landscape questions, then verify key claims yourself."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "input": {"type": "string", "description": "Clear research brief with goal, place and limits."},
                "model": {"type": "string", "enum": ["mini", "pro", "auto"]},
            },
            "required": ["input"],
        },
    },
]

RETRYABLE = (TimeoutError, ConnectionError)


def _trim(text: Any, n: int = MAX_CONTENT_CHARS) -> Any:
    if isinstance(text, str) and len(text) > n:
        return text[:n] + f"\n…[truncated {len(text) - n} chars]"
    return text


class TavilyTools:
    def __init__(self, client: TavilyClient | None = None, research_timeout: float = 240):
        self.client = client or TavilyClient()
        self.research_timeout = research_timeout

    # --- individual APIs -------------------------------------------------
    def search(self, a: dict) -> dict:
        kw = {"query": a["query"], "search_depth": "advanced", "max_results": a.get("max_results", 6)}
        for k in ("topic", "time_range", "include_domains", "exclude_domains", "max_age_hours"):
            if a.get(k) not in (None, [], ""):
                kw[k] = a[k]
        r = self.client.search(**kw)
        return {
            "query": r.get("query"),
            "results": [
                {"url": x["url"], "title": x.get("title"), "content": _trim(x.get("content"), 1500),
                 "score": x.get("score"), "published_date": x.get("published_date")}
                for x in r.get("results", [])
            ],
        }

    def extract(self, a: dict) -> dict:
        urls = a["urls"] if isinstance(a["urls"], list) else [a["urls"]]
        kw: dict = {"urls": urls[:10], "format": "markdown"}
        if a.get("query"):
            kw["query"] = a["query"]
        if a.get("extract_depth"):
            kw["extract_depth"] = a["extract_depth"]
        r = self.client.extract(**kw)
        return {
            "results": [{"url": x["url"], "content": _trim(x.get("raw_content"))} for x in r.get("results", [])],
            "failed_results": r.get("failed_results", []),
        }

    def map(self, a: dict) -> dict:
        kw = {"url": a["url"], "max_depth": a.get("max_depth", 1), "limit": a.get("limit", 50)}
        for k in ("instructions", "select_paths"):
            if a.get(k):
                kw[k] = a[k]
        r = self.client.map(**kw)
        return {"base_url": r.get("base_url"), "results": r.get("results", [])[:100]}

    def crawl(self, a: dict) -> dict:
        kw = {"url": a["url"], "max_depth": a.get("max_depth", 1), "limit": a.get("limit", 10), "format": "markdown"}
        for k in ("instructions", "select_paths"):
            if a.get(k):
                kw[k] = a[k]
        r = self.client.crawl(**kw)
        return {"results": [{"url": x["url"], "content": _trim(x.get("raw_content"), 4000)} for x in r.get("results", [])]}

    def research(self, a: dict) -> dict:
        start = self.client.research(input=a["input"], model=a.get("model", "mini"))
        rid = start["request_id"]
        deadline = time.time() + self.research_timeout
        while True:
            r = self.client.get_research(rid)
            if r.get("status") in ("completed", "failed"):
                break
            if time.time() > deadline:
                return {"error": f"research {rid} still {r.get('status')} after {self.research_timeout}s", "request_id": rid}
            time.sleep(4)
        if r["status"] == "failed":
            return {"error": r.get("error", "research failed"), "request_id": rid}
        return {"request_id": rid, "content": _trim(r.get("content"), 20_000),
                "sources": [{"url": s.get("url"), "title": s.get("title")} for s in r.get("sources", [])]}

    # --- dispatcher with bounded retries --------------------------------
    def run(self, name: str, args: dict, retries: int = 2) -> tuple[dict, bool]:
        """Returns (result, is_error). Never raises for tool-level failures: Claude sees the error and adapts."""
        fn = {
            "tavily_search": self.search,
            "tavily_extract": self.extract,
            "tavily_map": self.map,
            "tavily_crawl": self.crawl,
            "tavily_research": self.research,
        }.get(name)
        if fn is None:
            return {"error": f"unknown tool {name}"}, True
        last: Exception | None = None
        for attempt in range(retries + 1):
            try:
                return fn(args), False
            except (tavily.errors.InvalidAPIKeyError, tavily.errors.MissingAPIKeyError,
                    tavily.errors.UsageLimitExceededError) as e:
                return {"error": f"{type(e).__name__}: {e}"}, True  # not retryable
            except Exception as e:  # network blips, timeouts, 5xx
                last = e
                time.sleep(1.5 * (attempt + 1))
        return {"error": f"{type(last).__name__}: {last} (after {retries + 1} attempts)"}, True

    async def arun(self, name: str, args: dict) -> tuple[dict, bool]:
        return await asyncio.to_thread(self.run, name, args)


def urls_in(result: Any) -> list[dict]:
    """Pull every source URL (with title) out of a tool result, for the citation registry."""
    out: list[dict] = []
    if isinstance(result, dict):
        for key in ("results", "sources"):
            for x in result.get(key, []) or []:
                if isinstance(x, dict) and x.get("url"):
                    out.append({"url": x["url"], "title": x.get("title")})
                elif isinstance(x, str) and x.startswith("http"):
                    out.append({"url": x, "title": None})
    return out


def dumps(x: Any) -> str:
    return json.dumps(x, ensure_ascii=False, default=str)
