/**
 * User store — replaces old UserContext.
 *
 * Old context held: user, isLoading, setUser
 * Stored via: AsyncStorage with key '@above_user'
 * Auto-registered: against Express POST /users/register
 *
 * Migration notes:
 * - The `user` and `isLoading` state is a direct replacement.
 * - Auto-registration logic (old: fetchApi '/users/register') will move to a
 *   Supabase Auth flow. For now the store registers via deviceId on launch.
 * - Persisted via zustand/middleware (persist + AsyncStorage) so user profile
 *   survives cold starts.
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

  // Actions
  setUser: (user: User | null) => void;
  setLoading: (loading: boolean) => void;
  clearUser: () => void;
}

export const useUserStore = create<UserState>()(
  persist(
    (set) => ({
      user: null,
      isLoading: true,

      setUser: (user) => set({ user }),
      setLoading: (isLoading) => set({ isLoading }),
      clearUser: () => set({ user: null, isLoading: false }),
    }),
    {
      name: '@above_user',
      storage: createJSONStorage(() => AsyncStorage),
      // Only persist the user object — isLoading is always derived at runtime
      partialize: (state) => ({ user: state.user }),
    },
  ),
);
