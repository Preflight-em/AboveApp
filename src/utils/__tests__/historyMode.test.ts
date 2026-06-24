import { HISTORY_TITLE, resolveHistoryMode } from '../historyMode';

describe('resolveHistoryMode', () => {
  test('mode=confirmed selects confirmed history', () => {
    expect(resolveHistoryMode({ mode: 'confirmed' })).toBe('confirmed');
  });

  test('confirmedOnly flag (string or boolean) selects confirmed history', () => {
    expect(resolveHistoryMode({ confirmedOnly: '1' })).toBe('confirmed');
    expect(resolveHistoryMode({ confirmedOnly: 'true' })).toBe('confirmed');
    expect(resolveHistoryMode({ confirmedOnly: true })).toBe('confirmed');
  });

  test('missing route params default to confirmed mode (never all-checks)', () => {
    expect(resolveHistoryMode({})).toBe('confirmed');
    expect(resolveHistoryMode({ mode: undefined, confirmedOnly: undefined })).toBe('confirmed');
  });

  test('an unknown / stale mode resolves to confirmed, not all', () => {
    expect(resolveHistoryMode({ mode: 'something-else' })).toBe('confirmed');
  });

  test('only an explicit mode=all reaches the internal/debug all-checks list', () => {
    expect(resolveHistoryMode({ mode: 'all' })).toBe('all');
  });

  test('confirmed history title is the flights-only heading', () => {
    expect(HISTORY_TITLE.confirmed).toBe('היסטוריית טיסות');
    expect(HISTORY_TITLE.all).toBe('היסטוריה');
  });
});
