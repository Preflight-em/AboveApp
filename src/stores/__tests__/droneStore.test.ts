import { useDroneStore } from '../droneStore';

const reset = () =>
  useDroneStore.setState({ drones: [], activeDroneId: null, justAdded: false });

const baseInput = {
  name: 'הרחפן שלי',
  manufacturer: 'DJI',
  model: 'Mini 4 Pro',
  weightGrams: 249,
};

beforeEach(reset);

describe('droneStore — single source of truth for the fleet', () => {
  test('adding the first drone makes it the primary/default (active) drone', () => {
    const added = useDroneStore.getState().addDrone(baseInput);
    const { drones, activeDroneId } = useDroneStore.getState();

    expect(drones).toHaveLength(1);
    expect(activeDroneId).toBe(added.id); // available as the primary source
    expect(useDroneStore.getState().justAdded).toBe(true);
  });

  test('adding more drones never changes the existing primary', () => {
    const first = useDroneStore.getState().addDrone(baseInput);
    useDroneStore.getState().addDrone({ ...baseInput, name: 'שני' });

    expect(useDroneStore.getState().drones).toHaveLength(2);
    expect(useDroneStore.getState().activeDroneId).toBe(first.id);
  });

  test('setActiveDrone chooses a new primary; unknown ids are ignored', () => {
    const first = useDroneStore.getState().addDrone(baseInput);
    const second = useDroneStore.getState().addDrone({ ...baseInput, name: 'שני' });

    useDroneStore.getState().setActiveDrone(second.id);
    expect(useDroneStore.getState().activeDroneId).toBe(second.id);

    useDroneStore.getState().setActiveDrone('does-not-exist');
    expect(useDroneStore.getState().activeDroneId).toBe(second.id);

    void first;
  });

  test('updateDrone edits fields in place and leaves the primary selection intact', () => {
    const drone = useDroneStore.getState().addDrone(baseInput);

    useDroneStore.getState().updateDrone(drone.id, {
      name: 'שם חדש',
      registrationNumber: 'IL-123',
    });

    const updated = useDroneStore.getState().drones.find((d) => d.id === drone.id)!;
    expect(updated.name).toBe('שם חדש');
    expect(updated.registrationNumber).toBe('IL-123');
    expect(useDroneStore.getState().activeDroneId).toBe(drone.id);
  });

  test('deleting the primary drone reassigns the primary to a remaining drone', () => {
    const first = useDroneStore.getState().addDrone(baseInput);
    const second = useDroneStore.getState().addDrone({ ...baseInput, name: 'שני' });

    expect(useDroneStore.getState().activeDroneId).toBe(first.id);

    useDroneStore.getState().removeDrone(first.id);

    expect(useDroneStore.getState().drones).toHaveLength(1);
    expect(useDroneStore.getState().activeDroneId).toBe(second.id); // reassigned, not stale
  });

  test('deleting the last drone clears the primary — no stale activeDrone remains', () => {
    const only = useDroneStore.getState().addDrone(baseInput);
    useDroneStore.getState().removeDrone(only.id);

    expect(useDroneStore.getState().drones).toHaveLength(0);
    expect(useDroneStore.getState().activeDroneId).toBeNull();
  });

  test('deleting a non-primary drone leaves the primary untouched', () => {
    const first = useDroneStore.getState().addDrone(baseInput);
    const second = useDroneStore.getState().addDrone({ ...baseInput, name: 'שני' });

    useDroneStore.getState().removeDrone(second.id);

    expect(useDroneStore.getState().activeDroneId).toBe(first.id);
  });
});
