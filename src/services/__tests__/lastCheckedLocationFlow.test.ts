import { startImmediateCheck } from '../immediateCheck';
import type { LastCheckedLocation } from '@/types/flight';

function deps() {
  return {
    setCenter: jest.fn(),
    setRadius: jest.fn(),
    setDate: jest.fn(),
    setHour: jest.fn(),
    setCheckType: jest.fn(),
    clearAnalysis: jest.fn(),
    navigate: jest.fn(),
    now: () => new Date(2026, 5, 23, 14, 42),
  };
}

function restoreLastCheckedLocation(
  location: LastCheckedLocation,
  d: Pick<ReturnType<typeof deps>, 'setCenter' | 'setRadius'>,
) {
  d.setCenter(location.center);
  d.setRadius(location.radius);
}

describe('last checked location flow', () => {
  test('using the explicit option restores center/radius only', () => {
    const d = deps();
    const location: LastCheckedLocation = {
      center: { latitude: 32.0853, longitude: 34.7818 },
      radius: 150,
      locationName: 'תל אביב-יפו',
      analyzedAt: '2026-06-23T07:00:00.000Z',
    };

    restoreLastCheckedLocation(location, d);

    expect(d.setCenter).toHaveBeenCalledWith({ latitude: 32.0853, longitude: 34.7818 });
    expect(d.setRadius).toHaveBeenCalledWith(150);
    expect(d.setDate).not.toHaveBeenCalled();
    expect(d.setHour).not.toHaveBeenCalled();
    expect(d.setCheckType).not.toHaveBeenCalled();
  });

  test('user can still change parameters after restoring location', () => {
    const d = deps();
    const location: LastCheckedLocation = {
      center: { latitude: 32.0853, longitude: 34.7818 },
      radius: 150,
      locationName: null,
      analyzedAt: '2026-06-23T07:00:00.000Z',
    };

    restoreLastCheckedLocation(location, d);
    d.setRadius(300);
    d.setDate(new Date('2026-06-24T08:00:00.000Z'));
    d.setHour(8);

    expect(d.setRadius).toHaveBeenLastCalledWith(300);
    expect(d.setDate).toHaveBeenCalledWith(new Date('2026-06-24T08:00:00.000Z'));
    expect(d.setHour).toHaveBeenCalledWith(8);
  });

  test('immediate check still reacquires GPS unless user explicitly chooses the last point', () => {
    const d = deps();

    startImmediateCheck({
      setCenter: d.setCenter,
      setRadius: d.setRadius,
      setDate: d.setDate,
      setHour: d.setHour,
      setCheckType: d.setCheckType,
      clearAnalysis: d.clearAnalysis,
      navigate: d.navigate,
      now: d.now,
    });

    expect(d.setCenter).toHaveBeenCalledWith(null);
    expect(d.setRadius).toHaveBeenCalledWith(50);
    expect(d.setCheckType).toHaveBeenCalledWith('immediate');
    expect(d.navigate).toHaveBeenCalledTimes(1);
  });
});
