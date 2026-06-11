import type { Coordinate } from '@/types/flight';

type LocationLike = {
  coords?: {
    latitude?: unknown;
    longitude?: unknown;
    accuracy?: unknown;
    altitude?: unknown;
    altitudeAccuracy?: unknown;
    heading?: unknown;
    speed?: unknown;
    [key: string]: unknown;
  };
  timestamp?: unknown;
  mocked?: unknown;
  [key: string]: unknown;
};

type LocationReadResult = {
  coordinate: Coordinate | null;
  isValid: boolean;
  reason?: string;
};

const USED_FIELDS = ['coords.latitude', 'coords.longitude'];
const IGNORED_FIELDS = ['coords.altitude', 'coords.altitudeAccuracy'];

function isValidLatitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -90 && value <= 90;
}

function isValidLongitude(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= -180 && value <= 180;
}

function getReceivedFields(location: LocationLike): string[] {
  const coordFields = location.coords && typeof location.coords === 'object'
    ? Object.keys(location.coords).map((key) => `coords.${key}`)
    : [];
  const rootFields = Object.keys(location).filter((key) => key !== 'coords');
  return [...coordFields, ...rootFields].sort();
}

function getOptionalContext(location: LocationLike) {
  return {
    accuracy: typeof location.coords?.accuracy === 'number' ? location.coords.accuracy : null,
    heading:  typeof location.coords?.heading  === 'number' ? location.coords.heading  : null,
    speed:    typeof location.coords?.speed    === 'number' ? location.coords.speed    : null,
    timestamp: typeof location.timestamp === 'number' ? location.timestamp : null,
    mocked: typeof location.mocked === 'boolean' ? location.mocked : null,
  };
}

export function readValidLocationUpdate(
  location: LocationLike,
  source = 'location update',
): LocationReadResult {
  const latitude = location.coords?.latitude;
  const longitude = location.coords?.longitude;
  const receivedFields = getReceivedFields(location);

  let result: LocationReadResult;
  if (!isValidLatitude(latitude)) {
    result = { coordinate: null, isValid: false, reason: 'Invalid latitude' };
  } else if (!isValidLongitude(longitude)) {
    result = { coordinate: null, isValid: false, reason: 'Invalid longitude' };
  } else {
    result = {
      coordinate: { latitude, longitude },
      isValid: true,
    };
  }

  if (__DEV__) {
    console.log(`[Location] ${source}`, {
      isValid: result.isValid,
      reason: result.reason ?? null,
      receivedFields,
      usedFields: USED_FIELDS,
      ignoredFields: IGNORED_FIELDS.filter((field) => receivedFields.includes(field)),
      optionalContext: getOptionalContext(location),
      coordinate: result.coordinate,
    });
  }

  return result;
}
