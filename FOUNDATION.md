# Build Day foundation (our layer on the Tavily starter)

Built on [lakshyaag-tavily/tavily-hackathon-starter](https://github.com/lakshyaag-tavily/tavily-hackathon-starter) (MIT, attribution kept in `LICENSE` and git history).

## Run

```bash
cp .env.example .env            # add ANTHROPIC_API_KEY and TAVILY_API_KEY
uv sync
uv run python -m scripts.check_setup                 # real calls: models, tool use, Tavily APIs
uv run uvicorn app.server:app --port 8000            # web console at http://localhost:8000
uv run python -m scripts.run "your objective" --evidence evidence/run.jsonl   # CLI, same agent
```

## Architecture

```
app/agent.py      Claude tool-use loop (anthropic SDK, AsyncAnthropic.messages.stream), adaptive thinking,
                  parallel tool calls, submit_answer tool for structured output, citation check, events
app/tools.py      Tavily tools: search, extract, map, crawl, research (async job, polled); bounded retries
app/workflows.py  Build Day skills (search/research/entity/list/monitor) loaded from .agents/skills as
                  workflow instructions for the agent
app/monitor.py    Monitors: saved search (new-URL diff) or extract (content-hash diff) with snapshots
app/store.py      SQLite (data/app.db): runs with full event trace + sources, monitors + snapshots
app/server.py     FastAPI: POST /api/run (SSE stream), /api/runs, /api/monitors
app/static/       Minimal console UI: live trace, answer, citation check
scripts/          check_setup.py (verification), run.py (CLI + evidence log)
```

Event stream (SSE + CLI): `run_started, turn, thinking, text, tool_call, tool_result, final, error, run_finished`.

Citation check: every URL Claude cites is classified as `read` (full page extracted/crawled/research source),
`seen_only` (search snippet) or `not_retrieved` (never returned by a tool this run = possible hallucination).

## Tavily capability map

| Capability | What it is | How we use it |
|---|---|---|
| search | Direct API | `tavily_search` tool |
| extract | Direct API | `tavily_extract` tool |
| map | Direct API | `tavily_map` tool |
| crawl | Direct API | `tavily_crawl` tool |
| research | Direct API (async job: `research` + `get_research`) | `tavily_research` tool |
| Search skill | Prompt playbook (SKILL.md) | `workflow=search` |
| Research skill | Prompt playbook (our agent does the orchestration) | `workflow=research` |
| Entity skill | Prompt playbook | `workflow=entity` |
| List skill | Prompt playbook | `workflow=list` |
| Monitor skill | Playbook + needs state; we implement it in code | `app/monitor.py` + `workflow=monitor` |
