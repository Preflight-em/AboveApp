export type AirspaceZoneType = 'LLD' | 'LLR' | 'LLP' | 'LLU';

export type AirspacePosition = [longitude: number, latitude: number];

export interface AirspaceZoneProperties {
  id: string;
  name: string;
  zoneType: AirspaceZoneType;
  maxAltitude: number;
  source: string;
  notes: string | null;
}

export interface AirspacePolygonGeometry {
  type: 'Polygon';
  coordinates: AirspacePosition[][];
}

export interface AirspaceFeature {
  type: 'Feature';
  properties: AirspaceZoneProperties;
  geometry: AirspacePolygonGeometry;
}

export interface AirspaceFeatureCollection {
  type: 'FeatureCollection';
  features: AirspaceFeature[];
}
