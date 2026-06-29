import {
  LICENSE_OPTIONS,
  NO_LICENSE_VALUE,
  getLicenseLabel,
} from '@/constants/licenseOptions';
import { getLicenseAltitudeLimit } from '../license';

describe('LICENSE_OPTIONS', () => {
  test('contains exactly the supported setup licenses', () => {
    expect(LICENSE_OPTIONS).toEqual([
      { value: 'עדיין אין רישיון', label: 'עדיין אין רישיון' },
      { value: 'מטיסן', label: 'מטיסן (פנאי)' },
      { value: 'מטיס מסחרי עד 25 ק״ג', label: 'מטיס מסחרי עד 25 ק״ג' },
      { value: 'מטיס מסחרי עד 2,000 ק״ג', label: 'מטיס מסחרי עד 2,000 ק״ג' },
    ]);
  });

  test('keeps the leisure license value stable while showing the updated label', () => {
    expect(LICENSE_OPTIONS[1]).toEqual({
      value: 'מטיסן',
      label: 'מטיסן (פנאי)',
    });
    expect(getLicenseLabel('מטיסן')).toBe('מטיסן (פנאי)');
  });

  test('maps legacy stored license values without exposing them as options', () => {
    expect(LICENSE_OPTIONS.map((option) => option.value)).not.toContain('drone-pilot');
    expect(LICENSE_OPTIONS.map((option) => option.value)).not.toContain('commercial');
    expect(LICENSE_OPTIONS.map((option) => option.value)).not.toContain('other');
    expect(getLicenseLabel('drone-pilot')).toBe('מטיסן (פנאי)');
  });
});

describe('getLicenseAltitudeLimit', () => {
  test.each([
    [NO_LICENSE_VALUE, 50],
    ['מטיסן', 50],
    ['מטיס מסחרי עד 25 ק״ג', 100],
    ['מטיס מסחרי עד 2,000 ק״ג', 100],
  ] as const)('maps the stored license value %s explicitly', (value, limit) => {
    expect(getLicenseAltitudeLimit(value)).toBe(limit);
  });

  test.each([
    ['no-license-yet', 50],
    ['recreational', 50],
    ['commercial', 100],
    ['advanced', 100],
    ['מטיסן (פנאי)', 50],
  ] as const)('keeps legacy stored license value %s compatible', (value, limit) => {
    expect(getLicenseAltitudeLimit(value)).toBe(limit);
  });

  test.each([undefined, null, '', 'מסחרי', 'unknown'])('defaults unknown value %s safely', (value) => {
    expect(getLicenseAltitudeLimit(value)).toBe(50);
  });
});
