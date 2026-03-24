/**
 * TODO: Replace placeholder with live Mapbox marker/circle overlays once
 * @rnmapbox/maps is configured. On web, use react-map-gl Source + Layer.
 *
 * This component intentionally renders nothing until the map library is wired up.
 */
import React from 'react';
import api from '@/services/api';

interface Zone {
  lat: number;
  lon: number;
  name: string;
  zoneType: string;
  color: string;
  maxAltitude: number;
  requiresPermit: boolean;
}

interface Props {
  visible: boolean;
  onZonePress?: (z: Zone) => void;
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function PermittedZonesOverlay(_props: Props) {
  // Stub: renders nothing. Zones will be fetched via api.get('/airspace/permitted-zones')
  // and rendered as Mapbox overlays once the map library is integrated.
  return null;
}
