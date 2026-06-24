/**
 * End-to-end contract for the confirmed-History data path:
 *   save (POST) → normalize → selectConfirmedHistory  (and the same after confirm).
 *
 * This proves the persistence + normalization + selection layers are correct in
 * isolation: a saved-but-unconfirmed check never renders as a flight, and only a
 * genuine boolean `true` (from the DB / API) flips flightConfirmed. The History
 * bug was therefore NOT in these layers — see app/(tabs)/log.tsx for the routing
 * (mode-resolution) root cause.
 */
const mockGet = jest.fn();
const mockPost = jest.fn();
const mockPatch = jest.fn();

jest.mock('../api', () => ({
  __esModule: true,
  default: {
    get: (...args: unknown[]) => mockGet(...args),
    post: (...args: unknown[]) => mockPost(...args),
    patch: (...args: unknown[]) => mockPatch(...args),
  },
}));

import { confirmFlight, createFlightCheck, normalizeFlightRecord } from '../flights';
import { selectConfirmedHistory } from '@/utils/confirmedHistory';

const SAVE_INPUT = {
  userId: 'user-1',
  status: 'SAFE_TO_FLY' as const,
  checkType: 'immediate' as const,
  centerLat: 32.0853,
  centerLon: 34.7818,
  radiusM: 50,
  locationName: 'תל אביב-יפו',
  flightDate: '2026-06-23T10:00:00.000Z',
  permittedAltitude: 120,
  log: { schemaVersion: 1, parameters: [] },
};

beforeEach(() => {
  mockGet.mockReset();
  mockPost.mockReset();
  mockPatch.mockReset();
});

describe('save → normalize → select (unconfirmed)', () => {
  test('the save payload carries NO confirmation field', async () => {
    mockPost.mockResolvedValue({
      data: { id: 'check-1', status: 'SAFE_TO_FLY', checkType: 'immediate', createdAt: SAVE_INPUT.flightDate, flightConfirmed: false },
      error: null,
      status: 201,
    });

    await createFlightCheck(SAVE_INPUT);

    expect(mockPost).toHaveBeenCalledTimes(1);
    const [, body] = mockPost.mock.calls[0];
    expect(body).not.toHaveProperty('flightConfirmed');
    expect(body).not.toHaveProperty('flight_confirmed');
    expect(body).not.toHaveProperty('confirmedAgainstRecommendation');
  });

  test('a freshly saved check normalizes to flightConfirmed=false and is excluded', async () => {
    mockPost.mockResolvedValue({
      data: { id: 'check-1', status: 'SAFE_TO_FLY', checkType: 'immediate', createdAt: SAVE_INPUT.flightDate, flightConfirmed: false },
      error: null,
      status: 201,
    });

    const saved = await createFlightCheck(SAVE_INPUT);
    expect(saved.flightConfirmed).toBe(false);
    expect(selectConfirmedHistory([saved])).toEqual([]);
  });
});

describe('confirm → normalize → select (confirmed)', () => {
  test('after confirmFlight the record is confirmed and included exactly once', async () => {
    mockPatch.mockResolvedValue({
      data: {
        id: 'check-1',
        status: 'SAFE_TO_FLY',
        checkType: 'immediate',
        createdAt: SAVE_INPUT.flightDate,
        flightConfirmed: true,
        flightConfirmedAt: '2026-06-23T11:00:00.000Z',
      },
      error: null,
      status: 200,
    });

    const confirmed = await confirmFlight('check-1', { confirmedAgainstRecommendation: false });
    expect(confirmed.flightConfirmed).toBe(true);

    const rendered = selectConfirmedHistory([confirmed]);
    expect(rendered).toHaveLength(1);
    expect(rendered[0].id).toBe('check-1');
  });
});

describe('normalization coercion — only boolean true becomes true', () => {
  const cases: { label: string; raw: Record<string, unknown>; expected: boolean }[] = [
    { label: 'boolean false',  raw: { flight_confirmed: false },   expected: false },
    { label: 'string "false"', raw: { flight_confirmed: 'false' }, expected: false },
    { label: 'missing field',  raw: {},                            expected: false },
    { label: 'null',           raw: { flight_confirmed: null },    expected: false },
    { label: 'zero',           raw: { flight_confirmed: 0 },       expected: false },
    { label: 'string "true"',  raw: { flight_confirmed: 'true' },  expected: false },
    { label: 'boolean true',   raw: { flight_confirmed: true },    expected: true },
  ];

  test.each(cases)('$label → flightConfirmed=$expected and selection matches', ({ raw, expected }) => {
    const record = normalizeFlightRecord({
      id: 'x', status: 'SAFE_TO_FLY', checkType: 'immediate', createdAt: SAVE_INPUT.flightDate, ...raw,
    });
    expect(record.flightConfirmed).toBe(expected);
    expect(selectConfirmedHistory([record])).toHaveLength(expected ? 1 : 0);
  });

  test('camelCase flightConfirmed=true (API contract) is honored', () => {
    const record = normalizeFlightRecord({
      id: 'x', status: 'SAFE_TO_FLY', checkType: 'immediate', createdAt: SAVE_INPUT.flightDate, flightConfirmed: true,
    });
    expect(record.flightConfirmed).toBe(true);
  });

  test('a confirmation timestamp alone never implies confirmation', () => {
    const record = normalizeFlightRecord({
      id: 'x', status: 'SAFE_TO_FLY', checkType: 'immediate', createdAt: SAVE_INPUT.flightDate,
      flight_confirmed: false, flight_confirmed_at: '2026-06-23T11:00:00.000Z',
    });
    expect(record.flightConfirmed).toBe(false);
    expect(selectConfirmedHistory([record])).toEqual([]);
  });
});
