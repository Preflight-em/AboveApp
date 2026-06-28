import normalizedAirspace from '@/data/airspace/airspace-zones.json';
import type {
  AirspaceFeature,
  AirspaceFeatureCollection,
  AirspacePosition,
  AirspaceZoneType,
} from '@/data/airspace/airspace.types';

export type AirspaceCategoryDisplay = {
  label: string;
  strokeColor: string;
  fillColor: string;
  priority: number;
};

export const AIRSPACE_CATEGORY_CONFIG: Record<AirspaceZoneType, AirspaceCategoryDisplay> = {
  LLP: {
    label: 'אזור אסור',
    strokeColor: '#DC2626',
    fillColor: 'rgba(239, 68, 68, 0.22)',
    priority: 4,
  },
  LLR: {
    label: 'אזור מוגבל',
    strokeColor: '#EA580C',
    fillColor: 'rgba(249, 115, 22, 0.18)',
    priority: 3,
  },
  LLD: {
    label: 'אזור מסוכן',
    strokeColor: '#D97706',
    fillColor: 'rgba(245, 158, 11, 0.18)',
    priority: 2,
  },
  LLU: {
    label: 'אזור LLU',
    strokeColor: '#2563EB',
    fillColor: 'rgba(59, 130, 246, 0.13)',
    priority: 1,
  },
};

export const AIRSPACE_CATEGORY_PRIORITY: readonly AirspaceZoneType[] = [
  'LLP',
  'LLR',
  'LLD',
  'LLU',
];

export const AIRSPACE_RENDER_ORDER: readonly AirspaceZoneType[] = [
  'LLU',
  'LLD',
  'LLR',
  'LLP',
];

export const UNKNOWN_AIRSPACE_DISPLAY: AirspaceCategoryDisplay = {
  label: 'סוג אזור לא מוכר',
  strokeColor: '#7F1D1D',
  fillColor: 'rgba(127, 29, 29, 0.24)',
  priority: 5,
};

export const AIRSPACE_DATA = normalizedAirspace as AirspaceFeatureCollection;

export function isAirspaceZoneType(value: unknown): value is AirspaceZoneType {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(
    AIRSPACE_CATEGORY_CONFIG,
    value,
  );
}

export function getAirspaceCategoryDisplay(
  value: unknown,
): AirspaceCategoryDisplay | null {
  return isAirspaceZoneType(value) ? AIRSPACE_CATEGORY_CONFIG[value] : null;
}

export function createDefaultVisibleZoneTypes(): Set<AirspaceZoneType> {
  return new Set(AIRSPACE_CATEGORY_PRIORITY);
}

export function toMapCoordinate([longitude, latitude]: AirspacePosition) {
  return { latitude, longitude };
}

export function toMapRings(feature: AirspaceFeature) {
  return feature.geometry.coordinates.map((ring) => ring.map(toMapCoordinate));
}

export type AirspaceFeatureDiagnostic = {
  id: string;
  zoneType: AirspaceZoneType;
  coordinateCount: number;
  distinctPositionCount: number;
  boundingBox: {
    minLatitude: number;
    maxLatitude: number;
    minLongitude: number;
    maxLongitude: number;
  };
  hasFiniteCoordinates: boolean;
};

/** Development/test diagnostics only; rendering continues to use the validated data unchanged. */
export function getAirspaceFeatureDiagnostic(
  feature: AirspaceFeature,
): AirspaceFeatureDiagnostic {
  const coordinates = toMapRings(feature).flat();
  const latitudes = coordinates.map(({ latitude }) => latitude);
  const longitudes = coordinates.map(({ longitude }) => longitude);
  const values = [...latitudes, ...longitudes];

  return {
    id: feature.properties.id,
    zoneType: feature.properties.zoneType,
    coordinateCount: coordinates.length,
    distinctPositionCount: new Set(
      coordinates.map(({ latitude, longitude }) => `${latitude},${longitude}`),
    ).size,
    boundingBox: {
      minLatitude: Math.min(...latitudes),
      maxLatitude: Math.max(...latitudes),
      minLongitude: Math.min(...longitudes),
      maxLongitude: Math.max(...longitudes),
    },
    hasFiniteCoordinates: values.length > 0 && values.every(Number.isFinite),
  };
}

export function getRenderableAirspaceFeatures(
  visibleZoneTypes: ReadonlySet<AirspaceZoneType>,
  collection: AirspaceFeatureCollection = AIRSPACE_DATA,
): AirspaceFeature[] {
  return [...(collection.features ?? [])]
    .filter((feature) => {
      const zoneType: unknown = feature.properties?.zoneType;
      return !isAirspaceZoneType(zoneType) || visibleZoneTypes.has(zoneType);
    })
    .sort((left, right) => {
      const leftDisplay = getAirspaceCategoryDisplay(left.properties?.zoneType)
        ?? UNKNOWN_AIRSPACE_DISPLAY;
      const rightDisplay = getAirspaceCategoryDisplay(right.properties?.zoneType)
        ?? UNKNOWN_AIRSPACE_DISPLAY;
      return leftDisplay.priority - rightDisplay.priority;
    });
}

export type AirspaceZoneDetails = {
  id: string;
  name: string;
  code: AirspaceZoneType | null;
  categoryLabel: string;
  maxAltitude: number | null;
  isZeroAltitudeProhibitedArea: boolean;
  source: string;
  notes: string | null;
};

export function getAirspaceZoneDetails(feature: AirspaceFeature): AirspaceZoneDetails {
  const properties = feature.properties;
  const display = getAirspaceCategoryDisplay(properties.zoneType);
  const code = isAirspaceZoneType(properties.zoneType) ? properties.zoneType : null;
  const maxAltitude = Number.isFinite(properties.maxAltitude)
    ? properties.maxAltitude
    : null;

  return {
    id: properties.id,
    name: properties.name,
    code,
    categoryLabel: display?.label ?? UNKNOWN_AIRSPACE_DISPLAY.label,
    maxAltitude,
    isZeroAltitudeProhibitedArea: code === 'LLP' && maxAltitude === 0,
    source: properties.source,
    notes: properties.notes,
  };
}
