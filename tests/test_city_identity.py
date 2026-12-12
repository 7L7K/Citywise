import unittest
from app.geography import search_cities

class CityIdentityTests(unittest.TestCase):
    def test_same_named_philippine_cities_have_regions_and_distinct_locations(self):
        cities=[c for c in search_cities('San Jose Philippines') if c['country']=='PH' and c['name']=='San Jose']
        self.assertGreaterEqual(len(cities),3)
        self.assertTrue(all(c['ambiguous'] and c['region'] for c in cities))
        self.assertEqual(len({(c['lat'],c['lng']) for c in cities}),len(cities))
    def test_same_named_us_towns_are_marked_ambiguous(self):
        cities=search_cities('Salem AR')
        self.assertGreaterEqual(len(cities),2)
        self.assertTrue(all(c['ambiguous'] for c in cities))
        self.assertFalse(search_cities('Detroit MI')[0]['ambiguous'])
