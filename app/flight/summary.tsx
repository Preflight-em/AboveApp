/**
 * Summary screen — displays the flight risk indication.
 *
 * Risk model: green / yellow / red indication, not a legal decision.
 * Responsibility for the final go/no-go rests with the operator.
 *
 * Reads FlightCheckResult from the flight store.
 * Branches only on risk.level for visual styling — never on risk.kind.
 * score is never displayed (internal only).
 *
 * Screen section order (top → bottom):
 *   VERDICT ZONE
 *     Header
 *     Hero card (verdict + altitude [green] / block text [red] + reasons)
 *     Forecast banner (if future date)
 *   OPERATIONAL DATA
 *     Weather block (— when unavailable)
 *     Flight params grid (radius | estimated time)
 *     Altitude limit card (green + yellow only)
 *     Batteries card
 *   DATA QUALITY
 *     Partial banner (if partial AND kind ≠ override)
 *   PRE-FLIGHT ACTION
 *     NOTAM reminder → /notam (always shown, tappable)
 *   SUPPLEMENTARY CONTEXT
 *     LLM explanation (if available, low visual weight)
 *   DISCLAIMER + ACTION
 *     Non-authoritative disclaimer
 *     "בדוק אזור אחר" button
 *
 * Zone badge driven by data.airspaceCategory (real airspace classification).
 * Rendered only when classification is available; hidden when null.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, StyleSheet, Text, View, ScrollView, TouchableOpacity, Platform,
} from 'react-native';
import { router } from 'expo-router';
import { Feather, Ionicons } from '@expo/vector-icons';
import colors from '@/constants/colors';
import { ZoneBadge, type ZoneType } from '@/components/ui/ZoneBadge';
import { ErrorScreen } from '@/components/ui/ErrorScreen';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import api from '@/services/api';
import { fetchFlightExplanation } from '@/services/notebooklm';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { windDirLabel } from '@/utils/wind';
import { toPersistedFlightStatus } from '@/utils/flightStatus';
import { buildFlightSchedule, saveFlightOnce } from '@/services/flightPersistence';

const TOP_PAD   = Platform.OS === 'ios' ? 54 : 28;

function isSameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth()    === b.getMonth()    &&
    a.getDate()     === b.getDate()
  );
}

function getWeatherIonicon(condition: string): string {
  const c = condition.toLowerCase();
  if (c.includes('rain') || c.includes('drizzle'))  return 'rainy-outline';
  if (c.includes('storm') || c.includes('thunder')) return 'thunderstorm-outline';
  if (c.includes('snow'))                            return 'snow-outline';
  if (c.includes('cloud') || c.includes('overcast')) return 'cloudy-outline';
  return 'sunny-outline';
}

/** Translate English weather API condition strings to Hebrew. */
function translateCondition(condition: string): string {
  const c = condition.toLowerCase();
  if (c.includes('thunder') || c.includes('storm'))  return 'סופת רעמים';
  if (c.includes('snow') || c.includes('sleet'))     return 'שלג';
  if (c.includes('drizzle'))                         return 'טפטוף';
  if (c.includes('rain'))                            return 'גשם';
  if (c.includes('fog') || c.includes('mist'))       return 'ערפל';
  if (c.includes('haze') || c.includes('smoke'))     return 'אובך';
  if (c.includes('dust') || c.includes('sand'))      return 'אבק';
  if (c.includes('overcast'))                        return 'מעונן';
  if (c.includes('cloud') || c.includes('partly'))   return 'מעונן חלקית';
  if (c.includes('clear') || c.includes('sunny'))    return 'בהיר';
  return condition;
}

export default function SummaryScreen() {
  const data         = useFlightStore((s) => s.currentAnalysis);
  const selectedDate = useFlightStore((s) => s.selectedDate);
  const selectedHour = useFlightStore((s) => s.selectedHour);
  const checkType    = useFlightStore((s) => s.checkType);
  const clearArea    = useFlightStore((s) => s.clearArea);
  const clearAnalysis = useFlightStore((s) => s.clearAnalysis);
  const user         = useUserStore((s) => s.user);

  const [explanation, setExplanation] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    fetchFlightExplanation({
      level:   data.risk.level,
      reasons: data.risk.reasons,
    }).then(setExplanation);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── First-success toast ────────────────────────────────────────────────────
  const hasCompletedFirstCheck = useOnboardingStore((s) => s.hasCompletedFirstCheck);
  const markFirstCheckComplete = useOnboardingStore((s) => s.markFirstCheckComplete);
  const toastOpacity           = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (hasCompletedFirstCheck) return;
    if (!data || data.risk.level === 'red') return;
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

  // ── Auto-save ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!data || !user || !selectedDate || selectedHour === null || !checkType) return;

    const schedule = buildFlightSchedule(selectedDate, selectedHour, checkType);
    const persistedStatus = toPersistedFlightStatus(data.risk.level);

    const saveKey = [
      user.id,
      data.center.latitude.toFixed(5),
      data.center.longitude.toFixed(5),
      persistedStatus,
      schedule.checkType,
      schedule.flightDate.toISOString(),
      data.radius,
      data.risk.lastUpdatedAt ?? '',
    ].join('|');

    void saveFlightOnce(saveKey, async () => {
      try {
        const res = await api.post('/flights', {
          userId:            user.id,
          status:            persistedStatus,
          checkType:         schedule.checkType,
          centerLat:         data.center.latitude,
          centerLon:         data.center.longitude,
          radiusM:           data.radius,
          locationName:      data.weather.locationName || null,
          flightDate:        schedule.flightDate.toISOString(),
          permittedAltitude: data.flightParams.recommendedAltitude ?? null,
          log: {
            schemaVersion: 1,
            parameters: data.parameters,
            weatherSnapshot: {
              temperature:      data.weather.temperature,
              condition:        data.weather.condition,
              windSpeed:        data.weather.windSpeed,
              windDirection:    data.weather.windDirection ?? null,
              visibility:       data.weather.visibility,
              humidity:         data.weather.humidity ?? null,
              weatherAvailable: data.weather.weatherAvailable ?? true,
            },
            riskResult: {
              level:             data.risk.level,
              reasons:           data.risk.reasons,
              dataCompleteness:  data.risk.dataCompleteness,
              airspaceCategory:  data.airspaceCategory,
              ...(data.risk.kind === 'override'
                ? { triggeredOverride: data.risk.triggeredOverride }
                : { score: data.risk.score }
              ),
            },
          },
        });

        if (res.error) {
          console.warn('[History] Auto-save failed:', res.error.message);
          return false;
        }
        return true;
      } catch (err) {
        console.warn('[History] Auto-save error:', err);
        return false;
      }
    });
  }, []); // empty deps — run once on mount only

  if (!data || !selectedDate || selectedHour === null || !checkType) {
    return (
      <ErrorScreen
        message="נתוני הבדיקה אינם זמינים. יש להתחיל בדיקה חדשה."
        actionLabel="חזרה למסך הבית"
        onRetry={() => {
          clearAnalysis();
          router.replace('/(tabs)');
        }}
      />
    );
  }

  const { risk, weather, flightParams } = data;

  // ── Level-based display values ─────────────────────────────────────────────
  const isGreen  = risk.level === 'green';
  const isYellow = risk.level === 'yellow';
  const isRed    = risk.level === 'red';

  const verdictLabel =
    isGreen  ? 'סביר שניתן לטוס' :
    isYellow ? 'לא מומלץ לטוס'   :
               'סיכון גבוה';

  const verdictIcon =
    isGreen  ? 'check-circle'    :
    isYellow ? 'alert-triangle'  :
               'x-circle';

  const levelColor =
    isGreen  ? colors.safe    :
    isYellow ? colors.caution :
               colors.unsafe;

  const heroStyle =
    isGreen  ? styles.decisionHeroGreen  :
    isYellow ? styles.decisionHeroYellow :
               styles.decisionHeroRed;

  const verdictStyle =
    isGreen  ? styles.verdictHeadlineGreen  :
    isYellow ? styles.verdictHeadlineYellow :
               styles.verdictHeadlineRed;

  const isForecast = !isSameDay(selectedDate, new Date());
  const altitude   = flightParams.recommendedAltitude ?? 0;
  const estMinutes = Math.ceil((flightParams.estimatedFlightTime ?? 1) / 60);
  const batteries  = flightParams.batteriesRequired ?? 1;

  // Weather availability — false means API failed and values are defaults
  const weatherOk = weather.weatherAvailable !== false;

  const weatherIcon = getWeatherIonicon(weatherOk ? (weather.condition ?? '') : '');
  const condLabel   = weatherOk
    ? (weather.condition ? translateCondition(weather.condition) : 'בהיר')
    : '—';
  const windDir  = weatherOk ? windDirLabel(weather.windDirection) : null;
  const windVal  = weatherOk ? `${Math.round(weather.windSpeed)} קמ"ש` : '—';
  const visLabel = weatherOk
    ? (weather.visibility >= 10_000
        ? '10+ ק"מ'
        : `${(weather.visibility / 1000).toFixed(1)} ק"מ`)
    : '—';
  const tempVal = weatherOk ? `${Math.round(weather.temperature)}°` : '—';

  // Partial banner: suppress on override results — override is definitive regardless of data
  const showPartialBanner =
    risk.dataCompleteness === 'partial' && risk.kind !== 'override';

  const handleCheckAnotherArea = () => {
    clearArea();
    clearAnalysis();
    router.replace('/(tabs)/planning');
  };

  return (
    <ScrollView
      style={[styles.container, { paddingTop: TOP_PAD }]}
      contentContainerStyle={{ paddingBottom: 40 }}
    >

      {/* ── VERDICT ZONE ──────────────────────────────────────────────────── */}

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="chevron-right" size={26} color={colors.graphite} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>הערכת סיכון</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Hero card: verdict → altitude [green/red] → reasons */}
      <View style={[styles.decisionHero, heroStyle]}>
        <Feather name={verdictIcon} size={48} color={levelColor} style={{ marginBottom: 10 }} />
        <Text style={[styles.verdictHeadline, verdictStyle]}>{verdictLabel}</Text>

        {/* Altitude shown in hero for green only.
            Yellow: no altitude here (appears in params section below).
            Red: block text only — no altitude permitted. */}
        {isGreen && (
          <Text style={[styles.altitudeLine, styles.altitudeLineGreen]}>
            {`גובה מותר עד ${altitude} מ׳`}
          </Text>
        )}
        {isRed && (
          <Text style={[styles.altitudeLine, styles.altitudeLineRed]}>
            אין גובה מאושר לטיסה
          </Text>
        )}

        <View style={styles.reasonsList}>
          {risk.reasons.map((reason, i) => (
            <Text key={i} style={styles.reasonItem}>{reason}</Text>
          ))}
        </View>
      </View>

      {/* Forecast banner — contextualizes when the verdict applies.
          Stays near the hero so the user reads date/time alongside the verdict. */}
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

      {/* Zone badge — rendered only when real airspace classification is available.
          Driven exclusively by data.airspaceCategory (from classifyAirspace in
          analysis.tsx). Never derived from risk level.
          AirspaceCategory values are a subset of ZoneType — cast is safe. */}
      {data.airspaceCategory != null && (
        <View style={styles.zoneBadgeWrapper}>
          <ZoneBadge zoneType={data.airspaceCategory as ZoneType} size="lg" />
        </View>
      )}

      {/* ── OPERATIONAL DATA ──────────────────────────────────────────────── */}

      {/* Weather block */}
      <View style={styles.weatherBlock}>
        <Text style={styles.weatherBlockHeader}>תנאי טיסה</Text>
        {!weatherOk && (
          <Text style={styles.weatherUnavailableNote}>נתוני מזג אוויר אינם זמינים</Text>
        )}
        <View style={styles.weatherPillsRow}>

          <View style={styles.weatherPill}>
            <Ionicons name={weatherIcon as any} size={20} color={colors.graphiteMid} />
            <Text style={styles.weatherPillValue}>{condLabel}</Text>
            <Text style={styles.weatherPillLabel}>שמיים</Text>
          </View>

          <View style={styles.weatherPillSep} />

          <View style={styles.weatherPill}>
            <Feather name="wind" size={18} color={colors.graphiteMid} />
            <Text style={styles.weatherPillValue}>{windVal}</Text>
            <Text style={styles.weatherPillLabel}>{windDir || 'רוח'}</Text>
          </View>

          <View style={styles.weatherPillSep} />

          <View style={styles.weatherPill}>
            <Feather name="eye" size={18} color={colors.graphiteMid} />
            <Text style={styles.weatherPillValue}>{visLabel}</Text>
            <Text style={styles.weatherPillLabel}>ראות</Text>
          </View>

          <View style={styles.weatherPillSep} />

          <View style={styles.weatherPill}>
            <Feather name="thermometer" size={18} color={colors.graphiteMid} />
            <Text style={styles.weatherPillValue}>{tempVal}</Text>
            <Text style={styles.weatherPillLabel}>טמפ׳</Text>
          </View>

        </View>
      </View>

      {/* Flight params grid: radius + estimated time */}
      <View style={styles.grid}>
        <View style={styles.card}>
          <View style={[styles.cardIcon, { marginBottom: 8 }]}>
            <Ionicons name="radio-button-on-outline" size={18} color="#0EA5E9" />
          </View>
          <Text style={styles.cardValue}>{`${data.radius} מ׳`}</Text>
          <Text style={styles.cardLabel}>רדיוס</Text>
        </View>

        <View style={styles.card}>
          <View style={[styles.cardIcon, { marginBottom: 8 }]}>
            <Ionicons name="time-outline" size={18} color="#0EA5E9" />
          </View>
          <Text style={styles.cardValue}>{`${estMinutes} דק׳`}</Text>
          <Text style={styles.cardLabel}>זמן משוער</Text>
        </View>
      </View>

      {/* Altitude limit — neutral constraint reference for green and yellow.
          Not shown for red (no permitted altitude). */}
      {!isRed && (
        <View style={styles.paramRow}>
          <View style={styles.cardIcon}>
            <Ionicons name="trending-up-outline" size={18} color="#0EA5E9" />
          </View>
          <View style={styles.paramRowContent}>
            <Text style={styles.paramRowLabel}>מגבלת גובה</Text>
            <Text style={styles.paramRowValue}>{`${altitude} מ׳`}</Text>
          </View>
        </View>
      )}

      {/* Batteries */}
      <View style={styles.paramRow}>
        <View style={styles.cardIcon}>
          <Ionicons name="battery-full-outline" size={18} color="#0EA5E9" />
        </View>
        <View style={styles.paramRowContent}>
          <Text style={styles.paramRowLabel}>סוללות נדרשות</Text>
          <Text style={styles.paramRowValue}>{batteries}</Text>
        </View>
      </View>

      {/* ── DATA QUALITY ──────────────────────────────────────────────────── */}

      {/* Partial data notice — positioned after operational data so it qualifies
          the data the user just reviewed rather than pre-qualifying the verdict.
          Suppressed on override results (override is definitive, completeness is irrelevant). */}
      {showPartialBanner && (
        <View style={styles.partialBanner}>
          <Ionicons name="warning-outline" size={16} color="#92400E" />
          <Text style={styles.partialText}>
            ההערכה מבוססת על הנתונים הזמינים. חלק מהפרמטרים לא נבדקו.
          </Text>
        </View>
      )}

      {/* ── PRE-FLIGHT ACTION ─────────────────────────────────────────────── */}

      {/* NOTAM reminder — static, always shown.
          Action verb leads. Supporting context is subordinate.
          Entire card is tappable. Navigates to /notam (NOTAM Decoder). */}
      <TouchableOpacity
        style={styles.notamReminder}
        onPress={() => router.navigate('/(tabs)/notam')}
        activeOpacity={0.75}
      >
        <View style={styles.notamReminderLeft}>
          <View style={styles.notamIconBubble}>
            <Feather name="radio" size={16} color={colors.navy} />
          </View>
          <View style={styles.notamTextBlock}>
            <Text style={styles.notamReminderAction}>בדוק NOTAM לפני הטיסה</Text>
            <Text style={styles.notamReminderContext}>יש לבדוק לפני כל טיסה</Text>
          </View>
        </View>
        <Feather name="chevron-left" size={18} color={colors.navy} />
      </TouchableOpacity>

      {/* ── SUPPLEMENTARY CONTEXT ─────────────────────────────────────────── */}

      {/* LLM explanation — faint separator marks the transition from functional
          content to supplementary context. Clearly labeled as AI-generated. */}
      {explanation && (
        <>
          <View style={styles.sectionDivider} />
          <View style={styles.explanationCard}>
            <Text style={styles.explanationLabel}>הקשר נוסף — נוצר ב-AI</Text>
            <Text style={styles.explanationBody}>{explanation}</Text>
            <Text style={styles.explanationDisclaimer}>
              הסבר זה הוא הסברי בלבד. המערכת מעריכה סיכון — אינה מכריעה בחוקיות הטיסה.
            </Text>
          </View>
        </>
      )}

      {/* ── DISCLAIMER + ACTION ───────────────────────────────────────────── */}

      {/* Non-authoritative disclaimer — positioned above the action button so
          it contextualizes the action the user is about to take, not the verdict. */}
      <View style={styles.disclaimerBanner}>
        <Feather name="info" size={14} color={colors.graphiteMid} />
        <Text style={styles.disclaimerText}>
          זוהי הערכת סיכון בלבד ואינה החלטה סמכותית. האחריות על ההחלטה הסופית היא של המפעיל.
        </Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.confirmBtn}
          onPress={handleCheckAnotherArea}
          activeOpacity={0.85}
        >
          <Text style={styles.confirmBtnText}>בדוק אזור אחר</Text>
        </TouchableOpacity>
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:  { flex: 1, backgroundColor: colors.bg },

  // ── Header
  header:      { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  backBtn:     { width: 36, height: 36, justifyContent: 'center' },
  headerTitle: { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite },

  // ── Hero card
  decisionHero:         { marginHorizontal: 16, marginBottom: 10, borderRadius: 20, padding: 28, borderWidth: 1.5, alignItems: 'center' },
  decisionHeroGreen:    { backgroundColor: colors.safeLight,    borderColor: colors.safe },
  decisionHeroYellow:   { backgroundColor: colors.cautionLight, borderColor: colors.caution },
  decisionHeroRed:      { backgroundColor: colors.unsafeLight,  borderColor: colors.unsafe },
  verdictHeadline:      { fontFamily: 'DMSans_700Bold', fontSize: 34, letterSpacing: -0.5, marginTop: 4, marginBottom: 16, textAlign: 'center' },
  verdictHeadlineGreen: { color: colors.safe },
  verdictHeadlineYellow:{ color: colors.caution },
  verdictHeadlineRed:   { color: colors.unsafe },
  altitudeLine:         { fontFamily: 'DMSans_700Bold', fontSize: 20, marginBottom: 12 },
  altitudeLineGreen:    { color: colors.safe },
  altitudeLineRed:      { color: colors.graphite },
  reasonsList:          { gap: 6, alignSelf: 'stretch' },
  reasonItem:           { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteMid, textAlign: 'right', paddingHorizontal: 8 },

  // ── Zone badge
  zoneBadgeWrapper: { marginHorizontal: 16, marginTop: 6, marginBottom: 12 },

  // ── Forecast banner
  forecastBanner: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: '#EEF4FF', borderRadius: 12, padding: 12, marginHorizontal: 16, marginTop: 4, marginBottom: 12 },
  forecastText:   { fontFamily: 'DMSans_500Medium', fontSize: 13, color: colors.navy, textAlign: 'right', flex: 1 },

  // ── Weather block
  weatherBlock:            { marginHorizontal: 16, marginTop: 6, marginBottom: 12, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  weatherBlockHeader:      { fontFamily: 'DMSans_700Bold', fontSize: 11, color: '#94A3B8', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 14, textAlign: 'right' },
  weatherUnavailableNote:  { fontFamily: 'DMSans_400Regular', fontSize: 12, color: '#94A3B8', marginBottom: 10, textAlign: 'center' },
  weatherPillsRow:         { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weatherPill:             { flex: 1, alignItems: 'center', gap: 5 },
  weatherPillSep:          { width: 1, height: 36, backgroundColor: '#E2E8F0' },
  weatherPillValue:        { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#1E293B', textAlign: 'center' },
  weatherPillLabel:        { fontFamily: 'DMSans_400Regular', fontSize: 10, color: '#94A3B8', textAlign: 'center', letterSpacing: 0.2 },

  // ── Flight params grid
  grid:     { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginHorizontal: 16, marginBottom: 12 },
  card:     { width: '47.5%', backgroundColor: '#FFFFFF', borderRadius: 16, padding: 16, minHeight: 100, justifyContent: 'space-between', borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  cardIcon:  { width: 36, height: 36, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  cardValue: { fontFamily: 'DMSans_700Bold', fontSize: 22, color: '#1E293B', marginBottom: 2, textAlign: 'right' },
  cardLabel: { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', letterSpacing: 0.5, textTransform: 'uppercase', textAlign: 'right' },

  // ── Param rows (altitude limit + batteries — shared style)
  // Layout: row-reverse so icon (cardIcon) sits on the right (RTL leading), content stacked left.
  // Mirrors the grid card family: same border, shadow, padding, icon bubble, value font, label font.
  paramRow:        { backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 16, padding: 16, flexDirection: 'row-reverse', alignItems: 'center', gap: 12, marginBottom: 12, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  paramRowContent: { flex: 1 },
  paramRowLabel:   { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', letterSpacing: 0.5, textTransform: 'uppercase', marginBottom: 4, textAlign: 'right' },
  paramRowValue:   { fontFamily: 'DMSans_700Bold', fontSize: 22, color: '#1E293B', textAlign: 'right' },

  // ── Partial data banner
  partialBanner: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 8, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#FFFBEB', borderRadius: 10, borderWidth: 1, borderColor: '#FCD34D', marginHorizontal: 16, marginBottom: 16 },
  partialText:   { fontFamily: 'DMSans_400Regular', fontSize: 12, color: '#92400E', flex: 1, lineHeight: 18, textAlign: 'right' },

  // ── NOTAM reminder
  notamReminder:       { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 16, marginTop: 4, marginBottom: 20, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#EEF4FF', borderRadius: 16, borderWidth: 1, borderColor: '#C7D9F8' },
  notamReminderLeft:   { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, flex: 1 },
  notamIconBubble:     { width: 36, height: 36, borderRadius: 10, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  notamTextBlock:      { flex: 1 },
  notamReminderAction: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.navy, marginBottom: 2, textAlign: 'right' },
  notamReminderContext:{ fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteMid, textAlign: 'right' },

  // ── Section divider (before supplementary content)
  sectionDivider: { height: 1, backgroundColor: '#E2E8F0', marginHorizontal: 16, marginVertical: 12 },

  // ── LLM explanation — annotation style: left border only, no card background.
  // Visually minimal so it reads as supplementary prose, not a decision card.
  // Clearly distinct from the disclaimer banner below it.
  explanationCard:       { marginHorizontal: 16, marginBottom: 20, paddingRight: 14, borderRightWidth: 2, borderRightColor: '#CBD5E1' },
  explanationLabel:      { fontFamily: 'DMSans_700Bold', fontSize: 11, color: '#94A3B8', letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8, textAlign: 'right' },
  explanationBody:       { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteMid, lineHeight: 21, marginBottom: 8, textAlign: 'right' },
  explanationDisclaimer: { fontFamily: 'DMSans_400Regular', fontSize: 11, color: colors.graphiteLight, lineHeight: 16, textAlign: 'right' },

  // ── Disclaimer + action
  disclaimerBanner: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: '#F8FAFC', borderRadius: 10, borderWidth: 1, borderColor: '#E2E8F0', marginHorizontal: 16, marginBottom: 12, marginTop: 4 },
  disclaimerText:   { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteMid, flex: 1, lineHeight: 18, textAlign: 'right' },
  actions:          { paddingHorizontal: 16, gap: 10 },
  confirmBtn:       { backgroundColor: colors.navy, paddingVertical: 20, borderRadius: 18, alignItems: 'center' },
  confirmBtnText:   { fontFamily: 'DMSans_700Bold', fontSize: 18, color: '#fff' },
});
