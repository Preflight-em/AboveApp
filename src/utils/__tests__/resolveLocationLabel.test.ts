import {
  normalizeLocationLabel,
  partsFromGeocodeResponse,
  pickLocationLabel,
  resolveLocationLabel,
  UNKNOWN_LOCATION_LABEL,
} from '../resolveLocationLabel';

jest.mock('@/services/api', () => ({
  __esModule: true,
  default: { get: jest.fn() },
}));

// eslint-disable-next-line @typescript-eslint/no-var-requires
const api = require('@/services/api').default as { get: jest.Mock };

describe('normalizeLocationLabel', () => {
  test('trims real values and rejects empty / whitespace-only / non-strings', () => {
    expect(normalizeLocationLabel('  הרצליה  ')).toBe('הרצליה');
    expect(normalizeLocationLabel('')).toBeNull();
    expect(normalizeLocationLabel('   ')).toBeNull();
    expect(normalizeLocationLabel(undefined)).toBeNull();
    expect(normalizeLocationLabel(42)).toBeNull();
  });
});

describe('pickLocationLabel — fallback order city → locality → … → region → null', () => {
  test('prefers city when present', () => {
    expect(pickLocationLabel({ city: 'תל אביב-יפו', region: 'מחוז תל אביב' })).toBe('תל אביב-יפו');
  });

  test('falls through locality / subregion / district / municipality before region', () => {
    expect(pickLocationLabel({ city: '', locality: 'כפר סבא', region: 'מרכז' })).toBe('כפר סבא');
    expect(pickLocationLabel({ subregion: 'השרון', region: 'מרכז' })).toBe('השרון');
    expect(pickLocationLabel({ district: 'מטה יהודה', region: 'ירושלים' })).toBe('מטה יהודה');
    expect(pickLocationLabel({ municipality: 'רמת גן', region: 'מרכז' })).toBe('רמת גן');
  });

  test('uses region only when nothing more specific exists', () => {
    expect(pickLocationLabel({ region: 'הצפון' })).toBe('הצפון');
  });

  test('returns null when no candidate resolves (caller substitutes the unknown label)', () => {
    expect(pickLocationLabel({ city: '   ', region: '' })).toBeNull();
    expect(pickLocationLabel({})).toBeNull();
    expect(UNKNOWN_LOCATION_LABEL).toBe('מיקום לא ידוע');
  });

  test('empty/whitespace city is ignored in favour of the next tier', () => {
    expect(pickLocationLabel({ city: '  ', locality: 'חיפה' })).toBe('חיפה');
  });
});

describe('partsFromGeocodeResponse', () => {
  test('maps backend city/state onto city/region candidates', () => {
    expect(partsFromGeocodeResponse({ city: 'חיפה', state: 'מחוז חיפה' }))
      .toEqual({ city: 'חיפה', region: 'מחוז חיפה' });
    expect(partsFromGeocodeResponse(null)).toEqual({});
  });
});

describe('resolveLocationLabel (network)', () => {
  beforeEach(() => api.get.mockReset());

  test('resolves the city from a successful reverse-geocode', async () => {
    api.get.mockResolvedValue({ data: { city: 'תל אביב-יפו', state: 'מחוז תל אביב' }, error: null, status: 200 });
    await expect(resolveLocationLabel({ latitude: 32.08, longitude: 34.78 })).resolves.toBe('תל אביב-יפו');
  });

  test('falls back to region when city is blank', async () => {
    api.get.mockResolvedValue({ data: { city: '   ', state: 'מחוז המרכז' }, error: null, status: 200 });
    await expect(resolveLocationLabel({ latitude: 32, longitude: 34 })).resolves.toBe('מחוז המרכז');
  });

  test('returns null on API error (non-critical — caller falls back)', async () => {
    api.get.mockResolvedValue({ data: null, error: { message: 'boom' }, status: 500 });
    await expect(resolveLocationLabel({ latitude: 32, longitude: 34 })).resolves.toBeNull();
  });

  test('returns null when the request rejects', async () => {
    api.get.mockRejectedValue(new Error('network'));
    await expect(resolveLocationLabel({ latitude: 32, longitude: 34 })).resolves.toBeNull();
  });
});
