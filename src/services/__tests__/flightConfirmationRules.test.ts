import { decideFlightConfirmation } from '../../../supabase/functions/flights/confirmation';

const NOW = '2026-06-23T12:00:00.000Z';

function row(status: string, overrides: Record<string, unknown> = {}) {
  return {
    status,
    flight_confirmed: false,
    flight_confirmed_at: null,
    confirmed_against_recommendation: false,
    ...overrides,
  };
}

describe('flight confirmation rules', () => {
  test.each(['SAFE_TO_FLY', 'FLY_WITH_CAUTION'])(
    '%s confirms normally',
    (status) => {
      const decision = decideFlightConfirmation(row(status), false, NOW);
      expect(decision).toEqual({
        ok: true,
        alreadyConfirmed: false,
        updates: {
          flight_confirmed: true,
          flight_confirmed_at: NOW,
          confirmed_against_recommendation: false,
          updated_at: NOW,
        },
      });
    },
  );

  test('DO_NOT_FLY confirms only as against recommendation', () => {
    const decision = decideFlightConfirmation(row('DO_NOT_FLY'), true, NOW);
    expect(decision.ok).toBe(true);
    if (decision.ok && !decision.alreadyConfirmed) {
      expect(decision.updates.confirmed_against_recommendation).toBe(true);
    }
  });

  test('red normal confirmation is rejected', () => {
    const decision = decideFlightConfirmation(row('DO_NOT_FLY'), false, NOW);
    expect(decision.ok).toBe(false);
  });

  test('safe/caution against-recommendation confirmation is rejected', () => {
    expect(decideFlightConfirmation(row('SAFE_TO_FLY'), true, NOW).ok).toBe(false);
    expect(decideFlightConfirmation(row('FLY_WITH_CAUTION'), true, NOW).ok).toBe(false);
  });

  test('repeated confirmation is unchanged and preserves the original timestamp', () => {
    const originalTimestamp = '2026-06-22T08:00:00.000Z';
    const decision = decideFlightConfirmation(row('SAFE_TO_FLY', {
      flight_confirmed: true,
      flight_confirmed_at: originalTimestamp,
    }), true, NOW);

    expect(decision).toEqual({ ok: true, alreadyConfirmed: true, updates: null });
  });

  test('legacy risk-level statuses remain confirmable', () => {
    expect(decideFlightConfirmation(row('green'), false, NOW).ok).toBe(true);
    expect(decideFlightConfirmation(row('red'), true, NOW).ok).toBe(true);
  });
});
