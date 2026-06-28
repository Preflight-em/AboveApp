import {
  formatCheckTime,
  formatCoordinates,
  formatRadius,
  resolveCheckedLocationLabel,
} from '../flightLocationDisplay';

describe('formatRadius', () => {
  test('appends the Hebrew meters unit', () => {
    expect(formatRadius(500)).toBe('500 מ׳');
    expect(formatRadius(50)).toBe('50 מ׳');
  });

  test('rounds fractional radii and guards non-finite values', () => {
    expect(formatRadius(149.6)).toBe('150 מ׳');
    expect(formatRadius(NaN)).toBe('0 מ׳');
  });
});

describe('formatCoordinates', () => {
  test('limits decimals to four by default', () => {
    expect(formatCoordinates({ latitude: 32.0853123, longitude: 34.7818456 }))
      .toBe('32.0853, 34.7818');
  });
});

describe('resolveCheckedLocationLabel', () => {
  const center = { latitude: 32.0853, longitude: 34.7818 };

  test('returns a real label when present', () => {
    expect(resolveCheckedLocationLabel({ locationName: 'הרצליה', center })).toBe('הרצליה');
  });

  test('trims a real label', () => {
    expect(resolveCheckedLocationLabel({ locationName: '  תל אביב-יפו  ', center }))
      .toBe('תל אביב-יפו');
  });

  test('falls back to coordinates when the label is empty', () => {
    expect(resolveCheckedLocationLabel({ locationName: '', center }))
      .toBe('32.0853, 34.7818');
  });

  test('falls back to coordinates when the label is missing entirely', () => {
    expect(resolveCheckedLocationLabel({ center })).toBe('32.0853, 34.7818');
  });

  test('treats the explicit unknown label as no label', () => {
    expect(resolveCheckedLocationLabel({ locationName: 'מיקום לא ידוע', center }))
      .toBe('32.0853, 34.7818');
  });
});

describe('formatCheckTime', () => {
  test('uses "היום" when the selected date is today', () => {
    const now = new Date(2026, 5, 28, 9, 0, 0);
    const sameDay = new Date(2026, 5, 28, 0, 0, 0);
    expect(formatCheckTime(sameDay, 14, now)).toBe('היום, 14:00');
  });

  test('pads single-digit hours', () => {
    const now = new Date(2026, 5, 28, 9, 0, 0);
    expect(formatCheckTime(new Date(2026, 5, 28), 7, now)).toBe('היום, 07:00');
  });

  test('shows a date prefix for a future day', () => {
    const now = new Date(2026, 5, 28, 9, 0, 0);
    const future = new Date(2026, 6, 1, 0, 0, 0);
    const label = formatCheckTime(future, 16, now);
    expect(label).toContain('16:00');
    expect(label).not.toContain('היום');
  });
});
