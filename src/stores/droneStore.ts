/**
 * Drone store — owns the user's drones and the currently active drone.
 *
 * Persisted via zustand/middleware (persist + AsyncStorage), mirroring userStore,
 * so the fleet and the active selection survive cold starts.
 *
 * Source of truth for:
 *   - the home-screen drone card (empty vs. filled state)
 *   - whether "בדוק עכשיו" is enabled (requires an active drone)
 *
 * Starts EMPTY by design — a fresh install has no drone, which drives the
 * empty-state flow on the home screen.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Drone } from '@/types/drone';

/** Fields the user supplies when creating a drone (id/createdAt are generated). */
export type NewDroneInput = Omit<Drone, 'id' | 'createdAt'>;

function makeId(): string {
  return `drone-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

interface DroneState {
  drones: Drone[];
  activeDroneId: string | null;

  /**
   * Ephemeral (not persisted): set true right after an add so the home screen
   * can show a one-shot "נוסף בהצלחה" toast, then clear it.
   */
  justAdded: boolean;

  /** Adds a drone, makes it the active one, and returns it. */
  addDrone: (input: NewDroneInput) => Drone;
  /** Updates an existing drone's fields (no-op if the id is unknown). */
  updateDrone: (id: string, patch: Partial<NewDroneInput>) => void;
  /** Removes a drone. If it was active, falls back to another drone or null. */
  removeDrone: (id: string) => void;
  /** Sets the active drone (ignored if the id is unknown). */
  setActiveDrone: (id: string) => void;
  clearJustAdded: () => void;
}

export const useDroneStore = create<DroneState>()(
  persist(
    (set) => ({
      drones: [],
      activeDroneId: null,
      justAdded: false,

      addDrone: (input) => {
        const drone: Drone = {
          ...input,
          id: makeId(),
          createdAt: new Date().toISOString(),
        };
        set((state) => ({
          drones: [...state.drones, drone],
          // The FIRST drone becomes primary automatically; once a primary exists,
          // adding more never changes it.
          activeDroneId: state.activeDroneId ?? drone.id,
          justAdded: true,
        }));
        return drone;
      },

      updateDrone: (id, patch) =>
        set((state) => ({
          drones: state.drones.map((d) =>
            d.id === id ? { ...d, ...patch } : d,
          ),
        })),

      removeDrone: (id) =>
        set((state) => {
          const drones = state.drones.filter((d) => d.id !== id);
          // If the removed drone was active, fall back to the first remaining
          // drone, or null when the fleet is now empty (→ home empty-state).
          const activeDroneId =
            state.activeDroneId === id
              ? (drones[0]?.id ?? null)
              : state.activeDroneId;
          return { drones, activeDroneId };
        }),

      setActiveDrone: (id) =>
        set((state) =>
          state.drones.some((d) => d.id === id) ? { activeDroneId: id } : {},
        ),

      clearJustAdded: () => set({ justAdded: false }),
    }),
    {
      name: '@above_drones',
      storage: createJSONStorage(() => AsyncStorage),
      // Persist only the fleet + selection — never the ephemeral toast flag.
      partialize: (state) => ({
        drones: state.drones,
        activeDroneId: state.activeDroneId,
      }),
    },
  ),
);

/** Hook selector for the active drone (null when none). */
export function useActiveDrone(): Drone | null {
  return useDroneStore((s) => s.drones.find((d) => d.id === s.activeDroneId) ?? null);
}
