export const LICENSE_OPTIONS = [
  { value: 'עדיין אין רישיון', label: 'עדיין אין רישיון' },
  { value: 'מטיסן', label: 'מטיסן (פנאי)' },
  { value: 'מטיס מסחרי עד 25 ק״ג', label: 'מטיס מסחרי עד 25 ק״ג' },
  { value: 'מטיס מסחרי עד 2,000 ק״ג', label: 'מטיס מסחרי עד 2,000 ק״ג' },
] as const;

export type LicenseOptionValue = (typeof LICENSE_OPTIONS)[number]['value'];

export const NO_LICENSE_VALUE: LicenseOptionValue = 'עדיין אין רישיון';

const LEGACY_LICENSE_LABELS: Record<string, string> = {
  'no-license-yet': 'עדיין אין רישיון',
  'drone-pilot': 'מטיסן (פנאי)',
  recreational: 'מטיסן (פנאי)',
  'מטיסן (פנאי)': 'מטיסן (פנאי)',
  commercial: 'מטיס מסחרי עד 25 ק״ג',
  advanced: 'מטיס מסחרי עד 2,000 ק״ג',
};

export function getLicenseLabel(value: string | null | undefined): string {
  if (!value) return '';
  return LICENSE_OPTIONS.find((option) => option.value === value)?.label
    ?? LEGACY_LICENSE_LABELS[value]
    ?? value;
}
