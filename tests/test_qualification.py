"""Source and profile boundaries from qualification. All tests use synthetic fixtures."""
from unittest import TestCase
from app.city import _qualify_personal_context, _project_references, DiscoveryRequest, clean_story
from app.evidence import qualify

class SourceBoundaries(TestCase):
    def test_interest_deadline_and_event_remain_separate(self):
        quote = "Registration deadline 12/31/2026 for the independent vendor interest form."
        url = "https://example.org/register"
        pages={url:{"content":quote+" The event takes place February 7, 2027."}}
        item={"text":"Registration deadline is listed.","url":url,"evidence":quote}
        raw={"facts":[item],"date_evidence":item}
        story={"title":"Local vendor interest form","facts":[item],"date":"Timing needs confirmation","until":"2026-12-31",
               "summary":"Interest is due December 31, 2026 for the event on Feb 7, 2027.","status":"Check first","details":[],"priority":2}
        result=qualify(story,raw,pages)
        self.assertIn("Interest form deadline",result["date"])
        self.assertIn("December 31, 2026",result["date"])
        self.assertIn("Feb 7",result["summary"])
        self.assertEqual(result["status"],"Check first")
        self.assertEqual(result["facts"][-1]["url"],url)

    def test_different_page_cannot_authorize_a_pin(self):
        url="https://example.org/permits"
        quote="Plans must be reviewed before starting work."
        story=clean_story({"title":"Citywide review","place":"Corktown, Detroit","facts":[{"url":url,"text":quote,"evidence":quote}]},
            {url:{"content":quote},"https://example.org/bar":{"content":"Bars in Corktown, Detroit."}},"Detroit, MI")
        self.assertIsNone(story["lat"])
        self.assertFalse(story["map_eligible"])

    def test_missing_kitchen_is_a_question_not_a_personal_fact(self):
        s={"title":"Rent a commercial kitchen to qualify for markets","reason":"As a home-based baker, ask about rentals.",
           "facts":[{"text":"Commercial kitchen required."}],"unknowns":[]}
        result=_qualify_personal_context(s,"I sell baked goods.")
        self.assertNotIn('as a home-based baker',result['reason'].lower())
        self.assertIn("if you bake at home",result['reason'])
        self.assertIn("Ask whether",result['title'])
        self.assertEqual(result['suitability'],'Check first')

    def test_old_or_negated_business_does_not_steer_a_stadium_question(self):
        for message,removed in [('I do not own a business.',[]),('I run a catering business.',['Small business'])]:
            req=DiscoveryRequest(city='Detroit, MI',messages=[message],removed=removed,query='What does AlumniFi Field mean for me?')
            self.assertFalse(any('oakviewgroup' in s['url'] for s in _project_references(req)))
