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

  test('defaults to all checks when no confirmed param is present', () => {
    expect(resolveHistoryMode({})).toBe('all');
    expect(resolveHistoryMode({ mode: 'all' })).toBe('all');
    expect(resolveHistoryMode({ mode: 'something-else' })).toBe('all');
  });

  test('confirmed history title is the flights-only heading', () => {
    expect(HISTORY_TITLE.confirmed).toBe('היסטוריית טיסות');
    expect(HISTORY_TITLE.all).toBe('היסטוריה');
  });
});
