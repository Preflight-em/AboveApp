/**
 * Drone entity.
 *
 * A user may own several drones; exactly one is "active" at a time
 * (see droneStore.activeDroneId). The active drone is the one a flight check
 * runs against.
 */
export interface Drone {
  id: string;
  name: string;            // user-given nickname, e.g. "הרחפן של השבת"
  manufacturer: string;    // e.g. "DJI"
  model: string;           // e.g. "Mini 4 Pro"
  weightGrams: number;     // > 0
  registrationNumber?: string | null; // optional; required by law for >250g craft
  createdAt: string;       // ISO timestamp
}
