import { startImmediateCheck } from '../immediateCheck';

describe('startImmediateCheck', () => {
  test('stores the validated current center before navigation', async () => {
    const events: string[] = [];
    const setCenter = jest.fn((center) => events.push(center ? 'set-current-center' : 'clear-stale-center'));
    const checkTime = new Date(2026, 5, 23, 14, 42);

    const result = await startImmediateCheck({
      acquireLocation: async () => ({
        ok: true,
        coordinate: { latitude: 32.0853, longitude: 34.7818 },
      }),
      setCenter,
      setRadius: jest.fn(),
      setDate: jest.fn(),
      setHour: jest.fn(),
      setCheckType: jest.fn(),
      clearAnalysis: jest.fn(),
      navigate: () => events.push('navigate'),
      now: () => checkTime,
    });

    expect(result.ok).toBe(true);
    expect(setCenter).toHaveBeenNthCalledWith(1, null);
    expect(setCenter).toHaveBeenNthCalledWith(2, { latitude: 32.0853, longitude: 34.7818 });
    expect(events).toEqual(['clear-stale-center', 'set-current-center', 'navigate']);
  });

  test('failed acquisition clears stale center and never navigates', async () => {
    const setCenter = jest.fn();
    const navigate = jest.fn();

    const result = await startImmediateCheck({
      acquireLocation: async () => ({
        ok: false,
        kind: 'position_unavailable',
        canOpenSettings: false,
      }),
      setCenter,
      setRadius: jest.fn(),
      setDate: jest.fn(),
      setHour: jest.fn(),
      setCheckType: jest.fn(),
      clearAnalysis: jest.fn(),
      navigate,
    });

    expect(result.ok).toBe(false);
    expect(setCenter).toHaveBeenCalledTimes(1);
    expect(setCenter).toHaveBeenCalledWith(null);
    expect(navigate).not.toHaveBeenCalled();
  });
});
