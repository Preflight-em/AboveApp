import { evaluate } from '../riskEvaluator';
import type { RiskEvaluatorInput } from '@/types/risk';

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Fully safe, fully available base input. All data present, no risk factors. */
const SAFE_INPUT: RiskEvaluatorInput = {
  distanceToAirportRunway:            10,
  distanceToMilitaryInfrastructure:   20,
  distanceToEmergencyInfrastructure:  20,
  distanceToNearestPerson:            500,
  distanceToInfrastructure:           500,
  isRestrictedArea:                   false,
  isPopulatedArea:                    false,
  notamActive:                        false,
};

/** Shallow-merge overrides onto the safe base input. */
function input(overrides: Partial<RiskEvaluatorInput>): RiskEvaluatorInput {
  return { ...SAFE_INPUT, ...overrides };
}

// ── Override cases ────────────────────────────────────────────────────────────

describe('Override: airport runway proximity', () => {
  test('< 2 km triggers override', () => {
    const result = evaluate(input({ distanceToAirportRunway: 1.5 }));
    expect(result.kind).toBe('override');
    expect(result.level).toBe('red');
    if (result.kind === 'override') expect(result.triggeredOverride).toBe('airport');
  });

  test('exactly 2 km does NOT trigger override', () => {
    expect(evaluate(input({ distanceToAirportRunway: 2 })).kind).toBe('scored');
  });

  test('> 2 km does NOT trigger override', () => {
    expect(evaluate(input({ distanceToAirportRunway: 5 })).kind).toBe('scored');
  });

  test('reason includes the distance', () => {
    const result = evaluate(input({ distanceToAirportRunway: 1.3 }));
    expect(result.reasons[0]).toContain('1.3');
  });

  test('null airport distance → no override (partial data)', () => {
    const result = evaluate(input({ distanceToAirportRunway: null }));
    expect(result.kind).toBe('scored');
    expect(result.dataCompleteness).toBe('partial');
  });
});

describe('Override: restricted area', () => {
  test('isRestrictedArea true → override', () => {
    const result = evaluate(input({ isRestrictedArea: true }));
    expect(result.kind).toBe('override');
    if (result.kind === 'override') expect(result.triggeredOverride).toBe('restricted_area');
  });

  test('isRestrictedArea false → no override', () => {
    expect(evaluate(input({ isRestrictedArea: false })).kind).toBe('scored');
  });

  test('isRestrictedArea null → no override (partial data)', () => {
    const result = evaluate(input({ isRestrictedArea: null }));
    expect(result.kind).toBe('scored');
    expect(result.dataCompleteness).toBe('partial');
  });
});

describe('Override: active NOTAM', () => {
  test('notamActive true → override', () => {
    const result = evaluate(input({ notamActive: true }));
    expect(result.kind).toBe('override');
    if (result.kind === 'override') expect(result.triggeredOverride).toBe('notam');
  });

  test('notamActive false → no override, notamDataAvailable true', () => {
    const result = evaluate(SAFE_INPUT);
    expect(result.kind).toBe('scored');
    expect(result.notamDataAvailable).toBe(true);
  });

  test('notamActive null → no override, notamDataAvailable false', () => {
    const result = evaluate(input({ notamActive: null }));
    expect(result.kind).toBe('scored');
    expect(result.notamDataAvailable).toBe(false);
  });
});

describe('Override priority order', () => {
  test('airport fires before restricted_area when both would trigger', () => {
    const result = evaluate(input({ distanceToAirportRunway: 0.5, isRestrictedArea: true }));
    expect(result.kind).toBe('override');
    if (result.kind === 'override') expect(result.triggeredOverride).toBe('airport');
  });

  test('restricted_area fires before notam when both would trigger', () => {
    const result = evaluate(input({ isRestrictedArea: true, notamActive: true }));
    expect(result.kind).toBe('override');
    if (result.kind === 'override') expect(result.triggeredOverride).toBe('restricted_area');
  });
});

describe('Override result shape', () => {
  test('has exactly 1 reason', () => {
    expect(evaluate(input({ distanceToAirportRunway: 1 })).reasons).toHaveLength(1);
  });

  test('level is always red', () => {
    expect(evaluate(input({ isRestrictedArea: true })).level).toBe('red');
  });

  test('override + missing NOTAM → partial, notamDataAvailable false', () => {
    const result = evaluate(input({ distanceToAirportRunway: 1, notamActive: null }));
    expect(result.kind).toBe('override');
    expect(result.dataCompleteness).toBe('partial');
    expect(result.notamDataAvailable).toBe(false);
  });

  test('override with all fields present → full completeness', () => {
    expect(evaluate(input({ distanceToAirportRunway: 0.5 })).dataCompleteness).toBe('full');
  });
});

// ── Scoring boundaries ────────────────────────────────────────────────────────

describe('Airport/Infrastructure scoring', () => {
  test('military < 3 km → score 70, red', () => {
    const result = evaluate(input({ distanceToMilitaryInfrastructure: 2 }));
    expect(result.kind).toBe('scored');
    if (result.kind === 'scored') {
      expect(result.score).toBe(70);
      expect(result.level).toBe('red');
    }
  });

  test('military exactly 3 km → no score contribution', () => {
    const result = evaluate(input({ distanceToMilitaryInfrastructure: 3 }));
    if (result.kind === 'scored') expect(result.score).toBe(0);
  });

  test('emergency < 5 km → score 40, yellow', () => {
    const result = evaluate(input({ distanceToEmergencyInfrastructure: 4 }));
    expect(result.kind).toBe('scored');
    if (result.kind === 'scored') {
      expect(result.score).toBe(40);
      expect(result.level).toBe('yellow');
    }
  });

  test('both military + emergency triggered → max (70), not sum (110)', () => {
    const result = evaluate(input({
      distanceToMilitaryInfrastructure:  2,
      distanceToEmergencyInfrastructure: 3,
    }));
    if (result.kind === 'scored') expect(result.score).toBe(70);
  });
});

describe('Urban/People scoring', () => {
  test('person < 50 m → score 25, yellow', () => {
    const result = evaluate(input({ distanceToNearestPerson: 40 }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(25);
      expect(result.level).toBe('yellow');
    }
  });

  test('infrastructure < 150 m → score 25', () => {
    const result = evaluate(input({ distanceToInfrastructure: 100 }));
    if (result.kind === 'scored') expect(result.score).toBe(25);
  });

  test('populated area (no close proximity) → score 15, green', () => {
    const result = evaluate(input({ isPopulatedArea: true }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(15);
      expect(result.level).toBe('green');
    }
  });

  test('populated area + person close → score 25 (person wins, not sum)', () => {
    const result = evaluate(input({ isPopulatedArea: true, distanceToNearestPerson: 30 }));
    if (result.kind === 'scored') expect(result.score).toBe(25);
  });
});

describe('Combined scoring', () => {
  test('military 70 + urban 25 = 95, red', () => {
    const result = evaluate(input({
      distanceToMilitaryInfrastructure: 2,
      distanceToNearestPerson:          30,
    }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(95);
      expect(result.level).toBe('red');
    }
  });

  test('emergency 40 + urban 25 = 65, yellow', () => {
    const result = evaluate(input({
      distanceToEmergencyInfrastructure: 4,
      distanceToNearestPerson:           30,
    }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(65);
      expect(result.level).toBe('yellow');
    }
  });

  test('score is capped at 100', () => {
    const result = evaluate(input({
      distanceToMilitaryInfrastructure: 1,
      distanceToNearestPerson:          20,
      distanceToInfrastructure:         50,
    }));
    if (result.kind === 'scored') expect(result.score).toBeLessThanOrEqual(100);
  });
});

describe('Level mapping boundaries', () => {
  test('score 0 → green', () => {
    const result = evaluate(SAFE_INPUT);
    if (result.kind === 'scored') expect(result.level).toBe('green');
  });

  test('score 15 (populated) → green', () => {
    const result = evaluate(input({ isPopulatedArea: true }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(15);
      expect(result.level).toBe('green');
    }
  });

  test('score 25 → yellow', () => {
    const result = evaluate(input({ distanceToNearestPerson: 40 }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(25);
      expect(result.level).toBe('yellow');
    }
  });

  test('score 40 → yellow', () => {
    const result = evaluate(input({ distanceToEmergencyInfrastructure: 4 }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(40);
      expect(result.level).toBe('yellow');
    }
  });

  test('score 70 → red', () => {
    const result = evaluate(input({ distanceToMilitaryInfrastructure: 2 }));
    if (result.kind === 'scored') {
      expect(result.score).toBe(70);
      expect(result.level).toBe('red');
    }
  });
});

// ── Partial data ──────────────────────────────────────────────────────────────

describe('Partial data', () => {
  const ALL_NULL: RiskEvaluatorInput = {
    distanceToAirportRunway:            null,
    distanceToMilitaryInfrastructure:   null,
    distanceToEmergencyInfrastructure:  null,
    distanceToNearestPerson:            null,
    distanceToInfrastructure:           null,
    isRestrictedArea:                   null,
    isPopulatedArea:                    null,
    notamActive:                        null,
  };

  test('all null → partial, green, score 0, neutral reason', () => {
    const result = evaluate(ALL_NULL);
    expect(result.dataCompleteness).toBe('partial');
    expect(result.kind).toBe('scored');
    expect(result.notamDataAvailable).toBe(false);
    if (result.kind === 'scored') {
      expect(result.score).toBe(0);
      expect(result.level).toBe('green');
    }
    expect(result.reasons).toEqual(['No significant risk factors identified']);
  });

  test('null military infra → score unaffected (not treated as proximity)', () => {
    const result = evaluate(input({ distanceToMilitaryInfrastructure: null }));
    if (result.kind === 'scored') expect(result.score).toBe(0);
    expect(result.dataCompleteness).toBe('partial');
  });

  test('fully available input → full completeness', () => {
    expect(evaluate(SAFE_INPUT).dataCompleteness).toBe('full');
  });
});

// ── Reasons ───────────────────────────────────────────────────────────────────

describe('Reasons', () => {
  test('green result has exactly 1 neutral reason', () => {
    const result = evaluate(SAFE_INPUT);
    expect(result.reasons).toHaveLength(1);
    expect(result.reasons[0]).toBe('No significant risk factors identified');
  });

  test('override result has exactly 1 reason', () => {
    expect(evaluate(input({ isRestrictedArea: true })).reasons).toHaveLength(1);
  });

  test('two scoring categories → 2 reasons', () => {
    const result = evaluate(input({
      distanceToEmergencyInfrastructure: 3,
      isPopulatedArea:                   true,
    }));
    expect(result.reasons).toHaveLength(2);
  });

  test('reasons never exceed 3', () => {
    const result = evaluate(input({
      distanceToEmergencyInfrastructure: 3,
      distanceToNearestPerson:           30,
    }));
    expect(result.reasons.length).toBeLessThanOrEqual(3);
  });
});
