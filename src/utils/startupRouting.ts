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

export function shouldStartHomeGuidedTour(input: {
  destination: StartupDestination;
  hasCompletedHomeGuidedTour: boolean;
}): boolean {
  return input.destination === 'home' && !input.hasCompletedHomeGuidedTour;
}
