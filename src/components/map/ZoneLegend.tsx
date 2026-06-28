import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  AIRSPACE_CATEGORY_CONFIG,
  AIRSPACE_CATEGORY_PRIORITY,
} from '@/domain/airspace';

export function ZoneLegend({ style }: { style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.container, style]} accessibilityLabel="מקרא אזורי מרחב אווירי">
      {AIRSPACE_CATEGORY_PRIORITY.map((zoneType) => {
        const display = AIRSPACE_CATEGORY_CONFIG[zoneType];
        return (
          <View key={zoneType} style={styles.item}>
            <View style={[styles.dot, { backgroundColor: display.strokeColor }]} />
            <Text style={styles.label}>{display.label}</Text>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 164,
    backgroundColor: 'rgba(255,255,255,0.96)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 3,
  },
  item: {
    minHeight: 18,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  label: {
    flex: 1,
    textAlign: 'right',
    fontFamily: 'DMSans_500Medium',
    fontSize: 11,
    color: '#334155',
  },
});
