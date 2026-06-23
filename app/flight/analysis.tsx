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
  ActivityIndicator,
  Animated,
  BackHandler,
  Linking,
  Platform,
  ScrollView,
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
  initialStages,
  runFlightAnalysis,
  type ChecklistStage,
  type ChecklistState,
  type ChecklistTone,
} from '@/services/analysisFlow';
import { resolveLocationLabel } from '@/utils/resolveLocationLabel';
import { withTimeout } from '@/utils/withTimeout';
import { ensureLocation, type LocationFailureKind } from '@/utils/ensureLocation';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import { getLicenseAltitudeLimit } from '@/utils/license';
import type { Coordinate } from '@/types/flight';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;
const API_TIMEOUT_MS = 15_000;

type LocationFailure = { kind: LocationFailureKind; canOpenSettings: boolean };

// ── Tone → colour, kept separate from state so colour is never the only cue ─────

function toneColors(tone: ChecklistTone): { color: string; bg: string } {
  switch (tone) {
    case 'success': return { color: colors.safe,          bg: colors.safeLight };
    case 'warning': return { color: colors.caution,       bg: colors.cautionLight };
    case 'danger':  return { color: colors.unsafe,        bg: colors.unsafeLight };
    case 'info':    return { color: colors.skyBlue,       bg: colors.skyBlueLight };
    case 'neutral': return { color: colors.graphiteLight, bg: colors.surfaceElevated };
  }
}

function statusIcon(state: ChecklistState, tone: ChecklistTone): React.ComponentProps<typeof Feather>['name'] {
  switch (state) {
    case 'pending': return 'clock';
    case 'active':  return 'loader';
    case 'success': return 'check-circle';
    case 'warning': return 'alert-triangle';
    case 'failure': return tone === 'danger' ? 'x-circle' : 'help-circle';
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
  const setCurrentAnalysis = useFlightStore((s) => s.setCurrentAnalysis);

  const licenseType     = useUserStore((s) => s.user?.licenseType ?? '');
  const licenseAltLimit = getLicenseAltitudeLimit(licenseType);

  const [stages, setStages] = useState<ChecklistStage[]>(initialStages);
  const [locationError, setLocationError] = useState<LocationFailure | null>(null);
  const [attempt, setAttempt] = useState(0);

  // Cancellation / single-navigation guards. cancelledRef stops stale state
  // updates and navigation after unmount/back; navigatedRef enforces one replace.
  const cancelledRef = useRef(false);
  const navigatedRef = useRef(false);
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

  const fetchWeather = useCallback((coord: Coordinate): Promise<Record<string, any> | null> => {
    const path = isFutureCheck
      ? `/weather/forecast?lat=${coord.latitude}&lon=${coord.longitude}`
        + `&date=${encodeURIComponent(selectedDate.toISOString())}&hour=${selectedHour}`
      : `/weather?lat=${coord.latitude}&lon=${coord.longitude}`;
    return withTimeout(api.get<any>(path), API_TIMEOUT_MS, { value: { data: null, error: null, status: 0 } })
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
    setLocationError(null);
    setStages(initialStages());

    Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: native }).start();

    void runFlightAnalysis({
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
        navigatedRef.current = true;
        setCurrentAnalysis(outcome.result);
        router.replace('/flight/summary');
      }
    });

    return () => { cancelledRef.current = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const leaveScreen = useCallback(() => {
    cancelledRef.current = true;
    navigatedRef.current = true; // block any in-flight completion from navigating
    router.back();
  }, []);

  const goHome = useCallback(() => {
    cancelledRef.current = true;
    navigatedRef.current = true;
    router.replace('/(tabs)');
  }, []);

  const retry = useCallback(() => {
    cancelledRef.current = true; // tear down the previous run before re-arming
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
        <Text style={styles.title}>בודקים את תנאי הטיסה</Text>
        <Text style={styles.subtitle}>אנחנו אוספים את הנתונים הרלוונטיים במיקום שלך.</Text>
      </View>

      {locationError ? (
        <LocationErrorState
          failure={locationError}
          onRetry={retry}
          onOpenSettings={() => Linking.openSettings()}
          onHome={goHome}
        />
      ) : (
        <ScrollView
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {stages.map((stage) => (
            <ChecklistRow key={stage.id} stage={stage} />
          ))}
        </ScrollView>
      )}
    </Animated.View>
  );
}

// ── Rows & error state ────────────────────────────────────────────────────────

function ChecklistRow({ stage }: { stage: ChecklistStage }) {
  const { color, bg } = toneColors(stage.tone);
  const isActive = stage.state === 'active';

  return (
    <View
      style={styles.row}
      accessible
      accessibilityLabel={`${stage.label}${stage.value ? `, ${stage.value}` : ''}, ${stage.statusText}`}
    >
      <View style={[styles.rowIconWrap, { backgroundColor: bg }]}>
        {isActive
          ? <ActivityIndicator size="small" color={color} />
          : <Feather name={stage.icon as any} size={18} color={color} />}
      </View>

      <View style={styles.rowMid}>
        <Text style={styles.rowLabel} numberOfLines={2}>{stage.label}</Text>
        {stage.value ? (
          <Text style={styles.rowValue} numberOfLines={1}>{stage.value}</Text>
        ) : null}
      </View>

      <View style={[styles.statusPill, { backgroundColor: bg }]}>
        {isActive
          ? <ActivityIndicator size="small" color={color} />
          : <Feather name={statusIcon(stage.state, stage.tone)} size={13} color={color} />}
        <Text style={[styles.statusText, { color }]} numberOfLines={1}>{stage.statusText}</Text>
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

  titleBlock: { alignItems: 'center', marginBottom: 20, paddingHorizontal: 8 },
  title:    { fontFamily: 'DMSans_700Bold', fontSize: 22, color: colors.graphite, marginBottom: 6, textAlign: 'center' },
  subtitle: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteLight, textAlign: 'center', lineHeight: 20 },

  list: { flex: 1 },
  listContent: { gap: 10, paddingBottom: 12 },

  row: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 12,
    backgroundColor: colors.surface, borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  rowIconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowMid:   { flex: 1, minWidth: 0 },
  rowLabel: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.graphite, textAlign: 'right' },
  rowValue: { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight, textAlign: 'right', marginTop: 2 },
  statusPill: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, flexShrink: 0, maxWidth: '46%',
  },
  statusText: { fontFamily: 'DMSans_500Medium', fontSize: 12, flexShrink: 1 },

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
