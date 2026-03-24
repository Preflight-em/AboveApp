/**
 * Result screen — shows the flight legality decision.
 *
 * Verdict: ALLOWED / NOT ALLOWED
 * Breakdown: legality (airspace/NOTAM), weather, constraints
 *
 * Replaces the old "Summary" concept — no longer routes to live flight.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, StyleSheet, Text, View, ScrollView, TouchableOpacity, Platform,
} from 'react-native';
import { router } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import colors from '@/constants/colors';
import { ZoneBadge, type ZoneType } from '@/components/ui/ZoneBadge';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import api from '@/services/api';
import { useOnboardingStore } from '@/stores/onboardingStore';

/**
 * Module-level set of save keys.
 * Survives component remounts for the lifetime of the JS session,
 * preventing the same result from being saved more than once.
 */
const savedKeys = new Set<string>();

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

/** Inline replacement for date-fns isSameDay */
function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth()    === b.getMonth()    &&
    a.getDate()     === b.getDate()
  );
}

import type { FlightAnalysisResult } from '@/types/flight';
import { windDirLabel } from '@/utils/wind';
import { getRiskHint }  from '@/utils/riskHint';

/** Hebrew reason strings for each airspace blocker category. */
const AIRSPACE_BLOCKER_REASONS: Record<'PROHIBITED' | 'DANGEROUS' | 'RESTRICTED', string> = {
  PROHIBITED: 'האזור מוגדר כאסור לטיסה לפי כללי רשות התעופה',
  DANGEROUS:  'האזור מסווג כמסוכן — עשויה להתבצע פעילות אווירית',
  RESTRICTED: 'האזור מוגבל לטיסה — נדרש אישור מוקדם',
};

/**
 * Deterministically selects ONE reason string using strict priority:
 * 1. Airspace category (strongest)
 * 2. Blocking NOTAM
 * 3. Visibility (re-derived from structured weather data)
 * 4. Engine reason fallback (weather caution, safe explanation, etc.)
 */
function getPrimaryReason(
  safety: FlightAnalysisResult['safety'],
  weather: FlightAnalysisResult['weather'],
): string {
  if (safety.airspaceBlocker) return AIRSPACE_BLOCKER_REASONS[safety.airspaceBlocker];
  if (safety.notamBlocked)    return 'קיים NOTAM חוסם בתוקף באזור';
  if (safety.status === 'DO_NOT_FLY' && weather.visibility < 3_000)
    return `ראות ${(weather.visibility / 1000).toFixed(1)} ק"מ — מתחת למינימום הנדרש (3 ק"מ)`;
  if (safety.reason) return safety.reason;
  if (safety.status === 'SAFE_TO_FLY')       return 'מרחב אווירי פתוח · תנאי מזג אוויר תקינים';
  if (safety.status === 'FLY_WITH_CAUTION')  return 'שים לב לתנאים בשטח לפני ההטסה';
  return 'בדוק תנאים לפני ההטסה';
}

function getWeatherIonicon(condition: string): string {
  const c = condition.toLowerCase();
  if (c.includes('rain') || c.includes('drizzle')) return 'rainy-outline';
  if (c.includes('storm') || c.includes('thunder')) return 'thunderstorm-outline';
  if (c.includes('snow'))                            return 'snow-outline';
  if (c.includes('cloud') || c.includes('overcast')) return 'cloudy-outline';
  return 'sunny-outline';
}

interface StatCard {
  icon: string;
  value: string;
  label: string;
  green?: boolean;
  red?: boolean;
}

export default function SummaryScreen() {
  // ── Read from store ────────────────────────────────────────────────────────
  const data         = useFlightStore((s) => s.currentAnalysis);
  const selectedDate = useFlightStore((s) => s.selectedDate ?? new Date());
  const selectedHour = useFlightStore((s) => s.selectedHour ?? new Date().getHours());
  const user         = useUserStore((s) => s.user);

  // ── First-success toast ────────────────────────────────────────────────────
  const hasCompletedFirstCheck = useOnboardingStore((s) => s.hasCompletedFirstCheck);
  const markFirstCheckComplete = useOnboardingStore((s) => s.markFirstCheckComplete);
  const toastOpacity           = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (hasCompletedFirstCheck) return;
    if (!data || data.safety.status === 'DO_NOT_FLY') return;
    const timer = setTimeout(() => {
      markFirstCheckComplete();
      Animated.sequence([
        Animated.timing(toastOpacity, { toValue: 1, duration: 300, useNativeDriver: true }),
        Animated.delay(2400),
        Animated.timing(toastOpacity, { toValue: 0, duration: 400, useNativeDriver: true }),
      ]).start();
    }, 900);
    return () => clearTimeout(timer);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Auto-save to History on mount ─────────────────────────────────────────
  useEffect(() => {
    if (!data || !user) return;
    if (data.safety.status === 'DO_NOT_FLY') return; // not saved — only useful results go to History

    // Fingerprint: stable key for this specific result.
    // lat/lon rounded to 5dp (~1m precision) to absorb float noise.
    // Includes userId so two users on the same device never collide.
    const saveKey = [
      user.id,
      data.center.latitude.toFixed(5),
      data.center.longitude.toFixed(5),
      data.safety.status,
      selectedDate.toISOString(),
    ].join('|');

    if (savedKeys.has(saveKey)) return; // already saved this result
    savedKeys.add(saveKey);

    // Forecast check = planned; same-day check = immediate.
    const checkType = !isSameDay(selectedDate, new Date()) ? 'planned' : 'immediate';

    api.post('/flights', {
      userId:            user.id,
      status:            data.safety.status,
      checkType,
      centerLat:         data.center.latitude,
      centerLon:         data.center.longitude,
      radiusM:           data.radius,
      locationName:      data.weather.locationName ?? null,
      flightDate:        selectedDate.toISOString(),
      permittedAltitude: data.flightParams.recommendedAltitude ?? null,
      log: {
        weatherSnapshot: {
          temperature:   data.weather.temperature,
          condition:     data.weather.condition,
          windSpeed:     data.weather.windSpeed,
          windDirection: data.weather.windDirection ?? null,
          visibility:    data.weather.visibility,
          humidity:      data.weather.humidity ?? null,
        },
        safetyResult: {
          reason:                    data.safety.reason,
          warnings:                  data.safety.warnings,
          airspaceBlocker:           data.safety.airspaceBlocker,
          requiresNotamRevalidation: data.safety.requiresNotamRevalidation,
        },
      },
    }).then((res) => {
      if (res.error) console.warn('[History] Auto-save failed:', res.error.message);
    }).catch((err) => {
      console.warn('[History] Auto-save error:', err);
    });
  }, []); // empty deps — run once on mount only

  if (!data) {
    return <LoadingScreen message="טוען תוצאה..." />;
  }

  const { safety, weather, flightParams } = data;
  const isSafe    = safety.status === 'SAFE_TO_FLY';
  const isCaution = safety.status === 'FLY_WITH_CAUTION';
  const isDenied  = safety.status === 'DO_NOT_FLY';

  const verdictLabel =
    isSafe    ? 'מותר לטוס' :
    isCaution ? 'מותר בזהירות' :
                'אסור לטוס';

const isForecast = !isSameDay(selectedDate, new Date());
  const altitude   = flightParams.recommendedAltitude ?? 0;
  const estMinutes = Math.ceil((flightParams.estimatedFlightTime ?? 1) / 60);
  const batteries  = flightParams.batteriesRequired ?? 1;
  const routeKm    =
    flightParams.routeLengthKm ??
    (Math.round(Math.sqrt(Math.max(0, flightParams.areaSize ?? 0)) * 4 / 100) / 10 || 0.1);

  const weatherIcon = getWeatherIonicon(weather.condition ?? '');
  const condLabel   = weather.condition
    ? weather.condition.charAt(0).toUpperCase() + weather.condition.slice(1)
    : 'בהיר';

  const zoneType: ZoneType = (safety.zoneType ?? (
    safety.status === 'DO_NOT_FLY'        ? 'PROHIBITED' :
    safety.status === 'FLY_WITH_CAUTION'  ? 'RESTRICTED' : 'OPEN'
  )) as ZoneType;

  const riskHint = getRiskHint(safety.status, weather.windSpeed, weather.temperature, weather.visibility);
  const windDir  = windDirLabel(weather.windDirection);
  const visLabel = weather.visibility >= 10_000
    ? '10+ ק"מ'
    : `${(weather.visibility / 1000).toFixed(1)} ק"מ`;

  // Flight-param cards (non-weather)
  const stats: StatCard[] = [
    { icon: 'navigate-circle-outline', value: `${routeKm} ק"מ`,   label: 'מרחק' },
    { icon: 'time-outline',            value: `${estMinutes} דק׳`, label: 'זמן משוער' },
  ];

  return (
    <ScrollView
      style={[styles.container, { paddingTop: TOP_PAD }]}
      contentContainerStyle={{ paddingBottom: 40 }}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="chevron-left" size={26} color={colors.graphite} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>תוצאת בדיקה</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* ── Decision hero: verdict → altitude → reason ───────────────────── */}
      <View style={[
        styles.decisionHero,
        isSafe    ? styles.decisionHeroSafe    :
        isCaution ? styles.decisionHeroCaution :
                    styles.decisionHeroDenied,
      ]}>
        <Feather
          name={isSafe ? 'check-circle' : isCaution ? 'alert-triangle' : 'x-circle'}
          size={48}
          color={isSafe ? colors.safe : isCaution ? colors.caution : colors.unsafe}
          style={{ marginBottom: 10 }}
        />
        <Text style={[
          styles.verdictHeadline,
          isSafe    ? styles.verdictHeadlineSafe    :
          isCaution ? styles.verdictHeadlineCaution :
                      styles.verdictHeadlineDenied,
        ]}>
          {verdictLabel}
        </Text>
        {isDenied ? (
          <Text style={[styles.altitudeLine, styles.altitudeLineDenied]}>
            אין גובה מאושר לטיסה
          </Text>
        ) : (
          <Text style={[styles.altitudeLine, isCaution ? styles.altitudeLineCaution : styles.altitudeLineSafe]}>
            {`גובה מותר עד ${altitude} מ׳`}
          </Text>
        )}
        <Text style={styles.reasonLine}>{getPrimaryReason(safety, weather)}</Text>
      </View>

      {/* Risk hint — one practical note when a factor is elevated */}
      {riskHint && (
        <View style={styles.riskHint}>
          <Text style={styles.riskHintText}>💡 שים לב: {riskHint}</Text>
        </View>
      )}

      {/* Forecast banner */}
      {isForecast && (
        <View style={styles.forecastBanner}>
          <Feather name="calendar" size={15} color={colors.navy} />
          <Text style={styles.forecastText}>
            {'תחזית ל-'}
            {selectedDate.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'short' })}
            {' בשעה '}
            {String(selectedHour).padStart(2, '0')}:00
          </Text>
        </View>
      )}

      {/* NOTAM revalidation warning — shown for all future-planned checks */}
      {safety.requiresNotamRevalidation && (
        <View style={styles.notamWarning}>
          <Feather name="alert-triangle" size={16} color={colors.caution} />
          <Text style={styles.notamWarningText}>
            יש לבדוק NOTAM ביום ההטסה, מאחר שהנתון מתעדכן באופן יומיומי
          </Text>
        </View>
      )}

      {/* Zone badge */}
      <View style={styles.zoneBadgeWrapper}>
        <ZoneBadge zoneType={zoneType} size="lg" />
      </View>

      {/* ── Flight conditions block ───────────────────────────────────── */}
      <View style={styles.weatherBlock}>
        <Text style={styles.weatherBlockHeader}>תנאי טיסה</Text>
        <View style={styles.weatherPillsRow}>

          <View style={styles.weatherPill}>
            <Ionicons name={weatherIcon as any} size={20} color={colors.graphiteMid} />
            <Text style={styles.weatherPillValue}>{condLabel}</Text>
            <Text style={styles.weatherPillLabel}>שמיים</Text>
          </View>

          <View style={styles.weatherPillSep} />

          <View style={styles.weatherPill}>
            <Feather name="wind" size={18} color={weather.windSpeed > 35 && isCaution ? colors.caution : colors.graphiteMid} />
            <Text style={[styles.weatherPillValue, weather.windSpeed > 35 && isCaution && styles.weatherPillCaution]}>
              {`${Math.round(weather.windSpeed)} קמ"ש`}
            </Text>
            <Text style={styles.weatherPillLabel}>{windDir || 'רוח'}</Text>
          </View>

          <View style={styles.weatherPillSep} />

          <View style={styles.weatherPill}>
            <Feather name="eye" size={18} color={isDenied && weather.visibility < 3_000 ? colors.unsafe : colors.graphiteMid} />
            <Text style={[styles.weatherPillValue, isDenied && weather.visibility < 3_000 && styles.weatherPillDanger]}>
              {visLabel}
            </Text>
            <Text style={styles.weatherPillLabel}>ראות</Text>
          </View>

          <View style={styles.weatherPillSep} />

          <View style={styles.weatherPill}>
            <Feather name="thermometer" size={18} color={weather.temperature > 40 && isCaution ? colors.caution : colors.graphiteMid} />
            <Text style={[styles.weatherPillValue, weather.temperature > 40 && isCaution && styles.weatherPillCaution]}>
              {`${Math.round(weather.temperature)}°`}
            </Text>
            <Text style={styles.weatherPillLabel}>טמפ׳</Text>
          </View>

        </View>
      </View>

      {/* ── Flight params grid ────────────────────────────────────────── */}
      <View style={styles.grid}>
        {stats.map((s, i) => (
          <View key={i} style={[styles.card, s.green && styles.cardGreen, s.red && styles.cardRed]}>
            <View style={styles.cardIcon}>
              <Ionicons name={s.icon as any} size={18} color="#0EA5E9" />
            </View>
            <Text style={styles.cardValue}>{s.value}</Text>
            <Text style={styles.cardLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      {/* Batteries row */}
      <View style={styles.batteriesCard}>
        <View style={styles.batteriesLeft}>
          <View style={styles.cardIcon}>
            <Ionicons name="battery-full-outline" size={18} color="#0EA5E9" />
          </View>
          <Text style={styles.batteriesLabel}>סוללות נדרשות</Text>
        </View>
        <Text style={styles.batteriesCount}>{batteries}</Text>
      </View>

      {/* Fallback banner */}
      {(safety.usedFallback || safety.dataSource === 'static_fallback') && (
        <View style={styles.fallbackBanner}>
          <Ionicons name="information-circle-outline" size={14} color="#94A3B8" />
          <Text style={styles.fallbackText}>
            נתוני מרחב אווירי מבוססים על כללי CAAI כלליים
          </Text>
        </View>
      )}

      {/* Actions */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.confirmBtn}
          onPress={() => router.replace('/(tabs)')}
          activeOpacity={0.85}
        >
          <Text style={styles.confirmBtnText}>בדוק אזור אחר</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:       { flex: 1, backgroundColor: colors.bg },
  header:          { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  backBtn:         { width: 36, height: 36, justifyContent: 'center' },
  headerTitle:     { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite },
  riskHint:        { marginHorizontal: 16, marginBottom: 10, backgroundColor: colors.cautionLight, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: colors.caution },
  riskHintText:    { fontFamily: 'DMSans_500Medium', fontSize: 13, color: colors.graphite },
  forecastBanner:  { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#EEF4FF', borderRadius: 12, padding: 12, marginHorizontal: 16, marginBottom: 8 },
  forecastText:    { fontFamily: 'DMSans_500Medium', fontSize: 13, color: colors.navy },
  zoneBadgeWrapper:{ marginHorizontal: 16, marginBottom: 14 },
  grid:            { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginHorizontal: 16, marginBottom: 12 },
  card:            { width: '47.5%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, minHeight: 100, justifyContent: 'space-between', borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  cardGreen:       { backgroundColor: '#4ADE80', borderColor: '#22C55E' },
  cardRed:         { backgroundColor: '#FCA5A5', borderColor: '#EF4444' },
  cardIcon:        { width: 36, height: 36, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  cardValue:       { fontFamily: 'SpaceMono_700Bold', fontSize: 22, color: '#1E293B', marginBottom: 2 },
  cardLabel:       { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', letterSpacing: 0.5, textTransform: 'uppercase' },
  batteriesCard:   { backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 16, padding: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  batteriesLeft:   { flexDirection: 'row', alignItems: 'center', gap: 12 },
  batteriesLabel:  { fontFamily: 'DMSans_500Medium', fontSize: 15, color: '#1E293B' },
  batteriesCount:  { fontFamily: 'SpaceMono_700Bold', fontSize: 28, color: '#1E293B' },
  fallbackBanner:  { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: '#F8FAFC', borderRadius: 8, borderWidth: 1, borderColor: '#E2E8F0', marginHorizontal: 16, marginBottom: 8 },
  fallbackText:    { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', flex: 1 },
  // ── Flight conditions block ──────────────────────────────────────────────
  weatherBlock:       { marginHorizontal: 16, marginBottom: 14, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  weatherBlockHeader: { fontFamily: 'DMSans_700Bold', fontSize: 11, color: '#94A3B8', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 14 },
  weatherPillsRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weatherPill:        { flex: 1, alignItems: 'center', gap: 5 },
  weatherPillSep:     { width: 1, height: 36, backgroundColor: '#E2E8F0' },
  weatherPillValue:   { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#1E293B', textAlign: 'center' },
  weatherPillLabel:   { fontFamily: 'DMSans_400Regular', fontSize: 10, color: '#94A3B8', textAlign: 'center', letterSpacing: 0.2 },
  weatherPillCaution: { color: colors.caution },
  weatherPillDanger:  { color: colors.unsafe },
  actions:              { paddingHorizontal: 16, gap: 10, marginTop: 8 },
  confirmBtn:           { backgroundColor: colors.navy, paddingVertical: 20, borderRadius: 18, alignItems: 'center' },
  confirmBtnText:       { fontFamily: 'DMSans_700Bold', fontSize: 18, color: '#fff' },
  // Decision hero (verdict → altitude → reason)
  decisionHero:              { marginHorizontal: 16, marginBottom: 14, borderRadius: 20, padding: 28, borderWidth: 1.5, alignItems: 'center' },
  decisionHeroSafe:          { backgroundColor: colors.safeLight,    borderColor: colors.safe },
  decisionHeroCaution:       { backgroundColor: colors.cautionLight, borderColor: colors.caution },
  decisionHeroDenied:        { backgroundColor: colors.unsafeLight,  borderColor: colors.unsafe },
  verdictHeadline:           { fontFamily: 'DMSans_700Bold', fontSize: 38, letterSpacing: -0.5, marginTop: 4, marginBottom: 16 },
  verdictHeadlineSafe:       { color: colors.safe },
  verdictHeadlineCaution:    { color: colors.caution },
  verdictHeadlineDenied:     { color: colors.unsafe },
  altitudeLine:              { fontFamily: 'DMSans_700Bold', fontSize: 20, marginBottom: 10 },
  altitudeLineSafe:          { color: colors.safe },
  altitudeLineCaution:       { color: colors.caution },
  altitudeLineDenied:        { color: colors.graphite },
  reasonLine:                { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteMid, textAlign: 'center', paddingHorizontal: 8 },
  notamWarning:          { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.cautionLight, borderRadius: 14, padding: 14, marginHorizontal: 16, marginBottom: 10, borderWidth: 1, borderColor: colors.caution },
  notamWarningText:      { fontFamily: 'DMSans_500Medium', fontSize: 13, color: colors.graphite, flex: 1 },
});
