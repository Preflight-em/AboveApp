import {
  confirmedHistoryFromLoad,
  isConfirmedHistoryEmpty,
  selectConfirmedHistory,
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

describe('selectConfirmedHistory — only flight_confirmed === true may appear', () => {
  test('includes B and D, excludes A and C', () => {
    expect(selectConfirmedHistory(DATASET).map((r) => r.id)).toEqual(['B', 'D']);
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
