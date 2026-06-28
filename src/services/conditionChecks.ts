/**
 * conditionChecks — per-condition status for the analysis intermediate screen.
 *
 * Each flight condition (wind, gusts, rain, cloud, visibility, temperature,
 * regional restrictions) is evaluated independently into one of:
 *   loading | suitable | caution | unsuitable | error
 *
 * Threshold sourcing:
 *   - Airspace / regional restrictions are NOT re-decided here. They come from
 *     the existing risk engine (services/riskEvaluator.ts) via the FlightRiskResult
 *     and the classified AirspaceCategory. This module only translates that
 *     decision into a display row.
 *   - Weather thresholds did not previously exist as DECISION thresholds (the
 *     only weather thresholds in the project, in utils/riskHint.ts, were marked
 *     "presentation only"). WEATHER_THRESHOLDS below consolidates those existing
 *     reference values (wind >20 notable / >35 caution; visibility <5000 reduced;
 *     temp >40 / >33 / <5) into explicit suitable/caution/unsuitable bands so the
 *     per-condition screen can show a status. They are documented in one place.
 *
 * Gusts are evaluated only when the weather provider returns a real gust value.
 * Missing gust data is reported as `error` ("לא ניתן לבדוק") — never fabricated.
 *
 * The overall level combines the strictest weather condition with the airspace
 * verdict (see overallLevel + combineLevels).
 */
import type {
  AirspaceCategory,
  FlightParameterSnapshot,
  FlightParameterStatus,
} from '@/types/flight';
import type { FlightRiskResult } from '@/types/risk';

export type ConditionStatus = 'loading' | 'suitable' | 'caution' | 'unsuitable' | 'error';
export type OverallLevel = 'green' | 'yellow' | 'red';

export type ConditionKey =
  | 'wind' | 'gusts' | 'rain' | 'cloud' | 'visibility' | 'temperature' | 'regional';

export interface ConditionResult {
  key: ConditionKey;
  label: string;
  /** Feather icon name. */
  icon: string;
  /** Display value (e.g. `12 קמ"ש`), or null when unavailable. */
  value: string | null;
  status: ConditionStatus;
  /** Verbal status, never colour-only (e.g. "מתאים לטיסה"). */
  statusText: string;
  /** Short reason used to enrich the summary verdict (caution/unsuitable only). */
  reason?: string;
  /**
   * Whether an `error`/unchecked status on this condition should prevent a full
   * green approval (downgrade to yellow). Cloud/temperature are advisory.
   */
  essential: boolean;
}

export const MISSING_GUST_REASON = 'לא מומלץ לטוס ללא נתון משבי רוח עדכני';

// ── Consolidated weather thresholds ────────────────────────────────────────────
// Derived from the presentation thresholds in utils/riskHint.ts, extended into
// explicit decision bands. Adjust here only — single source of truth.
export const WEATHER_THRESHOLDS = {
  windCautionKmh:        20,   // riskHint: >20 "notable"
  windUnsuitableKmh:     35,   // riskHint: >35 caution action
  gustCautionKmh:        25,
  gustUnsuitableKmh:     40,
  visibilityCautionM:    5_000, // riskHint: <5000 reduced
  visibilityUnsuitableM: 1_500,
  tempSuitableMin:       5,    // riskHint: <5 flagged
  tempSuitableMax:       40,   // riskHint: >40 flagged
  tempUnsuitableMin:     0,
  tempUnsuitableMax:     45,
} as const;

const STATUS_TEXT: Record<ConditionStatus, string> = {
  loading:    'בודק...',
  suitable:   'מתאים לטיסה',
  caution:    'דורש זהירות',
  unsuitable: 'לא מתאים לטיסה',
  error:      'לא ניתן לבדוק',
};

// Static per-condition metadata. Order here defines display order.
const META: Record<ConditionKey, { label: string; icon: string; essential: boolean }> = {
  wind:        { label: 'רוח',            icon: 'wind',        essential: true  },
  gusts:       { label: 'משבי רוח',       icon: 'wind',        essential: true  },
  rain:        { label: 'גשם',            icon: 'cloud-rain',  essential: true  },
  cloud:       { label: 'עננות',          icon: 'cloud',       essential: false },
  visibility:  { label: 'ראות',           icon: 'eye',         essential: true  },
  temperature: { label: 'טמפרטורה',       icon: 'thermometer', essential: false },
  regional:    { label: 'מגבלות אזוריות', icon: 'shield',      essential: true  },
};

export const CONDITION_ORDER: ConditionKey[] = [
  'wind', 'gusts', 'rain', 'cloud', 'visibility', 'temperature', 'regional',
];

// ── Row builders ────────────────────────────────────────────────────────────────

function row(
  key: ConditionKey,
  value: string | null,
  status: ConditionStatus,
  reason?: string,
): ConditionResult {
  return { key, ...META[key], value, status, statusText: STATUS_TEXT[status], reason };
}

/** A row in its initial loading state — used before data arrives. */
export function loadingRow(key: ConditionKey): ConditionResult {
  return row(key, null, 'loading');
}

/** Full ordered list, all loading — initial state for the analysis screen. */
export function initialConditions(): ConditionResult[] {
  return CONDITION_ORDER.map(loadingRow);
}

function errorRow(key: ConditionKey, reason?: string): ConditionResult {
  return row(key, null, 'error', reason);
}

// ── Weather classification ──────────────────────────────────────────────────────

export interface WeatherForChecks {
  /** False when the weather API failed and values are not real data. */
  available: boolean;
  windSpeed: number | null;
  windGust?: number | null;
  visibility: number | null;
  temperature: number | null;
  /** English condition string from the weather API (e.g. "Rain", "Clear"). */
  condition: string | null;
}

/** Minimal English→Hebrew condition translation for display values. */
function translateCondition(condition: string): string {
  const c = condition.toLowerCase();
  if (c.includes('thunder') || c.includes('storm')) return 'סופת רעמים';
  if (c.includes('snow') || c.includes('sleet'))    return 'שלג';
  if (c.includes('drizzle'))                         return 'טפטוף';
  if (c.includes('rain'))                            return 'גשם';
  if (c.includes('fog') || c.includes('mist'))       return 'ערפל';
  if (c.includes('haze') || c.includes('smoke'))     return 'אובך';
  if (c.includes('dust') || c.includes('sand'))      return 'אבק';
  if (c.includes('overcast'))                        return 'מעונן';
  if (c.includes('cloud') || c.includes('partly'))   return 'מעונן חלקית';
  if (c.includes('clear') || c.includes('sunny'))    return 'בהיר';
  return condition;
}

/** Map a condition string to separate rain (precipitation) and cloud statuses. */
function classifySky(condition: string): { rain: ConditionStatus; cloud: ConditionStatus } {
  const c = condition.toLowerCase();
  if (c.includes('thunder') || c.includes('storm')) return { rain: 'unsuitable', cloud: 'unsuitable' };
  if (c.includes('snow') || c.includes('sleet'))    return { rain: 'unsuitable', cloud: 'caution' };
  if (c.includes('rain'))                            return { rain: 'unsuitable', cloud: 'caution' };
  if (c.includes('drizzle'))                         return { rain: 'caution',    cloud: 'caution' };
  if (c.includes('fog') || c.includes('mist') || c.includes('haze'))
                                                     return { rain: 'suitable',   cloud: 'caution' };
  if (c.includes('overcast'))                        return { rain: 'suitable',   cloud: 'caution' };
  if (c.includes('cloud') || c.includes('partly'))  return { rain: 'suitable',   cloud: 'suitable' };
  if (c.includes('clear') || c.includes('sunny'))   return { rain: 'suitable',   cloud: 'suitable' };
  return { rain: 'suitable', cloud: 'suitable' };
}

/**
 * Build the six weather condition rows (wind, gusts, rain, cloud, visibility,
 * temperature). When weather is unavailable every data-backed row is `error`.
 * Gusts is `error` unless the provider returned a real gust value.
 */
export function evaluateWeatherConditions(w: WeatherForChecks): ConditionResult[] {
  if (!w.available) {
    return [
      errorRow('wind'), errorRow('gusts', MISSING_GUST_REASON), errorRow('rain'),
      errorRow('cloud'), errorRow('visibility'), errorRow('temperature'),
    ];
  }

  const T = WEATHER_THRESHOLDS;

  // Wind
  let wind: ConditionResult;
  if (w.windSpeed === null) {
    wind = errorRow('wind');
  } else if (w.windSpeed > T.windUnsuitableKmh) {
    wind = row('wind', `${Math.round(w.windSpeed)} קמ"ש`, 'unsuitable', 'רוח חזקה מדי לטיסה');
  } else if (w.windSpeed > T.windCautionKmh) {
    wind = row('wind', `${Math.round(w.windSpeed)} קמ"ש`, 'caution', 'רוח מורגשת — שמור על קו ראייה');
  } else {
    wind = row('wind', `${Math.round(w.windSpeed)} קמ"ש`, 'suitable');
  }

  // Gusts — direct provider field only, never derived from average wind.
  let gusts: ConditionResult;
  if (w.windGust == null) {
    gusts = errorRow('gusts', MISSING_GUST_REASON);
  } else if (w.windGust > T.gustUnsuitableKmh) {
    gusts = row('gusts', `${Math.round(w.windGust)} קמ"ש`, 'unsuitable', 'משבי רוח חזקים מדי לטיסה');
  } else if (w.windGust > T.gustCautionKmh) {
    gusts = row('gusts', `${Math.round(w.windGust)} קמ"ש`, 'caution', 'משבי רוח מורגשים — הטס בזהירות');
  } else {
    gusts = row('gusts', `${Math.round(w.windGust)} קמ"ש`, 'suitable');
  }

  // Rain + cloud (from the condition string)
  let rain: ConditionResult;
  let cloud: ConditionResult;
  if (w.condition === null) {
    rain = errorRow('rain');
    cloud = errorRow('cloud');
  } else {
    const sky = classifySky(w.condition);
    const rainValue = sky.rain === 'suitable' ? 'ללא משקעים' : translateCondition(w.condition);
    const rainReason =
      sky.rain === 'unsuitable' ? 'משקעים — לא מומלץ לטוס'
      : sky.rain === 'caution'  ? 'משקעים קלים — נדרשת זהירות'
      : undefined;
    rain = row('rain', rainValue, sky.rain, rainReason);

    const cloudReason =
      sky.cloud === 'unsuitable' ? 'עננות כבדה'
      : sky.cloud === 'caution'  ? 'עננות/ערפל — ראות עלולה להיפגע'
      : undefined;
    cloud = row('cloud', translateCondition(w.condition), sky.cloud, cloudReason);
  }

  // Visibility
  let visibility: ConditionResult;
  if (w.visibility === null) {
    visibility = errorRow('visibility');
  } else {
    const value = w.visibility >= 10_000 ? '10+ ק"מ' : `${(w.visibility / 1000).toFixed(1)} ק"מ`;
    if (w.visibility < T.visibilityUnsuitableM) {
      visibility = row('visibility', value, 'unsuitable', 'ראות נמוכה מדי לטיסה');
    } else if (w.visibility < T.visibilityCautionM) {
      visibility = row('visibility', value, 'caution', 'ראות מופחתת — הישאר נמוך');
    } else {
      visibility = row('visibility', value, 'suitable');
    }
  }

  // Temperature
  let temperature: ConditionResult;
  if (w.temperature === null) {
    temperature = errorRow('temperature');
  } else {
    const value = `${Math.round(w.temperature)}°`;
    if (w.temperature < T.tempUnsuitableMin || w.temperature > T.tempUnsuitableMax) {
      temperature = row('temperature', value, 'unsuitable', 'טמפרטורה קיצונית — סיכון לסוללה');
    } else if (w.temperature < T.tempSuitableMin || w.temperature > T.tempSuitableMax) {
      temperature = row('temperature', value, 'caution', 'טמפרטורה גבולית — בדוק את הסוללה');
    } else {
      temperature = row('temperature', value, 'suitable');
    }
  }

  return [wind, gusts, rain, cloud, visibility, temperature];
}

// ── Regional restrictions (airspace) ────────────────────────────────────────────

function airspaceLabel(category: AirspaceCategory): string {
  switch (category) {
    case 'PROHIBITED': return 'אזור אסור';
    case 'DANGEROUS':  return 'אזור מסוכן';
    case 'RESTRICTED': return 'אזור מוגבל';
    case 'OPEN':       return 'אזור פתוח';
  }
}

/**
 * Build the regional-restrictions row from the existing airspace decision.
 * Does NOT re-decide airspace — reflects classifyAirspace + the risk engine.
 * `airspaceCategory === null` means the airspace API gave no usable data → error.
 */
export function evaluateRegionalCondition(
  airspaceCategory: AirspaceCategory | null,
  risk: FlightRiskResult,
): ConditionResult {
  if (airspaceCategory == null) return errorRow('regional');

  // A hard override (airport / restricted / notam) is unconditionally unsuitable.
  if (risk.kind === 'override') {
    const value = airspaceCategory !== 'OPEN' ? airspaceLabel(airspaceCategory) : 'הגבלת טיסה';
    return row('regional', value, 'unsuitable', risk.reasons[0]);
  }
  if (airspaceCategory !== 'OPEN') {
    return row('regional', airspaceLabel(airspaceCategory), 'unsuitable', 'אזור מוגבל לטיסה');
  }
  return row('regional', 'אזור פתוח', 'suitable');
}

// ── Overall level ────────────────────────────────────────────────────────────────

/**
 * Strictest level across a set of conditions.
 * Any unsuitable → red; any caution → yellow; otherwise green.
 * An `error`/`loading` on an ESSENTIAL condition prevents a full green approval
 * (downgraded to yellow) — an essential factor that could not be checked must
 * never read as "cleared to fly".
 */
export function conditionsToLevel(conditions: ConditionResult[]): OverallLevel {
  let level: OverallLevel = 'green';
  let essentialGap = false;
  for (const c of conditions) {
    if (c.status === 'unsuitable') level = 'red';
    else if (c.status === 'caution' && level !== 'red') level = 'yellow';
    if ((c.status === 'error' || c.status === 'loading') && c.essential) essentialGap = true;
  }
  if (level === 'green' && essentialGap) level = 'yellow';
  return level;
}

/** Strictest of several levels: red > yellow > green. */
export function combineLevels(...levels: OverallLevel[]): OverallLevel {
  if (levels.includes('red')) return 'red';
  if (levels.includes('yellow')) return 'yellow';
  return 'green';
}

export function toParameterStatus(status: ConditionStatus): FlightParameterStatus {
  switch (status) {
    case 'suitable':   return 'ok';
    case 'caution':    return 'caution';
    case 'unsuitable': return 'unsuitable';
    case 'loading':
    case 'error':      return 'unavailable';
  }
}

function measuredValue(row: ConditionResult): { value: string | null; unit: string | null } {
  if (row.value === null) return { value: null, unit: null };

  switch (row.key) {
    case 'wind':
    case 'gusts':
      return { value: row.value.replace(/\s*קמ"ש$/, ''), unit: 'קמ"ש' };
    case 'visibility':
      return { value: row.value.replace(/\s*ק"מ$/, ''), unit: 'ק"מ' };
    case 'temperature':
      return { value: row.value.replace(/°$/, ''), unit: '°C' };
    default:
      return { value: row.value, unit: null };
  }
}

/** Serializes final evaluated rows without recalculating their historic status. */
export function serializeConditionParameters(
  conditions: ConditionResult[],
  sourceTimestamps: Partial<Record<ConditionKey, string>> = {},
): FlightParameterSnapshot[] {
  return conditions.map((condition) => {
    const status = toParameterStatus(condition.status);
    const unavailable = status === 'unavailable';
    const measurement = measuredValue(condition);
    const sourceTimestamp = sourceTimestamps[condition.key];

    return {
      key: condition.key,
      label: condition.label,
      value: measurement.value,
      unit: measurement.unit,
      status,
      message: unavailable
        ? condition.reason ?? 'המידע לא התקבל'
        : condition.reason ?? condition.statusText,
      unavailable,
      ...(sourceTimestamp ? { sourceTimestamp } : {}),
    };
  });
}
