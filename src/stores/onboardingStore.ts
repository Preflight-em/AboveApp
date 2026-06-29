/**
 * Onboarding state — persisted via AsyncStorage.
 *
 * hasSeenOnboarding is legacy state for the removed first-launch modal.
 * hasCompletedFirstCheck is also persisted so first-use nudges disappear
 * permanently after the first check.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface OnboardingState {
  hasSeenOnboarding: boolean;
  hasCompletedFirstCheck: boolean;
  hasCompletedRegistration: boolean;
  hasCompletedHomeGuidedTour: boolean;
  markOnboardingSeen:          () => void;
  markFirstCheckComplete:      () => void;
  markRegistrationCompleted:   () => void;
  markHomeGuidedTourComplete:  () => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      hasSeenOnboarding:      false,
      hasCompletedFirstCheck: false,
      hasCompletedRegistration: false,
      hasCompletedHomeGuidedTour: false,
      markOnboardingSeen:         () => set({ hasSeenOnboarding: true }),
      markFirstCheckComplete:     () => set({ hasCompletedFirstCheck: true }),
      markRegistrationCompleted:  () => set({ hasCompletedRegistration: true }),
      markHomeGuidedTourComplete: () => set({ hasCompletedHomeGuidedTour: true }),
    }),
    {
      name: '@above_onboarding',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
