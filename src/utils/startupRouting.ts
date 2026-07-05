import type { User } from '@/types/user';

export type StartupDestination = 'registration' | 'drone-setup' | 'home';

export interface StartupRouteInput {
  hasCompletedRegistration: boolean;
  user: User | null;
  droneCount: number;
}

export function hasCompatibleRegistrationProfile(user: User | null): boolean {
  if (!user) return false;
  return Boolean(
    user.id?.trim() &&
    user.firstName?.trim() &&
    user.lastName?.trim() &&
    user.email?.trim() &&
    user.licenseType?.trim(),
  );
}

export function isRegistrationComplete(input: Pick<StartupRouteInput, 'hasCompletedRegistration' | 'user'>): boolean {
  // The flag is persisted for explicit completion, but route safety still
  // depends on usable local profile data. Legacy compatible profiles pass even
  // before the new flag exists.
  return hasCompatibleRegistrationProfile(input.user);
}

export function getStartupDestination(input: StartupRouteInput): StartupDestination {
  if (!isRegistrationComplete(input)) return 'registration';
  if (input.droneCount <= 0) return 'drone-setup';
  return 'home';
}

// Routes the startup guard steers between. Compared against `usePathname()`,
// which strips query params — so `/drone/new?id=…` and `/drone/new?source=setup`
// both arrive here as `ADD_DRONE_ROUTE`.
export const ONBOARDING_SETUP_ROUTE = '/onboarding/setup';
export const ADD_DRONE_ROUTE = '/drone/new';
export const HOME_ROUTE = '/(tabs)';

export interface StartupRedirectInput {
  destination: StartupDestination;
  /** Current route, without query params (as returned by `usePathname()`). */
  pathname: string;
}

/**
 * Decides the single forced redirect the startup guard should perform for the
 * current route, or `null` when the user may stay where they are.
 *
 * This guard only steers the onboarding/startup flow. Once the user is fully
 * set up (`destination === 'home'`) it NEVER pulls them off an intentional
 * route such as Add/Edit Drone (`/drone/new`); it only rescues them from the
 * onboarding setup screen if they somehow land back on it. The protective
 * redirects (missing registration, no drone yet) keep running so the multi-step
 * onboarding chain still advances, but they never fire once setup is complete.
 */
export function resolveStartupRedirect(input: StartupRedirectInput): string | null {
  const { destination, pathname } = input;

  if (destination === 'registration') {
    return pathname === ONBOARDING_SETUP_ROUTE ? null : ONBOARDING_SETUP_ROUTE;
  }

  if (destination === 'drone-setup') {
    return pathname === ADD_DRONE_ROUTE ? null : `${ADD_DRONE_ROUTE}?source=setup`;
  }

  // destination === 'home': only rescue users stranded on the setup screen.
  // Intentional navigation (drone screens, profile, flight, history) is allowed.
  return pathname === ONBOARDING_SETUP_ROUTE ? HOME_ROUTE : null;
}

export function shouldStartHomeGuidedTour(input: {
  destination: StartupDestination;
  hasCompletedHomeGuidedTour: boolean;
}): boolean {
  return input.destination === 'home' && !input.hasCompletedHomeGuidedTour;
}
