"""Open-now evaluation for the shared Finland pharmacy dataset.

Design rule, from the build plan: missing or unsupported hours mean
"unknown", never "closed". A nearby pharmacy must not silently disappear
because its OpenStreetMap opening_hours string uses syntax we do not
handle yet.

Timezone rule:
Always evaluate pharmacy opening hours in explicit Europe/Helsinki time
(EET UTC+2 / EEST UTC+3). Use `is_open_at_instant(opening_hours, instant)`
when starting from a timezone-aware datetime (e.g. UTC on CI runners).

Supported subset of the OSM opening_hours syntax:
- "24/7", also with a selector: "Mo-Su,PH 24/7"
- Day selectors: "Mo", "Mo-Fr", "Mo,We,Fr", wrapping ranges like "Fr-Mo"
- Public holidays for Finland: "PH off", "PH 10:00-16:00",
  "Su,PH 10:00-16:00" (Sunday or a public holiday), and
  "PH Su off" (a public holiday that falls on a Sunday)
- No day selector means every day: "08:00-20:00"
- One or more time ranges per rule: "Mo-Fr 08:00-12:00,13:00-20:00"
- Rules separated by semicolons, later rules overriding earlier ones
  for the days they apply to, as in OSM:
  "Mo-Fr 08:00-20:00; We off" is closed on Wednesday, and
  "Mo-Fr 08:00-20:00; PH 10:00-16:00" uses the shorter hours on
  public holidays instead of the weekday hours.
- Overnight ranges: "Fr 18:00-02:00" stays open into Saturday 02:00
- "Su off" and "Su closed"
- A trailing quoted comment: 'Mo-Fr 08:00-20:00 "winter hours"'

Finnish public holidays here are the 13 statutory holidays (New Year,
Epiphany, Good Friday, Easter Sunday, Easter Monday, May Day,
Ascension, Pentecost, Midsummer Day, All Saints, Independence Day,
Christmas Day, Boxing Day) plus Midsummer Eve and Christmas Eve.
The two eves are not statutory holidays, but they are non-working days
in practice and common holiday libraries list them with the public
holidays, which is how a pharmacy tagged "Su,PH" most likely means
them. This is a stated assumption for the repo README, not a silent
one: if the generated dataset shows pharmacies tagging the eves
separately, drop them from finnish_public_holidays().

Anything else (school-holiday "SH" rules, month or season rules,
open-ended "08:00+", sunrise/sunset) returns None, meaning unknown,
until a later version handles it deliberately. This module is the
reference implementation; the web and SwiftUI apps port the same
rules and the same test cases so both apps agree.
"""

from __future__ import annotations

import re
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

HELSINKI_TZ = ZoneInfo("Europe/Helsinki")

DAY_CODES = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
_DAY_INDEX = {code: i for i, code in enumerate(DAY_CODES)}

_DAY = r"(?:Mo|Tu|We|Th|Fr|Sa|Su)"
_SELECTOR = (
    rf"(?:PH\s+{_DAY}(?:\s*[-,]\s*{_DAY})*"
    rf"|{_DAY}\s+PH"
    rf"|PH"
    rf"|{_DAY}(?:\s*[-,]\s*(?:{_DAY}|PH))*)"
)
_RULE_RE = re.compile(
    r"^\s*"
    rf"(?P<days>{_SELECTOR})?"
    r"\s*"
    r"(?P<body>off|closed|24/7|"
    r"\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2}"
    r"(?:\s*,\s*\d{1,2}:\d{2}\s*-\s*\d{1,2}:\d{2})*)"
    r'(?:\s*"[^"]*")?'
    r"\s*$"
)


def _easter_sunday(year: int) -> date:
    """Western Easter Sunday (Anonymous Gregorian computus)."""
    a = year % 19
    b, c = divmod(year, 100)
    d, e = divmod(b, 4)
    f = (b + 8) // 25
    g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = divmod(c, 4)
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    month = (h + l - 7 * m + 114) // 31
    day = (h + l - 7 * m + 114) % 31 + 1
    return date(year, month, day)


def _saturday_between(year: int, month: int, first: int, last: int) -> date:
    for day in range(first, last + 1):
        candidate = date(year, month, day)
        if candidate.weekday() == 5:
            return candidate
    raise ValueError("no Saturday in range")  # cannot happen for FI rules


def finnish_public_holidays(year: int) -> set[date]:
    """Public holidays (PH) in Finland for one year. See module note
    on why Midsummer Eve and Christmas Eve are included."""
    easter = _easter_sunday(year)
    midsummer_day = _saturday_between(year, 6, 20, 26)
    # All Saints: Saturday between 31 October and 6 November.
    all_saints = next(
        d for d in (date(year, 10, 31) + timedelta(days=n) for n in range(7))
        if d.weekday() == 5
    )
    return {
        date(year, 1, 1),    # New Year's Day
        date(year, 1, 6),    # Epiphany
        easter - timedelta(days=2),   # Good Friday
        easter,                       # Easter Sunday
        easter + timedelta(days=1),   # Easter Monday
        date(year, 5, 1),    # May Day
        easter + timedelta(days=39),  # Ascension Day
        easter + timedelta(days=49),  # Pentecost
        midsummer_day - timedelta(days=1),  # Midsummer Eve (see note)
        midsummer_day,        # Midsummer Day
        all_saints,           # All Saints' Day
        date(year, 12, 6),   # Independence Day
        date(year, 12, 24),  # Christmas Eve (see note)
        date(year, 12, 25),  # Christmas Day
        date(year, 12, 26),  # Boxing Day
    }


def _parse_weekdays(selector: str) -> set[int] | None:
    """Weekday indexes (Monday=0) for a selector without PH, or None."""
    days: set[int] = set()
    for part in selector.split(","):
        part = part.strip()
        if "-" in part:
            start_code, end_code = [p.strip() for p in part.split("-", 1)]
            if start_code not in _DAY_INDEX or end_code not in _DAY_INDEX:
                return None
            start, end = _DAY_INDEX[start_code], _DAY_INDEX[end_code]
            current = start
            while True:
                days.add(current)
                if current == end:
                    break
                current = (current + 1) % 7
        elif part in _DAY_INDEX:
            days.add(_DAY_INDEX[part])
        else:
            return None
    return days


# A parsed selector: (weekdays or None for every day, ph_mode) where
# ph_mode is "ignore" (weekdays decide), "only" (public holidays
# decide), "or" (weekday or public holiday), or "and" (public holiday
# falling on one of the weekdays).
Selector = tuple[set[int] | None, str]


def _parse_selector(selector: str | None) -> Selector | None:
    if selector is None:
        return (None, "ignore")
    text = selector.strip()
    if text == "PH":
        return (set(), "only")
    parts = text.split()
    if len(parts) == 2 and "PH" in parts:
        # "PH Su" / "Su PH": public holiday on that weekday.
        weekday_part = parts[0] if parts[1] == "PH" else parts[1]
        days = _parse_weekdays(weekday_part)
        return None if days is None else (days, "and")
    if len(parts) != 1:
        return None
    pieces = [p.strip() for p in text.split(",")]
    if "PH" in pieces:
        pieces.remove("PH")
        if not pieces:
            return (set(), "only")
        days = _parse_weekdays(",".join(pieces))
        return None if days is None else (days, "or")
    days = _parse_weekdays(text)
    return None if days is None else (days, "ignore")


def _selector_matches(selector: Selector, day: date) -> bool:
    days, ph_mode = selector
    weekday_matches = days is None or day.weekday() in days
    if ph_mode == "ignore":
        return weekday_matches
    is_holiday = day in finnish_public_holidays(day.year)
    if ph_mode == "only":
        return is_holiday
    if ph_mode == "or":
        return weekday_matches or is_holiday
    return weekday_matches and is_holiday  # "and"


def _parse_time(text: str, *, allow_24: bool) -> time | None:
    hour_text, minute_text = text.strip().split(":")
    hour, minute = int(hour_text), int(minute_text)
    if minute > 59:
        return None
    if hour == 24 and minute == 0 and allow_24:
        return time(0, 0)  # sentinel handled by the caller via raw text
    if hour > 23:
        return None
    return time(hour, minute)


Range = tuple[time, time, bool]  # start, end, ends_at_midnight_24


def _parse_rules(value: str) -> list[tuple[Selector, list[Range]]] | None:
    """Parse into [(selector, ranges)] or None for unsupported syntax,
    so the caller can answer "unknown" instead of guessing."""
    rules: list[tuple[Selector, list[Range]]] = []
    for raw_rule in value.split(";"):
        if not raw_rule.strip():
            continue
        match = _RULE_RE.match(raw_rule)
        if not match:
            return None
        selector = _parse_selector(match.group("days"))
        if selector is None:
            return None
        body = match.group("body").strip()
        if body in ("off", "closed"):
            rules.append((selector, []))
            continue
        if body == "24/7":
            rules.append((selector, [(time(0, 0), time(0, 0), True)]))
            continue
        ranges: list[Range] = []
        for raw_range in body.split(","):
            start_text, end_text = raw_range.split("-", 1)
            start = _parse_time(start_text, allow_24=False)
            ends_24 = end_text.strip() == "24:00"
            end = _parse_time(end_text, allow_24=True)
            if start is None or end is None:
                return None
            if start == end and not ends_24:
                return None
            ranges.append((start, end, ends_24))
        rules.append((selector, ranges))
    return rules or None


def _effective_ranges(
    rules: list[tuple[Selector, list[Range]]], day: date
) -> list[Range]:
    """Ranges in force on `day`: the last matching rule wins, so a
    later "off" or shorter-hours rule overrides earlier ones."""
    effective: list[Range] = []
    for selector, ranges in rules:
        if _selector_matches(selector, day):
            effective = ranges
    return effective


def is_open_at_instant(opening_hours: str | None, instant: datetime) -> bool | None:
    """Evaluate `opening_hours` for a timezone-aware instant in Europe/Helsinki.

    Naive datetimes are assumed to be UTC before conversion to Europe/Helsinki.
    """
    if instant.tzinfo is None:
        instant = instant.replace(tzinfo=timezone.utc)
    local_moment = instant.astimezone(HELSINKI_TZ).replace(tzinfo=None)
    return is_open_at(opening_hours, local_moment)


def is_open_at(opening_hours: str | None, moment: datetime) -> bool | None:
    """True if open, False if closed, None if unknown at `moment`.

    `moment` is a naive local datetime in Europe/Helsinki time.
    If `moment` is timezone-aware, it is converted to Europe/Helsinki first.
    """
    if moment.tzinfo is not None:
        moment = moment.astimezone(HELSINKI_TZ).replace(tzinfo=None)
    if not opening_hours or not opening_hours.strip():
        return None
    value = opening_hours.strip()
    if value == "24/7":
        return True
    rules = _parse_rules(value)
    if rules is None:
        return None

    now = moment.time().replace(second=0, microsecond=0)
    today = moment.date()
    yesterday = today - timedelta(days=1)

    # Overnight spill from yesterday, e.g. "Fr 18:00-02:00" at Sat 01:00.
    for start, end, ends_24 in _effective_ranges(rules, yesterday):
        if not ends_24 and end < start and now < end:
            return True

    for start, end, ends_24 in _effective_ranges(rules, today):
        if ends_24:
            if now >= start:
                return True
        elif end > start:
            if start <= now < end:
                return True
        else:  # overnight range starting today
            if now >= start:
                return True
    return False
