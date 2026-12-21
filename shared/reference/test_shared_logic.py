"""Shared contract tests for Python reference logic, fixtures, and i18n copy.

Run:
    python -m unittest discover -s shared/reference -v
"""

from __future__ import annotations

import json
import sys
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "shared" / "data"))
sys.path.insert(0, str(ROOT / "shared" / "reference"))

from generate_pharmacies import build_dataset, normalize_element  # noqa: E402
from opening_hours import is_open_at, is_open_at_instant  # noqa: E402
from ranking import haversine_km, rank_pharmacies  # noqa: E402

FIXTURES_PATH = ROOT / "shared" / "fixtures" / "contract_fixtures.json"
COPY_DIR = ROOT / "shared" / "copy"


def _parse_utc(iso_text: str) -> datetime:
    return datetime.fromisoformat(iso_text.replace("Z", "+00:00")).astimezone(
        timezone.utc
    )


class ContractFixtureTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.fixtures = json.loads(FIXTURES_PATH.read_text(encoding="utf-8"))

    def test_opening_hours_fixtures(self) -> None:
        for case in self.fixtures["openingHoursCases"]:
            with self.subTest(case=case["id"]):
                instant = _parse_utc(case["instantUtc"])
                actual = is_open_at_instant(case["openingHours"], instant)
                self.assertEqual(actual, case["expected"], msg=case.get("note"))

    def test_distance_fixtures(self) -> None:
        for case in self.fixtures["distanceCases"]:
            with self.subTest(case=case["id"]):
                actual = haversine_km(
                    case["lat1"], case["lon1"], case["lat2"], case["lon2"]
                )
                self.assertAlmostEqual(
                    actual, case["expectedKm"], delta=case["toleranceKm"]
                )

    def test_ranking_fixture(self) -> None:
        case = self.fixtures["rankingCase"]
        ranked = rank_pharmacies(
            case["pharmacies"], case["userLat"], case["userLon"]
        )
        self.assertEqual([r["id"] for r in ranked], case["expectedOrder"])


class OpeningHoursUnitTests(unittest.TestCase):
    def test_missing_and_empty_are_unknown(self) -> None:
        mon_10 = datetime(2026, 12, 14, 10, 0)
        self.assertIsNone(is_open_at(None, mon_10))
        self.assertIsNone(is_open_at("", mon_10))
        self.assertIsNone(is_open_at("   ", mon_10))

    def test_trailing_comment_supported(self) -> None:
        mon_10 = datetime(2026, 12, 14, 10, 0)
        self.assertTrue(
            is_open_at('Mo-Fr 08:00-20:00 "winter hours"', mon_10)
        )

    def test_finnish_holiday_dates(self) -> None:
        hours = "Mo-Su 09:00-21:00; PH off"
        for day in [
            (2026, 4, 6),    # Easter Monday
            (2026, 5, 14),   # Ascension Day
            (2026, 6, 19),   # Midsummer Eve
            (2026, 12, 24),  # Christmas Eve
            (2027, 1, 6),    # Epiphany
        ]:
            with self.subTest(day=day):
                self.assertFalse(is_open_at(hours, datetime(*day, 10, 0)))
        self.assertTrue(is_open_at(hours, datetime(2027, 1, 7, 10, 0)))


class DatasetUnitTests(unittest.TestCase):
    def test_normalize_node(self) -> None:
        record = normalize_element({
            "type": "node",
            "id": 1,
            "lat": 60.1699,
            "lon": 24.9384,
            "tags": {
                "name": "Example Apteekki",
                "addr:street": "Mannerheimintie",
                "addr:housenumber": "1",
                "addr:postcode": "00100",
                "addr:city": "Helsinki",
                "opening_hours": "Mo-Fr 08:00-20:00",
            },
        })
        self.assertIsNotNone(record)
        self.assertEqual(record["address"], "Mannerheimintie 1")
        self.assertEqual(record["openingHours"], "Mo-Fr 08:00-20:00")

    def test_normalize_way_uses_center_and_keeps_missing_hours(self) -> None:
        record = normalize_element({
            "type": "way",
            "id": 2,
            "center": {"lat": 61.5, "lon": 23.8},
            "tags": {"name": "No Hours Apteekki"},
        })
        self.assertIsNotNone(record)
        self.assertEqual(record["latitude"], 61.5)
        self.assertIsNone(record["openingHours"])

    def test_unnamed_and_unlocated_records_are_dropped(self) -> None:
        self.assertIsNone(
            normalize_element({"type": "node", "id": 3, "lat": 60.0, "lon": 24.0, "tags": {}})
        )
        self.assertIsNone(
            normalize_element({"type": "node", "id": 4, "tags": {"name": "Nowhere"}})
        )

    def test_build_dataset_dedupes_and_sorts(self) -> None:
        element = {
            "type": "node",
            "id": 5,
            "lat": 60.0,
            "lon": 24.0,
            "tags": {"name": "B Apteekki"},
        }
        other = {
            "type": "node",
            "id": 6,
            "lat": 60.1,
            "lon": 24.1,
            "tags": {"name": "A Apteekki"},
        }
        records = build_dataset([element, dict(element), other])
        self.assertEqual([r["name"] for r in records], ["A Apteekki", "B Apteekki"])


class CopyParityTests(unittest.TestCase):
    def test_locales_match_en_keys_and_have_no_em_dashes(self) -> None:
        en_data = json.loads((COPY_DIR / "en.json").read_text(encoding="utf-8"))
        en_keys = set(en_data.keys())
        for locale in ("en", "fi", "sv"):
            with self.subTest(locale=locale):
                data = json.loads(
                    (COPY_DIR / f"{locale}.json").read_text(encoding="utf-8")
                )
                self.assertEqual(set(data.keys()), en_keys)
                for key, value in data.items():
                    self.assertIsInstance(value, str)
                    self.assertTrue(value.strip(), msg=f"Empty value: {locale}.{key}")
                    self.assertNotIn("\u2014", value, msg=f"Em-dash in {locale}.{key}")


if __name__ == "__main__":
    unittest.main()
