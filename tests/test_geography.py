"""Offline geographic contract tests. No provider calls or external requests."""
import unittest

import httpx
from fastapi import FastAPI

from app.geography import locate_place, router, search_cities


class GeographyTests(unittest.TestCase):
    def test_detroit_is_ranked_ahead_of_other_detroit_places(self):
        result = search_cities("Detroit")
        self.assertEqual(result[0]["label"], "Detroit, MI")
        self.assertAlmostEqual(result[0]["lat"], 42.348)
        self.assertLessEqual(len(result), 8)

    def test_state_name_disambiguates_city(self):
        self.assertEqual(search_cities("Detroit Oregon")[0]["region"], "OR")
        self.assertEqual(search_cities("Atlanta Georgia")[0]["region"], "GA")
        self.assertEqual(search_cities("Portland ME")[0]["region"], "ME")

    def test_world_cities_and_country_aliases(self):
        self.assertEqual(search_cities("London UK")[0]["country"], "GB")
        self.assertEqual(search_cities("Paris France")[0]["country"], "FR")
        self.assertEqual(search_cities("Toronto")[0]["country"], "CA")

    def test_common_names_of_consolidated_cities(self):
        self.assertEqual(search_cities("Indianapolis")[0]["label"], "Indianapolis, IN")
        self.assertEqual(search_cities("Nashville")[0]["label"], "Nashville, TN")
        self.assertAlmostEqual(search_cities("New York City")[0]["lat"], 40.71427)

    def test_known_places_resolve_with_honest_approximation(self):
        for city, lat, lng, name in [("Atlanta, GA", 33.749, -84.388, "Piedmont Park, Midtown"),
                                      ("Chicago, IL", 41.878, -87.629, "Hyde Park"),
                                      ("Detroit, MI", 42.348, -83.065, "Eastern Market")]:
            result = locate_place(city, lat, lng, name)
            self.assertIsNotNone(result)
            self.assertTrue(result["approximate"])
            self.assertIn("Approximate", result["label"])

    def test_place_resolution_does_not_cross_cities_or_invent_locations(self):
        self.assertIsNone(locate_place("Atlanta, GA", 33.749, -84.388, "Hyde Park"))
        self.assertIsNone(locate_place("Chicago, IL", 41.878, -87.629, "Piedmont Park"))
        self.assertIsNone(locate_place("Atlanta, GA", 33.749, -84.388, "Invented example hall"))
        self.assertIsNone(locate_place("Atlanta, GA", 33.749, -84.388, "Invented example hall, Atlanta"))
        self.assertIsNone(locate_place("Atlanta, GA", 33.749, -84.388, "Atlanta"))
        self.assertIsNone(locate_place("Detroit, OR", 44.734, -122.152, "Eastern Market"))

    def test_short_or_unknown_city_search_is_empty(self):
        self.assertEqual(search_cities(""), [])
        self.assertEqual(search_cities("a"), [])
        self.assertEqual(search_cities("No Such Town Examplezzzz"), [])


class GeographyHttpTests(unittest.IsolatedAsyncioTestCase):
    async def test_city_search_and_ordered_location_results(self):
        app = FastAPI()
        app.include_router(router)
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as client:
            search = await client.get("/api/cities", params={"q": "Chicago, IL"})
            self.assertEqual(search.status_code, 200)
            self.assertEqual(search.json()[0]["label"], "Chicago, IL")
            found = await client.post("/api/locate", json={"city": "Chicago, IL", "lat": 41.878, "lng": -87.629,
                                                          "places": ["Hyde Park", "Unknown example hall"]})
            self.assertEqual(found.status_code, 200)
            self.assertEqual(len(found.json()), 2)
            self.assertIsNotNone(found.json()[0])
            self.assertIsNone(found.json()[1])
            invalid = await client.post("/api/locate", json={"city": "Chicago", "lat": 1000, "lng": 0, "places": []})
            self.assertEqual(invalid.status_code, 422)


if __name__ == "__main__":
    unittest.main()
