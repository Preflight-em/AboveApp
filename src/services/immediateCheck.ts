import type { Coordinate } from '@/types/flight';

type ImmediateCheckDependencies = {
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
 * Clears any stale planned location, configures an immediate check, and routes
 * to analysis. GPS acquisition happens inside the analysis checklist.
 */
export function startImmediateCheck({
  setCenter,
  setRadius,
  setDate,
  setHour,
  setCheckType,
  clearAnalysis,
  navigate,
  now = () => new Date(),
}: ImmediateCheckDependencies): void {
  setCenter(null);
  clearAnalysis();

  const checkTime = now();
  setRadius(50);
  setDate(checkTime);
  setHour(checkTime.getHours());
  setCheckType('immediate');
  navigate();
}
