"""FastAPI app: streaming agent endpoint (SSE), run history, monitors, static UI.

Run: uv run uvicorn app.server:app --reload --port 8000
"""

from __future__ import annotations

import json
import os
from pathlib import Path

from dotenv import find_dotenv, load_dotenv

if os.getenv("CITYWISE_OFFLINE") == "1":
    for key in ("ANTHROPIC_API_KEY", "TAVILY_API_KEY"):
        os.environ.pop(key, None)
else:
    load_dotenv(find_dotenv())

from fastapi import FastAPI, HTTPException  # noqa: E402
from fastapi.responses import FileResponse, StreamingResponse  # noqa: E402
from fastapi.staticfiles import StaticFiles  # noqa: E402
from pydantic import BaseModel  # noqa: E402

from . import monitor, store  # noqa: E402
from .agent import DEFAULT_EFFORT, DEFAULT_MODEL, run_agent  # noqa: E402
from .workflows import WORKFLOWS  # noqa: E402

STATIC = Path(__file__).parent / "static"
from .city import router as city_router
from .geography import router as geo_router

WEB = STATIC.parent.parent / "web" / "dist"
app = FastAPI(title="Citywise")
app.include_router(city_router)
app.include_router(geo_router)
app.mount("/static", StaticFiles(directory=STATIC), name="static")


class RunRequest(BaseModel):
    objective: str
    context: str = ""
    workflow: str = "auto"
    model: str = DEFAULT_MODEL
    effort: str = DEFAULT_EFFORT
    max_turns: int = 14
    output_schema: dict | None = None


class MonitorRequest(BaseModel):
    name: str
    kind: str = "search"  # search | extract
    query: str | None = None
    urls: list[str] | None = None
    cadence: str = "daily"


@app.get("/")
def index():
    if (WEB / "index.html").is_file():
        return FileResponse(WEB / "index.html", headers={"Cache-Control":"no-cache"})
    return console()


@app.get("/console")
def console():
    return FileResponse(STATIC / "index.html")


@app.get("/api/config")
def config():
    return {"live": bool(os.getenv("ANTHROPIC_API_KEY") and os.getenv("TAVILY_API_KEY")), "model": DEFAULT_MODEL, "effort": DEFAULT_EFFORT, "workflows": list(WORKFLOWS)}


@app.post("/api/run")
async def run(req: RunRequest):
    if req.workflow not in WORKFLOWS:
        raise HTTPException(400, f"workflow must be one of {list(WORKFLOWS)}")

    async def sse():
        async for ev in run_agent(req.objective, req.context, workflow=req.workflow, model=req.model,
                                  effort=req.effort, max_turns=req.max_turns, output_schema=req.output_schema):
            yield f"event: {ev['type']}\ndata: {json.dumps(ev, default=str)}\n\n"

    return StreamingResponse(sse(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})


@app.get("/api/runs")
def runs():
    return store.list_runs()


@app.get("/api/runs/{run_id}")
def get_run(run_id: str):
    r = store.get_run(run_id)
    if not r:
        raise HTTPException(404)
    return r


@app.get("/api/monitors")
def monitors():
    return store.list_monitors()


@app.post("/api/monitors")
def create_monitor(req: MonitorRequest):
    m = monitor.create(req.name, req.kind, req.query, req.urls, req.cadence)
    return monitor.run(m["id"])  # baseline


@app.post("/api/monitors/{mid}/run")
def run_monitor(mid: str):
    try:
        return monitor.run(mid)
    except KeyError:
        raise HTTPException(404)


if WEB.is_dir():
    app.mount("/", StaticFiles(directory=WEB), name="citywise")
