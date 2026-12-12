"""Monitors (tavily-monitor skill, implemented in code): a saved search or extract + a baseline snapshot.

search kind: alert on result URLs not in the previous snapshot (max_age_hours = cadence).
extract kind: alert when the sha256 of a page's extracted content changes.
"""

from __future__ import annotations

import hashlib
import time

from tavily import TavilyClient

from . import store

CADENCE_HOURS = {"hourly": 0, "daily": 24, "weekly": 168, "monthly": 720}


def create(name: str, kind: str, query: str | None = None, urls: list[str] | None = None,
           cadence: str = "daily", include_domains: list[str] | None = None) -> dict:
    m = {"id": store.new_id(), "created_at": time.time(), "name": name, "kind": kind,
         "query": query, "urls": urls or [], "cadence": cadence,
         "max_age_hours": CADENCE_HOURS.get(cadence, 24) if kind == "search" else None,
         "snapshot": None, "include_domains": include_domains}
    store.save_monitor(m)
    return m


def _search_snapshot(client: TavilyClient, m: dict) -> dict:
    kw = {"query": m["query"], "search_depth": "advanced", "max_results": 15}
    if m.get("max_age_hours") is not None:
        kw["max_age_hours"] = m["max_age_hours"]
    r = client.search(**kw)
    return {"ran_at": time.strftime("%Y-%m-%d %H:%M"), "kind": "search", "query": m["query"],
            "items": [{"url": x["url"], "title": x.get("title"), "snippet": (x.get("content") or "")[:300]} for x in r.get("results", [])]}


def _extract_snapshot(client: TavilyClient, m: dict) -> dict:
    r = client.extract(urls=m["urls"], format="markdown")
    pages = []
    for x in r.get("results", []):
        c = x.get("raw_content") or ""
        pages.append({"url": x["url"], "sha256": hashlib.sha256(c.encode()).hexdigest(), "excerpt": c[:400]})
    return {"ran_at": time.strftime("%Y-%m-%d %H:%M"), "kind": "extract", "pages": pages,
            "failed": [f.get("url") for f in r.get("failed_results", [])]}


def run(mid: str, client: TavilyClient | None = None) -> dict:
    m = store.get_monitor(mid)
    if not m:
        raise KeyError(mid)
    client = client or TavilyClient()
    snap = _search_snapshot(client, m) if m["kind"] == "search" else _extract_snapshot(client, m)
    prev = m.get("snapshot")
    if prev is None:
        changes = {"baseline": True}
    elif m["kind"] == "search":
        old = {i["url"] for i in prev.get("items", [])}
        changes = {"new": [i for i in snap["items"] if i["url"] not in old]}
    else:
        old = {p["url"]: p["sha256"] for p in prev.get("pages", [])}
        changes = {"changed": [p for p in snap["pages"] if p["url"] in old and old[p["url"]] != p["sha256"]],
                   "new_pages": [p for p in snap["pages"] if p["url"] not in old]}
    m["snapshot"] = snap
    m["last_run_at"] = time.time()
    store.save_monitor(m)
    return {"monitor": {k: m[k] for k in ("id", "name", "kind", "query", "urls", "cadence", "max_age_hours")},
            "changes": changes, "snapshot_size": len(snap.get("items", snap.get("pages", [])))}
