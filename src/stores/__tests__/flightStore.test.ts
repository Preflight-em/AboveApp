import { useFlightStore } from '../flightStore';
import type { LastCheckedLocation } from '@/types/flight';

function lastLocation(): LastCheckedLocation {
  return {
    center: { latitude: 32, longitude: 34 },
    radius: 150,
    locationName: null,
    analyzedAt: '2026-06-23T10:00:00.000Z',
  };
}

beforeEach(() => {
  useFlightStore.setState({
    center: null,
    radius: 50,
    selectedDate: null,
    selectedHour: null,
    checkType: null,
    currentAnalysis: null,
    lastCheckedLocation: null,
  });
});

describe('flightStore last checked location', () => {
  test('completed analysis can store the last checked location context', () => {
    useFlightStore.getState().setLastCheckedLocation(lastLocation());

    expect(useFlightStore.getState().lastCheckedLocation).toEqual(lastLocation());
  });

  test('the model is a single reusable location, not a recent checks list', () => {
    const first = lastLocation();
    const second = {
      ...lastLocation(),
      center: { latitude: 31.7683, longitude: 35.2137 },
      radius: 250,
      locationName: 'ירושלים',
      analyzedAt: '2026-06-23T11:00:00.000Z',
    };

    useFlightStore.getState().setLastCheckedLocation(first);
    useFlightStore.getState().setLastCheckedLocation(second);

    const state = useFlightStore.getState();
    expect(state.lastCheckedLocation).toEqual(second);
    expect('recentChecks' in state).toBe(false);
  });
});
