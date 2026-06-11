import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import MapView, {
  Marker,
  Polygon,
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

export type PlatformMapHandle = {
  animateToRegion: (region: Region, duration?: number) => void;
  animateCamera: (camera: object, options?: object) => void;
  fitToCoordinates: (coords: Coordinate[], options?: object) => void;
};

type Props = {
  style?: StyleProp<ViewStyle>;
  initialRegion: Region;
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

const PlatformMap = forwardRef<PlatformMapHandle, Props>(function PlatformMap(
  {
    style,
    initialRegion,
    onPress,
    showsUserLocation = false,
    scrollEnabled = true,
    zoomEnabled = true,
    polygon,
    markers,
    draggableMarkers = false,
    onMarkerDragEnd,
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

  return (
    <MapView
      ref={mapRef}
      style={style}
      initialRegion={initialRegion}
      onPress={onPress}
      showsUserLocation={showsUserLocation}
      scrollEnabled={scrollEnabled}
      zoomEnabled={zoomEnabled}
      provider={PROVIDER_GOOGLE}
    >
      {polygon && polygon.length >= 3 && (
        <Polygon
          coordinates={polygon}
          fillColor="rgba(14, 165, 233, 0.12)"
          strokeColor="rgba(14, 165, 233, 0.65)"
          strokeWidth={2}
        />
      )}

      {markers?.map((coordinate, index) => (
        <Marker
          key={`${coordinate.latitude}-${coordinate.longitude}-${index}`}
          coordinate={coordinate}
          draggable={draggableMarkers}
          pinColor="#0EA5E9"
          onDragEnd={(event) => {
            onMarkerDragEnd?.(index, event.nativeEvent.coordinate);
          }}
        />
      ))}

      {children}
    </MapView>
  );
});

export default PlatformMap;
