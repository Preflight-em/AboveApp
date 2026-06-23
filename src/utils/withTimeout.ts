/**
 * withTimeout — bound any promise so a hung async operation can never leave a
 * screen stuck on a spinner. Mirrors the private guard in ensureLocation.ts but
 * is shared so the analysis flow (weather / airspace / reverse-geocode) reuses
 * one implementation instead of duplicating raw timer logic.
 *
 * On timeout the returned promise rejects with TimeoutError unless `fallback`
 * is supplied, in which case it resolves to `fallback` and the original promise
 * is left to settle and be ignored (it is never awaited again).
 */
export class TimeoutError extends Error {
  constructor(message = 'operation timed out') {
    super(message);
    this.name = 'TimeoutError';
  }
}

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  fallback?: { value: T },
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      if (fallback) resolve(fallback.value);
      else reject(new TimeoutError());
    }, ms);

    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err)   => { clearTimeout(timer); reject(err); },
    );
  });
}
