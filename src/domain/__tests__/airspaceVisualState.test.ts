import fs from 'fs';
import path from 'path';
import { AIRSPACE_CATEGORY_CONFIG, AIRSPACE_DATA } from '@/domain/airspace';
import {
  createInitialAirspaceVisualState,
  reduceAirspaceVisualState,
} from '@/domain/airspaceVisualState';

test('layer visibility survives zone selection and closing details without camera state', () => {
  const cameraState = Object.freeze({ latitude: 31.7683, longitude: 35.2137, zoom: 12 });
  const feature = AIRSPACE_DATA.features[0];
  let state = createInitialAirspaceVisualState();

  state = reduceAirspaceVisualState(state, { type: 'toggle-zone-type', zoneType: 'LLU' });
  expect(state.visibleZoneTypes.has('LLU')).toBe(false);

  state = reduceAirspaceVisualState(state, { type: 'select-zone', feature });
  expect(state.selectedZone).toBe(feature);
  expect(state.visibleZoneTypes.has('LLU')).toBe(false);

  state = reduceAirspaceVisualState(state, { type: 'close-zone-details' });
  expect(state.selectedZone).toBeNull();
  expect(state.visibleZoneTypes.has('LLU')).toBe(false);
  expect(state).not.toHaveProperty('camera');
  expect(cameraState).toEqual({ latitude: 31.7683, longitude: 35.2137, zoom: 12 });
});

test('closing and reopening layer control preserves selections', () => {
  let state = createInitialAirspaceVisualState();
  state = reduceAirspaceVisualState(state, { type: 'toggle-zone-type', zoneType: 'LLD' });
  state = reduceAirspaceVisualState(state, { type: 'close-layer-control' });
  state = reduceAirspaceVisualState(state, { type: 'open-layer-control' });

  expect(state.layerControlOpen).toBe(true);
  expect(state.visibleZoneTypes.has('LLD')).toBe(false);
});

test('map components source category labels only from centralized configuration', () => {
  const root = path.resolve(__dirname, '../..');
  const componentFiles = [
    'components/map/AirspaceLayers.tsx',
    'components/map/AirspaceLayerControl.tsx',
    'components/map/AirspaceZoneDetails.tsx',
    'components/map/ZoneLegend.tsx',
  ];
  const categoryLabels = Object.values(AIRSPACE_CATEGORY_CONFIG).map(({ label }) => label);

  for (const relativePath of componentFiles) {
    const source = fs.readFileSync(path.join(root, relativePath), 'utf8');
    for (const label of categoryLabels) expect(source).not.toContain(label);
  }
});

test('central display ordering is RTL-safe strongest-first UI ordering', () => {
  expect(Object.entries(AIRSPACE_CATEGORY_CONFIG)
    .sort(([, left], [, right]) => right.priority - left.priority)
    .map(([zoneType]) => zoneType))
    .toEqual(['LLP', 'LLR', 'LLD', 'LLU']);
});
