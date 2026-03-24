/**
 * Returns one short, practical risk hint for SAFE or CAUTION results.
 * Returns null when conditions are clearly fine or result is DO_NOT_FLY.
 *
 * These are PRESENTATION thresholds only — they do NOT affect the decision.
 * The decision engine (analysis.tsx) is the authoritative source of thresholds.
 */
export function getRiskHint(
  status: string,
  windSpeed: number,
  temperature: number,
  visibility: number,
): string | null {
  if (status === 'DO_NOT_FLY') return null;

  if (status === 'FLY_WITH_CAUTION') {
    // Decision was already triggered — hint should be action-oriented, not restate the cause
    if (windSpeed > 35) return 'צמצם זמן טיסה ושמור על קו ראייה ישיר עם הרחפן';
    if (temperature > 40) return 'הגן על הסוללה מחום — אחסן בצל בין הטיסות';
    return null;
  }

  // SAFE_TO_FLY — hint only when a factor is meaningfully elevated (but not caution-level)
  type Candidate = { priority: number; text: string };
  const candidates: Candidate[] = [];

  if (windSpeed > 20)        candidates.push({ priority: windSpeed,           text: 'רוח מורגשת באזור — שמור על קו ראייה' });
  if (visibility < 5_000)    candidates.push({ priority: 5_000 - visibility,  text: 'ראות מופחתת יחסית — הישאר נמוך' });
  if (temperature > 33)      candidates.push({ priority: temperature - 33,    text: 'חום גבוה — בדוק את כוח הסוללה לפני ההמראה' });
  if (temperature < 5)       candidates.push({ priority: 5 - temperature,     text: 'טמפרטורה נמוכה — בדוק את הסוללה לפני ההמראה' });

  if (candidates.length === 0) return null;

  // Return only the most elevated factor
  candidates.sort((a, b) => b.priority - a.priority);
  return candidates[0]!.text;
}
