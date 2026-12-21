"""Generate the shared Finland pharmacy dataset from OpenStreetMap.

Run this once (it needs internet), then commit the resulting
pharmacies.json to the public repo. Both the web app and the SwiftUI app
bundle that same JSON file, so they return identical results offline
and neither depends on a live API, an API key, or a third party being up
on the day the application is reviewed.

Usage:
    python generate_pharmacies.py            # writes pharmacies.json
    python generate_pharmacies.py out.json   # custom output path

Data: (c) OpenStreetMap contributors, ODbL. Credit that in both apps
and in the repo README.

Known limits to state honestly in the README: OpenStreetMap coverage is
community-maintained and will not match the Fimea register exactly, and
some records lack opening hours. Missing hours stay in the dataset and
are shown as "hours unknown", never as closed.
"""

from __future__ import annotations

import json
import sys
import urllib.parse
import urllib.request
from pathlib import Path

OVERPASS_URLS = [
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]
QUERY = """
[out:json][timeout:180];
area["ISO3166-1"="FI"][admin_level=2]->.fi;
(
  node["amenity"="pharmacy"](area.fi);
  way["amenity"="pharmacy"](area.fi);
  relation["amenity"="pharmacy"](area.fi);
);
out center tags;
""".strip()


def _first(tags: dict, *keys: str) -> str | None:
    for key in keys:
        value = (tags.get(key) or "").strip()
        if value:
            return value
    return None


def normalize_element(element: dict) -> dict | None:
    """Turn one Overpass element into a dataset record, or None to skip."""
    tags = element.get("tags") or {}
    name = _first(tags, "name", "name:fi", "name:sv", "operator")
    if not name:
        return None
    center = element.get("center") or element
    lat, lon = center.get("lat"), center.get("lon")
    if lat is None or lon is None:
        return None
    street = _first(tags, "addr:street")
    house_number = _first(tags, "addr:housenumber")
    address_line = " ".join(p for p in [street, house_number] if p) or None
    return {
        "id": f"{element.get('type', 'node')}/{element.get('id')}",
        "name": name,
        "latitude": round(float(lat), 6),
        "longitude": round(float(lon), 6),
        "address": address_line,
        "postcode": _first(tags, "addr:postcode"),
        "city": _first(tags, "addr:city", "addr:municipality"),
        "openingHours": _first(tags, "opening_hours"),
        "phone": _first(tags, "phone", "contact:phone"),
        "website": _first(tags, "website", "contact:website"),
    }


def build_dataset(elements: list[dict]) -> list[dict]:
    """Normalize, drop unusable records, dedupe by OSM id, sort by name."""
    by_id: dict[str, dict] = {}
    for element in elements:
        record = normalize_element(element)
        if record is not None:
            by_id.setdefault(record["id"], record)
    return sorted(by_id.values(), key=lambda r: (r["name"].casefold(), r["id"]))


def fetch_elements() -> list[dict]:
    body = urllib.parse.urlencode({"data": QUERY}).encode("utf-8")
    last_error: Exception | None = None
    for url in OVERPASS_URLS:
        request = urllib.request.Request(
            url,
            data=body,
            headers={"User-Agent": "nearest-pharmacy-dataset/1.0 (candidate project)"},
        )
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                payload = json.loads(response.read().decode("utf-8"))
            print(f"Fetched from {url}")
            return payload.get("elements", [])
        except Exception as exc:
            print(f"Mirror failed ({url}): {exc}", file=sys.stderr)
            last_error = exc
    raise RuntimeError(f"All Overpass mirrors failed: {last_error}")


def print_stats(records: list[dict]) -> None:
    total = len(records)
    def share(field: str) -> str:
        count = sum(1 for r in records if r.get(field))
        pct = (100 * count / total) if total else 0
        return f"{count}/{total} ({pct:.0f}%)"
    print(f"Pharmacies kept: {total}")
    print(f"  with opening hours: {share('openingHours')}")
    print(f"  with street address: {share('address')}")
    print(f"  with city: {share('city')}")
    print(f"  with phone: {share('phone')}")
    print("Eyeball a few known Helsinki pharmacies in the output before")
    print("trusting it, and compare the total against the Fimea register")
    print("(800+ pharmacies) to describe coverage honestly in the README.")


def main(argv: list[str]) -> int:
    output = Path(argv[1]) if len(argv) > 1 else Path("pharmacies.json")
    records = build_dataset(fetch_elements())
    if not records:
        print("No records returned; not writing an empty dataset.", file=sys.stderr)
        return 1
    output.write_text(
        json.dumps(records, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"Wrote {output}")
    print_stats(records)
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
