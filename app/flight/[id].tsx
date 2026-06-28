/**
 * Flight detail screen — migrated to new architecture.
 *
 * Changes from old app:
 * - useSafeAreaInsets replaced with Platform constant (TOP_PAD)
 * - fetchApi/FetchApiError replaced with api.get/api.patch/api.delete
 * - API calls return ApiResponse<T> — checked via .error / .data
 * - No old Context imports (this screen never used Context in the old app)
 */
import React, { useEffect, useState } from 'react';
import {
  StyleSheet,
  Text,
  View,
  ScrollView,
  TouchableOpacity,
  Alert,
  Share,
  Platform,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import api from '@/services/api';
import { windDirLabel } from '@/utils/wind';
import { getRiskHint }  from '@/utils/riskHint';
import { useFlightStore } from '@/stores/flightStore';
import FlightAreaMap from '@/components/map/FlightAreaMap';
import { RenameModal } from '@/components/ui/RenameModal';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { ErrorScreen } from '@/components/ui/ErrorScreen';
import { normalizePersistedFlightStatus } from '@/utils/flightStatus';
import { formatRadius } from '@/utils/flightLocationDisplay';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

function getWeatherIcon(condition?: string): any {
  if (!condition) return 'sun';
  const c = condition.toLowerCase();
  if (c.includes('rain') || c.includes('drizzle')) return 'cloud-rain';
  if (c.includes('storm') || c.includes('thunder')) return 'cloud-lightning';
  if (c.includes('snow')) return 'cloud-snow';
  if (c.includes('cloud') || c.includes('overcast')) return 'cloud';
  return 'sun';
}

function isValidFlightData(f: unknown): f is Record<string, any> {
  return typeof f === 'object' && f !== null && 'id' in f && 'createdAt' in f;
}

/** Same classification logic as the History screen tag. */
function getEntryType(f: any): 'immediate' | 'planned' {
  if (f.checkType === 'planned')   return 'planned';
  if (f.checkType === 'immediate') return 'immediate';
  // polygon saved at top level; fall back to area.polygonCoordinates if absent
  const poly = Array.isArray(f.polygon) ? f.polygon
    : Array.isArray(f.area?.polygonCoordinates) ? f.area.polygonCoordinates
    : [];
  return poly.length >= 4 ? 'planned' : 'immediate';
}

/** Same relevance logic as the History screen badge. */
function isRelevant(f: any): boolean {
  const now      = Date.now();
  const ageHours = (now - new Date(f.createdAt).getTime()) / 3_600_000;
  if (getEntryType(f) === 'immediate') return ageHours <= 2;
  if (f.flightDate && new Date(f.flightDate).getTime() < now) return false;
  return ageHours <= 24;
}

export default function FlightDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();

  const setCenter = useFlightStore((s) => s.setCenter);
  const setRadius = useFlightStore((s) => s.setRadius);
  const setDate   = useFlightStore((s) => s.setDate);
  const setHour   = useFlightStore((s) => s.setHour);
  const setCheckType = useFlightStore((s) => s.setCheckType);

  const [flight, setFlight]           = useState<any>(null);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [renameVisible, setRenameVisible] = useState(false);

  useEffect(() => {
    loadFlight();
  }, [id]);

  const loadFlight = async () => {
    setLoading(true);
    setError(null);

    const res = await api.get(`/flights?detailId=${id}`);

    if (res.error) {
      setError(res.error.message);
      console.error('[FlightDetail]', res.error);
    } else if (isValidFlightData(res.data)) {
      setFlight(res.data);
    } else {
      setError('נתוני הבדיקה חסרים או לא תקינים.');
    }
    setLoading(false);
  };

  const handleRename = async (newName: string) => {
    const res = await api.patch('/flights', { id, action: 'rename', name: newName });
    if (res.error) {
      alert(res.error.message);
      console.error('[FlightDetail] Rename', res.error);
    } else {
      setFlight((prev: Record<string, unknown> | null) => prev ? { ...prev, name: newName } : prev);
      setRenameVisible(false);
    }
  };

  const handleDelete = () => {
    Alert.alert('מחיקת בדיקה', 'האם אתה בטוח שברצונך למחוק בדיקה זו מההיסטוריה?', [
      { text: 'ביטול', style: 'cancel' },
      {
        text: 'מחק',
        style: 'destructive',
        onPress: async () => {
          const res = await api.delete(`/flights?id=${id}`);
          if (res.error) {
            alert(res.error.message);
            console.error('[HistoryDetail] Delete', res.error);
          } else {
            router.back();
          }
        },
      },
    ]);
  };

  const handleRecheck = () => {
    // Prefer new DB columns; fall back to first polygon point for old records.
    const lat = flight.center_lat ?? flight.polygon?.[0]?.latitude  ?? parseFloat(flight.latitude  ?? '');
    const lon = flight.center_lon ?? flight.polygon?.[0]?.longitude ?? parseFloat(flight.longitude ?? '');
    if (!isFinite(lat) || !isFinite(lon)) {
      Alert.alert('מיקום חסר', 'לא ניתן לבצע בדיקה חוזרת — המיקום המקורי לא שמור בבדיקה זו.');
      return;
    }
    setCenter({ latitude: lat, longitude: lon });
    setRadius(flight.radius_m ?? 50);

    if (getEntryType(flight) === 'immediate') {
      const now = new Date();
      setDate(now);
      setHour(now.getHours());
      setCheckType('immediate');
      router.push('/flight/analysis');
    } else {
      // Planned — restore saved area; requireDatePick=1 forces a fresh date selection
      setCheckType('planned');
      router.push('/(tabs)/planning?requireDatePick=1');
    }
  };

  const handleShare = async () => {
    if (!flight) return;
    const name       = flight.name || flight.locationName || 'מיקום לא ידוע';
    const rawAlt     = flight.permittedAltitude ?? flight.area?.maxAltitude ?? null;
    const altPart    = rawAlt !== null ? `\nגובה מותר: עד ${Math.round(rawAlt)} מ׳` : '';
    const normalizedStatus = normalizePersistedFlightStatus(flight.status);
    const verdictStr = normalizedStatus === 'SAFE_TO_FLY'      ? 'מותר לטוס'
                     : normalizedStatus === 'FLY_WITH_CAUTION' ? 'מותר בזהירות'
                     : normalizedStatus === 'DO_NOT_FLY'       ? 'אסור לטוס'
                     : '';
    try {
      await Share.share({
        message: `Above — בדיקת טיסה\nמיקום: ${name}${altPart}\nתוצאה: ${verdictStr}`,
        title:   `Above — ${name}`,
      });
    } catch {}
  };

  if (loading) return <LoadingScreen />;
  if (error || !flight) return <ErrorScreen message={error || 'הבדיקה לא נמצאה.'} onRetry={loadFlight} />;

  const displayName = flight.name || flight.locationName || 'מיקום לא ידוע';
  // Prefer new center_lat/center_lon; fall back to polygon[0] for old records.
  const mapLat = flight.center_lat ?? flight.polygon?.[0]?.latitude  ?? null;
  const mapLon = flight.center_lon ?? flight.polygon?.[0]?.longitude ?? null;
  const hasCoords = mapLat !== null && mapLon !== null && isFinite(mapLat) && isFinite(mapLon);
  const rawAlt      = flight.permittedAltitude ?? flight.area?.maxAltitude ?? null;
  const altLabel    = rawAlt !== null ? `עד ${Math.round(rawAlt)} מ׳` : null;
  // Radius persisted on the record (new column). Older rows without it show none.
  const rawRadius   = typeof flight.radius_m === 'number' ? flight.radius_m : null;
  const radiusLabel = rawRadius !== null ? formatRadius(rawRadius) : null;
  const weatherSnap  = flight.log?.weatherSnapshot;
  const condLabel    = weatherSnap?.condition
    ? weatherSnap.condition.charAt(0).toUpperCase() + weatherSnap.condition.slice(1)
    : 'בהיר';
  const windDir     = windDirLabel(weatherSnap?.windDirection);
  const snapVisLabel = weatherSnap?.visibility != null
    ? (weatherSnap.visibility >= 10_000 ? '10+ ק"מ' : `${(weatherSnap.visibility / 1000).toFixed(1)} ק"מ`)
    : null;
  const hasWeatherBlock = weatherSnap != null;

  const entryType        = getEntryType(flight);
  const isPlanned        = entryType === 'planned';
  const isFlightRelevant = isRelevant(flight);

  const status    = normalizePersistedFlightStatus(flight.status);
  const riskHint  = weatherSnap
    ? getRiskHint(
        status ?? '',
        weatherSnap.windSpeed   ?? 0,
        weatherSnap.temperature ?? 20,
        weatherSnap.visibility  ?? 10_000,
      )
    : null;
  const isSafe    = status === 'SAFE_TO_FLY';
  const isCaution = status === 'FLY_WITH_CAUTION';
  const isDenied  = status === 'DO_NOT_FLY';
  const verdictLabel = isSafe ? 'מותר לטוס' : isCaution ? 'מותר בזהירות' : isDenied ? 'אסור לטוס' : null;
  const verdictReason = flight.log?.safetyResult?.reason as string | undefined;
  const requiresNotamRevalidation = flight.log?.safetyResult?.requiresNotamRevalidation === true;

  // Confirmation state — read from the persisted record. Legacy rows without
  // these fields are treated as unconfirmed (no banner shown).
  const flightConfirmed = flight.flightConfirmed === true || flight.flight_confirmed === true;
  const confirmedAgainst =
    isDenied &&
    (flight.confirmedAgainstRecommendation === true || flight.confirmed_against_recommendation === true);
  const confirmedAtRaw = flight.flightConfirmedAt ?? flight.flight_confirmed_at ?? null;
  const confirmedAtStr = confirmedAtRaw
    ? (() => {
        const d = new Date(confirmedAtRaw);
        return isNaN(d.getTime())
          ? null
          : d.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
      })()
    : null;

  const checkDateStr = (() => {
    const raw = isPlanned ? flight.flightDate : flight.createdAt;
    if (!raw) return null;
    const d = new Date(raw);
    return d.toLocaleDateString('he-IL', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  })();

  return (
    <>
      <ScrollView
        style={styles.container}
        contentContainerStyle={{ paddingBottom: 40 }}
      >
        {/* Header */}
        <View style={[styles.header, { paddingTop: TOP_PAD + 10 }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn}>
            <Feather name="x" size={22} color={colors.graphite} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>פרטי בדיקה</Text>
          <View style={{ width: 36 }} />
        </View>

        {/* Map preview — shows center pin + circle radius */}
        {hasCoords && (
          <View style={styles.mapWrapper}>
            <FlightAreaMap
              style={{ flex: 1 }}
              initialRegion={{
                latitude:       mapLat!,
                longitude:      mapLon!,
                latitudeDelta:  0.02,
                longitudeDelta: 0.02,
              }}
              center={{ latitude: mapLat!, longitude: mapLon! }}
              radius={flight.radius_m ?? 50}
              scrollEnabled={false}
              zoomEnabled={false}
            />
          </View>
        )}

        <View style={styles.content}>
          {/* Entry type tag */}
          <View style={[styles.entryTag, isPlanned ? styles.entryTagPlanned : styles.entryTagImmediate]}>
            <Text style={[styles.entryTagText, isPlanned ? styles.entryTagTextPlanned : styles.entryTagTextImmediate]}>
              {isPlanned ? 'תכנון מראש' : 'בדיקה מיידית'}
            </Text>
          </View>

          {/* Stale banner — shown only when relevance window has passed */}
          {!isFlightRelevant && (
            <View style={styles.staleBanner}>
              <Feather name="clock" size={14} color={colors.graphiteMid} />
              <View style={{ flex: 1 }}>
                <Text style={styles.staleBannerTitle}>בדיקה זו אינה עדכנית</Text>
                <Text style={styles.staleBannerSub}>התנאים עשויים להשתנות מאז הבדיקה</Text>
              </View>
            </View>
          )}

          {/* Verdict banner */}
          {verdictLabel && (
            <View style={[styles.verdictBanner, isSafe ? styles.verdictSafe : isCaution ? styles.verdictCaution : styles.verdictDenied]}>
              <Feather
                name={isSafe ? 'check-circle' : isCaution ? 'alert-triangle' : 'x-circle'}
                size={22}
                color={isSafe ? colors.safe : isCaution ? colors.caution : colors.unsafe}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.verdictLabel, isSafe ? styles.verdictLabelSafe : isCaution ? styles.verdictLabelCaution : styles.verdictLabelDenied]}>
                  {verdictLabel}
                </Text>
                <Text style={styles.verdictReason}>
                  {verdictReason ?? (
                    isSafe    ? 'מרחב אווירי פתוח · תנאי מזג אוויר תקינים' :
                    isCaution ? 'שים לב לתנאים בשטח לפני ההטסה' :
                                'הטיסה אינה מאושרת בתנאים שנשמרו'
                  )}
                </Text>
              </View>
            </View>
          )}

          {/* Flight-confirmation banner — only for records the user confirmed */}
          {flightConfirmed && (
            <View style={[styles.confirmedBanner, confirmedAgainst && styles.confirmedBannerAgainst]}>
              <Feather
                name={confirmedAgainst ? 'alert-triangle' : 'check-circle'}
                size={18}
                color={confirmedAgainst ? colors.unsafe : colors.safe}
              />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[styles.confirmedBannerTitle, confirmedAgainst && styles.confirmedBannerTitleAgainst]}>
                  {confirmedAgainst ? 'בוצעה למרות ההמלצה' : 'טיסה בוצעה'}
                </Text>
                {confirmedAtStr && (
                  <Text style={styles.confirmedBannerSub}>{`תועדה ב-${confirmedAtStr}`}</Text>
                )}
              </View>
            </View>
          )}

          {/* NOTAM revalidation warning */}
          {requiresNotamRevalidation && (
            <View style={styles.notamWarning}>
              <Feather name="alert-triangle" size={15} color={colors.caution} />
              <Text style={styles.notamWarningText}>
                יש לבדוק NOTAM ביום ההטסה, מאחר שהנתון מתעדכן באופן יומיומי
              </Text>
            </View>
          )}

          {/* Title row */}
          <View style={styles.titleRow}>
            <Text style={styles.locationName}>{displayName}</Text>
          </View>

          <View style={styles.divider} />

          {/* Stats row — radius + altitude + date (flight context, not weather) */}
          <View style={styles.statsRow}>
            {radiusLabel && (
              <View style={styles.statItem}>
                <Feather name="target" size={16} color={colors.graphiteMid} />
                <Text style={styles.statText}>{radiusLabel}</Text>
              </View>
            )}
            {altLabel && (
              <View style={styles.statItem}>
                <Feather name="arrow-up" size={16} color={colors.graphiteMid} />
                <Text style={styles.statText}>{altLabel}</Text>
              </View>
            )}
            {checkDateStr && (
              <View style={styles.statItem}>
                <Feather name="calendar" size={16} color={colors.graphiteMid} />
                <Text style={styles.statText}>{checkDateStr}</Text>
              </View>
            )}
          </View>

          {/* ── Flight conditions block ──────────────────────────────── */}
          {hasWeatherBlock && (
            <View style={styles.weatherBlock}>
              <Text style={styles.weatherBlockHeader}>תנאי טיסה</Text>
              <View style={styles.weatherPillsRow}>

                <View style={styles.weatherPill}>
                  <Feather name="cloud" size={16} color={colors.graphiteMid} />
                  <Text style={styles.weatherPillValue}>{condLabel}</Text>
                  <Text style={styles.weatherPillLabel}>שמיים</Text>
                </View>

                {weatherSnap?.windSpeed != null && (
                  <>
                    <View style={styles.weatherPillSep} />
                    <View style={styles.weatherPill}>
                      <Feather name="wind" size={16} color={colors.graphiteMid} />
                      <Text style={styles.weatherPillValue}>{`${Math.round(weatherSnap.windSpeed)} קמ"ש`}</Text>
                      <Text style={styles.weatherPillLabel}>{windDir || 'רוח'}</Text>
                    </View>
                  </>
                )}

                {snapVisLabel && (
                  <>
                    <View style={styles.weatherPillSep} />
                    <View style={styles.weatherPill}>
                      <Feather name="eye" size={16} color={colors.graphiteMid} />
                      <Text style={styles.weatherPillValue}>{snapVisLabel}</Text>
                      <Text style={styles.weatherPillLabel}>ראות</Text>
                    </View>
                  </>
                )}

                {weatherSnap?.temperature != null && (
                  <>
                    <View style={styles.weatherPillSep} />
                    <View style={styles.weatherPill}>
                      <Feather name="thermometer" size={16} color={colors.graphiteMid} />
                      <Text style={styles.weatherPillValue}>{`${Math.round(weatherSnap.temperature)}°`}</Text>
                      <Text style={styles.weatherPillLabel}>טמפ׳</Text>
                    </View>
                  </>
                )}

              </View>
            </View>
          )}

          {/* Risk hint */}
          {riskHint && (
            <View style={styles.riskHint}>
              <Text style={styles.riskHintText}>💡 שים לב: {riskHint}</Text>
            </View>
          )}

          {/* ── Primary action ─────────────────────────────────────────── */}
          <TouchableOpacity
            style={[styles.flyAgainBtn, !isFlightRelevant && styles.flyAgainBtnStale]}
            onPress={handleRecheck}
            activeOpacity={0.85}
          >
            <Text style={styles.flyAgainText}>{isFlightRelevant ? 'בדוק שוב' : 'בדוק שוב עכשיו'}</Text>
          </TouchableOpacity>

          {/* ── Secondary actions ──────────────────────────────────────── */}
          <View style={styles.secondaryActions}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleShare}>
              <Feather name="share" size={15} color={colors.graphiteMid} />
              <Text style={styles.secondaryBtnText}>שתף</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.secondaryBtn} onPress={() => setRenameVisible(true)}>
              <Feather name="edit-3" size={15} color={colors.graphiteMid} />
              <Text style={styles.secondaryBtnText}>שינוי שם</Text>
            </TouchableOpacity>
          </View>

          {/* ── Destructive ────────────────────────────────────────────── */}
          <TouchableOpacity style={styles.deleteLink} onPress={handleDelete}>
            <Text style={styles.deleteLinkText}>מחק בדיקה</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <RenameModal
        visible={renameVisible}
        currentName={displayName}
        onConfirm={handleRename}
        onCancel={() => setRenameVisible(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.bg },
  header:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  closeBtn:     { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2 },
  headerTitle:  { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite },
  mapWrapper:   { height: 200, marginHorizontal: 16, borderRadius: 20, overflow: 'hidden', marginBottom: 0 },
  content:      { padding: 20 },

  entryTag:              { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, marginBottom: 12 },
  entryTagImmediate:     { backgroundColor: colors.skyBlueLight },
  entryTagPlanned:       { backgroundColor: '#E8EEF5' },
  entryTagText:          { fontFamily: 'DMSans_500Medium', fontSize: 12, letterSpacing: 0.2 },
  entryTagTextImmediate: { color: colors.skyBlueDark },
  entryTagTextPlanned:   { color: colors.navyMid },

  verdictBanner:       { flexDirection: 'row', alignItems: 'flex-start', gap: 12, borderRadius: 14, padding: 14, borderWidth: 1.5, marginBottom: 10 },
  verdictSafe:         { backgroundColor: colors.safeLight,    borderColor: colors.safe },
  verdictCaution:      { backgroundColor: colors.cautionLight, borderColor: colors.caution },
  verdictDenied:       { backgroundColor: colors.unsafeLight,  borderColor: colors.unsafe },
  verdictLabel:        { fontFamily: 'DMSans_700Bold', fontSize: 18 },
  verdictLabelSafe:    { color: colors.safe },
  verdictLabelCaution: { color: colors.caution },
  verdictLabelDenied:  { color: colors.unsafe },
  verdictReason:       { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteMid },

  confirmedBanner:            { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.safeLight, borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.safe },
  confirmedBannerAgainst:     { backgroundColor: colors.unsafeLight, borderColor: colors.unsafe },
  confirmedBannerTitle:       { fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.safe, textAlign: 'right' },
  confirmedBannerTitleAgainst:{ color: colors.unsafe },
  confirmedBannerSub:         { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteMid, textAlign: 'right' },

  notamWarning:     { flexDirection: 'row', alignItems: 'flex-start', gap: 8, backgroundColor: colors.cautionLight, borderRadius: 12, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.caution },
  notamWarningText: { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphite, flex: 1 },

  titleRow:     { marginBottom: 16, marginTop: 4 },
  locationName: { fontFamily: 'DMSans_700Bold', fontSize: 26, color: colors.graphite },
  divider:      { height: 1, backgroundColor: colors.border, marginBottom: 16 },
  // ── Flight conditions block ────────────────────────────────────────────
  weatherBlock:       { backgroundColor: colors.surfaceElevated, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 20 },
  weatherBlockHeader: { fontFamily: 'DMSans_700Bold', fontSize: 11, color: colors.graphiteLight, letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 12 },
  weatherPillsRow:    { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  weatherPill:        { flex: 1, alignItems: 'center', gap: 4 },
  weatherPillSep:     { width: 1, height: 32, backgroundColor: colors.border },
  weatherPillValue:   { fontFamily: 'DMSans_700Bold', fontSize: 13, color: colors.graphite, textAlign: 'center' },
  weatherPillLabel:   { fontFamily: 'DMSans_400Regular', fontSize: 10, color: colors.graphiteLight, textAlign: 'center' },
  statsRow:     { flexDirection: 'row', gap: 32, marginBottom: 24 },
  statItem:     { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statText:     { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.graphite },
  riskHint:         { backgroundColor: colors.cautionLight, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: colors.caution, marginBottom: 14 },
  riskHintText:     { fontFamily: 'DMSans_500Medium', fontSize: 13, color: colors.graphite },
  flyAgainBtn:      { backgroundColor: colors.navy, paddingVertical: 18, borderRadius: 16, alignItems: 'center', marginBottom: 12 },
  flyAgainBtnStale: { backgroundColor: colors.caution },
  flyAgainText:     { fontFamily: 'DMSans_700Bold', fontSize: 17, color: '#fff' },
  staleBanner:      { flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: colors.surfaceElevated, borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: colors.border },
  staleBannerTitle: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: colors.graphite, marginBottom: 2 },
  staleBannerSub:   { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteMid },
  secondaryActions:  { flexDirection: 'row', gap: 10, marginBottom: 20 },
  secondaryBtn:      { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  secondaryBtnText:  { fontFamily: 'DMSans_500Medium', fontSize: 14, color: colors.graphiteMid },
  deleteLink:        { alignItems: 'center', paddingVertical: 10 },
  deleteLinkText:    { fontFamily: 'DMSans_500Medium', fontSize: 14, color: colors.unsafe },
});
