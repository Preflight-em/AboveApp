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

// DEV: mock user — replaced by real API user once backend is wired.
const DEV_USER: User = {
  id:                      'dev-mock-user',
  firstName:               'אורן',
  lastName:                '',
  name:                    'אורן',
  email:                   'oren@above.app',
  licenseType:             'recreational',
  droneModel:              'DJI Neo 2',
  droneWeightGrams:        167,
  droneRegistrationNumber: null,
};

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
      user:      DEV_USER,
      isLoading: false,

      setUser: (incoming) => set(() => {
        if (incoming === null) return { user: null };

        // Support old API shape (single `name`) and new shape (firstName + lastName).
        const firstName =
          incoming.firstName?.trim() ||
          (incoming.name && incoming.name !== 'Above User'
            ? incoming.name.split(' ')[0]
            : DEV_USER.firstName);

        const lastName =
          incoming.lastName?.trim() ??
          (incoming.name && incoming.name !== 'Above User' && incoming.name.includes(' ')
            ? incoming.name.split(' ').slice(1).join(' ')
            : DEV_USER.lastName);

        const name = [firstName, lastName].filter(Boolean).join(' ') || incoming.name || DEV_USER.name;

        return {
          user: {
            ...incoming,
            firstName,
            lastName,
            name,
            licenseType:             incoming.licenseType             || DEV_USER.licenseType,
            droneModel:              incoming.droneModel               || DEV_USER.droneModel,
            droneWeightGrams:        incoming.droneWeightGrams         ?? DEV_USER.droneWeightGrams,
            droneRegistrationNumber: incoming.droneRegistrationNumber  ?? DEV_USER.droneRegistrationNumber,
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
