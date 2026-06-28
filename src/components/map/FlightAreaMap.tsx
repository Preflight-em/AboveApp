/**
 * FlightAreaMap — react-native-maps implementation for point+radius area selection.
 *
 * Renders a MapView with:
 *   - A pending (unconfirmed) marker when the user has tapped but not confirmed
 *   - A confirmed marker + filled Circle when a center point is set
 *   - Imperative ref: animateToRegion, animateCamera, fitToCoordinates
 *
 * Used in two modes:
 *   Interactive (planning screen): onPress supplied, pendingCenter managed outside
 *   Read-only   (flight detail):   no onPress, center + radius display only
 *
 * Web: see FlightAreaMap.web.tsx (PlatformMap fallback).
 */
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import MapView, {
  Marker,
  Circle,
  PROVIDER_GOOGLE,
} from 'react-native-maps';

export type Coordinate = {
  latitude: number;
  longitude: number;
};

type Region = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};

export type FlightAreaMapHandle = {
  animateToRegion: (region: Region, duration?: number) => void;
  animateCamera: (camera: object, options?: object) => void;
  fitToCoordinates: (coords: Coordinate[], options?: object) => void;
};

type Props = {
  style?: StyleProp<ViewStyle>;
  initialRegion: Region;
  /** Confirmed flight center point — renders blue marker + filled circle. */
  center?: Coordinate | null;
  /** Circle radius in meters. Used only when center is set. */
  radius?: number;
  /** Unconfirmed tap point — renders a ghost marker awaiting confirmation. */
  pendingCenter?: Coordinate | null;
  onPress?: (coord: Coordinate) => void;
  showsUserLocation?: boolean;
  scrollEnabled?: boolean;
  zoomEnabled?: boolean;
  children?: React.ReactNode;
};

const FlightAreaMap = forwardRef<FlightAreaMapHandle, Props>(function FlightAreaMap(
  {
    style,
    initialRegion,
    center,
    radius = 50,
    pendingCenter,
    onPress,
    showsUserLocation = false,
    scrollEnabled = true,
    zoomEnabled = true,
    children,
  },
  ref,
) {
  const mapRef = useRef<MapView>(null);

  useImperativeHandle(ref, () => ({
    animateToRegion: (region, duration = 800) => {
      mapRef.current?.animateToRegion(region, duration);
    },
    animateCamera: (camera, options = {}) => {
      mapRef.current?.animateCamera(camera as any, options as any);
    },
    fitToCoordinates: (coords, options = {}) => {
      mapRef.current?.fitToCoordinates(coords, options as any);
    },
  }));

  const handlePress = (e: any) => {
    if (e.nativeEvent?.action === 'polygon-press') return;
    const coord = e.nativeEvent?.coordinate;
    if (coord && onPress) onPress(coord);
  };

  return (
    <MapView
      ref={mapRef}
      style={style}
      initialRegion={initialRegion}
      onPress={handlePress}
      showsUserLocation={showsUserLocation}
      scrollEnabled={scrollEnabled}
      zoomEnabled={zoomEnabled}
      provider={PROVIDER_GOOGLE}
    >
      {children}

      {/* Confirmed center: filled circle overlay */}
      {center && (
        <Circle
          center={center}
          radius={radius}
          fillColor="rgba(14, 165, 233, 0.12)"
          strokeColor="rgba(14, 165, 233, 0.65)"
          strokeWidth={2}
          zIndex={10}
        />
      )}

      {/* Confirmed center: blue pin */}
      {center && (
        <Marker
          coordinate={center}
          pinColor="#0EA5E9"
          zIndex={11}
        />
      )}

      {/* Pending (unconfirmed) tap — ghost marker in a muted color */}
      {pendingCenter && !center && (
        <Marker
          coordinate={pendingCenter}
          pinColor="#94A3B8"
          opacity={0.75}
          zIndex={11}
        />
      )}

    </MapView>
  );
});

export default FlightAreaMap;
