import React, { useState } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity,
  ScrollView, ActivityIndicator, TouchableWithoutFeedback,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import api from '@/services/api';
import { strings } from '@/constants/strings';

const RADIUS_OPTIONS = [5, 10, 20, 50];

const SEV: Record<string, { color: string; bg: string; label: string }> = {
  critical: { color: '#EF4444', bg: '#FEF2F2', label: 'קריטי' },
  warning:  { color: '#F59E0B', bg: '#FFFBEB', label: 'אזהרה' },
  info:     { color: '#3B82F6', bg: '#EFF6FF', label: 'מידע' },
};

interface Props { visible: boolean; onClose: () => void; }

export function NOTAMSearchModal({ visible, onClose }: Props) {
  const [radius,  setRadius]  = useState(10);
  const [loading, setLoading] = useState(false);
  const [notams,  setNotams]  = useState<any[]>([]);
  const [fetched, setFetched] = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  const fetchNOTAMs = async () => {
    setLoading(true); setError(null);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        setError(strings.errors.locationDenied); return;
      }
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const { latitude: lat, longitude: lon } = loc.coords;
      const res = await api.get(
        `/airspace/notam-search?lat=${lat}&lon=${lon}&radius=${radius}`
      );
      type NOTAMItem = { message?: string; number?: string; severity?: string };
      setNotams((res.data as { notams?: NOTAMItem[] } | undefined)?.notams ?? []);
      setFetched(true);
    } catch (e: any) {
      setError(e.message ?? 'שגיאה בטעינת NOTAMs');
    } finally { setLoading(false); }
  };

  return (
    <Modal visible={visible} animationType="slide"
      transparent onRequestClose={onClose}>
      <TouchableWithoutFeedback onPress={onClose}>
        <View style={s.overlay}>
          <TouchableWithoutFeedback>
            <View style={s.sheet}>

              <View style={s.header}>
                <TouchableOpacity onPress={onClose} style={s.closeBtn}>
                  <Ionicons name="close" size={20} color="#94A3B8" />
                </TouchableOpacity>
                <Text style={s.title}>חיפוש NOTAM</Text>
                <View style={s.titleIcon}>
                  <Ionicons name="notifications" size={20} color="#0EA5E9" />
                </View>
              </View>

              <View style={s.disclaimer}>
                <Ionicons name="warning-outline" size={14} color="#F59E0B" />
                <Text style={s.disclaimerText}>{strings.disclaimer}</Text>
              </View>

              <Text style={s.label}>בחר רדיוס חיפוש</Text>
              <View style={s.radRow}>
                {RADIUS_OPTIONS.map(r => (
                  <TouchableOpacity key={r}
                    style={[s.radChip, radius === r && s.radChipOn]}
                    onPress={() => setRadius(r)}>
                    <Text style={[s.radText, radius === r && s.radTextOn]}>
                      {r} ק"מ
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity style={s.searchBtn}
                onPress={fetchNOTAMs} disabled={loading}>
                {loading
                  ? <ActivityIndicator color="#fff" />
                  : <Text style={s.searchBtnText}>חפש NOTAMs במיקומי</Text>
                }
              </TouchableOpacity>

              {error && (
                <View style={s.errorBox}>
                  <Text style={s.errorText}>{error}</Text>
                </View>
              )}

              {fetched && (
                <ScrollView style={{ maxHeight: 320 }}
                  showsVerticalScrollIndicator={false}>
                  {notams.length === 0 ? (
                    <View style={s.empty}>
                      <Ionicons name="checkmark-circle" size={32} color="#22C55E" />
                      <Text style={s.emptyText}>
                        לא נמצאו NOTAMs פעילים{'\n'}ברדיוס {radius} ק"מ
                      </Text>
                    </View>
                  ) : notams.map((n, i) => {
                    const c = SEV[n.severity] ?? SEV.info;
                    return (
                      <View key={i} style={[s.notamCard,
                        { backgroundColor: c.bg, borderColor: c.color + '40' }]}>
                        <View style={s.notamHeader}>
                          <Text style={[s.notamSev, { color: c.color }]}>{c.label}</Text>
                          <Text style={s.notamNum}>{n.number}</Text>
                        </View>
                        <Text style={s.notamMsg}>{n.message?.substring(0, 200)}</Text>
                        {n.endDate && (
                          <Text style={s.notamExp}>
                            בתוקף עד:{' '}
                            {new Date(n.endDate).toLocaleDateString('he-IL')}
                          </Text>
                        )}
                      </View>
                    );
                  })}
                  <View style={s.bottomDisc}>
                    <Text style={s.bottomDiscText}>⚠️ {strings.disclaimer}</Text>
                  </View>
                </ScrollView>
              )}

            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.6)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, maxHeight: '88%' },
  header: { flexDirection: 'row-reverse', alignItems: 'center', marginBottom: 16, gap: 10 },
  closeBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: '#F1F5F9', alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: 'DMSans_700Bold', fontSize: 18, color: '#1E293B', flex: 1, textAlign: 'right' },
  titleIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#EFF6FF', alignItems: 'center', justifyContent: 'center' },
  disclaimer: { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 8, backgroundColor: '#FFFBEB', borderRadius: 10, padding: 12, marginBottom: 16, borderWidth: 1, borderColor: '#FCD34D' },
  disclaimerText: { fontFamily: 'DMSans_400Regular', fontSize: 12, color: '#92400E', flex: 1, textAlign: 'right', lineHeight: 18 },
  label: { fontFamily: 'DMSans_700Bold', fontSize: 11, color: '#94A3B8', letterSpacing: 0.8, textAlign: 'right', marginBottom: 8 },
  radRow: { flexDirection: 'row-reverse', gap: 8, marginBottom: 16 },
  radChip: { flex: 1, paddingVertical: 10, borderRadius: 10, backgroundColor: '#F1F5F9', borderWidth: 1, borderColor: '#E2E8F0', alignItems: 'center' },
  radChipOn: { backgroundColor: '#0EA5E9', borderColor: '#0EA5E9' },
  radText: { fontFamily: 'DMSans_500Medium', fontSize: 13, color: '#475569' },
  radTextOn: { color: '#fff' },
  searchBtn: { backgroundColor: '#0EA5E9', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 16 },
  searchBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: '#fff' },
  errorBox: { backgroundColor: '#FEF2F2', borderRadius: 10, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#FCA5A5' },
  errorText: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: '#991B1B', textAlign: 'right' },
  empty: { alignItems: 'center', paddingVertical: 24, gap: 10 },
  emptyText: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: '#94A3B8', textAlign: 'center', lineHeight: 22 },
  notamCard: { borderRadius: 12, padding: 14, borderWidth: 1, marginBottom: 8 },
  notamHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', marginBottom: 4 },
  notamSev: { fontFamily: 'DMSans_700Bold', fontSize: 11, letterSpacing: 0.8 },
  notamNum: { fontFamily: 'SpaceMono_400Regular', fontSize: 11, color: '#94A3B8' },
  notamMsg: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: '#1E293B', textAlign: 'right', lineHeight: 19 },
  notamExp: { fontFamily: 'DMSans_400Regular', fontSize: 11, color: '#94A3B8', textAlign: 'right', marginTop: 6 },
  bottomDisc: { backgroundColor: '#F8FAFC', borderRadius: 10, padding: 12, marginTop: 8, marginBottom: 20, borderWidth: 1, borderColor: '#E2E8F0' },
  bottomDiscText: { fontFamily: 'DMSans_400Regular', fontSize: 12, color: '#475569', textAlign: 'right', lineHeight: 18 },
});
