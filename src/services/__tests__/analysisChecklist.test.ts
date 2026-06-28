import type { FlightCheckResult, FlightParameterSnapshot } from '@/types/flight';
import {
  ANALYSIS_CHECKLIST_MIN_VISIBLE_MS,
  buildAnalysisChecklist,
  remainingChecklistDelayMs,
} from '../analysisChecklist';
import {
  CHECKLIST_STATE_TEXT,
  initialStages,
  type ChecklistStage,
  type ChecklistStageId,
} from '../analysisFlow';

function stagesWith(
  patches: Partial<Record<ChecklistStageId, Partial<ChecklistStage>>>,
): ChecklistStage[] {
  return initialStages().map((stage) => ({
    ...stage,
    ...(patches[stage.id] ?? {}),
  }));
}

function doneStage(id: ChecklistStageId): Partial<ChecklistStage> {
  return {
    id,
    state: 'success',
    tone: 'success',
    statusText: CHECKLIST_STATE_TEXT.success,
  };
}

function resultWithParameters(
  wind: Partial<FlightParameterSnapshot>,
  gusts: Partial<FlightParameterSnapshot>,
): FlightCheckResult {
  return {
    risk: {
      kind: 'scored',
      level: 'green',
      score: 0,
      notamDataAvailable: true,
      reasons: ['לא זוהו גורמי סיכון משמעותיים'],
      dataCompleteness: 'full',
    },
    parameters: [
      {
        key: 'wind',
        label: 'רוח',
        value: '10',
        unit: 'קמ"ש',
        status: 'ok',
        message: 'מתאים לטיסה',
        unavailable: false,
        ...wind,
      },
      {
        key: 'gusts',
        label: 'משבי רוח',
        value: '18',
        unit: 'קמ"ש',
        status: 'ok',
        message: 'מתאים לטיסה',
        unavailable: false,
        ...gusts,
      },
    ],
    airspaceCategory: 'OPEN',
    weather: {
      windSpeed: 10,
      windGust: 18,
      windDirection: 180,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
      humidity: 50,
      locationName: '',
      weatherAvailable: true,
    },
    flightParams: {
      recommendedAltitude: 120,
      estimatedFlightTime: 180,
    },
    center: { latitude: 32.0853, longitude: 34.7818 },
    radius: 50,
  };
}

describe('remainingChecklistDelayMs', () => {
  test('keeps the checklist visible until the minimum duration has elapsed', () => {
    expect(remainingChecklistDelayMs(1_000)).toBe(ANALYSIS_CHECKLIST_MIN_VISIBLE_MS - 1_000);
    expect(remainingChecklistDelayMs(ANALYSIS_CHECKLIST_MIN_VISIBLE_MS + 1)).toBe(0);
  });
});

describe('buildAnalysisChecklist', () => {
  test('all product steps can reach success', () => {
    const stages = stagesWith({
      location: doneStage('location'),
      weather: doneStage('weather'),
      visibility: doneStage('visibility'),
      temperature: doneStage('temperature'),
      sky: doneStage('sky'),
      wind: doneStage('wind'),
      airspace: doneStage('airspace'),
      compute: doneStage('compute'),
    });

    expect(buildAnalysisChecklist(stages, resultWithParameters({}, {}), 5))
      .toEqual([
        expect.objectContaining({ id: 'location', label: 'איתור מיקום', state: 'success' }),
        expect.objectContaining({ id: 'weather', label: 'בדיקת מזג אוויר', state: 'success' }),
        expect.objectContaining({ id: 'wind', label: 'בדיקת רוח ומשבים', state: 'success' }),
        expect.objectContaining({ id: 'airspace', label: 'בדיקת אזורי טיסה מוגבלים', state: 'success' }),
        expect.objectContaining({ id: 'result', label: 'הכנת תוצאה', state: 'success' }),
      ]);
  });

  test('reveals one checklist step at a time', () => {
    const stages = initialStages();

    expect(buildAnalysisChecklist(stages, null, 0).map((step) => step.state))
      .toEqual(['loading', 'pending', 'pending', 'pending', 'pending']);
    expect(buildAnalysisChecklist(stages, null, 2).map((step) => step.state))
      .toEqual(['loading', 'loading', 'loading', 'pending', 'pending']);
  });

  test('missing gusts make the wind checklist step warning, not success', () => {
    const stages = stagesWith({
      wind: doneStage('wind'),
    });
    const result = resultWithParameters({}, {
      value: null,
      unit: null,
      status: 'unavailable',
      message: 'לא מומלץ לטוס ללא נתון משבי רוח עדכני',
      unavailable: true,
    });

    expect(buildAnalysisChecklist(stages, result, 5).find((step) => step.id === 'wind'))
      .toMatchObject({
        label: 'בדיקת רוח ומשבים',
        state: 'warning',
        statusText: 'דורש תשומת לב',
      });
  });

  test('location failure maps to an error checklist state', () => {
    const stages = stagesWith({
      location: {
        state: 'failure',
        tone: 'danger',
        statusText: CHECKLIST_STATE_TEXT.failure,
      },
    });

    expect(buildAnalysisChecklist(stages, null, 1)[0]).toMatchObject({
      id: 'location',
      state: 'error',
      statusText: 'לא הושלם',
    });
  });
});
