import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import api from '@/services/api';
import { strings } from '@/constants/strings';

export function RecommendedZonesCard() {
  const [zones,   setZones]   = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setLoading(false); return; }
      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude: uLat, longitude: uLon } = loc.coords;
      const res = await api.get('/airspace/permitted-zones');
      const zonesList = (res.data ?? []) as { zoneType?: string; lat?: number; lon?: number; [k: string]: unknown }[];
      const nearest = zonesList
        .filter((z) => z.zoneType === 'OPEN')
        .map((z) => ({
          ...z,
          dist: Math.sqrt(((z.lat ?? 0) - uLat) ** 2 + ((z.lon ?? 0) - uLon) ** 2),
        }))
        .sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0))
        .slice(0, 4);
      setZones(nearest);
    } catch (e) {
      console.warn('RecommendedZones:', e);
    } finally { setLoading(false); }
  };

  if (loading) return (
    <View style={s.card}>
      <ActivityIndicator color="#0EA5E9" />
    </View>
  );
  if (zones.length === 0) return null;

  return (
    <View style={s.card}>
      <View style={s.header}>
        <Ionicons name="checkmark-circle" size={18} color="#22C55E" />
        <Text style={s.title}>{strings.home.recommendedZones}</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 8 }}>
        {zones.map((z, i) => (
          <View key={i} style={s.chip}>
            <Text style={s.chipName}>{z.name}</Text>
            <Text style={s.chipAlt}>עד {z.maxAltitude}מ'</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginHorizontal: 16, marginBottom: 12, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  header: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#1E293B' },
  chip: { backgroundColor: '#F0FDF4', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, borderWidth: 1, borderColor: '#86EFAC', alignItems: 'center', minWidth: 90 },
  chipName: { fontFamily: 'DMSans_700Bold', fontSize: 13, color: '#166534' },
  chipAlt: { fontFamily: 'SpaceMono_400Regular', fontSize: 11, color: '#22C55E', marginTop: 2 },
});
