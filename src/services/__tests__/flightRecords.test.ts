import { ApiError } from '../apiClient';

const mockPatch = jest.fn();
const mockGet = jest.fn();
const mockPost = jest.fn();

jest.mock('../api', () => ({
  __esModule: true,
  default: {
    patch: (...args: unknown[]) => mockPatch(...args),
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
  },
}));

import {
  confirmFlight,
  createFlightCheck,
  getFlightCount,
  normalizeFlightLog,
  normalizeFlightRecord,
} from '../flights';
import {
  confirmedFlightRecords,
  confirmedAgainstRecommendationForLevel,
  isFlightConfirmed,
  isRedConfirmedAgainstRecommendation,
  totalConfirmedFlightCount,
} from '@/utils/flightRecords';
import type { FlightRecord } from '@/types/flight';

function rawRecord(overrides: Record<string, unknown> = {}) {
  return {
    id: 'flight-1',
    status: 'SAFE_TO_FLY',
    checkType: 'immediate',
    createdAt: '2026-06-23T10:00:00.000Z',
    ...overrides,
  };
}

describe('flight record normalization', () => {
  test('legacy rows default to unconfirmed with a safe empty legacy log', () => {
    const record = normalizeFlightRecord(rawRecord({ log: { weatherSnapshot: { windSpeed: 10 } } }));

    expect(record.flightConfirmed).toBe(false);
    expect(record.flightConfirmedAt).toBeNull();
    expect(record.confirmedAgainstRecommendation).toBe(false);
    expect(record.log.schemaVersion).toBe(0);
    expect(record.log.parameters).toEqual([]);
    expect(record.log.weatherSnapshot).toEqual({ windSpeed: 10 });
  });

  test('snake_case database fields normalize once to app conventions', () => {
    const record = normalizeFlightRecord(rawRecord({
      center_lat: 32.1,
      center_lon: 34.8,
      radius_m: 150,
      flight_confirmed: true,
      flight_confirmed_at: '2026-06-23T11:00:00.000Z',
      confirmed_against_recommendation: false,
    }));

    expect(record.center).toEqual({ latitude: 32.1, longitude: 34.8 });
    expect(record.radiusM).toBe(150);
    expect(record.flightConfirmed).toBe(true);
    expect(record.flightConfirmedAt).toBe('2026-06-23T11:00:00.000Z');
  });

  test('legacy parameterResults normalize into versioned parameter access', () => {
    const log = normalizeFlightLog({
      parameterResults: [{ key: 'gusts', label: 'משבי רוח', value: null, status: 'error' }],
    });

    expect(log.schemaVersion).toBe(0);
    expect(log.parameters[0]).toMatchObject({
      key: 'gusts',
      status: 'unavailable',
      unavailable: true,
      message: 'המידע לא התקבל',
    });
  });
});

describe('confirmed-flight selectors', () => {
  const records = [
    normalizeFlightRecord(rawRecord({ id: 'unconfirmed' })),
    normalizeFlightRecord(rawRecord({ id: 'confirmed', flightConfirmed: true })),
    normalizeFlightRecord(rawRecord({
      id: 'red-confirmed',
      status: 'DO_NOT_FLY',
      flightConfirmed: true,
      confirmedAgainstRecommendation: true,
    })),
  ];

  test('unconfirmed checks do not appear in confirmed-only results or count', () => {
    expect(confirmedFlightRecords(records).map((record) => record.id))
      .toEqual(['confirmed', 'red-confirmed']);
    expect(totalConfirmedFlightCount(records)).toBe(2);
    expect(isFlightConfirmed(records[0]!)).toBe(false);
  });

  test('identifies a red flight confirmed against recommendation', () => {
    expect(isRedConfirmedAgainstRecommendation(records[2]!)).toBe(true);
    expect(isRedConfirmedAgainstRecommendation(records[1]!)).toBe(false);
  });

  test.each([
    ['green', false],
    ['yellow', false],
    ['red', true],
  ] as const)('maps %s confirmation to against-recommendation=%s', (level, expected) => {
    expect(confirmedAgainstRecommendationForLevel(level)).toBe(expected);
  });
});

describe('typed flights client', () => {
  beforeEach(() => {
    mockPatch.mockReset();
    mockGet.mockReset();
    mockPost.mockReset();
  });

  test('create returns the normalized server-generated record ID', async () => {
    mockPost.mockResolvedValue({
      data: rawRecord({ id: 'server-flight-id' }),
      error: null,
      status: 201,
    });

    await expect(createFlightCheck({
      userId: 'user-1',
      status: 'SAFE_TO_FLY',
      checkType: 'immediate',
      centerLat: 32.1,
      centerLon: 34.8,
      radiusM: 150,
      locationName: null,
      flightDate: '2026-06-23T10:00:00.000Z',
      permittedAltitude: 50,
      log: { schemaVersion: 1, parameters: [] },
    })).resolves.toMatchObject({ id: 'server-flight-id' });
  });

  test('network failure remains retryable and no local confirmation is applied', async () => {
    mockPatch
      .mockResolvedValueOnce({ data: null, error: new ApiError(0, 'offline'), status: 0 })
      .mockResolvedValueOnce({
        data: rawRecord({ flightConfirmed: true, flightConfirmedAt: '2026-06-23T12:00:00.000Z' }),
        error: null,
        status: 200,
      });

    await expect(confirmFlight('flight-1', { confirmedAgainstRecommendation: false }))
      .rejects.toThrow('offline');
    await expect(confirmFlight('flight-1', { confirmedAgainstRecommendation: false }))
      .resolves.toMatchObject({ flightConfirmed: true });
    expect(mockPatch).toHaveBeenCalledTimes(2);
  });

  test('missing confirmation ID response surfaces a 404', async () => {
    mockPatch.mockResolvedValue({
      data: null,
      error: new ApiError(404, 'Flight check not found'),
      status: 404,
    });

    await expect(confirmFlight('missing', { confirmedAgainstRecommendation: false }))
      .rejects.toMatchObject({ status: 404 });
  });

  test('confirmed-only count uses the explicit query filter', async () => {
    mockGet.mockResolvedValue({ data: { count: 3 }, error: null, status: 200 });

    await expect(getFlightCount('user 1', { confirmedOnly: true })).resolves.toBe(3);
    expect(mockGet).toHaveBeenCalledWith(
      '/flights?userId=user%201&countOnly=true&confirmedOnly=true',
    );
  });

  test('confirmed-only count is 0 when the server returns no count (empty state)', async () => {
    mockGet.mockResolvedValue({ data: {}, error: null, status: 200 });

    await expect(getFlightCount('user-1', { confirmedOnly: true })).resolves.toBe(0);
  });
});
