const fs = require('fs');
const path = require('path');

const {
  normalizeFeature,
  parseSource,
  validateDataset,
} = require('../validate-airspace');

function feature(overrides = {}) {
  return {
    type: 'Feature',
    properties: {
      id: 'TEST_001',
      name: 'Test zone',
      zoneType: 'LLU',
      maxAltitude: 300,
      source: 'TEST',
      notes: null,
      ...overrides.properties,
    },
    geometry: overrides.geometry || {
      type: 'Polygon',
      coordinates: [[[34.8, 31.8], [34.9, 31.8], [34.9, 31.9], [34.8, 31.8]]],
    },
  };
}

function dataset(features) {
  return { type: 'FeatureCollection', features };
}

describe.each([
  ['DANGER', 'LLD'],
  ['RESTRICTED', 'LLR'],
  ['FORBIDDEN', 'LLP'],
  ['LLU', 'LLU'],
])('%s category normalization', (legacy, canonical) => {
  test(`maps ${legacy} to ${canonical}`, () => {
    const result = validateDataset(dataset([feature({ properties: { zoneType: legacy } })]));
    expect(result.production.features[0].properties.zoneType).toBe(canonical);
  });
});

test('parses fenced source with malformed structural quote escaping', () => {
  const malformed = '```json\n{"type":"FeatureCollection","features":[],\\"extra\\":null}\n```';
  const result = parseSource(malformed);
  expect(result.data).toEqual({ type: 'FeatureCollection', features: [], extra: null });
  expect(result.corrections.map(({ type }) => type)).toEqual([
    'removed_markdown_fence',
    'removed_stray_structural_escapes',
  ]);
});

test('closes an otherwise valid polygon', () => {
  const input = feature({ geometry: { type: 'Polygon', coordinates: [[[34.8, 31.8], [34.9, 31.8], [34.9, 31.9]]] } });
  const result = validateDataset(dataset([input]));
  const ring = result.production.features[0].geometry.coordinates[0];
  expect(ring[ring.length - 1]).toEqual(ring[0]);
  expect(result.report.correctedFeatures[0].corrections).toContainEqual({ type: 'closed_polygon_ring' });
});

test('swaps reversed coordinates only when Israel bounds make reversal unambiguous', () => {
  const input = feature({ geometry: { type: 'Polygon', coordinates: [[[31.8, 34.8], [31.8, 34.9], [31.9, 34.9], [31.8, 34.8]]] } });
  const result = validateDataset(dataset([input]));
  expect(result.production.features[0].geometry.coordinates[0][0]).toEqual([34.8, 31.8]);
  expect(result.report.correctedFeatures[0].corrections).toEqual(expect.arrayContaining([
    expect.objectContaining({ type: 'swapped_reversed_coordinate' }),
  ]));
});

test('rejects coordinates outside valid longitude and latitude ranges', () => {
  const input = feature({ geometry: { type: 'Polygon', coordinates: [[[200, 95], [34.9, 31.8], [34.9, 31.9], [200, 95]]] } });
  const result = validateDataset(dataset([input]));
  expect(result.production.features).toHaveLength(0);
  expect(result.report.excludedFeatureDetails[0].reasons).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: 'coordinate_out_of_range' }),
  ]));
});

test('rejects duplicate ids', () => {
  const second = feature({
    properties: { id: 'TEST_001', name: 'Second' },
    geometry: { type: 'Polygon', coordinates: [[[35, 32], [35.1, 32], [35.1, 32.1], [35, 32]]] },
  });
  const result = validateDataset(dataset([feature(), second]));
  expect(result.production.features).toHaveLength(1);
  expect(result.report.excludedFeatureDetails[0].reasons).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: 'duplicate_id' }),
  ]));
});

test('rejects implausible geographic jumps', () => {
  const input = feature({ geometry: { type: 'Polygon', coordinates: [[[34.1, 29.5], [35.8, 33.5], [34.2, 29.5], [34.1, 29.5]]] } });
  const result = validateDataset(dataset([input]));
  expect(result.production.features).toHaveLength(0);
  expect(result.report.excludedFeatureDetails[0].reasons).toEqual(expect.arrayContaining([
    expect.objectContaining({ code: 'implausible_geographic_jump' }),
  ]));
});

test('excludes invalid features while retaining valid features', () => {
  const invalid = feature({ properties: { id: 'INVALID', zoneType: 'UNKNOWN' } });
  const result = validateDataset(dataset([feature(), invalid]));
  expect(result.production.features.map(({ properties }) => properties.id)).toEqual(['TEST_001']);
  expect(result.report.summary).toMatchObject({ sourceFeatures: 2, validFeatures: 1, excludedFeatures: 1 });
});

test('preserves valid feature properties including additional source fields', () => {
  const input = feature({ properties: { description: 'preserve me' } });
  const result = validateDataset(dataset([input]));
  expect(result.production.features[0].properties).toMatchObject({
    id: 'TEST_001',
    name: 'Test zone',
    maxAltitude: 300,
    source: 'TEST',
    notes: null,
    description: 'preserve me',
  });
});

test('preserves duplicate geometries as operationally distinct features with provenance', () => {
  const duplicate = feature({ properties: { id: 'TEST_002', name: 'Duplicate shape' } });
  const result = validateDataset(dataset([feature(), duplicate]));
  // Both zones are restored; the duplicate is never silently collapsed.
  expect(result.production.features.map(({ properties }) => properties.id)).toEqual(['TEST_001', 'TEST_002']);
  expect(result.report.excludedFeatureDetails).toHaveLength(0);
  expect(result.report.duplicateGeometries).toEqual([
    expect.objectContaining({ id: 'TEST_002', duplicateOf: 'TEST_001', restoredToProduction: true }),
  ]);
});

test('builds a reconciliation record for every original coordinate row', () => {
  const result = validateDataset(dataset([feature()]));
  const rawRows = feature().geometry.coordinates[0].length;
  expect(result.reconciliation.totals.reconciledRows).toBe(result.reconciliation.totals.originalCoordinateRows);
  expect(result.reconciliation.records).toHaveLength(rawRows);
  expect(result.reconciliation.records.every((record) => record.originalRow === true)).toBe(true);
});

test('records both the original and normalized value when a coordinate is swapped', () => {
  const input = feature({ geometry: { type: 'Polygon', coordinates: [[[31.8, 34.8], [31.8, 34.9], [31.9, 34.9], [31.8, 34.8]]] } });
  const result = validateDataset(dataset([input]));
  const swapped = result.reconciliation.records.find((record) => record.action === 'swapped');
  expect(swapped).toBeDefined();
  expect(swapped.originalRawCoordinate).toEqual([31.8, 34.8]);
  expect(swapped.normalizedCoordinate).toEqual([34.8, 31.8]);
  expect(swapped.confidence).toBe('deterministic');
});

test('keeps every excluded coordinate row in the reconciliation index and never in production', () => {
  const invalid = feature({
    properties: { id: 'BOWTIE' },
    geometry: { type: 'Polygon', coordinates: [[[34.1, 29.5], [35.8, 33.5], [34.2, 29.5], [34.1, 29.5]]] },
  });
  const result = validateDataset(dataset([invalid]));
  expect(result.production.features).toHaveLength(0);
  const rows = result.reconciliation.records.filter((record) => record.sourceFeatureId === 'BOWTIE');
  expect(rows).toHaveLength(4);
  expect(rows.every((record) => record.productionFeatureId === null)).toBe(true);
  expect(rows.every((record) => ['unresolved', 'excluded-from-production'].includes(record.action))).toBe(true);
});

test('normalizes numeric maxAltitude strings', () => {
  const result = validateDataset(dataset([feature({ properties: { maxAltitude: '300' } })]));
  expect(result.production.features[0].properties.maxAltitude).toBe(300);
});

test('production output contains no legacy zoneType values', () => {
  const productionPath = path.resolve(__dirname, '../../../src/data/airspace/airspace-zones.json');
  const production = JSON.parse(fs.readFileSync(productionPath, 'utf8'));
  const values = production.features.map(({ properties }) => properties.zoneType);
  expect(values).not.toEqual(expect.arrayContaining(['DANGER', 'RESTRICTED', 'FORBIDDEN']));
  expect(values.every((value) => ['LLD', 'LLR', 'LLP', 'LLU'].includes(value))).toBe(true);
});

test('normalizeFeature reports an invalid Polygon without throwing', () => {
  const result = normalizeFeature(feature({ geometry: { type: 'Point', coordinates: [34.8, 31.8] } }), {
    seenIds: new Map(),
    seenGeometries: new Map(),
    featureNumber: 1,
  });
  expect(result.valid).toBe(false);
  expect(result.reasons).toContainEqual(expect.objectContaining({ code: 'invalid_geometry_type' }));
});
