import type { FlightCheckType } from '@/stores/flightStore';

const successfulSaveKeys = new Set<string>();
const savesInFlight = new Map<string, Promise<SaveOnceResult>>();

export type SaveOnceResult = 'saved' | 'duplicate' | 'failed';

/**
 * Deduplicates successful and concurrent saves. Failed attempts are deliberately
 * not retained, allowing a later mount or explicit retry to try again.
 */
export function saveFlightOnce(
  key: string,
  save: () => Promise<boolean>,
): Promise<SaveOnceResult> {
  if (successfulSaveKeys.has(key)) return Promise.resolve('duplicate');

  const existing = savesInFlight.get(key);
  if (existing) return existing;

  const attempt = (async (): Promise<SaveOnceResult> => {
    try {
      const succeeded = await save();
      if (!succeeded) return 'failed';
      successfulSaveKeys.add(key);
      return 'saved';
    } catch {
      return 'failed';
    } finally {
      savesInFlight.delete(key);
    }
  })();

  savesInFlight.set(key, attempt);
  return attempt;
}

export function buildFlightSchedule(
  selectedDate: Date,
  selectedHour: number,
  checkType: FlightCheckType,
): { checkType: FlightCheckType; flightDate: Date } {
  const flightDate = new Date(selectedDate);
  if (checkType === 'planned') {
    flightDate.setHours(selectedHour, 0, 0, 0);
  }
  return { checkType, flightDate };
}

/** Test-only reset for module-level successful-save state. */
export function resetFlightSaveStateForTests(): void {
  successfulSaveKeys.clear();
  savesInFlight.clear();
}
