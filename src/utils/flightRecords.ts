import type { FlightRecord, RuntimeRiskLevel } from '@/types/flight';

export function confirmedAgainstRecommendationForLevel(level: RuntimeRiskLevel): boolean {
  return level === 'red';
}

export function isFlightConfirmed(record: Pick<FlightRecord, 'flightConfirmed'>): boolean {
  return record.flightConfirmed;
}

export function confirmedFlightRecords(records: FlightRecord[]): FlightRecord[] {
  return records.filter(isFlightConfirmed);
}

export function totalConfirmedFlightCount(records: FlightRecord[]): number {
  return confirmedFlightRecords(records).length;
}

export function isRedConfirmedAgainstRecommendation(
  record: Pick<FlightRecord, 'status' | 'flightConfirmed' | 'confirmedAgainstRecommendation'>,
): boolean {
  return record.status === 'DO_NOT_FLY' &&
    record.flightConfirmed &&
    record.confirmedAgainstRecommendation;
}
