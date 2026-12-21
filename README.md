# Nearest Pharmacy (Finland) - Web App

Offline-first React + TypeScript web app that finds the nearest pharmacy in Finland, sorted by distance with accurate `Europe/Helsinki` opening-hours evaluation and an interactive OpenStreetMap map.

Sibling iOS app (native SwiftUI sharing the exact same `shared/` contract):
**[alexysimus/nearest-pharmacy-ios](https://github.com/alexysimus/nearest-pharmacy-ios)**

Live Demo (GitHub Pages):
**[alexysimus.github.io/nearest-pharmacy-web](https://alexysimus.github.io/nearest-pharmacy-web/)**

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

## Data Attribution & Coverage

Data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, licensed under ODbL. Community-maintained OSM coverage may differ slightly from the official Fimea pharmacy register; both apps note this in the footer.
