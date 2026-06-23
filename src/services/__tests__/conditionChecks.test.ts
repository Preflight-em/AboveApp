import {
  conditionsToLevel,
  evaluateRegionalCondition,
  evaluateWeatherConditions,
  serializeConditionParameters,
} from '../conditionChecks';
import { evaluate } from '../riskEvaluator';

describe('analysis condition aggregation', () => {
  test('missing essential airspace data prevents a green result', () => {
    const weatherRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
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
});

describe('parameter snapshot serialization', () => {
  test('preserves evaluated status, measurement units, and source timestamp', () => {
    const weatherRows = evaluateWeatherConditions({
      available: true,
      windSpeed: 28,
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
  });

  test('gusts remain explicitly unavailable without a data source', () => {
    const snapshots = serializeConditionParameters(evaluateWeatherConditions({
      available: true,
      windSpeed: 10,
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
      message: 'המידע לא התקבל',
      unavailable: true,
    });
  });
});
