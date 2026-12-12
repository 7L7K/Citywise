"""SQLite persistence: runs (with full event trace and sources) and monitors (with snapshots)."""

from __future__ import annotations

import json
import sqlite3
import time
import uuid
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "app.db"


def _conn() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    c.executescript(
        """
        CREATE TABLE IF NOT EXISTS runs (
          id TEXT PRIMARY KEY, created_at REAL, objective TEXT, context TEXT, workflow TEXT,
          model TEXT, status TEXT, answer TEXT, result_json TEXT, sources_json TEXT,
          events_json TEXT, stats_json TEXT);
        CREATE TABLE IF NOT EXISTS monitors (
          id TEXT PRIMARY KEY, created_at REAL, name TEXT, kind TEXT, query TEXT, urls_json TEXT,
          max_age_hours INTEGER, cadence TEXT, snapshot_json TEXT, last_run_at REAL);
        """
    )
    return c


def new_id() -> str:
    return uuid.uuid4().hex[:12]


def save_run(run: dict) -> None:
    with _conn() as c:
        c.execute(
            "INSERT OR REPLACE INTO runs VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
            (run["id"], run.get("created_at", time.time()), run["objective"], run.get("context", ""),
             run.get("workflow", "auto"), run.get("model"), run.get("status"), run.get("answer"),
             json.dumps(run.get("result")), json.dumps(run.get("sources")),
             json.dumps(run.get("events")), json.dumps(run.get("stats"))),
        )


def _row(r: sqlite3.Row) -> dict:
    d = dict(r)
    for k in list(d):
        if k.endswith("_json"):
            d[k[:-5]] = json.loads(d.pop(k)) if d[k] else None
    return d


def list_runs(limit: int = 50) -> list[dict]:
    with _conn() as c:
        rows = c.execute(
            "SELECT id, created_at, objective, workflow, model, status FROM runs ORDER BY created_at DESC LIMIT ?",
            (limit,)).fetchall()
    return [dict(r) for r in rows]


def get_run(run_id: str) -> dict | None:
    with _conn() as c:
        r = c.execute("SELECT * FROM runs WHERE id=?", (run_id,)).fetchone()
    return _row(r) if r else None


def save_monitor(m: dict) -> None:
    with _conn() as c:
        c.execute(
            "INSERT OR REPLACE INTO monitors VALUES (?,?,?,?,?,?,?,?,?,?)",
            (m["id"], m.get("created_at", time.time()), m["name"], m["kind"], m.get("query"),
             json.dumps(m.get("urls") or []), m.get("max_age_hours"), m.get("cadence", "daily"),
             json.dumps(m.get("snapshot")), m.get("last_run_at")),
        )


def list_monitors() -> list[dict]:
    with _conn() as c:
        return [_row(r) for r in c.execute("SELECT * FROM monitors ORDER BY created_at DESC").fetchall()]


def get_monitor(mid: str) -> dict | None:
    with _conn() as c:
        r = c.execute("SELECT * FROM monitors WHERE id=?", (mid,)).fetchone()
    return _row(r) if r else None
