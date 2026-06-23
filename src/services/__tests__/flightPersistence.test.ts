import {
  buildFlightSchedule,
  resetFlightSaveStateForTests,
  saveFlightOnce,
} from '../flightPersistence';

describe('saveFlightOnce', () => {
  beforeEach(resetFlightSaveStateForTests);

  test('a failed save remains retryable', async () => {
    const save = jest.fn()
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);

    await expect(saveFlightOnce('check-1', save)).resolves.toBe('failed');
    await expect(saveFlightOnce('check-1', save)).resolves.toBe('saved');
    expect(save).toHaveBeenCalledTimes(2);
  });

  test('a successful save is not duplicated', async () => {
    const save = jest.fn().mockResolvedValue(true);

    await expect(saveFlightOnce('check-1', save)).resolves.toBe('saved');
    await expect(saveFlightOnce('check-1', save)).resolves.toBe('duplicate');
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('concurrent effect executions share the same save attempt', async () => {
    let resolveSave!: (value: boolean) => void;
    const save = jest.fn(() => new Promise<boolean>((resolve) => { resolveSave = resolve; }));

    const first = saveFlightOnce('check-1', save);
    const second = saveFlightOnce('check-1', save);
    resolveSave(true);

    await expect(first).resolves.toBe('saved');
    await expect(second).resolves.toBe('saved');
    expect(save).toHaveBeenCalledTimes(1);
  });
});

describe('buildFlightSchedule', () => {
  test('merges the selected hour into the persisted timestamp', () => {
    const selectedDate = new Date(2026, 5, 24, 9, 37, 12);
    const schedule = buildFlightSchedule(selectedDate, 17, 'planned');

    expect(schedule.flightDate.getFullYear()).toBe(2026);
    expect(schedule.flightDate.getMonth()).toBe(5);
    expect(schedule.flightDate.getDate()).toBe(24);
    expect(schedule.flightDate.getHours()).toBe(17);
    expect(schedule.flightDate.getMinutes()).toBe(0);
  });

  test.each(['immediate', 'planned'] as const)(
    'preserves explicit %s flow classification',
    (checkType) => {
      const sameDay = new Date();
      expect(buildFlightSchedule(sameDay, 18, checkType).checkType).toBe(checkType);
    },
  );

  test('preserves the acquisition timestamp for an immediate check', () => {
    const acquiredAt = new Date(2026, 5, 24, 9, 37, 12);
    const schedule = buildFlightSchedule(acquiredAt, 9, 'immediate');

    expect(schedule.flightDate.toISOString()).toBe(acquiredAt.toISOString());
  });
});
