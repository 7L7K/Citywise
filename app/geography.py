"""Offline city search and conservative named-area resolution.

Coordinates are approximate reference centers. These endpoints never transmit
queries or personal context to a geocoding service. Sources are in geo_data/README.
"""
from __future__ import annotations

import json
import math
import re
import unicodedata
from functools import lru_cache
from pathlib import Path

from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from .places import approximate_place

router = APIRouter()
DATA = Path(__file__).resolve().parent / "geo_data"


def normalize(value: str) -> str:
    value = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode().lower()
    return " ".join(re.sub(r"[^a-z0-9 ]", " ", value).split())


@lru_cache(maxsize=1)
def cities() -> list[dict]:
    result = json.loads((DATA / "cities.json").read_text())
    for item in result:
        item["_name"] = normalize(item["name"])
        item["_search"] = normalize(item["search"])
    return result


@lru_cache(maxsize=1)
def places() -> list[dict]:
    result = json.loads((DATA / "places.json").read_text())
    # GeoNames city entries also allow a known suburb/district outside the US.
    for city in cities():
        if city["country"] != "US":
            result.append({"name": city["name"], "lat": city["lat"], "lng": city["lng"],
                           "aliases": [], "code": "PPL"})
    for item in result:
        item["_names"] = list(dict.fromkeys(normalize(v) for v in [item["name"], *item.get("aliases", [])]
                                            if len(normalize(v)) >= 4))
    return result


@lru_cache(maxsize=1)
def ambiguous_city_labels():
    labels = {}
    for item in cities():
        labels.setdefault((item["country"],item["label"]),set()).add((round(item["lat"],4),round(item["lng"],4)))
    return {label for label,coordinates in labels.items() if len(coordinates)>1}


def public_city(item: dict) -> dict:
    result = {key: item[key] for key in ("name", "region", "country", "label", "lat", "lng")}
    result["ambiguous"] = (item["country"],item["label"]) in ambiguous_city_labels()
    return result


@router.get("/api/cities")
def search_cities(q: str = Query(default="", max_length=100)) -> list[dict]:
    query = normalize(q)
    if len(query) < 2:
        return []
    tokens = query.split()
    matches = [c for c in cities() if all(t in c["_search"].split() or
                                          any(w.startswith(t) for w in c["_search"].split())
                                          for t in tokens)]
    # Exact names beat short prefixes. Population resolves common place names.
    matches.sort(key=lambda c: (c["_name"] == query,
                                c["_name"] == " ".join(tokens[:-1]),
                                c["_name"].startswith(query),
                                c["population"]), reverse=True)
    return [public_city(item) for item in matches[:8]]


def distance_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    x = math.radians(lng2-lng1) * math.cos(math.radians((lat1+lat2)/2))
    y = math.radians(lat2-lat1)
    return math.hypot(x, y) * 6371


class LocateRequest(BaseModel):
    city: str = Field(max_length=160)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    places: list[str] = Field(default_factory=list, max_length=12)


def locate_place(city: str, lat: float, lng: float, place: str) -> dict | None:
    if not isinstance(place, str) or len(place) > 300:
        return None
    query = normalize(place)
    city_name = normalize(city.split(",")[0])
    if len(query) < 4 or query in {normalize(city), city_name, "citywide", "city wide"}:
        return None
    detroit = approximate_place(city, place)
    if detroit.get("lat") is not None and distance_km(lat, lng, detroit["lat"], detroit["lng"]) <= 45:
        return {"lat": detroit["lat"], "lng": detroit["lng"],
                "label": detroit["location_label"], "approximate": True, "source": "Local Detroit area reference"}
    matches = []
    padded = " " + query + " "
    for item in places():
        if abs(item["lat"]-lat) > .42:
            continue
        if distance_km(lat, lng, item["lat"], item["lng"]) > 45:
            continue
        # A city mentioned after an unknown venue must never become a venue pin.
        names = [name for name in item["_names"] if name != city_name and " " + name + " " in padded]
        if names:
            longest = max(names, key=len)
            matches.append((longest == query, len(longest), item))
    if not matches:
        return None
    matches.sort(key=lambda m: (m[0], m[1]), reverse=True)
    best = matches[0]
    # A repeated local name is insufficient evidence for choosing one location.
    tied = [m[2] for m in matches if m[:2] == best[:2]]
    if any(distance_km(best[2]["lat"], best[2]["lng"], p["lat"], p["lng"]) > 3 for p in tied):
        return None
    point = best[2]
    return {"lat": point["lat"], "lng": point["lng"], "label": "Approximate " + point["name"] + " area",
            "approximate": True, "source": "GeoNames · CC BY 4.0"}


@router.post("/api/locate")
def locate(req: LocateRequest) -> list[dict | None]:
    return [locate_place(req.city, req.lat, req.lng, place) for place in req.places]
