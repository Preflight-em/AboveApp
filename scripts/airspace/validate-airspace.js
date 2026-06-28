#!/usr/bin/env node

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '../..');
const AIRSPACE_DIR = path.join(ROOT, 'src/data/airspace');
const RAW_PATH = path.join(ROOT, 'data/airspace/raw/airspace-zones.source.txt');
const OUTPUT_PATH = path.join(AIRSPACE_DIR, 'airspace-zones.json');
const REPORT_JSON_PATH = path.join(AIRSPACE_DIR, 'reports/validation-report.json');
const REPORT_MD_PATH = path.join(AIRSPACE_DIR, 'reports/validation-report.md');
const RECONCILIATION_JSON_PATH = path.join(AIRSPACE_DIR, 'reports/reconciliation-report.json');
const RECONCILIATION_MD_PATH = path.join(AIRSPACE_DIR, 'reports/reconciliation-report.md');
const METADATA_PATH = path.join(AIRSPACE_DIR, 'airspace.metadata.json');

const CATEGORY_MAP = Object.freeze({
  DANGER: 'LLD',
  RESTRICTED: 'LLR',
  FORBIDDEN: 'LLP',
  LLU: 'LLU',
});
const SUPPORTED_ZONE_TYPES = new Set(Object.values(CATEGORY_MAP));
const REQUIRED_PROPERTIES = ['id', 'name', 'zoneType', 'maxAltitude', 'source', 'notes'];
const ISRAEL_BOUNDS = Object.freeze({ minLongitude: 34, maxLongitude: 36, minLatitude: 29, maxLatitude: 34 });
const MAX_JUMP_KM = 40;

// Coordinate-row actions recorded in the reconciliation artifact.
const ROW_ACTIONS = Object.freeze({
  PRESERVED: 'preserved',
  SWAPPED: 'swapped',
  POLYGON_CLOSED: 'polygon-closed',
  REASSIGNED: 'reassigned',
  EXCLUDED: 'excluded-from-production',
  UNRESOLVED: 'unresolved',
});
const CONFIDENCE = Object.freeze({
  DETERMINISTIC: 'deterministic',
  HIGH: 'high',
  AMBIGUOUS: 'ambiguous',
});

function parseSource(source) {
  const corrections = [];
  let text = source;
  const fenced = text.match(/^\s*```(?:json)?\s*\r?\n([\s\S]*?)\r?\n```\s*$/i);
  if (fenced) {
    text = fenced[1];
    corrections.push({ type: 'removed_markdown_fence', detail: 'Removed the opening and closing Markdown code fences.' });
  }

  try {
    return { data: JSON.parse(text), corrections };
  } catch (initialError) {
    const repaired = repairEscapedStructuralQuotes(text);
    if (repaired.count === 0) throw initialError;
    try {
      const data = JSON.parse(repaired.text);
      corrections.push({
        type: 'removed_stray_structural_escapes',
        detail: `Removed ${repaired.count} stray backslashes before JSON structural quotes.`,
      });
      return { data, corrections };
    } catch {
      throw initialError;
    }
  }
}

function repairEscapedStructuralQuotes(text) {
  let output = '';
  let inString = false;
  let count = 0;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '\\' && text[index + 1] === '"') {
      const afterQuote = text.slice(index + 2).match(/^\s*(.)/s)?.[1];
      if (!inString || [',', '}', ']', ':'].includes(afterQuote)) {
        output += '"';
        inString = !inString;
        index += 1;
        count += 1;
        continue;
      }
      output += '\\"';
      index += 1;
      continue;
    }
    output += char;
    if (char === '"') {
      let backslashes = 0;
      for (let cursor = index - 1; cursor >= 0 && text[cursor] === '\\'; cursor -= 1) backslashes += 1;
      if (backslashes % 2 === 0) inString = !inString;
    }
  }
  return { text: output, count };
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function pointsEqual(first, second) {
  return first[0] === second[0] && first[1] === second[1];
}

function inExpectedBounds([longitude, latitude]) {
  return longitude >= ISRAEL_BOUNDS.minLongitude && longitude <= ISRAEL_BOUNDS.maxLongitude
    && latitude >= ISRAEL_BOUNDS.minLatitude && latitude <= ISRAEL_BOUNDS.maxLatitude;
}

function haversineKm(first, second) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const deltaLatitude = radians(second[1] - first[1]);
  const deltaLongitude = radians(second[0] - first[0]);
  const firstLatitude = radians(first[1]);
  const secondLatitude = radians(second[1]);
  const value = Math.sin(deltaLatitude / 2) ** 2
    + Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(deltaLongitude / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function orientation(a, b, c) {
  const value = (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]);
  if (Math.abs(value) < 1e-12) return 0;
  return value > 0 ? 1 : 2;
}

function onSegment(a, b, c) {
  return b[0] <= Math.max(a[0], c[0]) && b[0] >= Math.min(a[0], c[0])
    && b[1] <= Math.max(a[1], c[1]) && b[1] >= Math.min(a[1], c[1]);
}

function segmentsIntersect(a, b, c, d) {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  return (o1 === 0 && onSegment(a, c, b)) || (o2 === 0 && onSegment(a, d, b))
    || (o3 === 0 && onSegment(c, a, d)) || (o4 === 0 && onSegment(c, b, d));
}

function findSelfIntersections(ring) {
  const intersections = [];
  const segmentCount = ring.length - 1;
  for (let first = 0; first < segmentCount; first += 1) {
    for (let second = first + 1; second < segmentCount; second += 1) {
      const adjacent = Math.abs(first - second) <= 1 || (first === 0 && second === segmentCount - 1);
      if (adjacent) continue;
      if (segmentsIntersect(ring[first], ring[first + 1], ring[second], ring[second + 1])) {
        intersections.push({ segments: [first, second], coordinates: [ring[first], ring[first + 1], ring[second], ring[second + 1]] });
      }
    }
  }
  return intersections;
}

/**
 * Normalize a single source feature.
 *
 * The returned `rowTrace` holds exactly one entry per ORIGINAL source coordinate
 * row (no synthetic closing point), so callers can build a coordinate-level
 * reconciliation artifact that never loses a raw row. Duplicate geometry is
 * recorded as provenance (`duplicateOf`) instead of an exclusion reason so that
 * operationally distinct zones sharing a shape are not silently discarded.
 */
function normalizeFeature(feature, context) {
  const properties = feature && typeof feature.properties === 'object' && feature.properties !== null
    ? { ...feature.properties }
    : {};
  const id = typeof properties.id === 'string' && properties.id ? properties.id : null;
  const name = typeof properties.name === 'string' ? properties.name : null;
  const reasons = [];
  const corrections = [];
  const rowTrace = [];
  let duplicateOf = null;
  let ringWasClosed = false;

  if (!feature || feature.type !== 'Feature') reasons.push({ code: 'invalid_feature_type', problem: 'Feature type must be "Feature".' });
  for (const property of REQUIRED_PROPERTIES) {
    if (!Object.prototype.hasOwnProperty.call(properties, property)) {
      reasons.push({ code: 'missing_required_property', problem: `Missing required property: ${property}.` });
    }
  }
  if (!id) reasons.push({ code: 'invalid_id', problem: 'id must be a non-empty string.' });
  if (!name) reasons.push({ code: 'invalid_name', problem: 'name must be a non-empty string.' });
  if (id && context.seenIds.has(id)) reasons.push({ code: 'duplicate_id', problem: `Duplicate id; first seen on feature ${context.seenIds.get(id)}.` });
  if (id && !context.seenIds.has(id)) context.seenIds.set(id, context.featureNumber);

  const originalZoneType = properties.zoneType;
  if (Object.prototype.hasOwnProperty.call(CATEGORY_MAP, originalZoneType)) {
    properties.zoneType = CATEGORY_MAP[originalZoneType];
    if (originalZoneType !== properties.zoneType) {
      corrections.push({ type: 'normalized_zone_type', from: originalZoneType, to: properties.zoneType });
    }
  } else if (!SUPPORTED_ZONE_TYPES.has(originalZoneType)) {
    reasons.push({ code: 'unsupported_zone_type', problem: `Unsupported zoneType: ${String(originalZoneType)}.` });
  }

  if (typeof properties.maxAltitude === 'string' && properties.maxAltitude.trim() !== ''
    && Number.isFinite(Number(properties.maxAltitude))) {
    const original = properties.maxAltitude;
    properties.maxAltitude = Number(properties.maxAltitude);
    corrections.push({ type: 'converted_numeric_string', property: 'maxAltitude', from: original, to: properties.maxAltitude });
  }
  if (!isFiniteNumber(properties.maxAltitude)) {
    reasons.push({ code: 'invalid_max_altitude', problem: 'maxAltitude must be a finite number.' });
  }

  const geometry = feature?.geometry;
  if (!geometry || geometry.type !== 'Polygon') {
    reasons.push({ code: 'invalid_geometry_type', problem: 'Geometry must be a Polygon.' });
    return { valid: false, feature: null, id, name, reasons, corrections, rowTrace, ringWasClosed, duplicateOf };
  }
  if (!Array.isArray(geometry.coordinates) || geometry.coordinates.length !== 1 || !Array.isArray(geometry.coordinates[0])) {
    reasons.push({ code: 'invalid_polygon_coordinates', problem: 'Polygon must contain exactly one valid exterior ring.' });
    return { valid: false, feature: null, id, name, reasons, corrections, rowTrace, ringWasClosed, duplicateOf };
  }

  const ring = [];
  geometry.coordinates[0].forEach((rawCoordinate, coordinateIndex) => {
    const originalRaw = Array.isArray(rawCoordinate) ? rawCoordinate.slice() : rawCoordinate;
    if (!Array.isArray(rawCoordinate) || rawCoordinate.length < 2) {
      reasons.push({ code: 'invalid_coordinate', problem: `Coordinate ${coordinateIndex} must contain longitude and latitude.`, offendingCoordinates: rawCoordinate });
      rowTrace.push({ index: coordinateIndex, originalRaw, normalized: null, swapped: false, valid: false, rowReason: 'Coordinate row does not contain longitude and latitude.' });
      return;
    }
    let coordinate = rawCoordinate.slice(0, 2);
    let numericStringConverted = false;
    coordinate = coordinate.map((value, axis) => {
      if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) {
        corrections.push({ type: 'converted_numeric_string', coordinateIndex, axis, from: value, to: Number(value) });
        numericStringConverted = true;
        return Number(value);
      }
      return value;
    });
    if (!coordinate.every(isFiniteNumber)) {
      reasons.push({ code: 'non_numeric_coordinate', problem: `Coordinate ${coordinateIndex} must contain finite numbers.`, offendingCoordinates: rawCoordinate });
      rowTrace.push({ index: coordinateIndex, originalRaw, normalized: null, swapped: false, valid: false, rowReason: 'Coordinate row is not a pair of finite numbers.' });
      return;
    }
    let swapped = false;
    if (!inExpectedBounds(coordinate) && inExpectedBounds([coordinate[1], coordinate[0]])) {
      const original = [...coordinate];
      coordinate = [coordinate[1], coordinate[0]];
      swapped = true;
      corrections.push({ type: 'swapped_reversed_coordinate', coordinateIndex, from: original, to: coordinate });
    }
    if (coordinate[0] < -180 || coordinate[0] > 180 || coordinate[1] < -90 || coordinate[1] > 90) {
      reasons.push({ code: 'coordinate_out_of_range', problem: `Coordinate ${coordinateIndex} is outside valid longitude/latitude ranges.`, offendingCoordinates: coordinate });
    } else if (!inExpectedBounds(coordinate)) {
      reasons.push({ code: 'outside_expected_bounds', problem: `Coordinate ${coordinateIndex} is outside the configured Israel bounds.`, offendingCoordinates: coordinate });
    }
    rowTrace.push({ index: coordinateIndex, originalRaw, normalized: coordinate.slice(), swapped, numericStringConverted, valid: true });
    ring.push(coordinate);
  });

  if (ring.length > 0 && !pointsEqual(ring[0], ring[ring.length - 1])) {
    ring.push([...ring[0]]);
    ringWasClosed = true;
    corrections.push({ type: 'closed_polygon_ring' });
  }
  const distinctPoints = new Set(ring.slice(0, -1).map((coordinate) => JSON.stringify(coordinate)));
  if (distinctPoints.size < 3) reasons.push({ code: 'insufficient_distinct_points', problem: 'Polygon must contain at least three distinct points.' });

  for (let index = 1; index < ring.length; index += 1) {
    const distanceKm = haversineKm(ring[index - 1], ring[index]);
    if (distanceKm > MAX_JUMP_KM) {
      reasons.push({
        code: 'implausible_geographic_jump',
        problem: `Consecutive coordinates ${index - 1} and ${index} are ${distanceKm.toFixed(2)} km apart (limit: ${MAX_JUMP_KM} km).`,
        offendingCoordinates: [ring[index - 1], ring[index]],
      });
    }
  }

  if (ring.length >= 4) {
    const intersections = findSelfIntersections(ring);
    if (intersections.length > 0) {
      reasons.push({ code: 'self_intersection', problem: `Polygon has ${intersections.length} self-intersection(s).`, offendingCoordinates: intersections });
    }
  }

  const geometryKey = JSON.stringify(ring);
  if (context.seenGeometries.has(geometryKey)) {
    // Identical geometry is recorded as provenance rather than an exclusion so a
    // genuinely distinct zone that shares a shape is preserved, not collapsed.
    duplicateOf = context.seenGeometries.get(geometryKey);
  } else {
    context.seenGeometries.set(geometryKey, id || `feature ${context.featureNumber}`);
  }

  const normalized = { type: 'Feature', properties, geometry: { type: 'Polygon', coordinates: [ring] } };
  return { valid: reasons.length === 0, feature: normalized, id, name, reasons, corrections, rowTrace, ringWasClosed, duplicateOf };
}

function coordinateKey(coordinate) {
  return `${coordinate[0]},${coordinate[1]}`;
}

/** Indices of original rows implicated in the feature's exclusion reasons. */
function implicatedRowIndices(result) {
  const implicated = new Set();
  const normalizedRows = result.rowTrace.filter((row) => row.valid && Array.isArray(row.normalized));
  const indexByKey = new Map();
  normalizedRows.forEach((row) => {
    const key = coordinateKey(row.normalized);
    if (!indexByKey.has(key)) indexByKey.set(key, []);
    indexByKey.get(key).push(row.index);
  });
  const flagByValue = (coordinate) => {
    const matches = indexByKey.get(coordinateKey(coordinate));
    if (matches) matches.forEach((index) => implicated.add(index));
  };

  for (const reason of result.reasons) {
    if (reason.code === 'implausible_geographic_jump' && Array.isArray(reason.offendingCoordinates)) {
      reason.offendingCoordinates.forEach(flagByValue);
    }
    if (reason.code === 'self_intersection' && Array.isArray(reason.offendingCoordinates)) {
      reason.offendingCoordinates.forEach((entry) => (entry.coordinates || []).forEach(flagByValue));
    }
    if ((reason.code === 'coordinate_out_of_range' || reason.code === 'outside_expected_bounds')
      && reason.offendingCoordinates) {
      flagByValue(reason.offendingCoordinates);
    }
  }

  // Interior duplicate rows (a vertex repeating an earlier one) other than the
  // legitimate closing row that mirrors row 0.
  const lastIndex = normalizedRows.length > 0 ? normalizedRows[normalizedRows.length - 1].index : -1;
  const firstKey = normalizedRows.length > 0 ? coordinateKey(normalizedRows[0].normalized) : null;
  const seen = new Map();
  normalizedRows.forEach((row) => {
    const key = coordinateKey(row.normalized);
    if (seen.has(key)) {
      const isLegitimateClosing = row.index === lastIndex && key === firstKey;
      if (!isLegitimateClosing) {
        implicated.add(row.index);
        implicated.add(seen.get(key));
      }
    } else {
      seen.set(key, row.index);
    }
  });

  return implicated;
}

/** Split the normalized ring into spatially contiguous groups at >MAX_JUMP_KM gaps. */
function detectClusters(rowTrace) {
  const rows = rowTrace.filter((row) => row.valid && Array.isArray(row.normalized));
  if (rows.length === 0) return [];
  const clusters = [];
  let current = [rows[0]];
  for (let index = 1; index < rows.length; index += 1) {
    const distance = haversineKm(rows[index - 1].normalized, rows[index].normalized);
    if (distance > MAX_JUMP_KM) {
      clusters.push(current);
      current = [];
    }
    current.push(rows[index]);
  }
  clusters.push(current);
  return clusters.map((cluster) => {
    const longitudes = cluster.map((row) => row.normalized[0]);
    const latitudes = cluster.map((row) => row.normalized[1]);
    return {
      indices: cluster.map((row) => row.index),
      centroid: [
        longitudes.reduce((sum, value) => sum + value, 0) / longitudes.length,
        latitudes.reduce((sum, value) => sum + value, 0) / latitudes.length,
      ],
    };
  });
}

/** Build human explanations for why a feature cannot be deterministically repaired. */
function describeUnresolved(result) {
  const codes = new Set(result.reasons.map((reason) => reason.code));
  const interpretations = [];
  const clusters = detectClusters(result.rowTrace);
  const hasReversed = result.corrections.some((correction) => correction.type === 'swapped_reversed_coordinate');

  const hasInteriorDuplicate = (() => {
    const rows = result.rowTrace.filter((row) => row.valid);
    const seen = new Set();
    const firstKey = rows.length ? coordinateKey(rows[0].normalized) : null;
    const lastIndex = rows.length ? rows[rows.length - 1].index : -1;
    for (const row of rows) {
      const key = coordinateKey(row.normalized);
      if (seen.has(key) && !(row.index === lastIndex && key === firstKey)) return true;
      seen.add(key);
    }
    return false;
  })();

  if (hasInteriorDuplicate) {
    interpretations.push('The ring repeats an earlier interior vertex and has far fewer vertices than comparable sibling shapes, indicating truncated or duplicated source rows; the omitted vertices cannot be reconstructed.');
  }
  if (clusters.length >= 2) {
    const km = [];
    for (let index = 1; index < clusters.length; index += 1) {
      km.push(haversineKm(clusters[index - 1].centroid, clusters[index].centroid).toFixed(1));
    }
    interpretations.push(`Coordinates separate into ${clusters.length} geographically distant groups (~${km.join(', ')} km between group centroids) with no nested-ring or MultiPolygon structure in the source. The feature may be an accidental concatenation of separate areas or have mis-ordered vertices; neither a split nor a re-order is structurally evident.`);
  }
  if (codes.has('self_intersection') && clusters.length < 2 && !hasInteriorDuplicate) {
    interpretations.push('Vertex ordering produces a self-intersecting (bow-tie) ring. Either two vertices are transposed or the polygon was captured with an inconsistent winding order; the correct ordering is not deterministically recoverable.');
  } else if (codes.has('self_intersection')) {
    interpretations.push('The resulting ring also self-intersects, so even the in-order interpretation does not yield a simple polygon.');
  }
  if (hasReversed) {
    interpretations.push('Some rows are stored as [latitude, longitude]; reversing them keeps the points in-country but still yields implausible jumps, so a coordinate-order swap alone does not repair the feature.');
  }

  return {
    reasonCodes: [...codes],
    plausibleInterpretations: interpretations,
    requiredAuthoritativeInfo: `Official published ring coordinates for "${result.name}" (${result.id}) from the AIP Israel / CAAI source of record, to confirm the intended vertices, ordering, and whether the area is one polygon or several.`,
  };
}

function buildReconciliation(perFeature, rawText) {
  const records = [];
  const derivedRecords = [];
  const features = [];
  const unresolved = [];
  let cursor = 0;

  const offsetFor = (originalRaw) => {
    if (!rawText || !Array.isArray(originalRaw) || originalRaw.length < 2) return null;
    const token = `[${originalRaw[0]},${originalRaw[1]}]`;
    const found = rawText.indexOf(token, cursor);
    if (found === -1) return null;
    cursor = found + 1;
    return found;
  };

  for (const entry of perFeature) {
    const { result, included, classification } = entry;
    const productionFeatureId = included ? result.id : null;
    const implicated = included ? new Set() : implicatedRowIndices(result);
    const reasonSummary = result.reasons.map((reason) => reason.code).join(', ');

    const featureRows = [];
    result.rowTrace.forEach((row) => {
      let action;
      let confidence;
      let reason;
      if (!row.valid) {
        action = ROW_ACTIONS.UNRESOLVED;
        confidence = CONFIDENCE.AMBIGUOUS;
        reason = row.rowReason || 'Coordinate row could not be parsed.';
      } else if (!included) {
        if (implicated.has(row.index)) {
          action = ROW_ACTIONS.UNRESOLVED;
          confidence = CONFIDENCE.AMBIGUOUS;
          reason = `Implicated in unresolved source corruption (${reasonSummary}). Kept in raw source and audit; withheld from production.`;
        } else {
          action = ROW_ACTIONS.EXCLUDED;
          confidence = CONFIDENCE.HIGH;
          reason = `Individually plausible, but the feature is excluded as unresolved (${reasonSummary}). Preserved in raw source and audit.`;
        }
      } else if (row.swapped) {
        action = ROW_ACTIONS.SWAPPED;
        confidence = CONFIDENCE.DETERMINISTIC;
        reason = 'Stored as [latitude, longitude]; deterministically swapped to GeoJSON [longitude, latitude] within Israel bounds.';
      } else {
        action = ROW_ACTIONS.PRESERVED;
        confidence = CONFIDENCE.DETERMINISTIC;
        reason = result.duplicateOf
          ? `Preserved unchanged. Feature duplicates the geometry of ${result.duplicateOf}; restored as an operationally distinct zone.`
          : 'Preserved unchanged.';
      }

      const record = {
        sourceFeatureId: result.id,
        sourceFeatureName: result.name,
        originalCoordinateIndex: row.index,
        originalRawCoordinate: row.originalRaw,
        normalizedCoordinate: row.normalized,
        action,
        reason,
        confidence,
        productionFeatureId,
        sourceLine: 2,
        sourceCharOffset: offsetFor(row.originalRaw),
        originalRow: true,
      };
      records.push(record);
      featureRows.push(record);
    });

    if (result.ringWasClosed && result.rowTrace.length > 0) {
      const firstRow = result.rowTrace.find((row) => row.valid);
      derivedRecords.push({
        sourceFeatureId: result.id,
        sourceFeatureName: result.name,
        originalCoordinateIndex: null,
        originalRawCoordinate: null,
        normalizedCoordinate: firstRow ? firstRow.normalized : null,
        action: ROW_ACTIONS.POLYGON_CLOSED,
        reason: 'Closing point appended to close the ring for runtime geometry. Not an original source row; excluded from the primary coordinate index.',
        confidence: CONFIDENCE.DETERMINISTIC,
        productionFeatureId,
        sourceLine: 2,
        sourceCharOffset: null,
        originalRow: false,
      });
    }

    const ringClosedInSource = (() => {
      const rows = result.rowTrace.filter((row) => row.valid);
      if (rows.length < 2) return false;
      return coordinateKey(rows[0].normalized) === coordinateKey(rows[rows.length - 1].normalized);
    })();

    const featureSummary = {
      sourceFeatureId: result.id,
      sourceFeatureName: result.name,
      sourceZoneType: entry.sourceZoneType,
      classification,
      restoredToProduction: included,
      productionFeatureId,
      duplicateOf: result.duplicateOf,
      originalCoordinateCount: result.rowTrace.length,
      ringClosedInSource,
      ringClosedForRuntime: result.ringWasClosed,
      issues: result.reasons.map((reason) => ({ code: reason.code, problem: reason.problem })),
      coordinateCorrections: result.corrections.filter((correction) => correction.type !== 'normalized_zone_type'),
    };
    features.push(featureSummary);

    if (!included) {
      const explanation = describeUnresolved(result);
      const ambiguousCoordinates = featureRows
        .filter((row) => row.action === ROW_ACTIONS.UNRESOLVED)
        .map((row) => ({
          originalCoordinateIndex: row.originalCoordinateIndex,
          originalRawCoordinate: row.originalRawCoordinate,
          normalizedCoordinate: row.normalizedCoordinate,
        }));
      unresolved.push({
        id: result.id,
        name: result.name,
        ...explanation,
        ambiguousCoordinates,
      });
    }
  }

  return { records, derivedRecords, features, unresolved };
}

function validateDataset(data, sourceCorrections = [], rawText = null) {
  if (!data || data.type !== 'FeatureCollection' || !Array.isArray(data.features)) {
    throw new Error('Source must be a GeoJSON FeatureCollection with a features array.');
  }
  const context = { seenIds: new Map(), seenGeometries: new Map(), featureNumber: 0 };
  const productionFeatures = [];
  const correctedFeatures = [];
  const excludedFeatures = [];
  const duplicateGeometries = [];
  const perFeature = [];

  data.features.forEach((feature, index) => {
    context.featureNumber = index + 1;
    const sourceZoneType = feature?.properties?.zoneType ?? null;
    const result = normalizeFeature(feature, context);
    const included = result.valid;

    if (result.corrections.length > 0) correctedFeatures.push({ id: result.id, name: result.name, corrections: result.corrections });
    if (result.duplicateOf) duplicateGeometries.push({ id: result.id, name: result.name, duplicateOf: result.duplicateOf, restoredToProduction: included });
    if (included) productionFeatures.push(result.feature);
    else excludedFeatures.push({ id: result.id, name: result.name, reasons: result.reasons });

    const hasGeometryRepair = result.corrections.some((correction) => correction.type === 'closed_polygon_ring'
      || correction.type === 'swapped_reversed_coordinate'
      || (correction.type === 'converted_numeric_string' && correction.property !== 'maxAltitude'));
    let classification;
    if (!included) classification = 'UNRESOLVED_SOURCE_CORRUPTION';
    else if (result.duplicateOf) classification = 'DUPLICATE_OF_EXISTING_FEATURE';
    else if (hasGeometryRepair) classification = 'RESTORED_WITH_DETERMINISTIC_REPAIR';
    else classification = 'RESTORED_UNCHANGED';

    perFeature.push({ result, included, classification, sourceZoneType });
  });

  const countsByZoneType = { LLD: 0, LLR: 0, LLP: 0, LLU: 0 };
  productionFeatures.forEach((feature) => { countsByZoneType[feature.properties.zoneType] += 1; });

  const reconciliationDetail = buildReconciliation(perFeature, rawText);
  const originalCoordinateRows = data.features.reduce((sum, feature) => {
    const ring = feature?.geometry?.coordinates?.[0];
    return sum + (Array.isArray(ring) ? ring.length : 0);
  }, 0);

  const reconciliation = {
    schemaVersion: 1,
    sourceFile: 'data/airspace/raw/airspace-zones.source.txt',
    coordinateOrder: '[longitude, latitude]',
    totals: {
      sourceFeatures: data.features.length,
      originalCoordinateRows,
      reconciledRows: reconciliationDetail.records.length,
      derivedRows: reconciliationDetail.derivedRecords.length,
      productionFeatures: productionFeatures.length,
      excludedFeatures: excludedFeatures.length,
    },
    features: reconciliationDetail.features,
    unresolved: reconciliationDetail.unresolved,
    records: reconciliationDetail.records,
    derivedRecords: reconciliationDetail.derivedRecords,
  };

  return {
    production: { type: 'FeatureCollection', features: productionFeatures },
    report: {
      schemaVersion: 1,
      sourceCorrections,
      configuration: { expectedBounds: ISRAEL_BOUNDS, maximumConsecutiveJumpKm: MAX_JUMP_KM },
      summary: {
        sourceFeatures: data.features.length,
        validFeatures: productionFeatures.length,
        excludedFeatures: excludedFeatures.length,
        countsByZoneType,
      },
      duplicateGeometries,
      correctedFeatures,
      excludedFeatureDetails: excludedFeatures,
    },
    reconciliation,
  };
}

function renderReport(report) {
  const lines = [
    '# Airspace dataset validation report', '',
    `- Source features: ${report.summary.sourceFeatures}`,
    `- Valid features: ${report.summary.validFeatures}`,
    `- Excluded features: ${report.summary.excludedFeatures}`,
    `- Valid categories: LLD ${report.summary.countsByZoneType.LLD}, LLR ${report.summary.countsByZoneType.LLR}, LLP ${report.summary.countsByZoneType.LLP}, LLU ${report.summary.countsByZoneType.LLU}`,
    `- Expected bounds: longitude ${ISRAEL_BOUNDS.minLongitude}–${ISRAEL_BOUNDS.maxLongitude}, latitude ${ISRAEL_BOUNDS.minLatitude}–${ISRAEL_BOUNDS.maxLatitude}`,
    `- Maximum consecutive-coordinate jump: ${MAX_JUMP_KM} km`, '',
    '## Source parse corrections', '',
  ];
  if (report.sourceCorrections.length === 0) lines.push('- None.');
  report.sourceCorrections.forEach((correction) => lines.push(`- ${correction.type}: ${correction.detail}`));
  lines.push('', '## Duplicate geometry (preserved, not collapsed)', '');
  if (report.duplicateGeometries.length === 0) lines.push('- None.');
  report.duplicateGeometries.forEach((entry) => {
    lines.push(`- ${entry.id ?? '(missing id)'} (${entry.name ?? 'missing name'}): geometry identical to ${entry.duplicateOf}; restored to production: ${entry.restoredToProduction ? 'yes' : 'no'}.`);
  });
  lines.push('', '## Automatically corrected features', '');
  if (report.correctedFeatures.length === 0) lines.push('- None.');
  report.correctedFeatures.forEach((feature) => {
    lines.push(`- ${feature.id ?? '(missing id)'} (${feature.name ?? 'missing name'}): ${feature.corrections.map((item) => item.type).join(', ')}`);
  });
  lines.push('', '## Excluded features', '');
  if (report.excludedFeatureDetails.length === 0) lines.push('- None.');
  report.excludedFeatureDetails.forEach((feature) => {
    lines.push(`- ${feature.id ?? '(missing id)'} (${feature.name ?? 'missing name'}): ${feature.reasons.map((reason) => `${reason.code} — ${reason.problem}`).join('; ')}`);
  });
  return `${lines.join('\n')}\n`;
}

function renderReconciliation(reconciliation) {
  const lines = [
    '# Airspace coordinate-level reconciliation report', '',
    `- Source features: ${reconciliation.totals.sourceFeatures}`,
    `- Original coordinate rows: ${reconciliation.totals.originalCoordinateRows}`,
    `- Reconciled rows (primary index): ${reconciliation.totals.reconciledRows}`,
    `- Derived rows (appended ring closures): ${reconciliation.totals.derivedRows}`,
    `- Production features: ${reconciliation.totals.productionFeatures}`,
    `- Excluded features: ${reconciliation.totals.excludedFeatures}`,
    '',
    `Every original coordinate row is accounted for: reconciled rows (${reconciliation.totals.reconciledRows}) === original coordinate rows (${reconciliation.totals.originalCoordinateRows}).`,
    '',
    '## Per-feature outcome', '',
    '| Feature | Name | Source type | Original rows | Ring closed in source | Classification | Restored |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  reconciliation.features.forEach((feature) => {
    lines.push(`| ${feature.sourceFeatureId} | ${feature.sourceFeatureName} | ${feature.sourceZoneType} | ${feature.originalCoordinateCount} | ${feature.ringClosedInSource ? 'yes' : 'no'} | ${feature.classification} | ${feature.restoredToProduction ? 'yes' : 'no'} |`);
  });

  lines.push('', '## Coordinate changes (original → normalized)', '');
  const changed = reconciliation.records.filter((record) => record.action === 'swapped');
  if (changed.length === 0) lines.push('- None.');
  changed.forEach((record) => {
    lines.push(`- ${record.sourceFeatureId} index ${record.originalCoordinateIndex}: ${JSON.stringify(record.originalRawCoordinate)} → ${JSON.stringify(record.normalizedCoordinate)} (${record.action}).`);
  });

  lines.push('', '## Unresolved features', '');
  if (reconciliation.unresolved.length === 0) lines.push('- None.');
  reconciliation.unresolved.forEach((feature) => {
    lines.push('', `### ${feature.id} — ${feature.name}`, '');
    lines.push(`- Reason codes: ${feature.reasonCodes.join(', ')}`);
    lines.push(`- Ambiguous coordinate rows: ${feature.ambiguousCoordinates.map((coordinate) => coordinate.originalCoordinateIndex).join(', ') || 'none individually isolated'}`);
    feature.plausibleInterpretations.forEach((interpretation) => lines.push(`- Interpretation: ${interpretation}`));
    lines.push(`- Required authoritative information: ${feature.requiredAuthoritativeInfo}`);
  });
  return `${lines.join('\n')}\n`;
}

function writeOutputs(source, production, report, reconciliation) {
  const sourceSha256 = crypto.createHash('sha256').update(source).digest('hex');
  const metadata = {
    schemaVersion: 1,
    sourceFile: 'data/airspace/raw/airspace-zones.source.txt',
    productionFile: 'airspace-zones.json',
    validationReport: 'reports/validation-report.json',
    reconciliationReport: 'reports/reconciliation-report.json',
    sourceSha256,
    coordinateOrder: '[longitude, latitude]',
    canonicalCategories: {
      LLD: { english: 'danger area', hebrew: 'אזור מסוכן' },
      LLR: { english: 'restricted area', hebrew: 'אזור מוגבל' },
      LLP: { english: 'prohibited area', hebrew: 'אזור אסור' },
      LLU: { english: null, hebrew: null },
    },
    summary: report.summary,
    reconciliation: {
      originalCoordinateRows: reconciliation.totals.originalCoordinateRows,
      reconciledRows: reconciliation.totals.reconciledRows,
    },
  };
  fs.writeFileSync(OUTPUT_PATH, `${JSON.stringify(production, null, 2)}\n`);
  fs.writeFileSync(REPORT_JSON_PATH, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(REPORT_MD_PATH, renderReport(report));
  fs.writeFileSync(RECONCILIATION_JSON_PATH, `${JSON.stringify(reconciliation, null, 2)}\n`);
  fs.writeFileSync(RECONCILIATION_MD_PATH, renderReconciliation(reconciliation));
  fs.writeFileSync(METADATA_PATH, `${JSON.stringify(metadata, null, 2)}\n`);
}

function main() {
  const source = fs.readFileSync(RAW_PATH, 'utf8');
  const { data, corrections } = parseSource(source);
  const { production, report, reconciliation } = validateDataset(data, corrections, source);
  if (reconciliation.totals.reconciledRows !== reconciliation.totals.originalCoordinateRows) {
    throw new Error(`Reconciliation lost rows: ${reconciliation.totals.reconciledRows} reconciled vs ${reconciliation.totals.originalCoordinateRows} original.`);
  }
  writeOutputs(source, production, report, reconciliation);
  process.stdout.write(`Airspace validation passed: ${report.summary.validFeatures}/${report.summary.sourceFeatures} valid; ${report.summary.excludedFeatures} excluded.\n`);
  process.stdout.write(`Reconciliation: ${reconciliation.totals.reconciledRows}/${reconciliation.totals.originalCoordinateRows} original coordinate rows accounted for.\n`);
  process.stdout.write(`Categories: ${JSON.stringify(report.summary.countsByZoneType)}\n`);
}

if (require.main === module) main();

module.exports = {
  CATEGORY_MAP,
  ISRAEL_BOUNDS,
  MAX_JUMP_KM,
  ROW_ACTIONS,
  CONFIDENCE,
  findSelfIntersections,
  normalizeFeature,
  parseSource,
  validateDataset,
};
