import type { AirspaceFeature, AirspaceZoneType } from '@/data/airspace/airspace.types';

type Props = {
  visibleZoneTypes: ReadonlySet<AirspaceZoneType>;
  onZonePress: (feature: AirspaceFeature) => void;
  selectedZoneId?: string | null;
};

export function AirspaceLayers(_props: Props) {
  return null;
}
