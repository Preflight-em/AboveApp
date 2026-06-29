/**
 * Analysis screen — a resilient, RTL Hebrew checklist of the REAL operations the
 * app runs to evaluate a flight, driven by services/analysisFlow.ts.
 *
 * Guarantees:
 *   - A back control is always present and interactive (header + Android back),
 *     during location work, city resolution, weather/airspace loading, and on a
 *     recoverable error. Pressing back cancels the run: stale async callbacks are
 *     ignored, no Summary navigation happens, and no check is created.
 *   - No infinite spinner: every async step is bounded (ensureLocation's 12s,
 *     weather/airspace/geocode timeouts). A missing critical location ends in a
 *     recoverable error state with retry / open-settings / home — never a hang.
 *   - City-name resolution is non-critical metadata: a failed lookup degrades to
 *     a warning and never blocks the safety verdict or Summary navigation.
 *
 * All thresholds and the result shape are unchanged — see analysisFlow.ts.
 */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  BackHandler,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import api from '@/services/api';
import {
  ANALYSIS_CHECKLIST_MIN_VISIBLE_MS,
  ANALYSIS_CHECKLIST_STEP_COUNT,
  ANALYSIS_CHECKLIST_STEP_INTERVAL_MS,
  buildAnalysisChecklist,
  remainingChecklistDelayMs,
  type AnalysisChecklistStep,
  type AnalysisChecklistStepState,
} from '@/services/analysisChecklist';
import {
  initialStages,
  runFlightAnalysis,
  type ChecklistStage,
} from '@/services/analysisFlow';
import { resolveLocationLabel } from '@/utils/resolveLocationLabel';
import { withTimeout } from '@/utils/withTimeout';
import { ensureLocation, type LocationFailureKind } from '@/utils/ensureLocation';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import { getLicenseAltitudeLimit } from '@/utils/license';
import { buildLastCheckedLocation } from '@/utils/lastCheckedLocation';
import type { Coordinate, FlightCheckResult } from '@/types/flight';
import type { WeatherResponse } from '@/types/weather';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;
const API_TIMEOUT_MS = 15_000;

type LocationFailure = { kind: LocationFailureKind; canOpenSettings: boolean };

function stepColors(state: AnalysisChecklistStepState): { color: string; bg: string; border: string } {
  switch (state) {
    case 'success': return { color: colors.safe, bg: colors.safeLight, border: colors.safe };
    case 'warning': return { color: colors.caution, bg: colors.cautionLight, border: colors.caution };
    case 'error':   return { color: colors.unsafe, bg: colors.unsafeLight, border: colors.unsafe };
    case 'loading': return { color: colors.navy, bg: colors.skyBlueLight, border: colors.skyBlue };
    case 'pending': return { color: colors.graphiteLight, bg: colors.surfaceElevated, border: colors.border };
  }
}

function stepIcon(state: AnalysisChecklistStepState): React.ComponentProps<typeof Feather>['name'] {
  switch (state) {
    case 'pending': return 'circle';
    case 'loading': return 'more-horizontal';
    case 'success': return 'check-circle';
    case 'warning': return 'alert-triangle';
    case 'error':   return 'x-circle';
  }
}

function locationErrorMessage(kind: LocationFailureKind): string {
  switch (kind) {
    case 'permission_denied':
      return 'נדרשת גישה למיקום כדי לבדוק את תנאי הטיסה.';
    case 'permission_blocked':
    case 'restricted':
      return 'הגישה למיקום חסומה. יש לאפשר אותה בהגדרות המכשיר ולנסות שוב.';
    case 'services_disabled':
      return 'שירותי המיקום כבויים. יש להפעיל אותם ולנסות שוב.';
    case 'timeout':
      return 'לא הצלחנו לאתר מיקום בזמן. נסה שוב.';
    case 'position_unavailable':
    case 'invalid_coords':
      return 'לא ניתן לקבל מיקום. בדוק שה-GPS פעיל ונסה שוב.';
  }
}

// ── Screen ──────────────────────────────────────────────────────────────────────

export default function AnalysisScreen() {
  const center       = useFlightStore((s) => s.center);
  const radius       = useFlightStore((s) => s.radius);
  const selectedDate = useFlightStore((s) => s.selectedDate ?? new Date());
  const selectedHour = useFlightStore((s) => s.selectedHour ?? new Date().getHours());
  const checkType    = useFlightStore((s) => s.checkType);
  const setCurrentAnalysis = useFlightStore((s) => s.setCurrentAnalysis);
  const setLastCheckedLocation = useFlightStore((s) => s.setLastCheckedLocation);

  const licenseType     = useUserStore((s) => s.user?.licenseType ?? '');
  const licenseAltLimit = getLicenseAltitudeLimit(licenseType);

  const [stages, setStages] = useState<ChecklistStage[]>(initialStages);
  const [analysisResult, setAnalysisResult] = useState<FlightCheckResult | null>(null);
  const [locationError, setLocationError] = useState<LocationFailure | null>(null);
  const [revealedStepCount, setRevealedStepCount] = useState(0);
  const [attempt, setAttempt] = useState(0);

  // Cancellation / single-navigation guards. cancelledRef stops stale state
  // updates and navigation after unmount/back; navigatedRef enforces one replace.
  const cancelledRef = useRef(false);
  const navigatedRef = useRef(false);
  const runStartedAtRef = useRef(Date.now());
  const navigationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Dedupe reverse-geocoding for the same coordinate across retries in this flow.
  const cityCacheRef = useRef<Map<string, string | null>>(new Map());

  const native   = Platform.OS !== 'web';
  const fadeAnim = useRef(new Animated.Value(0)).current;

  // Whether a future-dated check should use the forecast endpoint (unchanged logic).
  const isFutureCheck = (() => {
    const today = new Date();
    return selectedDate.toDateString() !== today.toDateString()
      && selectedDate.getTime() > today.getTime();
  })();

  const fetchWeather = useCallback((coord: Coordinate): Promise<WeatherResponse | null> => {
    const path = isFutureCheck
      ? `/weather/forecast?lat=${coord.latitude}&lon=${coord.longitude}`
        + `&date=${encodeURIComponent(selectedDate.toISOString())}&hour=${selectedHour}`
      : `/weather?lat=${coord.latitude}&lon=${coord.longitude}`;
    return withTimeout(api.get<WeatherResponse>(path), API_TIMEOUT_MS, { value: { data: null, error: null, status: 0 } })
      .then((res) => res.data ?? null)
      .catch(() => null);
  }, [isFutureCheck, selectedDate, selectedHour]);

  const fetchAirspace = useCallback((coord: Coordinate): Promise<Record<string, any> | null> => {
    const path = `/airspace/check?lat=${coord.latitude}&lon=${coord.longitude}&altitude=100&radius=${radius}`;
    return withTimeout(api.get<any>(path), API_TIMEOUT_MS, { value: { data: null, error: null, status: 0 } })
      .then((res) => res.data ?? null)
      .catch(() => null);
  }, [radius]);

  const resolveCity = useCallback(async (coord: Coordinate): Promise<string | null> => {
    const key = `${coord.latitude.toFixed(5)},${coord.longitude.toFixed(5)}`;
    const cache = cityCacheRef.current;
    if (cache.has(key)) return cache.get(key) ?? null;
    const label = await resolveLocationLabel(coord);
    cache.set(key, label);
    return label;
  }, []);

  useEffect(() => {
    cancelledRef.current = false;
    navigatedRef.current = false;
    runStartedAtRef.current = Date.now();
    if (navigationTimerRef.current) clearTimeout(navigationTimerRef.current);
    navigationTimerRef.current = null;
    setAnalysisResult(null);
    setLocationError(null);
    setStages(initialStages());
    setRevealedStepCount(0);

    Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: native }).start();

    void runFlightAnalysis({
      checkType,
      center,
      radius,
      licenseAltLimit,
      acquireLocation: () => ensureLocation('analysis screen'),
      resolveCity,
      fetchWeather,
      fetchAirspace,
      onStages: (next) => { if (!cancelledRef.current) setStages(next); },
      isCancelled: () => cancelledRef.current,
    }).then((outcome) => {
      if (cancelledRef.current) return;
      if (outcome.status === 'location_error') {
        setLocationError(outcome.failure);
        return;
      }
      if (outcome.status === 'ready') {
        if (navigatedRef.current) return;
        setAnalysisResult(outcome.result);
        setLastCheckedLocation(buildLastCheckedLocation({ analysis: outcome.result }));
        const delay = remainingChecklistDelayMs(
          Date.now() - runStartedAtRef.current,
          ANALYSIS_CHECKLIST_MIN_VISIBLE_MS,
        );
        navigationTimerRef.current = setTimeout(() => {
          if (cancelledRef.current || navigatedRef.current) return;
          navigatedRef.current = true;
          setCurrentAnalysis(outcome.result);
          router.replace('/flight/summary');
        }, delay);
      }
    });

    return () => {
      cancelledRef.current = true;
      if (navigationTimerRef.current) clearTimeout(navigationTimerRef.current);
      navigationTimerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  useEffect(() => {
    if (locationError) return;
    const interval = setInterval(() => {
      setRevealedStepCount((current) =>
        Math.min(current + 1, ANALYSIS_CHECKLIST_STEP_COUNT),
      );
    }, ANALYSIS_CHECKLIST_STEP_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [attempt, locationError]);

  const leaveScreen = useCallback(() => {
    cancelledRef.current = true;
    navigatedRef.current = true; // block any in-flight completion from navigating
    if (navigationTimerRef.current) clearTimeout(navigationTimerRef.current);
    router.back();
  }, []);

  const goHome = useCallback(() => {
    cancelledRef.current = true;
    navigatedRef.current = true;
    if (navigationTimerRef.current) clearTimeout(navigationTimerRef.current);
    router.replace('/(tabs)');
  }, []);

  const retry = useCallback(() => {
    cancelledRef.current = true; // tear down the previous run before re-arming
    if (navigationTimerRef.current) clearTimeout(navigationTimerRef.current);
    setAttempt((n) => n + 1);
  }, []);

  // Android hardware back maps to the same cancel-and-leave handler.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveScreen();
      return true;
    });
    return () => sub.remove();
  }, [leaveScreen]);

  const checklist = buildAnalysisChecklist(stages, analysisResult, revealedStepCount);

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim, paddingTop: TOP_PAD + 8 }]}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={leaveScreen}
          style={styles.backButton}
          accessibilityRole="button"
          accessibilityLabel="חזרה למסך הקודם"
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
        >
          <Feather name="chevron-right" size={24} color={colors.graphite} />
          <Text style={styles.backText}>חזרה</Text>
        </TouchableOpacity>
        <View style={styles.headerSpacer} />
      </View>

      <View style={styles.titleBlock}>
        <Text style={styles.title}>בודקים אם אפשר לטוס כאן</Text>
        <Text style={styles.subtitle}>אנחנו בודקים את המיקום, מזג האוויר והגבלות הטיסה בזמן אמת</Text>
      </View>

      {locationError ? (
        <LocationErrorState
          failure={locationError}
          onRetry={retry}
          onOpenSettings={() => Linking.openSettings()}
          onHome={goHome}
        />
      ) : (
        <View style={styles.cardWrap}>
          <View style={styles.progressCard}>
            {checklist.map((step, index) => (
              <React.Fragment key={step.id}>
                <ChecklistStep step={step} />
                {index < checklist.length - 1 ? <View style={styles.stepDivider} /> : null}
              </React.Fragment>
            ))}
          </View>
        </View>
      )}
    </Animated.View>
  );
}

// ── Rows & error state ────────────────────────────────────────────────────────

function ChecklistStep({ step }: { step: AnalysisChecklistStep }) {
  const { color, bg, border } = stepColors(step.state);

  return (
    <View
      style={styles.stepRow}
      accessible
      accessibilityLabel={`${step.label}, ${step.statusText}`}
    >
      <View style={[styles.stepIconWrap, { backgroundColor: bg, borderColor: border }]}>
        <Feather name={stepIcon(step.state)} size={18} color={color} />
      </View>

      <View style={styles.stepTextCol}>
        <Text style={styles.stepLabel} numberOfLines={2}>{step.label}</Text>
        <Text style={[styles.stepStatusText, { color }]} numberOfLines={1}>{step.statusText}</Text>
      </View>
    </View>
  );
}

function LocationErrorState({
  failure,
  onRetry,
  onOpenSettings,
  onHome,
}: {
  failure: LocationFailure;
  onRetry: () => void;
  onOpenSettings: () => void;
  onHome: () => void;
}) {
  return (
    <View style={styles.errorState}>
      <View style={styles.errorIconWrap}>
        <Feather name="map-pin" size={30} color={colors.unsafe} />
      </View>
      <Text style={styles.errorTitle}>לא הצלחנו לאתר את המיקום</Text>
      <Text style={styles.errorMessage}>{locationErrorMessage(failure.kind)}</Text>

      <TouchableOpacity
        style={styles.primaryAction}
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel="נסה שוב"
        activeOpacity={0.85}
      >
        <Feather name="refresh-cw" size={17} color={colors.surface} />
        <Text style={styles.primaryActionText}>נסה שוב</Text>
      </TouchableOpacity>

      {failure.canOpenSettings ? (
        <TouchableOpacity
          style={styles.secondaryAction}
          onPress={onOpenSettings}
          accessibilityRole="button"
          accessibilityLabel="פתיחת הגדרות"
          activeOpacity={0.8}
        >
          <Feather name="settings" size={16} color={colors.navy} />
          <Text style={styles.secondaryActionText}>פתיחת הגדרות</Text>
        </TouchableOpacity>
      ) : null}

      <TouchableOpacity
        style={styles.tertiaryAction}
        onPress={onHome}
        accessibilityRole="button"
        accessibilityLabel="חזרה למסך הבית"
        activeOpacity={0.7}
      >
        <Text style={styles.tertiaryActionText}>חזרה למסך הבית</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cloudWhite, paddingHorizontal: 20, paddingBottom: 28 },

  header: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  backButton: { flexDirection: 'row-reverse', alignItems: 'center', gap: 2, minHeight: 44, paddingVertical: 6 },
  backText: { fontFamily: 'DMSans_500Medium', fontSize: 16, color: colors.graphite },
  headerSpacer: { width: 24 },

  titleBlock: { alignItems: 'center', marginBottom: 26, paddingHorizontal: 8 },
  title:    { fontFamily: 'DMSans_700Bold', fontSize: 25, color: colors.graphite, marginBottom: 9, textAlign: 'center', lineHeight: 32 },
  subtitle: { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.graphiteMid, textAlign: 'center', lineHeight: 22, maxWidth: 310 },

  cardWrap: { flex: 1, justifyContent: 'center', paddingBottom: 42 },
  progressCard: {
    backgroundColor: colors.surface,
    borderRadius: 22,
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.07,
    shadowRadius: 18,
    elevation: 3,
  },
  stepRow: {
    minHeight: 66,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 11,
  },
  stepIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepTextCol: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  stepLabel: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.graphite, textAlign: 'right', lineHeight: 22 },
  stepStatusText: { fontFamily: 'DMSans_500Medium', fontSize: 12, textAlign: 'right', marginTop: 2 },
  stepDivider: { height: 1, backgroundColor: colors.border, marginRight: 51 },

  errorState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, gap: 12 },
  errorIconWrap: {
    width: 64, height: 64, borderRadius: 20, backgroundColor: colors.unsafeLight,
    alignItems: 'center', justifyContent: 'center', marginBottom: 4,
  },
  errorTitle:   { fontFamily: 'DMSans_700Bold', fontSize: 19, color: colors.graphite, textAlign: 'center' },
  errorMessage: { fontFamily: 'DMSans_400Regular', fontSize: 14, lineHeight: 21, color: colors.graphiteMid, textAlign: 'center', marginBottom: 8 },

  primaryAction: {
    alignSelf: 'stretch', minHeight: 52, borderRadius: 16, backgroundColor: colors.navy,
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 18,
  },
  primaryActionText: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.surface },
  secondaryAction: {
    alignSelf: 'stretch', minHeight: 48, borderRadius: 16, borderWidth: 1, borderColor: colors.navy,
    backgroundColor: colors.surface, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingHorizontal: 18,
  },
  secondaryActionText: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.navy },
  tertiaryAction: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingVertical: 8 },
  tertiaryActionText: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.graphiteMid, textDecorationLine: 'underline' },
});
