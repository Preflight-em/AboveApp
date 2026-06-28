import {
  conditionsToLevel,
  evaluateRegionalCondition,
  evaluateWeatherConditions,
  MISSING_GUST_REASON,
  serializeConditionParameters,
} from '../conditionChecks';
import { evaluate } from '../riskEvaluator';

describe('analysis condition aggregation', () => {
  test('complete suitable weather including gusts can remain green', () => {
    const weatherRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
      windGust: 18,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    });

    expect(conditionsToLevel(weatherRows)).toBe('green');
  });

  test('missing essential airspace data prevents a green result', () => {
    const weatherRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
      windGust: 18,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    });
    const partialRisk = evaluate({
      distanceToAirportRunway: null,
      distanceToMilitaryInfrastructure: null,
      distanceToEmergencyInfrastructure: null,
      distanceToNearestPerson: null,
      distanceToInfrastructure: null,
      isRestrictedArea: null,
      isPopulatedArea: null,
      notamActive: null,
    });
    const regionalRow = evaluateRegionalCondition(null, partialRisk);

    expect(regionalRow.status).toBe('error');
    expect(regionalRow.essential).toBe(true);
    expect(conditionsToLevel([...weatherRows, regionalRow])).toBe('yellow');
  });

  test('missing gust data prevents a green result', () => {
    const weatherRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
      windGust: null,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    });
    const gusts = weatherRows.find((row) => row.key === 'gusts')!;

    expect(gusts).toMatchObject({
      status: 'error',
      essential: true,
      reason: MISSING_GUST_REASON,
    });
    expect(conditionsToLevel(weatherRows)).toBe('yellow');
  });
});

describe('parameter snapshot serialization', () => {
  test('preserves evaluated status, measurement units, and source timestamp', () => {
    const weatherRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 28,
      windGust: 32,
      visibility: 4_000,
      temperature: 22,
      condition: 'Clear',
    });
    const snapshots = serializeConditionParameters(weatherRows, {
      wind: '2026-06-23T10:00:00.000Z',
    });

    expect(snapshots.find((snapshot) => snapshot.key === 'wind')).toMatchObject({
      value: '28',
      unit: 'קמ"ש',
      status: 'caution',
      unavailable: false,
      sourceTimestamp: '2026-06-23T10:00:00.000Z',
    });
    expect(snapshots.find((snapshot) => snapshot.key === 'visibility')).toMatchObject({
      value: '4.0',
      unit: 'ק"מ',
      status: 'caution',
    });
    expect(snapshots.find((snapshot) => snapshot.key === 'gusts')).toMatchObject({
      value: '32',
      unit: 'קמ"ש',
      status: 'caution',
      unavailable: false,
    });
  });

  test('gusts are available when the provider returns a real gust value', () => {
    const snapshots = serializeConditionParameters(evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
      windGust: 18,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    }));

    expect(snapshots.find((snapshot) => snapshot.key === 'gusts')).toEqual({
      key: 'gusts',
      label: 'משבי רוח',
      value: '18',
      unit: 'קמ"ש',
      status: 'ok',
      message: 'מתאים לטיסה',
      unavailable: false,
    });
  });

  test('gusts remain explicitly unavailable without a provider value', () => {
    const snapshots = serializeConditionParameters(evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
      windGust: null,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    }));

    expect(snapshots.find((snapshot) => snapshot.key === 'gusts')).toEqual({
      key: 'gusts',
      label: 'משבי רוח',
      value: null,
      unit: null,
      status: 'unavailable',
      message: MISSING_GUST_REASON,
      unavailable: true,
    });
  });

  test('gusts are never derived from average wind speed', () => {
    const snapshots = serializeConditionParameters(evaluateWeatherConditions({
      available: true,
      windSpeed: 38,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    }));

    expect(snapshots.find((snapshot) => snapshot.key === 'wind')).toMatchObject({
      value: '38',
      status: 'unsuitable',
      unavailable: false,
    });
    expect(snapshots.find((snapshot) => snapshot.key === 'gusts')).toMatchObject({
      value: null,
      status: 'unavailable',
      message: MISSING_GUST_REASON,
      unavailable: true,
    });
  });

  test('gusts above thresholds affect the condition status', () => {
    const cautionRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
      windGust: 30,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    });
    const unsuitableRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
      windGust: 45,
      visibility: 10_000,
      temperature: 22,
      condition: 'Clear',
    });

    expect(cautionRows.find((row) => row.key === 'gusts')).toMatchObject({
      value: '30 קמ"ש',
      status: 'caution',
    });
    expect(conditionsToLevel(cautionRows)).toBe('yellow');
    expect(unsuitableRows.find((row) => row.key === 'gusts')).toMatchObject({
      value: '45 קמ"ש',
      status: 'unsuitable',
    });
    expect(conditionsToLevel(unsuitableRows)).toBe('red');
  });
});
