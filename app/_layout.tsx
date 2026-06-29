/**
 * Root layout — font loading + Stack navigator + first-run routing.
 *
 * No Context providers needed: state lives in Zustand stores.
 *
 * TODO: When Supabase Auth is wired, map the session user into userStore before
 * the first-run route guard runs.
 */
import React, { useEffect, useState } from 'react';
import { router, Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts,
  DMSans_400Regular,
  DMSans_500Medium,
  DMSans_700Bold,
} from '@expo-google-fonts/dm-sans';
import { SpaceMono_400Regular, SpaceMono_700Bold } from '@expo-google-fonts/space-mono';
import { useUserStore } from '@/stores/userStore';
import { useDroneStore } from '@/stores/droneStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import {
  getStartupDestination,
  hasCompatibleRegistrationProfile,
} from '@/utils/startupRouting';
import { SplashView } from '@/components/ui/SplashView';

// Keep the splash screen visible until fonts + persisted first-run state are ready.
SplashScreen.preventAutoHideAsync();

function usePersistedStoresHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() =>
    useUserStore.persist.hasHydrated() &&
    useDroneStore.persist.hasHydrated() &&
    useOnboardingStore.persist.hasHydrated(),
  );

  useEffect(() => {
    const check = () => {
      setHydrated(
        useUserStore.persist.hasHydrated() &&
        useDroneStore.persist.hasHydrated() &&
        useOnboardingStore.persist.hasHydrated(),
      );
    };

    check();
    const unsubUser = useUserStore.persist.onFinishHydration(check);
    const unsubDrones = useDroneStore.persist.onFinishHydration(check);
    const unsubOnboarding = useOnboardingStore.persist.onFinishHydration(check);
    return () => {
      unsubUser();
      unsubDrones();
      unsubOnboarding();
    };
  }, []);

  return hydrated;
}

function StartupRouteGuard({ ready }: { ready: boolean }) {
  const pathname = usePathname();
  const user = useUserStore((s) => s.user);
  const dronesCount = useDroneStore((s) => s.drones.length);
  const hasCompletedRegistration = useOnboardingStore((s) => s.hasCompletedRegistration);
  const markRegistrationCompleted = useOnboardingStore((s) => s.markRegistrationCompleted);

  useEffect(() => {
    if (!ready) return;
    if (!hasCompletedRegistration && hasCompatibleRegistrationProfile(user)) {
      markRegistrationCompleted();
    }
  }, [hasCompletedRegistration, markRegistrationCompleted, ready, user]);

  useEffect(() => {
    if (!ready) return;

    const destination = getStartupDestination({
      hasCompletedRegistration,
      user,
      droneCount: dronesCount,
    });

    if (destination === 'registration' && pathname !== '/onboarding/setup') {
      router.replace('/onboarding/setup');
      return;
    }

    if (destination === 'drone-setup' && pathname !== '/drone/new') {
      router.replace('/drone/new?source=setup');
      return;
    }

    if (
      destination === 'home' &&
      (pathname === '/onboarding/setup' || pathname === '/drone/new')
    ) {
      router.replace('/(tabs)');
    }
  }, [dronesCount, hasCompletedRegistration, pathname, ready, user]);

  return null;
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_500Medium,
    DMSans_700Bold,
    SpaceMono_400Regular,
    SpaceMono_700Bold,
  });
  const storesHydrated = usePersistedStoresHydrated();
  const ready = (fontsLoaded || Boolean(fontError)) && storesHydrated;

  // Hide splash once fonts + persisted first-run state are ready.
  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync();
    }
  }, [ready]);

  // While fonts + persisted stores hydrate, show a splash that matches the
  // native cold-launch splash so there is no visual gap before routing is ready.
  if (!ready) return <SplashView />;

  return (
    <>
      <StartupRouteGuard ready={ready} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding/setup" options={{ animation: 'fade' }} />
        <Stack.Screen name="login"          options={{ animation: 'fade' }} />
        <Stack.Screen name="flight/analysis" options={{ animation: 'fade' }} />
        <Stack.Screen name="flight/summary" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="flight/[id]"    options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="notam/index"    options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="drone/new"      options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="drone/manage"   options={{ animation: 'slide_from_right' }} />
      </Stack>
    </>
  );
}
