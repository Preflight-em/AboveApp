export type RuntimeRiskLevel = 'green' | 'yellow' | 'red';

export type PersistedFlightStatus =
  | 'SAFE_TO_FLY'
  | 'FLY_WITH_CAUTION'
  | 'DO_NOT_FLY';

const STATUS_BY_LEVEL: Record<RuntimeRiskLevel, PersistedFlightStatus> = {
  green: 'SAFE_TO_FLY',
  yellow: 'FLY_WITH_CAUTION',
  red: 'DO_NOT_FLY',
};

/** Maps the runtime risk level to the stable backend/database representation. */
export function toPersistedFlightStatus(level: RuntimeRiskLevel): PersistedFlightStatus {
  return STATUS_BY_LEVEL[level];
}

/** Accepts current persisted statuses and legacy records that stored risk levels directly. */
export function normalizePersistedFlightStatus(
  value: unknown,
): PersistedFlightStatus | null {
  if (value === 'SAFE_TO_FLY' || value === 'FLY_WITH_CAUTION' || value === 'DO_NOT_FLY') {
    return value;
  }
  if (value === 'green' || value === 'yellow' || value === 'red') {
    return toPersistedFlightStatus(value);
  }
  return null;
}
