# Product Specification: Nearest Pharmacy (Web)

Offline-first web app for finding the nearest pharmacy in Finland. Shares the exact dataset, opening-hours rules, fixtures, copy, and design tokens in `shared/` with the sibling SwiftUI app (`alexysimus/nearest-pharmacy-ios`).

## 1. Layout (Option B: Split / Sheet Hybrid)

- **Desktop (`>= 1024px`):** Side-by-side Split View.
  - Left panel: Calm ambient header with `FI | EN | SV` toggle, location status bar (`Use my location`, `Change location`), search box, `Open now` filter + result count, top 10 pharmacy cards + `Show more` button, privacy & ODbL footer.
  - Right panel: Full-height interactive Leaflet map (OpenStreetMap standard tiles with subtle calm Nordic CSS filter) covering all of Finland, status-colored pharmacy pins, user location marker, `Locate me` button, linked `© OpenStreetMap contributors` attribution, and inline offline notice if tiles cannot load.
- **Mobile (`< 1024px`):** Seamless Map + Bottom Sheet with drag pill merged directly into the Nordic gradient header:
  - Collapsed (~76px visible: pill + title + count only; language toggle stays inside expanded body).
  - 1-tap pill toggle between **Collapsed** and **75% expanded** (keeping top 25% of map visible).
  - Slow drag stops freely anywhere; fast flick up/down snaps to **75%** (or 92% ceiling) / **Collapsed**.
- **Bidirectional Map-List Sync:** Selecting a pharmacy card pans the map smoothly (`flyTo`) — offset upward on mobile via pixel projection so the pin stays centered in the visible map strip above the bottom sheet — and highlights its pin. Clicking a map pin highlights the marker and opens the detail modal directly without expanding the nearby list.

## 2. Modals & Flows

1. **Manual Location Picker (Modal)**
   - City presets (localized in `EN` / `FI` / `SV`):
     - Helsinki Central / Helsingin keskusta / Helsingfors centrum (`60.1699, 24.9384`)
     - Espoo, Tapiola / Esbo, Hagalund (`60.1756, 24.8058`)
     - Tampere / Tammerfors (`61.4978, 23.7610`)
     - Turku / Åbo (`60.4518, 22.2666`)
     - Oulu / Uleåborg (`65.0121, 25.4651`)
   - Custom latitude/longitude input with basic validation.
2. **Pharmacy Detail Modal**
   - Name, status badge, formatted distance, full address (`address`, `postcode`, `city`).
   - Canonical OSM `opening_hours` formatted and localized at render time (multiline `EN` / `FI` / `SV`, preserving quoted comments verbatim) + note that evaluation uses `Europe/Helsinki` time.
   - Explicit actions: `Directions` (external OpenStreetMap link), `Call` (when phone present), `Website` (when website present, `rel="noopener noreferrer"`).

## 3. Core States

- **Default / GPS Not Requested:** Never block first load with a browser permission prompt. Falls back cleanly to Helsinki Central (`60.1699, 24.9384`) with a clear banner, 1-tap `Use my location`, and `Change location`.
- **GPS Granted:** Coordinates stored in memory only; banner shows `Using your location`; map centers on user.
- **GPS Denied / Unavailable:** Graceful fallback banner + manual picker CTA.
- **Offline / Tile Load Failure:** Pharmacy list, search, and `Open now` continue working immediately; map area shows a clear inline offline message instead of a blank grid.
- **Empty (`Open now` or Search):** Self-explaining message with a 1-tap `Show all` / reset CTA.
- **Missing / Unsupported Hours:** Always rendered as `Hours unknown` (amber badge) — never `Closed`.

## 4. Shared Data, Ranking & Nordic Search Contract

- **Data source:** `shared/data/pharmacies.json` (765 Finnish pharmacies from OSM Overpass API).
- **Time zone:** Explicit `Europe/Helsinki` (EET UTC+2 / EEST UTC+3).
- **Distance:** Great-circle Haversine distance (`R = 6371.0 km`).
- **Sorting:** Distance ascending; deterministic tie-break by `(name.casefold(), id)`.
- **Formatting:** Under 1 km rounded to nearest 10 m (`350 m`); 1 km and above with 1 decimal using app-selected locale (`1.9 km` EN, `1,9 km` FI/SV).
- **Nordic Local Search (~45 lines, zero dependencies):**
  - Unicode NFD diacritic folding (`ä -> a`, `ö -> o`, `å -> a`).
  - Multi-token AND match across `name`, `address`, `postcode`, and `city` preserving distance order.
  - Compact no-space match (`yliopistonapteekki` -> `Yliopiston apteekki`).
  - Finnish double-letter collapse + bounded Damerau-Levenshtein distance <= 1 for tokens >= 4 chars (`tolo` -> `Töölön apteekki`, `kampi` -> `Kampin apteekki`).
  - FI/SV major-city aliases (`helsingfors <-> helsinki`, `esbo <-> espoo`, `vanda <-> vantaa`, `åbo <-> turku`, `tammerfors <-> tampere`, `uleåborg <-> oulu`).
