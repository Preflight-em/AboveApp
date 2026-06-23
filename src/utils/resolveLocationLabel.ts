/**
 * resolveLocationLabel — turns a coordinate into a concise, human-readable
 * city/locality label suitable for flight titles and history cards.
 *
 * Mechanism: the project's existing reverse-geocoding backend
 * (`GET /geocode/reverse`, Nominatim/OpenStreetMap, Hebrew `accept-language`).
 * No new third-party dependency or paid API is introduced — this is the same
 * endpoint already used by the map check screen.
 *
 * City-name resolution is NON-CRITICAL metadata. A failure here must never turn
 * into a failed flight-safety result; the caller treats a null label as the
 * explicit "unknown" fallback and continues the safety checks regardless.
 */
import api from '@/services/api';
import type { Coordinate } from '@/types/flight';
import { withTimeout } from '@/utils/withTimeout';

/** The visible fallback used only when no meaningful place label can be resolved. */
export const UNKNOWN_LOCATION_LABEL = 'מיקום לא ידוע';

const DEFAULT_TIMEOUT_MS = 8_000;

/**
 * The candidate place fields, in the order we prefer them. The backend currently
 * supplies `city` (already falls back through town/village/county server-side)
 * and `region` (state); the remaining tiers are accepted for completeness so the
 * label selection honours the full city → locality → region order regardless of
 * which provider fields are present.
 */
export interface ReverseGeocodeParts {
  city?: unknown;
  locality?: unknown;
  subregion?: unknown;
  district?: unknown;
  municipality?: unknown;
  region?: unknown;
}

/** Collapses empty / whitespace-only strings to null; trims real values. */
export function normalizeLocationLabel(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Pure fallback selection: city → locality → subregion → district →
 * municipality → region → null. Whitespace-only and empty values are ignored.
 */
export function pickLocationLabel(parts: ReverseGeocodeParts): string | null {
  return (
    normalizeLocationLabel(parts.city)
    ?? normalizeLocationLabel(parts.locality)
    ?? normalizeLocationLabel(parts.subregion)
    ?? normalizeLocationLabel(parts.district)
    ?? normalizeLocationLabel(parts.municipality)
    ?? normalizeLocationLabel(parts.region)
    ?? null
  );
}

interface GeocodeReverseResponse {
  address?: string | null;
  city?: string | null;
  state?: string | null;
  country?: string | null;
}

/** Maps the backend geocode payload onto the generic candidate fields. */
export function partsFromGeocodeResponse(data: GeocodeReverseResponse | null): ReverseGeocodeParts {
  if (!data) return {};
  return { city: data.city, region: data.state };
}

/**
 * Resolves a concise location label for a coordinate, or null when nothing
 * meaningful can be resolved. Bounded by a timeout; never throws — a failed or
 * timed-out lookup resolves to null so the caller can fall back gracefully.
 */
export async function resolveLocationLabel(
  coord: Coordinate,
  options: { timeoutMs?: number } = {},
): Promise<string | null> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  try {
    const request = api.get<GeocodeReverseResponse>(
      `/geocode/reverse?lat=${coord.latitude}&lon=${coord.longitude}`,
    );
    const response = await withTimeout(request, timeoutMs, { value: { data: null, error: null, status: 0 } });
    if (response.error || !response.data) return null;
    return pickLocationLabel(partsFromGeocodeResponse(response.data));
  } catch {
    return null;
  }
}
