/**
 * Flight store — planning area (center + radius) replaces the old polygon.
 *
 * Area selection state:
 *   center: one confirmed Coordinate, or null before the user picks a point
 *   radius: circle radius in meters (default 50, range 50–500 step 50)
 *
 * These replace the old polygon: Coordinate[], addPoint, removeLastPoint,
 * setPolygon, and clearPolygon which are entirely removed.
 */
import { create } from 'zustand';
import type { Coordinate, FlightCheckResult, LastCheckedLocation } from '@/types/flight';

const DEFAULT_RADIUS = 50;

export type FlightCheckType = 'immediate' | 'planned';

interface FlightState {
  // ── Planning ──────────────────────────────────────────────────────────────
  center: Coordinate | null;
  radius: number;           // meters, 50–500 step 50
  selectedDate: Date | null;
  selectedHour: number | null;
  checkType: FlightCheckType | null;

  // ── Analysis result ───────────────────────────────────────────────────────
  currentAnalysis: FlightCheckResult | null;
  lastCheckedLocation: LastCheckedLocation | null;

  // ── Planning actions ──────────────────────────────────────────────────────
  setCenter: (center: Coordinate | null) => void;
  setRadius: (radius: number) => void;
  /** Clears the confirmed center and resets radius to default. */
  clearArea: () => void;
  setDate: (date: Date) => void;
  setHour: (hour: number) => void;
  setCheckType: (checkType: FlightCheckType) => void;

  // ── Analysis actions ──────────────────────────────────────────────────────
  setCurrentAnalysis: (analysis: FlightCheckResult | null) => void;
  clearAnalysis: () => void;
  setLastCheckedLocation: (location: LastCheckedLocation | null) => void;
}

export const useFlightStore = create<FlightState>((set) => ({
  // Initial state — date/hour left null so consumers derive a fresh "now" on first use
  center: null,
  radius: DEFAULT_RADIUS,
  selectedDate: null,
  selectedHour: null,
  checkType: null,
  currentAnalysis: null,
  lastCheckedLocation: null,

  setCenter: (center) => set({ center }),
  setRadius: (radius) => set({ radius }),
  clearArea: () => set({ center: null, radius: DEFAULT_RADIUS }),

  setDate: (selectedDate) => set({ selectedDate }),
  setHour: (selectedHour) => set({ selectedHour }),
  setCheckType: (checkType) => set({ checkType }),

  setCurrentAnalysis: (currentAnalysis) => set({ currentAnalysis }),
  clearAnalysis: () => set({ currentAnalysis: null }),
  setLastCheckedLocation: (lastCheckedLocation) => set({ lastCheckedLocation }),
}));
