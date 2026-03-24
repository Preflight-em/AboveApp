/**
 * Analysis screen — runs the flight safety check pipeline.
 *
 * Reads center + radius from useFlightStore (replaces the old polygon).
 * Area size is computed as π × r² (circle area).
 * Estimated flight time uses a radius-linear formula: max(180, radius × 5) seconds.
 * Airspace check passes the radius to the backend so it can check center + 8
 * perimeter points and return the worst-case classification.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Platform, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import api, { ApiError } from '@/services/api';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import type { FlightAnalysisResult } from '@/types/flight';
import { windDirLabel } from '@/utils/wind';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

const STEPS = [
  { label: 'בודק תנאי מזג אוויר',      icon: 'cloud'        as const },
  { label: 'סורק מגבלות מרחב אווירי',  icon: 'shield'       as const },
  { label: 'מחשב מגבלות גובה',         icon: 'trending-up'  as const },
  { label: 'מכין את ההמלצה',           icon: 'sliders'      as const },
];

type StepStatus = 'pending' | 'active' | 'done';

function delay(ms: number) { return new Promise<void>((r) => setTimeout(r, ms)); }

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
      // Guard: center must be set
      if (!center) {
        setError('לא נבחר מיקום. חזור ובחר נקודת ייחוס.');
        return;
      }

      const centerLat = center.latitude;
      const centerLon = center.longitude;

      console.log('[Analysis] ▶ runAnalysis start');
      console.log('[Analysis] center:', centerLat, centerLon, '| radius:', radius);
      console.log('[Analysis] selectedDate:', selectedDate.toISOString(), '| selectedHour:', selectedHour);

      // Step 1: Weather (current or forecast)
      advanceStep(0, 0.15);
      const today    = new Date();
      const isFuture =
        selectedDate.toDateString() !== today.toDateString() &&
        selectedDate.getTime() > today.getTime();

      console.log('[Analysis] isFuture:', isFuture);

      const weatherRes = isFuture
        ? await api.get<any>(
            `/weather/forecast?lat=${centerLat}&lon=${centerLon}` +
            `&date=${encodeURIComponent(selectedDate.toISOString())}&hour=${selectedHour}`
          )
        : await api.get<any>(`/weather?lat=${centerLat}&lon=${centerLon}`);

      console.log('[Analysis] weatherRes.status:', weatherRes.status);
      console.log('[Analysis] weatherRes.data:', JSON.stringify(weatherRes.data));

      const weatherUnavailable = weatherRes.data === null;
      const weatherData        = weatherRes.data ?? {};
      await delay(400);

      // Step 2: Airspace — pass radius so backend checks center + 8 perimeter points
      advanceStep(1, 0.45);
      const airspaceRes = await api.get<any>(
        `/airspace/check?lat=${centerLat}&lon=${centerLon}&altitude=100&radius=${radius}`
      );
      console.log('[Analysis] airspaceRes.status:', airspaceRes.status);
      console.log('[Analysis] airspaceRes.data:', JSON.stringify(airspaceRes.data));

      const airspaceUnavailable = airspaceRes.data === null;
      const checkData           = airspaceRes.data ?? {};
      await delay(400);

      // Step 3: Altitude limits
      advanceStep(2, 0.70);
      await delay(500);

      // Step 4: Flight params
      advanceStep(3, 0.90);

      // ── Fail-closed guard ─────────────────────────────────────────────────
      if (weatherUnavailable || airspaceUnavailable) {
        console.warn('[Analysis] ❌ Fail-closed — weather:', weatherUnavailable, '| airspace:', airspaceUnavailable);
        const blockedReason = weatherUnavailable
          ? 'נתוני מזג האוויר אינם זמינים — לא ניתן להשלים את הבדיקה'
          : 'נתוני המרחב האווירי אינם זמינים — לא ניתן להשלים את הבדיקה';
        setCurrentAnalysis({
          safety: {
            status: 'DO_NOT_FLY', reason: blockedReason, warnings: [],
            requiresNotamRevalidation: false, airspaceBlocker: null,
            notamBlocked: false, usedFallback: false, fallbackReason: null,
            source: 'unavailable',
          },
          weather: {
            windSpeed: 0, windDirection: null, visibility: 10_000,
            temperature: 0, condition: '', humidity: 0, locationName: '',
          },
          flightParams: {
            recommendedAltitude: 0, estimatedFlightTime: 0,
            areaSize: 0, batteriesRequired: 0,
          },
          center,
          radius,
        });
        router.replace('/flight/summary');
        return;
      }

      // ── Flight params ─────────────────────────────────────────────────────
      const areaM2        = Math.PI * radius * radius;
      const maxAlt        = Math.min(checkData?.maxPermittedAltitude ?? licenseAltLimit, licenseAltLimit);
      // Radius-linear time estimate: reflects operational flying within a cylinder,
      // not a full-coverage survey. max(180, radius × 5) seconds.
      const estSeconds    = Math.max(180, Math.round(radius * 5));
      const batteriesNeeded = Math.max(1, Math.ceil(estSeconds / 1200));

      // ── Decision thresholds ───────────────────────────────────────────────
      const WIND_CAUTION_KMH  = 35;
      const TEMP_CAUTION_C    = 40;
      const VISIBILITY_MIN_M  = 3_000;

      const windSpeed     = (weatherData?.windSpeed     ?? 0)      as number;
      const windDirection = (weatherData?.windDirection ?? null)    as number | null;
      const temperature   = (weatherData?.temperature  ?? 20)      as number;
      const visibility    = (weatherData?.visibility   ?? 10_000)  as number;

      // ── Airspace classifier ───────────────────────────────────────────────
      type AirspaceCategory = 'PROHIBITED' | 'DANGEROUS' | 'RESTRICTED' | 'OPEN';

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

      const AIRSPACE_REASONS: Record<AirspaceCategory, string> = {
        PROHIBITED: 'אזור אסור לטיסה',
        DANGEROUS:  'אזור מסוכן לטיסה',
        RESTRICTED: 'אזור מוגבל לטיסה',
        OPEN:       '',
      };

      const airspaceCategory   = classifyAirspace(checkData);
      const isAirspaceBlocking = airspaceCategory !== 'OPEN';

      const hasBlockingNotam =
        checkData?.hasBlockingNotam === true ||
        (checkData?.notams as any[] | undefined)?.some((n: any) => n?.blocking) === true;

      console.log('[Analysis] airspaceCategory:', airspaceCategory, '| isAirspaceBlocking:', isAirspaceBlocking);
      console.log('[Analysis] hasBlockingNotam:', hasBlockingNotam);
      console.log('[Analysis] windSpeed:', windSpeed, '| temperature:', temperature, '| visibility:', visibility);

      const warnings: string[] = [
        ...((checkData?.warnings     ?? []) as string[]),
        ...((checkData?.restrictions ?? []) as string[]),
      ];

      // Boundary-check note from the backend (if the check covered perimeter points)
      if (checkData?.boundaryNote) {
        warnings.push(checkData.boundaryNote as string);
      }

      let status: FlightAnalysisResult['safety']['status'];
      let reason: string;
      let requiresNotamRevalidation = false;

      if (!isFuture) {
        if (isAirspaceBlocking || hasBlockingNotam) {
          status = 'DO_NOT_FLY';
          reason = isAirspaceBlocking ? AIRSPACE_REASONS[airspaceCategory] : 'NOTAM חוסם קיים באזור הטיסה';
        } else if (visibility < VISIBILITY_MIN_M) {
          status = 'DO_NOT_FLY';
          reason = `נראות נמוכה מ-3 ק"מ (${(visibility / 1000).toFixed(1)} ק"מ) — טיסה אסורה`;
        } else if (windSpeed > WIND_CAUTION_KMH || temperature > TEMP_CAUTION_C) {
          status = 'FLY_WITH_CAUTION';
          const parts: string[] = [];
          if (windSpeed > WIND_CAUTION_KMH) {
            const dir = windDirLabel(windDirection);
            parts.push(`רוח ${Math.round(windSpeed)} קמ"ש${dir ? ` מ${dir}` : ''} (~${Math.round(windSpeed * 0.54)} קשר)`);
          }
          if (temperature > TEMP_CAUTION_C) parts.push(`טמפרטורה ${Math.round(temperature)}°C`);
          reason = parts.join(' · ');
        } else {
          status = 'SAFE_TO_FLY';
          reason = 'כל הבדיקות תקינות — ניתן לטוס';
        }
      } else {
        requiresNotamRevalidation = true;
        warnings.push('יש לבדוק NOTAM ביום הטיסה, מאחר שהנתון מתעדכן באופן יומיומי');

        if (isAirspaceBlocking) {
          status = 'DO_NOT_FLY';
          reason = AIRSPACE_REASONS[airspaceCategory];
        } else if (visibility < VISIBILITY_MIN_M) {
          status = 'DO_NOT_FLY';
          reason = `תחזית נראות נמוכה מ-3 ק"מ (${(visibility / 1000).toFixed(1)} ק"מ) — טיסה אסורה`;
        } else if (windSpeed > WIND_CAUTION_KMH || temperature > TEMP_CAUTION_C) {
          status = 'FLY_WITH_CAUTION';
          const parts: string[] = [];
          if (windSpeed > WIND_CAUTION_KMH) {
            const dir = windDirLabel(windDirection);
            parts.push(`תחזית רוח ${Math.round(windSpeed)} קמ"ש${dir ? ` מ${dir}` : ''}`);
          }
          if (temperature > TEMP_CAUTION_C) parts.push(`תחזית טמפרטורה ${Math.round(temperature)}°C`);
          reason = parts.join(' · ');
        } else {
          status = 'SAFE_TO_FLY';
          reason = 'תחזית תנאים תקינים — אישור סופי נדרש ביום הטיסה';
        }
      }

      const analysis: FlightAnalysisResult = {
        safety: {
          status, reason, warnings, requiresNotamRevalidation,
          airspaceBlocker: isAirspaceBlocking
            ? (airspaceCategory as 'PROHIBITED' | 'DANGEROUS' | 'RESTRICTED')
            : null,
          notamBlocked:  !isFuture && hasBlockingNotam,
          usedFallback:  checkData?.usedFallback ?? true,
          fallbackReason: checkData?.fallbackReason ?? null,
          source:         checkData?.source ?? 'Local Rules',
          zoneType:       checkData?.zoneType,
        },
        weather: {
          windSpeed:     weatherData?.windSpeed     ?? 0,
          windDirection: weatherData?.windDirection ?? null,
          visibility:    weatherData?.visibility    ?? 10_000,
          temperature:   weatherData?.temperature   ?? 20,
          condition:     weatherData?.condition     ?? 'Clear',
          humidity:      weatherData?.humidity      ?? 50,
          locationName:  weatherData?.locationName  ?? '',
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

      console.log('[Analysis] ✅ status:', status, '| reason:', reason);
      setCurrentAnalysis(analysis);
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
        <Text style={styles.title}>בדיקת חוקיות הטיסה</Text>
        <Text style={styles.subtitle}>בודק חוקיות ותנאי טיסה באזור הנבחר</Text>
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
