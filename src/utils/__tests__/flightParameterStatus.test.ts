import { effectiveParameterStatus } from '../flightParameterStatus';

describe('effectiveParameterStatus', () => {
  test('does not force available gusts to unavailable', () => {
    expect(effectiveParameterStatus({
      status: 'ok',
      unavailable: false,
    })).toBe('ok');
  });

  test('unavailable gusts remain unavailable', () => {
    expect(effectiveParameterStatus({
      status: 'ok',
      unavailable: true,
    })).toBe('unavailable');
  });
});
