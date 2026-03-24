/**
 * Converts a meteorological wind direction (0–360°) to a Hebrew cardinal label.
 * Returns an empty string when degrees are null, undefined, or non-finite.
 *
 * Convention: 0° / 360° = North, 90° = East, 180° = South, 270° = West.
 */
const DIRS_HE = ['צפון', 'צפון-מזרח', 'מזרח', 'דרום-מזרח', 'דרום', 'דרום-מערב', 'מערב', 'צפון-מערב'];

export function windDirLabel(deg: number | null | undefined): string {
  if (deg == null || !isFinite(deg)) return '';
  const normalized = ((deg % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return DIRS_HE[index]!;
}
