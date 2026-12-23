# Nearest Pharmacy (Finland) - Web App

You just received a prescription and need to know which pharmacy near you is open right now, especially in the evening, on a weekend, or on a public holiday. In Finland, electronic prescriptions go to the national Prescription Centre (*Reseptikeskus*) and can be dispensed at any pharmacy, so finding an open one nearby is the final step after a consultation (this is an independent utility with no affiliation to any healthcare provider).

Sibling iOS app (native SwiftUI sharing the exact same `shared/` contract):
**[alexysimus/nearest-pharmacy-ios](https://github.com/alexysimus/nearest-pharmacy-ios)**

Live Demo (GitHub Pages):
**[alexysimus.github.io/nearest-pharmacy-web](https://alexysimus.github.io/nearest-pharmacy-web/)**

## Privacy Posture

- **On-device location only:** Coordinates come from the browser Geolocation API only after you tap `Use location` or `Locate me`. Location stays strictly in memory on your device and is never sent to any search or routing API.
- **No account, no trackers, no cookies:** Zero analytics SDKs and zero API keys.
- **Offline-first dataset:** All 765 pharmacies ship with the app bundle. Opening hours, distance sorting, and search work offline.
- **Minimal map tile requests:** Map tiles load on demand from OpenStreetMap (`tile.openstreetmap.org`) with `referrerPolicy="strict-origin-when-cross-origin"` (origin only, per OSMF Tile Usage Policy) and visible linked `© OpenStreetMap contributors` attribution.
- **Explicit external handoff:** Directions, phone calls (`tel:`), and pharmacy websites open only when you tap them.

## Quick Start

```bash
npm install
npm run dev
```

Run tests and production build:

```bash
python -m unittest discover -s shared/reference -v
npm test
npm run build
```

## Architecture

- **`src/`** — React + TypeScript + Tailwind CSS + Vite + Vitest + Leaflet (OpenStreetMap standard tiles with calm Nordic CSS styling).
- **`shared/data/pharmacies.json`** — Offline snapshot of **765 Finnish pharmacies** generated once from OpenStreetMap Overpass API (`amenity=pharmacy`, `ISO3166-1=FI`).
- **`shared/fixtures/contract_fixtures.json`** — Cross-platform test vectors verified by Python (`unittest`), Web (`Vitest`), and iOS (`XCTest`).
- **`shared/copy/{en,fi,sv}.json`** — English canonical strings + Finnish and Finland-Swedish translations with automated key-parity tests.
- **`shared/tokens/design_tokens.json`** — Single source of truth for the calm Nordic medical palette shared across Web and iOS.
- **`docs/`** — Product specification ([spec.md](docs/spec.md)) and Architecture Decision Records ([decisions.md](docs/decisions.md)).

## Key Design Decisions

- **Adaptive Split / Sheet Layout:** Side-by-side Split View on desktop (`>= 1024px`) and seamless Map + Bottom Sheet on mobile (compact ~76px collapsed bar, 1-tap toggle to 75%, free drag stop, velocity flick).
- **Privacy & Offline Resilience:** Exact GPS coordinates stay strictly in memory on the device. Map tiles load on demand from OpenStreetMap (`tile.openstreetmap.org`) with `referrerPolicy="strict-origin-when-cross-origin"` (origin only, per OSMF Tile Usage Policy) and visible linked `© OpenStreetMap contributors` attribution; if offline, all 765 pharmacies remain searchable and ranked with zero errors.
- **Honest Hours Evaluation:** Opening hours are always evaluated in explicit `Europe/Helsinki` time, including Finnish public holidays. Missing or unsupported OSM syntax always shows `Hours unknown` (never `Closed`).
- **Lightweight Nordic Search:** Zero-dependency search supporting diacritic folding (`toolo` -> `Töölön apteekki`), compact no-space match (`yliopistonapteekki`), Finnish double-letter/1-typo tolerance (`tolo`, `kampi`), and FI/SV city aliases (`Helsingfors` <-> `Helsinki`).

## Languages

UI copy, city presets, distance formatting (`1.9 km` EN vs `1,9 km` FI/SV), and opening hours are localized across **English, Finnish, and Swedish** (Swedish is a national language of Finland).

## Data Provenance & Honest Limits

- **Source & date:** Snapshot of **765 Finnish pharmacies** generated on **2026-12-21** from the OpenStreetMap Overpass API (`amenity=pharmacy`, `ISO3166-1=FI`). Data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL).
- **Opening-hours coverage:** **623 of 765** records include an `opening_hours` tag (**142 missing**, 18.6%). Of those 623 tags, **590 parse cleanly (94.7%)**; **33** use unsupported syntax (such as seasonal or school-holiday rules) and are always shown as `Hours unknown` rather than `Closed`.
- **Opening hours can be wrong:** Community-maintained OpenStreetMap data may differ from the official Fimea pharmacy register and does not reflect sudden closures or holiday changes. Verify before travelling far.
- **What this app does not do:** No medical advice, no prescription lookup, and no medicine stock information.
