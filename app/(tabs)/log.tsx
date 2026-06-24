/**
 * History screen — decision-support tool for past flight checks.
 *
 * Each card answers immediately:
 *   1. Can I fly here?        → verdict (colored, prominent)
 *   2. How high?              → altitude line (when persisted)
 *   3. Where?                 → location name
 *   4. Is this still fresh?   → relevance badge
 *   5. Can I act now?         → "בדוק שוב" directly on the card
 */
import React, { useState } from 'react';
import {
  Alert,
  StyleSheet,
  Text,
  View,
  FlatList,
  ScrollView,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { router, useFocusEffect, useGlobalSearchParams, useLocalSearchParams } from 'expo-router';
import colors from '@/constants/colors';
import api from '@/services/api';
import { getFlightRecords } from '@/services/flights';
import { useFlightStore } from '@/stores/flightStore';
import { useUserStore } from '@/stores/userStore';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { ErrorScreen } from '@/components/ui/ErrorScreen';
import { normalizePersistedFlightStatus } from '@/utils/flightStatus';
import { HISTORY_TITLE, resolveHistoryMode } from '@/utils/historyMode';
import { confirmedFlightStatusLabel } from '@/utils/confirmedFlightView';
import { isRedConfirmedAgainstRecommendation } from '@/utils/flightRecords';
import { selectConfirmedHistory } from '@/utils/confirmedHistory';
import type { FlightRecord } from '@/types/flight';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

// ── Type guard ────────────────────────────────────────────────────────────────

function isValidFlight(f: unknown): f is {
  id: string;
  name?: string;
  locationName?: string;
  createdAt: string;
  flightDate?: string;
  status?: string;
  polygon?: unknown[];
  center_lat?: number;
  center_lon?: number;
  radius_m?: number;
  checkType?: string;
  log?: any;
  permittedAltitude?: number;
  maxAltitude?: number;
  altitude?: number;
} {
  return typeof f === 'object' && f !== null && 'id' in f && 'createdAt' in f;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getEntryType(item: any): 'immediate' | 'planned' {
  if (item.checkType === 'planned')   return 'planned';
  if (item.checkType === 'immediate') return 'immediate';
  const polyLen = Array.isArray(item.polygon) ? item.polygon.length : 0;
  return polyLen >= 4 ? 'planned' : 'immediate';
}

/**
 * Formats a date string for Hebrew display, handling both past and future dates.
 * e.g. "היום 14:32", "אתמול 09:00", "מחר 08:30", "12 מרץ 10:00"
 */
function formatDateHebrew(dateStr: string): string {
  const d = new Date(dateStr);
  if (!dateStr || isNaN(d.getTime())) return 'תאריך לא זמין';
  const now = new Date();
  const todayMidnight  = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetMidnight = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round(
    (targetMidnight.getTime() - todayMidnight.getTime()) / 86_400_000,
  );
  const timeStr = d.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });

  if (diffDays === 0)  return `היום ${timeStr}`;
  if (diffDays === -1) return `אתמול ${timeStr}`;
  if (diffDays === 1)  return `מחר ${timeStr}`;
  return `${d.toLocaleDateString('he-IL', { day: 'numeric', month: 'short' })} ${timeStr}`;
}

/**
 * Returns the primary time context line for a card.
 * - Planned:   "לטיסה: מחר 09:00"
 * - Immediate: "נבדק: היום 14:32"
 */
function getTimeContext(item: any): string {
  if (getEntryType(item) === 'planned' && item.flightDate) {
    return `נבדק עבור: ${formatDateHebrew(item.flightDate)}`;
  }
  return `נבדק: ${formatDateHebrew(item.createdAt)}`;
}

/**
 * A history entry is "עדכני" if its data is still practically usable:
 * - Immediate: weather data is reliable for ~2 hours after check
 * - Planned:   flight date must be in the future AND check done within 24h
 *   (NOTAM data can change daily)
 */
function isRelevant(item: any): boolean {
  const now      = Date.now();
  const ageHours = (now - new Date(item.createdAt).getTime()) / 3_600_000;

  if (getEntryType(item) === 'immediate') {
    return ageHours <= 2;
  }
  // Planned
  if (item.flightDate && new Date(item.flightDate).getTime() < now) {
    return false; // flight window passed
  }
  return ageHours <= 24;
}

/** Maps status to Hebrew verdict label, accent color, and icon. */
function getVerdict(status?: string): { label: string; color: string; icon: string } {
  switch (normalizePersistedFlightStatus(status)) {
    case 'SAFE_TO_FLY':
      return { label: 'מותר לטוס',     color: colors.safe,          icon: 'check-circle'   };
    case 'FLY_WITH_CAUTION':
      return { label: 'מותר בזהירות', color: colors.caution,        icon: 'alert-triangle' };
    case 'DO_NOT_FLY':
      return { label: 'אסור לטוס',     color: colors.unsafe,         icon: 'x-circle'       };
    default:
      return { label: 'לא ידוע',        color: colors.graphiteLight,  icon: 'help-circle'    };
  }
}

// ── Filter bar config ─────────────────────────────────────────────────────────

type Filter = 'all' | 'starred' | 'immediate' | 'planned';

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all',       label: 'הכל' },
  { key: 'starred',   label: 'מסומנים' },
  { key: 'immediate', label: 'בדיקה מיידית' },
  { key: 'planned',   label: 'תכנון מראש' },
];

// ── Screen component ──────────────────────────────────────────────────────────

export default function LogScreen() {
  const user      = useUserStore((s) => s.user);
  // 'confirmed' when opened from the Home "סה״כ טיסות" card; 'all' otherwise.
  //
  // ROOT CAUSE OF THE CONFIRMED-HISTORY BUG: on a nested tab route, expo-router's
  // useLocalSearchParams can return the params empty/stale, so `mode=confirmed`
  // was lost, resolveHistoryMode() fell back to 'all', and the screen rendered
  // every completed check (the all-checks branch) — the previous defensive
  // filter lived only inside the confirmed branch, which never executed. Merge
  // the global URL params (local takes precedence) so confirmed mode is reliable.
  const localParams  = useLocalSearchParams<{ mode?: string; confirmedOnly?: string }>();
  const globalParams = useGlobalSearchParams<{ mode?: string; confirmedOnly?: string }>();
  const mode      = resolveHistoryMode({
    mode:          localParams.mode ?? globalParams.mode,
    confirmedOnly: localParams.confirmedOnly ?? globalParams.confirmedOnly,
  });
  const isConfirmedMode = mode === 'confirmed';

  // Re-check stores — mirrors logic in /flight/[id].tsx
  const setCenter = useFlightStore((s) => s.setCenter);
  const setRadius = useFlightStore((s) => s.setRadius);
  const setDate   = useFlightStore((s) => s.setDate);
  const setHour   = useFlightStore((s) => s.setHour);
  const setCheckType = useFlightStore((s) => s.setCheckType);

  const [flights, setFlights]           = useState<any[]>([]);
  // Confirmed-flight rows (typed, normalized) — only used in confirmed mode.
  const [confirmedFlights, setConfirmedFlights] = useState<FlightRecord[]>([]);
  const [loading, setLoading]           = useState(true);
  const [error, setError]               = useState<string | null>(null);
  // Starring is local UI state — not yet persisted to backend
  const [starred, setStarred]           = useState<Set<string>>(new Set());
  const [activeFilter, setActiveFilter] = useState<Filter>('all');

  const toggleStar = (id: string) =>
    setStarred((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });

  const loadFlights = async () => {
    if (!user) return;
    setError(null);
    setLoading(true);

    if (isConfirmedMode) {
      // Confirmed mode is strictly isolated: drop any all-check state so it can
      // never render, issue ONLY the confirmed-only request, and never fall back
      // to unconfirmed checks.
      setFlights([]);
      try {
        const records = await getFlightRecords(user.id, { confirmedOnly: true });
        // Defensive: trust nothing the server returns — only flight_confirmed === true
        // may appear here (legacy/missing/null/false are excluded).
        const confirmed = selectConfirmedHistory(records);
        if (__DEV__) {
          const includedIds = new Set(confirmed.map((r) => r.id));
          console.log('[ConfirmedHistory] rows from API:', records.length, '→ after defensive filter:', confirmed.length);
          records.forEach((r) => console.log('[ConfirmedHistory]', {
            mode,
            id: r.id,
            rawFlightConfirmed: r.flightConfirmed,
            normalizedFlightConfirmed: r.flightConfirmed === true,
            included: includedIds.has(r.id),
          }));
        }
        setConfirmedFlights(confirmed);
      } catch (err) {
        // Never reuse stale/previous confirmed data on failure.
        setConfirmedFlights([]);
        setError('לא הצלחנו לטעון את היסטוריית הטיסות.');
        console.error('[History:confirmed]', err);
      }
      setLoading(false);
      return;
    }

    // All-check mode — drop any confirmed-only state so it can never leak across.
    setConfirmedFlights([]);
    const res = await api.get<unknown[]>(`/flights?userId=${user.id}`);
    if (res.error) {
      setError(res.error.message);
      console.error('[History]', res.error);
    } else {
      setFlights(Array.isArray(res.data) ? res.data.filter(isValidFlight) : []);
    }
    setLoading(false);
  };

  useFocusEffect(React.useCallback(() => { loadFlights(); }, [user, isConfirmedMode]));

  /**
   * Direct re-check from the history card.
   * Mirrors the handleRecheck logic in /flight/[id].tsx to avoid an extra tap.
   */
  const handleRecheck = (item: any) => {
    // Prefer new DB columns; fall back to first polygon point for old records.
    const lat = item.center_lat ?? item.polygon?.[0]?.latitude  ?? parseFloat(item.latitude  ?? '');
    const lon = item.center_lon ?? item.polygon?.[0]?.longitude ?? parseFloat(item.longitude ?? '');
    if (!isFinite(lat) || !isFinite(lon)) {
      Alert.alert('מיקום חסר', 'לא ניתן לבצע בדיקה חוזרת — המיקום המקורי לא שמור בבדיקה זו.');
      return;
    }
    setCenter({ latitude: lat, longitude: lon });
    setRadius(item.radius_m ?? 50);

    if (getEntryType(item) === 'immediate') {
      const now = new Date();
      setDate(now);
      setHour(now.getHours());
      setCheckType('immediate');
      router.push('/flight/analysis');
    } else {
      setCheckType('planned');
      router.push('/(tabs)/planning?requireDatePick=1');
    }
  };

  const getDisplayName = (item: any) =>
    item.name || item.locationName || 'מיקום לא ידוע';

  // Starred entries float to top; within each group, original server order is preserved
  const sortedFlights = [
    ...flights.filter((f) =>  starred.has(f.id)),
    ...flights.filter((f) => !starred.has(f.id)),
  ];

  const filteredFlights = sortedFlights.filter((f) => {
    if (activeFilter === 'starred')   return starred.has(f.id);
    if (activeFilter === 'immediate') return getEntryType(f) === 'immediate';
    if (activeFilter === 'planned')   return getEntryType(f) === 'planned';
    return true;
  });

  // ── Card renderer ───────────────────────────────────────────────────────────

  const renderItem = ({ item }: { item: any }) => {
    const normalizedStatus = normalizePersistedFlightStatus(item.status);
    const verdict   = getVerdict(item.status);
    const isStarred = starred.has(item.id);
    const isPlanned = getEntryType(item) === 'planned';
    const isDenied  = normalizedStatus === 'DO_NOT_FLY';
    const relevant  = isRelevant(item);
    const timeCtx   = getTimeContext(item);

    // Altitude: read from saved field (populated once summary.tsx save includes it)
    const altitudeVal: number | null =
      item.permittedAltitude ?? item.maxAltitude ?? item.altitude ?? null;

    // Stale cards: muted left border signals "old data" without hiding the re-check action
    const cardBorderColor = relevant ? verdict.color : colors.border;

    return (
      <TouchableOpacity
        style={[styles.card, { borderLeftColor: cardBorderColor }]}
        onPress={() => router.push(`/flight/${item.id}`)}
        activeOpacity={0.95}
      >
        {/* ── Verdict row + star ─────────────────────────────────────────── */}
        <View style={styles.cardTopRow}>
          <View style={styles.verdictRow}>
            <Feather name={verdict.icon as any} size={18} color={relevant ? verdict.color : colors.graphiteLight} />
            <Text style={[styles.verdictText, { color: relevant ? verdict.color : colors.graphiteMid }]}>
              {verdict.label}
            </Text>
          </View>
          <TouchableOpacity onPress={() => toggleStar(item.id)} style={styles.starBtn} activeOpacity={0.7}>
            <Feather name="star" size={18} color={isStarred ? '#F59E0B' : colors.graphiteLight} />
          </TouchableOpacity>
        </View>

        {/* ── Altitude (only when available and not denied) ──────────────── */}
        {!isDenied && altitudeVal !== null && (
          <Text style={[styles.altitudeLine, { color: relevant ? verdict.color : colors.graphiteMid }]}>
            {`עד ${altitudeVal} מ׳`}
          </Text>
        )}

        {/* ── Location ──────────────────────────────────────────────────── */}
        <Text style={styles.locationText} numberOfLines={1}>
          {getDisplayName(item)}
        </Text>

        {/* ── Time context ──────────────────────────────────────────────── */}
        <Text style={styles.timeText}>{timeCtx}</Text>

        {/* ── Tags: entry type + relevance ──────────────────────────────── */}
        <View style={styles.tagsRow}>
          <View style={[styles.entryTag, isPlanned ? styles.entryTagPlanned : styles.entryTagImmediate]}>
            <Text style={[styles.entryTagText, isPlanned ? styles.entryTagTextPlanned : styles.entryTagTextImmediate]}>
              {isPlanned ? 'תכנון מראש' : 'בדיקה מיידית'}
            </Text>
          </View>
          <View style={[styles.relevanceBadge, relevant ? styles.relevanceBadgeActive : styles.relevanceBadgeStale]}>
            <Text style={[styles.relevanceBadgeText, relevant ? styles.relevanceBadgeTextActive : styles.relevanceBadgeTextStale]}>
              {relevant ? 'עדכני' : 'לא עדכני'}
            </Text>
          </View>
        </View>

        {/* ── Stale hint — only for non-relevant entries ────────────────── */}
        {!relevant && (
          <Text style={styles.staleHint}>הבדיקה אינה עדכנית — מומלץ לבדוק שוב</Text>
        )}

        {/* ── Divider ───────────────────────────────────────────────────── */}
        <View style={styles.divider} />

        {/* ── Primary action ────────────────────────────────────────────── */}
        <TouchableOpacity
          style={[styles.recheckBtn, !relevant && styles.recheckBtnStale]}
          onPress={() => handleRecheck(item)}
          activeOpacity={0.82}
        >
          <Text style={styles.recheckBtnText}>{relevant ? 'בדוק שוב' : 'בדוק שוב עכשיו'}</Text>
          <Feather name="refresh-cw" size={13} color="#fff" />
        </TouchableOpacity>
      </TouchableOpacity>
    );
  };

  // ── Confirmed-flight card renderer ───────────────────────────────────────────

  const renderConfirmedItem = ({ item }: { item: FlightRecord }) => {
    // The original recommendation recorded at check time — never recomputed.
    const verdict        = getVerdict(item.status ?? undefined);
    const againstRec     = isRedConfirmedAgainstRecommendation(item);
    const confirmedLabel = confirmedFlightStatusLabel(item);
    const locationName   = item.name || item.locationName || 'מיקום לא ידוע';
    const whenStr        = formatDateHebrew(item.flightConfirmedAt ?? item.createdAt);

    return (
      <TouchableOpacity
        style={[styles.card, { borderLeftColor: verdict.color }]}
        onPress={() => router.push(`/flight/${item.id}`)}
        activeOpacity={0.95}
        accessibilityRole="button"
        accessibilityLabel={`${confirmedLabel}, ${locationName}, ${verdict.label}, ${whenStr}`}
      >
        {/* ── Original recommendation (kept red for red flights) ──────────── */}
        <View style={styles.verdictRow}>
          <Feather name={verdict.icon as any} size={18} color={verdict.color} />
          <Text style={[styles.verdictText, { color: verdict.color }]}>{verdict.label}</Text>
        </View>

        {/* ── Location + when ────────────────────────────────────────────── */}
        <Text style={styles.locationText} numberOfLines={1}>{locationName}</Text>
        <Text style={styles.timeText}>{`תועדה: ${whenStr}`}</Text>

        {/* ── Confirmation badge ─────────────────────────────────────────── */}
        <View style={styles.tagsRow}>
          <View style={[styles.flightTag, againstRec ? styles.flightTagAgainst : styles.flightTagDone]}>
            <Feather
              name={againstRec ? 'alert-triangle' : 'check-circle'}
              size={13}
              color={againstRec ? colors.unsafe : colors.safe}
            />
            <Text style={[styles.flightTagText, againstRec ? styles.flightTagTextAgainst : styles.flightTagTextDone]}>
              {confirmedLabel}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  // ── Render ──────────────────────────────────────────────────────────────────

  if (loading) return <LoadingScreen />;
  if (error)   return <ErrorScreen message={error} onRetry={loadFlights} />;

  if (isConfirmedMode) {
    return (
      <View style={[styles.container, { paddingTop: TOP_PAD }]}>
        <View style={styles.header}>
          <Text style={styles.title}>{HISTORY_TITLE.confirmed}</Text>
        </View>

        {confirmedFlights.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Feather name="navigation" size={42} color={colors.graphiteLight} />
            <Text style={styles.emptyTitle}>עדיין אין טיסות מתועדות</Text>
            <Text style={styles.emptySubtext}>לאחר שתאשר שביצעת טיסה, היא תופיע כאן.</Text>
            <TouchableOpacity
              style={styles.emptyBtn}
              onPress={() => router.push('/(tabs)')}
              activeOpacity={0.85}
              accessibilityRole="button"
              accessibilityLabel="חזרה למסך הבית"
            >
              <Text style={styles.emptyBtnText}>חזרה למסך הבית</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={confirmedFlights}
            keyExtractor={(item) => item.id}
            renderItem={renderConfirmedItem}
            contentContainerStyle={styles.listContent}
          />
        )}
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: TOP_PAD }]}>
      <View style={styles.header}>
        <Text style={styles.title}>היסטוריה</Text>
      </View>

      {/* Filter chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        {FILTERS.map(({ key, label }) => (
          <TouchableOpacity
            key={key}
            style={[styles.filterChip, activeFilter === key && styles.filterChipActive]}
            onPress={() => setActiveFilter(key)}
            activeOpacity={0.75}
          >
            <Text style={[styles.filterChipText, activeFilter === key && styles.filterChipTextActive]}>
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Session-star notice — shown only once a star is set */}
      {starred.size > 0 && (
        <View style={styles.starNotice}>
          <Feather name="info" size={11} color={colors.graphiteLight} />
          <Text style={styles.starNoticeText}>כוכביות זמניות לסשן הנוכחי בלבד</Text>
        </View>
      )}

      {flights.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Feather name="clock" size={42} color={colors.graphiteLight} />
          <Text style={styles.emptyTitle}>אין בדיקות קודמות</Text>
          <Text style={styles.emptySubtext}>בצע את הבדיקה הראשונה שלך</Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => router.push('/(tabs)')}
            activeOpacity={0.85}
          >
            <Text style={styles.emptyBtnText}>בדוק עכשיו</Text>
          </TouchableOpacity>
        </View>
      ) : filteredFlights.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>אין תוצאות</Text>
          <Text style={styles.emptySubtext}>נסה לשנות את הסינון הנבחר</Text>
        </View>
      ) : (
        <FlatList
          data={filteredFlights}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.listContent}
        />
      )}

    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  header:    { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16 },
  title:     { fontFamily: 'DMSans_700Bold', fontSize: 28, color: colors.graphite, textAlign: 'center' },

  filterRow:            { paddingHorizontal: 16, paddingBottom: 12, gap: 8, flexDirection: 'row' },
  filterChip:           { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  filterChipActive:     { backgroundColor: colors.navy, borderColor: colors.navy },
  filterChipText:       { fontFamily: 'DMSans_500Medium', fontSize: 13, color: colors.graphiteMid },
  filterChipTextActive: { color: '#fff' },

  listContent: { paddingHorizontal: 16, paddingBottom: 40, gap: 14 },

  starNotice:     { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 20, paddingBottom: 8 },
  starNoticeText: { fontFamily: 'DMSans_400Regular', fontSize: 11, color: colors.graphiteLight },

  // ── Decision card ───────────────────────────────────────────────────────
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderLeftWidth: 4,
    // borderLeftColor set dynamically from verdict.color
    paddingTop: 18,
    paddingBottom: 16,
    paddingRight: 18,
    paddingLeft: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 3,
  },

  cardTopRow:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  verdictRow:  { flexDirection: 'row', alignItems: 'center', gap: 7 },
  verdictText: { fontFamily: 'DMSans_700Bold', fontSize: 22 },
  starBtn:     { padding: 4 },

  altitudeLine: { fontFamily: 'DMSans_700Bold', fontSize: 17, marginBottom: 6 },
  locationText: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.graphite, marginBottom: 3 },
  timeText:     { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteMid, marginBottom: 10 },

  tagsRow:               { flexDirection: 'row', gap: 8, alignItems: 'center', marginBottom: 14 },
  entryTag:              { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  entryTagImmediate:     { backgroundColor: colors.skyBlueLight },
  entryTagPlanned:       { backgroundColor: '#E8EEF5' },
  entryTagText:          { fontFamily: 'DMSans_500Medium', fontSize: 11, letterSpacing: 0.2 },
  entryTagTextImmediate: { color: colors.skyBlueDark },
  entryTagTextPlanned:   { color: colors.navyMid },

  // ── Confirmed-flight badge ──────────────────────────────────────────────
  flightTag:            { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 8 },
  flightTagDone:        { backgroundColor: colors.safeLight },
  flightTagAgainst:     { backgroundColor: colors.unsafeLight },
  flightTagText:        { fontFamily: 'DMSans_700Bold', fontSize: 12 },
  flightTagTextDone:    { color: colors.safe },
  flightTagTextAgainst: { color: colors.unsafe },

  relevanceBadge:           { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  relevanceBadgeActive:     { backgroundColor: colors.safeLight },
  relevanceBadgeStale:      { backgroundColor: colors.surfaceElevated },
  relevanceBadgeText:       { fontFamily: 'DMSans_500Medium', fontSize: 11 },
  relevanceBadgeTextActive: { color: colors.safe },
  relevanceBadgeTextStale:  { color: colors.graphiteLight },

  divider: { height: 1, backgroundColor: colors.border, marginBottom: 14 },

  recheckBtn:      { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 7, backgroundColor: colors.navy, paddingHorizontal: 18, paddingVertical: 10, borderRadius: 12 },
  recheckBtnStale: { backgroundColor: colors.caution },
  recheckBtnText:  { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#fff' },
  staleHint:       { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteMid, marginTop: -4, marginBottom: 10 },

  // ── Empty state ─────────────────────────────────────────────────────────
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 12 },
  emptyTitle:     { fontFamily: 'DMSans_700Bold', fontSize: 22, color: colors.graphite, textAlign: 'center' },
  emptySubtext:   { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.graphiteMid, textAlign: 'center' },
  emptyBtn:       { marginTop: 8, backgroundColor: colors.navy, paddingHorizontal: 28, paddingVertical: 14, borderRadius: 14 },
  emptyBtnText:   { fontFamily: 'DMSans_700Bold', fontSize: 16, color: '#fff' },
});
