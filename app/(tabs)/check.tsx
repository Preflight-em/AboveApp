/**
 * Check screen — migrated to new architecture.
 *
 * Changes from old app:
 * - useSafeAreaInsets replaced with Platform constant (TOP_PAD)
 * - fetchApi/FetchApiError replaced with api.get/ApiError from @/services/api
 * - API calls return ApiResponse<T> — checked via .error / .data
 * - Map tap coordinates go through api.get (no throw on error)
 */
import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  StyleSheet,
  Text,
  View,
  Platform,
  TouchableOpacity,
  ActivityIndicator,
  ScrollView,
  Animated,
} from 'react-native';
import * as Location from 'expo-location';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import api from '@/services/api';
import PlatformMap from '@/components/map/PlatformMap';
import { LoadingScreen } from '@/components/ui/LoadingScreen';
import { ErrorScreen } from '@/components/ui/ErrorScreen';
import { ZoneBadge, type ZoneType } from '@/components/ui/ZoneBadge';
import { HamburgerMenu } from '@/components/ui/HamburgerMenu';
import { NOTAMSearchModal } from '@/components/ui/NOTAMSearchModal';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

type CheckResult = {
  zoneType?: ZoneType;
  recommendation: 'SAFE_TO_FLY' | 'FLY_WITH_CAUTION' | 'DO_NOT_FLY';
  maxPermittedAltitude: number;
  airspaceStatus: string;
  requiresPermit: boolean;
  restrictions: string[];
  warnings: string[];
  nearestAirportName: string | null;
  nearestAirportKm: number | null;
  explanation: string;
  notams: any[];
  sources: string[];
  checkedAt: string;
  usedFallback: boolean;
  fallbackReason?: string;
  source: string;
};

function isValidCheckResult(r: unknown): r is CheckResult {
  return (
    typeof r === 'object' &&
    r !== null &&
    'recommendation' in r &&
    Array.isArray((r as any).restrictions) &&
    Array.isArray((r as any).warnings) &&
    'maxPermittedAltitude' in r
  );
}

export default function CheckScreen() {
  const [location, setLocation]           = useState<Location.LocationObject | null>(null);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [checking, setChecking]           = useState(false);
  const [result, setResult]               = useState<CheckResult | null>(null);
  const [weather, setWeather]             = useState<any>(null);
  const [selectedCoord, setSelectedCoord] = useState<{ latitude: number; longitude: number } | null>(null);
  const [tappedAddress, setTappedAddress] = useState<string | null>(null);
  const [notamsExpanded, setNotamsExpanded] = useState(false);
  const [showNOTAM, setShowNOTAM]         = useState(false);
  const [checkError, setCheckError]       = useState<string | null>(null);
  const panelAnim = useRef(new Animated.Value(0)).current;

  const native = Platform.OS !== 'web';

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      setPermissionGranted(true);
      const loc = await Location.getCurrentPositionAsync({});
      setLocation(loc);
    })();
  }, []);

  const showPanel = useCallback(() => {
    Animated.spring(panelAnim, { toValue: 1, useNativeDriver: native, friction: 8 }).start();
  }, [panelAnim]);

  const hidePanel = useCallback(() => {
    Animated.timing(panelAnim, { toValue: 0, duration: 200, useNativeDriver: native }).start(() => {
      setResult(null);
      setWeather(null);
    });
  }, [panelAnim]);

  const handleMapPress = useCallback(async (e: any) => {
    const coord = e.nativeEvent?.coordinate;
    if (!coord) return;

    setSelectedCoord(coord);
    setTappedAddress('Fetching address...');
    setChecking(true);
    setNotamsExpanded(false);
    setCheckError(null);

    // Fire-and-forget reverse geocode
    api.get<{ address?: string; city?: string; state?: string }>(
      `/geocode/reverse?lat=${coord.latitude}&lon=${coord.longitude}`,
    ).then((res) => {
      setTappedAddress(
        res.data?.address ??
        `${coord.latitude.toFixed(5)}, ${coord.longitude.toFixed(5)}`,
      );
    });

    const [checkRes, weatherRes] = await Promise.all([
      api.get<CheckResult>(`/airspace/check?lat=${coord.latitude}&lon=${coord.longitude}&altitude=100`),
      api.get<any>(`/weather?lat=${coord.latitude}&lon=${coord.longitude}`),
    ]);

    setChecking(false);

    if (checkRes.error) {
      setCheckError(checkRes.error.message);
      console.error('[Check]', checkRes.error);
    } else {
      setResult(checkRes.data as CheckResult);
      setWeather(weatherRes.data);
      showPanel();
    }
  }, [showPanel]);

  const panelTranslateY = panelAnim.interpolate({ inputRange: [0, 1], outputRange: [300, 0] });

  const defaultRegion = { latitude: 31.7683, longitude: 35.2137, latitudeDelta: 0.1, longitudeDelta: 0.1 };
  const region = location
    ? { latitude: location.coords.latitude, longitude: location.coords.longitude, latitudeDelta: 0.1, longitudeDelta: 0.1 }
    : defaultRegion;

  return (
    <View style={styles.container}>
      <PlatformMap
        style={styles.map}
        initialRegion={region}
        onPress={handleMapPress}
        showsUserLocation={permissionGranted}
        markers={selectedCoord ? [selectedCoord] : undefined}
      />

      {/* Top bar */}
      <View style={[styles.topBar, { top: TOP_PAD + 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={styles.topTitle}>Check Limits</Text>
          <Text style={styles.topSubtitle}>Tap anywhere to check airspace</Text>
        </View>
        {checking && <ActivityIndicator size="small" color={colors.skyBlue} />}
        <TouchableOpacity style={styles.notamBtn} onPress={() => setShowNOTAM(true)}>
          <Feather name="bell" size={16} color={colors.skyBlue} />
          <Text style={styles.notamBtnText}>NOTAM</Text>
        </TouchableOpacity>
        <HamburgerMenu onNOTAMPress={() => setShowNOTAM(true)} />
      </View>

      <NOTAMSearchModal visible={showNOTAM} onClose={() => setShowNOTAM(false)} />

      {/* Result panel */}
      {(checking || result || checkError) && (
        <Animated.View
          style={[
            styles.panel,
            { bottom: Platform.OS === 'web' ? 90 : 50 },
            { opacity: panelAnim, transform: [{ translateY: panelTranslateY }] },
          ]}
        >
          {checking ? (
            <View style={{ height: 200 }}>
              <LoadingScreen message="Fetching airspace data…" />
            </View>
          ) : checkError ? (
            <View style={{ height: 200 }}>
              <ErrorScreen message={checkError} onRetry={() => setCheckError(null)} />
            </View>
          ) : result && isValidCheckResult(result) ? (
            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              {/* Header */}
              <View style={styles.panelHeader}>
                <View style={{ flex: 1, marginRight: 8 }}>
                  <ZoneBadge zoneType={(result.zoneType ?? 'OPEN') as ZoneType} size="lg" />
                </View>
                <TouchableOpacity onPress={hidePanel} style={styles.closeBtn}>
                  <Feather name="x" size={20} color={colors.graphiteMid} />
                </TouchableOpacity>
              </View>

              {/* Location */}
              {selectedCoord && (
                <View style={styles.locationRow}>
                  <Feather name="map-pin" size={18} color={colors.skyBlue} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.addressText}>
                      {tappedAddress ?? `${selectedCoord.latitude.toFixed(5)}, ${selectedCoord.longitude.toFixed(5)}`}
                    </Text>
                    <Text style={styles.locationCoords}>
                      {selectedCoord.latitude.toFixed(5)}, {selectedCoord.longitude.toFixed(5)}
                    </Text>
                  </View>
                </View>
              )}

              {/* Key metrics */}
              <View style={styles.metricsGrid}>
                <MetricRow icon="arrow-up"   label="Max Altitude"    value={`${result.maxPermittedAltitude}m`} />
                <MetricRow
                  icon="radio"
                  label="Nearest Airport"
                  value={
                    result.nearestAirportKm != null
                      ? `${result.nearestAirportName ? result.nearestAirportName + ' · ' : ''}${result.nearestAirportKm.toFixed(1)} km`
                      : 'Unknown'
                  }
                />
                <MetricRow
                  icon="file-text"
                  label="Permit Required"
                  value={result.requiresPermit ? 'Yes' : 'No'}
                  valueColor={result.requiresPermit ? colors.caution : colors.safe}
                />
                {weather && (
                  <MetricRow
                    icon="cloud"
                    label="Weather"
                    value={`${weather.condition} · ${Math.round(weather.windSpeed)}km/h`}
                  />
                )}
              </View>

              {/* Restrictions */}
              {result.restrictions.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Restrictions</Text>
                  {result.restrictions.map((r, i) => (
                    <View key={i} style={[styles.alertRow, styles.alertRed]}>
                      <Feather name="x-circle" size={14} color={colors.unsafe} />
                      <Text style={[styles.alertText, { color: colors.unsafe }]}>{r}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* Warnings */}
              {result.warnings.length > 0 && (
                <View style={styles.section}>
                  <Text style={styles.sectionTitle}>Warnings</Text>
                  {result.warnings.map((w, i) => (
                    <View key={i} style={[styles.alertRow, styles.alertAmber]}>
                      <Feather name="alert-triangle" size={14} color={colors.caution} />
                      <Text style={[styles.alertText, { color: colors.caution }]}>{w}</Text>
                    </View>
                  ))}
                </View>
              )}

              {/* NOTAMs */}
              {result.notams.length > 0 && (
                <View style={styles.section}>
                  <TouchableOpacity style={styles.notamHeader} onPress={() => setNotamsExpanded((v) => !v)}>
                    <Text style={styles.sectionTitle}>Active NOTAMs ({result.notams.length})</Text>
                    <Feather name={notamsExpanded ? 'chevron-up' : 'chevron-down'} size={16} color={colors.graphiteMid} />
                  </TouchableOpacity>
                  {notamsExpanded && result.notams.map((n, i) => (
                    <View key={i} style={[styles.alertRow, n.severity === 'critical' ? styles.alertRed : styles.alertAmber]}>
                      <Feather
                        name={n.severity === 'critical' ? 'x-circle' : 'alert-triangle'}
                        size={14}
                        color={n.severity === 'critical' ? colors.unsafe : colors.caution}
                      />
                      <Text style={[styles.alertText, { color: n.severity === 'critical' ? colors.unsafe : colors.caution }]}>
                        {n.message}
                      </Text>
                    </View>
                  ))}
                </View>
              )}

              {/* AI Explanation */}
              <View style={styles.aiSection}>
                <Text style={styles.aiLabel}>AI ASSESSMENT</Text>
                <Text style={styles.aiText}>{result.explanation}</Text>
                <Text style={styles.aiSource}>
                  Sources: {result.sources?.join(', ')} ·{' '}
                  {new Date(result.checkedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </Text>
              </View>

              {/* Data source banner */}
              <View style={[styles.sourceBanner, result.usedFallback ? styles.sourceBannerWarn : styles.sourceBannerOk]}>
                <Text style={styles.sourceIcon}>{result.usedFallback ? '⚠️' : '✅'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.sourceText}>
                    {result.usedFallback ? 'Local CAAI rules · Verify at caai.gov.il' : 'Live AI analysis · CAAI regulations'}
                  </Text>
                  <Text style={styles.sourceReason}>
                    {result.usedFallback ? 'AI unavailable – local ruleset applied' : 'Powered by Gemini · Updated now'}
                  </Text>
                </View>
              </View>
            </ScrollView>
          ) : null}
        </Animated.View>
      )}
    </View>
  );
}

function MetricRow({ icon, label, value, valueColor }: { icon: any; label: string; value: string; valueColor?: string }) {
  return (
    <View style={metricStyles.row}>
      <View style={metricStyles.left}>
        <Feather name={icon} size={15} color={colors.graphiteLight} />
        <Text style={metricStyles.label}>{label}</Text>
      </View>
      <Text style={[metricStyles.value, valueColor ? { color: valueColor } : null]}>{value}</Text>
    </View>
  );
}

const metricStyles = StyleSheet.create({
  row:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8, borderBottomWidth: 0.5, borderBottomColor: colors.border },
  left:  { flexDirection: 'row', alignItems: 'center', gap: 10 },
  label: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteMid },
  value: { fontFamily: 'SpaceMono_400Regular', fontSize: 14, color: colors.graphite },
});

const styles = StyleSheet.create({
  container:      { flex: 1 },
  map:            { flex: 1 },
  topBar:         { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.97)', paddingHorizontal: 18, paddingVertical: 14, borderRadius: 18, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 12, elevation: 4, borderWidth: 1, borderColor: colors.border },
  topTitle:       { fontFamily: 'DMSans_700Bold', fontSize: 17, color: colors.graphite },
  topSubtitle:    { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight, marginTop: 2 },
  notamBtn:       { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#EFF6FF', paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, borderWidth: 1, borderColor: '#BAE6FD', marginRight: 8 },
  notamBtnText:   { fontFamily: 'DMSans_700Bold', fontSize: 12, color: colors.skyBlue },
  panel:          { position: 'absolute', left: 16, right: 16, backgroundColor: colors.surface, borderRadius: 24, padding: 20, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.12, shadowRadius: 20, elevation: 12, borderWidth: 1, borderColor: colors.border },
  panelHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  closeBtn:       { padding: 4 },
  locationRow:    { flexDirection: 'row', alignItems: 'flex-start', gap: 10, marginBottom: 14, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: '#E2E8F0' },
  addressText:    { fontFamily: 'DMSans_500Medium', fontSize: 15, color: '#1E293B', marginBottom: 2 },
  locationCoords: { fontFamily: 'SpaceMono_400Regular', fontSize: 11, color: colors.graphiteLight },
  metricsGrid:    { marginBottom: 16 },
  section:        { marginBottom: 14 },
  sectionTitle:   { fontFamily: 'DMSans_700Bold', fontSize: 14, color: colors.graphite, marginBottom: 8 },
  notamHeader:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  alertRow:       { flexDirection: 'row', alignItems: 'flex-start', gap: 8, padding: 10, borderRadius: 10, marginBottom: 6 },
  alertRed:       { backgroundColor: colors.unsafeLight },
  alertAmber:     { backgroundColor: colors.cautionLight },
  alertText:      { fontFamily: 'DMSans_400Regular', fontSize: 13, flex: 1, lineHeight: 18 },
  aiSection:      { backgroundColor: colors.skyBlueLight, borderRadius: 14, padding: 14, marginTop: 4 },
  aiLabel:        { fontFamily: 'DMSans_700Bold', fontSize: 10, color: colors.skyBlueDark, letterSpacing: 1.2, textTransform: 'uppercase', marginBottom: 6 },
  aiText:         { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphite, lineHeight: 20, marginBottom: 6 },
  aiSource:       { fontFamily: 'SpaceMono_400Regular', fontSize: 11, color: colors.graphiteLight },
  sourceBanner:   { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 10, padding: 12, marginTop: 12, borderWidth: 1 },
  sourceBannerOk:   { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' },
  sourceBannerWarn: { backgroundColor: '#FFFBEB', borderColor: '#FCD34D' },
  sourceIcon:     { fontSize: 14, lineHeight: 20 },
  sourceText:     { fontFamily: 'DMSans_500Medium', fontSize: 13, color: '#1E293B' },
  sourceReason:   { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', marginTop: 2 },
});
