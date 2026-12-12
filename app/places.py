"""Offline approximate Detroit locations for a city-level discovery map.

These are area or venue-area centers, not routing coordinates or exact addresses.
Unknown places and other cities deliberately remain unlocated.
"""
from __future__ import annotations

import re

# (names, latitude, longitude, area label). More specific places come first.
DETROIT_AREAS = [
    (("eastern market", "shed 3", "shed 5"), 42.349, -83.041, "Eastern Market"),
    (("michigan central", "book depository"), 42.329, -83.078, "Michigan Central"),
    (("techtown", "tech town", "industry innovation center", "461 burroughs"), 42.367, -83.073, "TechTown / New Center"),
    (("wayne state",), 42.359, -83.067, "Wayne State / Midtown"),
    (("alumnifi field", "detroit city fc", "dcfc stadium", "20th street stadium"), 42.330, -83.088, "Southwest Detroit stadium area"),
    (("bamboo midtown", "950 selden"), 42.347, -83.065, "Midtown"),
    (("mexicantown", "mexican town"), 42.322, -83.093, "Mexicantown"),
    (("delray", "bridging neighborhoods"), 42.297, -83.115, "Delray"),
    (("corktown",), 42.331, -83.074, "Corktown"),
    (("southwest detroit",), 42.310, -83.105, "Southwest Detroit"),
    (("new center",), 42.369, -83.076, "New Center"),
    (("midtown",), 42.348, -83.060, "Midtown"),
    (("downtown", "city hall", "coleman a young", "hart plaza"), 42.331, -83.047, "Downtown"),
    (("riverfront", "riverwalk"), 42.329, -83.029, "Detroit Riverfront"),
    (("jefferson chalmers", "jefferson-chalmers"), 42.373, -82.945, "Jefferson Chalmers"),
    (("east english village",), 42.422, -82.945, "East English Village"),
    (("grandmont", "rosedale"), 42.404, -83.222, "Grandmont Rosedale"),
    (("avenue of fashion", "livernois"), 42.433, -83.141, "Avenue of Fashion"),
]


def approximate_place(city: str, place: str) -> dict:
    normalized_city = re.sub(r"[^a-z ]", " ", city.lower())
    normalized_city = " ".join(normalized_city.split())
    accepted_cities = {"detroit", "detroit mi", "detroit michigan", "detroit mi usa", "detroit michigan usa",
                       "detroit united states", "detroit michigan united states", "detroit mi united states"}
    if normalized_city not in accepted_cities:
        return {"lat": None, "lng": None, "approximate": False}
    normalized_place = " ".join(str(place).lower().split())
    for names, lat, lng, label in DETROIT_AREAS:
        if any(re.search(r"(?<![a-z])" + re.escape(name) + r"(?![a-z])", normalized_place) for name in names):
            return {"lat": lat, "lng": lng, "approximate": True, "location_label": "Approximate " + label + " area"}
    return {"lat": None, "lng": None, "approximate": False}
