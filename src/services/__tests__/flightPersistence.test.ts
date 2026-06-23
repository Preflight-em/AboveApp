import {
  buildFlightSchedule,
  resetFlightSaveStateForTests,
  saveFlightOnce,
  updateSuccessfulSave,
} from '../flightPersistence';

describe('saveFlightOnce', () => {
  beforeEach(resetFlightSaveStateForTests);

  test('a failed save remains retryable', async () => {
    const save = jest.fn()
      .mockRejectedValueOnce(new Error('network failure'))
      .mockResolvedValueOnce({ id: 'flight-1' });

    await expect(saveFlightOnce('check-1', save)).resolves.toMatchObject({ status: 'failed' });
    await expect(saveFlightOnce('check-1', save)).resolves.toEqual({
      status: 'saved',
      value: { id: 'flight-1' },
    });
    expect(save).toHaveBeenCalledTimes(2);
  });

  test('a successful save is not duplicated', async () => {
    const savedRecord = { id: 'flight-1' };
    const save = jest.fn().mockResolvedValue(savedRecord);

    await expect(saveFlightOnce('check-1', save)).resolves.toEqual({
      status: 'saved',
      value: savedRecord,
    });
    await expect(saveFlightOnce('check-1', save)).resolves.toEqual({
      status: 'duplicate',
      value: savedRecord,
    });
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('concurrent effect executions share the same save attempt', async () => {
    const savedRecord = { id: 'flight-1' };
    let resolveSave!: (value: typeof savedRecord) => void;
    const save = jest.fn(() => new Promise<typeof savedRecord>((resolve) => { resolveSave = resolve; }));

    const first = saveFlightOnce('check-1', save);
    const second = saveFlightOnce('check-1', save);
    resolveSave(savedRecord);

    await expect(first).resolves.toEqual({ status: 'saved', value: savedRecord });
    await expect(second).resolves.toEqual({ status: 'saved', value: savedRecord });
    expect(save).toHaveBeenCalledTimes(1);
  });

  test('the cached record can be refreshed after confirmation', async () => {
    const initialRecord = { id: 'flight-1', flightConfirmed: false };
    const confirmedRecord = { id: 'flight-1', flightConfirmed: true };
    const save = jest.fn().mockResolvedValue(initialRecord);

    await saveFlightOnce('check-1', save);
    updateSuccessfulSave('check-1', confirmedRecord);

    await expect(saveFlightOnce('check-1', save)).resolves.toEqual({
      status: 'duplicate',
      value: confirmedRecord,
    });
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
