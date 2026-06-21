/**
 * Root layout — font loading + Stack navigator + user bootstrap.
 *
 * No Context providers needed: state lives in Zustand stores.
 *
 * TODO: Replace the bootstrap below with a Supabase auth listener:
 *   supabase.auth.onAuthStateChange((_event, session) => {
 *     if (session?.user) setUser({ id: session.user.id, ... });
 *   })
 *   When that is done, remove the bootstrap effect entirely.
 */
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts,
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import api from '@/services/api';
import { useUserStore } from '@/stores/userStore';
import { getStableDeviceId } from '@/utils/deviceId';

// Keep the splash screen visible until fonts + user bootstrap are ready.
SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const setUser    = useUserStore((s) => s.setUser);
  const setLoading = useUserStore((s) => s.setLoading);

  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
    SpaceMono_400Regular,
    SpaceMono_700Bold,
  });

  // Hide splash once fonts are ready (success or error — don't block forever).
  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  useEffect(() => {
    // Bootstrap — register (or retrieve) the user via a stable device ID.
    // The device ID is persisted in AsyncStorage on first launch and reused
    // on every subsequent cold start, so the same user record is returned
    // each time. The backend is expected to implement an idempotent upsert.
    // If the API is not yet configured, api.post returns { data: null } safely
    // and the user remains null — screens that require auth will skip their
    // data fetches gracefully.
    getStableDeviceId().then((deviceId) =>
      api.post<{ id: string; firstName?: string; lastName?: string; name: string; email: string; licenseType: string; droneModel: string }>(
        '/users/register',
        { deviceId },
      ),
    ).then((res) => {
      if (res.data) {
        setUser({
          id:          res.data.id,
          firstName:   res.data.firstName   ?? '',
          lastName:    res.data.lastName    ?? '',
          name:        res.data.name        ?? 'Above User',
          email:       res.data.email       ?? '',
          licenseType: res.data.licenseType ?? '',
          droneModel:  res.data.droneModel  ?? '',
        });
      }
    }).catch((err) => {
      console.warn('[Bootstrap] User registration failed:', err);
    }).finally(() => {
      setLoading(false);
    });
  }, []); // run once on app launch

  // Don't render the navigator until fonts are ready.
  // fontError is allowed through so the app doesn't hang if a font fails to load.
  if (!fontsLoaded && !fontError) return null;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="login"          options={{ animation: 'fade' }} />
      <Stack.Screen name="flight/analysis" options={{ animation: 'fade' }} />
      <Stack.Screen name="flight/summary" options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="flight/[id]"    options={{ animation: 'slide_from_right' }} />
      <Stack.Screen name="notam/index"    options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="drone/new"      options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="drone/manage"   options={{ animation: 'slide_from_right' }} />
    </Stack>
  );
}
