/**
 * Drone management / selection screen ("הרחפנים שלי").
 *
 * Opened from the profile drone-management section (and from the home no-primary
 * CTA). Lists every saved drone, marks the primary one, and lets the user:
 *   - set another drone as primary (exactly one primary at all times)
 *   - edit a drone (reuses the add-drone form in edit mode)
 *   - delete a drone (with confirmation; primary deletion re-assigns a new primary)
 *   - add a new drone (reuses the add-drone form)
 *
 * "Primary" is the store's activeDroneId — a single source of truth, so two
 * drones can never be primary simultaneously.
 *
 * RTL throughout. Reuses the existing colour / typography tokens.
 */
import React from 'react';
import {
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import { type } from '@/constants/typography';
import { useDroneStore } from '@/stores/droneStore';
import type { Drone } from '@/types/drone';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

export default function ManageDronesScreen() {
  const drones = useDroneStore((s) => s.drones);
  const activeDroneId = useDroneStore((s) => s.activeDroneId);
  const setActiveDrone = useDroneStore((s) => s.setActiveDrone);
  const removeDrone = useDroneStore((s) => s.removeDrone);

  const confirmDelete = (drone: Drone) => {
    // ‏ (RTL mark) right-aligns the Hebrew body in the native dialog.
    Alert.alert(
      'מחיקת רחפן',
      `‏האם למחוק את "${drone.name}"?`,
      [
        { text: 'ביטול', style: 'cancel' },
        { text: 'מחיקה', style: 'destructive', onPress: () => removeDrone(drone.id) },
      ],
    );
  };

  return (
    <View style={styles.root}>
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: TOP_PAD + 10 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn} activeOpacity={0.7}>
          <Feather name="x" size={22} color={colors.graphite} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>הרחפנים שלי</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
      >
        {drones.length === 0 ? (
          <View style={styles.emptyCard}>
            <Feather name="radio" size={26} color={colors.graphiteLight} />
            <Text style={styles.emptyText}>עדיין לא נוסף רחפן</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {drones.map((drone) => {
              const isPrimary = drone.id === activeDroneId;
              const makeModel = `${drone.manufacturer} ${drone.model}`.trim();
              return (
                <View
                  key={drone.id}
                  style={[styles.droneItem, isPrimary && styles.droneItemPrimary]}
                >
                  <View style={styles.droneItemTop}>
                    <View style={styles.droneItemInfo}>
                      <Text style={styles.droneItemName} numberOfLines={1}>{drone.name}</Text>
                      {!!makeModel && (
                        <Text style={styles.droneItemSub} numberOfLines={1}>{makeModel}</Text>
                      )}
                      <Text style={styles.droneItemSpecs}>
                        {`משקל ${drone.weightGrams} ג׳`}
                        {drone.registrationNumber ? ` · רישום ${drone.registrationNumber}` : ''}
                      </Text>
                    </View>
                    <View style={styles.droneItemTopActions}>
                      <TouchableOpacity
                        onPress={() => router.push(`/drone/new?id=${drone.id}`)}
                        style={styles.editBtn}
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel={`עריכת ${drone.name}`}
                      >
                        <Feather name="edit-2" size={16} color={colors.navy} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => confirmDelete(drone)}
                        style={styles.deleteBtn}
                        activeOpacity={0.7}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                        accessibilityRole="button"
                        accessibilityLabel={`מחיקת ${drone.name}`}
                      >
                        <Feather name="trash-2" size={18} color={colors.unsafe} />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.droneItemFooter}>
                    {isPrimary ? (
                      <View style={styles.primaryBadge}>
                        <Feather name="check-circle" size={13} color={colors.safe} />
                        <Text style={styles.primaryBadgeText}>רחפן ראשי</Text>
                      </View>
                    ) : (
                      <TouchableOpacity
                        style={styles.setPrimaryBtn}
                        onPress={() => setActiveDrone(drone.id)}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.setPrimaryBtnText}>הגדר כראשי</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => router.push('/drone/new')}
          activeOpacity={0.85}
        >
          <Feather name="plus" size={18} color={colors.navy} />
          <Text style={styles.addBtnText}>הוספת רחפן</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },

  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  closeBtn:    { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2 },
  headerTitle: { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite },

  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 40 },

  emptyCard: { backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 32, alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border },
  emptyText: { ...type.subhead, color: colors.graphiteMid, textAlign: 'center' },

  list: { gap: 12, marginBottom: 16 },

  droneItem:        { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },
  droneItemPrimary: { borderColor: colors.safe, borderWidth: 1.5 },
  droneItemTop:     { flexDirection: 'row-reverse', alignItems: 'flex-start', gap: 12 },
  droneItemInfo:    { flex: 1, minWidth: 0 },
  droneItemName:    { ...type.headline, color: colors.navy, textAlign: 'right' },
  droneItemSub:     { ...type.subhead, color: colors.graphiteMid, textAlign: 'right', marginTop: 2 },
  droneItemSpecs:   { ...type.footnote, color: colors.graphiteLight, textAlign: 'right', marginTop: 4 },
  droneItemTopActions: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8 },
  editBtn:          { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.skyBlueLight, alignItems: 'center', justifyContent: 'center' },
  deleteBtn:        { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.unsafeLight, alignItems: 'center', justifyContent: 'center' },

  droneItemFooter:  { flexDirection: 'row-reverse', alignItems: 'center', marginTop: 14 },
  primaryBadge:     { flexDirection: 'row-reverse', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 9, backgroundColor: colors.safeLight, borderWidth: 1, borderColor: colors.safe },
  primaryBadgeText: { fontFamily: 'DMSans_700Bold', fontSize: 12, color: colors.safe, lineHeight: 15 },
  setPrimaryBtn:    { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10, backgroundColor: colors.skyBlueLight, borderWidth: 1, borderColor: '#BAE6FD' },
  setPrimaryBtnText:{ ...type.subhead, color: colors.navyMid, fontFamily: 'DMSans_700Bold' },

  addBtn:     { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, minHeight: 52, backgroundColor: colors.surface, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border },
  addBtnText: { ...type.headline, color: colors.navy, fontSize: 15 },
});
