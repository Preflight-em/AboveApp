import api from './api';
import { ApiError } from './apiClient';
import type {
  FlightLogSnapshot,
  FlightParameterKey,
  FlightParameterSnapshot,
  FlightParameterStatus,
  FlightRecord,
  PersistedFlightStatus,
} from '@/types/flight';
import { normalizePersistedFlightStatus } from '@/utils/flightStatus';

const PARAMETER_KEYS = new Set<FlightParameterKey>([
  'wind', 'gusts', 'rain', 'cloud', 'visibility', 'temperature', 'regional',
]);

const PARAMETER_STATUSES = new Set<FlightParameterStatus>([
  'ok', 'caution', 'unsuitable', 'unavailable',
]);

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null
    ? value as Record<string, unknown>
    : {};
}

function nullableString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function nullableNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function normalizeParameterStatus(value: unknown): FlightParameterStatus {
  if (typeof value === 'string' && PARAMETER_STATUSES.has(value as FlightParameterStatus)) {
    return value as FlightParameterStatus;
  }
  if (value === 'suitable') return 'ok';
  if (value === 'caution') return 'caution';
  if (value === 'unsuitable') return 'unsuitable';
  return 'unavailable';
}

function normalizeParameter(value: unknown): FlightParameterSnapshot | null {
  const raw = asRecord(value);
  if (typeof raw.key !== 'string' || !PARAMETER_KEYS.has(raw.key as FlightParameterKey)) {
    return null;
  }

  const status = normalizeParameterStatus(raw.status);
  const unavailable = raw.unavailable === true || status === 'unavailable';
  return {
    key: raw.key as FlightParameterKey,
    label: typeof raw.label === 'string' ? raw.label : raw.key,
    value: raw.value == null ? null : String(raw.value),
    unit: nullableString(raw.unit),
    status: unavailable ? 'unavailable' : status,
    message: typeof raw.message === 'string'
      ? raw.message
      : unavailable ? 'המידע לא התקבל' : '',
    unavailable,
    ...(typeof raw.sourceTimestamp === 'string'
      ? { sourceTimestamp: raw.sourceTimestamp }
      : {}),
  };
}

/** Normalizes current and legacy JSON logs while retaining useful old fields. */
export function normalizeFlightLog(value: unknown): FlightLogSnapshot {
  const raw = asRecord(value);
  const rawParameters = Array.isArray(raw.parameters)
    ? raw.parameters
    : Array.isArray(raw.parameterResults)
      ? raw.parameterResults
      : [];
  const parameters = rawParameters
    .map(normalizeParameter)
    .filter((parameter): parameter is FlightParameterSnapshot => parameter !== null);

  return {
    ...raw,
    schemaVersion: typeof raw.schemaVersion === 'number' ? raw.schemaVersion : 0,
    parameters,
  };
}

/** Single API-boundary mapping from mixed backend/legacy fields to app conventions. */
export function normalizeFlightRecord(value: unknown): FlightRecord {
  const raw = asRecord(value);
  const centerLat = nullableNumber(raw.centerLat ?? raw.center_lat);
  const centerLon = nullableNumber(raw.centerLon ?? raw.center_lon);

  return {
    id: typeof raw.id === 'string' ? raw.id : '',
    name: nullableString(raw.name),
    status: normalizePersistedFlightStatus(raw.status ?? raw.riskLevel),
    checkType: raw.checkType === 'planned' || raw.check_type === 'planned'
      ? 'planned'
      : 'immediate',
    center: centerLat !== null && centerLon !== null
      ? { latitude: centerLat, longitude: centerLon }
      : null,
    radiusM: nullableNumber(raw.radiusM ?? raw.radius_m),
    locationName: nullableString(raw.locationName ?? raw.location_name),
    flightDate: nullableString(raw.flightDate ?? raw.flight_date),
    permittedAltitude: nullableNumber(raw.permittedAltitude ?? raw.permitted_altitude),
    log: normalizeFlightLog(raw.log),
    createdAt: nullableString(raw.createdAt ?? raw.created_at) ?? '',
    updatedAt: nullableString(raw.updatedAt ?? raw.updated_at),
    flightConfirmed: raw.flightConfirmed === true || raw.flight_confirmed === true,
    flightConfirmedAt: nullableString(raw.flightConfirmedAt ?? raw.flight_confirmed_at),
    confirmedAgainstRecommendation:
      raw.confirmedAgainstRecommendation === true ||
      raw.confirmed_against_recommendation === true,
  };
}

export interface ConfirmFlightOptions {
  confirmedAgainstRecommendation: boolean;
}

export interface CreateFlightCheckInput {
  userId: string;
  status: PersistedFlightStatus;
  checkType: 'immediate' | 'planned';
  centerLat: number;
  centerLon: number;
  radiusM: number;
  locationName: string | null;
  flightDate: string;
  permittedAltitude: number | null;
  log: FlightLogSnapshot;
}

export async function createFlightCheck(
  input: CreateFlightCheckInput,
): Promise<FlightRecord> {
  const response = await api.post<unknown>('/flights', input);
  if (response.error) throw response.error;
  if (!response.data) throw new ApiError(502, 'Flight check save returned no record');
  const record = normalizeFlightRecord(response.data);
  if (!record.id) throw new ApiError(502, 'Flight check save returned no ID');
  return record;
}

export async function confirmFlight(
  flightId: string,
  options: ConfirmFlightOptions,
): Promise<FlightRecord> {
  const response = await api.patch<unknown>('/flights', {
    action: 'confirmFlight',
    flightId,
    confirmedAgainstRecommendation: options.confirmedAgainstRecommendation,
  });
  if (response.error) throw response.error;
  if (!response.data) throw new ApiError(502, 'Flight confirmation returned no record');
  return normalizeFlightRecord(response.data);
}

export async function getFlightCount(
  userId: string,
  options: { confirmedOnly?: boolean } = {},
): Promise<number> {
  const confirmed = options.confirmedOnly ? '&confirmedOnly=true' : '';
  const response = await api.get<{ count?: number }>(
    `/flights?userId=${encodeURIComponent(userId)}&countOnly=true${confirmed}`,
  );
  if (response.error) throw response.error;
  return typeof response.data?.count === 'number' ? response.data.count : 0;
}

export async function getFlightRecords(
  userId: string,
  options: { confirmedOnly?: boolean; limit?: number } = {},
): Promise<FlightRecord[]> {
  const params = [
    `userId=${encodeURIComponent(userId)}`,
    options.confirmedOnly ? 'confirmedOnly=true' : '',
    options.limit !== undefined ? `limit=${Math.max(1, Math.floor(options.limit))}` : '',
  ].filter(Boolean).join('&');
  const path = `/flights?${params}`;
  if (__DEV__ && options.confirmedOnly) console.log('[Flights] confirmed-only request:', path);
  const response = await api.get<unknown[]>(path);
  if (response.error) throw response.error;
  return Array.isArray(response.data) ? response.data.map(normalizeFlightRecord) : [];
}

export async function getFlightRecord(flightId: string): Promise<FlightRecord> {
  const response = await api.get<unknown>(
    `/flights?detailId=${encodeURIComponent(flightId)}`,
  );
  if (response.error) throw response.error;
  if (!response.data) throw new ApiError(404, 'Flight check not found');
  return normalizeFlightRecord(response.data);
}
