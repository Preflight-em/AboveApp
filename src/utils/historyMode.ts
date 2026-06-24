/**
 * History screen modes:
 *  - 'confirmed' — only flights the user explicitly confirmed. This is THE
 *                  user-visible flight dataset and the DEFAULT for the primary
 *                  History screen, including when route params are missing.
 *  - 'all'       — every persisted check (confirmed and unconfirmed). Reserved
 *                  for internal/debug entry points (`mode=all`) ONLY; it is no
 *                  longer linked from the normal product UI.
 *
 * The mode is carried via Expo Router params. Anything other than an explicit
 * `mode=all` resolves to confirmed, so a lost/stale param can never silently
 * fall back to the all-checks list.
 */
export type HistoryMode = 'all' | 'confirmed';

export function resolveHistoryMode(
  params: { mode?: unknown; confirmedOnly?: unknown },
): HistoryMode {
  // Explicit all-checks is the only path to the internal/debug list.
  if (params.mode === 'all') return 'all';
  // Everything else — including missing params — is the confirmed-flight view.
  return 'confirmed';
}

export const HISTORY_TITLE: Record<HistoryMode, string> = {
  all: 'היסטוריה',
  confirmed: 'היסטוריית טיסות',
};
