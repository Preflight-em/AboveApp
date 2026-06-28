import React from 'react';
import { Polygon, type PolygonPressEvent } from 'react-native-maps';
import type { AirspaceFeature, AirspaceZoneType } from '@/data/airspace/airspace.types';
import {
  getAirspaceCategoryDisplay,
  getRenderableAirspaceFeatures,
  toMapRings,
  UNKNOWN_AIRSPACE_DISPLAY,
} from '@/domain/airspace';

type Props = {
  visibleZoneTypes: ReadonlySet<AirspaceZoneType>;
  onZonePress: (feature: AirspaceFeature) => void;
  selectedZoneId?: string | null;
};

export function AirspaceLayers({
  visibleZoneTypes,
  onZonePress,
  selectedZoneId,
}: Props) {
  const features = getRenderableAirspaceFeatures(visibleZoneTypes);

  // react-native-maps uses both zIndex and child order differently across native
  // renderers. Helpers therefore sort weak-to-strong, and zIndex repeats the
  // explicit safety priority so LLP is consistently painted above other zones.
  return (
    <>
      {features.map((feature) => {
        const rings = toMapRings(feature);
        const [coordinates, ...holes] = rings;
        if (!coordinates || coordinates.length < 3) return null;

        const display = getAirspaceCategoryDisplay(feature.properties.zoneType)
          ?? UNKNOWN_AIRSPACE_DISPLAY;
        const selected = feature.properties.id === selectedZoneId;

        return (
          <Polygon
            key={feature.properties.id}
            coordinates={coordinates}
            holes={holes.length > 0 ? holes : undefined}
            fillColor={display.fillColor}
            strokeColor={display.strokeColor}
            strokeWidth={selected ? 4 : 2}
            zIndex={display.priority}
            tappable
            onPress={(event: PolygonPressEvent) => {
              event.stopPropagation?.();
              onZonePress(feature);
            }}
          />
        );
      })}
    </>
  );
}
