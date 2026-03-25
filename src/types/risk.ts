/**
 * Risk evaluation domain types.
 *
 * FlightRiskResult is a discriminated union:
 *   - OverrideResult: triggered by a hard override rule (no score, always red)
 *   - ScoredResult:   produced by the scoring path (score is internal only)
 *
 * The shared BaseResult fields (level, reasons, notamDataAvailable,
 * dataCompleteness) are readable directly on the union — consumers do not
 * need to branch on `kind` unless they require a kind-specific field.
 */

/**
 * Inputs to the risk evaluator.
 * null on any field means the data source was unavailable.
 * null is never treated as a safe default — it silently skips the rule
 * and sets dataCompleteness = "partial".
 */
export type RiskEvaluatorInput = {
  /** Distance to nearest airport runway, km. Override triggers at < 2 km. */
  distanceToAirportRunway: number | null;
  /** Distance to nearest military infrastructure, km. Scores at < 3 km (+70). */
  distanceToMilitaryInfrastructure: number | null;
  /** Distance to nearest emergency infrastructure, km. Scores at < 5 km (+40). */
  distanceToEmergencyInfrastructure: number | null;
  /** Distance to nearest person, meters. Scores at < 50 m (+25, combined with infrastructure). */
  distanceToNearestPerson: number | null;
  /** Distance to nearest infrastructure (non-emergency), meters. Scores at < 150 m (+25). */
  distanceToInfrastructure: number | null;
  /** Whether the flight location is inside a restricted area. Override triggers if true. */
  isRestrictedArea: boolean | null;
  /** Whether the flight location is a populated area. Scores +15 if true. */
  isPopulatedArea: boolean | null;
  /**
   * Whether a NOTAM is active at this location.
   * null = data unavailable — never treated as false.
   * Override triggers only if true.
   */
  notamActive: boolean | null;
};

interface BaseResult {
  /**
   * Whether NOTAM data was available during evaluation.
   * false → UI should surface a "check NOTAMs" redirect signal.
   */
  notamDataAvailable: boolean;
  /**
   * Human-readable risk reasons. Max 3 items, ordered by importance.
   * Exactly 1 item on override results.
   * Exactly 1 neutral item on green results with no contributing factors.
   */
  reasons: string[];
  /** "partial" when any input field was null during evaluation. */
  dataCompleteness: 'full' | 'partial';
  lastUpdatedAt?: string;
}

/** Produced when a hard override rule is triggered. Never includes a score. */
export interface OverrideResult extends BaseResult {
  kind: 'override';
  /** Always red — override conditions are unconditionally high risk. */
  level: 'red';
  /** Which condition triggered the override. */
  triggeredOverride: 'airport' | 'restricted_area' | 'notam';
}

/** Produced when no override triggers. Score is internal — not shown in the UI. */
export interface ScoredResult extends BaseResult {
  kind: 'scored';
  level: 'green' | 'yellow' | 'red';
  /** Internal use only. Not displayed in the UI. */
  score: number;
}

export type FlightRiskResult = OverrideResult | ScoredResult;
