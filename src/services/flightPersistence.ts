import type { FlightCheckType } from '@/stores/flightStore';

const successfulSaves = new Map<string, unknown>();
const savesInFlight = new Map<string, Promise<SaveOnceResult<unknown>>>();

export type SaveOnceResult<T> =
  | { status: 'saved'; value: T }
  | { status: 'duplicate'; value: T }
  | { status: 'failed'; error: unknown };

/**
 * Deduplicates successful and concurrent saves. Failed attempts are deliberately
 * not retained, allowing a later mount or explicit retry to try again.
 */
export function saveFlightOnce<T>(
  key: string,
  save: () => Promise<T>,
): Promise<SaveOnceResult<T>> {
  if (successfulSaves.has(key)) {
    return Promise.resolve({
      status: 'duplicate',
      value: successfulSaves.get(key) as T,
    });
  }

  const existing = savesInFlight.get(key) as Promise<SaveOnceResult<T>> | undefined;
  if (existing) return existing;

  const attempt = (async (): Promise<SaveOnceResult<T>> => {
    try {
      const value = await save();
      successfulSaves.set(key, value);
      return { status: 'saved', value };
    } catch (error) {
      return { status: 'failed', error };
    } finally {
      savesInFlight.delete(key);
    }
  })();

  savesInFlight.set(key, attempt as Promise<SaveOnceResult<unknown>>);
  return attempt;
}

/** Keeps the cached result in sync after an update to the persisted record. */
export function updateSuccessfulSave<T>(key: string, value: T): void {
  if (successfulSaves.has(key)) successfulSaves.set(key, value);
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
  successfulSaves.clear();
  savesInFlight.clear();
}
