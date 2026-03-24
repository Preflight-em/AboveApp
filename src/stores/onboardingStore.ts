/**
 * Onboarding state — persisted via AsyncStorage.
 *
 * hasSeenOnboarding is stored across cold starts so the overlay only ever
 * shows on the very first install (not on every restart).
 * hasCompletedFirstCheck is also persisted so first-use nudges disappear
 * permanently after the first check.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

interface OnboardingState {
  hasSeenOnboarding: boolean;
  hasCompletedFirstCheck: boolean;
  markOnboardingSeen:      () => void;
  markFirstCheckComplete:  () => void;
}

export const useOnboardingStore = create<OnboardingState>()(
  persist(
    (set) => ({
      hasSeenOnboarding:      false,
      hasCompletedFirstCheck: false,
      markOnboardingSeen:     () => set({ hasSeenOnboarding: true }),
      markFirstCheckComplete: () => set({ hasCompletedFirstCheck: true }),
    }),
    {
      name: '@above_onboarding',
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);
