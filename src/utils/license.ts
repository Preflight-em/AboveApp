const DEFAULT_ALTITUDE_LIMIT_M = 50;

const ALTITUDE_LIMIT_BY_LICENSE: Record<string, number> = {
  recreational: 50,
  commercial: 100,
  advanced: 100,
  'מטיסן (פנאי)': 50,
  'מטיס מסחרי עד 25 ק״ג': 100,
  'מטיס מסחרי עד 2,000 ק״ג': 100,
};

/** Returns the explicit altitude limit for known stored license values. */
export function getLicenseAltitudeLimit(licenseType: string | null | undefined): number {
  if (!licenseType) return DEFAULT_ALTITUDE_LIMIT_M;
  return ALTITUDE_LIMIT_BY_LICENSE[licenseType] ?? DEFAULT_ALTITUDE_LIMIT_M;
}
