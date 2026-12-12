"""Offline contract and evidence tests. Never make provider calls."""
import asyncio
import json
import os
import unittest

import httpx
from fastapi import FastAPI
from unittest.mock import AsyncMock, patch

from app.places import approximate_place
from app.city import DiscoveryRequest, ProfileRequest, clean_story, discover_events, local_profile, profile, safe_url, router

URL = "https://example.org/community"
PAGE = {"url": URL, "title": "Organizer announcement", "content": "A community market accepts local food vendors. Contact the organizer about requirements."}
RAW = {"category": "Opportunity", "title": "Meet local customers at a community market", "summary": "Local vendors can ask about participating.",
       "why": "A way to explore customers for your bakery.", "place": "Example Hall", "lat": 42.4, "lng": -83.1,
       "date": "Check current availability", "details": ["The organizer describes vendor opportunities.", "Ask about costs and eligibility."],
       "sources": [{"title": "Generated title", "url": URL}], "people": [{"name": "Market organizer", "role": "Vendor coordination", "url": URL}],
       "action": {"label": "Ask about participation", "url": URL}, "question": "Could you share current vendor requirements?", "tags": ["Business"],
       "status": "Check first", "when": None, "until": None, "unknowns": ["Current pricing"],
       "facts": [{"text": "A community market accepts local food vendors.", "url": URL, "evidence": "A community market accepts local food vendors."}],
       "connections": [], "suitability": "Relevant", "mismatches": []}


class LocalContractTests(unittest.TestCase):
    def test_safe_url_refuses_script_and_credentials(self):
        for url in ["javascript:alert(1)", "data:text/html,foo", "https://user:secret@example.com", "//example.com", None]:
            self.assertIsNone(safe_url(url))
        self.assertEqual(safe_url(URL + "#section"), URL)

    def test_offline_gazetteer_is_detroit_only_and_honest_about_unknowns(self):
        detroit = approximate_place("Detroit, MI", "Eastern Market Shed 3")
        self.assertTrue(detroit["approximate"])
        self.assertAlmostEqual(detroit["lat"], 42.349)
        self.assertIn("Approximate", detroit["location_label"])
        for city, place in [("Detroit, Oregon", "Downtown"), ("Atlanta", "Midtown"), ("Detroit", "Unknown Venue")]:
            result = approximate_place(city, place)
            self.assertIsNone(result["lat"])
            self.assertFalse(result["approximate"])

    def test_live_story_maps_known_detroit_place_without_model_coordinates(self):
        story = clean_story({**RAW, "place": "TechTown Detroit", "lat": 0, "lng": 0}, {URL: {**PAGE, "content": PAGE["content"] + " TechTown Detroit hosts the market."}}, "Detroit, Michigan")
        self.assertTrue(story["approximate"])
        self.assertAlmostEqual(story["lat"], 42.367)

    def test_story_requires_an_actually_extracted_source(self):
        self.assertIsNone(clean_story(RAW, {}, "Example City"))

    def test_story_sanitizes_destinations_and_does_not_guess_coordinates(self):
        bad = {**RAW, "action": {"label": "Open this", "url": "javascript:alert(1)"},
               "people": [{"name": "Invented", "role": "Unknown", "url": "https://invented.example"}]}
        result = clean_story(bad, {URL: PAGE}, "Example City")
        self.assertEqual(result["action"], {"label": "Read the source", "url": URL})
        self.assertEqual(result["people"], [])
        self.assertIsNone(result["lat"])
        self.assertIsNone(result["lng"])
        self.assertEqual(result["sources"][0]["title"], PAGE["title"])

    def test_fact_requires_retrieved_url_and_matching_source_excerpt(self):
        bad = {**RAW, "facts": [{"text": "Unsupported grant", "url": URL, "evidence": "Free grants are available to everyone."}]}
        self.assertIsNone(clean_story(bad, {URL: PAGE}, "Example City"))
        bad["facts"] = [{"text": "A fact", "url": "https://invented.org", "evidence": PAGE["content"]}]
        self.assertIsNone(clean_story(bad, {URL: PAGE}, "Example City"))

    def test_fact_quotes_are_private_and_connections_need_both_named_entities(self):
        data = {**RAW, "connections": [{"from": "Market", "to": "food vendors", "relation": "accepts", "url": URL,
                                       "evidence": "A community market accepts local food vendors."},
                                      {"from": "Mayor", "to": "food vendors", "relation": "funds", "url": URL,
                                       "evidence": "A community market accepts local food vendors."}]}
        result = clean_story(data, {URL: PAGE}, "Example City")
        self.assertEqual(len(result["connections"]), 1)
        self.assertEqual(result["connections"][0]["relation"], "accepts")
        self.assertNotIn("evidence", result["facts"][0])
        self.assertNotIn("evidence", result["connections"][0])

    def test_date_validation_and_past_deadline_status(self):
        dated_page = {**PAGE, "content": PAGE["content"] + " The application deadline is January 1, 2020. Applications are open."}
        dated = {"url": URL, "evidence": "The application deadline is January 1, 2020."}
        available = {"url": URL, "evidence": "Applications are open."}
        result = clean_story({**RAW, "status": "Open", "until": "2020-01-01", "when": "2027-02-30", "date_evidence": dated, "availability_evidence": available}, {URL: dated_page}, "Example City")
        self.assertIsNone(result["when"])
        self.assertEqual(result["status"], "Closed")
        self.assertFalse(result["recommended"])
        reverse = {"url": URL, "evidence": "February 20, 2028 through February 19, 2028."}
        reversed_dates = clean_story({**RAW, "when": "2028-02-20", "until": "2028-02-19", "date_evidence": reverse}, {URL: {**PAGE, "content": PAGE["content"] + reverse["evidence"]}}, "Example City")
        self.assertIsNone(reversed_dates["until"])
        self.assertIn("The published dates need confirmation.", reversed_dates["unknowns"])

    def test_weekend_constraint_demotes_weekday_event(self):
        timing = {"url": URL, "evidence": "The upcoming event is January 4, 2027."}
        result = clean_story({**RAW, "status": "Upcoming", "when": "2027-01-04", "date_evidence": timing, "availability_evidence": timing}, {URL: {**PAGE, "content": PAGE["content"] + timing["evidence"]}}, "Example City", "I am only available on weekends")
        self.assertEqual(result["suitability"], "Mismatch")
        self.assertEqual(result["status"], "Check first")
        self.assertFalse(result["recommended"])
        self.assertIn("weekday", " ".join(result["unknowns"]))

    def test_local_profile_adapts_and_stops_questioning(self):
        first = local_profile(ProfileRequest(city="Atlanta", messages=["I run a bakery and want more customers"]))
        self.assertIn("customers", first["question"])
        self.assertIn("Markets & pop-ups", first["options"])
        self.assertEqual(first["mode"], "local")
        second = local_profile(ProfileRequest(city="Atlanta", messages=["I run a bakery", "Markets & pop-ups"]))
        self.assertTrue(second["ready"])
        self.assertEqual(second["question"], "")


class FakeTavily:
    def __init__(self):
        self.search = AsyncMock(return_value={"results": [{"url": URL, "title": PAGE["title"], "score": 0.9}]})
        self.extract = AsyncMock(return_value={"results": [{"url": URL, "raw_content": PAGE["content"]}]})
        self.close = AsyncMock()


class ProviderContractTests(unittest.IsolatedAsyncioTestCase):
    async def test_live_profile_uses_dynamic_followup_and_forces_completion(self):
        response = {"question": "Who buys your products today?", "options": ["People", "Shops"], "summary": "A baker in Atlanta", "interests": ["Business"], "ready": False}
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test"}, clear=True), patch("app.city._structured", new=AsyncMock(return_value=response)) as model:
            out = await profile(ProfileRequest(city="Atlanta", messages=["I bake cakes"]))
            self.assertEqual(out["question"], response["question"])
            self.assertEqual(out["mode"], "live")
            self.assertEqual(model.await_count, 1)
            out = await profile(ProfileRequest(city="Atlanta", messages=["I bake cakes", "Shops", "Wholesale"]))
            self.assertTrue(out["ready"])
            self.assertEqual(out["question"], "")

    async def test_no_keys_does_not_claim_live_results(self):
        with patch.dict(os.environ, {}, clear=True):
            events = [e async for e in discover_events(DiscoveryRequest(city="Atlanta"))]
        self.assertEqual([e["type"] for e in events], ["error"])

    async def test_verified_live_stream_has_progress_story_done_and_bounded_calls(self):
        provider = FakeTavily()
        model = AsyncMock(side_effect=[{"queries": ["Atlanta food vendors", "Atlanta local markets", "ignored third query"], "focus": "Finding ways to sell"},
                                     {"stories": [RAW], "open_questions": ["Confirm current pricing"]}])
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test", "TAVILY_API_KEY": "test"}, clear=True), patch("app.city._structured", new=model), patch("app.city.AsyncTavilyClient", return_value=provider), patch("app.city.store.save_run") as save:
            events = [e async for e in discover_events(DiscoveryRequest(city="Atlanta", messages=["I run a bakery"]))]
        self.assertEqual(events[-1]["type"], "done")
        self.assertEqual(events[-1]["count"], 1)
        self.assertEqual(events[-1]["mode"], "live")
        self.assertEqual(provider.search.await_count, 2)
        self.assertEqual(provider.extract.await_count, 1)
        self.assertEqual(model.await_count, 2)
        self.assertEqual(save.call_count, 1)
        self.assertEqual(len([e for e in events if e["type"] == "story"]), 1)
        self.assertEqual(provider.close.await_count, 1)

    async def test_failed_extraction_never_becomes_verified_story(self):
        provider = FakeTavily()
        provider.extract.return_value = {"results": [], "failed_results": [{"url": URL}]}
        model = AsyncMock(return_value={"queries": ["Atlanta food vendors"], "focus": "Finding ways to sell"})
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test", "TAVILY_API_KEY": "test"}, clear=True), patch("app.city._structured", new=model), patch("app.city.AsyncTavilyClient", return_value=provider), patch("app.city.store.save_run") as save:
            events = [e async for e in discover_events(DiscoveryRequest(city="Atlanta"))]
        self.assertEqual(events[-1]["type"], "error")
        self.assertFalse(any(e["type"] == "story" for e in events))
        self.assertEqual(model.await_count, 1)
        self.assertEqual(save.call_count, 0)

    async def test_provider_timeout_is_a_readable_terminal_event(self):
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test", "TAVILY_API_KEY": "test"}, clear=True), patch("app.city._structured", new=AsyncMock(side_effect=asyncio.TimeoutError)):
            events = [e async for e in discover_events(DiscoveryRequest(city="Chicago"))]
        self.assertEqual(events[-1]["type"], "error")
        self.assertIn("too long", events[-1]["message"])


class HTTPContractTests(unittest.IsolatedAsyncioTestCase):
    async def test_profile_json_and_discovery_newline_framing(self):
        app = FastAPI()
        app.include_router(router)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            with patch.dict(os.environ, {}, clear=True):
                result = await client.post("/api/profile", json={"city": "Atlanta", "messages": ["I run a bakery"]})
                self.assertEqual(result.status_code, 200)
                self.assertEqual(result.json()["mode"], "local")
                stream = await client.post("/api/discover", json={"city": "Atlanta"})
                self.assertEqual(stream.status_code, 200)
                self.assertTrue(stream.headers["content-type"].startswith("application/x-ndjson"))
                self.assertTrue(stream.text.endswith("\n"))
                self.assertEqual(json.loads(stream.text.splitlines()[0])["type"], "error")
                invalid = await client.post("/api/discover", json={"city": "x" * 161})
                self.assertEqual(invalid.status_code, 422)


if __name__ == "__main__":
    unittest.main()
