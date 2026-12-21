"""Distance and ranking helpers for Nearest Pharmacy.

Shared reference implementation mirrored identically in Web (TypeScript)
and iOS (Swift).
"""

from __future__ import annotations

import math
from typing import Iterable

EARTH_RADIUS_KM = 6371.0

DEFAULT_LOCATION = {
    "id": "helsinki-central",
    "name": "Helsinki Central",
    "latitude": 60.1699,
    "longitude": 24.9384,
}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Great-circle distance between two WGS84 coordinates in kilometers."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    sin_half_phi = math.sin(d_phi / 2.0)
    sin_half_lambda = math.sin(d_lambda / 2.0)
    a = sin_half_phi * sin_half_phi + (
        math.cos(phi1) * math.cos(phi2) * sin_half_lambda * sin_half_lambda
    )
    a = min(1.0, max(0.0, a))
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return EARTH_RADIUS_KM * c


def rank_pharmacies(
    pharmacies: Iterable[dict],
    user_lat: float,
    user_lon: float,
) -> list[dict]:
    """Return pharmacies sorted by distance ascending, tie-broken by (name.casefold(), id)."""
    ranked: list[dict] = []
    for item in pharmacies:
        dist = haversine_km(user_lat, user_lon, item["latitude"], item["longitude"])
        entry = dict(item)
        entry["distanceKm"] = dist
        ranked.append(entry)
    ranked.sort(key=lambda r: (r["distanceKm"], r["name"].casefold(), r["id"]))
    return ranked
