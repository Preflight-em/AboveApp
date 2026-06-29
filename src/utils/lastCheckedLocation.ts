import type { FlightCheckResult, LastCheckedLocation } from '@/types/flight';
import {
  formatRadius,
  resolveCheckedLocationLabel,
} from '@/utils/flightLocationDisplay';

export function buildLastCheckedLocation(input: {
  analysis: FlightCheckResult;
  analyzedAt?: Date;
}): LastCheckedLocation {
  return {
    center: input.analysis.center,
    radius: input.analysis.radius,
    locationName: input.analysis.weather.locationName || null,
    analyzedAt: (input.analyzedAt ?? new Date()).toISOString(),
  };
}

export function lastCheckedLocationLabel(location: LastCheckedLocation): string {
  return resolveCheckedLocationLabel({
    locationName: location.locationName,
    center: location.center,
  });
}

export function lastCheckedLocationSummary(location: LastCheckedLocation): string {
  return `${lastCheckedLocationLabel(location)} · רדיוס ${formatRadius(location.radius)}`;
}
