/**
 * TODO: Replace placeholder with @rnmapbox/maps once a Mapbox token is configured.
 *
 * To enable:
 *  1. Add EXPO_PUBLIC_MAPBOX_TOKEN to .env
 *  2. Install: npx expo install @rnmapbox/maps
 *  3. Follow Mapbox native setup: https://github.com/rnmapbox/maps#installation
 *  4. Replace this file's body with the full native Mapbox implementation.
 */
import React, { forwardRef } from 'react';
import { View, Text, StyleSheet, StyleProp, ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

export type Coordinate = {
  latitude: number;
  longitude: number;
};

type Props = {
  style?: StyleProp<ViewStyle>;
  initialRegion: {
    latitude: number;
    longitude: number;
    latitudeDelta: number;
    longitudeDelta: number;
  };
  onPress?: (event: any) => void;
  showsUserLocation?: boolean;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  polygon?: Coordinate[];
  markers?: Coordinate[];
  draggableMarkers?: boolean;
  onMarkerDragEnd?: (index: number, coord: Coordinate) => void;
  children?: React.ReactNode;
};

const PlatformMap = forwardRef<View, Props>(function PlatformMap(
  { style, initialRegion, onPress, polygon, children },
  ref
) {
  return (
    <View ref={ref} style={[styles.container, style]}>
      {/* Grid background */}
      <View style={StyleSheet.absoluteFill}>
        {Array.from({ length: 8 }).map((_, i) => (
          <View key={i} style={styles.gridRow}>
            {Array.from({ length: 8 }).map((_, j) => (
              <View key={j} style={styles.gridCell} />
            ))}
          </View>
        ))}
      </View>

      {/* Tap overlay */}
      {onPress && (
        <View
          style={StyleSheet.absoluteFill}
          // @ts-ignore web onClick
          onClick={(e: any) => {
            const rect = e.currentTarget?.getBoundingClientRect?.();
            if (!rect) return;
            const x = e.clientX - rect.left;
            const y = e.clientY - rect.top;
            const lat = initialRegion.latitude + (0.5 - y / rect.height) * initialRegion.latitudeDelta;
            const lon = initialRegion.longitude + (x / rect.width - 0.5) * initialRegion.longitudeDelta;
            onPress({ nativeEvent: { coordinate: { latitude: lat, longitude: lon } } });
          }}
        />
      )}

      <View style={styles.centerIcon}>
        <Feather name="crosshair" size={32} color={colors.skyBlue} style={{ opacity: 0.25 } as any} />
      </View>

      {polygon && polygon.length > 0 && (
        <View style={styles.pointsBadge}>
          <Feather name="map-pin" size={12} color={colors.skyBlue} />
          <Text style={styles.pointsText}>{polygon.length} points</Text>
        </View>
      )}

      <View style={styles.coordsBadge}>
        <Text style={styles.coordsText}>
          {initialRegion.latitude.toFixed(4)}, {initialRegion.longitude.toFixed(4)}
        </Text>
      </View>

      <View style={styles.mapStubBadge}>
        <Feather name="map" size={11} color={colors.skyBlueDark} />
        <Text style={styles.mapStubText}>Map placeholder</Text>
      </View>

      {onPress && (
        <View style={styles.tapHint}>
          <Feather name="mouse-pointer" size={11} color={colors.skyBlueDark} />
          <Text style={styles.tapHintText}>Tap to place points</Text>
        </View>
      )}

      {children}
    </View>
  );
});

export default PlatformMap;

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#dce8f5',
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridRow: { flex: 1, flexDirection: 'row' },
  gridCell: { flex: 1, borderWidth: 0.5, borderColor: 'rgba(14,165,233,0.12)' },
  centerIcon: { position: 'absolute' },
  pointsBadge: {
    position: 'absolute', top: 10, right: 10,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 5,
  },
  pointsText: { fontSize: 12, color: colors.skyBlueDark, fontFamily: 'DMSans_500Medium' },
  coordsBadge: {
    position: 'absolute', bottom: 10, left: 10,
    backgroundColor: 'rgba(255,255,255,0.92)',
    paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8,
  },
  coordsText: { fontSize: 11, color: colors.graphiteMid, fontFamily: 'SpaceMono_400Regular' },
  mapStubBadge: {
    position: 'absolute', top: 10, left: 10,
    backgroundColor: 'rgba(14,165,233,0.10)',
    paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: 6, flexDirection: 'row', alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: 'rgba(14,165,233,0.25)',
  },
  mapStubText: { fontSize: 10, color: colors.skyBlueDark, fontFamily: 'DMSans_500Medium' },
  tapHint: {
    position: 'absolute', bottom: 10, right: 10,
    backgroundColor: 'rgba(14,165,233,0.10)',
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, flexDirection: 'row', alignItems: 'center', gap: 5,
  },
  tapHintText: { fontSize: 11, color: colors.skyBlueDark, fontFamily: 'DMSans_400Regular' },
});
