import {
  buildLastCheckedLocation,
  lastCheckedLocationLabel,
  lastCheckedLocationSummary,
} from '../lastCheckedLocation';
import { selectConfirmedFlights } from '../confirmedHistory';
import type { FlightCheckResult, FlightRecord } from '@/types/flight';

const CENTER = { latitude: 32.0853, longitude: 34.7818 };

function analysis(locationName = 'תל אביב-יפו'): FlightCheckResult {
  return {
    risk: {
      kind: 'scored',
      level: 'green',
      score: 0,
      reasons: ['בדיקה לדוגמה'],
      notamDataAvailable: true,
      dataCompleteness: 'full',
      lastUpdatedAt: '2026-06-23T10:00:00.000Z',
    },
    parameters: [],
    airspaceCategory: 'OPEN',
    weather: {
      windSpeed: 10,
      visibility: 10_000,
      temperature: 24,
      condition: 'Clear',
      locationName,
      weatherAvailable: true,
    },
    flightParams: {
      recommendedAltitude: 120,
      estimatedFlightTime: 300,
    },
    center: CENTER,
    radius: 150,
  };
}

function flightRecord(flightConfirmed: boolean): FlightRecord {
  return {
    id: 'confirmed-history-record',
    name: null,
    status: 'SAFE_TO_FLY',
    checkType: 'planned',
    center: CENTER,
    radiusM: 150,
    locationName: 'תל אביב-יפו',
    flightDate: '2026-06-24T08:00:00.000Z',
    permittedAltitude: 120,
    log: { schemaVersion: 1, parameters: [] },
    createdAt: '2026-06-23T07:00:00.000Z',
    updatedAt: null,
    flightConfirmed,
    flightConfirmedAt: null,
    confirmedAgainstRecommendation: false,
  };
}

describe('last checked location', () => {
  test('completed analysis stores only the reusable location context', () => {
    const location = buildLastCheckedLocation({
      analysis: analysis(),
      analyzedAt: new Date('2026-06-23T07:30:00.000Z'),
    });

    expect(location).toEqual({
      center: CENTER,
      radius: 150,
      locationName: 'תל אביב-יפו',
      analyzedAt: '2026-06-23T07:30:00.000Z',
    });
    expect('checkType' in location).toBe(false);
    expect('resultLevel' in location).toBe(false);
  });

  test('shows a location name or coordinate fallback with radius', () => {
    const withName = buildLastCheckedLocation({ analysis: analysis() });
    const fallback = buildLastCheckedLocation({ analysis: analysis('') });

    expect(lastCheckedLocationLabel(withName)).toBe('תל אביב-יפו');
    expect(lastCheckedLocationLabel(fallback)).toBe('32.0853, 34.7818');
    expect(lastCheckedLocationSummary(fallback)).toBe('32.0853, 34.7818 · רדיוס 150 מ׳');
  });

  test('confirmed flight history remains unchanged and excludes unconfirmed rows', () => {
    expect(selectConfirmedFlights([flightRecord(false)])).toEqual([]);
    expect(selectConfirmedFlights([flightRecord(true)])).toHaveLength(1);
  });
});
