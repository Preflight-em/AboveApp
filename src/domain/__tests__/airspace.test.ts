import type { AirspaceFeatureCollection } from '@/data/airspace/airspace.types';
import {
  AIRSPACE_CATEGORY_CONFIG,
  AIRSPACE_CATEGORY_PRIORITY,
  AIRSPACE_DATA,
  AIRSPACE_RENDER_ORDER,
  createDefaultVisibleZoneTypes,
  getAirspaceCategoryDisplay,
  getAirspaceFeatureDiagnostic,
  getAirspaceZoneDetails,
  getRenderableAirspaceFeatures,
  isAirspaceZoneType,
  toMapCoordinate,
} from '@/domain/airspace';

// ZONE_026 (Mahanayim East) is restored as a distinct duplicate-geometry feature;
// the remaining eight zones stay excluded as unresolved source corruption.
const EXCLUDED_FEATURE_IDS = [
  'ZONE_015',
  'ZONE_032',
  'ZONE_033',
  'ZONE_034',
  'ZONE_035',
  'ZONE_037',
  'ZONE_038',
  'ZONE_039',
];

const PRODUCTION_FEATURE_COUNT = 31;
const NON_LLU_FEATURE_COUNT = AIRSPACE_DATA.features.filter(
  (feature) => feature.properties.zoneType !== 'LLU',
).length;

test('imports the normalized production GeoJSON and exposes every valid feature', () => {
  expect(AIRSPACE_DATA.type).toBe('FeatureCollection');
  expect(AIRSPACE_DATA.features).toHaveLength(PRODUCTION_FEATURE_COUNT);
  expect(getRenderableAirspaceFeatures(createDefaultVisibleZoneTypes())).toHaveLength(PRODUCTION_FEATURE_COUNT);
});

test('excluded features never reach the visual layer', () => {
  const renderedIds = getRenderableAirspaceFeatures(createDefaultVisibleZoneTypes())
    .map((feature) => feature.properties.id);

  expect(renderedIds).not.toEqual(expect.arrayContaining(EXCLUDED_FEATURE_IDS));
});

test('converts GeoJSON longitude-latitude positions to map coordinates', () => {
  expect(toMapCoordinate([34.7818, 32.0853])).toEqual({
    latitude: 32.0853,
    longitude: 34.7818,
  });
});

test('resolves canonical categories to their centralized style and Hebrew label', () => {
  expect(AIRSPACE_CATEGORY_CONFIG.LLP).toMatchObject({
    label: 'אזור אסור',
    strokeColor: '#DC2626',
    priority: 4,
  });
  expect(AIRSPACE_CATEGORY_CONFIG.LLR).toMatchObject({
    label: 'אזור מוגבל',
    strokeColor: '#EA580C',
    priority: 3,
  });
  expect(AIRSPACE_CATEGORY_CONFIG.LLD).toMatchObject({
    label: 'אזור מסוכן',
    strokeColor: '#D97706',
    priority: 2,
  });
  expect(AIRSPACE_CATEGORY_CONFIG.LLU).toMatchObject({
    label: 'אזור LLU',
    strokeColor: '#2563EB',
    priority: 1,
  });
});

test.each(['DANGER', 'RESTRICTED', 'FORBIDDEN'])('%s is not a runtime display category', (legacy) => {
  expect(isAirspaceZoneType(legacy)).toBe(false);
  expect(getAirspaceCategoryDisplay(legacy)).toBeNull();
});

test('all categories are visible by default', () => {
  expect([...createDefaultVisibleZoneTypes()]).toEqual(AIRSPACE_CATEGORY_PRIORITY);
});

test('visibility filtering removes only the hidden category from rendering', () => {
  const visible = createDefaultVisibleZoneTypes();
  visible.delete('LLU');

  const rendered = getRenderableAirspaceFeatures(visible);
  expect(rendered).toHaveLength(NON_LLU_FEATURE_COUNT);
  expect(rendered.every((feature) => feature.properties.zoneType !== 'LLU')).toBe(true);
  expect(AIRSPACE_DATA.features).toHaveLength(PRODUCTION_FEATURE_COUNT);
});

test('uses explicit safety priority and weak-to-strong rendering order', () => {
  expect(AIRSPACE_CATEGORY_PRIORITY).toEqual(['LLP', 'LLR', 'LLD', 'LLU']);
  expect(AIRSPACE_RENDER_ORDER).toEqual(['LLU', 'LLD', 'LLR', 'LLP']);

  const renderedTypes = getRenderableAirspaceFeatures(createDefaultVisibleZoneTypes())
    .map((feature) => feature.properties.zoneType);
  expect([...new Set(renderedTypes)]).toEqual(AIRSPACE_RENDER_ORDER);
});

test('an empty feature collection does not crash', () => {
  const empty: AirspaceFeatureCollection = { type: 'FeatureCollection', features: [] };
  expect(getRenderableAirspaceFeatures(createDefaultVisibleZoneTypes(), empty)).toEqual([]);
});

test('selected feature metadata is factual and handles prohibited zero altitude', () => {
  const prohibited = AIRSPACE_DATA.features.find(
    (feature) => feature.properties.zoneType === 'LLP' && feature.properties.maxAltitude === 0,
  );
  expect(prohibited).toBeDefined();

  expect(getAirspaceZoneDetails(prohibited!)).toMatchObject({
    id: prohibited!.properties.id,
    name: prohibited!.properties.name,
    code: 'LLP',
    categoryLabel: 'אזור אסור',
    isZeroAltitudeProhibitedArea: true,
    source: prohibited!.properties.source,
  });
});

test('LLU keeps its canonical code and receives no invented user-facing meaning', () => {
  const llu = AIRSPACE_DATA.features.find((feature) => feature.properties.zoneType === 'LLU');
  expect(llu).toBeDefined();

  const details = getAirspaceZoneDetails(llu!);
  expect(details.code).toBe('LLU');
  expect(details.categoryLabel).toBe('אזור LLU');
  expect(details.maxAltitude).toBe(llu!.properties.maxAltitude);
  expect(details.categoryLabel).not.toMatch(/מותר|אסור|מוגבל|מסוכן/);
});

test('all restored polygons produce finite correctly ordered map coordinate arrays', () => {
  for (const feature of AIRSPACE_DATA.features) {
    for (const sourceRing of feature.geometry.coordinates) {
      const mapRing = sourceRing.map(toMapCoordinate);
      expect(new Set(mapRing.map(({ latitude, longitude }) => `${latitude},${longitude}`)).size)
        .toBeGreaterThanOrEqual(3);

      sourceRing.forEach(([longitude, latitude], index) => {
        expect(longitude).toBeGreaterThanOrEqual(34);
        expect(longitude).toBeLessThanOrEqual(36);
        expect(latitude).toBeGreaterThanOrEqual(29);
        expect(latitude).toBeLessThanOrEqual(34);
        expect(mapRing[index]).toEqual({ latitude, longitude });
        expect(Number.isFinite(mapRing[index].latitude)).toBe(true);
        expect(Number.isFinite(mapRing[index].longitude)).toBe(true);
      });
    }
  }
});

test('every rendered polygon has a finite plausible bounding box', () => {
  const diagnostics = AIRSPACE_DATA.features.map(getAirspaceFeatureDiagnostic);
  expect(diagnostics).toHaveLength(PRODUCTION_FEATURE_COUNT);

  for (const diagnostic of diagnostics) {
    const { boundingBox } = diagnostic;
    expect(diagnostic.hasFiniteCoordinates).toBe(true);
    expect(diagnostic.distinctPositionCount).toBeGreaterThanOrEqual(3);
    expect(Object.values(boundingBox).every(Number.isFinite)).toBe(true);
    expect(boundingBox.minLongitude).toBeGreaterThanOrEqual(34);
    expect(boundingBox.maxLongitude).toBeLessThanOrEqual(36);
    expect(boundingBox.minLatitude).toBeGreaterThanOrEqual(29);
    expect(boundingBox.maxLatitude).toBeLessThanOrEqual(34);
    expect(boundingBox.maxLongitude - boundingBox.minLongitude).toBeLessThan(0.5);
    expect(boundingBox.maxLatitude - boundingBox.minLatitude).toBeLessThan(0.5);
  }
});

test('visual filtering returns new arrays without mutating normalized coordinates', () => {
  const before = JSON.stringify(AIRSPACE_DATA);
  const visible = createDefaultVisibleZoneTypes();
  visible.delete('LLP');

  const filtered = getRenderableAirspaceFeatures(visible);
  expect(filtered.every(({ properties }) => properties.zoneType !== 'LLP')).toBe(true);
  expect(JSON.stringify(AIRSPACE_DATA)).toBe(before);
});
