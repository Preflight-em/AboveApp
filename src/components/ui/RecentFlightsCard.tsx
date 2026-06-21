import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import api from '@/services/api';
import { strings } from '@/constants/strings';

export function RecentFlightsCard() {
  const [flights,   setFlights]   = useState<any[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => { load(); }, []);

  const load = async () => {
    try {
      const res = await api.get('/flights?recent=true&limit=3');
      if (res.error) {
        setLoadError(res.error.message);
        return;
      }
      setFlights(Array.isArray(res.data) ? res.data : []);
    } catch (e: any) {
      setLoadError(e?.message ?? 'שגיאה בטעינת הטיסות');
    }
  };

  return (
    <View style={s.card}>
      <View style={s.header}>
        <TouchableOpacity onPress={() => router.push('/(tabs)/log')}>
          <Text style={s.seeAll}>{strings.home.seeAll}</Text>
        </TouchableOpacity>
        <Text style={s.title}>{strings.home.recentFlights}</Text>
        <Ionicons name="time-outline" size={18} color="#94A3B8" />
      </View>
      {loadError ? (
        <Text style={s.error}>לא ניתן לטעון טיסות אחרונות</Text>
      ) : flights.length === 0 ? (
        <Text style={s.empty}>{strings.home.noFlights}</Text>
      ) : flights.map((f, i) => (
        <TouchableOpacity key={i} style={s.row}
          onPress={() => router.push(`/flight/${f.id}` as Parameters<typeof router.push>[0])}>
          <Ionicons name="chevron-back" size={16} color="#94A3B8" />
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{f.name ?? f.location_name ?? 'טיסה ללא שם'}</Text>
            <Text style={s.meta}>{new Date(f.created_at).toLocaleDateString('he-IL')}</Text>
          </View>
          <View style={s.dot} />
        </TouchableOpacity>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginHorizontal: 16, marginBottom: 12, borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  title: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#1E293B' },
  seeAll: { fontFamily: 'DMSans_500Medium', fontSize: 13, color: '#0EA5E9' },
  empty: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: '#94A3B8', textAlign: 'center', paddingVertical: 12 },
  error: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: '#EF4444', textAlign: 'center', paddingVertical: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 10, borderBottomWidth: 1, borderBottomColor: '#F8FAFC' },
  name: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: '#1E293B', textAlign: 'right' },
  meta: { fontFamily: 'DMSans_400Regular', fontSize: 12, color: '#94A3B8', textAlign: 'right' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
});
