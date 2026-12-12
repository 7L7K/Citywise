"""Reusable research workflows.

The Build Day Tavily skills (search, entity, list, monitor, research) ship as SKILL.md
instruction files written for coding agents using the `tvly` CLI. They are not API endpoints.
Here we load the same files at runtime and hand them to Claude as workflow instructions,
mapped onto our native tools, so the app follows the official playbooks.
"""

from __future__ import annotations

import re
from pathlib import Path

SKILLS_DIR = Path(__file__).resolve().parent.parent / ".agents" / "skills"

ADAPTER = """You are running inside an application, not a coding agent. Wherever the workflow below
mentions `tvly`, the CLI, files on disk, subagents, or installing skills, use your tools instead:
tavily_search, tavily_extract, tavily_map, tavily_crawl, tavily_research. Do not ask the user
questions mid-run; make the reasonable choice, state it, and continue. Deliver the result through
submit_answer (put tables in answer_markdown and structured rows in data)."""

WORKFLOWS = {
    "auto": None,
    "search": "tavily-search",
    "research": "tavily-research",
    "entity": "tavily-entity",
    "list": "tavily-list",
    "monitor": "tavily-monitor",
}


def _strip_frontmatter(text: str) -> str:
    return re.sub(r"^---\n.*?\n---\n", "", text, count=1, flags=re.S).strip()


def workflow_prompt(name: str) -> str:
    skill = WORKFLOWS.get(name)
    if not skill:
        return ""
    path = SKILLS_DIR / skill / "SKILL.md"
    if not path.exists():
        return ""
    return f"\n\n<workflow name=\"{skill}\">\n{ADAPTER}\n\n{_strip_frontmatter(path.read_text())}\n</workflow>"
