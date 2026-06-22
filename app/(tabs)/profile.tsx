/**
 * Profile screen — edit pilot and drone details.
 *
 * RTL-aligned throughout for Hebrew.
 * Stats cards removed per product decision.
 */
import React, { useState, useEffect, useRef } from 'react';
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
import colors from '@/constants/colors';
import api from '@/services/api';
import { useUserStore } from '@/stores/userStore';
import { findDroneSpecs, DroneSpecsResult, DroneSpec, searchDroneSpecs, getDroneImageAsset } from '@/services/droneSpecs';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

const LICENSE_OPTIONS = [
  'מטיסן (פנאי)',
  'מטיס מסחרי עד 25 ק״ג',
  'מטיס מסחרי עד 2,000 ק״ג',
] as const;

type FormData = {
  firstName:               string;
  lastName:                string;
  licenseType:             string;
  droneModel:              string;
  droneWeightGrams:        string; // string for TextInput; parsed to number on save
  droneRegistrationNumber: string;
};

export default function ProfileScreen() {
  const user    = useUserStore((s) => s.user);
  const setUser = useUserStore((s) => s.setUser);

  const [isEditing, setIsEditing] = useState(false);
  const [autoSpecs, setAutoSpecs] = useState<DroneSpecsResult | null>(null);
  const [suggestions, setSuggestions] = useState<DroneSpec[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [droneModelDirty, setDroneModelDirty] = useState(false);
  const searchSeqRef = useRef(0);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const makeFormData = (): FormData => ({
    firstName:               user?.firstName               ?? '',
    lastName:                user?.lastName                ?? '',
    licenseType:             user?.licenseType             ?? '',
    droneModel:              user?.droneModel              ?? '',
    droneWeightGrams:        user?.droneWeightGrams != null ? String(user.droneWeightGrams) : '',
    droneRegistrationNumber: user?.droneRegistrationNumber ?? '',
  });

  const [formData, setFormData] = useState<FormData>(makeFormData);

  // Sync form when user store changes (e.g. after bootstrap)
  useEffect(() => {
    if (!isEditing) setFormData(makeFormData());
  }, [user]);

  // Resolve auto-weight whenever drone model changes in edit mode
  useEffect(() => {
    if (!isEditing) return;
    let cancelled = false;
    findDroneSpecs(formData.droneModel).then((specs) => {
      if (cancelled) return;
      setAutoSpecs(specs.found ? specs : null);
      if (specs.found) {
        setFormData((prev) => ({ ...prev, droneWeightGrams: String(specs.weightGrams) }));
      }
    });
    return () => { cancelled = true; };
  }, [formData.droneModel, isEditing]);

  // Clear blur timer on unmount to prevent post-unmount state updates.
  useEffect(() => () => { if (blurTimerRef.current) clearTimeout(blurTimerRef.current); }, []);

  const handleDroneModelChange = (text: string) => {
    setFormData((prev) => ({ ...prev, droneModel: text }));
    setDroneModelDirty(true);
    const q = text.trim();
    if (!q) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }
    const callId = ++searchSeqRef.current;
    searchDroneSpecs(q).then((results) => {
      if (callId !== searchSeqRef.current) return;
      setSuggestions(results);
      setShowSuggestions(results.length > 0);
    });
  };

  const handleSelectSuggestion = (spec: DroneSpec) => {
    if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
    setFormData((prev) => ({ ...prev, droneModel: spec.modelName }));
    setSuggestions([]);
    setShowSuggestions(false);
    setDroneModelDirty(false);
  };

  const handleEdit = () => {
    setFormData(makeFormData());
    setAutoSpecs(null);
    setSuggestions([]);
    setShowSuggestions(false);
    setDroneModelDirty(false);
    setIsEditing(true);
  };

  const handleCancel = () => {
    setFormData(makeFormData());
    setAutoSpecs(null);
    setSuggestions([]);
    setShowSuggestions(false);
    setDroneModelDirty(false);
    setIsEditing(false);
  };

  // Alert.alert renders a native OS dialog (UIAlertController / AlertDialog).
  // There is no API to control text alignment on either platform.
  // ‏ (RIGHT-TO-LEFT MARK) is prepended to message strings so the Unicode
  // bidi algorithm explicitly marks the block as RTL, which right-aligns Hebrew
  // text on devices whose system locale is not already set to Hebrew/Arabic.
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
      Alert.alert('שגיאה', '‏יש לבחור סוג רישיון.');
      return;
    }
    if (!formData.droneModel.trim()) {
      Alert.alert('שגיאה', '‏דגם הרחפן הוא שדה חובה.');
      return;
    }
    const weightNum = parseInt(formData.droneWeightGrams, 10);
    const autoFoundSpecs = (autoSpecs !== null && autoSpecs.found) ? autoSpecs : null;
    if (!autoFoundSpecs && isNaN(weightNum)) {
      Alert.alert('שגיאה', '‏יש להזין משקל רחפן בגרמים.');
      return;
    }
    const effectiveWeight = autoFoundSpecs ? autoFoundSpecs.weightGrams : (isNaN(weightNum) ? null : weightNum);

    const patch = {
      firstName:               formData.firstName.trim(),
      lastName:                formData.lastName.trim(),
      licenseType:             formData.licenseType,
      droneModel:              formData.droneModel.trim(),
      droneWeightGrams:        effectiveWeight,
      droneRegistrationNumber: formData.droneRegistrationNumber.trim() || null,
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
    setAutoSpecs(null);
    setSuggestions([]);
    setShowSuggestions(false);
    setDroneModelDirty(false);
    setIsEditing(false);
    const savedMsg = effectiveWeight != null && effectiveWeight >= 250 && !patch.droneRegistrationNumber
      ? '‏הפרופיל עודכן.\n\n‏שים לב: רחפן מעל 250 ג׳ מחויב ברישום לפי חוק. הוסף מספר רישום לפרופיל.'
      : '‏הפרופיל עודכן בהצלחה.';
    Alert.alert('נשמר', savedMsg);
  };

  if (!user) return null;

  const displayName    = [user.firstName, user.lastName].filter(Boolean).join(' ') || user.name || '';
  const avatarChar     = displayName.charAt(0).toUpperCase() || '?';
  const autoFoundSpecs = (autoSpecs !== null && autoSpecs.found) ? autoSpecs : null;
  const parsedManual   = parseInt(formData.droneWeightGrams, 10);
  const manualWeightForBadge = autoFoundSpecs == null && !isNaN(parsedManual) ? parsedManual : null;
  const noMatchFound = droneModelDirty && formData.droneModel.trim().length > 0 && suggestions.length === 0 && autoFoundSpecs == null;
  // Drone image: prefer the auto-detected spec's asset; fall back to a direct
  // lookup on the current model string. Returns undefined until images are bundled.
  const droneImageAsset = autoFoundSpecs?.imageAsset
    ?? getDroneImageAsset(isEditing ? formData.droneModel : (user.droneModel ?? ''));

  return (
    <ScrollView
      style={[styles.container, { paddingTop: TOP_PAD }]}
      contentContainerStyle={{ paddingBottom: 100 }}
      keyboardShouldPersistTaps="handled"
    >
      {/* ── Avatar & name ───────────────────────────────────────────────── */}
      <View style={styles.header}>
        {droneImageAsset != null ? (
          // Drone image available — show as circular avatar.
          // SAMPLE: currently always falls back; populate DRONE_IMAGE_MAP in droneSpecs.ts to enable.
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
            <Text style={styles.fieldLabel}>סוג רישיון</Text>
            {isEditing ? (
              <View style={styles.licenseOptions}>
                {LICENSE_OPTIONS.map((opt) => {
                  const active = formData.licenseType === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      style={[styles.licenseOption, active && styles.licenseOptionActive]}
                      onPress={() => setFormData({ ...formData, licenseType: opt })}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.licenseOptionText, active && styles.licenseOptionTextActive]}>
                        {opt}
                      </Text>
                      <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                        {active && <View style={styles.radioInner} />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.fieldValue}>{user.licenseType || '—'}</Text>
            )}
          </View>

          <View style={styles.divider} />

          {/* Drone model */}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>דגם רחפן</Text>
            {isEditing ? (
              <View>
                <TextInput
                  style={styles.fieldInput}
                  value={formData.droneModel}
                  onChangeText={handleDroneModelChange}
                  onBlur={() => { blurTimerRef.current = setTimeout(() => setShowSuggestions(false), 150); }}
                  textAlign="right"
                  autoCorrect={false}
                  placeholder="לדוגמה: DJI Mini 4 Pro"
                  placeholderTextColor={colors.graphiteLight}
                />
                {showSuggestions && suggestions.length > 0 && (
                  <View style={styles.suggestionsContainer}>
                    {suggestions.map((s, index) => (
                      <TouchableOpacity
                        key={s.modelName}
                        style={[styles.suggestionRow, index < suggestions.length - 1 && styles.suggestionRowBorder]}
                        onPress={() => handleSelectSuggestion(s)}
                        activeOpacity={0.7}
                      >
                        <Text style={styles.suggestionModel}>{s.modelName}</Text>
                        <View style={styles.suggestionMeta}>
                          <View style={[styles.specBadge, s.weightGrams >= 250 ? styles.specBadgeRequired : styles.specBadgeOk]}>
                            <Text style={[styles.specBadgeText, s.weightGrams >= 250 ? styles.specBadgeTextRequired : styles.specBadgeTextOk]}>
                              {s.weightGrams >= 250 ? 'חייב ברישום' : 'לא חייב ברישום'}
                            </Text>
                          </View>
                          <Text style={styles.suggestionWeight}>{s.weightGrams} ג׳</Text>
                        </View>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
                {noMatchFound && (
                  <Text style={styles.noMatchText}>לא מצאנו את הדגם, ניתן להזין משקל ידנית</Text>
                )}
              </View>
            ) : (
              <Text style={styles.fieldValue}>{user.droneModel || '—'}</Text>
            )}
          </View>

          <View style={styles.divider} />

          {/* Drone weight */}
          <View style={styles.field}>
            <Text style={styles.fieldLabel}>משקל רחפן (גרם)</Text>
            {isEditing ? (
              autoFoundSpecs != null ? (
                <View style={styles.autoWeightRow}>
                  <Text style={styles.autoWeightValue}>{autoFoundSpecs.weightGrams} ג׳</Text>
                  <View style={[styles.specBadge, autoFoundSpecs.weightGrams >= 250 ? styles.specBadgeRequired : styles.specBadgeOk]}>
                    <Text style={[styles.specBadgeText, autoFoundSpecs.weightGrams >= 250 ? styles.specBadgeTextRequired : styles.specBadgeTextOk]}>
                      {`זוהה אוטומטית · ${autoFoundSpecs.weightGrams >= 250 ? 'חייב ברישום' : 'לא חייב ברישום'}`}
                    </Text>
                  </View>
                </View>
              ) : (
                <>
                  <TextInput
                    style={styles.fieldInput}
                    value={formData.droneWeightGrams}
                    onChangeText={(t) => setFormData({ ...formData, droneWeightGrams: t.replace(/[^0-9]/g, '') })}
                    keyboardType="numeric"
                    textAlign="right"
                    placeholder="הזן משקל בגרמים"
                    placeholderTextColor={colors.graphiteLight}
                  />
                  {manualWeightForBadge != null && (
                    <View style={[styles.specBadge, manualWeightForBadge >= 250 ? styles.specBadgeRequired : styles.specBadgeOk, styles.specBadgeManual]}>
                      <Text style={[styles.specBadgeText, manualWeightForBadge >= 250 ? styles.specBadgeTextRequired : styles.specBadgeTextOk]}>
                        {manualWeightForBadge >= 250 ? 'חייב ברישום' : 'לא חייב ברישום'}
                      </Text>
                    </View>
                  )}
                </>
              )
            ) : (
              <Text style={styles.fieldValue}>
                {user.droneWeightGrams != null ? `${user.droneWeightGrams} ג׳` : '—'}
              </Text>
            )}
          </View>

          <View style={styles.divider} />

          {/* Drone registration number */}
          <View style={styles.field}>
            <View style={styles.registrationLabelRow}>
              <Text style={styles.fieldLabel}>סימון רישום כלי</Text>
              <View style={styles.optionalBadge}>
                <Text style={styles.optionalBadgeText}>אופציונלי</Text>
              </View>
            </View>
            {isEditing ? (
              <TextInput
                style={styles.fieldInput}
                value={formData.droneRegistrationNumber}
                onChangeText={(t) => setFormData({ ...formData, droneRegistrationNumber: t })}
                textAlign="right"
                autoCorrect={false}
                autoCapitalize="characters"
                placeholder="מספר רישום הכלי"
                placeholderTextColor={colors.graphiteLight}
              />
            ) : (
              <Text style={styles.fieldValue}>
                {user.droneRegistrationNumber || '—'}
              </Text>
            )}
            <Text style={styles.legalNote}>
              * עפ״י חוק, כל כלי מעל 250 ג׳ (משקל כולל) מחויב ברישום
            </Text>
          </View>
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
  // Drone image avatar — same dimensions/shape as the letter avatar; no background needed.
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

  // Drone weight auto-fill
  autoWeightRow:   { flexDirection: 'row-reverse', alignItems: 'center', gap: 10 },
  autoWeightValue: { fontFamily: 'DMSans_500Medium', fontSize: 16, color: colors.graphite, textAlign: 'right' },

  // Spec badge — registration requirement indicator
  specBadge:             { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  specBadgeOk:           { backgroundColor: colors.safeLight, borderColor: colors.safe },
  specBadgeRequired:     { backgroundColor: colors.cautionLight, borderColor: colors.caution },
  specBadgeText:         { fontFamily: 'DMSans_500Medium', fontSize: 11 },
  specBadgeTextOk:       { color: colors.safe },
  specBadgeTextRequired: { color: colors.caution },
  specBadgeManual:       { marginTop: 6, alignSelf: 'flex-end' } as const,

  // Autocomplete suggestions
  suggestionsContainer: { backgroundColor: colors.surface, borderRadius: 12, borderWidth: 1, borderColor: colors.border, marginTop: 4, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 3, overflow: 'hidden' },
  suggestionRow:        { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10, paddingHorizontal: 12 },
  suggestionRowBorder:  { borderBottomWidth: 1, borderBottomColor: colors.border },
  suggestionModel:      { flex: 1, fontFamily: 'DMSans_500Medium', fontSize: 14, color: colors.graphite, textAlign: 'right' },
  suggestionMeta:       { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 0 },
  suggestionWeight:     { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight },
  noMatchText:          { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight, textAlign: 'right', marginTop: 6 },

  // Registration number
  registrationLabelRow: { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 4 },
  optionalBadge:        { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  optionalBadgeText:    { fontFamily: 'DMSans_500Medium', fontSize: 10, color: colors.graphiteLight },
  legalNote:            { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteLight, textAlign: 'right', marginTop: 8, lineHeight: 18 },

});
