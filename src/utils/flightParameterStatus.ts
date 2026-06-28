import type {
  FlightParameterSnapshot,
  FlightParameterStatus,
} from '@/types/flight';

export function effectiveParameterStatus(
  parameter: Pick<FlightParameterSnapshot, 'status' | 'unavailable'>,
): FlightParameterStatus {
  if (parameter.unavailable) return 'unavailable';
  return parameter.status;
}
