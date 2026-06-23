import {
  conditionsToLevel,
  evaluateRegionalCondition,
  evaluateWeatherConditions,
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
