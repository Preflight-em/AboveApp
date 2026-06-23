/**
 * Reproduction + regression guard for the "סה״כ טיסות" count bug.
 *
 * Observed bug: the Home count grew after a completed check even when the user
 * never pressed "יצאתי לטיסה". Root cause class: counting all of a user's rows
 * instead of filtering `flight_confirmed = true` on the database before counting.
 *
 * This suite models the Edge Function's countOnly branch exactly:
 *   COUNT(*) WHERE user_id = :id [AND flight_confirmed = true]
 * and walks the precise sequence from the task.
 */
import {
  decideFlightConfirmation,
  parseConfirmedOnly,
} from '../../../supabase/functions/flights/confirmation';

type Row = {
  id: string;
  user_id: string;
  status: string;
  flight_confirmed: boolean;
  flight_confirmed_at: string | null;
  confirmed_against_recommendation: boolean;
};

const USER = 'user-1';
const NOW = '2026-06-23T12:00:00.000Z';

function savedCheck(id: string, status = 'SAFE_TO_FLY'): Row {
  // A completed condition check, as inserted by POST /flights — never confirmed.
  return {
    id,
    user_id: USER,
    status,
    flight_confirmed: false,
    flight_confirmed_at: null,
    confirmed_against_recommendation: false,
  };
}

/** Mirrors the Edge Function countOnly branch: filter BEFORE counting. */
function serverCount(rows: Row[], userId: string, rawQuery: string): number {
  const params = new URLSearchParams(rawQuery);
  const confirmedOnly = parseConfirmedOnly(params);
  return rows.filter(
    (r) => r.user_id === userId && (!confirmedOnly || r.flight_confirmed === true),
  ).length;
}

/** Confirmation as performed by PATCH confirmFlight, idempotently. */
function confirmRow(row: Row, againstRecommendation: boolean): void {
  const decision = decideFlightConfirmation(row, againstRecommendation, NOW);
  if (!decision.ok || decision.alreadyConfirmed) return;
  row.flight_confirmed = decision.updates.flight_confirmed;
  row.flight_confirmed_at = decision.updates.flight_confirmed_at;
  row.confirmed_against_recommendation = decision.updates.confirmed_against_recommendation;
}

const CONFIRMED_QUERY = `userId=${USER}&countOnly=true&confirmedOnly=true`;

describe('parseConfirmedOnly', () => {
  test('recognizes confirmedOnly=true and the flightConfirmed alias', () => {
    expect(parseConfirmedOnly(new URLSearchParams('confirmedOnly=true'))).toBe(true);
    expect(parseConfirmedOnly(new URLSearchParams('flightConfirmed=true'))).toBe(true);
  });

  test('plain countOnly without the confirmed flag is NOT confirmed-only', () => {
    expect(parseConfirmedOnly(new URLSearchParams('countOnly=true'))).toBe(false);
    expect(parseConfirmedOnly(new URLSearchParams(''))).toBe(false);
  });
});

describe('confirmed-only count — exact bug reproduction sequence', () => {
  test('only confirmed flights are counted across the full lifecycle', () => {
    const rows: Row[] = [];

    // 1. Begin with zero confirmed flights.
    expect(serverCount(rows, USER, CONFIRMED_QUERY)).toBe(0);

    // 2. Save one completed check (flight_confirmed === false).
    const first = savedCheck('check-1');
    rows.push(first);
    // 3. Confirmed-only count remains zero.
    expect(serverCount(rows, USER, CONFIRMED_QUERY)).toBe(0);

    // 4. Confirm that record.
    confirmRow(first, false);
    // 5. Confirmed-only count becomes one.
    expect(serverCount(rows, USER, CONFIRMED_QUERY)).toBe(1);

    // 6. Save another unconfirmed check.
    rows.push(savedCheck('check-2'));
    // 7. Confirmed-only count remains one.
    expect(serverCount(rows, USER, CONFIRMED_QUERY)).toBe(1);

    // 8. Confirm the same flight again (idempotent).
    confirmRow(first, false);
    expect(serverCount(rows, USER, CONFIRMED_QUERY)).toBe(1);
  });

  test('the buggy unfiltered count would have over-counted the same data', () => {
    const rows: Row[] = [savedCheck('check-1'), savedCheck('check-2')];

    // The historical bug: count every saved check (no confirmed filter).
    expect(serverCount(rows, USER, `userId=${USER}&countOnly=true`)).toBe(2);
    // The fix: confirmed-only count ignores unconfirmed checks.
    expect(serverCount(rows, USER, CONFIRMED_QUERY)).toBe(0);
  });

  test('legacy rows with no confirmation field are treated as unconfirmed', () => {
    // A pre-migration row: flight_confirmed absent → not counted as a flight.
    const legacy = { id: 'legacy', user_id: USER, status: 'green' } as unknown as Row;
    expect(serverCount([legacy], USER, CONFIRMED_QUERY)).toBe(0);
  });
});
