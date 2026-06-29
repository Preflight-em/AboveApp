/**
 * Dashboard — home screen with personal summary and recent flights.
 */
import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import { type } from '@/constants/typography';
import { getFlightRecords } from '@/services/flights';
import { startImmediateCheck } from '@/services/immediateCheck';
import {
  HOME_RECENT_FLIGHTS_LIMIT,
  selectConfirmedFlights,
} from '@/utils/confirmedHistory';
import { confirmedFlightStatusLabel } from '@/utils/confirmedFlightView';
import { isRedConfirmedAgainstRecommendation } from '@/utils/flightRecords';
import type { FlightRecord } from '@/types/flight';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import { useDroneStore } from '@/stores/droneStore';
import { selectHomeDroneState, homeDroneCta } from '@/utils/homeDroneState';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { HomeGuidedTourOverlay } from '@/components/ui/HomeGuidedTourOverlay';
import { normalizePersistedFlightStatus } from '@/utils/flightStatus';
import { getLicenseLabel } from '@/constants/licenseOptions';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

// ── Helpers ───────────────────────────────────────────────────────────────────

function getVerdict(statusOrLevel?: string): { label: string; color: string; icon: string } {
  switch (normalizePersistedFlightStatus(statusOrLevel)) {
    case 'SAFE_TO_FLY':
      return { label: 'מותר לטוס', color: colors.safe, icon: 'check-circle' };
    case 'FLY_WITH_CAUTION':
      return { label: 'בזהירות', color: colors.caution, icon: 'alert-triangle' };
    case 'DO_NOT_FLY':
      return { label: 'אסור לטוס', color: colors.unsafe, icon: 'x-circle' };
    default:
      return { label: 'לא ידוע', color: colors.graphiteLight, icon: 'help-circle' };
  }
}

function formatDateShort(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  const diffDays = Math.round((
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() -
    new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  ) / 86_400_000);
  const time = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 0) return `היום ${time}`;
  if (diffDays === -1) return `אתמול ${time}`;
  return d.toLocaleDateString('he-IL', { day: 'numeric', month: 'short' });
}

function firstNameOf(fullName?: string | null): string {
  return fullName?.split(' ')[0] ?? '';
}

function greetingPrefix(): string {
  const h = new Date().getHours();
  if (h < 12) return 'בוקר טוב';
  if (h < 17) return 'צהריים טובים';
  return 'ערב טוב';
}

function pilotBadgeLabel(count: number): string {
  if (count < 50) return 'מתחיל';
  if (count <= 200) return 'פעיל';
  return 'מנוסה';
}

// Display-only shorteners — trim verbose stored values for the compact profile card.
const DRONE_BRANDS = ['DJI', 'Autel', 'Parrot'];

function shortDroneModel(model?: string | null): string {
  const m = model?.trim() ?? '';
  for (const brand of DRONE_BRANDS) {
    if (m.toLowerCase().startsWith(`${brand.toLowerCase()} `)) {
      return m.slice(brand.length).trim();
    }
  }
  return m;
}

function shortLicenseLabel(label?: string | null): string {
  const l = label?.trim() ?? '';
  const idx = l.indexOf('עד');
  return idx >= 0 ? l.slice(idx).trim() : l;
}

// ── Screen ────────────────────────────────────────────────────────────────────

export default function HomeScreen() {
  const user = useUserStore((s) => s.user);
  const hasCompletedHomeGuidedTour = useOnboardingStore((s) => s.hasCompletedHomeGuidedTour);
  const markHomeGuidedTourComplete = useOnboardingStore((s) => s.markHomeGuidedTourComplete);

  // Derive everything about the drone card from the ONE source of truth
  // (the droneStore fleet). No home-only drone state.
  const drones = useDroneStore((s) => s.drones);
  const activeDroneId = useDroneStore((s) => s.activeDroneId);
  const droneState = selectHomeDroneState(drones, activeDroneId);
  const activeDrone = droneState.activeDrone;
  const droneCta = homeDroneCta(droneState.status);
  const justAdded = useDroneStore((s) => s.justAdded);
  const clearJustAdded = useDroneStore((s) => s.clearJustAdded);

  const setCenter = useFlightStore((s) => s.setCenter);
  const setRadius = useFlightStore((s) => s.setRadius);
  const setDate = useFlightStore((s) => s.setDate);
  const setHour = useFlightStore((s) => s.setHour);
  const setCheckType = useFlightStore((s) => s.setCheckType);
  const clearAnalysis = useFlightStore((s) => s.clearAnalysis);

  const [checkLoading, setCheckLoading] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);

  // The ONE user-visible flight dataset: confirmed flights only
  // (flightConfirmed === true), already defensively filtered. Home shows the
  // latest few; the count and the cards are derived from this same array.
  const [confirmedFlights, setConfirmedFlights] = useState<FlightRecord[]>([]);
  const [flightsLoading, setFlightsLoading] = useState(false);

  // One-shot "נוסף בהצלחה" toast — shown when returning from the add-drone screen.
  const toastOpacity = useRef(new Animated.Value(0)).current;
  useFocusEffect(
    React.useCallback(() => {
      if (!justAdded) return;
      clearJustAdded();
      Animated.sequence([
        Animated.timing(toastOpacity, { toValue: 1, duration: 250, useNativeDriver: true }),
        Animated.delay(2000),
        Animated.timing(toastOpacity, { toValue: 0, duration: 350, useNativeDriver: true }),
      ]).start();
    }, [justAdded, clearJustAdded, toastOpacity]),
  );

  // Reload on focus — so Home reflects any flight just confirmed on the Summary
  // screen. Confirmed flights are the ONLY source: we fetch confirmedOnly, then
  // defensively re-filter with the shared selector so legacy/unconfirmed rows
  // can never appear. On failure we clear to an empty list — Home NEVER falls
  // back to the all-checks endpoint and never shows stale unconfirmed rows.
  useFocusEffect(
    React.useCallback(() => {
      if (!user) return;
      let cancelled = false;
      setFlightsLoading(true);
      getFlightRecords(user.id, { confirmedOnly: true })
        .then((records) => {
          if (cancelled) return;
          setConfirmedFlights(selectConfirmedFlights(records));
        })
        .catch(() => {
          if (cancelled) return;
          setConfirmedFlights([]);
        })
        .finally(() => {
          if (!cancelled) setFlightsLoading(false);
        });
      return () => { cancelled = true; };
    }, [user]),
  );

  // Count and recent cards come from the SAME confirmed-flight array.
  const confirmedFlightsCount = confirmedFlights.length;
  const recentFlights = confirmedFlights.slice(0, HOME_RECENT_FLIGHTS_LIMIT);

  const handleCheckNow = async () => {
    // Guard: a flight check requires a PRIMARY drone. The button is disabled
    // without one; even if it were somehow tapped, never start a check — the
    // prominent setup card below already guides the user to add/choose a drone.
    if (!droneState.canCheck) return;

    try {
      setCheckLoading(true);
      setCheckError(null);

      startImmediateCheck({
        setCenter,
        setRadius,
        setDate,
        setHour,
        setCheckType,
        clearAnalysis,
        navigate: () => router.push('/flight/analysis'),
      });
    } catch {
      setCheckError('לא הצלחנו להתחיל את בדיקת הטיסה. נסה שוב.');
    } finally {
      setCheckLoading(false);
    }
  };

  const licenseLabel = getLicenseLabel(user?.licenseType);

  // Label shown in the compact "רחפן" stat — brand prefix trimmed so it fits nicely.
  const primaryDroneLabel = activeDrone
    ? (shortDroneModel(`${activeDrone.manufacturer} ${activeDrone.model}`) || activeDrone.name)
    : null;
  const showHomeGuidedTour = droneState.status === 'ready' && !hasCompletedHomeGuidedTour;

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Header ──────────────────────────────────────────────────── */}
        <View style={styles.header}>
          <Image
            source={require('../../assets/app logo.png')}
            style={styles.logo}
            resizeMode="contain"
          />
          <TouchableOpacity
            style={styles.profileBtn}
            onPress={() => router.push('/(tabs)/profile')}
            activeOpacity={0.7}
          >
            <Feather name="user" size={20} color={colors.graphiteMid} />
          </TouchableOpacity>
        </View>

        {/* ── Greeting ─────────────────────────────────────────────────── */}
        <View style={styles.greetingBlock}>
          <Text style={styles.greeting}>
            {greetingPrefix()}{user ? `, ${firstNameOf(user.name)}` : ''}
          </Text>
        </View>

        {/* ── Primary & secondary actions ──────────────────────────────── */}
        <View style={styles.actionsCol}>
          {/* Primary — immediate, location-based check. The main action. */}
          <TouchableOpacity
            style={[styles.primaryCard, !droneState.canCheck && styles.primaryCardDisabled]}
            onPress={handleCheckNow}
            disabled={checkLoading || !droneState.canCheck}
            activeOpacity={0.9}
            accessibilityRole="button"
            accessibilityLabel="בדוק עכשיו — בדיקה מהירה לפי המיקום והתנאים בזמן אמת"
            accessibilityState={{ disabled: checkLoading || !droneState.canCheck }}
          >
            {checkLoading ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <>
                <View style={styles.primaryIconWrap}>
                  <Feather name="navigation" size={22} color="#fff" />
                </View>
                <View style={styles.actionTextCol}>
                  <Text style={styles.primaryTitle}>בדוק עכשיו</Text>
                  <Text style={styles.primarySubtitle} numberOfLines={2}>
                    בדיקה מהירה לפי המיקום והתנאים בזמן אמת
                  </Text>
                </View>
                <Feather name="chevron-left" size={20} color="rgba(255,255,255,0.65)" />
              </>
            )}
          </TouchableOpacity>

          {/* Secondary — advanced planning flow. Lighter, outline style. */}
          <TouchableOpacity
            style={styles.secondaryCard}
            onPress={() => router.push('/(tabs)/planning')}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel="תכנן טיסה — בדיקה מראש לפי מיקום, תאריך ושעה"
          >
            <View style={styles.secondaryIconWrap}>
              <Feather name="calendar" size={20} color={colors.navy} />
            </View>
            <View style={styles.actionTextCol}>
              <View style={styles.secondaryTitleRow}>
                <Text style={styles.secondaryTitle}>תכנן טיסה</Text>
                <View style={styles.advChip}>
                  <Text style={styles.advChipText}>מתקדם</Text>
                </View>
              </View>
              <Text style={styles.secondarySubtitle} numberOfLines={2}>
                בדיקה מראש לפי מיקום, תאריך ושעה
              </Text>
            </View>
            <Feather name="chevron-left" size={18} color={colors.graphiteLight} />
          </TouchableOpacity>
        </View>

        {/* ── Drone setup state — prominent, calm setup step (not an error) ── */}
        {droneCta && (
          <View style={styles.setupCard}>
            <View style={styles.setupHeaderRow}>
              <View style={styles.setupIcon}>
                <Feather
                  name={droneState.status === 'no-drones' ? 'plus-circle' : 'radio'}
                  size={22}
                  color={colors.skyBlue}
                />
              </View>
              <View style={styles.actionTextCol}>
                <Text style={styles.setupTitle}>{droneCta.title}</Text>
                <Text style={styles.setupSubtitle} numberOfLines={2}>{droneCta.subtitle}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.setupCta}
              onPress={() => router.push(droneCta.route)}
              activeOpacity={0.9}
              accessibilityRole="button"
              accessibilityLabel={droneCta.label}
            >
              <Text style={styles.setupCtaText}>{droneCta.label}</Text>
              <Feather name="chevron-left" size={18} color="#fff" />
            </TouchableOpacity>
            {droneState.status === 'no-drones' && (
              <Text style={styles.setupHelper}>
                לאחר ההוספה הרחפן יופיע כאן כברירת המחדל לבדיקה
              </Text>
            )}
          </View>
        )}

        {/* ── Check startup error ──────────────────────────────────────── */}
        {checkError && (
          <View style={styles.errorBox}>
            <Feather name="map-pin" size={14} color={colors.skyBlue} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.errorText}>{checkError}</Text>
            </View>
          </View>
        )}

        {/* ── Personal profile card (drone shown inline, as before) ─────── */}
        {user && (
          <View style={styles.profileCard}>
            <View style={styles.profileCardHeader}>
              <Feather name="user" size={15} color={colors.navy} />
              <View style={styles.profileNameRow}>
                <Text style={styles.profileCardTitle}>
                  {user.name?.trim() || 'שם המשתמש'}
                </Text>
                <View style={styles.profileBadge}>
                  <Text style={styles.profileBadgeText}>{pilotBadgeLabel(confirmedFlightsCount)}</Text>
                </View>
              </View>
            </View>
            <View style={styles.profileCardRow}>
              {licenseLabel && (
                <View style={styles.profileStat}>
                  <Feather name="award" size={14} color={colors.graphiteLight} />
                  <View style={styles.profileStatTextCol}>
                    <Text style={styles.profileStatLabel}>רישיון</Text>
                    <Text
                      style={styles.profileStatValue}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {shortLicenseLabel(licenseLabel)}
                    </Text>
                  </View>
                </View>
              )}
              {primaryDroneLabel && (
                <View style={styles.profileStat}>
                  <Feather name="radio" size={14} color={colors.graphiteLight} />
                  <View style={styles.profileStatTextCol}>
                    <Text style={styles.profileStatLabel}>רחפן</Text>
                    <Text
                      style={styles.profileStatValue}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.85}
                    >
                      {primaryDroneLabel}
                    </Text>
                  </View>
                </View>
              )}
              <TouchableOpacity
                style={styles.profileStat}
                onPress={() => router.push('/(tabs)/log?mode=confirmed')}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`סך הכל טיסות מתועדות: ${confirmedFlightsCount}. הצגת היסטוריית טיסות`}
              >
                <Feather name="check-circle" size={14} color={colors.graphiteLight} />
                <View>
                  <Text style={styles.profileStatLabel}>סה״כ טיסות</Text>
                  <Text style={styles.profileStatValue}>{confirmedFlightsCount}</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* ── Recent flights ───────────────────────────────────────────── */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>טיסות אחרונות</Text>
          <TouchableOpacity
            onPress={() => router.push('/(tabs)/log?mode=confirmed')}
            activeOpacity={0.7}
          >
            <Text style={styles.seeAll}>כל הטיסות</Text>
          </TouchableOpacity>
        </View>

        {flightsLoading ? (
          <View style={styles.flightsPlaceholder}>
            <ActivityIndicator size="small" color={colors.graphiteLight} />
          </View>
        ) : recentFlights.length === 0 ? (
          <View style={styles.emptyFlights}>
            <Feather name="navigation" size={28} color={colors.graphiteLight} />
            <Text style={styles.emptyFlightsText}>עדיין אין טיסות מתועדות</Text>
            <Text style={styles.emptyFlightsHint}>
              לאחר שתאשר שביצעת טיסה, היא תופיע כאן.
            </Text>
          </View>
        ) : (
          <View style={styles.flightsList}>
            {recentFlights.map((item) => {
              // The original recommendation recorded at check time — never
              // recomputed, so a red confirmed flight stays red.
              const verdict     = getVerdict(item.status ?? undefined);
              const againstRec  = isRedConfirmedAgainstRecommendation(item);
              const confirmedLabel = confirmedFlightStatusLabel(item);
              const name    = item.name ?? item.locationName ?? 'מיקום לא ידוע';
              const dateStr = item.flightConfirmedAt ?? item.createdAt;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.flightCard, { borderLeftColor: verdict.color }]}
                  onPress={() => router.push(`/flight/${item.id}`)}
                  activeOpacity={0.9}
                  accessibilityRole="button"
                  accessibilityLabel={`${confirmedLabel}, ${name}, ${verdict.label}, ${formatDateShort(dateStr)}`}
                >
                  <View style={styles.flightCardLeft}>
                    <View style={styles.verdictRow}>
                      <Feather name={verdict.icon as any} size={14} color={verdict.color} />
                      <Text style={[styles.verdictLabel, { color: verdict.color }]}>
                        {verdict.label}
                      </Text>
                    </View>
                    <Text style={styles.flightName} numberOfLines={1}>{name}</Text>
                    <Text style={styles.flightDate}>{formatDateShort(dateStr)}</Text>
                    <View style={styles.confirmRow}>
                      <Feather
                        name={againstRec ? 'alert-triangle' : 'check-circle'}
                        size={12}
                        color={againstRec ? colors.unsafe : colors.safe}
                      />
                      <Text
                        style={[
                          styles.confirmLabel,
                          { color: againstRec ? colors.unsafe : colors.safe },
                        ]}
                      >
                        {confirmedLabel}
                      </Text>
                    </View>
                  </View>
                  <Feather name="chevron-left" size={16} color={colors.graphiteLight} />
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* ── Success toast ────────────────────────────────────────────────── */}
      <Animated.View
        pointerEvents="none"
        style={[styles.toast, { opacity: toastOpacity }]}
      >
        <Feather name="check-circle" size={16} color="#fff" />
        <Text style={styles.toastText}>הרחפן נוסף בהצלחה</Text>
      </Animated.View>

      <HomeGuidedTourOverlay
        visible={showHomeGuidedTour}
        onDone={markHomeGuidedTourComplete}
      />
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingTop: TOP_PAD + 12, paddingHorizontal: 20, paddingBottom: 40 },

  // Header
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  logo: { height: 44, width: 120 },
  profileBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },

  // Greeting
  greetingBlock: { marginBottom: 20 },
  greeting: { ...type.title2, color: colors.graphite, textAlign: 'right' },

  // Primary & secondary actions — stacked cards with a strong hierarchy.
  actionsCol: { gap: 12, marginBottom: 16 },
  actionTextCol: { flex: 1, minWidth: 0 },

  // Primary — dominant filled navy card (the main action on the screen).
  primaryCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 14,
    minHeight: 76,
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: colors.navy,
    shadowColor: colors.navy,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 14,
    elevation: 5,
  },
  primaryCardDisabled: { backgroundColor: colors.graphiteLight, shadowOpacity: 0, elevation: 0 },
  primaryIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryTitle: { ...type.headline, color: '#fff', textAlign: 'right' },
  primarySubtitle: { ...type.footnote, color: 'rgba(255,255,255,0.78)', textAlign: 'right', marginTop: 2 },

  // Secondary — lighter outline card; reads as an advanced feature.
  secondaryCard: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 14,
    minHeight: 72,
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  secondaryIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: colors.skyBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryTitleRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  secondaryTitle: { ...type.headline, color: colors.navy, textAlign: 'right' },
  secondarySubtitle: { ...type.footnote, color: colors.graphiteMid, textAlign: 'right', marginTop: 2 },
  advChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
    backgroundColor: colors.skyBlueLight,
    borderWidth: 1,
    borderColor: '#BAE6FD',
  },
  advChipText: { fontFamily: 'DMSans_500Medium', fontSize: 10, color: colors.navyMid, lineHeight: 14 },

  // Drone setup card — prominent but calm (a setup step, not an error).
  setupCard: {
    backgroundColor: colors.skyBlueLight,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    padding: 16,
    marginBottom: 16,
    gap: 12,
  },
  setupHeaderRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 12 },
  setupIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setupTitle: { ...type.headline, color: colors.navy, textAlign: 'right' },
  setupSubtitle: { ...type.footnote, color: colors.navyMid, textAlign: 'right', marginTop: 2 },
  setupCta: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    borderRadius: 14,
    backgroundColor: colors.navy,
  },
  setupCtaText: { ...type.headline, color: '#fff', fontSize: 15 },
  setupHelper: { ...type.caption1, color: colors.navyMid, textAlign: 'right' },

  // Error
  errorBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 16, backgroundColor: colors.skyBlueLight, padding: 12, borderRadius: 12 },
  errorText: { ...type.footnote, color: colors.skyBlueDark, flex: 1, textAlign: 'right' },

  // Profile card
  profileCard: { backgroundColor: colors.surface, borderRadius: 18, padding: 16, marginBottom: 24, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  profileCardHeader: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 14 },
  profileNameRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, flex: 1 },
  profileCardTitle: { ...type.subhead, color: colors.navy, textAlign: 'right' },
  profileBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.skyBlueLight, borderWidth: 1, borderColor: '#BAE6FD', alignItems: 'center', justifyContent: 'center' },
  profileBadgeText: { fontFamily: 'DMSans_500Medium', fontSize: 10, color: colors.navyMid, lineHeight: 14 },
  profileCardRow: { flexDirection: 'row-reverse', gap: 12 },
  profileStat: { flex: 1, minWidth: 0, flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 8 },
  profileStatTextCol: { flex: 1, minWidth: 0 },
  profileStatLabel: { ...type.caption1, color: colors.graphiteLight, marginBottom: 1, textAlign: 'right' },
  profileStatValue: { ...type.subhead, color: colors.graphite, textAlign: 'right' },

  // Success toast
  toast:     { position: 'absolute', bottom: 28, alignSelf: 'center', flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: colors.safe, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 999, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 6 },
  toastText: { ...type.subhead, color: '#fff', fontFamily: 'DMSans_700Bold' },

  // Section header
  sectionHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { ...type.headline, color: colors.graphite, textAlign: 'right' },
  seeAll: { ...type.footnote, color: colors.skyBlue },

  // Flights
  flightsPlaceholder: { alignItems: 'center', paddingVertical: 32 },
  emptyFlights: { alignItems: 'center', backgroundColor: colors.surface, borderRadius: 18, paddingVertical: 32, gap: 8, borderWidth: 1, borderColor: colors.border },
  emptyFlightsText: { ...type.subhead, color: colors.graphiteMid, textAlign: 'right' },
  emptyFlightsHint: { ...type.footnote, color: colors.graphiteLight, textAlign: 'right' },
  flightsList: { gap: 10 },

  flightCard: { backgroundColor: colors.surface, borderRadius: 16, borderLeftWidth: 4, paddingVertical: 14, paddingRight: 16, paddingLeft: 14, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 5, elevation: 2 },
  flightCardLeft: { flex: 1, gap: 3 },
  verdictRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, marginBottom: 2 },
  verdictLabel: { fontFamily: 'DMSans_700Bold', fontSize: 13, textAlign: 'right' },
  flightName: { ...type.subhead, color: colors.graphite, textAlign: 'right' },
  flightDate: { ...type.caption1, color: colors.graphiteLight, textAlign: 'right' },
  confirmRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, marginTop: 2 },
  confirmLabel: { fontFamily: 'DMSans_700Bold', fontSize: 11, textAlign: 'right' },
});
