/**
 * Analysis screen — runs the flight check pipeline and shows a live, per-condition
 * intermediate state before navigating to the full result.
 *
 * Flow:
 *   1. Validate the selected center (set upstream from device GPS for "בדוק עכשיו",
 *      or from the map for the planning flow).
 *   2. Render every condition (wind, gusts, rain, cloud, visibility, temperature,
 *      regional restrictions) in a `loading` state.
 *   3. Fetch weather → update the weather rows. Fetch airspace → update the
 *      regional row. Each condition resolves independently.
 *   4. Compute the overall verdict (strictest of the airspace risk and the
 *      weather conditions) and navigate to /flight/summary.
 *
 * Threshold ownership:
 *   - Airspace decision: services/riskEvaluator.ts (unchanged).
 *   - Per-condition status + overall combination: services/conditionChecks.ts.
 *
 * Fail-open for individual API calls (failure → null data, condition becomes
 * `error` / "לא ניתן לבדוק"), but an essential condition that could not be
 * checked prevents a full green approval (see conditionsToLevel).
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Animated, Platform, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import api, { ApiError } from '@/services/api';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import type { AirspaceCategory, FlightCheckResult } from '@/types/flight';
import type { FlightRiskResult, RiskEvaluatorInput } from '@/types/risk';
import { evaluate } from '@/services/riskEvaluator';
import { getLicenseAltitudeLimit } from '@/utils/license';
import {
  combineLevels,
  conditionsToLevel,
  evaluateRegionalCondition,
  evaluateWeatherConditions,
  initialConditions,
  serializeConditionParameters,
  type ConditionResult,
  type ConditionStatus,
  type OverallLevel,
} from '@/services/conditionChecks';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;
const NO_RISK_REASON = 'לא זוהו גורמי סיכון משמעותיים';

function delay(ms: number) { return new Promise<void>((r) => setTimeout(r, ms)); }

/** Replace rows whose key matches an update, preserving order. */
function replaceRows(prev: ConditionResult[], updates: ConditionResult[]): ConditionResult[] {
  const byKey = new Map(updates.map((u) => [u.key, u]));
  return prev.map((r) => byKey.get(r.key) ?? r);
}

// ── Input assembly (unchanged business logic) ──────────────────────────────────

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
 */
function assembleRiskInput(
  airspaceData: Record<string, any> | null,
): { riskInput: RiskEvaluatorInput; airspaceCategory: AirspaceCategory | null } {
  if (!airspaceData) {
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
      distanceToMilitaryInfrastructure:  null,
      distanceToEmergencyInfrastructure: null,
      distanceToNearestPerson:           null,
      distanceToInfrastructure:          null,
      isRestrictedArea: category !== 'OPEN',
      isPopulatedArea:  null,
      notamActive: null,
    },
    airspaceCategory: category,
  };
}

// ── Status presentation ─────────────────────────────────────────────────────────

function statusColors(status: ConditionStatus): { color: string; bg: string } {
  switch (status) {
    case 'suitable':   return { color: colors.safe,          bg: colors.safeLight };
    case 'caution':    return { color: colors.caution,       bg: colors.cautionLight };
    case 'unsuitable': return { color: colors.unsafe,        bg: colors.unsafeLight };
    case 'error':      return { color: colors.graphiteMid,   bg: colors.surfaceElevated };
    case 'loading':    return { color: colors.graphiteLight, bg: colors.surfaceElevated };
  }
}

function statusIcon(status: ConditionStatus): string {
  switch (status) {
    case 'suitable':   return 'check-circle';
    case 'caution':    return 'alert-triangle';
    case 'unsuitable': return 'x-circle';
    case 'error':      return 'help-circle';
    case 'loading':    return 'loader';
  }
}

const OVERALL_META: Record<OverallLevel, { label: string; icon: string; color: string; bg: string }> = {
  green:  { label: 'התנאים מתאימים לטיסה', icon: 'check-circle',   color: colors.safe,    bg: colors.safeLight },
  yellow: { label: 'דורש זהירות',          icon: 'alert-triangle', color: colors.caution, bg: colors.cautionLight },
  red:    { label: 'לא מתאים לטיסה',        icon: 'x-circle',       color: colors.unsafe,  bg: colors.unsafeLight },
};

// ── Screen ────────────────────────────────────────────────────────────────────

export default function AnalysisScreen() {
  const center       = useFlightStore((s) => s.center);
  const radius       = useFlightStore((s) => s.radius);
  const selectedDate = useFlightStore((s) => s.selectedDate ?? new Date());
  const selectedHour = useFlightStore((s) => s.selectedHour ?? new Date().getHours());
  const setCurrentAnalysis = useFlightStore((s) => s.setCurrentAnalysis);

  const licenseType     = useUserStore((s) => s.user?.licenseType ?? '');
  const licenseAltLimit = getLicenseAltitudeLimit(licenseType);

  const [conditions, setConditions] = useState<ConditionResult[]>(initialConditions);
  const [overall, setOverall]       = useState<OverallLevel | null>(null);
  const [error, setError]           = useState<string | null>(null);

  const native   = Platform.OS !== 'web';
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: native }).start();
    runAnalysis();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function runAnalysis() {
    try {
      if (!center) {
        setError('לא נבחר מיקום. חזור ובחר נקודת ייחוס.');
        return;
      }

      const centerLat = center.latitude;
      const centerLon = center.longitude;

      // ── Weather (current or forecast) — failure → null data, conditions become error
      const today = new Date();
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
      const weatherAvailable = weatherData !== null;

      const weatherRows = evaluateWeatherConditions({
        available:   weatherAvailable,
        windSpeed:   weatherData?.windSpeed   ?? null,
        visibility:  weatherData?.visibility  ?? null,
        temperature: weatherData?.temperature ?? null,
        condition:   weatherData?.condition   ?? null,
      });
      setConditions((prev) => replaceRows(prev, weatherRows));
      await delay(500);

      // ── Airspace — failure → null data (regional condition becomes error)
      const airspaceRes = await api
        .get<any>(`/airspace/check?lat=${centerLat}&lon=${centerLon}&altitude=100&radius=${radius}`)
        .catch(() => ({ data: null, error: null }));

      const airspaceData = airspaceRes.data ?? null;

      // Altitude limit + airspace risk (unchanged engine)
      const maxAlt = Math.min(
        airspaceData?.maxPermittedAltitude ?? licenseAltLimit,
        licenseAltLimit,
      );
      const { riskInput, airspaceCategory } = assembleRiskInput(airspaceData);
      const risk = evaluate(riskInput);

      const regionalRow = evaluateRegionalCondition(airspaceCategory, risk);
      setConditions((prev) => replaceRows(prev, [regionalRow]));
      await delay(500);

      // ── Overall verdict: strictest of airspace risk and weather conditions ──
      const conditionsLevel = conditionsToLevel([...weatherRows, regionalRow]);
      const finalLevel      = combineLevels(risk.level, conditionsLevel);

      // Merge weather reasons into the risk reasons so the summary explains the
      // combined verdict. Drop the neutral "no risk" placeholder if real reasons exist.
      const weatherReasons = weatherRows.filter((c) => c.reason).map((c) => c.reason!);
      const baseReasons    = risk.reasons.filter((r) => r !== NO_RISK_REASON);
      let mergedReasons    = [...baseReasons, ...weatherReasons];
      if (mergedReasons.length === 0) mergedReasons = [NO_RISK_REASON];
      mergedReasons = mergedReasons.slice(0, 4);

      const combinedRisk = { ...risk, level: finalLevel, reasons: mergedReasons } as FlightRiskResult;
      const parameters = serializeConditionParameters(
        [...weatherRows, regionalRow],
        typeof airspaceData?.checkedAt === 'string'
          ? { regional: airspaceData.checkedAt }
          : {},
      );

      // ── Flight params ─────────────────────────────────────────────────────
      const areaM2          = Math.PI * radius * radius;
      const estSeconds      = Math.max(180, Math.round(radius * 5));
      const batteriesNeeded = Math.max(1, Math.ceil(estSeconds / 1200));

      const result: FlightCheckResult = {
        risk: combinedRisk,
        parameters,
        airspaceCategory,
        weather: {
          windSpeed:        weatherData?.windSpeed     ?? 0,
          windDirection:    weatherData?.windDirection ?? null,
          visibility:       weatherData?.visibility    ?? 10_000,
          temperature:      weatherData?.temperature   ?? 20,
          condition:        weatherData?.condition     ?? 'Clear',
          humidity:         weatherData?.humidity      ?? 50,
          locationName:     weatherData?.locationName  ?? '',
          weatherAvailable: weatherAvailable,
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

      setOverall(finalLevel);
      await delay(950); // let the user read the overall verdict before the full result

      setCurrentAnalysis(result);
      router.replace('/flight/summary');
    } catch (err) {
      console.error('Analysis failed:', err);
      const message = err instanceof ApiError ? err.message : 'ניתוח נכשל. אנא נסה שוב.';
      setError(message);
    }
  }

  const overallMeta = overall ? OVERALL_META[overall] : null;

  return (
    <Animated.View style={[styles.container, { opacity: fadeAnim, paddingTop: TOP_PAD + 28 }]}>
      <View style={styles.header}>
        <Text style={styles.title}>בדיקת תנאי הטיסה</Text>
        <Text style={styles.subtitle}>
          {overall ? 'הבדיקה הושלמה' : 'בודק כל תנאי בנפרד עבור האזור הנבחר'}
        </Text>
      </View>

      {/* Overall verdict — appears once every condition has resolved */}
      {overallMeta && (
        <View style={[styles.overallBanner, { backgroundColor: overallMeta.bg, borderColor: overallMeta.color }]}>
          <Feather name={overallMeta.icon as any} size={22} color={overallMeta.color} />
          <Text style={[styles.overallText, { color: overallMeta.color }]}>{overallMeta.label}</Text>
        </View>
      )}

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      >
        {conditions.map((c) => (
          <ConditionRow key={c.key} condition={c} />
        ))}
      </ScrollView>

      {error && (
        <View style={styles.errorBox}>
          <Feather name="alert-circle" size={16} color={colors.unsafe} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </Animated.View>
  );
}

function ConditionRow({ condition }: { condition: ConditionResult }) {
  const { color, bg } = statusColors(condition.status);
  const isLoading = condition.status === 'loading';

  return (
    <View style={styles.condRow}>
      {/* Leading: condition-type icon, tinted by status (RTL: appears on the right) */}
      <View style={[styles.condIconWrap, { backgroundColor: bg }]}>
        {isLoading
          ? <ActivityIndicator size="small" color={colors.graphiteLight} />
          : <Feather name={condition.icon as any} size={18} color={color} />}
      </View>

      {/* Middle: name + measured value */}
      <View style={styles.condMid}>
        <Text style={styles.condLabel} numberOfLines={1}>{condition.label}</Text>
        {condition.value && (
          <Text style={styles.condValue} numberOfLines={1}>{condition.value}</Text>
        )}
      </View>

      {/* Trailing: status icon + verbal status (colour is never the only cue) */}
      <View style={[styles.condStatusPill, { backgroundColor: bg }]}>
        {isLoading
          ? <ActivityIndicator size="small" color={color} />
          : <Feather name={statusIcon(condition.status) as any} size={13} color={color} />}
        <Text style={[styles.condStatusText, { color }]} numberOfLines={1}>
          {condition.statusText}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cloudWhite, paddingHorizontal: 20, paddingBottom: 32 },

  header:    { alignItems: 'center', marginBottom: 20 },
  title:     { fontFamily: 'DMSans_700Bold', fontSize: 22, color: colors.graphite, marginBottom: 6, textAlign: 'center' },
  subtitle:  { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteLight, textAlign: 'center' },

  overallBanner: {
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 10,
    borderRadius: 16, borderWidth: 1.5, paddingVertical: 16, paddingHorizontal: 18, marginBottom: 16,
  },
  overallText: { fontFamily: 'DMSans_700Bold', fontSize: 18, textAlign: 'center' },

  list:        { flex: 1 },
  listContent: { gap: 10, paddingBottom: 8 },

  condRow: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 12,
    backgroundColor: '#FFFFFF', borderRadius: 14, padding: 12,
    borderWidth: 1, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 1,
  },
  condIconWrap: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  condMid:      { flex: 1, minWidth: 0 },
  condLabel:    { fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.graphite, textAlign: 'right' },
  condValue:    { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight, textAlign: 'right', marginTop: 2 },
  condStatusPill: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, flexShrink: 0,
  },
  condStatusText: { fontFamily: 'DMSans_500Medium', fontSize: 12 },

  errorBox:  { flexDirection: 'row-reverse', alignItems: 'center', gap: 10, backgroundColor: colors.unsafeLight, padding: 14, borderRadius: 12, marginTop: 16 },
  errorText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.unsafe, flex: 1, textAlign: 'right' },
});
