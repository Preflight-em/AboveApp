/**
 * Presentation helpers for confirmed-flight history cards and the detail screen.
 *
 * These map a persisted (and already normalized) FlightRecord onto the Hebrew
 * labels the UI shows. They never expose raw enum values and never recompute
 * the original recommendation — a red flight stays red.
 */
import type { FlightRecord, PersistedFlightStatus } from '@/types/flight';
import { isRedConfirmedAgainstRecommendation } from './flightRecords';

type ConfirmationFields = Pick<
  FlightRecord,
  'status' | 'flightConfirmed' | 'confirmedAgainstRecommendation'
>;

/**
 * Concise indication shown on a confirmed flight:
 *  - "בוצעה למרות ההמלצה" for a red flight confirmed against the recommendation
 *  - "טיסה בוצעה" otherwise
 */
export function confirmedFlightStatusLabel(record: ConfirmationFields): string {
  return isRedConfirmedAgainstRecommendation(record)
    ? 'בוצעה למרות ההמלצה'
    : 'טיסה בוצעה';
}

/** Hebrew label for the original overall recommendation recorded at check time. */
export function recommendationLabel(status: PersistedFlightStatus | null): string {
  switch (status) {
    case 'SAFE_TO_FLY':
      return 'מותר לטוס';
    case 'FLY_WITH_CAUTION':
      return 'מותר בזהירות';
    case 'DO_NOT_FLY':
      return 'אסור לטוס';
    default:
      return 'לא ידוע';
  }
}
