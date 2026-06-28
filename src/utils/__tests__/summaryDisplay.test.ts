import type { FlightCheckResult, FlightParameterSnapshot } from '@/types/flight';
import { MISSING_GUST_REASON } from '@/services/conditionChecks';
import {
  buildCompactConditionItems,
  buildSummaryLocationDisplay,
  selectMainReason,
  verdictCopyForLevel,
} from '../summaryDisplay';

const BASE_PARAMETERS: FlightParameterSnapshot[] = [
  {
    key: 'wind',
    label: 'רוח',
    value: '10',
    unit: 'קמ"ש',
    status: 'ok',
    message: 'מתאים לטיסה',
    unavailable: false,
  },
  {
    key: 'gusts',
    label: 'משבי רוח',
    value: '18',
    unit: 'קמ"ש',
    status: 'ok',
    message: 'מתאים לטיסה',
    unavailable: false,
  },
  {
    key: 'rain',
    label: 'גשם',
    value: 'ללא משקעים',
    unit: null,
    status: 'ok',
    message: 'מתאים לטיסה',
    unavailable: false,
  },
  {
    key: 'visibility',
    label: 'ראות',
    value: '10+',
    unit: 'ק"מ',
    status: 'ok',
    message: 'מתאים לטיסה',
    unavailable: false,
  },
  {
    key: 'temperature',
    label: 'טמפרטורה',
    value: '22',
    unit: '°C',
    status: 'ok',
    message: 'מתאים לטיסה',
    unavailable: false,
  },
  {
    key: 'regional',
    label: 'מגבלות אזוריות',
    value: 'אזור פתוח',
    unit: null,
    status: 'ok',
    message: 'מתאים לטיסה',
    unavailable: false,
  },
];

function result(overrides: Partial<FlightCheckResult> = {}): FlightCheckResult {
  return {
    risk: {
      kind: 'scored',
      level: 'green',
      score: 0,
      notamDataAvailable: true,
      reasons: ['לא זוהו גורמי סיכון משמעותיים'],
      dataCompleteness: 'full',
    },
    parameters: BASE_PARAMETERS,
    airspaceCategory: 'OPEN',
    weather: {
      windSpeed: 10,
      windDirection: 180,
      windGust: 18,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
      humidity: 50,
      locationName: 'הרצליה',
      weatherAvailable: true,
    },
    flightParams: {
      recommendedAltitude: 120,
      estimatedFlightTime: 180,
    },
    center: { latitude: 32.0853, longitude: 34.7818 },
    radius: 500,
    ...overrides,
  };
}

describe('buildSummaryLocationDisplay', () => {
  test('chooses locationName when available', () => {
    const display = buildSummaryLocationDisplay({
      data: result(),
      selectedDate: new Date(2026, 5, 28),
      selectedHour: 14,
      checkType: 'immediate',
      now: new Date(2026, 5, 28, 9),
    });

    expect(display.label).toBe('הרצליה');
  });

  test('falls back to formatted coordinates', () => {
    const display = buildSummaryLocationDisplay({
      data: result({ weather: { ...result().weather, locationName: '' } }),
      selectedDate: new Date(2026, 5, 28),
      selectedHour: 14,
      checkType: 'immediate',
      now: new Date(2026, 5, 28, 9),
    });

    expect(display.label).toBe('32.0853, 34.7818');
  });

  test('marks planned metadata distinctly', () => {
    const display = buildSummaryLocationDisplay({
      data: result(),
      selectedDate: new Date(2026, 6, 1),
      selectedHour: 16,
      checkType: 'planned',
      now: new Date(2026, 5, 28, 9),
    });

    expect(display.metadata).toContain('רדיוס 500 מ׳');
    expect(display.metadata).toContain('מתוכנן');
    expect(display.metadata).toContain('16:00');
  });

  test('marks immediate metadata as current', () => {
    const display = buildSummaryLocationDisplay({
      data: result(),
      selectedDate: new Date(2026, 5, 28),
      selectedHour: 9,
      checkType: 'immediate',
      now: new Date(2026, 5, 28, 9),
    });

    expect(display.metadata).toContain('עכשיו');
    expect(display.metadata).toContain('היום, 09:00');
  });
});

describe('summary verdict and reason display', () => {
  test('missing gust yellow result uses the dedicated Hebrew copy and never green copy', () => {
    const data = result({
      risk: {
        kind: 'scored',
        level: 'yellow',
        score: 0,
        notamDataAvailable: true,
        reasons: [MISSING_GUST_REASON],
        dataCompleteness: 'full',
      },
      parameters: BASE_PARAMETERS.map((parameter) =>
        parameter.key === 'gusts'
          ? {
            ...parameter,
            value: null,
            unit: null,
            status: 'unavailable',
            message: MISSING_GUST_REASON,
            unavailable: true,
          }
          : parameter,
      ),
    });

    const reason = selectMainReason(data);
    const copy = verdictCopyForLevel(data.risk.level, reason);

    expect(reason).toBe(MISSING_GUST_REASON);
    expect(copy).toEqual({
      headline: 'לא מומלץ לטוס',
      support: MISSING_GUST_REASON,
    });
    expect(copy.headline).not.toBe('אפשר לטוס');
  });

  test('blocked airspace reason is dominant for red results', () => {
    const data = result({
      risk: {
        kind: 'override',
        level: 'red',
        triggeredOverride: 'restricted_area',
        notamDataAvailable: true,
        reasons: ['אזור מוגבל פעיל', MISSING_GUST_REASON],
        dataCompleteness: 'full',
      },
      parameters: BASE_PARAMETERS.map((parameter) =>
        parameter.key === 'regional'
          ? {
            ...parameter,
            value: 'אזור מוגבל',
            status: 'unsuitable',
            message: 'אזור מוגבל פעיל',
          }
          : parameter,
      ),
      airspaceCategory: 'RESTRICTED',
    });

    expect(selectMainReason(data)).toBe('אזור מוגבל פעיל');
    expect(verdictCopyForLevel(data.risk.level, selectMainReason(data))).toEqual({
      headline: 'לא ניתן לטוס כאן',
      support: 'אזור מוגבל פעיל',
    });
  });
});

describe('buildCompactConditionItems', () => {
  test('keeps wind and gusts as separate rows', () => {
    const items = buildCompactConditionItems(result());

    expect(items.find((item) => item.key === 'wind')).toMatchObject({
      label: 'רוח',
      value: '10 קמ"ש',
    });
    expect(items.find((item) => item.key === 'gusts')).toMatchObject({
      label: 'משבי רוח',
      value: '18 קמ"ש',
    });
  });

  test('includes available extra weather fields', () => {
    const items = buildCompactConditionItems(result());

    expect(items.find((item) => item.key === 'humidity')).toMatchObject({
      label: 'לחות',
      value: '50%',
    });
    expect(items.find((item) => item.key === 'windDirection')).toMatchObject({
      label: 'כיוון רוח',
      value: '180°',
    });
  });
});
