/**
 * User store — replaces old UserContext.
 *
 * Persisted via zustand/middleware (persist + AsyncStorage) so user profile
 * survives cold starts.
 *
 * setUser handles both the old API shape (single `name` field) and the new shape
 * (separate `firstName` / `lastName`), so the app works before and after the
 * DB migration is applied.
 *
 * TODO: Replace `setUser` direct call with a Supabase auth listener:
 *   supabase.auth.onAuthStateChange((_event, session) => { ... })
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '@/types/user';

interface UserState {
  user: User | null;
  isLoading: boolean;

  setUser:    (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  clearUser:  () => void;
}

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      user:      null,
      isLoading: false,

      setUser: (incoming) => set(() => {
        if (incoming === null) return { user: null };

        // Support old API shape (single `name`) and new shape (firstName + lastName).
        const incomingName = incoming.name?.trim() ?? '';
        const firstName =
          incoming.firstName?.trim() ||
          (incomingName && incomingName !== 'Above User' ? incomingName.split(' ')[0] : '');

        const lastName =
          incoming.lastName?.trim() ||
          (incomingName && incomingName !== 'Above User' && incomingName.includes(' ')
            ? incomingName.split(' ').slice(1).join(' ')
            : '');

        const name = [firstName, lastName].filter(Boolean).join(' ') || incomingName;

        return {
          user: {
            ...incoming,
            username: incoming.username?.trim() || incoming.username,
            firstName,
            lastName,
            name,
            licenseType:             incoming.licenseType             || '',
            droneModel:              incoming.droneModel              || '',
            droneWeightGrams:        incoming.droneWeightGrams        ?? null,
            droneRegistrationNumber: incoming.droneRegistrationNumber ?? null,
          },
        };
      }),

      setLoading: (isLoading) => set({ isLoading }),
      clearUser:  () => set({ user: null, isLoading: false }),
    }),
    {
      name:       '@above_user_v2',
      storage:    createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
