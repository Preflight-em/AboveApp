import type { Coordinate } from '@/types/flight';
import type { EnsureLocationResult } from '@/utils/ensureLocation';

type ImmediateCheckDependencies = {
  acquireLocation: () => Promise<EnsureLocationResult>;
  setCenter: (center: Coordinate | null) => void;
  setRadius: (radius: number) => void;
  setDate: (date: Date) => void;
  setHour: (hour: number) => void;
  setCheckType: (checkType: 'immediate') => void;
  clearAnalysis: () => void;
  navigate: () => void;
  now?: () => Date;
};

/**
 * Clears any stale location before acquiring a fresh fix, then configures and
 * starts an immediate check only after a validated coordinate is available.
 */
export async function startImmediateCheck({
  acquireLocation,
  setCenter,
  setRadius,
  setDate,
  setHour,
  setCheckType,
  clearAnalysis,
  navigate,
  now = () => new Date(),
}: ImmediateCheckDependencies): Promise<EnsureLocationResult> {
  setCenter(null);
  clearAnalysis();

  const location = await acquireLocation();
  if (!location.ok) return location;

  const checkTime = now();
  setCenter(location.coordinate);
  setRadius(50);
  setDate(checkTime);
  setHour(checkTime.getHours());
  setCheckType('immediate');
  navigate();

  return location;
}
