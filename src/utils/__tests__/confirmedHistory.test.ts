import {
  HOME_RECENT_FLIGHTS_LIMIT,
  confirmedHistoryFromLoad,
  isConfirmedHistoryEmpty,
  selectConfirmedFlights,
  selectConfirmedHistory,
  selectRecentConfirmedFlights,
} from '../confirmedHistory';
import type { FlightRecord } from '@/types/flight';

function record(id: string, flightConfirmed: unknown, extra: Partial<FlightRecord> = {}): FlightRecord {
  return {
    id,
    name: null,
    status: 'SAFE_TO_FLY',
    checkType: 'immediate',
    center: null,
    radiusM: null,
    locationName: 'תל אביב-יפו',
    flightDate: null,
    permittedAltitude: null,
    log: { schemaVersion: 1, parameters: [] },
    createdAt: '2026-06-23T10:00:00.000Z',
    updatedAt: null,
    // Intentionally loose so we can model legacy/missing values.
    flightConfirmed: flightConfirmed as boolean,
    flightConfirmedAt: null,
    confirmedAgainstRecommendation: false,
    ...extra,
  };
}

// The exact dataset from the bug report.
const A = record('A', false);                                                   // completed check, never confirmed
const B = record('B', true);                                                    // confirmed flight
const C = record('C', undefined);                                               // legacy row, missing flag
const D = record('D', true, { status: 'DO_NOT_FLY', confirmedAgainstRecommendation: true }); // confirmed against recommendation
const DATASET = [A, B, C, D];

describe('selectConfirmedFlights — only flight_confirmed === true may appear', () => {
  test('includes B and D, excludes A and C', () => {
    expect(selectConfirmedFlights(DATASET).map((r) => r.id)).toEqual(['B', 'D']);
  });

  test('selectConfirmedHistory is the same canonical selector (one definition)', () => {
    expect(selectConfirmedHistory).toBe(selectConfirmedFlights);
  });

  test('excludes legacy rows with missing / undefined / null / false flag', () => {
    const rows = [
      record('missing', undefined),
      record('null', null),
      record('false', false),
      record('true', true),
    ];
    expect(selectConfirmedHistory(rows).map((r) => r.id)).toEqual(['true']);
  });

  test('a record\'s existence, status, date or location is never proof of a flight', () => {
    const looksLikeAFlight = record('X', false, {
      status: 'SAFE_TO_FLY',
      flightDate: '2026-06-23T10:00:00.000Z',
      locationName: 'הרצליה',
      flightConfirmedAt: '2026-06-23T11:00:00.000Z',
    });
    expect(selectConfirmedHistory([looksLikeAFlight])).toEqual([]);
  });
});

describe('confirmedHistoryFromLoad — defensive view state', () => {
  test('successful load is defensively filtered to confirmed flights only', () => {
    const state = confirmedHistoryFromLoad({ ok: true, records: DATASET });
    expect(state.phase).toBe('ready');
    expect(state.records.map((r) => r.id)).toEqual(['B', 'D']);
  });

  test('a server that wrongly returns unconfirmed rows still renders none of them', () => {
    // Reproduces the bug: even if the list endpoint leaks all checks, the client excludes them.
    const state = confirmedHistoryFromLoad({ ok: true, records: [A, C] });
    expect(state.records).toEqual([]);
  });

  test('on error there is NO fallback to all rows and NO stale data', () => {
    const state = confirmedHistoryFromLoad({ ok: false });
    expect(state.phase).toBe('error');
    expect(state.records).toEqual([]);
  });
});

describe('isConfirmedHistoryEmpty — drives the confirmed empty state', () => {
  test('true only when the fetch succeeded with zero confirmed flights', () => {
    expect(isConfirmedHistoryEmpty(confirmedHistoryFromLoad({ ok: true, records: [A, C] }))).toBe(true);
    expect(isConfirmedHistoryEmpty(confirmedHistoryFromLoad({ ok: true, records: DATASET }))).toBe(false);
  });

  test('an error is never treated as an empty confirmed list', () => {
    expect(isConfirmedHistoryEmpty(confirmedHistoryFromLoad({ ok: false }))).toBe(false);
  });
});

// ── One dataset, two screens (Home recent + History) ───────────────────────────
//
// Home "טיסות אחרונות" and "היסטוריית טיסות" are backed by the SAME confirmed-only
// dataset and the SAME selector. They differ only in limit: Home = latest 3,
// History = all. This is the regression guard for that single-source rule.
describe('Home recent + History share one confirmed-flight dataset', () => {
  // Backend order: created_at descending (newest first), with unconfirmed/legacy
  // rows interspersed exactly as the list endpoint might leak them.
  const E = record('E', true);
  const F = record('F', true);
  const G = record('G', true);
  // [newest … oldest] → confirmed order is G, F, E, D, B
  const FULL = [G, F, A, E, C, D, B];

  test('History includes ALL confirmed flights and excludes A and C', () => {
    expect(selectConfirmedFlights(FULL).map((r) => r.id)).toEqual(['G', 'F', 'E', 'D', 'B']);
  });

  test('Home shows exactly the latest 3 confirmed flights, excluding A and C', () => {
    expect(HOME_RECENT_FLIGHTS_LIMIT).toBe(3);
    expect(selectRecentConfirmedFlights(FULL).map((r) => r.id)).toEqual(['G', 'F', 'E']);
  });

  test('count equals total confirmed flights only (not all checks)', () => {
    expect(selectConfirmedFlights(FULL).length).toBe(5);
  });

  test('Home recent is a prefix of the History dataset — same source, same order', () => {
    const history = selectConfirmedFlights(FULL);
    const home = selectRecentConfirmedFlights(FULL);
    expect(home).toEqual(history.slice(0, HOME_RECENT_FLIGHTS_LIMIT));
  });

  test('fewer than 3 confirmed flights → Home shows only what exists', () => {
    expect(selectRecentConfirmedFlights([A, B, C]).map((r) => r.id)).toEqual(['B']);
  });

  test('a confirmed red flight against recommendation stays in both views', () => {
    // D is DO_NOT_FLY + confirmedAgainstRecommendation — it remains confirmed.
    expect(selectConfirmedFlights(FULL).map((r) => r.id)).toContain('D');
    expect(D.status).toBe('DO_NOT_FLY');
  });
});
