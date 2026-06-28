# Airspace dataset validation report

- Source features: 39
- Valid features: 31
- Excluded features: 8
- Valid categories: LLD 6, LLR 1, LLP 10, LLU 14
- Expected bounds: longitude 34–36, latitude 29–34
- Maximum consecutive-coordinate jump: 40 km

## Source parse corrections

- removed_markdown_fence: Removed the opening and closing Markdown code fences.
- removed_stray_structural_escapes: Removed 6 stray backslashes before JSON structural quotes.

## Duplicate geometry (preserved, not collapsed)

- ZONE_026 (Mahanayim East Parachuting): geometry identical to ZONE_025; restored to production: yes.

## Automatically corrected features

- ZONE_016 (Temple Mount Jerusalem): normalized_zone_type
- ZONE_017 (Jerusalem City): normalized_zone_type
- ZONE_018 (Har Keren): normalized_zone_type
- ZONE_019 (Sorek): normalized_zone_type
- ZONE_020 (Avshalom Balloon): normalized_zone_type
- ZONE_021 (Tzofar Balloon): normalized_zone_type
- ZONE_022 (Chof HaTamarim Parachuting Zone): normalized_zone_type
- ZONE_023 (Beer Sheva Parachuting Zone): normalized_zone_type
- ZONE_024 (Elishama Model Airport): normalized_zone_type
- ZONE_025 (Mahanayim West Parachuting): normalized_zone_type
- ZONE_026 (Mahanayim East Parachuting): normalized_zone_type
- ZONE_027 (Glilot Drone Zone): normalized_zone_type
- ZONE_028 (Habonim Parachuting Zone): normalized_zone_type
- ZONE_029 (Hahula): normalized_zone_type, closed_polygon_ring
- ZONE_030 (Gamla): normalized_zone_type, closed_polygon_ring
- ZONE_031 (Atlit): normalized_zone_type, closed_polygon_ring
- ZONE_032 (Caesarea): normalized_zone_type, closed_polygon_ring
- ZONE_033 (Ramat Hasharon): normalized_zone_type, closed_polygon_ring
- ZONE_034 (Fire Range 209): normalized_zone_type, closed_polygon_ring
- ZONE_035 (Ramat Beka): normalized_zone_type, swapped_reversed_coordinate, swapped_reversed_coordinate, swapped_reversed_coordinate, swapped_reversed_coordinate, closed_polygon_ring
- ZONE_036 (Ein Avdat): normalized_zone_type, swapped_reversed_coordinate, swapped_reversed_coordinate, swapped_reversed_coordinate, swapped_reversed_coordinate, closed_polygon_ring
- ZONE_037 (Jericho): normalized_zone_type, swapped_reversed_coordinate, swapped_reversed_coordinate, closed_polygon_ring
- ZONE_038 (Gaza Strip): normalized_zone_type, closed_polygon_ring
- ZONE_039 (Ramat Hakovesh): normalized_zone_type, swapped_reversed_coordinate, closed_polygon_ring

## Excluded features

- ZONE_015 (Timna): self_intersection — Polygon has 4 self-intersection(s).
- ZONE_032 (Caesarea): self_intersection — Polygon has 2 self-intersection(s).
- ZONE_033 (Ramat Hasharon): implausible_geographic_jump — Consecutive coordinates 9 and 10 are 45.93 km apart (limit: 40 km).; self_intersection — Polygon has 3 self-intersection(s).
- ZONE_034 (Fire Range 209): implausible_geographic_jump — Consecutive coordinates 3 and 4 are 41.36 km apart (limit: 40 km).; implausible_geographic_jump — Consecutive coordinates 8 and 9 are 47.39 km apart (limit: 40 km).; self_intersection — Polygon has 1 self-intersection(s).
- ZONE_035 (Ramat Beka): implausible_geographic_jump — Consecutive coordinates 3 and 4 are 74.92 km apart (limit: 40 km).; implausible_geographic_jump — Consecutive coordinates 7 and 8 are 70.40 km apart (limit: 40 km).; self_intersection — Polygon has 1 self-intersection(s).
- ZONE_037 (Jericho): implausible_geographic_jump — Consecutive coordinates 5 and 6 are 135.04 km apart (limit: 40 km).; implausible_geographic_jump — Consecutive coordinates 9 and 10 are 126.25 km apart (limit: 40 km).; self_intersection — Polygon has 1 self-intersection(s).
- ZONE_038 (Gaza Strip): implausible_geographic_jump — Consecutive coordinates 4 and 5 are 96.34 km apart (limit: 40 km).; implausible_geographic_jump — Consecutive coordinates 8 and 9 are 86.16 km apart (limit: 40 km).; self_intersection — Polygon has 1 self-intersection(s).
- ZONE_039 (Ramat Hakovesh): implausible_geographic_jump — Consecutive coordinates 2 and 3 are 77.83 km apart (limit: 40 km).; implausible_geographic_jump — Consecutive coordinates 5 and 6 are 77.30 km apart (limit: 40 km).
