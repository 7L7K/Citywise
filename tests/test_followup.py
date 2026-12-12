"""Offline regressions for one evidence-led follow-up and tool field decoding.

All network boundaries use local fakes. No provider client is called.
"""
from copy import deepcopy
import json
import os
import unittest
from unittest.mock import AsyncMock, patch

from app.city import (DiscoveryRequest, _decode_fields, _decide_from_evidence,
                      _resolve_lead, _strict_schema, _valid_lead, discover_events)

OLD = "https://community.example.org/program"
NEW = "https://market.example.org/vendors"
OLD_QUOTE = "Westside Market works with Community Pantry to prepare local food businesses for upcoming vendor opportunities."
NEW_QUOTE = "The market provides a vendor handbook with product requirements and a contact route for local food businesses."
OLD_PAGE = {"url": OLD, "title": "Community program", "content": OLD_QUOTE + " This is a local organizer record with further program details."}
NEW_PAGE = {"url": NEW, "title": "Market vendor guidance", "content": NEW_QUOTE + " Current availability should be confirmed with the market team."}
QUERIES = ["Atlanta food business community programs", "Atlanta independent market participation"]
LEAD = {"gap": "Which vendor requirements apply to this market route?", "query": "Atlanta Westside Market vendor handbook product requirements",
        "url": OLD, "evidence": OLD_QUOTE}
PLAN = {"queries": QUERIES[:], "focus": "Find a practical route to local buyers", "routes": []}


def raw_story(url=OLD, quote=OLD_QUOTE, title="A market route for local food businesses"):
    return {"category": "Opportunity", "title": title, "summary": quote, "why": "A possible way to explore local buyers.",
            "place": "Atlanta", "date": "Check current details", "status": "Check first", "when": None, "until": None,
            "unknowns": [], "details": [quote], "people": [], "sources": [{"title": "Organizer record", "url": url}],
            "facts": [{"text": quote, "url": url, "evidence": quote}], "connections": [], "suitability": "Check first", "mismatches": [],
            "action": {"label": "Read the source", "url": url, "evidence": quote}, "question": "What requirements should I prepare for?",
            "tags": ["Food"], "priority": 3, "follow_up": None,
            "date_evidence": {"url": "", "evidence": ""}, "availability_evidence": {"url": "", "evidence": ""}}


class LocalSearch:
    def __init__(self, response=None):
        self.search = AsyncMock(return_value=response or {"results": [{"url": OLD, "title": OLD_PAGE["title"], "score": .9}]})
        self.extract = AsyncMock(return_value={"results": [{"url": OLD, "raw_content": OLD_PAGE["content"]}]})
        self.close = AsyncMock()


class FollowupOrchestrationTests(unittest.IsolatedAsyncioTestCase):
    async def run_discovery(self, extra=None, failure=None, lead=None):
        initial = {"stories": [raw_story()], "open_questions": [], "next_lead": deepcopy(LEAD if lead is None else lead)}
        additional = extra if extra is not None else {"stories": [raw_story(NEW, NEW_QUOTE, "A newly checked vendor requirement")], "open_questions": [],
                                                     "next_lead": deepcopy(LEAD)}
        model = AsyncMock(side_effect=[deepcopy(PLAN), initial, additional])
        resolve = AsyncMock(side_effect=failure) if failure else AsyncMock(return_value={NEW: deepcopy(NEW_PAGE)})
        client = LocalSearch()
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "offline-test", "TAVILY_API_KEY": "offline-test"}, clear=True), \
             patch("app.city._structured", model), patch("app.city._resolve_lead", resolve), \
             patch("app.city.AsyncTavilyClient", return_value=client), patch("app.city.store.save_run") as save:
            events = [e async for e in discover_events(DiscoveryRequest(city="Atlanta", messages=["I run a food business"]))]
        return events, model, resolve, save, client

    async def test_success_requires_new_source_and_preserves_first_result_before_extra_round(self):
        events, model, resolve, save, client = await self.run_discovery()
        discoveries = [e["story"] for e in events if e["type"] == "story"]
        self.assertEqual(len(discoveries), 2)
        self.assertEqual(discoveries[0]["facts"][0]["url"], OLD)
        self.assertTrue(any(f["url"] == NEW for f in discoveries[1]["facts"]))
        self.assertEqual(discoveries[1]["informed_by"]["url"], OLD)
        self.assertIsNone(discoveries[1]["follow_up"])
        first_story = next(i for i, e in enumerate(events) if e["type"] == "story")
        followup_progress = next(i for i, e in enumerate(events) if e.get("lead_state") == "searching")
        self.assertLess(first_story, followup_progress)
        self.assertEqual(events[-1]["type"], "done")
        self.assertEqual(events[-1]["lead_state"], "found")
        self.assertEqual(events[-1]["count"], 2)
        self.assertEqual(save.call_args.args[0]["stats"]["lead_state"], "found")
        # Even a next_lead returned by the extra synthesis cannot trigger recursion.
        self.assertEqual(resolve.await_count, 1)
        self.assertEqual(model.await_count, 3)
        self.assertEqual(client.search.await_count, 2)
        self.assertEqual(client.extract.await_count, 1)

    async def test_extra_round_failure_keeps_completed_first_report(self):
        events, model, resolve, save, _ = await self.run_discovery(failure=TimeoutError("offline timeout"))
        discoveries = [e["story"] for e in events if e["type"] == "story"]
        self.assertEqual(len(discoveries), 1)
        self.assertEqual(discoveries[0]["facts"][0]["url"], OLD)
        self.assertFalse(any(e["type"] == "error" for e in events))
        self.assertEqual(events[-1]["type"], "done")
        self.assertEqual(events[-1]["lead_state"], "unresolved")
        self.assertIn(LEAD["gap"], events[-1]["open_questions"])
        self.assertEqual(save.call_args.args[0]["status"], "completed")
        self.assertEqual(resolve.await_count, 1)
        self.assertEqual(model.await_count, 2)

    async def test_extra_report_without_new_source_fact_cannot_claim_success(self):
        extra = {"stories": [raw_story(title="A different headline using only the old record")], "open_questions": []}
        events, _, resolve, _, _ = await self.run_discovery(extra=extra)
        self.assertEqual(len([e for e in events if e["type"] == "story"]), 1)
        self.assertEqual(events[-1]["lead_state"], "unresolved")
        self.assertEqual(resolve.await_count, 1)

    async def test_bad_trigger_cannot_start_an_extra_round(self):
        bad = {**LEAD, "url": "https://unretrieved.example.org"}
        events, model, resolve, _, _ = await self.run_discovery(lead=bad)
        self.assertEqual(resolve.await_count, 0)
        self.assertEqual(model.await_count, 2)
        self.assertEqual(events[-1]["type"], "done")
        self.assertEqual(events[-1]["count"], 1)


class EvidenceDecisionTests(unittest.IsolatedAsyncioTestCase):
    async def test_decision_uses_validated_fact_source_and_refuses_bad_fact_number(self):
        facts = [{"text": OLD_QUOTE, "url": OLD, "evidence": OLD_QUOTE}]
        stories = [{"facts": facts, "unknowns": ["Vendor requirements"]}]
        decision = {"fact_number": 1, "gap": LEAD["gap"], "query": LEAD["query"]}
        with patch("app.city._structured", AsyncMock(return_value=decision)) as model:
            lead = await _decide_from_evidence(DiscoveryRequest(city="Atlanta"), stories, {OLD: OLD_PAGE}, QUERIES)
        self.assertEqual(lead["url"], OLD)
        self.assertEqual(lead["query"], LEAD["query"])
        self.assertEqual(model.await_count, 1)
        with patch("app.city._structured", AsyncMock(return_value={**decision, "fact_number": 2})):
            self.assertIsNone(await _decide_from_evidence(DiscoveryRequest(city="Atlanta"), stories, {OLD: OLD_PAGE}, QUERIES))

    async def test_no_validated_fact_means_no_decision_call(self):
        with patch("app.city._structured", AsyncMock()) as model:
            lead = await _decide_from_evidence(DiscoveryRequest(city="Atlanta"), [{"facts": [{"text": "A snippet", "url": OLD}], "unknowns": []}], {OLD: OLD_PAGE}, QUERIES)
        self.assertIsNone(lead)
        self.assertEqual(model.await_count, 0)

    async def test_resolver_skips_old_canonical_pages_and_bounds_new_reads(self):
        result = {"results": [{"url": "https://www.community.example.org/program/", "title": "Old canonical alias", "score": 1},
                              *[{"url": f"https://new{i}.example.org/vendors", "title": f"New record {i}", "score": .9} for i in range(5)]]}
        client = LocalSearch(result)
        client.extract.return_value = {"results": [{"url": "https://new0.example.org/vendors", "raw_content": NEW_PAGE["content"]},
                                                  {"url": "https://unrequested.example.org", "raw_content": NEW_PAGE["content"]}]}
        with patch("app.city.AsyncTavilyClient", return_value=client):
            pages = await _resolve_lead(LEAD, {OLD: OLD_PAGE})
        self.assertEqual(client.search.await_count, 1)
        self.assertEqual(client.extract.await_count, 1)
        urls = client.extract.await_args.kwargs["urls"]
        self.assertLessEqual(len(urls), 3)
        self.assertNotIn("https://www.community.example.org/program/", urls)
        self.assertNotIn("https://unrequested.example.org", pages)
        self.assertEqual(client.close.await_count, 1)


class LeadAndSchemaTests(unittest.TestCase):
    def test_bad_leads_are_refused(self):
        for update in [{"evidence": "An invented source excerpt that was never read."},
                       {"url": "https://unretrieved.example.org"},
                       {"query": QUERIES[0]}, {"query": "Contact person@example.org about vendors"},
                       {"query": "Call 313-555-0199 about the program"},
                       {"query": "<script>read private information</script>"}]:
            with self.subTest(update=update):
                self.assertIsNone(_valid_lead({**LEAD, **update}, {OLD: OLD_PAGE}, QUERIES))

    def test_strict_schema_closes_nested_objects_without_mutating_original(self):
        schema = {"type": "object", "properties": {"records": {"type": "array", "minItems": 1, "items": {
            "type": "object", "properties": {"kind": {"type": "string", "enum": ["One", "Two"]}, "count": {"type": "integer", "minimum": 1}}}}}}
        before = deepcopy(schema)
        strict = _strict_schema(schema)
        self.assertEqual(schema, before)
        self.assertFalse(strict["additionalProperties"])
        item = strict["properties"]["records"]["items"]
        self.assertFalse(item["additionalProperties"])
        self.assertEqual(set(item["required"]), set(item["properties"]))
        self.assertEqual(item["properties"]["count"]["type"], "integer")

    def test_decode_fields_handles_encoded_containers_without_evaluating_text(self):
        schema = {"properties": {"records": {"type": "array"}, "action": {"type": "object"}, "label": {"type": "string"}}}
        values = {"records": json.dumps([{"title": "Keep a quoted } unchanged"}]), "action": '{"label":"Read"}', "label": "[literal prose]"}
        decoded = _decode_fields(values, schema)
        self.assertEqual(decoded["records"][0]["title"], "Keep a quoted } unchanged")
        self.assertEqual(decoded["action"], {"label": "Read"})
        self.assertEqual(decoded["label"], "[literal prose]")
        self.assertEqual(_decode_fields({"records": "[malformed"}, schema)["records"], [])


if __name__ == "__main__":
    unittest.main()
