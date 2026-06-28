import type { AirspaceFeature, AirspaceZoneType } from '@/data/airspace/airspace.types';
import { createDefaultVisibleZoneTypes } from '@/domain/airspace';

export type AirspaceVisualState = {
  visibleZoneTypes: Set<AirspaceZoneType>;
  selectedZone: AirspaceFeature | null;
  layerControlOpen: boolean;
};

export type AirspaceVisualAction =
  | { type: 'open-layer-control' }
  | { type: 'close-layer-control' }
  | { type: 'toggle-zone-type'; zoneType: AirspaceZoneType }
  | { type: 'select-zone'; feature: AirspaceFeature }
  | { type: 'close-zone-details' };

export function createInitialAirspaceVisualState(): AirspaceVisualState {
  return {
    visibleZoneTypes: createDefaultVisibleZoneTypes(),
    selectedZone: null,
    layerControlOpen: false,
  };
}

export function reduceAirspaceVisualState(
  state: AirspaceVisualState,
  action: AirspaceVisualAction,
): AirspaceVisualState {
  switch (action.type) {
    case 'open-layer-control':
      return { ...state, layerControlOpen: true };
    case 'close-layer-control':
      return { ...state, layerControlOpen: false };
    case 'toggle-zone-type': {
      const visibleZoneTypes = new Set(state.visibleZoneTypes);
      if (visibleZoneTypes.has(action.zoneType)) visibleZoneTypes.delete(action.zoneType);
      else visibleZoneTypes.add(action.zoneType);
      return { ...state, visibleZoneTypes };
    }
    case 'select-zone':
      return { ...state, selectedZone: action.feature, layerControlOpen: false };
    case 'close-zone-details':
      return { ...state, selectedZone: null };
    default:
      return state;
  }
}
