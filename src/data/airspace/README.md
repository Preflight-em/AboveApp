# Airspace zone data

`airspace-zones.json` is the only runtime-safe dataset (valid GeoJSON content, `.json` extension for reliable Metro/TypeScript resolution). The exact raw source is kept outside the runtime tree at `data/airspace/raw/airspace-zones.source.txt`; application code must never import it.

Run `npm run validate:airspace` after changing the raw source. The dependency-free validator repairs only unambiguous syntax, normalizes legacy category values, applies safe coordinate/ring corrections, excludes uncertain features, and regenerates the production JSON, metadata, and reports.

`reports/reconciliation-report.json` (and its `.md` companion) holds one record per original source coordinate row — `preserved`, `swapped`, `excluded-from-production`, or `unresolved` — so no raw row can be lost, skipped, or silently overwritten. `reports/validation-report.json` records category normalization, coordinate/ring corrections, preserved duplicate geometries, and excluded-feature reasons. Features that cannot be made valid without guessing are kept in the raw source and the reconciliation report, marked `unresolved`, and never reach runtime or flight evaluation.

Coordinates use GeoJSON order: `[longitude, latitude]`. Canonical categories are `LLD`, `LLR`, `LLP`, and `LLU`; no additional meaning is assigned to `LLU`.
