/**
 * Confirmed-flight History selection — the single source of truth for which
 * records may appear under "היסטוריית טיסות".
 *
 * A completed condition check is NOT a flight. A record may render here only
 * when the user explicitly confirmed it (`flightConfirmed === true`). This is a
 * defensive client guarantee: even if the list endpoint returns unconfirmed or
 * legacy rows (missing / null / undefined / false `flightConfirmed`), they are
 * excluded before rendering. Existence of a record, status, date, or location
 * is never treated as proof of a confirmed flight.
 */
import type { FlightRecord } from '@/types/flight';

/** Strict, defensive filter — only `flightConfirmed === true` survives. */
export function selectConfirmedHistory(records: FlightRecord[]): FlightRecord[] {
  return records.filter((record) => record.flightConfirmed === true);
}

/** Outcome of the confirmed-only fetch, before it becomes screen state. */
export type ConfirmedHistoryLoad =
  | { ok: true; records: FlightRecord[] }
  | { ok: false };

export type ConfirmedHistoryState =
  | { phase: 'error'; records: [] }
  | { phase: 'ready'; records: FlightRecord[] };

/**
 * Maps a fetch outcome onto the confirmed-History view state. On failure the
 * result is an explicit error with NO records — the screen must never fall back
 * to all-check rows or reuse stale data.
 */
export function confirmedHistoryFromLoad(load: ConfirmedHistoryLoad): ConfirmedHistoryState {
  if (!load.ok) return { phase: 'error', records: [] };
  return { phase: 'ready', records: selectConfirmedHistory(load.records) };
}

/** True only when the confirmed fetch succeeded and produced zero confirmed flights. */
export function isConfirmedHistoryEmpty(state: ConfirmedHistoryState): boolean {
  return state.phase === 'ready' && state.records.length === 0;
}
