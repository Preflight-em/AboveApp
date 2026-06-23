/**
 * History screen has two modes:
 *  - 'all'       — every persisted check (default; preserves existing behavior)
 *  - 'confirmed' — only checks the user explicitly confirmed as actual flights
 *
 * The mode is carried via Expo Router params (`mode=confirmed` or `confirmedOnly=1`).
 */
export type HistoryMode = 'all' | 'confirmed';

export function resolveHistoryMode(
  params: { mode?: unknown; confirmedOnly?: unknown },
): HistoryMode {
  if (
    params.mode === 'confirmed'
    || params.confirmedOnly === '1'
    || params.confirmedOnly === 'true'
    || params.confirmedOnly === true
  ) {
    return 'confirmed';
  }
  return 'all';
}

export const HISTORY_TITLE: Record<HistoryMode, string> = {
  all: 'היסטוריה',
  confirmed: 'היסטוריית טיסות',
};
