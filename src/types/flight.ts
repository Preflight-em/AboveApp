/**
 * Shared flight domain types.
 *
 * FlightCheckResult is the current output of the analysis pipeline and is
 * consumed by summary.tsx and stored in the flight store.
 *
 * FlightAnalysisResult is retained for backward compatibility with history
 * data that was persisted under the old shape.
 */

import type { FlightRiskResult } from './risk';

export type RuntimeRiskLevel = 'green' | 'yellow' | 'red';

export type PersistedFlightStatus =
  | 'SAFE_TO_FLY'
  | 'FLY_WITH_CAUTION'
  | 'DO_NOT_FLY';

export type FlightParameterKey =
  | 'wind'
  | 'gusts'
  | 'rain'
  | 'cloud'
  | 'visibility'
  | 'temperature'
  | 'regional';

export type FlightParameterStatus = 'ok' | 'caution' | 'unsuitable' | 'unavailable';

export interface FlightParameterSnapshot {
  key: FlightParameterKey;
  label: string;
  value: string | null;
  unit: string | null;
  status: FlightParameterStatus;
  message: string;
  unavailable: boolean;
  sourceTimestamp?: string;
}

export interface FlightLogSnapshot extends Record<string, unknown> {
  /** 1 for the current parameter-snapshot structure; 0 for normalized legacy logs. */
  schemaVersion: number;
  parameters: FlightParameterSnapshot[];
  weatherSnapshot?: Record<string, unknown>;
  riskResult?: Record<string, unknown>;
}

export interface Coordinate {
  latitude: number;
  longitude: number;
}

/**
 * Airspace classification derived from real API data.
 * Matches the AirspaceCategory computed in analysis.tsx.
 * null means the airspace API did not return usable data.
 */
export type AirspaceCategory = 'PROHIBITED' | 'DANGEROUS' | 'RESTRICTED' | 'OPEN';

/**
 * Combined result produced by analysis.tsx.
 * `risk` carries the FlightRiskResult (discriminated union).
 * Weather and flight params are kept alongside it for display purposes.
 */
export interface FlightCheckResult {
  risk: FlightRiskResult;
  /** Immutable per-parameter decisions captured at check time. */
  parameters: FlightParameterSnapshot[];
  /** Actual airspace classification from the API. null when data was unavailable.
   *  Drives the ZoneBadge in summary.tsx — never derived from risk level. */
  airspaceCategory: AirspaceCategory | null;
  weather: {
    windSpeed: number;
    windDirection?: number | null;
    windGust?: number | null;
    visibility: number;
    temperature: number;
    condition: string;
    humidity?: number;
    locationName?: string;
    /** False when the weather API failed and values are defaults, not real data. */
    weatherAvailable?: boolean;
  };
  flightParams: {
    recommendedAltitude: number;
    estimatedFlightTime: number;
    areaSize?: number;
    batteriesRequired?: number;
  };
  center: Coordinate;
  radius: number;
}

export interface LastCheckedLocation {
  center: Coordinate;
  radius: number;
  locationName: string | null;
  analyzedAt: string;
}

export interface FlightRecord {
  id: string;
  name: string | null;
  status: PersistedFlightStatus | null;
  checkType: 'immediate' | 'planned';
  center: Coordinate | null;
  radiusM: number | null;
  locationName: string | null;
  flightDate: string | null;
  permittedAltitude: number | null;
  log: FlightLogSnapshot;
  createdAt: string;
  updatedAt: string | null;
  flightConfirmed: boolean;
  flightConfirmedAt: string | null;
  confirmedAgainstRecommendation: boolean;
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
    windGust?: number | null;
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
