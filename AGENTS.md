# Engineering Rules (`nearest-pharmacy-web`)

Self-contained product and engineering guardrails for both human contributors and AI coding agents working in this repository.

## 1. Healthcare-Grade Privacy
- **On-device coordinates only:** User latitude and longitude stay strictly on the device in memory. Never transmit exact coordinates to any search or routing API, never log coordinates to console/analytics, and never place coordinates in URLs or query parameters.
- **Map tile boundary:** Interactive map tiles load on demand from OpenStreetMap (`tile.openstreetmap.org`) using `referrerPolicy="strict-origin-when-cross-origin"` (origin only, required by the OSMF Tile Usage Policy; never sends URL paths, GPS coordinates, or search queries). Keep visible `© OpenStreetMap contributors` attribution linked to `https://www.openstreetmap.org/copyright`, respect default HTTP caching, and ensure the full offline pharmacy list works immediately when tiles fail or the device is offline.
- **Zero trackers, zero cookies:** No third-party analytics, ad SDKs, or tracking cookies.
- **Explicit external handoff:** Open external directions links only on an explicit user tap (`rel="noopener noreferrer"`).

## 2. Official Finnish & Swedish Terminology (`EN` / `FI` / `SV`)
- **English first:** `shared/copy/en.json` is the canonical source of truth. Finalize keys and copy in English before updating translations.
- **Official domain wording:** Transcreate `fi.json` and `sv.json` for native naturalness using official Finnish public sources (**Fimea, Apteekkariliitto / apteekki.fi, Kanta, Suomi.fi**), never literal word-for-word translation.
- **In-place language switch:** Support `FI | EN | SV` in place on a single view/URL. Preserve active search, filters, selection, and location state when switching languages. Update `<html lang>`, `document.title`, and locale number formatting (`1.9 km` EN vs `1,9 km` FI/SV). Persist language choice locally only (`localStorage`).
- **Key parity & UI copy discipline:** Automated tests enforce 100% key parity across `en.json`, `fi.json`, and `sv.json`, non-empty values, and zero em-dashes (`—`). Use spaced hyphens (` - `) if needed. Keep controls concise (1-3 words) with 30-40% expansion headroom and no fixed text widths.

## 3. Shared Contract Discipline
- `shared/fixtures/contract_fixtures.json` is the single contract verified by Python (`unittest`), Web (`Vitest`), and the sibling iOS repository (`XCTest`).
- Always evaluate `opening_hours` in explicit **`Europe/Helsinki`** timezone (never assume the host clock is Finnish time).
- Missing or unsupported OpenStreetMap `opening_hours` syntax always yields `unknown` (`null`), never `closed`.
- Ranking order is deterministic: straight-line Haversine distance ascending, tie-broken by `(name.casefold(), id)`.
- Keep local search lightweight and dependency-free (no Fuse.js): Unicode NFD diacritic folding, multi-token AND, compact no-space match, Finnish double-letter/1-typo tolerance, and FI/SV major-city aliases.

## 4. Accessibility, New-User-First UX & Repo Hygiene
- Never block launch behind mandatory location permissions or setup forms. Default cleanly to Helsinki Central (`60.1699, 24.9384`) with a clear banner, 1-tap `Use my location`, and a manual city/coordinate picker.
- Support both drag gestures and a 1-tap handle toggle on the mobile bottom sheet.
- Self-explaining empty states with a clear next action (e.g., turning off `Open now` or clearing search).
- Maintain >= 44px touch targets, semantic landmarks, keyboard navigation with visible focus rings, and ARIA live regions.
- Keep `.gitignore`, comments, and docstrings strictly project-generic (never reference external or local scratch filenames), and treat `shared/tokens/design_tokens.json` as the single source of truth for all colors, typography, and spacing.
