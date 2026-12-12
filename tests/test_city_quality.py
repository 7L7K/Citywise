"""Offline regressions based on weak baker and resident research captures."""
import unittest
import os
from unittest.mock import AsyncMock, patch

from app.city import DiscoveryRequest, _project_references, _choose_pages, _focused_content, _allow_location, _geography_matches, _date_in_evidence, clean_story
from test_city import PAGE, RAW, URL, FakeTavily
from app.city import discover_events


class ResearchQualityTests(unittest.TestCase):
    def test_references_follow_person_and_explicit_project(self):
        baker = _project_references(DiscoveryRequest(city="Detroit, MI", query="Find vendor routes for my bakery at Detroit City FC stadium"))
        self.assertEqual(len(baker), 3)
        self.assertTrue(any("supplier-diversity" in x["url"] for x in baker))
        self.assertTrue(any("food-and-beverage" in x["url"] for x in baker))
        resident = _project_references(DiscoveryRequest(city="Detroit, MI", query="Compare DCFC housing units with the Michigan state update"))
        self.assertTrue(any("michigan.gov/egle" in x["url"] for x in resident))
        self.assertFalse(any("supplier" in x["url"] for x in resident))
        self.assertEqual(_project_references(DiscoveryRequest(city="Atlanta", query="DCFC stadium vendors")), [])
        self.assertEqual(_project_references(DiscoveryRequest(city="Detroit", query="Find local volunteering", messages=["I like DCFC"])), [])
        self.assertEqual(_project_references(DiscoveryRequest(city="Detroit", query="Who is hiring at a stadium?")), [])

    def test_extract_budget_reserves_primary_references_and_dynamic_routes(self):
        refs = _project_references(DiscoveryRequest(city="Detroit", query="Detroit City FC bakery vendor"))
        groups = [
            {"results": [{"url": "https://en.wikipedia.org/wiki/AlumniFi_Field", "title": "Wikipedia", "score": 1},
                         {"url": "https://www.detcityfc.com/event/vendor-market", "title": "Vendor market", "score": .8}]},
            {"results": [{"url": "https://city.example.gov/events/alternative", "title": "Official alternative", "score": .8}]},
        ]
        candidates, chosen = _choose_pages(groups, refs, "food vendor alternatives")
        self.assertEqual(len(chosen), 5)
        self.assertTrue(all(x["url"] in chosen for x in refs))
        self.assertIn("https://www.detcityfc.com/event/vendor-market", chosen)
        self.assertIn("https://city.example.gov/events/alternative", chosen)
        self.assertFalse(any("wikipedia" in x for x in chosen))

    def test_long_pdf_keeps_relevant_later_sections(self):
        text = "Introduction to a project. " * 1500 + "For five years the Developer will incorporate Detroit vendors in outside vendor opportunities. " * 20
        selected = _focused_content(text, "local food vendor")
        self.assertIn("Detroit vendors", selected)
        self.assertLessEqual(len(selected), 16000)

    def test_virtual_unknown_or_citywide_record_is_not_pinned(self):
        pages = {URL: {**PAGE, "content": PAGE["content"] + " The virtual session serves Delray residents. Keyworth Stadium is in Hamtramck."}}
        for place in ["Delray · Online session", "Detroit", "Citywide", "Invented Venue"]:
            self.assertFalse(_allow_location(place, pages, "Detroit"))
        self.assertFalse(_geography_matches("Keyworth Stadium, Hamtramck", "Approximate Hamtramck area"))
        self.assertTrue(_geography_matches("Corktown, Detroit", "Approximate Corktown area"))

    def test_unsupported_timing_and_action_are_removed(self):
        story = clean_story({**RAW, "when": "2030-01-01", "date": "Opening 2030", "status": "Open"}, {URL: PAGE}, "Detroit")
        self.assertIsNone(story["when"])
        self.assertEqual(story["date"], "Timing needs confirmation")
        self.assertEqual(story["status"], "Check first")
        self.assertEqual(story["action"]["label"], "Read the source")

    def test_absolute_date_needs_full_supported_year(self):
        self.assertTrue(_date_in_evidence("2027-01-28", "Applications close on January 28, 2027."))
        self.assertTrue(_date_in_evidence("2027-02-07", "Event date: February 7, 2027."))
        self.assertFalse(_date_in_evidence("2027-01-28", "Applications close January 28."))
        self.assertFalse(_date_in_evidence("2027-02-07", "Opening in spring 2027."))


class CuriousDiscoveryTests(unittest.IsolatedAsyncioTestCase):
    def test_priority_cannot_manufacture_urgency_or_relationship(self):
        raw = {**RAW, "priority": 1, "priority_reason": "Act immediately to secure this opportunity.",
               "reason": "You want more customers for your bakery.", "discovery_type": "Connection",
               "follow_up": "Can you currently supply wholesale orders?"}
        story = clean_story(raw, {URL: PAGE}, "Atlanta")
        self.assertEqual(story["priority"], 2)
        self.assertIn("Confirm", story["priority_reason"])
        self.assertEqual(story["discovery_type"], "Direct")
        self.assertEqual(story["reason"], raw["reason"])
        self.assertEqual(story["follow_up"], raw["follow_up"])
        sensitive = clean_story({**raw, "follow_up": "What is your exact home address?"}, {URL: PAGE}, "Atlanta")
        self.assertIsNone(sensitive["follow_up"])

    async def test_lateral_route_is_carried_into_synthesis_without_extra_calls(self):
        provider = FakeTavily()
        routes = [{"kind": "Direct", "reason": "You want new customers."},
                  {"kind": "Lateral", "reason": "Your weekend constraint suggests a different buyer channel."}]
        plan = {"queries": ["Atlanta bakery local buyers", "Atlanta weekend independent markets"], "focus": "Two routes to customers", "routes": routes}
        first = {**RAW, "reason": "You sell at pop-ups and want more customers.", "priority_reason": "Check the current process before preparing stock.",
                 "priority": 3, "discovery_type": "Alternative", "follow_up": "Can you currently supply wholesale orders?"}
        second = {**first, "title": "A different local route", "follow_up": "Do you have transport to events?"}
        model = AsyncMock(side_effect=[plan, {"stories": [first, second], "open_questions": []}])
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test", "TAVILY_API_KEY": "test"}, clear=True), patch("app.city._structured", new=model), patch("app.city.AsyncTavilyClient", return_value=provider), patch("app.city.store.save_run"):
            events = [e async for e in discover_events(DiscoveryRequest(city="Atlanta", messages=["I sell cookies at pop-ups and only have weekends free"], query="What should I know?"))]
        stories = [e["story"] for e in events if e["type"] == "story"]
        self.assertEqual(len(stories), 2)
        self.assertEqual(stories[0]["discovery_type"], "Alternative")
        self.assertEqual(sum(bool(s["follow_up"]) for s in stories), 1)
        self.assertEqual(model.await_count, 2)
        self.assertEqual(provider.search.await_count, 2)
        self.assertEqual(provider.extract.await_count, 1)
        progress = [e for e in events if e["type"] == "progress" and "routes" in e][0]
        self.assertEqual(progress["routes"], routes)
        synthesis_prompt = model.await_args_list[1].args[1]
        self.assertIn("RESEARCH HYPOTHESES (not facts)", synthesis_prompt)
        self.assertIn(routes[1]["reason"], synthesis_prompt)


if __name__ == "__main__":
    unittest.main()
