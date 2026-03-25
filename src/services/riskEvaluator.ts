/**
 * riskEvaluator — Flight risk evaluation engine.
 *
 * Pure function: no network calls, no side effects, no React imports.
 *
 * Evaluation order:
 *   1. Derive notamDataAvailable from input.notamActive
 *   2. assessCompleteness — always runs, both paths
 *   3. checkOverrides — first match wins, returns OverrideResult immediately
 *   4. computeScore — rules-as-data, null fields silently skipped
 *   5. mapLevel + build reasons → ScoredResult
 *
 * Scoring categories:
 *   Airport/Infrastructure: max within category (not cumulative)
 *     <3 km military   → +70
 *     <5 km emergency  → +40
 *   Urban/People: best-match rule
 *     <50 m persons OR <150 m infrastructure → +25
 *     else populated area                    → +15
 *   Total = min(airportInfra + urban, 100)
 *
 * Level mapping:  0–24 → green, 25–69 → yellow, 70–100 → red
 */

import type {
  FlightRiskResult,
  OverrideResult,
  RiskEvaluatorInput,
  ScoredResult,
} from '@/types/risk';

// ── Internal debug helper ─────────────────────────────────────────────────────
// Never exported. Never part of the public contract.
const _isDev =
  typeof __DEV__ !== 'undefined' ? __DEV__ : process.env.NODE_ENV !== 'production';

function debugLog(message: string): void {
  if (_isDev) console.debug(`[RiskEvaluator] ${message}`);
}

// ── Override rules ────────────────────────────────────────────────────────────
// Checked in declaration order — first match wins.

const OVERRIDE_RULES: Array<{
  trigger: OverrideResult['triggeredOverride'];
  check: (input: RiskEvaluatorInput) => boolean;
  buildReason: (input: RiskEvaluatorInput) => string;
}> = [
  {
    trigger: 'airport',
    check: (input) =>
      input.distanceToAirportRunway !== null && input.distanceToAirportRunway < 2,
    buildReason: (input) =>
      `קרבה למסלול נמל תעופה (${input.distanceToAirportRunway!.toFixed(1)} ק"מ)`,
  },
  {
    trigger: 'restricted_area',
    check: (input) => input.isRestrictedArea === true,
    buildReason: () => 'אזור מוגבל פעיל',
  },
  {
    trigger: 'notam',
    check: (input) => input.notamActive === true,
    buildReason: () => 'הגבלה זמנית פעילה (NOTAM)',
  },
];

// ── Airport / Infrastructure scoring rules ────────────────────────────────────
// Max within this category — only the highest-scoring triggered rule counts.

interface AirportInfraRule {
  field: 'distanceToMilitaryInfrastructure' | 'distanceToEmergencyInfrastructure';
  thresholdKm: number;
  score: number;
  buildReason: (distanceKm: number) => string;
}

const AIRPORT_INFRA_RULES: AirportInfraRule[] = [
  {
    field: 'distanceToMilitaryInfrastructure',
    thresholdKm: 3,
    score: 70,
    buildReason: (d) => `קרבה לתשתית צבאית (${d.toFixed(1)} ק"מ)`,
  },
  {
    field: 'distanceToEmergencyInfrastructure',
    thresholdKm: 5,
    score: 40,
    buildReason: (d) => `קרבה לתשתית חירום (${d.toFixed(1)} ק"מ)`,
  },
];

// ── Internal evaluation functions ─────────────────────────────────────────────

function checkOverrides(
  input: RiskEvaluatorInput,
): { trigger: OverrideResult['triggeredOverride']; reason: string } | null {
  for (const rule of OVERRIDE_RULES) {
    if (rule.check(input)) {
      debugLog(`override triggered: ${rule.trigger}`);
      return { trigger: rule.trigger, reason: rule.buildReason(input) };
    }
  }
  return null;
}

function computeScore(input: RiskEvaluatorInput): { score: number; reasons: string[] } {
  // Category 1: Airport/Infrastructure — keep only the highest-scoring match
  let airportInfraScore = 0;
  let airportInfraReason: string | null = null;

  for (const rule of AIRPORT_INFRA_RULES) {
    const val = input[rule.field];
    if (val === null) {
      debugLog(`skipped rule ${rule.field}: null`);
      continue;
    }
    if (val < rule.thresholdKm && rule.score > airportInfraScore) {
      airportInfraScore = rule.score;
      airportInfraReason = rule.buildReason(val);
    }
  }

  // Category 2: Urban/People — best-match (checked in priority order)
  const personClose =
    input.distanceToNearestPerson !== null && input.distanceToNearestPerson < 50;
  const infraClose =
    input.distanceToInfrastructure !== null && input.distanceToInfrastructure < 150;

  let urbanScore = 0;
  let urbanReason: string | null = null;

  if (personClose || infraClose) {
    urbanScore = 25;
    urbanReason = 'קרבה לאנשים או תשתיות';
  } else if (input.isPopulatedArea === true) {
    urbanScore = 15;
    urbanReason = 'אזור מאוכלס';
  } else {
    if (input.distanceToNearestPerson === null)
      debugLog('skipped: distanceToNearestPerson is null');
    if (input.distanceToInfrastructure === null)
      debugLog('skipped: distanceToInfrastructure is null');
    if (input.isPopulatedArea === null) debugLog('skipped: isPopulatedArea is null');
  }

  const score = Math.min(airportInfraScore + urbanScore, 100);
  debugLog(`score: ${score} (airportInfra=${airportInfraScore}, urban=${urbanScore})`);

  const reasons: string[] = [];
  if (airportInfraReason) reasons.push(airportInfraReason);
  if (urbanReason) reasons.push(urbanReason);

  return { score, reasons };
}

function assessCompleteness(input: RiskEvaluatorInput): 'full' | 'partial' {
  const hasNull = (Object.values(input) as unknown[]).some((v) => v === null);
  return hasNull ? 'partial' : 'full';
}

function mapLevel(score: number): ScoredResult['level'] {
  if (score <= 24) return 'green';
  if (score <= 69) return 'yellow';
  return 'red';
}

// ── Public API ────────────────────────────────────────────────────────────────

export function evaluate(input: RiskEvaluatorInput): FlightRiskResult {
  const notamDataAvailable = input.notamActive !== null;
  const completeness       = assessCompleteness(input);
  const override           = checkOverrides(input);

  if (override) {
    return {
      kind:              'override',
      level:             'red',
      triggeredOverride: override.trigger,
      notamDataAvailable,
      reasons:           [override.reason],
      dataCompleteness:  completeness,
      lastUpdatedAt:     new Date().toISOString(),
    };
  }

  const { score, reasons: scoredReasons } = computeScore(input);
  const level   = mapLevel(score);
  const reasons =
    scoredReasons.length > 0
      ? scoredReasons.slice(0, 3)
      : ['לא זוהו גורמי סיכון משמעותיים'];

  return {
    kind:             'scored',
    level,
    score,
    notamDataAvailable,
    reasons,
    dataCompleteness: completeness,
    lastUpdatedAt:    new Date().toISOString(),
  };
}
