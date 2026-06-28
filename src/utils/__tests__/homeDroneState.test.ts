import {
  selectHomeDroneState,
  homeDroneCta,
  DRONE_ADD_ROUTE,
  DRONE_MANAGE_ROUTE,
} from '../homeDroneState';
import type { Drone } from '@/types/drone';

function drone(id: string): Drone {
  return {
    id,
    name: `drone-${id}`,
    manufacturer: 'DJI',
    model: 'Mini 4 Pro',
    weightGrams: 249,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('selectHomeDroneState', () => {
  test('no drones → no-drones state, cannot check', () => {
    const s = selectHomeDroneState([], null);
    expect(s.status).toBe('no-drones');
    expect(s.activeDrone).toBeNull();
    expect(s.canCheck).toBe(false);
  });

  test('drones but no primary selected → no-primary state, cannot check', () => {
    const s = selectHomeDroneState([drone('a'), drone('b')], null);
    expect(s.status).toBe('no-primary');
    expect(s.activeDrone).toBeNull();
    expect(s.canCheck).toBe(false);
  });

  test('drones but activeDroneId points at a missing drone → no-primary', () => {
    const s = selectHomeDroneState([drone('a')], 'ghost');
    expect(s.status).toBe('no-primary');
    expect(s.canCheck).toBe(false);
  });

  test('primary drone exists → ready state, can check, returns the drone', () => {
    const a = drone('a');
    const s = selectHomeDroneState([a, drone('b')], 'a');
    expect(s.status).toBe('ready');
    expect(s.activeDrone).toBe(a);
    expect(s.canCheck).toBe(true);
  });
});

describe('homeDroneCta', () => {
  test('no-drones CTA adds a drone (navigates to the add route)', () => {
    const cta = homeDroneCta('no-drones');
    expect(cta?.label).toBe('הוספת רחפן');
    expect(cta?.route).toBe(DRONE_ADD_ROUTE);
  });

  test('no-primary CTA chooses a primary (navigates to the manage route)', () => {
    const cta = homeDroneCta('no-primary');
    expect(cta?.label).toBe('בחירת רחפן ראשי');
    expect(cta?.route).toBe(DRONE_MANAGE_ROUTE);
  });

  test('ready state has no CTA', () => {
    expect(homeDroneCta('ready')).toBeNull();
  });
});
