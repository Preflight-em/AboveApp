/**
 * Home drone state — single derivation of what the home card should show.
 *
 * The home screen NEVER owns drone state: it derives everything from the
 * droneStore fleet (drones + activeDroneId), which is the one source of truth.
 * This keeps the home card, the "בדוק עכשיו" gate, and the no-drone / no-primary
 * CTAs perfectly consistent with whatever the profile drone-management screens
 * write to the store.
 */
import type { Drone } from '@/types/drone';

/** Where drone management lives — reached from both home CTAs and the profile. */
export const DRONE_ADD_ROUTE = '/drone/new';
export const DRONE_MANAGE_ROUTE = '/drone/manage';

export type HomeDroneStatus = 'no-drones' | 'no-primary' | 'ready';

export interface HomeDroneState {
  status: HomeDroneStatus;
  /** The primary/default drone — non-null only when status === 'ready'. */
  activeDrone: Drone | null;
  /** Whether "בדוק עכשיו" may start a check (requires a primary drone). */
  canCheck: boolean;
}

/**
 * Maps the raw store state to the home card state.
 *   - no fleet            → 'no-drones'  (add a drone)
 *   - fleet, no primary   → 'no-primary' (choose a primary)
 *   - primary resolved    → 'ready'      (show it, allow check)
 */
export function selectHomeDroneState(
  drones: Drone[],
  activeDroneId: string | null,
): HomeDroneState {
  if (drones.length === 0) {
    return { status: 'no-drones', activeDrone: null, canCheck: false };
  }
  const activeDrone = drones.find((d) => d.id === activeDroneId) ?? null;
  if (!activeDrone) {
    return { status: 'no-primary', activeDrone: null, canCheck: false };
  }
  return { status: 'ready', activeDrone, canCheck: true };
}

export interface HomeDroneCta {
  label: string;
  title: string;
  subtitle: string;
  route: string;
}

/**
 * The call-to-action the home card should render for a non-ready state.
 * Returns null when a primary drone exists (no CTA needed).
 */
export function homeDroneCta(status: HomeDroneStatus): HomeDroneCta | null {
  switch (status) {
    case 'no-drones':
      return {
        title: 'לא נוסף רחפן',
        subtitle: 'הוסף רחפן בפרופיל כדי להתחיל בדיקות טיסה',
        label: 'הוספת רחפן',
        route: DRONE_ADD_ROUTE,
      };
    case 'no-primary':
      return {
        title: 'לא נבחר רחפן ראשי',
        subtitle: 'בחר רחפן ראשי בפרופיל כדי להתחיל בדיקה',
        label: 'בחירת רחפן ראשי',
        route: DRONE_MANAGE_ROUTE,
      };
    default:
      return null;
  }
}
