import type {
  FlightCheckResult,
  FlightParameterKey,
  FlightParameterSnapshot,
  FlightParameterStatus,
  RuntimeRiskLevel,
} from '@/types/flight';
import { MISSING_GUST_REASON } from '@/services/conditionChecks';
import { effectiveParameterStatus } from '@/utils/flightParameterStatus';
import {
  formatCheckTime,
  formatRadius,
  resolveCheckedLocationLabel,
} from '@/utils/flightLocationDisplay';

const NO_RISK_REASON = 'לא זוהו גורמי סיכון משמעותיים';

export type SummaryConditionKey = FlightParameterKey | 'humidity' | 'windDirection';

export type SummaryConditionItem = {
  key: SummaryConditionKey;
  label: string;
  value: string;
  status: FlightParameterStatus;
  message: string;
};

export type SummaryVerdictCopy = {
  headline: string;
  support: string;
};

export type SummaryLocationDisplay = {
  eyebrow: string;
  label: string;
  metadata: string;
};

const PARAMETER_LABELS: Partial<Record<FlightParameterKey, string>> = {
  regional: 'אזור טיסה',
  rain: 'מזג אוויר',
  wind: 'רוח',
  gusts: 'משבי רוח',
  visibility: 'ראות',
  temperature: 'טמפרטורה',
};

const PARAMETER_ORDER: FlightParameterKey[] = [
  'regional',
  'rain',
  'wind',
  'gusts',
  'visibility',
  'temperature',
  'cloud',
];

function parameterDisplayValue(parameter: FlightParameterSnapshot): string {
  if (effectiveParameterStatus(parameter) === 'unavailable' || parameter.value === null) return '—';
  return parameter.unit ? `${parameter.value} ${parameter.unit}` : parameter.value;
}

export function buildSummaryLocationDisplay(input: {
  data: FlightCheckResult;
  selectedDate: Date;
  selectedHour: number;
  checkType: 'immediate' | 'planned';
  now?: Date;
}): SummaryLocationDisplay {
  const radius = formatRadius(input.data.radius);
  const time = formatCheckTime(input.selectedDate, input.selectedHour, input.now ?? new Date());
  const timingPrefix = input.checkType === 'planned' ? 'מתוכנן' : 'עכשיו';

  return {
    eyebrow: 'הבדיקה מתייחסת ל:',
    label: resolveCheckedLocationLabel({
      locationName: input.data.weather.locationName,
      center: input.data.center,
    }),
    metadata: `רדיוס ${radius} · ${timingPrefix} · ${time}`,
  };
}

export function selectMainReason(data: FlightCheckResult): string {
  const regional = data.parameters.find((parameter) => parameter.key === 'regional');
  const regionalStatus = regional ? effectiveParameterStatus(regional) : null;
  if (
    data.risk.level === 'red'
    && regional
    && (regionalStatus === 'unsuitable' || regionalStatus === 'unavailable')
  ) {
    return regional.message || data.risk.reasons[0] || 'מגבלת טיסה באזור';
  }

  const missingGusts = data.parameters.find((parameter) =>
    parameter.key === 'gusts'
    && effectiveParameterStatus(parameter) === 'unavailable'
    && parameter.message === MISSING_GUST_REASON,
  );
  if (missingGusts) return MISSING_GUST_REASON;

  const firstReason = data.risk.reasons.find((reason) => reason && reason !== NO_RISK_REASON);
  return firstReason ?? NO_RISK_REASON;
}

export function verdictCopyForLevel(
  level: RuntimeRiskLevel,
  mainReason: string,
): SummaryVerdictCopy {
  switch (level) {
    case 'green':
      return {
        headline: 'אפשר לטוס',
        support: 'התנאים שנבדקו מתאימים לטיסה באזור זה.',
      };
    case 'yellow':
      return {
        headline: 'לא מומלץ לטוס',
        support: mainReason,
      };
    case 'red':
      return {
        headline: 'לא ניתן לטוס כאן',
        support: mainReason,
      };
  }
}

export function buildCompactConditionItems(data: FlightCheckResult): SummaryConditionItem[] {
  const byKey = new Map(data.parameters.map((parameter) => [parameter.key, parameter]));
  const items: SummaryConditionItem[] = [];

  for (const key of PARAMETER_ORDER) {
    const parameter = byKey.get(key);
    if (!parameter) continue;
    items.push({
      key,
      label: PARAMETER_LABELS[key] ?? parameter.label,
      value: parameterDisplayValue(parameter),
      status: effectiveParameterStatus(parameter),
      message: parameter.message,
    });
  }

  if (typeof data.weather.humidity === 'number' && Number.isFinite(data.weather.humidity)) {
    items.push({
      key: 'humidity',
      label: 'לחות',
      value: `${Math.round(data.weather.humidity)}%`,
      status: 'ok',
      message: 'נמדד בזמן הבדיקה',
    });
  }

  if (typeof data.weather.windDirection === 'number' && Number.isFinite(data.weather.windDirection)) {
    items.push({
      key: 'windDirection',
      label: 'כיוון רוח',
      value: `${Math.round(data.weather.windDirection)}°`,
      status: 'ok',
      message: 'נמדד בזמן הבדיקה',
    });
  }

  return items;
}
