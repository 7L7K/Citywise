import unittest
from app.city import _project_references, DiscoveryRequest, _choose_pages

class OrganizerLeadTests(unittest.TestCase):
    def test_detroit_food_selling_refreshes_two_distinct_organizers_and_real_forms(self):
        refs=_project_references(DiscoveryRequest(city='Detroit, MI', query='Find pop-up customers for my baked goods', messages=['I teach and sell cakes on Instagram.']))
        urls=[r['url'] for r in refs]
        self.assertEqual(len(urls),3)
        self.assertTrue(any('jotform' in u for u in urls))
        self.assertTrue(any('acadetroit' in u for u in urls))
        self.assertTrue(any('google.com/forms' in u for u in urls))
        self.assertTrue(all(r['reference'] for r in refs))
        self.assertFalse(any('status' in r or 'facts' in r for r in refs))
    def test_explicit_eastern_market_preserves_closure_source_and_separate_form(self):
        refs=_project_references(DiscoveryRequest(city='Detroit', query='Find Eastern Market stalls for my cookies'))
        self.assertTrue(any('grow-your-business' in r['url'] for r in refs))
        self.assertTrue(any('google.com/forms' in r['url'] for r in refs))
    def test_unrelated_profiles_and_other_cities_do_not_receive_detroit_market_leads(self):
        for req in [DiscoveryRequest(city='Atlanta',query='Find pop-up markets for cookies'),DiscoveryRequest(city='Detroit',query='Find transit-friendly volunteering',messages=['I am a nurse.'])]:
            self.assertEqual(_project_references(req),[])
    def test_secondary_listing_cannot_take_a_primary_source_slot(self):
        _,chosen=_choose_pages([{'results':[{'url':'https://wisevoter.com/detroit/vendor-market','title':'Market now','score':1},{'url':'https://organizer.org/apply','title':'Application','score':.8}]}])
        self.assertEqual(chosen,['https://organizer.org/apply'])
