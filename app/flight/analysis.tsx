/**
 * Analysis screen — runs the flight risk-check pipeline.
 *
 * Orchestration only: fetches weather + airspace data, translates raw
 * responses into a RiskEvaluatorInput, calls evaluate(), and stores the
 * resulting FlightCheckResult.
 *
 * Fail-open: individual API failures set the relevant input fields to null
 * (partial data) rather than aborting the entire check.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import api, { ApiError } from '@/services/api';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import type { AirspaceCategory, FlightCheckResult } from '@/types/flight';
import type { RiskEvaluatorInput } from '@/types/risk';
import { evaluate } from '@/services/riskEvaluator';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

const STEPS = [
  { label: 'בודק תנאי מזג אוויר',      icon: 'cloud'        as const },
  { label: 'סורק מגבלות מרחב אווירי',  icon: 'shield'       as const },
  { label: 'מחשב מגבלות גובה',         icon: 'trending-up'  as const },
  { label: 'מעריך רמת סיכון',           icon: 'sliders'      as const },
];

type StepStatus = 'pending' | 'active' | 'done';

function delay(ms: number) { return new Promise<void>((r) => setTimeout(r, ms)); }

// ── Input assembly ────────────────────────────────────────────────────────────

/** Derive the worst-case airspace category from raw backend data. */
function classifyAirspace(d: Record<string, any>): AirspaceCategory {
  if (d.isProhibited === true) return 'PROHIBITED';
  if (d.isDangerous  === true) return 'DANGEROUS';
  if (d.isRestricted === true) return 'RESTRICTED';

  const candidates = [d.zoneType, d.airspaceCategory, d.airspaceType, d.type, d.category]
    .filter(Boolean)
    .map((v: unknown) => String(v).toUpperCase());

  for (const val of candidates) {
    if (val.includes('PROHIBIT') || val === 'P' || /^P[-/]/.test(val)) return 'PROHIBITED';
    if (val.includes('DANGER')   || val === 'D' || /^D[-/]/.test(val)) return 'DANGEROUS';
    if (val.includes('RESTRICT') || val === 'R' || /^R[-/]/.test(val)) return 'RESTRICTED';
  }

  const name = String(d.zoneName ?? d.name ?? '').toUpperCase();
  if (/\bP[-\s/]\d/.test(name) || name.includes('PROHIBIT')) return 'PROHIBITED';
  if (/\bD[-\s/]\d/.test(name) || name.includes('DANGER'))   return 'DANGEROUS';
  if (/\bR[-\s/]\d/.test(name) || name.includes('RESTRICT')) return 'RESTRICTED';

  if (d.recommendation === 'DO_NOT_FLY') return 'RESTRICTED';
  if ((d.restrictions as string[] | undefined)?.length) return 'RESTRICTED';

  return 'OPEN';
}

/**
 * Translate raw API responses into the canonical RiskEvaluatorInput shape,
 * and surface the computed airspace category for use in the result object.
 *
 * Returns both values together so classifyAirspace() runs exactly once.
 *
 * Mapping notes:
 * - distanceToAirportRunway: uses nearestAirportKm (best available proxy)
 * - isRestrictedArea: true if airspace category is anything other than OPEN
 * - airspaceCategory: the actual classification — passed into FlightCheckResult
 *   to drive the ZoneBadge; never inferred from risk level
 * - notamActive: always null — no real NOTAM integration yet
 * - Scoring fields (military, emergency, persons, infrastructure, populated):
 *   all null — no data sources available yet; system runs partial
 */
function assembleRiskInput(
  airspaceData: Record<string, any> | null,
): { riskInput: RiskEvaluatorInput; airspaceCategory: AirspaceCategory | null } {
  if (!airspaceData) {
    // Airspace fetch failed entirely — all airspace-derived fields are null
    return {
      riskInput: {
        distanceToAirportRunway:           null,
        distanceToMilitaryInfrastructure:  null,
        distanceToEmergencyInfrastructure: null,
        distanceToNearestPerson:           null,
        distanceToInfrastructure:          null,
        isRestrictedArea:                  null,
        isPopulatedArea:                   null,
        notamActive:                       null,
      },
      airspaceCategory: null,
    };
  }

  const category = classifyAirspace(airspaceData);

  return {
    riskInput: {
      distanceToAirportRunway:
        typeof airspaceData.nearestAirportKm === 'number'
          ? airspaceData.nearestAirportKm
          : null,
      // Scoring fields: no data sources connected yet
      distanceToMilitaryInfrastructure:  null,
      distanceToEmergencyInfrastructure: null,
      distanceToNearestPerson:           null,
      distanceToInfrastructure:          null,
      isRestrictedArea: category !== 'OPEN',
      isPopulatedArea:  null,
      // NOTAM: no real integration — null signals "unavailable" to the evaluator
      notamActive: null,
    },
    airspaceCategory: category,
  };
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function AnalysisScreen() {
  const center    = useFlightStore((s) => s.center);
  const radius    = useFlightStore((s) => s.radius);
  const selectedDate = useFlightStore((s) => s.selectedDate ?? new Date());
  const selectedHour = useFlightStore((s) => s.selectedHour ?? new Date().getHours());
  const setCurrentAnalysis = useFlightStore((s) => s.setCurrentAnalysis);

  const licenseType     = useUserStore((s) => s.user?.licenseType ?? '');
  const licenseAltLimit = licenseType === 'מסחרי' ? 100 : 50;

  const [stepStatuses, setStepStatuses] = useState<StepStatus[]>(
    STEPS.map((_, i) => (i === 0 ? 'active' : 'pending'))
  );
  const [error, setError] = useState<string | null>(null);

  const native       = Platform.OS !== 'web';
  const progressAnim = useRef(new Animated.Value(0)).current;
  const fadeAnim     = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: native }).start();
    runAnalysis();
  }, []);

  function advanceStep(stepIndex: number, fraction: number) {
    setStepStatuses((prev) => {
      const next = [...prev] as StepStatus[];
      for (let i = 0; i < stepIndex; i++) next[i] = 'done';
      if (stepIndex < next.length) next[stepIndex] = 'active';
      return next;
    });
    Animated.timing(progressAnim, { toValue: fraction, duration: 400, useNativeDriver: false }).start();
  }

  async function runAnalysis() {
    try {
      if (!center) {
        setError('לא נבחר מיקום. חזור ובחר נקודת ייחוס.');
        return;
      }

      const centerLat = center.latitude;
      const centerLon = center.longitude;

      console.log('[Analysis] ▶ runAnalysis start');
      console.log('[Analysis] center:', centerLat, centerLon, '| radius:', radius);
      console.log('[Analysis] selectedDate:', selectedDate.toISOString(), '| selectedHour:', selectedHour);

      // Step 1: Weather (current or forecast) — failure → null data, continue
      advanceStep(0, 0.15);
      const today    = new Date();
      const isFuture =
        selectedDate.toDateString() !== today.toDateString() &&
        selectedDate.getTime() > today.getTime();

      const weatherRes = await (isFuture
        ? api.get<any>(
            `/weather/forecast?lat=${centerLat}&lon=${centerLon}` +
            `&date=${encodeURIComponent(selectedDate.toISOString())}&hour=${selectedHour}`
          )
        : api.get<any>(`/weather?lat=${centerLat}&lon=${centerLon}`)
      ).catch(() => ({ data: null, error: null }));

      const weatherData = weatherRes.data ?? null;
      console.log('[Analysis] weatherData:', weatherData ? 'ok' : 'null (partial)');
      await delay(400);

      // Step 2: Airspace — failure → null data, continue (partial)
      advanceStep(1, 0.45);
      const airspaceRes = await api
        .get<any>(`/airspace/check?lat=${centerLat}&lon=${centerLon}&altitude=100&radius=${radius}`)
        .catch(() => ({ data: null, error: null }));

      const airspaceData = airspaceRes.data ?? null;
      console.log('[Analysis] airspaceData:', airspaceData ? 'ok' : 'null (partial)');
      await delay(400);

      // Step 3: Altitude limits
      advanceStep(2, 0.70);
      const maxAlt = Math.min(
        airspaceData?.maxPermittedAltitude ?? licenseAltLimit,
        licenseAltLimit,
      );
      await delay(500);

      // Step 4: Risk evaluation
      advanceStep(3, 0.90);

      const { riskInput, airspaceCategory } = assembleRiskInput(airspaceData);
      const risk = evaluate(riskInput);

      console.log('[Analysis] risk.kind:', risk.kind, '| risk.level:', risk.level);
      console.log('[Analysis] risk.dataCompleteness:', risk.dataCompleteness);

      // ── Flight params ─────────────────────────────────────────────────────
      const areaM2        = Math.PI * radius * radius;
      const estSeconds    = Math.max(180, Math.round(radius * 5));
      const batteriesNeeded = Math.max(1, Math.ceil(estSeconds / 1200));

      const result: FlightCheckResult = {
        risk,
        airspaceCategory,
        weather: {
          windSpeed:        weatherData?.windSpeed     ?? 0,
          windDirection:    weatherData?.windDirection ?? null,
          visibility:       weatherData?.visibility    ?? 10_000,
          temperature:      weatherData?.temperature   ?? 20,
          condition:        weatherData?.condition     ?? 'Clear',
          humidity:         weatherData?.humidity      ?? 50,
          locationName:     weatherData?.locationName  ?? '',
          weatherAvailable: weatherData !== null,
        },
        flightParams: {
          recommendedAltitude: maxAlt,
          estimatedFlightTime: estSeconds,
          areaSize:            Math.round(areaM2),
          batteriesRequired:   batteriesNeeded,
        },
        center,
        radius,
      };

      await delay(300);
      setStepStatuses(STEPS.map(() => 'done'));
      Animated.timing(progressAnim, { toValue: 1, duration: 300, useNativeDriver: false }).start();
      await delay(500);

      setCurrentAnalysis(result);
      router.replace('/flight/summary');
    } catch (err) {
      console.error('Analysis failed:', err);
      const message = err instanceof ApiError ? err.message : 'ניתוח נכשל. אנא נסה שוב.';
      setError(message);
    }
  }

  const progressWidth = progressAnim.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim, paddingTop: TOP_PAD + 40 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>בדיקת סיכון הטיסה</Text>
        <Text style={styles.subtitle}>בודק תנאים ומגבלות באזור הנבחר</Text>
      </View>

      <View style={styles.droneCircle}>
        <Feather name="navigation" size={48} color={colors.skyBlue} />
      </View>

      <View style={styles.progressTrack}>
        <Animated.View style={[styles.progressFill, { width: progressWidth }]} />
      </View>

      <View style={styles.steps}>
        {STEPS.map((step, index) => (
          <StepRow key={index} step={step} status={stepStatuses[index]!} />
        ))}
      </View>

      {error && (
        <View style={styles.errorBox}>
          <Feather name="alert-circle" size={16} color={colors.unsafe} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </Animated.View>
  );
}

function StepRow({ step, status }: { step: typeof STEPS[0]; status: StepStatus }) {
  const isDone   = status === 'done';
  const isActive = status === 'active';
  return (
    <View style={styles.stepRow}>
      <View style={[styles.stepBubble, isDone && styles.bubbleDone, isActive && styles.bubbleActive]}>
        {isDone
          ? <Feather name="check" size={16} color="#fff" />
          : <Feather name={step.icon} size={16} color={isActive ? '#fff' : colors.graphiteLight} />
        }
      </View>
      <Text style={[styles.stepText, isDone && styles.textDone, isActive && styles.textActive]}>
        {step.label}{isActive ? '...' : ''}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.cloudWhite, paddingHorizontal: 28, paddingBottom: 40 },
  header:       { alignItems: 'center', marginBottom: 36 },
  title:        { fontFamily: 'DMSans_700Bold', fontSize: 24, color: colors.graphite, marginBottom: 8, textAlign: 'center' },
  subtitle:     { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.graphiteLight, textAlign: 'center' },
  droneCircle:  { width: 110, height: 110, borderRadius: 55, backgroundColor: colors.skyBlueLight, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 36, borderWidth: 2, borderColor: 'rgba(14,165,233,0.25)' },
  progressTrack:{ height: 6, backgroundColor: colors.border, borderRadius: 3, marginBottom: 36, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: colors.skyBlue, borderRadius: 3 },
  steps:        { gap: 22 },
  stepRow:      { flexDirection: 'row', alignItems: 'center', gap: 16 },
  stepBubble:   { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border },
  bubbleDone:   { backgroundColor: colors.safe,    borderColor: colors.safe },
  bubbleActive: { backgroundColor: colors.skyBlue, borderColor: colors.skyBlue },
  stepText:     { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.graphiteLight, flex: 1 },
  textDone:     { color: colors.safe,    fontFamily: 'DMSans_700Bold' },
  textActive:   { color: colors.graphite, fontFamily: 'DMSans_700Bold' },
  errorBox:     { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.unsafeLight, padding: 14, borderRadius: 12, marginTop: 24 },
  errorText:    { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.unsafe, flex: 1 },
});
