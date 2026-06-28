/**
 * analysisFlow — the real, sequential flight-check pipeline behind the analysis
 * screen, expressed as a pure, dependency-injected orchestrator so the control
 * flow (stage ordering, criticality, cancellation, partial-data handling) is
 * testable without rendering React Native.
 *
 * The checklist the user sees is built ONLY from operations that actually run:
 *   1. איתור מיקום              — use the planned center or acquire GPS (critical)
 *   2. זיהוי העיר               — reverse-geocode the city name       (non-critical metadata)
 *   3. קבלת נתוני מזג האוויר     — fetch weather                       (non-critical)
 *   4. בדיקת מהירות הרוח         — wind from the weather response
 *   5. בדיקת ראות                — visibility from the weather response
 *   6. בדיקת טמפרטורה            — temperature from the weather response
 *   7. בדיקת תנאי שמיים ומשקעים  — rain + cloud from the weather response
 *   8. בדיקת מרחב אווירי         — airspace + risk engine              (critical for a green result)
 *   9. חישוב תוצאת הטיסה         — combine into the final verdict
 *
 * There is intentionally NO separate gusts stage: gusts are derived from the
 * weather response alongside wind speed and persisted in the result parameters.
 *
 * Thresholds are NOT decided here — weather bands live in conditionChecks.ts and
 * airspace risk lives in riskEvaluator.ts. This module only sequences them and
 * maps their existing statuses onto checklist rows.
 */
import type { AirspaceCategory, Coordinate, FlightCheckResult } from '@/types/flight';
import type { FlightRiskResult, RiskEvaluatorInput } from '@/types/risk';
import type { WeatherResponse } from '@/types/weather';
import type { EnsureLocationResult, LocationFailureKind } from '@/utils/ensureLocation';
import { normalizeLocationLabel } from '@/utils/resolveLocationLabel';
import { evaluate } from './riskEvaluator';
import {
  combineLevels,
  conditionsToLevel,
  evaluateRegionalCondition,
  evaluateWeatherConditions,
  serializeConditionParameters,
  type ConditionResult,
  type ConditionStatus,
} from './conditionChecks';

const NO_RISK_REASON = 'לא זוהו גורמי סיכון משמעותיים';

// ── Checklist model ─────────────────────────────────────────────────────────────

export type ChecklistStageId =
  | 'location' | 'city' | 'weather'
  | 'wind' | 'visibility' | 'temperature' | 'sky'
  | 'airspace' | 'compute';

/** Lifecycle of a single checklist row. */
export type ChecklistState = 'pending' | 'active' | 'success' | 'warning' | 'failure';

/** Visual tone, kept separate from `state` so colour is never the only signal. */
export type ChecklistTone = 'neutral' | 'info' | 'success' | 'warning' | 'danger';

export interface ChecklistStage {
  id: ChecklistStageId;
  label: string;
  icon: string;
  /** Critical stages gate the run: a critical failure stops navigation to Summary. */
  critical: boolean;
  state: ChecklistState;
  /** Verbal status — accompanies icon + colour (e.g. "ממתין", "בודק...", "הושלם"). */
  statusText: string;
  tone: ChecklistTone;
  /** Optional measured value (e.g. "23 קמ\"ש", the resolved city). */
  value: string | null;
}

export const CHECKLIST_STATE_TEXT: Record<ChecklistState, string> = {
  pending: 'ממתין',
  active:  'בודק...',
  success: 'הושלם',
  warning: 'הושלם חלקית',
  failure: 'לא הושלם',
};

const STAGE_META: Record<ChecklistStageId, { label: string; icon: string; critical: boolean }> = {
  location:    { label: 'איתור מיקום',              icon: 'map-pin',      critical: true  },
  city:        { label: 'זיהוי העיר',               icon: 'map',          critical: false },
  weather:     { label: 'קבלת נתוני מזג האוויר',    icon: 'cloud',        critical: false },
  wind:        { label: 'בדיקת מהירות הרוח',        icon: 'wind',         critical: false },
  visibility:  { label: 'בדיקת ראות',               icon: 'eye',          critical: false },
  temperature: { label: 'בדיקת טמפרטורה',           icon: 'thermometer',  critical: false },
  sky:         { label: 'בדיקת תנאי שמיים ומשקעים', icon: 'cloud-rain',   critical: false },
  airspace:    { label: 'בדיקת מרחב אווירי',        icon: 'shield',       critical: true  },
  compute:     { label: 'חישוב תוצאת הטיסה',        icon: 'check-circle', critical: false },
};

export const STAGE_ORDER: ChecklistStageId[] = [
  'location', 'city', 'weather', 'wind', 'visibility', 'temperature', 'sky', 'airspace', 'compute',
];

function baseStage(id: ChecklistStageId): ChecklistStage {
  return {
    id,
    label: STAGE_META[id].label,
    icon: STAGE_META[id].icon,
    critical: STAGE_META[id].critical,
    state: 'pending',
    statusText: CHECKLIST_STATE_TEXT.pending,
    tone: 'neutral',
    value: null,
  };
}

/** The initial all-pending checklist, used as the screen's first render. */
export function initialStages(): ChecklistStage[] {
  return STAGE_ORDER.map(baseStage);
}

/**
 * Maps a terminal per-condition status onto a checklist row view. `error` (no
 * data received) is a neutral "לא הושלם" — it is never shown as completed.
 */
export function checklistViewForCondition(
  status: ConditionStatus,
): { state: ChecklistState; tone: ChecklistTone } {
  switch (status) {
    case 'suitable':   return { state: 'success', tone: 'success' };
    case 'caution':    return { state: 'warning', tone: 'warning' };
    case 'unsuitable': return { state: 'failure', tone: 'danger' };
    case 'error':      return { state: 'failure', tone: 'neutral' };
    case 'loading':    return { state: 'active',  tone: 'info' };
  }
}

// ── Airspace input assembly (moved verbatim from analysis.tsx — unchanged logic) ──

/** Derive the worst-case airspace category from raw backend data. */
export function classifyAirspace(d: Record<string, any>): AirspaceCategory {
  if (d.isProhibited === true) return 'PROHIBITED';
  if (d.isDangerous  === true) return 'DANGEROUS';
  if (d.isRestricted === true) return 'RESTRICTED';

  const candidates = [d.zoneType, d.airspaceCategory, d.airspaceType, d.type, d.category]
    .filter(Boolean)
    .map((v: unknown) => String(v).toUpperCase());

  for (const val of candidates) {
    if (val.includes('PROHIBIT') || val === 'P' || /^P[-/]/.test(val)) return 'PROHIBITED';
    if (val.includes('DANGER')   || val === 'D' || /^D[-/]/.test(val)) return 'DANGEROUS';
    if (val.includes('RESTRICT') || val === 'R' || /^R[-/]/.test(val)) return 'RESTRICTED';
  }

  const name = String(d.zoneName ?? d.name ?? '').toUpperCase();
  if (/\bP[-\s/]\d/.test(name) || name.includes('PROHIBIT')) return 'PROHIBITED';
  if (/\bD[-\s/]\d/.test(name) || name.includes('DANGER'))   return 'DANGEROUS';
  if (/\bR[-\s/]\d/.test(name) || name.includes('RESTRICT')) return 'RESTRICTED';

  if (d.recommendation === 'DO_NOT_FLY') return 'RESTRICTED';
  if ((d.restrictions as string[] | undefined)?.length) return 'RESTRICTED';

  return 'OPEN';
}

/** Translate raw airspace data into the canonical RiskEvaluatorInput shape. */
export function assembleRiskInput(
  airspaceData: Record<string, any> | null,
): { riskInput: RiskEvaluatorInput; airspaceCategory: AirspaceCategory | null } {
  if (!airspaceData) {
    return {
      riskInput: {
        distanceToAirportRunway:           null,
        distanceToMilitaryInfrastructure:  null,
        distanceToEmergencyInfrastructure: null,
        distanceToNearestPerson:           null,
        distanceToInfrastructure:          null,
        isRestrictedArea:                  null,
        isPopulatedArea:                   null,
        notamActive:                       null,
      },
      airspaceCategory: null,
    };
  }

  const category = classifyAirspace(airspaceData);

  return {
    riskInput: {
      distanceToAirportRunway:
        typeof airspaceData.nearestAirportKm === 'number' ? airspaceData.nearestAirportKm : null,
      distanceToMilitaryInfrastructure:  null,
      distanceToEmergencyInfrastructure: null,
      distanceToNearestPerson:           null,
      distanceToInfrastructure:          null,
      isRestrictedArea: category !== 'OPEN',
      isPopulatedArea:  null,
      notamActive: null,
    },
    airspaceCategory: category,
  };
}

function isValidCoordinate(c: Coordinate | null): c is Coordinate {
  return !!c
    && Number.isFinite(c.latitude) && c.latitude >= -90 && c.latitude <= 90
    && Number.isFinite(c.longitude) && c.longitude >= -180 && c.longitude <= 180;
}

// ── Orchestrator ──────────────────────────────────────────────────────────────

export interface AnalysisFlowDeps {
  /** Immediate checks may acquire GPS; planned checks must provide a center. */
  checkType: 'immediate' | 'planned' | null;
  /** Preselected center. Null is valid only for immediate checks before GPS. */
  center: Coordinate | null;
  radius: number;
  licenseAltLimit: number;
  /** GPS acquisition, used only when no valid `center` is provided. */
  acquireLocation: () => Promise<EnsureLocationResult>;
  /** Reverse-geocode to a concise label; resolves null on failure/timeout. */
  resolveCity: (coord: Coordinate) => Promise<string | null>;
  /** Fetch weather; resolves null on failure (never throws into the flow). */
  fetchWeather: (coord: Coordinate) => Promise<WeatherResponse | null>;
  /** Fetch airspace; resolves null on failure (never throws into the flow). */
  fetchAirspace: (coord: Coordinate) => Promise<Record<string, any> | null>;
  /** Receives a fresh checklist snapshot on every stage transition. */
  onStages: (stages: ChecklistStage[]) => void;
  /** Returns true once the user has left / unmounted; the flow then bails out. */
  isCancelled?: () => boolean;
}

export type AnalysisFlowOutcome =
  | { status: 'cancelled' }
  | { status: 'location_error'; failure: { kind: LocationFailureKind; canOpenSettings: boolean }; stages: ChecklistStage[] }
  | { status: 'ready'; result: FlightCheckResult; stages: ChecklistStage[] };

export async function runFlightAnalysis(deps: AnalysisFlowDeps): Promise<AnalysisFlowOutcome> {
  const stages = new Map<ChecklistStageId, ChecklistStage>(
    STAGE_ORDER.map((id) => [id, baseStage(id)]),
  );
  const cancelled = () => deps.isCancelled?.() ?? false;
  const snapshot = (): ChecklistStage[] => STAGE_ORDER.map((id) => ({ ...stages.get(id)! }));
  const emit = () => deps.onStages(snapshot());
  const set = (id: ChecklistStageId, patch: Partial<ChecklistStage>) => {
    stages.set(id, { ...stages.get(id)!, ...patch });
    emit();
  };
  const activate = (id: ChecklistStageId, statusText = CHECKLIST_STATE_TEXT.active) =>
    set(id, { state: 'active', tone: 'info', statusText });

  emit(); // initial all-pending render

  // ── 1. Location (critical) ─────────────────────────────────────────────────
  activate('location');
  let coord: Coordinate;
  if (isValidCoordinate(deps.center)) {
    coord = deps.center;
  } else {
    if (deps.checkType === 'planned') {
      set('location', { state: 'failure', tone: 'danger', statusText: CHECKLIST_STATE_TEXT.failure });
      return {
        status: 'location_error',
        failure: { kind: 'position_unavailable', canOpenSettings: false },
        stages: snapshot(),
      };
    }

    const located = await deps.acquireLocation();
    if (cancelled()) return { status: 'cancelled' };
    if (!located.ok) {
      set('location', { state: 'failure', tone: 'danger', statusText: CHECKLIST_STATE_TEXT.failure });
      return {
        status: 'location_error',
        failure: { kind: located.kind, canOpenSettings: located.canOpenSettings },
        stages: snapshot(),
      };
    }
    coord = located.coordinate;
  }
  set('location', { state: 'success', tone: 'success', statusText: CHECKLIST_STATE_TEXT.success, value: 'מיקום אותר' });

  // ── 2. City (non-critical metadata) — runs concurrently, never blocks safety ─
  activate('city', 'מזהים את העיר...');
  const cityPromise = Promise.resolve()
    .then(() => deps.resolveCity(coord))
    .then((label) => normalizeLocationLabel(label))
    .catch(() => null);

  // ── 3. Weather fetch + derived rows ─────────────────────────────────────────
  activate('weather');
  const weatherData = await safeFetch(deps.fetchWeather(coord));
  if (cancelled()) return { status: 'cancelled' };
  const weatherAvailable = weatherData !== null;
  set('weather', weatherAvailable
    ? { state: 'success', tone: 'success', statusText: CHECKLIST_STATE_TEXT.success }
    : { state: 'failure', tone: 'neutral', statusText: CHECKLIST_STATE_TEXT.failure });

  const weatherRows = evaluateWeatherConditions({
    available:   weatherAvailable,
    windSpeed:   weatherData?.windSpeed   ?? null,
    windGust:    weatherData?.windGust    ?? null,
    visibility:  weatherData?.visibility  ?? null,
    temperature: weatherData?.temperature ?? null,
    condition:   weatherData?.condition   ?? null,
  });
  const byKey = (key: ConditionResult['key']) => weatherRows.find((r) => r.key === key)!;
  applyConditionStage(set, 'wind', byKey('wind'));
  applyConditionStage(set, 'visibility', byKey('visibility'));
  applyConditionStage(set, 'temperature', byKey('temperature'));
  // Sky combines rain + cloud — surface the stricter of the two.
  applyConditionStage(set, 'sky', strictestRow(byKey('rain'), byKey('cloud')));

  // ── 4. Airspace (critical for a green result) ───────────────────────────────
  activate('airspace');
  const airspaceData = await safeFetch(deps.fetchAirspace(coord));
  if (cancelled()) return { status: 'cancelled' };

  const maxAlt = Math.min(
    airspaceData?.maxPermittedAltitude ?? deps.licenseAltLimit,
    deps.licenseAltLimit,
  );
  const { riskInput, airspaceCategory } = assembleRiskInput(airspaceData);
  const risk = evaluate(riskInput);
  const regionalRow = evaluateRegionalCondition(airspaceCategory, risk);
  applyConditionStage(set, 'airspace', regionalRow);

  // ── 5. Compute the verdict — only after every input reached a terminal state ─
  activate('compute');
  const cityLabel = await cityPromise;
  if (cancelled()) return { status: 'cancelled' };
  set('city', cityLabel
    ? { state: 'success', tone: 'success', statusText: cityLabel, value: cityLabel }
    : { state: 'warning', tone: 'warning', statusText: 'לא הצלחנו לזהות את העיר' });

  const conditionsLevel = conditionsToLevel([...weatherRows, regionalRow]);
  const finalLevel = combineLevels(risk.level, conditionsLevel);

  // Merge weather reasons into the risk reasons (unchanged from the prior screen).
  const weatherReasons = weatherRows.filter((c) => c.reason).map((c) => c.reason!);
  const baseReasons = risk.reasons.filter((r) => r !== NO_RISK_REASON);
  let mergedReasons = [...baseReasons, ...weatherReasons];
  if (mergedReasons.length === 0) mergedReasons = [NO_RISK_REASON];
  mergedReasons = mergedReasons.slice(0, 4);

  const combinedRisk = { ...risk, level: finalLevel, reasons: mergedReasons } as FlightRiskResult;
  const parameters = serializeConditionParameters(
    [...weatherRows, regionalRow],
    typeof airspaceData?.checkedAt === 'string' ? { regional: airspaceData.checkedAt } : {},
  );

  const areaM2 = Math.PI * deps.radius * deps.radius;
  const estSeconds = Math.max(180, Math.round(deps.radius * 5));
  const batteriesNeeded = Math.max(1, Math.ceil(estSeconds / 1200));

  const result: FlightCheckResult = {
    risk: combinedRisk,
    parameters,
    airspaceCategory,
    weather: {
      windSpeed:        weatherData?.windSpeed     ?? 0,
      windDirection:    weatherData?.windDirection ?? null,
      windGust:         weatherData?.windGust      ?? null,
      visibility:       weatherData?.visibility    ?? 10_000,
      temperature:      weatherData?.temperature   ?? 20,
      condition:        weatherData?.condition     ?? 'Clear',
      humidity:         weatherData?.humidity      ?? 50,
      // Persisted location label — the resolved city, or '' when none was found.
      locationName:     cityLabel ?? normalizeLocationLabel(weatherData?.locationName) ?? '',
      weatherAvailable,
    },
    flightParams: {
      recommendedAltitude: maxAlt,
      estimatedFlightTime: estSeconds,
      areaSize:            Math.round(areaM2),
      batteriesRequired:   batteriesNeeded,
    },
    center: coord,
    radius: deps.radius,
  };

  set('compute', { state: 'success', tone: 'success', statusText: CHECKLIST_STATE_TEXT.success });
  return { status: 'ready', result, stages: snapshot() };
}

// ── Internal helpers ──────────────────────────────────────────────────────────

async function safeFetch<T>(
  promise: Promise<T | null>,
): Promise<T | null> {
  try {
    return await promise;
  } catch {
    return null;
  }
}

function applyConditionStage(
  set: (id: ChecklistStageId, patch: Partial<ChecklistStage>) => void,
  id: ChecklistStageId,
  row: ConditionResult,
): void {
  const view = checklistViewForCondition(row.status);
  set(id, {
    state: view.state,
    tone: view.tone,
    statusText: CHECKLIST_STATE_TEXT[view.state],
    value: row.value,
  });
}

/** Returns whichever row carries the more severe status (for the combined sky row). */
function strictestRow(a: ConditionResult, b: ConditionResult): ConditionResult {
  const severity: Record<ConditionStatus, number> = {
    suitable: 0, loading: 1, error: 2, caution: 3, unsuitable: 4,
  };
  return severity[b.status] > severity[a.status] ? b : a;
}
