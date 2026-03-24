/**
 * Shared flight domain types.
 *
 * FlightAnalysisResult is the output of the safety-check pipeline and is
 * consumed by multiple screens (analysis → summary → history).
 */

export interface Coordinate {
  latitude: number;
  longitude: number;
}

export interface FlightAnalysisResult {
  safety: {
    status: 'SAFE_TO_FLY' | 'FLY_WITH_CAUTION' | 'DO_NOT_FLY';
    reason?: string;
    warnings?: string[];
    usedFallback?: boolean;
    fallbackReason?: string | null;
    source?: string;
    zoneType?: string;
    dataSource?: string;
    /** True when the check is for a future date — NOTAM data is not reliable
     *  and the user must re-verify on the day of the flight. */
    requiresNotamRevalidation?: boolean;
    /** The specific airspace category that caused DO_NOT_FLY, if any. */
    airspaceBlocker?: 'PROHIBITED' | 'DANGEROUS' | 'RESTRICTED' | null;
    /** True when a blocking NOTAM triggered DO_NOT_FLY (immediate checks only). */
    notamBlocked?: boolean;
  };
  weather: {
    windSpeed: number;
    windDirection?: number | null;
    visibility: number;
    temperature: number;
    condition: string;
    humidity?: number;
    locationName?: string;
  };
  flightParams: {
    recommendedAltitude: number;
    estimatedFlightTime: number;
    areaSize?: number;
    batteriesRequired?: number;
    routeLengthKm?: number;
  };
  /** The selected flight area: one confirmed point + radius in meters. */
  center: Coordinate;
  radius: number;
}
