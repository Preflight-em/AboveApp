/**
 * flightLocationDisplay — pure formatters for the "אזור הבדיקה" (checked area)
 * block on the flight result / summary screen and the historical detail screen.
 *
 * These helpers never fetch anything and never invent a location: they only
 * format data already captured at check time (FlightCheckResult.center /
 * .radius / .weather.locationName, plus the store's selectedDate/selectedHour).
 *
 * A missing or unknown human-readable label falls back to formatted coordinates
 * with limited decimals — accurate, deterministic, and testable — rather than a
 * fabricated place name.
 */
import type { Coordinate } from '@/types/flight';
import { normalizeLocationLabel, UNKNOWN_LOCATION_LABEL } from '@/utils/resolveLocationLabel';

/** Compact radius label, e.g. 500 → "500 מ׳". Rounds defensively. */
export function formatRadius(radiusM: number): string {
  const rounded = Number.isFinite(radiusM) ? Math.round(radiusM) : 0;
  return `${rounded} מ׳`;
}

/**
 * Formats a coordinate to a short "lat, lon" string with limited decimals.
 * Used as the location fallback when no place label was resolved.
 */
export function formatCoordinates(center: Coordinate, decimals = 4): string {
  return `${center.latitude.toFixed(decimals)}, ${center.longitude.toFixed(decimals)}`;
}

/**
 * Resolves the location label shown on the result.
 *  - A real, non-"unknown" label is returned as-is.
 *  - Otherwise we fall back to formatted coordinates — never a fabricated name.
 */
export function resolveCheckedLocationLabel(input: {
  locationName?: string | null;
  center: Coordinate;
}): string {
  const label = normalizeLocationLabel(input.locationName);
  if (label && label !== UNKNOWN_LOCATION_LABEL) return label;
  return formatCoordinates(input.center);
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

/**
 * Compact time label for the check: "היום, 14:00" when the selected date is
 * today, otherwise a short weekday/day/month prefix + the hour. `now` is passed
 * in so the function stays pure and testable.
 */
export function formatCheckTime(selectedDate: Date, selectedHour: number, now: Date): string {
  const hh = `${String(selectedHour).padStart(2, '0')}:00`;
  if (isSameDay(selectedDate, now)) return `היום, ${hh}`;
  const datePart = selectedDate.toLocaleDateString('he-IL', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
  return `${datePart}, ${hh}`;
}
