import {
  normalizePersistedFlightStatus,
  toPersistedFlightStatus,
} from '../flightStatus';

describe('flight status mapping', () => {
  test.each([
    ['green', 'SAFE_TO_FLY'],
    ['yellow', 'FLY_WITH_CAUTION'],
    ['red', 'DO_NOT_FLY'],
  ] as const)('maps runtime %s to persisted %s', (level, status) => {
    expect(toPersistedFlightStatus(level)).toBe(status);
  });

  test.each([
    ['SAFE_TO_FLY', 'SAFE_TO_FLY'],
    ['FLY_WITH_CAUTION', 'FLY_WITH_CAUTION'],
    ['DO_NOT_FLY', 'DO_NOT_FLY'],
    ['green', 'SAFE_TO_FLY'],
    ['yellow', 'FLY_WITH_CAUTION'],
    ['red', 'DO_NOT_FLY'],
  ] as const)('normalizes persisted/legacy value %s', (value, expected) => {
    expect(normalizePersistedFlightStatus(value)).toBe(expected);
  });

  test('unknown persisted values remain unknown', () => {
    expect(normalizePersistedFlightStatus('UNKNOWN')).toBeNull();
  });
});
