# Airspace coordinate-level reconciliation report

- Source features: 39
- Original coordinate rows: 560
- Reconciled rows (primary index): 560
- Derived rows (appended ring closures): 11
- Production features: 31
- Excluded features: 8

Every original coordinate row is accounted for: reconciled rows (560) === original coordinate rows (560).

## Per-feature outcome

| Feature | Name | Source type | Original rows | Ring closed in source | Classification | Restored |
| --- | --- | --- | --- | --- | --- | --- |
| ZONE_001 | Eilat | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_002 | Meshar | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_003 | Yarkon | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_004 | Tzanifim | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_005 | Arsuf | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_006 | Hartzim | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_007 | Barkai | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_008 | Ramot | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_009 | Mifrasit | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_010 | Shishim | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_011 | Tzafrir | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_012 | Maariv | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_013 | Lincoln | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_014 | Sardin | LLU | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_015 | Timna | LLU | 9 | yes | UNRESOLVED_SOURCE_CORRUPTION | no |
| ZONE_016 | Temple Mount Jerusalem | FORBIDDEN | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_017 | Jerusalem City | FORBIDDEN | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_018 | Har Keren | FORBIDDEN | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_019 | Sorek | FORBIDDEN | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_020 | Avshalom Balloon | FORBIDDEN | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_021 | Tzofar Balloon | FORBIDDEN | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_022 | Chof HaTamarim Parachuting Zone | DANGER | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_023 | Beer Sheva Parachuting Zone | DANGER | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_024 | Elishama Model Airport | DANGER | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_025 | Mahanayim West Parachuting | DANGER | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_026 | Mahanayim East Parachuting | DANGER | 17 | yes | DUPLICATE_OF_EXISTING_FEATURE | yes |
| ZONE_027 | Glilot Drone Zone | DANGER | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_028 | Habonim Parachuting Zone | RESTRICTED | 17 | yes | RESTORED_UNCHANGED | yes |
| ZONE_029 | Hahula | FORBIDDEN | 8 | no | RESTORED_WITH_DETERMINISTIC_REPAIR | yes |
| ZONE_030 | Gamla | FORBIDDEN | 10 | no | RESTORED_WITH_DETERMINISTIC_REPAIR | yes |
| ZONE_031 | Atlit | FORBIDDEN | 5 | no | RESTORED_WITH_DETERMINISTIC_REPAIR | yes |
| ZONE_032 | Caesarea | FORBIDDEN | 7 | no | UNRESOLVED_SOURCE_CORRUPTION | no |
| ZONE_033 | Ramat Hasharon | FORBIDDEN | 10 | no | UNRESOLVED_SOURCE_CORRUPTION | no |
| ZONE_034 | Fire Range 209 | FORBIDDEN | 9 | no | UNRESOLVED_SOURCE_CORRUPTION | no |
| ZONE_035 | Ramat Beka | FORBIDDEN | 8 | no | UNRESOLVED_SOURCE_CORRUPTION | no |
| ZONE_036 | Ein Avdat | FORBIDDEN | 10 | no | RESTORED_WITH_DETERMINISTIC_REPAIR | yes |
| ZONE_037 | Jericho | FORBIDDEN | 10 | no | UNRESOLVED_SOURCE_CORRUPTION | no |
| ZONE_038 | Gaza Strip | FORBIDDEN | 9 | no | UNRESOLVED_SOURCE_CORRUPTION | no |
| ZONE_039 | Ramat Hakovesh | DANGER | 6 | no | UNRESOLVED_SOURCE_CORRUPTION | no |

## Coordinate changes (original → normalized)

- ZONE_036 index 2: [31.074444,34.858333] → [34.858333,31.074444] (swapped).
- ZONE_036 index 4: [30.825078,34.756172] → [34.756172,30.825078] (swapped).
- ZONE_036 index 5: [30.816744,34.764506] → [34.764506,30.816744] (swapped).
- ZONE_036 index 6: [30.822886,34.780908] → [34.780908,30.822886] (swapped).

## Unresolved features


### ZONE_015 — Timna

- Reason codes: self_intersection
- Ambiguous coordinate rows: 1, 2, 3, 5, 6, 7
- Interpretation: The ring repeats an earlier interior vertex and has far fewer vertices than comparable sibling shapes, indicating truncated or duplicated source rows; the omitted vertices cannot be reconstructed.
- Interpretation: The resulting ring also self-intersects, so even the in-order interpretation does not yield a simple polygon.
- Required authoritative information: Official published ring coordinates for "Timna" (ZONE_015) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.

### ZONE_032 — Caesarea

- Reason codes: self_intersection
- Ambiguous coordinate rows: 0, 1, 2, 5, 6
- Interpretation: Vertex ordering produces a self-intersecting (bow-tie) ring. Either two vertices are transposed or the polygon was captured with an inconsistent winding order; the correct ordering is not deterministically recoverable.
- Required authoritative information: Official published ring coordinates for "Caesarea" (ZONE_032) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.

### ZONE_033 — Ramat Hasharon

- Reason codes: implausible_geographic_jump, self_intersection
- Ambiguous coordinate rows: 0, 1, 2, 3, 6, 7, 9
- Interpretation: Vertex ordering produces a self-intersecting (bow-tie) ring. Either two vertices are transposed or the polygon was captured with an inconsistent winding order; the correct ordering is not deterministically recoverable.
- Required authoritative information: Official published ring coordinates for "Ramat Hasharon" (ZONE_033) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.

### ZONE_034 — Fire Range 209

- Reason codes: implausible_geographic_jump, self_intersection
- Ambiguous coordinate rows: 0, 1, 2, 3, 4, 8
- Interpretation: Coordinates separate into 2 geographically distant groups (~45.8 km between group centroids) with no nested-ring or MultiPolygon structure in the source. The feature may be an accidental concatenation of separate areas or have mis-ordered vertices; neither a split nor a re-order is structurally evident.
- Interpretation: The resulting ring also self-intersects, so even the in-order interpretation does not yield a simple polygon.
- Required authoritative information: Official published ring coordinates for "Fire Range 209" (ZONE_034) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.

### ZONE_035 — Ramat Beka

- Reason codes: implausible_geographic_jump, self_intersection
- Ambiguous coordinate rows: 0, 1, 3, 4, 7
- Interpretation: Coordinates separate into 2 geographically distant groups (~71.0 km between group centroids) with no nested-ring or MultiPolygon structure in the source. The feature may be an accidental concatenation of separate areas or have mis-ordered vertices; neither a split nor a re-order is structurally evident.
- Interpretation: The resulting ring also self-intersects, so even the in-order interpretation does not yield a simple polygon.
- Interpretation: Some rows are stored as [latitude, longitude]; reversing them keeps the points in-country but still yields implausible jumps, so a coordinate-order swap alone does not repair the feature.
- Required authoritative information: Official published ring coordinates for "Ramat Beka" (ZONE_035) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.

### ZONE_037 — Jericho

- Reason codes: implausible_geographic_jump, self_intersection
- Ambiguous coordinate rows: 0, 5, 6, 9
- Interpretation: Coordinates separate into 2 geographically distant groups (~129.9 km between group centroids) with no nested-ring or MultiPolygon structure in the source. The feature may be an accidental concatenation of separate areas or have mis-ordered vertices; neither a split nor a re-order is structurally evident.
- Interpretation: The resulting ring also self-intersects, so even the in-order interpretation does not yield a simple polygon.
- Interpretation: Some rows are stored as [latitude, longitude]; reversing them keeps the points in-country but still yields implausible jumps, so a coordinate-order swap alone does not repair the feature.
- Required authoritative information: Official published ring coordinates for "Jericho" (ZONE_037) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.

### ZONE_038 — Gaza Strip

- Reason codes: implausible_geographic_jump, self_intersection
- Ambiguous coordinate rows: 0, 2, 3, 4, 5, 8
- Interpretation: Coordinates separate into 2 geographically distant groups (~87.4 km between group centroids) with no nested-ring or MultiPolygon structure in the source. The feature may be an accidental concatenation of separate areas or have mis-ordered vertices; neither a split nor a re-order is structurally evident.
- Interpretation: The resulting ring also self-intersects, so even the in-order interpretation does not yield a simple polygon.
- Required authoritative information: Official published ring coordinates for "Gaza Strip" (ZONE_038) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.

### ZONE_039 — Ramat Hakovesh

- Reason codes: implausible_geographic_jump
- Ambiguous coordinate rows: 0, 2, 3, 5
- Interpretation: Coordinates separate into 2 geographically distant groups (~77.5 km between group centroids) with no nested-ring or MultiPolygon structure in the source. The feature may be an accidental concatenation of separate areas or have mis-ordered vertices; neither a split nor a re-order is structurally evident.
- Interpretation: Some rows are stored as [latitude, longitude]; reversing them keeps the points in-country but still yields implausible jumps, so a coordinate-order swap alone does not repair the feature.
- Required authoritative information: Official published ring coordinates for "Ramat Hakovesh" (ZONE_039) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.
