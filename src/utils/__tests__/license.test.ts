import { getLicenseAltitudeLimit } from '../license';

describe('getLicenseAltitudeLimit', () => {
  test.each([
    ['recreational', 50],
    ['commercial', 100],
    ['advanced', 100],
    ['מטיסן (פנאי)', 50],
    ['מטיס מסחרי עד 25 ק״ג', 100],
    ['מטיס מסחרי עד 2,000 ק״ג', 100],
  ] as const)('maps the stored license value %s explicitly', (value, limit) => {
    expect(getLicenseAltitudeLimit(value)).toBe(limit);
  });

  test.each([undefined, null, '', 'מסחרי', 'unknown'])('defaults unknown value %s safely', (value) => {
    expect(getLicenseAltitudeLimit(value)).toBe(50);
  });
});
