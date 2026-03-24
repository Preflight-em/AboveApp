/**
 * Profile screen — migrated to new architecture.
 *
 * Changes from old app:
 * - useUser()/setUser() replaced with useUserStore
 * - useSafeAreaInsets replaced with Platform constant (TOP_PAD)
 * - fetchApi replaced with api.get from @/services/api
 * - API response checked via .data (no throw)
 */
import React, { useState, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Alert,
  Platform,
} from 'react-native';
import colors from '@/constants/colors';
import api from '@/services/api';
import { useUserStore } from '@/stores/userStore';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

export default function ProfileScreen() {
  const user    = useUserStore((s) => s.user);
  const setUser = useUserStore((s) => s.setUser);

  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData]   = useState({
    name:         user?.name         ?? '',
    licenseType:  user?.licenseType  ?? '',
    droneModel:   user?.droneModel   ?? '',
  });
  const [stats, setStats] = useState({ total: 0, safe: 0, hours: 0 });

  useEffect(() => {
    if (user) {
      setFormData({
        name:        user.name,
        licenseType: user.licenseType ?? '',
        droneModel:  user.droneModel  ?? '',
      });
      loadStats();
    }
  }, [user]);

  const loadStats = async () => {
    if (!user) return;
    const res = await api.get<any[]>(`/flights/user/${user.id}`);
    if (!res.error && Array.isArray(res.data)) {
      const flights     = res.data;
      const total       = flights.length;
      const safe        = flights.filter((f) => f.status === 'SAFE_TO_FLY').length;
      const totalSeconds = flights.reduce((sum, f) => sum + (f.log?.durationSeconds ?? 0), 0);
      setStats({ total, safe, hours: parseFloat((totalSeconds / 3600).toFixed(1)) });
    }
  };

  const handleSave = async () => {
    if (!user) return;
    const res = await api.patch<typeof user>(`/users/${user.id}`, {
      name:        formData.name,
      licenseType: formData.licenseType,
      droneModel:  formData.droneModel,
    });
    if (res.error) {
      Alert.alert('שגיאה', 'שמירת הפרופיל נכשלה. אנא נסה שוב.');
      return;
    }
    setUser({ ...user, name: formData.name, licenseType: formData.licenseType, droneModel: formData.droneModel });
    setIsEditing(false);
    Alert.alert('נשמר', 'הפרופיל עודכן בהצלחה.');
  };

  if (!user) return null;

  return (
    <ScrollView style={[styles.container, { paddingTop: TOP_PAD }]} contentContainerStyle={{ paddingBottom: 100 }}>
      {/* Avatar & name */}
      <View style={styles.header}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{user.name.charAt(0).toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{user.name}</Text>
        <Text style={styles.email}>{user.email}</Text>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.total}</Text>
          <Text style={styles.statLabel}>סה"כ טיסות</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.safe}</Text>
          <Text style={styles.statLabel}>טיסות מאושרות</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statValue}>{stats.hours}</Text>
          <Text style={styles.statLabel}>שעות טיסה</Text>
        </View>
      </View>

      {/* Pilot info */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>פרטי טייס</Text>
          <TouchableOpacity onPress={() => isEditing ? handleSave() : setIsEditing(true)}>
            <Text style={styles.editButton}>{isEditing ? 'שמור' : 'עריכה'}</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <View style={styles.field}>
            <Text style={styles.label}>שם</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={formData.name}
                onChangeText={(t) => setFormData({ ...formData, name: t })}
              />
            ) : (
              <Text style={styles.value}>{user.name}</Text>
            )}
          </View>
          <View style={styles.divider} />

          <View style={styles.field}>
            <Text style={styles.label}>סוג רישיון</Text>
            {isEditing ? (
              <View style={styles.licenseToggle}>
                {(['מטיסן', 'מסחרי'] as const).map((opt) => (
                  <TouchableOpacity
                    key={opt}
                    style={[
                      styles.licenseOption,
                      formData.licenseType === opt && styles.licenseOptionActive,
                    ]}
                    onPress={() => setFormData({ ...formData, licenseType: opt })}
                  >
                    <Text style={[
                      styles.licenseOptionText,
                      formData.licenseType === opt && styles.licenseOptionTextActive,
                    ]}>
                      {opt}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <Text style={styles.value}>{user.licenseType || 'לא צוין'}</Text>
            )}
          </View>
          <View style={styles.divider} />

          <View style={styles.field}>
            <Text style={styles.label}>דגם רחפן</Text>
            {isEditing ? (
              <TextInput
                style={styles.input}
                value={formData.droneModel}
                onChangeText={(t) => setFormData({ ...formData, droneModel: t })}
              />
            ) : (
              <Text style={styles.value}>{user.droneModel || 'לא צוין'}</Text>
            )}
          </View>
        </View>
      </View>

      {/* About */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>אודות</Text>
        <View style={styles.card}>
          <View style={styles.field}>
            <Text style={styles.label}>גרסה</Text>
            <Text style={styles.value}>1.0.0</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.field}>
            <Text style={styles.label}>אפליקציה</Text>
            <Text style={styles.value}>Above</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:    { flex: 1, backgroundColor: colors.cloudWhite },
  header:       { alignItems: 'center', paddingVertical: 32 },
  avatar:       { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.skyBlue, justifyContent: 'center', alignItems: 'center', marginBottom: 16, shadowColor: colors.skyBlue, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 4 },
  avatarText:   { fontFamily: 'DMSans_700Bold', fontSize: 32, color: colors.surface },
  name:         { fontFamily: 'DMSans_700Bold', fontSize: 24, color: colors.graphite },
  email:        { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.graphiteLight, marginTop: 4 },
  statsRow:     { flexDirection: 'row', paddingHorizontal: 20, gap: 12, marginBottom: 32 },
  statCard:     { flex: 1, backgroundColor: colors.surface, padding: 16, borderRadius: 16, alignItems: 'center', shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 4, elevation: 2 },
  statValue:    { fontFamily: 'SpaceMono_700Bold', fontSize: 24, color: colors.skyBlue, marginBottom: 4 },
  statLabel:    { fontFamily: 'DMSans_500Medium', fontSize: 12, color: colors.graphiteMid },
  section:      { paddingHorizontal: 20, marginBottom: 32 },
  sectionHeader:{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite },
  editButton:   { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.skyBlue },
  card:         { backgroundColor: colors.surface, borderRadius: 16, padding: 16, shadowColor: colors.shadow, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 1, shadowRadius: 4, elevation: 2 },
  field:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 8 },
  label:        { fontFamily: 'DMSans_500Medium', fontSize: 16, color: colors.graphiteMid },
  value:        { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.graphite },
  input:        { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.graphite, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 4, minWidth: 150, textAlign: 'right' },
  divider:           { height: 1, backgroundColor: colors.border, marginVertical: 8 },
  licenseToggle:     { flexDirection: 'row', gap: 8 },
  licenseOption:     { paddingHorizontal: 16, paddingVertical: 7, borderRadius: 20, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.cloudWhite },
  licenseOptionActive: { borderColor: colors.skyBlue, backgroundColor: colors.skyBlueLight },
  licenseOptionText: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.graphiteMid },
  licenseOptionTextActive: { color: colors.skyBlue, fontFamily: 'DMSans_700Bold' },
});
