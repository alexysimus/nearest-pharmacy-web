# Architecture Decision Records (ADRs) - Web

## ADR-001: Bundled Offline OSM Snapshot Instead of Live Overpass Queries
- **Context:** Finding a pharmacy should work reliably offline, without API keys, rate limits, or third-party outages.
- **Decision:** Generate `shared/data/pharmacies.json` once from OpenStreetMap Overpass (`amenity=pharmacy`, Finland) and bundle the identical JSON file into both the Web and iOS repositories.
- **Consequences:** Instant offline startup and zero network leakage of user coordinates to search APIs. Trade-off: OSM coverage is community-maintained and may differ slightly from the official Fimea pharmacy register; the footer discloses this transparently.

## ADR-002: Unknown Hours Never Treated as Closed
- **Context:** Many OSM pharmacy records either omit `opening_hours` or use edge-case syntax (`SH`, seasonal ranges, open-ended `08:00+`).
- **Decision:** Unsupported or missing `opening_hours` always return `unknown` (`null`), never `closed`.
- **Consequences:** Users are never misled into thinking a real pharmacy is closed just because a parser lacks a rule. When `Open now` is toggled on, only confirmed-open pharmacies remain; the empty state explains this and offers `Show all`.

## ADR-003: Explicit `Europe/Helsinki` Timezone Evaluation
- **Context:** Automated CI runners (GitHub Actions Linux/macOS) run in UTC, not Finnish local time.
- **Decision:** Every evaluator converts instants explicitly to `Europe/Helsinki` (`Intl.DateTimeFormat` on Web) before evaluating weekdays, overnight spills, and Finnish public holidays.
- **Consequences:** Deterministic results regardless of device or runner timezone.

## ADR-004: Including Midsummer Eve and Christmas Eve in `PH`
- **Context:** Formally Finland has 13 statutory public holidays; Midsummer Eve and Christmas Eve are de facto non-working days commonly grouped with `PH` in opening-hours data.
- **Decision:** Include both eves in `finnish_public_holidays()` and document this assumption explicitly here and in `shared/reference/opening_hours.py`.
- **Consequences:** Matches how Finnish pharmacies typically apply `Su,PH` rules.

## ADR-005: On-Device Privacy & Leaflet/Carto Map Tile Boundary
- **Context:** Healthcare-adjacent utilities should minimize data exposure while still offering clear spatial orientation like familiar transit and map apps.
- **Decision:** Keep exact GPS coordinates strictly on-device in memory, with zero trackers, zero cookies, and zero search/routing API calls. Use **Leaflet (~40 KB gz) with Carto Positron pale Nordic raster tiles** covering all of Finland on demand (no API key). Send tile requests with `referrerPolicy="no-referrer"`, display `© OpenStreetMap` attribution, and fall back gracefully to the full offline 765-pharmacy list when tiles fail or the device is offline. External `Directions` links open only on explicit user tap.
- **Consequences:** Immediate spatial clarity and calm visual fit with Treat-aligned Nordic styling, paired with an honest, explicit privacy boundary: viewing the map online fetches standard viewport tile images (exposing IP + approximate map area to the tile host, never exact GPS coordinates or search queries).

## ADR-007: Lightweight Nordic Local Search Without Heavy Fuzzy Libraries
- **Context:** Searching 765 Finnish pharmacies should forgive missing diacritics (`toolo`), joined compound words (`yliopistonapteekki`), minor Finnish typos (`tolo`, `kampi`), and Swedish city names (`Helsingfors`), without shipping unnecessary bundle weight or opaque ranking.
- **Decision:** Implement ~45 lines of deterministic, zero-dependency TypeScript (mirrored cleanly in Swift for iOS): Unicode NFD diacritic folding, multi-token AND filtering, compact no-space matching, repeated-letter collapse + bounded Damerau-Levenshtein distance <= 1 for tokens >= 4 chars, and 6 FI/SV major-city aliases. Preserve distance-ascending order.
- **Consequences:** Fast, predictable, easy to unit test and port 1:1 across platforms, avoiding Fuse.js or semantic-intent over-engineering for a 765-item catalog.
