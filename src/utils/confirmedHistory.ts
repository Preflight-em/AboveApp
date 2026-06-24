/**
 * Confirmed-flight selection — the single source of truth for the ONE
 * user-visible flight dataset shared by Home ("טיסות אחרונות") and History
 * ("היסטוריית טיסות").
 *
 * A completed condition check is NOT a flight. A record may render in either
 * place only when the user explicitly confirmed it (`flightConfirmed === true`).
 * This is a defensive client guarantee: even if the list endpoint returns
 * unconfirmed or legacy rows (missing / null / undefined / false
 * `flightConfirmed`), they are excluded before rendering. Existence of a
 * record, status, date, or location is never treated as proof of a confirmed
 * flight. Home and History differ ONLY in their limit (Home: latest 3) — never
 * in what counts as a flight.
 */
import type { FlightRecord } from '@/types/flight';

/** Number of confirmed flights surfaced in the Home "טיסות אחרונות" section. */
export const HOME_RECENT_FLIGHTS_LIMIT = 3;

/**
 * Canonical confirmed-flight selector. Strict, defensive filter — only
 * `flightConfirmed === true` survives. Both Home and History derive their
 * visible dataset from this single function.
 */
export function selectConfirmedFlights(records: FlightRecord[]): FlightRecord[] {
  return records.filter((record) => record.flightConfirmed === true);
}

/**
 * Home "טיסות אחרונות" derivation — the latest confirmed flights only, capped at
 * {@link HOME_RECENT_FLIGHTS_LIMIT}. Order is the backend order (created_at
 * descending), so the most recently confirmed flight appears first.
 */
export function selectRecentConfirmedFlights(records: FlightRecord[]): FlightRecord[] {
  return selectConfirmedFlights(records).slice(0, HOME_RECENT_FLIGHTS_LIMIT);
}

/**
 * @deprecated Use {@link selectConfirmedFlights}. Retained as an alias so the
 * History screen and existing imports keep one shared definition of "what
 * counts as a confirmed flight".
 */
export const selectConfirmedHistory = selectConfirmedFlights;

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
  return { phase: 'ready', records: selectConfirmedFlights(load.records) };
}

/** True only when the confirmed fetch succeeded and produced zero confirmed flights. */
export function isConfirmedHistoryEmpty(state: ConfirmedHistoryState): boolean {
  return state.phase === 'ready' && state.records.length === 0;
}
