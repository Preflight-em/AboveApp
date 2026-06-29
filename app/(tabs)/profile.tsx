/**
 * Profile screen — pilot details + drone management entry point.
 *
 * This is the ONLY place drones are managed. The drone fleet itself lives in
 * droneStore (single source of truth, shared with the home card and the
 * "בדוק עכשיו" gate); this screen surfaces the primary drone and links to the
 * dedicated management screens:
 *   - /drone/new     → add a drone
 *   - /drone/manage  → choose primary / edit / delete
 *
 * Pilot fields (name, license) are still edited here and saved to userStore.
 * The legacy single-drone profile fields (droneModel/weight/registration) were
 * removed — they were a second, disconnected drone source and caused the home
 * card to miss drones "added" via the profile.
 *
 * RTL-aligned throughout for Hebrew.
 */
import React, { useState, useEffect } from 'react';
import {
  Alert,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import api from '@/services/api';
import { useUserStore } from '@/stores/userStore';
import { useDroneStore } from '@/stores/droneStore';
import { getDroneImageAsset } from '@/services/droneSpecs';
import { getLicenseLabel, LICENSE_OPTIONS } from '@/constants/licenseOptions';
import {
  DRONE_ADD_ROUTE,
  DRONE_MANAGE_ROUTE,
  selectHomeDroneState,
} from '@/utils/homeDroneState';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

type FormData = {
  firstName:   string;
  lastName:    string;
  licenseType: string;
};

function fleetCountLabel(count: number): string {
  if (count === 0) return 'אין רחפנים בצי';
  if (count === 1) return 'רחפן אחד בצי';
  return `${count} רחפנים בצי`;
}

export default function ProfileScreen() {
  const user    = useUserStore((s) => s.user);
  const setUser = useUserStore((s) => s.setUser);

  const drones        = useDroneStore((s) => s.drones);
  const activeDroneId = useDroneStore((s) => s.activeDroneId);
  const droneState    = selectHomeDroneState(drones, activeDroneId);

  const [isEditing, setIsEditing] = useState(false);

  const makeFormData = (): FormData => ({
    firstName:   user?.firstName   ?? '',
    lastName:    user?.lastName    ?? '',
    licenseType: user?.licenseType ?? '',
  });

  const [formData, setFormData] = useState<FormData>(makeFormData);

  // Sync form when user store changes (e.g. after bootstrap), unless editing.
  useEffect(() => {
    if (!isEditing) setFormData(makeFormData());
  }, [user]);

  const handleEdit = () => {
    setFormData(makeFormData());
    setIsEditing(true);
  };

  const handleCancel = () => {
    setFormData(makeFormData());
    setIsEditing(false);
  };

  // Alert.alert renders a native OS dialog; ‏ (RIGHT-TO-LEFT MARK) is prepended
  // to message strings so Hebrew right-aligns regardless of system locale.
  const handleSave = async () => {
    if (!user) return;

    if (!formData.firstName.trim()) {
      Alert.alert('שגיאה', '‏שם פרטי הוא שדה חובה.');
      return;
    }
    if (!formData.lastName.trim()) {
      Alert.alert('שגיאה', '‏שם משפחה הוא שדה חובה.');
      return;
    }
    if (!formData.licenseType) {
      Alert.alert('שגיאה', '‏יש לבחור רישיון הטסה.');
      return;
    }

    const patch = {
      firstName:   formData.firstName.trim(),
      lastName:    formData.lastName.trim(),
      licenseType: formData.licenseType,
    };

    const res = await api.patch(`/users/${user.id}`, patch);
    if (res.error) {
      Alert.alert('שגיאה', '‏שמירת הפרופיל נכשלה. אנא נסה שוב.');
      return;
    }

    setUser({
      ...user,
      ...patch,
      name: [patch.firstName, patch.lastName].filter(Boolean).join(' '),
    });
    setIsEditing(false);
    Alert.alert('נשמר', '‏הפרופיל עודכן בהצלחה.');
  };

  if (!user) return null;

  const displayName = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.name || '';
  const avatarChar  = displayName.charAt(0).toUpperCase() || '?';
  // Avatar drone image is derived from the PRIMARY drone (fleet source of truth).
  const primaryDrone   = droneState.activeDrone;
  const droneImageAsset = primaryDrone
    ? getDroneImageAsset(`${primaryDrone.manufacturer} ${primaryDrone.model}`.trim())
    : undefined;

  return (
    <ScrollView
      style={[styles.container, { paddingTop: TOP_PAD }]}
      contentContainerStyle={{ paddingBottom: 100 }}
      keyboardShouldPersistTaps="handled"
    >
      {/* ── Avatar & name ───────────────────────────────────────────────── */}
      <View style={styles.header}>
        {droneImageAsset != null ? (
          <Image source={droneImageAsset} style={styles.avatarImage} resizeMode="cover" />
        ) : (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{avatarChar}</Text>
          </View>
        )}
        <Text style={styles.name}>{displayName || 'שם המשתמש'}</Text>
        {!!user.email && <Text style={styles.email}>{user.email}</Text>}
      </View>

      {/* ── Pilot details section ────────────────────────────────────────── */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>פרטים</Text>
          {isEditing ? (
            <View style={styles.editButtons}>
              <TouchableOpacity onPress={handleSave}>
                <Text style={styles.saveButton}>שמור</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleCancel}>
                <Text style={styles.cancelButton}>ביטול</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity onPress={handleEdit}>
              <Text style={styles.editButton}>עריכה</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.card}>
          {/* First name */}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>שם פרטי</Text>
            {isEditing ? (
              <TextInput
                style={styles.fieldInput}
                value={formData.firstName}
                onChangeText={(t) => setFormData({ ...formData, firstName: t })}
                textAlign="right"
                autoCorrect={false}
              />
            ) : (
              <Text style={styles.fieldValue}>{user.firstName || '—'}</Text>
            )}
          </View>

          <View style={styles.divider} />

          {/* Last name */}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>שם משפחה</Text>
            {isEditing ? (
              <TextInput
                style={styles.fieldInput}
                value={formData.lastName}
                onChangeText={(t) => setFormData({ ...formData, lastName: t })}
                textAlign="right"
                autoCorrect={false}
              />
            ) : (
              <Text style={styles.fieldValue}>{user.lastName || '—'}</Text>
            )}
          </View>

          <View style={styles.divider} />

          {/* License type */}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>רישיון הטסה</Text>
            {isEditing ? (
              <View style={styles.licenseOptions}>
                {LICENSE_OPTIONS.map((opt) => {
                  const active = formData.licenseType === opt.value;
                  return (
                    <TouchableOpacity
                      key={opt.value}
                      style={[styles.licenseOption, active && styles.licenseOptionActive]}
                      onPress={() => setFormData({ ...formData, licenseType: opt.value })}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.licenseOptionText, active && styles.licenseOptionTextActive]}>
                        {opt.label}
                      </Text>
                      <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                        {active && <View style={styles.radioInner} />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.fieldValue}>{getLicenseLabel(user.licenseType) || '—'}</Text>
            )}
          </View>
        </View>
      </View>

      {/* ── Drone management section ─────────────────────────────────────── */}
      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>הרחפנים שלי</Text>
          {droneState.status !== 'no-drones' && (
            <TouchableOpacity onPress={() => router.push(DRONE_MANAGE_ROUTE)}>
              <Text style={styles.editButton}>ניהול</Text>
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.card}>
          {droneState.status === 'no-drones' ? (
            <View style={styles.droneEmpty}>
              <View style={styles.droneEmptyIcon}>
                <Feather name="radio" size={22} color={colors.skyBlue} />
              </View>
              <Text style={styles.droneEmptyTitle}>לא נוסף רחפן</Text>
              <Text style={styles.droneEmptySub}>
                הוסף רחפן כדי שיהיה זמין כברירת המחדל לבדיקות טיסה
              </Text>
              <TouchableOpacity
                style={styles.droneAddBtn}
                onPress={() => router.push(DRONE_ADD_ROUTE)}
                activeOpacity={0.85}
                accessibilityRole="button"
                accessibilityLabel="הוספת רחפן"
              >
                <Feather name="plus" size={18} color="#fff" />
                <Text style={styles.droneAddBtnText}>הוספת רחפן</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <>
              {droneState.status === 'ready' ? (
                <View style={styles.droneRow}>
                  <View style={styles.dronePrimaryBadge}>
                    <Feather name="check-circle" size={12} color={colors.safe} />
                    <Text style={styles.dronePrimaryBadgeText}>ראשי</Text>
                  </View>
                  <View style={styles.droneRowInfo}>
                    <Text style={styles.droneName} numberOfLines={1}>{primaryDrone!.name}</Text>
                    <Text style={styles.droneSub} numberOfLines={1}>
                      {`${primaryDrone!.manufacturer} ${primaryDrone!.model}`.trim()} · {primaryDrone!.weightGrams} ג׳
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.droneRow}>
                  <View style={styles.droneRowInfo}>
                    <Text style={styles.droneNoPrimaryTitle}>לא נבחר רחפן ראשי</Text>
                    <Text style={styles.droneSub}>בחר רחפן ראשי כדי שיופיע במסך הבית</Text>
                  </View>
                </View>
              )}

              <Text style={styles.droneCount}>{fleetCountLabel(drones.length)}</Text>

              <View style={styles.droneBtnRow}>
                <TouchableOpacity
                  style={styles.droneGhostBtn}
                  onPress={() => router.push(DRONE_MANAGE_ROUTE)}
                  activeOpacity={0.85}
                >
                  <Feather name="sliders" size={16} color={colors.navy} />
                  <Text style={styles.droneGhostBtnText}>ניהול רחפנים</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.droneGhostBtn}
                  onPress={() => router.push(DRONE_ADD_ROUTE)}
                  activeOpacity={0.85}
                >
                  <Feather name="plus" size={16} color={colors.navy} />
                  <Text style={styles.droneGhostBtnText}>הוספת רחפן</Text>
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  // Header
  header:     { alignItems: 'center', paddingVertical: 32 },
  avatar:      { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.skyBlue, justifyContent: 'center', alignItems: 'center', marginBottom: 16, shadowColor: colors.skyBlue, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.4, shadowRadius: 8, elevation: 4 },
  avatarText:  { fontFamily: 'DMSans_700Bold', fontSize: 32, color: '#fff' },
  avatarImage: { width: 80, height: 80, borderRadius: 40, marginBottom: 16 },
  name:       { fontFamily: 'DMSans_700Bold', fontSize: 24, color: colors.graphite, textAlign: 'center' },
  email:      { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.graphiteLight, marginTop: 4, textAlign: 'center' },

  // Section
  section:       { paddingHorizontal: 20, marginBottom: 32 },
  sectionHeader: { flexDirection: 'row-reverse', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle:  { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite, textAlign: 'right' },

  // Edit / save / cancel buttons
  editButtons:  { flexDirection: 'row', gap: 16 },
  editButton:   { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.skyBlue },
  saveButton:   { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.skyBlue },
  cancelButton: { fontFamily: 'DMSans_500Medium', fontSize: 16, color: colors.graphiteLight },

  // Card
  card:    { backgroundColor: colors.surface, borderRadius: 16, padding: 16, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2, borderWidth: 1, borderColor: colors.border },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 8 },

  // Fields — stacked label-above-value, right-aligned
  field:      { paddingVertical: 6 },
  fieldLabel: { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight, textAlign: 'right', marginBottom: 4 },
  fieldValue: { fontFamily: 'DMSans_500Medium', fontSize: 16, color: colors.graphite, textAlign: 'right' },
  fieldInput: { fontFamily: 'DMSans_400Regular', fontSize: 16, color: colors.graphite, borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 6 },

  // License picker
  licenseOptions:       { gap: 8, marginTop: 6 },
  licenseOption:        { flexDirection: 'row-reverse', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg, gap: 12 },
  licenseOptionActive:  { borderColor: colors.skyBlue, backgroundColor: colors.skyBlueLight },
  licenseOptionText:    { flex: 1, fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.graphiteMid, textAlign: 'right' },
  licenseOptionTextActive: { color: colors.navy, fontFamily: 'DMSans_700Bold' },
  radioOuter:       { width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.graphiteLight, alignItems: 'center', justifyContent: 'center' },
  radioOuterActive: { borderColor: colors.skyBlue },
  radioInner:       { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.skyBlue },

  // Drone management — empty state
  droneEmpty:      { alignItems: 'center', paddingVertical: 8, gap: 6 },
  droneEmptyIcon:  { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.skyBlueLight, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  droneEmptyTitle: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.navy, textAlign: 'center' },
  droneEmptySub:   { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteMid, textAlign: 'center', lineHeight: 19, marginBottom: 6 },
  droneAddBtn:     { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 48, alignSelf: 'stretch', backgroundColor: colors.navy, borderRadius: 14 },
  droneAddBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: '#fff' },

  // Drone management — populated state
  droneRow:        { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  droneRowInfo:    { flex: 1, minWidth: 0 },
  droneName:       { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.navy, textAlign: 'right' },
  droneSub:        { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteMid, textAlign: 'right', marginTop: 2 },
  droneNoPrimaryTitle: { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.caution, textAlign: 'right' },
  dronePrimaryBadge:   { flexDirection: 'row-reverse', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 4, borderRadius: 9, backgroundColor: colors.safeLight, borderWidth: 1, borderColor: colors.safe },
  dronePrimaryBadgeText: { fontFamily: 'DMSans_700Bold', fontSize: 11, color: colors.safe, lineHeight: 14 },
  droneCount:      { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight, textAlign: 'right', marginTop: 12 },
  droneBtnRow:     { flexDirection: 'row-reverse', gap: 10, marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.border },
  droneGhostBtn:   { flex: 1, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 44, borderRadius: 12, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.bg },
  droneGhostBtnText: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: colors.navy },
});
