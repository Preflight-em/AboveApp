/**
 * Planning screen — point + radius area selection.
 *
 * Phase 1: Area selection
 *   - Choose method: current location OR tap on map
 *   - If map mode: tap to place a pending pin, confirm it explicitly
 *   - Radius slider (50–500 m, step 50 m) shown after center is confirmed
 *   - "המשך" advances to Phase 2
 *
 * Phase 2: Date / time selection
 *   - FlightDatePicker unchanged
 *   - "המשך לבדיקה" navigates to /flight/analysis
 *
 * Store writes: center (Coordinate | null), radius (number), selectedDate, selectedHour
 * Store reads:  center, radius, selectedDate, selectedHour
 */
import React, { useState, useRef, useCallback, useEffect } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity,
  Platform, GestureResponderEvent,
} from 'react-native';
import * as Location from 'expo-location';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import colors from '@/constants/colors';
import FlightAreaMap, { type FlightAreaMapHandle, type Coordinate } from '@/components/map/FlightAreaMap';
import { FlightDatePicker } from '@/components/ui/FlightDatePicker';
import { useFlightStore } from '@/stores/flightStore';
import { PlaceSearchBar } from '@/components/map/PlaceSearchBar';
import { readValidLocationUpdate } from '@/utils/location';

const DEFAULT_REGION = {
  latitude:  31.7683,
  longitude: 35.2137,
  latitudeDelta:  0.04,
  longitudeDelta: 0.04,
};

const TOP_PAD      = Platform.OS === 'ios' ? 54 : 28;
const SEARCH_TOP   = TOP_PAD + 60;
const CONTROLS_TOP = TOP_PAD + 120;

const RADIUS_STEPS = [50, 100, 150, 200, 250, 300, 350, 400, 450, 500];
const THUMB_SIZE   = 24;

// ── Radius slider ─────────────────────────────────────────────────────────────

function RadiusSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [trackWidth, setTrackWidth] = useState(0);
  const stepIdx = Math.max(0, RADIUS_STEPS.indexOf(value));

  const handleTouch = useCallback((x: number) => {
    if (trackWidth === 0) return;
    const ratio    = Math.max(0, Math.min(1, x / trackWidth));
    const rawIdx   = Math.round(ratio * (RADIUS_STEPS.length - 1));
    const clamped  = Math.max(0, Math.min(RADIUS_STEPS.length - 1, rawIdx));
    onChange(RADIUS_STEPS[clamped]!);
  }, [trackWidth, onChange]);

  const thumbLeft = trackWidth > 0
    ? (stepIdx / (RADIUS_STEPS.length - 1)) * (trackWidth - THUMB_SIZE)
    : 0;
  const fillWidth = trackWidth > 0
    ? (stepIdx / (RADIUS_STEPS.length - 1)) * trackWidth
    : 0;

  return (
    <View
      style={sliderStyles.track}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e: GestureResponderEvent) => handleTouch(e.nativeEvent.locationX)}
      onResponderMove={(e: GestureResponderEvent) => handleTouch(e.nativeEvent.locationX)}
    >
      <View style={[sliderStyles.rail]} />
      <View style={[sliderStyles.fill, { width: fillWidth }]} />
      <View style={[sliderStyles.thumb, { left: thumbLeft }]} />
    </View>
  );
}

const sliderStyles = StyleSheet.create({
  track: {
    height: THUMB_SIZE,
    justifyContent: 'center',
    marginVertical: 4,
  },
  rail: {
    position: 'absolute',
    left: 0, right: 0,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.skyBlue,
  },
  thumb: {
    position: 'absolute',
    width: THUMB_SIZE,
    height: THUMB_SIZE,
    borderRadius: THUMB_SIZE / 2,
    backgroundColor: '#fff',
    borderWidth: 2.5,
    borderColor: colors.skyBlue,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
});

// ── Screen ────────────────────────────────────────────────────────────────────

export default function PlanningScreen() {
  // ── Route params ──────────────────────────────────────────────────────────
  const { requireDatePick } = useLocalSearchParams<{ requireDatePick?: string }>();
  const mustPick = requireDatePick === '1';

  // ── Store ─────────────────────────────────────────────────────────────────
  const center    = useFlightStore((s) => s.center);
  const radius    = useFlightStore((s) => s.radius);
  const setCenter = useFlightStore((s) => s.setCenter);
  const setRadius = useFlightStore((s) => s.setRadius);
  const clearArea = useFlightStore((s) => s.clearArea);
  const selectedDate = useFlightStore((s) => s.selectedDate);
  const selectedHour = useFlightStore((s) => s.selectedHour);
  const setDate      = useFlightStore((s) => s.setDate);
  const setHour      = useFlightStore((s) => s.setHour);

  // ── Local UI state ────────────────────────────────────────────────────────
  const mapRef         = useRef<FlightAreaMapHandle>(null);
  const [initialRegion, setInitialRegion]   = useState(DEFAULT_REGION);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [mode, setMode]                     = useState<'current' | 'map' | null>(null);
  const [pendingCenter, setPendingCenter]   = useState<Coordinate | null>(null);
  const [phase, setPhase]                   = useState<1 | 2>(
    mustPick && center ? 2 : 1
  );
  const [dateConfirmed, setDateConfirmed]   = useState(!mustPick);
  const [locating, setLocating]             = useState(false);
  const [locationError, setLocationError]   = useState<string | null>(null);

  // ── Sync when arriving from re-check ──────────────────────────────────────
  useEffect(() => {
    setDateConfirmed(!mustPick);
    if (mustPick && center) setPhase(2);
  }, [mustPick]);

  // ── Auto-zoom when center is confirmed ────────────────────────────────────
  useEffect(() => {
    if (center && mapRef.current) {
      const delta = Math.max(0.005, (radius * 3) / 111_139);
      mapRef.current.animateToRegion({
        latitude:  center.latitude,
        longitude: center.longitude,
        latitudeDelta:  delta,
        longitudeDelta: delta,
      }, 600);
    }
  }, [center?.latitude, center?.longitude]);

  // ── Location on mount ─────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        setPermissionGranted(true);
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const { coordinate, isValid } = readValidLocationUpdate(loc, 'planning initial region');
        if (!isValid || !coordinate) return;
        const region = {
          latitude:  coordinate.latitude,
          longitude: coordinate.longitude,
          latitudeDelta:  0.04,
          longitudeDelta: 0.04,
        };
        setInitialRegion(region);
        setTimeout(() => mapRef.current?.animateToRegion?.(region, 800), 300);
      } catch (e) {
        console.warn('Location error:', e);
      }
    })();
  }, []);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleCurrentLocation = async () => {
    setLocationError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setLocationError('נדרשת הרשאת מיקום. בדוק את הגדרות האפליקציה.');
        return;
      }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { coordinate: coord, isValid } = readValidLocationUpdate(loc, 'planning current location');
      if (!isValid || !coord) {
        setLocationError('המיקום שהתקבל אינו תקין. נסה שוב.');
        return;
      }
      setCenter(coord);
      setMode('current');
      setPendingCenter(null);
    } catch {
      setLocationError('לא ניתן לקבל מיקום. ודא שה-GPS פעיל ונסה שוב.');
    } finally {
      setLocating(false);
    }
  };

  const handleMapModeSelect = () => {
    setMode('map');
    setPendingCenter(null);
  };

  // Map tap: only active in 'map' mode before a center is confirmed
  const handleMapPress = useCallback((coord: Coordinate) => {
    if (mode !== 'map' || center) return;
    setPendingCenter(coord);
  }, [mode, center]);

  const handleConfirmCenter = () => {
    if (!pendingCenter) return;
    setCenter(pendingCenter);
    setPendingCenter(null);
  };

  const handleClear = () => {
    clearArea();
    setPendingCenter(null);
    setMode(null);
    setPhase(1);
  };

  const handleRadiusChange = (v: number) => setRadius(v);

  const handlePhase1Continue = () => {
    if (!center) return;
    setPhase(2);
  };

  const handleBackToPhase1 = () => setPhase(1);

  const handleDateChange = (d: Date) => { setDate(d); setDateConfirmed(true); };
  const handleHourChange = (h: number) => { setHour(h); setDateConfirmed(true); };

  const handleContinue = () => {
    if (!center || !dateConfirmed || !isDateInRange) return;
    if (selectedDate === null) setDate(effectiveDate);
    if (selectedHour === null) setHour(effectiveHour);
    router.push('/flight/analysis');
  };

  // ── Date helpers (same as before) ─────────────────────────────────────────
  const _now           = new Date();
  const _rawHour       = _now.getHours();
  const effectiveDate  = selectedDate ?? _now;
  const effectiveHour  = selectedHour ?? (_rawHour < 5 ? 6 : _rawHour > 21 ? 18 : _rawHour);

  const todayStart  = new Date(); todayStart.setHours(0, 0, 0, 0);
  const maxPlanDate = new Date(todayStart); maxPlanDate.setDate(maxPlanDate.getDate() + 3); maxPlanDate.setHours(23, 59, 59, 999);
  const isDateInRange = effectiveDate >= todayStart && effectiveDate <= maxPlanDate;

  const bottomOffset = Platform.OS === 'web' ? 90 : 50;

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <View style={styles.container}>
      <FlightAreaMap
        ref={mapRef}
        style={StyleSheet.absoluteFill}
        initialRegion={initialRegion}
        onPress={handleMapPress}
        showsUserLocation={permissionGranted}
        center={center}
        radius={radius}
        pendingCenter={pendingCenter}
      >
      </FlightAreaMap>

      {/* Empty-state map hint */}
      {!center && !pendingCenter && mode !== 'map' && (
        <View style={styles.emptyOverlay} pointerEvents="none">
          <View style={styles.emptyHintBubble}>
            <Feather name="map-pin" size={20} color={colors.skyBlue} />
            <Text style={styles.emptyHintText}>בחר שיטת סימון אזור הטיסה</Text>
          </View>
        </View>
      )}
      {mode === 'map' && !pendingCenter && !center && (
        <View style={styles.emptyOverlay} pointerEvents="none">
          <View style={styles.emptyHintBubble}>
            <Feather name="target" size={20} color={colors.skyBlue} />
            <Text style={styles.emptyHintText}>הקש על המפה לבחירת נקודת ייחוס</Text>
          </View>
        </View>
      )}

      {/* Top bar */}
      <View style={[styles.topBar, { top: TOP_PAD }]}>
        <Text style={styles.topTitle}>תכנון טיסה</Text>
        {center && (
          <View style={styles.phaseBadge}>
            <Text style={styles.phaseBadgeText}>שלב {phase}/2</Text>
          </View>
        )}
      </View>

      {/* Place search bar — moves map only */}
      <PlaceSearchBar
        style={[styles.searchBar, { top: SEARCH_TOP }]}
        onSelect={(coord) => {
          mapRef.current?.animateToRegion?.({
            latitude:  coord.latitude,
            longitude: coord.longitude,
            latitudeDelta:  0.03,
            longitudeDelta: 0.03,
          }, 800);
        }}
      />

      {/* Zoom + locate controls */}
      <View style={[styles.zoomControls, { top: CONTROLS_TOP }]}>
        <TouchableOpacity style={styles.mapIconBtn}
          onPress={() => mapRef.current?.animateCamera?.({ zoom: 15 }, { duration: 400 })}>
          <Feather name="plus" size={20} color={colors.graphiteMid} />
        </TouchableOpacity>
        <View style={styles.divider} />
        <TouchableOpacity style={styles.mapIconBtn}
          onPress={() => mapRef.current?.animateCamera?.({ zoom: 11 }, { duration: 400 })}>
          <Feather name="minus" size={20} color={colors.graphiteMid} />
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        style={[styles.locateBtn, { top: CONTROLS_TOP + 89 + 12 }]}
        onPress={handleCurrentLocation}
      >
        <Feather name="crosshair" size={20} color={colors.skyBlue} />
      </TouchableOpacity>

      {/* Bottom panel */}
      <View style={[styles.bottomPanel, { bottom: bottomOffset }]}>

        {/* ── Phase 1 ─────────────────────────────────────────────────────── */}
        {phase === 1 && (
          <>
            {/* No center yet: method picker */}
            {!center && (
              <>
                <View style={styles.hintBar}>
                  <View style={styles.hintDot} />
                  <Text style={styles.hintText}>
                    {mode === 'map' && !pendingCenter
                      ? 'הקש על המפה לבחירת נקודת ייחוס'
                      : mode === 'map' && pendingCenter
                      ? 'נקודה נבחרה — אשר או הקש שוב לשינוי'
                      : 'בחר שיטת סימון אזור הטיסה'}
                  </Text>
                </View>

                <View style={styles.hintDivider} />

                {/* Mode buttons */}
                <View style={styles.modeRow}>
                  <TouchableOpacity
                    style={[styles.modeBtn, mode === 'current' && styles.modeBtnActive]}
                    onPress={handleCurrentLocation}
                    disabled={locating}
                  >
                    <Feather
                      name="crosshair"
                      size={18}
                      color={mode === 'current' ? '#fff' : colors.skyBlue}
                    />
                    <Text style={[styles.modeBtnText, mode === 'current' && styles.modeBtnTextActive]}>
                      {locating ? 'מאתר...' : 'מיקום נוכחי'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.modeBtn, mode === 'map' && styles.modeBtnActive]}
                    onPress={handleMapModeSelect}
                  >
                    <Feather
                      name="map-pin"
                      size={18}
                      color={mode === 'map' ? '#fff' : colors.skyBlue}
                    />
                    <Text style={[styles.modeBtnText, mode === 'map' && styles.modeBtnTextActive]}>
                      בחר על המפה
                    </Text>
                  </TouchableOpacity>
                </View>

                {locationError && (
                  <Text style={styles.errorText}>{locationError}</Text>
                )}

                {/* Confirm pending point */}
                {pendingCenter && (
                  <>
                    <View style={styles.hintDivider} />
                    <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirmCenter} activeOpacity={0.85}>
                      <Feather name="check-circle" size={18} color="#fff" />
                      <Text style={styles.confirmBtnText}>אשר מיקום</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            )}

            {/* Center confirmed: radius picker + continue */}
            {center && (
              <>
                <View style={styles.confirmedRow}>
                  <View style={styles.confirmedLeft}>
                    <Feather name="map-pin" size={16} color={colors.skyBlue} />
                    <Text style={styles.confirmedLabel}>
                      {center.latitude.toFixed(4)}, {center.longitude.toFixed(4)}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
                    <Text style={styles.clearBtnText}>נקה</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.hintDivider} />

                <View style={styles.radiusHeader}>
                  <Text style={styles.radiusLabel}>רדיוס טיסה</Text>
                  <View style={styles.radiusValueBadge}>
                    <Text style={styles.radiusValue}>{radius}</Text>
                    <Text style={styles.radiusUnit}>מ׳</Text>
                  </View>
                </View>

                <RadiusSlider value={radius} onChange={handleRadiusChange} />

                <View style={styles.radiusMinMax}>
                  <Text style={styles.radiusMinMaxText}>50 מ׳</Text>
                  <Text style={styles.radiusMinMaxText}>500 מ׳</Text>
                </View>

                <View style={styles.hintDivider} />

                <TouchableOpacity
                  style={styles.continueBtn}
                  onPress={handlePhase1Continue}
                  activeOpacity={0.85}
                >
                  <Text style={styles.continueBtnText}>המשך לבחירת תאריך</Text>
                  <Feather name="arrow-right" size={18} color="#fff" />
                </TouchableOpacity>
              </>
            )}
          </>
        )}

        {/* ── Phase 2: date / time ─────────────────────────────────────────── */}
        {phase === 2 && (
          <>
            <TouchableOpacity style={styles.backRow} onPress={handleBackToPhase1}>
              <Feather name="arrow-left" size={16} color={colors.skyBlue} />
              <Text style={styles.backText}>שנה אזור טיסה</Text>
            </TouchableOpacity>

            <View style={styles.hintDivider} />

            <FlightDatePicker
              selectedDate={effectiveDate}
              selectedHour={effectiveHour}
              onDateChange={handleDateChange}
              onHourChange={handleHourChange}
            />

            {mustPick && !dateConfirmed && (
              <Text style={styles.dateRequiredHint}>בחר תאריך ושעה לפני המשך</Text>
            )}
            {dateConfirmed && !isDateInRange && (
              <Text style={styles.dateRangeError}>ניתן לתכנן עד 3 ימים קדימה בלבד</Text>
            )}

            <TouchableOpacity
              style={[
                styles.continueBtn,
                (!dateConfirmed || !isDateInRange) && styles.continueBtnDisabled,
              ]}
              onPress={handleContinue}
              disabled={!dateConfirmed || !isDateInRange}
              activeOpacity={0.85}
            >
              <Text style={styles.continueBtnText}>המשך לבדיקה</Text>
              <Feather name="arrow-right" size={18} color="#fff" />
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

// ── Styles ────────────────────────────────────────────────────────────────────

const mapBtnBase = {
  backgroundColor: 'rgba(255,255,255,0.97)' as const,
  borderWidth: 1,
  borderColor: colors.border,
  shadowColor: '#000' as const,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 6,
  elevation: 4,
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.cloudWhite },

  topBar: {
    position: 'absolute', left: 16, right: 16,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.97)',
    paddingHorizontal: 18, paddingVertical: 12, borderRadius: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1, shadowRadius: 12, elevation: 4,
    borderWidth: 1, borderColor: colors.border,
  },
  topTitle: {
    fontFamily: 'DMSans_700Bold', fontSize: 17,
    color: colors.graphite, flex: 1, textAlign: 'center',
  },
  phaseBadge: {
    backgroundColor: colors.skyBlueLight,
    paddingHorizontal: 12, paddingVertical: 5, borderRadius: 12,
  },
  phaseBadgeText: {
    fontFamily: 'SpaceMono_400Regular', fontSize: 12, color: colors.skyBlueDark,
  },

  searchBar:   { position: 'absolute', left: 16, right: 16, zIndex: 20 },

  zoomControls: { position: 'absolute', right: 16, ...mapBtnBase, borderRadius: 12, overflow: 'hidden' },
  mapIconBtn:   { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  divider:      { height: 1, backgroundColor: colors.border, marginHorizontal: 8 },
  locateBtn: {
    position: 'absolute', right: 16,
    width: 44, height: 44, ...mapBtnBase, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },

  bottomPanel: {
    position: 'absolute', left: 16, right: 16,
    backgroundColor: 'rgba(255,255,255,0.98)', borderRadius: 22,
    padding: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1, shadowRadius: 20, elevation: 10,
    borderWidth: 1, borderColor: colors.border,
  },

  // Empty-state overlay
  emptyOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
  },
  emptyHintBubble: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(255,255,255,0.93)',
    paddingHorizontal: 20, paddingVertical: 14,
    borderRadius: 20, borderWidth: 1, borderColor: colors.border,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1, shadowRadius: 12, elevation: 6,
  },
  emptyHintText: {
    fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.graphite,
  },

  // Shared bottom panel components
  hintBar:  { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 2 },
  hintDot:  { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.skyBlue },
  hintText: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: '#475569', flex: 1 },
  hintDivider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 12 },

  // Method picker
  modeRow: { flexDirection: 'row', gap: 10 },
  modeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    paddingVertical: 13, borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1.5, borderColor: colors.skyBlue,
  },
  modeBtnActive: { backgroundColor: colors.skyBlue, borderColor: colors.skyBlue },
  modeBtnText:     { fontFamily: 'DMSans_600SemiBold', fontSize: 14, color: colors.skyBlue },
  modeBtnTextActive: { color: '#fff' },

  errorText: {
    fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.unsafe,
    textAlign: 'center', marginTop: 8,
  },

  // Confirm pending point
  confirmBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.safe, borderRadius: 14,
    paddingVertical: 14,
  },
  confirmBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#fff' },

  // Confirmed center row
  confirmedRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  confirmedLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  confirmedLabel: {
    fontFamily: 'SpaceMono_400Regular', fontSize: 12, color: colors.graphiteMid,
  },
  clearBtn: {
    paddingHorizontal: 12, paddingVertical: 6,
    backgroundColor: colors.unsafeLight, borderRadius: 8,
  },
  clearBtnText: {
    fontFamily: 'DMSans_500Medium', fontSize: 12, color: colors.unsafe,
  },

  // Radius picker
  radiusHeader: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 8,
  },
  radiusLabel: {
    fontFamily: 'DMSans_500Medium', fontSize: 14, color: colors.graphite,
  },
  radiusValueBadge: {
    flexDirection: 'row', alignItems: 'baseline', gap: 3,
    backgroundColor: colors.skyBlueLight,
    paddingHorizontal: 12, paddingVertical: 4, borderRadius: 10,
  },
  radiusValue: {
    fontFamily: 'SpaceMono_700Bold', fontSize: 18, color: colors.skyBlueDark,
  },
  radiusUnit: {
    fontFamily: 'DMSans_500Medium', fontSize: 12, color: colors.skyBlueDark,
  },
  radiusMinMax: {
    flexDirection: 'row', justifyContent: 'space-between', marginTop: 2,
  },
  radiusMinMaxText: {
    fontFamily: 'DMSans_400Regular', fontSize: 11, color: colors.graphiteLight,
  },

  // Phase 2
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontFamily: 'DMSans_500Medium', fontSize: 14, color: colors.skyBlue },

  // Shared buttons
  continueBtn: {
    backgroundColor: colors.skyBlue, borderRadius: 14, paddingVertical: 16,
    alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 8,
    marginTop: 12,
  },
  continueBtnDisabled: { backgroundColor: colors.graphiteLight },
  continueBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: '#fff', letterSpacing: 0.3 },

  dateRequiredHint: {
    fontFamily: 'DMSans_400Regular', fontSize: 12,
    color: colors.caution, textAlign: 'center', marginTop: 8,
  },
  dateRangeError: {
    fontFamily: 'DMSans_500Medium', fontSize: 12,
    color: colors.unsafe, textAlign: 'center', marginTop: 8,
  },
});
