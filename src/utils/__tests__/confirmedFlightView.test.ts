import { confirmedFlightStatusLabel, recommendationLabel } from '../confirmedFlightView';
import type { FlightRecord } from '@/types/flight';

type Confirmation = Pick<
  FlightRecord,
  'status' | 'flightConfirmed' | 'confirmedAgainstRecommendation'
>;

describe('confirmedFlightStatusLabel', () => {
  test('a normal confirmed flight reads "טיסה בוצעה"', () => {
    const record: Confirmation = {
      status: 'SAFE_TO_FLY',
      flightConfirmed: true,
      confirmedAgainstRecommendation: false,
    };
    expect(confirmedFlightStatusLabel(record)).toBe('טיסה בוצעה');
  });

  test('a red flight confirmed against the recommendation reads "בוצעה למרות ההמלצה"', () => {
    const record: Confirmation = {
      status: 'DO_NOT_FLY',
      flightConfirmed: true,
      confirmedAgainstRecommendation: true,
    };
    expect(confirmedFlightStatusLabel(record)).toBe('בוצעה למרות ההמלצה');
  });

  test('a red flight not flagged against recommendation stays a normal confirmation', () => {
    const record: Confirmation = {
      status: 'DO_NOT_FLY',
      flightConfirmed: true,
      confirmedAgainstRecommendation: false,
    };
    expect(confirmedFlightStatusLabel(record)).toBe('טיסה בוצעה');
  });
});

describe('recommendationLabel', () => {
  test('maps persisted statuses to Hebrew, never raw enums', () => {
    expect(recommendationLabel('SAFE_TO_FLY')).toBe('מותר לטוס');
    expect(recommendationLabel('FLY_WITH_CAUTION')).toBe('מותר בזהירות');
    expect(recommendationLabel('DO_NOT_FLY')).toBe('אסור לטוס');
    expect(recommendationLabel(null)).toBe('לא ידוע');
  });
});
