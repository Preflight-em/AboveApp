/**
 * Planning screen — point + radius area selection.
 *
 * Phase 1: Area selection
 *   - Tap on map to place a pending pin, confirm it explicitly
 *   - Radius slider (50–500 m) shown after center is confirmed (expandable)
 *   - "המשך" advances to Phase 2
 *
 * Phase 2: Date / time selection
 *   - FlightDatePicker unchanged
 *   - "בדוק תנאי טיסה" navigates to /flight/analysis
 *
 * Store writes: center (Coordinate | null), radius (number), selectedDate, selectedHour
 * Store reads:  center, radius, selectedDate, selectedHour
 */
import React, { useState, useRef, useCallback, useEffect, useReducer } from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity,
  Platform, GestureResponderEvent, Animated,
} from 'react-native';
import * as Location from 'expo-location';
import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { Marker } from 'react-native-maps';
import colors from '@/constants/colors';
import FlightAreaMap, { type FlightAreaMapHandle, type Coordinate } from '@/components/map/FlightAreaMap';
import { FlightDatePicker } from '@/components/ui/FlightDatePicker';
import { useFlightStore } from '@/stores/flightStore';
import { PlaceSearchBar } from '@/components/map/PlaceSearchBar';
import { AirspaceLayers } from '@/components/map/AirspaceLayers';
import { AirspaceLayerControl } from '@/components/map/AirspaceLayerControl';
import { AirspaceZoneDetails } from '@/components/map/AirspaceZoneDetails';
import { ZoneLegend } from '@/components/map/ZoneLegend';
import type { AirspaceFeature } from '@/data/airspace/airspace.types';
import {
  createInitialAirspaceVisualState,
  reduceAirspaceVisualState,
} from '@/domain/airspaceVisualState';
import { readValidLocationUpdate } from '@/utils/location';
import { lastCheckedLocationSummary } from '@/utils/lastCheckedLocation';

const DEFAULT_REGION = {
  latitude: 31.7683,
  longitude: 35.2137,
  latitudeDelta: 0.04,
  longitudeDelta: 0.04,
};

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;
const SEARCH_TOP = TOP_PAD + 60;
const CONTROLS_TOP = TOP_PAD + 120;

const MIN_RADIUS = 50;
const MAX_RADIUS = 500;
const THUMB_SIZE = 24;

// Slider section animated height
const SLIDER_SECTION_H = 76;

// ── Radius slider ─────────────────────────────────────────────────────────────

function RadiusSlider({
  value,
  onChange,
  onDragChange,
}: {
  value: number;
  onChange: (v: number) => void;
  onDragChange?: (v: number | null) => void;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const [dragValue, setDragValue] = useState<number | null>(null);
  const displayValue = dragValue ?? value;

  const clampToRange = useCallback((x: number): number => {
    if (trackWidth === 0) return value;
    const ratio = Math.max(0, Math.min(1, x / trackWidth));
    return Math.max(MIN_RADIUS, Math.min(MAX_RADIUS, Math.round(MIN_RADIUS + ratio * (MAX_RADIUS - MIN_RADIUS))));
  }, [trackWidth, value]);

  const ratio = (displayValue - MIN_RADIUS) / (MAX_RADIUS - MIN_RADIUS);
  const thumbLeft = trackWidth > 0 ? ratio * (trackWidth - THUMB_SIZE) : 0;
  const fillWidth = trackWidth > 0 ? ratio * trackWidth : 0;

  return (
    <View
      style={sliderStyles.track}
      onLayout={(e) => setTrackWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(e: GestureResponderEvent) => {
        const v = clampToRange(e.nativeEvent.locationX);
        setDragValue(v);
        onDragChange?.(v);
      }}
      onResponderMove={(e: GestureResponderEvent) => {
        const v = clampToRange(e.nativeEvent.locationX);
        setDragValue(v);
        onDragChange?.(v);
      }}
      onResponderRelease={(e: GestureResponderEvent) => {
        const v = clampToRange(e.nativeEvent.locationX);
        setDragValue(null);
        onDragChange?.(null);
        onChange(v);
      }}
      onResponderTerminate={() => {
        setDragValue(null);
        onDragChange?.(null);
      }}
    >
      <View style={sliderStyles.rail} />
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
  const center = useFlightStore((s) => s.center);
  const radius = useFlightStore((s) => s.radius);
  const setCenter = useFlightStore((s) => s.setCenter);
  const setRadius = useFlightStore((s) => s.setRadius);
  const clearArea = useFlightStore((s) => s.clearArea);
  const selectedDate = useFlightStore((s) => s.selectedDate);
  const selectedHour = useFlightStore((s) => s.selectedHour);
  const setDate = useFlightStore((s) => s.setDate);
  const setHour = useFlightStore((s) => s.setHour);
  const setCheckType = useFlightStore((s) => s.setCheckType);
  const lastCheckedLocation = useFlightStore((s) => s.lastCheckedLocation);

  // ── Local UI state ────────────────────────────────────────────────────────
  const mapRef = useRef<FlightAreaMapHandle>(null);
  const [initialRegion, setInitialRegion] = useState(DEFAULT_REGION);
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [mode, setMode] = useState<'map' | null>('map');
  const [pendingCenter, setPendingCenter] = useState<Coordinate | null>(null);
  const [phase, setPhase] = useState<1 | 2>(
    mustPick && center ? 2 : 1
  );
  const [dateConfirmed, setDateConfirmed] = useState(!mustPick);
  const [displayRadius, setDisplayRadius] = useState<number | null>(null);
  const [sliderExpanded, setSliderExpanded] = useState(false);
  const [airspaceVisualState, dispatchAirspaceVisual] = useReducer(
    reduceAirspaceVisualState,
    undefined,
    createInitialAirspaceVisualState,
  );

  // ── Animations ────────────────────────────────────────────────────────────
  const confirmAnim = useRef(new Animated.Value(0)).current;
  const sliderAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(confirmAnim, {
      toValue: pendingCenter ? 1 : 0,
      duration: 220,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [!!pendingCenter]);

  useEffect(() => {
    Animated.timing(sliderAnim, {
      toValue: sliderExpanded ? 1 : 0,
      duration: 240,
      useNativeDriver: false,
    }).start();
  }, [sliderExpanded]);

  // Collapse slider when center is cleared
  useEffect(() => {
    if (!center) setSliderExpanded(false);
  }, [center]);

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
        latitude: center.latitude,
        longitude: center.longitude,
        latitudeDelta: delta,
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
          latitude: coordinate.latitude,
          longitude: coordinate.longitude,
          latitudeDelta: 0.04,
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

  // const handleCurrentLocation = async () => {
  //   setLocationError(null);
  //   setLocating(true);
  //   try {
  //     const { status } = await Location.requestForegroundPermissionsAsync();
  //     if (status !== 'granted') {
  //       setLocationError('נדרשת הרשאת מיקום. בדוק את הגדרות האפליקציה.');
  //       return;
  //     }
  //     const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  //     const { coordinate: coord, isValid } = readValidLocationUpdate(loc, 'planning current location');
  //     if (!isValid || !coord) {
  //       setLocationError('המיקום שהתקבל אינו תקין. נסה שוב.');
  //       return;
  //     }
  //     setCenter(coord);
  //     setMode('current');
  //     setPendingCenter(null);
  //   } catch {
  //     setLocationError('לא ניתן לקבל מיקום. ודא שה-GPS פעיל ונסה שוב.');
  //   } finally {
  //     setLocating(false);
  //   }
  // };

  const handleMapModeSelect = () => {
    setMode('map');
    setPendingCenter(null);
  };

  // Map tap: only active in 'map' mode before a center is confirmed
  const handleMapPress = useCallback((coord: Coordinate) => {
    if (center) return;
    setPendingCenter(coord);
  }, [center]);

  const handleConfirmCenter = () => {
    if (!pendingCenter) return;
    setCenter(pendingCenter);
    setPendingCenter(null);
  };

  const handleUseLastCheckedLocation = () => {
    if (!lastCheckedLocation) return;
    setCenter(lastCheckedLocation.center);
    setRadius(lastCheckedLocation.radius);
    setPendingCenter(null);
    setMode('map');
    setPhase(1);
  };

  const handleClear = () => {
    clearArea();
    setPendingCenter(null);
    setMode('map');
    setPhase(1);
  };

  const handleRadiusChange = (v: number) => { setDisplayRadius(null); setRadius(v); };

  const handleAirspaceZonePress = (feature: AirspaceFeature) => {
    dispatchAirspaceVisual({ type: 'select-zone', feature });
  };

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
    setCheckType('planned');
    router.push('/flight/analysis');
  };

  // ── Date helpers ──────────────────────────────────────────────────────────
  const _now = new Date();
  const _rawHour = _now.getHours();
  const effectiveDate = selectedDate ?? _now;
  const effectiveHour = selectedHour ?? (_rawHour < 5 ? 6 : _rawHour > 21 ? 18 : _rawHour);

  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const maxPlanDate = new Date(todayStart); maxPlanDate.setDate(maxPlanDate.getDate() + 3); maxPlanDate.setHours(23, 59, 59, 999);
  const isDateInRange = effectiveDate >= todayStart && effectiveDate <= maxPlanDate;

  const bottomOffset = Platform.OS === 'web' ? 90 : 50;

  // Derived display
  const activeRadius = displayRadius ?? radius;

  // Top bar title based on state
  const topTitle = phase === 2
    ? 'בחירת זמן טיסה'
    : center
      ? 'אזור נבחר'
      : 'בחר אזור לטיסה';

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
        radius={activeRadius}
        pendingCenter={pendingCenter}
      >
        <AirspaceLayers
          visibleZoneTypes={airspaceVisualState.visibleZoneTypes}
          selectedZoneId={airspaceVisualState.selectedZone?.properties.id}
          onZonePress={handleAirspaceZonePress}
        />

        {/* Radius label pinned to the confirmed center */}
        {center && (
          <Marker
            coordinate={center}
            anchor={{ x: 0.5, y: 3.2 }}
            tracksViewChanges={false}
            zIndex={12}
          >
            <View style={styles.radiusMapLabel} pointerEvents="none">
              <Text style={styles.radiusMapLabelText}>
                {`רדיוס ${activeRadius} מ׳`}
              </Text>
            </View>
          </Marker>
        )}
      </FlightAreaMap>

      {/* Top bar */}
      <View style={[styles.topBar, { top: TOP_PAD }]}>
        {phase === 2 && (
          <TouchableOpacity style={styles.topBackBtn} onPress={handleBackToPhase1}>
            <Feather name="arrow-right" size={18} color={colors.skyBlue} />
          </TouchableOpacity>
        )}
        <Text style={styles.topTitle}>{topTitle}</Text>
        {center && phase === 1 && (
          <View style={styles.phaseBadge}>
            <View style={styles.phaseDot} />
            <Text style={styles.phaseBadgeText}>שלב 1</Text>
          </View>
        )}
        {phase === 2 && (
          <View style={[styles.phaseBadge, styles.phaseBadge2]}>
            <Text style={styles.phaseBadgeText}>שלב 2</Text>
          </View>
        )}
      </View>

      {/* Place search bar */}
      <PlaceSearchBar
        style={[styles.searchBar, { top: SEARCH_TOP }]}
        onSelect={(coord) => {
          mapRef.current?.animateToRegion?.({
            latitude: coord.latitude,
            longitude: coord.longitude,
            latitudeDelta: 0.03,
            longitudeDelta: 0.03,
          }, 800);
        }}
      />

      {/* Zoom controls */}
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

      {/* Airspace legend and presentation-only layer control */}
      <View style={[styles.airspaceControls, { top: CONTROLS_TOP }]}>
        <TouchableOpacity
          style={styles.layersButton}
          onPress={() => dispatchAirspaceVisual({ type: 'open-layer-control' })}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="בחירת שכבות מרחב אווירי"
        >
          <Feather name="layers" size={16} color={colors.skyBlueDark} />
          <Text style={styles.layersButtonText}>שכבות</Text>
        </TouchableOpacity>
        <ZoneLegend />
      </View>

      {/* ── Bottom panel ─────────────────────────────────────────────────────── */}
      <View style={[styles.bottomPanel, { bottom: bottomOffset }]}>

        {/* ── Phase 1 ──────────────────────────────────────────────────────── */}
        {phase === 1 && (
          <>
            {/* No center yet */}
            {!center && (
              <>
                {/* Guidance row */}
                <View style={styles.hintBar}>
                  <View style={styles.hintDot} />
                  <Text style={styles.hintText}>
                    {pendingCenter
                      ? 'נקודה נבחרה — אשר או הקש שוב לשינוי'
                      : 'הקש על המפה לבחירת נקודת ייחוס'}
                  </Text>
                </View>

                {/* Animated confirm button */}
                {pendingCenter !== null && (
                  <Animated.View style={{ opacity: confirmAnim, marginTop: 12 }}>
                    <TouchableOpacity style={styles.confirmBtn} onPress={handleConfirmCenter} activeOpacity={0.85}>
                      <Feather name="check-circle" size={18} color="#fff" />
                      <Text style={styles.confirmBtnText}>אשר מיקום</Text>
                    </TouchableOpacity>
                  </Animated.View>
                )}

                {lastCheckedLocation && pendingCenter === null && (
                  <TouchableOpacity
                    style={styles.lastLocationOption}
                    onPress={handleUseLastCheckedLocation}
                    activeOpacity={0.85}
                    accessibilityRole="button"
                    accessibilityLabel="השתמש בנקודה האחרונה"
                  >
                    <View style={styles.lastLocationIcon}>
                      <Feather name="rotate-ccw" size={17} color={colors.skyBlueDark} />
                    </View>
                    <View style={styles.lastLocationTextCol}>
                      <Text style={styles.lastLocationTitle}>השתמש בנקודה האחרונה</Text>
                      <Text style={styles.lastLocationCopy}>בדיקה חוזרת באותו מיקום עם שינוי פרמטרים</Text>
                      <Text style={styles.lastLocationMeta} numberOfLines={1}>
                        {lastCheckedLocationSummary(lastCheckedLocation)}
                      </Text>
                    </View>
                  </TouchableOpacity>
                )}

                <View style={styles.hintDivider} />

                {/* CTA — disabled until selection */}
                <TouchableOpacity
                  style={[styles.continueBtn, styles.continueBtnDisabled]}
                  disabled
                  activeOpacity={1}
                >
                  <Text style={styles.continueBtnText}>בדוק תנאי טיסה</Text>
                </TouchableOpacity>

                {/* Trust hints */}
                <View style={styles.trustRow}>
                  <Feather name="shield" size={11} color={colors.graphiteLight} />
                  <Text style={styles.trustText}>מבוסס מיקום · יש לבדוק NOTAM בנפרד</Text>
                </View>
              </>
            )}

            {/* Center confirmed — area summary + radius control */}
            {center && (
              <>
                {/* Area label */}
                <View style={styles.areaSelectedRow}>
                  <View style={styles.areaSelectedBadge}>
                    <Feather name="map-pin" size={13} color={colors.skyBlueDark} />
                    <Text style={styles.areaSelectedBadgeText}>אזור נבחר</Text>
                  </View>
                  <TouchableOpacity onPress={handleClear} style={styles.clearBtn}>
                    <Text style={styles.clearBtnText}>נקה</Text>
                  </TouchableOpacity>
                </View>

                {/* Coordinates */}
                <Text style={styles.coordsText}>
                  {center.latitude.toFixed(4)}, {center.longitude.toFixed(4)}
                </Text>

                <View style={styles.hintDivider} />

                {/* Radius toggle row */}
                <TouchableOpacity
                  style={styles.radiusToggleRow}
                  onPress={() => setSliderExpanded(!sliderExpanded)}
                  activeOpacity={0.75}
                >
                  <Feather
                    name={sliderExpanded ? 'chevron-up' : 'chevron-down'}
                    size={16}
                    color={colors.graphiteLight}
                  />
                  <View style={styles.radiusToggleLeft}>
                    <Text style={styles.radiusLabel}>רדיוס טיסה</Text>
                    <View style={styles.radiusValueBadge}>
                      <Text style={styles.radiusValue}>{activeRadius}</Text>
                      <Text style={styles.radiusUnit}>מ׳</Text>
                    </View>
                  </View>
                </TouchableOpacity>

                {/* Animated slider section */}
                <Animated.View style={[
                  styles.sliderSection,
                  {
                    maxHeight: sliderAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, SLIDER_SECTION_H],
                    }),
                    opacity: sliderAnim,
                  },
                ]}>
                  <RadiusSlider
                    value={radius}
                    onChange={handleRadiusChange}
                    onDragChange={setDisplayRadius}
                  />
                  <View style={styles.radiusMinMax}>
                    <Text style={styles.radiusMinMaxText}>50 מ׳</Text>
                    <Text style={styles.radiusMinMaxText}>500 מ׳</Text>
                  </View>
                </Animated.View>

                <View style={[styles.hintDivider, { marginTop: sliderExpanded ? 8 : 12 }]} />

                <TouchableOpacity
                  style={styles.continueBtn}
                  onPress={handlePhase1Continue}
                  activeOpacity={0.85}
                >
                  <Text style={styles.continueBtnText}>המשך לבחירת תאריך</Text>
                  <Feather name="arrow-left" size={18} color="#fff" />
                </TouchableOpacity>

                {/* Trust hints */}
                <View style={styles.trustRow}>
                  <Feather name="shield" size={11} color={colors.graphiteLight} />
                  <Text style={styles.trustText}>מבוסס מיקום · יש לבדוק NOTAM בנפרד</Text>
                </View>
              </>
            )}
          </>
        )}

        {/* ── Phase 2: date / time ─────────────────────────────────────────── */}
        {phase === 2 && (
          <>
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

            <View style={styles.hintDivider} />

            {/* CTA with subtitle */}
            <TouchableOpacity
              style={[
                styles.continueBtn,
                (!dateConfirmed || !isDateInRange) && styles.continueBtnDisabled,
              ]}
              onPress={handleContinue}
              disabled={!dateConfirmed || !isDateInRange}
              activeOpacity={0.85}
            >
              <Feather name="arrow-left" size={18} color="#fff" />
              <View style={styles.ctaTextBlock}>
                <Text style={styles.continueBtnText}>בדוק תנאי טיסה</Text>
                <Text style={styles.ctaSubtitle}>קבל אינדיקציה לאזור הנבחר</Text>
              </View>
            </TouchableOpacity>

            {/* Trust hints */}
            <View style={styles.trustRow}>
              <Feather name="shield" size={11} color={colors.graphiteLight} />
              <Text style={styles.trustText}>מבוסס מיקום · יש לבדוק NOTAM בנפרד</Text>
            </View>
          </>
        )}
      </View>

      <AirspaceLayerControl
        visible={airspaceVisualState.layerControlOpen}
        visibleZoneTypes={airspaceVisualState.visibleZoneTypes}
        onToggle={(zoneType) => dispatchAirspaceVisual({ type: 'toggle-zone-type', zoneType })}
        onClose={() => dispatchAirspaceVisual({ type: 'close-layer-control' })}
      />

      <AirspaceZoneDetails
        feature={airspaceVisualState.selectedZone}
        onClose={() => dispatchAirspaceVisual({ type: 'close-zone-details' })}
      />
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

  // ── Top bar ────────────────────────────────────────────────────────────────
  topBar: {
    position: 'absolute', left: 16, right: 16,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.97)',
    paddingHorizontal: 16, paddingVertical: 12, borderRadius: 18,
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1, shadowRadius: 12, elevation: 4,
    borderWidth: 1, borderColor: colors.border,
  },
  topTitle: {
    fontFamily: 'DMSans_700Bold', fontSize: 17,
    color: colors.graphite, flex: 1, textAlign: 'center',
  },
  topBackBtn: {
    width: 32, height: 32,
    alignItems: 'center', justifyContent: 'center',
  },
  phaseBadge: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.skyBlueLight,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12,
  },
  phaseBadge2: {
    backgroundColor: colors.surfaceElevated,
  },
  phaseDot: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: colors.skyBlue,
  },
  phaseBadgeText: {
    fontFamily: 'SpaceMono_400Regular', fontSize: 11, color: colors.skyBlueDark,
  },

  // ── Search + zoom ──────────────────────────────────────────────────────────
  searchBar: { position: 'absolute', left: 16, right: 16, zIndex: 20 },
  zoomControls: { position: 'absolute', right: 16, ...mapBtnBase, borderRadius: 12, overflow: 'hidden' },
  airspaceControls: {
    position: 'absolute',
    left: 16,
    alignItems: 'flex-start',
    gap: 8,
  },
  layersButton: {
    minWidth: 88,
    minHeight: 44,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingHorizontal: 13,
    ...mapBtnBase,
    borderRadius: 12,
  },
  layersButtonText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 13,
    color: colors.graphite,
  },
  mapIconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: colors.border, marginHorizontal: 8 },

  // ── Radius map label (inside MapView via Marker children) ──────────────────
  radiusMapLabel: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 8,
    paddingHorizontal: 10, paddingVertical: 4,
    borderWidth: 1, borderColor: colors.border,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1, shadowRadius: 3,
    elevation: 2,
  },
  radiusMapLabelText: {
    fontFamily: 'SpaceMono_400Regular', fontSize: 11,
    color: colors.skyBlueDark,
  },

  // ── Bottom panel ───────────────────────────────────────────────────────────
  bottomPanel: {
    position: 'absolute', left: 16, right: 16,
    backgroundColor: 'rgba(255,255,255,0.98)', borderRadius: 22,
    padding: 20,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1, shadowRadius: 20, elevation: 10,
    borderWidth: 1, borderColor: colors.border,
  },

  // Shared bottom panel components
  hintBar: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, paddingVertical: 2 },
  hintDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: colors.skyBlue },
  hintText: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: '#475569', flex: 1, textAlign: 'right' },
  hintDivider: { height: 1, backgroundColor: '#E2E8F0', marginVertical: 12 },

  // Confirm pending point
  confirmBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: colors.safe, borderRadius: 14,
    paddingVertical: 14,
  },
  confirmBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#fff' },

  // Explicit reuse of the last analyzed point
  lastLocationOption: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.skyBlueLight,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    borderRadius: 14,
    padding: 12,
    marginTop: 12,
  },
  lastLocationIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lastLocationTextCol: { flex: 1, minWidth: 0, gap: 2 },
  lastLocationTitle: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 14,
    color: colors.navy,
    textAlign: 'right',
  },
  lastLocationCopy: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    color: colors.navyMid,
    textAlign: 'right',
  },
  lastLocationMeta: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: 11,
    color: colors.graphiteMid,
    textAlign: 'right',
  },

  // Area selected (center confirmed)
  areaSelectedRow: {
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between',
    marginBottom: 6,
  },
  areaSelectedBadge: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 5,
    backgroundColor: colors.skyBlueLight,
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 10,
  },
  areaSelectedBadgeText: {
    fontFamily: 'DMSans_700Bold', fontSize: 12, color: colors.skyBlueDark,
  },
  coordsText: {
    fontFamily: 'SpaceMono_400Regular', fontSize: 11,
    color: colors.graphiteLight, textAlign: 'right',
    marginBottom: 2,
  },
  clearBtn: {
    paddingHorizontal: 12, paddingVertical: 6,
    backgroundColor: colors.unsafeLight, borderRadius: 8,
  },
  clearBtnText: {
    fontFamily: 'DMSans_500Medium', fontSize: 12, color: colors.unsafe,
  },

  // Radius toggle row (tap to expand slider)
  radiusToggleRow: {
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between',
  },
  radiusToggleLeft: {
    flexDirection: 'row-reverse', alignItems: 'center', gap: 10, flex: 1,
  },
  radiusLabel: {
    fontFamily: 'DMSans_500Medium', fontSize: 14, color: colors.graphite, textAlign: 'right',
  },
  radiusValueBadge: {
    flexDirection: 'row', alignItems: 'baseline', gap: 3,
    backgroundColor: colors.skyBlueLight,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10,
  },
  radiusValue: {
    fontFamily: 'SpaceMono_700Bold', fontSize: 16, color: colors.skyBlueDark,
  },
  radiusUnit: {
    fontFamily: 'DMSans_500Medium', fontSize: 12, color: colors.skyBlueDark,
  },

  // Animated slider section
  sliderSection: {
    overflow: 'hidden',
    marginTop: 8,
  },
  radiusMinMax: {
    flexDirection: 'row', justifyContent: 'space-between', marginTop: 2,
  },
  radiusMinMaxText: {
    fontFamily: 'DMSans_400Regular', fontSize: 11, color: colors.graphiteLight,
  },

  // Phase 2
  dateRequiredHint: {
    fontFamily: 'DMSans_400Regular', fontSize: 12,
    color: colors.caution, textAlign: 'center', marginTop: 8,
  },
  dateRangeError: {
    fontFamily: 'DMSans_500Medium', fontSize: 12,
    color: colors.unsafe, textAlign: 'center', marginTop: 8,
  },

  // Shared CTA button
  continueBtn: {
    backgroundColor: colors.skyBlue, borderRadius: 14, paddingVertical: 14,
    alignItems: 'center', flexDirection: 'row-reverse', justifyContent: 'center', gap: 8,
    marginTop: 4,
  },
  continueBtnDisabled: { backgroundColor: colors.graphiteLight },
  continueBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: '#fff', letterSpacing: 0.3 },

  // Phase 2 CTA text block
  ctaTextBlock: { alignItems: 'center', gap: 2 },
  ctaSubtitle: {
    fontFamily: 'DMSans_400Regular', fontSize: 11,
    color: 'rgba(255,255,255,0.75)', letterSpacing: 0.2,
  },

  // Trust layer
  trustRow: {
    flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center',
    gap: 5, marginTop: 10,
  },
  trustText: {
    fontFamily: 'DMSans_400Regular', fontSize: 11,
    color: colors.graphiteLight, textAlign: 'center',
  },
});
