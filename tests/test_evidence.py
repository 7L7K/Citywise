"""No-network regressions for unsupported availability and sensitive questions."""
from copy import deepcopy
import unittest

from app.evidence import qualify

URL = "https://example.org/operator"
OPERATOR = "Detroit City FC has selected Oak View Group as the exclusive food and beverage hospitality provider for AlumniFi Field."


def fixture(quote=OPERATOR, text="Oak View Group is the selected hospitality provider."):
    pages = {URL: {"content": quote, "title": "Official announcement"}}
    raw = {"facts": [{"text": text, "url": URL, "evidence": quote}],
           "availability_evidence": {"url": URL, "evidence": quote},
           "date_evidence": {"url": URL, "evidence": quote},
           "action": {"label": "Read the source", "url": URL, "evidence": quote}}
    story = {"title": "A vendor route", "summary": text, "facts": [{"text": text, "url": URL}],
             "status": "Check first", "priority": 3, "priority_reason": "Worth checking before preparing a proposal.",
             "details": [text], "unknowns": [], "when": None, "until": None, "date": "Check current details",
             "action": {"label": "Read the source", "url": URL}, "follow_up": None, "connections": []}
    return story, raw, pages


class EvidenceTests(unittest.TestCase):
    def test_operator_quote_cannot_establish_all_bakeries_apply_or_open_call(self):
        story, raw, pages = fixture(text="All bakeries can apply; applications are open.")
        story.update(status="Open", date="Apply by December 20, 2026", until="2026-12-20", action={"label": "Apply now", "url": URL})
        result = qualify(story, raw, pages)
        self.assertEqual(result["status"], "Check first")
        self.assertNotIn("All bakeries", result["facts"][0]["text"])
        self.assertEqual(result["facts"][0]["text"], OPERATOR)
        self.assertIsNone(result["until"])
        self.assertEqual(result["date"], "Timing needs confirmation")
        self.assertEqual(result["action"]["label"], "Read the source")

    def test_sensitive_followup_is_removed_and_business_logistics_question_survives(self):
        for question in ["Is your business majority-owned by BIPOC, women, veterans, LGBTQ+ or disabled people?", "What is your household income?", "What race are you?", "What is your immigration status?", "What is your exact home address?"]:
            story, raw, pages = fixture()
            story["follow_up"] = question
            self.assertIsNone(qualify(story, raw, pages)["follow_up"])
        story, raw, pages = fixture()
        story["follow_up"] = "Would you prefer to explore wholesale buyers or pop-up markets?"
        self.assertEqual(qualify(story, raw, pages)["follow_up"], story["follow_up"])

    def test_supported_open_status_date_and_action_are_preserved(self):
        quote = "Applications are open. Apply now through December 20, 2026."
        story, raw, pages = fixture(quote, "Applications are open through December 20, 2026.")
        story.update(status="Open", until="2026-12-20", date="December 20, 2026", action={"label": "Apply now", "url": URL})
        result = qualify(story, raw, pages)
        self.assertEqual(result["status"], "Open")
        self.assertEqual(result["until"], "2026-12-20")
        self.assertEqual(result["action"]["label"], "Apply now")
        self.assertIn("evidence", result["facts"][0])

    def test_supported_closed_limited_and_upcoming_are_preserved(self):
        for status, quote in [("Closed", "New vendor applications are closed until the next season."), ("Limited", "There are limited spaces for this community volunteer program."), ("Upcoming", "The public meeting is scheduled for December 16, 2026.")]:
            story, raw, pages = fixture(quote, quote)
            story["status"] = status
            self.assertEqual(qualify(story, raw, pages)["status"], status)

    def test_absence_of_application_link_cannot_prove_closed_in_title(self):
        story, raw, pages = fixture()
        story.update(title="Stadium housing: none is open to apply", summary="No applications are open for these units.")
        result = qualify(story, raw, pages)
        self.assertIn("confirmation", result["title"])
        self.assertNotIn("No applications are open", result["summary"])

    def test_forecast_cannot_become_deadline(self):
        quote = "The new housing is forecast for occupancy on March 15, 2029."
        story, raw, pages = fixture(quote, quote)
        story.update(until="2029-03-15", date="March 15 application deadline", priority=1)
        result = qualify(story, raw, pages)
        self.assertIsNone(result["until"])
        self.assertIn("forecast", result["date"])
        self.assertGreaterEqual(result["priority"], 3)

    def test_unretrieved_evidence_cannot_survive_and_input_is_not_mutated(self):
        story, raw, pages = fixture()
        before = deepcopy(story)
        self.assertIsNotNone(qualify(story, raw, pages))
        self.assertEqual(story, before)
        raw["facts"][0]["url"] = "https://unretrieved.org"
        self.assertIsNone(qualify(story, raw, pages))

    def test_unsupported_date_in_description_is_qualified(self):
        story, raw, pages = fixture()
        story.update(summary="Apply before December 20, 2026.", details=["The operator is selected. Applications close January 10, 2027."])
        result = qualify(story, raw, pages)
        self.assertIn("confirmation", result["summary"])
        self.assertNotIn("January 10", " ".join(result["details"]))
        self.assertEqual(result["connections"], [])


if __name__ == "__main__":
    unittest.main()
