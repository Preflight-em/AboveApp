const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const {
  CATEGORY_MAP,
  ISRAEL_BOUNDS,
  findSelfIntersections,
  parseSource,
  validateDataset,
} = require('../validate-airspace');

const ROOT = path.resolve(__dirname, '../../..');
const RAW_PATH = path.join(ROOT, 'data/airspace/raw/airspace-zones.source.txt');
const PRODUCTION_PATH = path.join(ROOT, 'src/data/airspace/airspace-zones.json');
const METADATA_PATH = path.join(ROOT, 'src/data/airspace/airspace.metadata.json');
const REPORT_JSON_PATH = path.join(ROOT, 'src/data/airspace/reports/validation-report.json');
const REPORT_MD_PATH = path.join(ROOT, 'src/data/airspace/reports/validation-report.md');
const RECONCILIATION_JSON_PATH = path.join(ROOT, 'src/data/airspace/reports/reconciliation-report.json');
const CANONICAL_ZONE_TYPES = ['LLD', 'LLR', 'LLP', 'LLU'];
// ZONE_026 (Mahanayim East) was previously excluded for duplicate geometry; it is
// now restored as an operationally distinct feature, leaving eight unresolved zones.
const EXPECTED_EXCLUSIONS = [
  'ZONE_015',
  'ZONE_032',
  'ZONE_033',
  'ZONE_034',
  'ZONE_035',
  'ZONE_037',
  'ZONE_038',
  'ZONE_039',
];
const ALL_SOURCE_FEATURE_IDS = Array.from({ length: 39 }, (_, index) => `ZONE_${String(index + 1).padStart(3, '0')}`);

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function sha256(content) {
  return crypto.createHash('sha256').update(content).digest('hex');
}

function sourceArtifacts() {
  const raw = fs.readFileSync(RAW_PATH, 'utf8');
  const parsed = parseSource(raw);
  const validated = validateDataset(parsed.data, parsed.corrections, raw);
  return { raw, parsed: parsed.data, validated };
}

function listCodeFiles(directory) {
  if (!fs.existsSync(directory)) return [];
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listCodeFiles(entryPath);
    return /\.[cm]?[jt]sx?$/.test(entry.name) ? [entryPath] : [];
  });
}

test('committed production, JSON report, and reconciliation exactly match a fresh raw-source validation', () => {
  const { validated } = sourceArtifacts();
  expect(readJson(PRODUCTION_PATH)).toEqual(validated.production);
  expect(readJson(REPORT_JSON_PATH)).toEqual(validated.report);
  expect(readJson(RECONCILIATION_JSON_PATH)).toEqual(validated.reconciliation);
});

test('generated production is valid Polygon GeoJSON with canonical categories and longitude-latitude positions', () => {
  const production = readJson(PRODUCTION_PATH);
  expect(production.type).toBe('FeatureCollection');
  expect(Array.isArray(production.features)).toBe(true);

  const ids = new Set();
  for (const feature of production.features) {
    expect(feature.type).toBe('Feature');
    expect(typeof feature.properties.id).toBe('string');
    expect(ids.has(feature.properties.id)).toBe(false);
    ids.add(feature.properties.id);
    expect(CANONICAL_ZONE_TYPES).toContain(feature.properties.zoneType);
    expect(['DANGER', 'RESTRICTED', 'FORBIDDEN']).not.toContain(feature.properties.zoneType);
    expect(typeof feature.properties.maxAltitude).toBe('number');
    expect(Number.isFinite(feature.properties.maxAltitude)).toBe(true);

    expect(feature.geometry.type).toBe('Polygon');
    expect(feature.geometry.coordinates).toHaveLength(1);
    const ring = feature.geometry.coordinates[0];
    expect(ring.length).toBeGreaterThanOrEqual(4);
    expect(ring[ring.length - 1]).toEqual(ring[0]);
    expect(new Set(ring.slice(0, -1).map((position) => JSON.stringify(position))).size).toBeGreaterThanOrEqual(3);
    expect(findSelfIntersections(ring)).toEqual([]);

    for (const position of ring) {
      expect(position).toHaveLength(2);
      const [longitude, latitude] = position;
      expect(Number.isFinite(longitude)).toBe(true);
      expect(Number.isFinite(latitude)).toBe(true);
      expect(longitude).toBeGreaterThanOrEqual(ISRAEL_BOUNDS.minLongitude);
      expect(longitude).toBeLessThanOrEqual(ISRAEL_BOUNDS.maxLongitude);
      expect(latitude).toBeGreaterThanOrEqual(ISRAEL_BOUNDS.minLatitude);
      expect(latitude).toBeLessThanOrEqual(ISRAEL_BOUNDS.maxLatitude);
    }
  }
});

test('every production coordinate and property is traceable to its raw feature', () => {
  const { parsed } = sourceArtifacts();
  const rawById = new Map(parsed.features.map((feature) => [feature.properties.id, feature]));
  const production = readJson(PRODUCTION_PATH);

  for (const outputFeature of production.features) {
    const rawFeature = rawById.get(outputFeature.properties.id);
    expect(rawFeature).toBeDefined();
    const rawRing = rawFeature.geometry.coordinates[0];
    const outputRing = outputFeature.geometry.coordinates[0];
    const rawIsClosed = JSON.stringify(rawRing[0]) === JSON.stringify(rawRing[rawRing.length - 1]);
    expect(outputRing).toHaveLength(rawRing.length + (rawIsClosed ? 0 : 1));

    rawRing.forEach((rawPosition, index) => {
      const numeric = rawPosition.slice(0, 2).map(Number);
      const direct = outputRing[index][0] === numeric[0] && outputRing[index][1] === numeric[1];
      const swapped = outputRing[index][0] === numeric[1] && outputRing[index][1] === numeric[0];
      expect(direct || swapped).toBe(true);
    });
    if (!rawIsClosed) expect(outputRing[outputRing.length - 1]).toEqual(outputRing[0]);

    for (const [property, rawValue] of Object.entries(rawFeature.properties)) {
      if (property === 'zoneType') {
        expect(outputFeature.properties[property]).toBe(CATEGORY_MAP[rawValue]);
      } else if (property === 'maxAltitude') {
        expect(outputFeature.properties[property]).toBe(Number(rawValue));
      } else {
        expect(outputFeature.properties[property]).toEqual(rawValue);
      }
    }
  }
});

test('metadata hash and counts match the raw and production artifacts', () => {
  const raw = fs.readFileSync(RAW_PATH);
  const source = parseSource(raw.toString('utf8')).data;
  const production = readJson(PRODUCTION_PATH);
  const metadata = readJson(METADATA_PATH);
  const countsByZoneType = Object.fromEntries(CANONICAL_ZONE_TYPES.map((type) => [type, 0]));
  production.features.forEach((feature) => { countsByZoneType[feature.properties.zoneType] += 1; });

  expect(metadata.sourceFile).toBe('data/airspace/raw/airspace-zones.source.txt');
  expect(metadata.sourceSha256).toBe(sha256(raw));
  expect(metadata.summary.sourceFeatures).toBe(source.features.length);
  expect(metadata.summary.validFeatures).toBe(production.features.length);
  expect(metadata.summary.excludedFeatures).toBe(metadata.summary.sourceFeatures - production.features.length);
  expect(metadata.summary.countsByZoneType).toEqual(countsByZoneType);
});

test('JSON and Markdown reports contain exactly the same excluded feature ids', () => {
  const report = readJson(REPORT_JSON_PATH);
  const markdown = fs.readFileSync(REPORT_MD_PATH, 'utf8');
  const jsonIds = report.excludedFeatureDetails.map(({ id }) => id).sort();
  const excludedSection = markdown.split('## Excluded features')[1] || '';
  const markdownIds = [...excludedSection.matchAll(/^- (ZONE_\d+) \(/gm)].map((match) => match[1]).sort();
  expect(markdownIds).toEqual(jsonIds);
  expect(jsonIds).toEqual([...EXPECTED_EXCLUSIONS].sort());
});

test('known suspicious features are excluded with explicit geometry reasons', () => {
  const productionIds = new Set(readJson(PRODUCTION_PATH).features.map(({ properties }) => properties.id));
  const excluded = new Map(readJson(REPORT_JSON_PATH).excludedFeatureDetails.map((feature) => [feature.id, feature.reasons]));
  for (const id of EXPECTED_EXCLUSIONS) {
    expect(productionIds.has(id)).toBe(false);
    expect(excluded.has(id)).toBe(true);
    expect(excluded.get(id).some(({ code }) => [
      'implausible_geographic_jump',
      'self_intersection',
    ].includes(code))).toBe(true);
  }
});

test('the duplicate Mahanayim East zone is restored as a distinct feature with recorded provenance', () => {
  const production = readJson(PRODUCTION_PATH);
  const report = readJson(REPORT_JSON_PATH);
  const east = production.features.find(({ properties }) => properties.id === 'ZONE_026');
  const west = production.features.find(({ properties }) => properties.id === 'ZONE_025');
  expect(east).toBeDefined();
  expect(west).toBeDefined();
  // Operationally distinct identities preserved; geometry shared, never collapsed.
  expect(east.properties.name).toBe('Mahanayim East Parachuting');
  expect(east.geometry).toEqual(west.geometry);
  expect(report.duplicateGeometries).toEqual(expect.arrayContaining([
    expect.objectContaining({ id: 'ZONE_026', duplicateOf: 'ZONE_025', restoredToProduction: true }),
  ]));
});

describe('coordinate-level reconciliation', () => {
  const reconciliation = () => readJson(RECONCILIATION_JSON_PATH);

  function rawCoordinateRowCount() {
    const { parsed } = sourceArtifacts();
    return parsed.features.reduce((sum, feature) => sum + feature.geometry.coordinates[0].length, 0);
  }

  test('1. all 39 source features are represented in the reconciliation report', () => {
    const recon = reconciliation();
    const featureIds = recon.features.map((feature) => feature.sourceFeatureId).sort();
    expect(featureIds).toEqual([...ALL_SOURCE_FEATURE_IDS].sort());
    const recordFeatureIds = new Set(recon.records.map((record) => record.sourceFeatureId));
    expect([...recordFeatureIds].sort()).toEqual([...ALL_SOURCE_FEATURE_IDS].sort());
  });

  test('2. every original coordinate row appears exactly once in the primary index', () => {
    const recon = reconciliation();
    const keys = recon.records.map((record) => `${record.sourceFeatureId}#${record.originalCoordinateIndex}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(recon.records.every((record) => record.originalRow === true)).toBe(true);
  });

  test('3. no coordinate row is silently lost', () => {
    const recon = reconciliation();
    const rawRows = rawCoordinateRowCount();
    expect(recon.totals.originalCoordinateRows).toBe(rawRows);
    expect(recon.totals.reconciledRows).toBe(rawRows);
    expect(recon.records).toHaveLength(rawRows);
  });

  test('4. original and normalized coordinate values are both preserved on repair', () => {
    const recon = reconciliation();
    const repaired = recon.records.filter((record) => record.action === 'swapped');
    expect(repaired.length).toBeGreaterThan(0);
    for (const record of repaired) {
      expect(Array.isArray(record.originalRawCoordinate)).toBe(true);
      expect(Array.isArray(record.normalizedCoordinate)).toBe(true);
      expect(record.originalRawCoordinate).toEqual([record.normalizedCoordinate[1], record.normalizedCoordinate[0]]);
    }
  });

  test('8. no ambiguous repair reaches production', () => {
    const recon = reconciliation();
    const ambiguous = recon.records.filter((record) => record.confidence === 'ambiguous');
    expect(ambiguous.every((record) => record.productionFeatureId === null)).toBe(true);
    const productionIds = new Set(readJson(PRODUCTION_PATH).features.map(({ properties }) => properties.id));
    expect(recon.unresolved.every((feature) => !productionIds.has(feature.id))).toBe(true);
  });

  test('9. no split features are emitted, and any split would preserve source ranges', () => {
    const recon = reconciliation();
    const splits = recon.features.filter((feature) => feature.classification === 'SPLIT_INTO_VALID_FEATURES');
    // No deterministic split is structurally evident in this dataset.
    expect(splits).toHaveLength(0);
  });

  test('10. duplicate source features remain traceable in the reconciliation report', () => {
    const recon = reconciliation();
    const east = recon.features.find((feature) => feature.sourceFeatureId === 'ZONE_026');
    expect(east.duplicateOf).toBe('ZONE_025');
    expect(east.restoredToProduction).toBe(true);
    const eastRows = recon.records.filter((record) => record.sourceFeatureId === 'ZONE_026');
    expect(eastRows).toHaveLength(17);
    expect(eastRows.every((record) => record.productionFeatureId === 'ZONE_026')).toBe(true);
  });

  test('12. unresolved features never appear as a production target in any record', () => {
    const recon = reconciliation();
    const unresolvedIds = new Set(recon.unresolved.map((feature) => feature.id));
    expect([...unresolvedIds].sort()).toEqual([...EXPECTED_EXCLUSIONS].sort());
    for (const record of recon.records) {
      if (unresolvedIds.has(record.sourceFeatureId)) {
        expect(record.productionFeatureId).toBeNull();
      }
    }
  });

  test('every unresolved feature explains the ambiguity and the authoritative data required', () => {
    const recon = reconciliation();
    for (const feature of recon.unresolved) {
      expect(feature.plausibleInterpretations.length).toBeGreaterThan(0);
      expect(typeof feature.requiredAuthoritativeInfo).toBe('string');
      expect(feature.requiredAuthoritativeInfo.length).toBeGreaterThan(0);
    }
  });
});

test('raw trace data is outside runtime roots and runtime code has no raw-source imports', () => {
  expect(RAW_PATH.startsWith(path.join(ROOT, 'src') + path.sep)).toBe(false);
  expect(RAW_PATH.startsWith(path.join(ROOT, 'app') + path.sep)).toBe(false);
  const runtimeFiles = [
    ...listCodeFiles(path.join(ROOT, 'src')),
    ...listCodeFiles(path.join(ROOT, 'app')),
    path.join(ROOT, 'App.tsx'),
    path.join(ROOT, 'index.ts'),
  ].filter(fs.existsSync);
  const offenders = runtimeFiles.filter((filePath) => {
    const source = fs.readFileSync(filePath, 'utf8');
    return source.includes('airspace-zones.source') || source.includes('data/airspace/raw');
  });
  expect(offenders).toEqual([]);
});
