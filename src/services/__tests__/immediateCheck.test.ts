import { startImmediateCheck } from '../immediateCheck';

describe('startImmediateCheck', () => {
  test('navigates to analysis without waiting for location first', () => {
    const events: string[] = [];
    const setCenter = jest.fn(() => events.push('clear-stale-center'));
    const setRadius = jest.fn(() => events.push('set-radius'));
    const setDate = jest.fn(() => events.push('set-date'));
    const setHour = jest.fn(() => events.push('set-hour'));
    const setCheckType = jest.fn(() => events.push('set-check-type'));
    const clearAnalysis = jest.fn(() => events.push('clear-analysis'));
    const checkTime = new Date(2026, 5, 23, 14, 42);

    startImmediateCheck({
      setCenter,
      setRadius,
      setDate,
      setHour,
      setCheckType,
      clearAnalysis,
      navigate: () => events.push('navigate'),
      now: () => checkTime,
    });

    expect(setCenter).toHaveBeenCalledWith(null);
    expect(setRadius).toHaveBeenCalledWith(50);
    expect(setDate).toHaveBeenCalledWith(checkTime);
    expect(setHour).toHaveBeenCalledWith(14);
    expect(setCheckType).toHaveBeenCalledWith('immediate');
    expect(events).toEqual([
      'clear-stale-center',
      'clear-analysis',
      'set-radius',
      'set-date',
      'set-hour',
      'set-check-type',
      'navigate',
    ]);
  });
});
