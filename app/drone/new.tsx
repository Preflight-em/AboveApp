/**
 * Add-/edit-drone screen.
 *
 * In ADD mode (no params) it collects the fields for a new drone, validates them
 * per-field, and on success persists via droneStore.addDrone — which makes the
 * drone primary only if no primary exists yet (the first drone).
 *
 * In EDIT mode (?id=<droneId>) it pre-fills from the existing drone and saves via
 * droneStore.updateDrone, leaving the primary selection untouched.
 *
 * On success it returns to the previous screen (the manage list / profile),
 * which reflects the updated list.
 *
 * Field semantics (kept deliberately separate — see spec):
 *   - "שם הרחפן"   → free-text personal nickname; NEVER opens a list.
 *   - "יצרן ודגם"  → searchable selector (modal) backed by the drone-specs DB;
 *                     selecting a model auto-fills the weight.
 *
 * The selector is a Modal (not an inline dropdown) so the results are never
 * clipped by a parent's overflow and never hidden behind the keyboard, and so
 * it scrolls reliably on Android.
 *
 * RTL throughout for Hebrew.
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import { type } from '@/constants/typography';
import { useDroneStore } from '@/stores/droneStore';
import { useUserStore } from '@/stores/userStore';
import { searchDroneSpecs, type DroneSpec } from '@/services/droneSpecs';
import { type AddDroneNotice } from '@/utils/addDroneNotices';
import { requiresAircraftRegistration } from '@/utils/aircraftRegistration';
import {
  parseAddDroneWeightGrams,
  submitAddDroneForm,
  type AddDroneFormData,
  type AddDroneFormErrors,
  type AddDroneFormFieldKey,
} from '@/utils/addDroneSubmit';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

const EMPTY_FORM: AddDroneFormData = {
  name: '',
  makeModel: '',
  weightGrams: '',
  registrationNumber: '',
};

export default function AddDroneScreen() {
  const addDrone = useDroneStore((s) => s.addDrone);
  const updateDrone = useDroneStore((s) => s.updateDrone);
  const licenseType = useUserStore((s) => s.user?.licenseType);

  // Edit mode when an ?id= param points at an existing drone.
  const { id, source } = useLocalSearchParams<{ id?: string; source?: string }>();
  const editingDrone = useDroneStore((s) =>
    id ? (s.drones.find((d) => d.id === id) ?? null) : null,
  );
  const isEditing = editingDrone != null;

  const [form, setForm] = useState<AddDroneFormData>(EMPTY_FORM);
  const [errors, setErrors] = useState<AddDroneFormErrors>({});
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pendingNotices, setPendingNotices] = useState<AddDroneNotice[]>([]);
  const [activeNoticeIndex, setActiveNoticeIndex] = useState(0);
  const noticeFlowActiveRef = useRef(false);
  const pendingNoticeCompleteRef = useRef<(() => void) | null>(null);

  // Pre-fill once when entering edit mode.
  useEffect(() => {
    if (!editingDrone) return;
    setForm({
      name: editingDrone.name,
      makeModel: `${editingDrone.manufacturer} ${editingDrone.model}`.trim(),
      weightGrams: String(editingDrone.weightGrams),
      registrationNumber: editingDrone.registrationNumber ?? '',
    });
  }, [editingDrone?.id]);

  // Update one field and clear only that field's error.
  const setField = (key: AddDroneFormFieldKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  // Model selected from the picker → fill make/model and auto-fill weight.
  const handleSelectSpec = (spec: DroneSpec) => {
    setForm((prev) => ({
      ...prev,
      makeModel: spec.modelName,
      weightGrams: String(spec.weightGrams),
    }));
    setErrors((prev) => ({ ...prev, makeModel: undefined, weightGrams: undefined }));
    setPickerOpen(false);
  };

  const handleSave = () => {
    if (noticeFlowActiveRef.current) return;

    const result = submitAddDroneForm({
      form,
      isEditing,
      licenseType,
      saveDrone: (fields) => {
        if (isEditing) updateDrone(editingDrone!.id, fields);
        else addDrone(fields);

        noticeFlowActiveRef.current = false;

        if (source === 'setup') router.replace('/(tabs)');
        else router.back();
      },
      showNotices: (notices, onComplete) => {
        noticeFlowActiveRef.current = true;
        pendingNoticeCompleteRef.current = onComplete;
        setActiveNoticeIndex(0);
        setPendingNotices(notices);
      },
    });

    if (result.status === 'invalid') {
      setErrors(result.errors);
      return;
    }
  };

  // Live weight (auto-filled or typed) → drive the >250g registration nudge.
  const liveWeight = parseAddDroneWeightGrams(form.weightGrams);
  const registrationRequired = requiresAircraftRegistration(
    liveWeight === null ? null : { weightGrams: liveWeight },
  );
  const activeNotice = pendingNotices[activeNoticeIndex] ?? null;

  const handleNoticeAcknowledge = () => {
    if (activeNoticeIndex < pendingNotices.length - 1) {
      setActiveNoticeIndex((prev) => prev + 1);
      return;
    }

    const complete = pendingNoticeCompleteRef.current;
    pendingNoticeCompleteRef.current = null;
    setPendingNotices([]);
    setActiveNoticeIndex(0);
    complete?.();
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* ── Header ─────────────────────────────────────────────────────────── */}
      <View style={[styles.header, { paddingTop: TOP_PAD + 10 }]}>
        <TouchableOpacity onPress={() => router.back()} style={styles.closeBtn} activeOpacity={0.7}>
          <Feather name="x" size={22} color={colors.graphite} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{isEditing ? 'עריכת רחפן' : 'הוספת רחפן'}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.intro}>
          {isEditing
            ? 'עדכני את פרטי הרחפן. מספר הרישום הוא אופציונלי.'
            : 'הוסיפי את פרטי הרחפן שבו תשתמשי. מספר הרישום הוא אופציונלי.'}
        </Text>

        <View style={styles.card}>
          {/* Personal name — free text, no list */}
          <View style={styles.fieldSpacing}>
            <Text style={styles.fieldLabel}>שם הרחפן</Text>
            <TextInput
              testID="add-drone-name-input"
              style={[styles.fieldInput, errors.name ? styles.fieldInputError : null]}
              value={form.name}
              onChangeText={(t) => setField('name', t)}
              placeholder="לדוגמה: הרחפן שלי"
              placeholderTextColor={colors.graphiteLight}
              autoCorrect={false}
              textAlign="right"
            />
            {!!errors.name && <Text style={styles.fieldError}>{errors.name}</Text>}
          </View>

          {/* Make + model — opens a searchable picker */}
          <View style={styles.fieldSpacing}>
            <Text style={styles.fieldLabel}>יצרן ודגם</Text>
            <TouchableOpacity
              testID="add-drone-model-select"
              style={[styles.selectField, errors.makeModel ? styles.fieldInputError : null]}
              onPress={() => setPickerOpen(true)}
              activeOpacity={0.7}
            >
              <Feather name="chevron-down" size={18} color={colors.graphiteLight} />
              <Text
                style={[styles.selectValue, !form.makeModel && styles.selectPlaceholder]}
                numberOfLines={1}
              >
                {form.makeModel || 'בחרי יצרן ודגם'}
              </Text>
            </TouchableOpacity>
            {!!errors.makeModel && <Text style={styles.fieldError}>{errors.makeModel}</Text>}
          </View>

          {/* Weight — auto-filled on model select, still editable */}
          <View style={styles.fieldSpacing}>
            <Text style={styles.fieldLabel}>משקל (גרם)</Text>
            <TextInput
              testID="add-drone-weight-input"
              style={[styles.fieldInput, errors.weightGrams ? styles.fieldInputError : null]}
              value={form.weightGrams}
              onChangeText={(t) => setField('weightGrams', t.replace(/[^0-9.]/g, ''))}
              placeholder="לדוגמה: 249"
              placeholderTextColor={colors.graphiteLight}
              keyboardType="numeric"
              textAlign="right"
            />
            {!!errors.weightGrams && <Text style={styles.fieldError}>{errors.weightGrams}</Text>}
          </View>

          {/* Registration number — optional; nudged when the craft is >250g */}
          <View style={styles.field}>
            <View style={styles.optionalLabelRow}>
              <Text style={styles.fieldLabel}>סימון רישום כלי</Text>
              <View style={styles.optionalBadge}>
                <Text style={styles.optionalBadgeText}>אופציונלי</Text>
              </View>
            </View>
            <TextInput
              testID="add-drone-registration-input"
              style={styles.fieldInput}
              value={form.registrationNumber}
              onChangeText={(t) => setForm((prev) => ({ ...prev, registrationNumber: t }))}
              placeholder="מספר רישום הכלי"
              placeholderTextColor={colors.graphiteLight}
              autoCorrect={false}
              autoCapitalize="characters"
              textAlign="right"
            />
            <Text style={[styles.legalNote, registrationRequired && styles.legalNoteRequired]}>
              * עפ״י חוק, כל כלי מעל 250 ג׳ (משקל כולל) מחויב ברישום
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* ── Save bar ───────────────────────────────────────────────────────── */}
      <View style={styles.saveBar}>
        <TouchableOpacity
          testID="add-drone-save-button"
          style={styles.saveBtn}
          onPress={handleSave}
          activeOpacity={0.85}
        >
          <Feather name="check" size={20} color="#fff" />
          <Text style={styles.saveBtnText}>{isEditing ? 'שמירת שינויים' : 'שמירת רחפן'}</Text>
        </TouchableOpacity>
      </View>

      <ModelPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onSelect={handleSelectSpec}
      />

      <AddDroneNoticeModal
        notice={activeNotice}
        onAcknowledge={handleNoticeAcknowledge}
      />
    </KeyboardAvoidingView>
  );
}

export function AddDroneNoticeModal({
  notice,
  onAcknowledge,
}: {
  notice: AddDroneNotice | null;
  onAcknowledge: () => void;
}) {
  return (
    <Modal
      visible={notice !== null}
      transparent
      animationType="fade"
      onRequestClose={() => {}}
    >
      <View style={styles.noticeBackdrop}>
        <View style={styles.noticeDialog} testID="add-drone-notice-dialog">
          <View style={styles.noticeIcon}>
            <Feather name="alert-triangle" size={22} color={colors.caution} />
          </View>
          <Text style={styles.noticeTitle}>{notice?.title}</Text>
          <Text style={styles.noticeMessage}>{notice?.message}</Text>
          <TouchableOpacity
            style={styles.noticeButton}
            onPress={onAcknowledge}
            activeOpacity={0.85}
            testID="add-drone-notice-acknowledge"
          >
            <Text style={styles.noticeButtonText}>{notice?.acknowledgeLabel}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

// ── Model picker (searchable modal) ─────────────────────────────────────────────

function ModelPicker({
  visible, onClose, onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  onSelect: (spec: DroneSpec) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DroneSpec[]>([]);
  const seqRef = useRef(0);

  // Reset the query whenever the picker is (re)opened.
  useEffect(() => {
    if (visible) setQuery('');
  }, [visible]);

  // Resolve results for the current query (empty query → full list).
  useEffect(() => {
    if (!visible) return;
    const callId = ++seqRef.current;
    searchDroneSpecs(query).then((r) => {
      if (callId === seqRef.current) setResults(r);
    });
  }, [query, visible]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {/* Tap outside (above the panel) closes the picker */}
      <Pressable style={styles.pickerBackdrop} onPress={onClose} />
      <View style={styles.pickerPanel}>
        <View style={styles.pickerHandle} />
        <View style={styles.pickerHeader}>
          <Text style={styles.pickerTitle}>בחירת יצרן ודגם</Text>
          <TouchableOpacity onPress={onClose} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Feather name="x" size={20} color={colors.graphite} />
          </TouchableOpacity>
        </View>

        <View style={styles.searchRow}>
          <Feather name="search" size={16} color={colors.graphiteLight} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="חיפוש לפי יצרן או דגם"
            placeholderTextColor={colors.graphiteLight}
            autoCorrect={false}
            autoFocus
            textAlign="right"
          />
        </View>

        <FlatList
          testID="add-drone-model-results"
          data={results}
          keyExtractor={(item) => item.modelName}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          style={styles.pickerList}
          ListEmptyComponent={
            <Text style={styles.pickerEmpty}>לא נמצאו דגמים תואמים</Text>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              testID="add-drone-model-option"
              style={styles.pickerRow}
              onPress={() => onSelect(item)}
              activeOpacity={0.7}
            >
              <Text style={styles.pickerRowName} numberOfLines={1}>{item.modelName}</Text>
              <Text style={styles.pickerRowWeight}>{item.weightGrams} ג׳</Text>
            </TouchableOpacity>
          )}
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },

  // Header
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12 },
  closeBtn:    { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surface, justifyContent: 'center', alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2 },
  headerTitle: { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite },

  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  intro:  { ...type.footnote, color: colors.graphiteMid, textAlign: 'right', marginBottom: 16, lineHeight: 20 },

  card: { backgroundColor: colors.surface, borderRadius: 16, padding: 16, borderWidth: 1, borderColor: colors.border, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 6, elevation: 2 },

  // Fields
  field:        {},
  fieldSpacing: { marginBottom: 16 },
  fieldLabel:   { ...type.footnote, color: colors.graphiteLight, textAlign: 'right', marginBottom: 6 },
  fieldInput:   { ...type.callout, color: colors.graphite, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14 },
  fieldInputError: { borderColor: colors.unsafe },
  fieldError:   { ...type.caption1, color: colors.unsafe, textAlign: 'right', marginTop: 6 },

  // Optional / registration
  optionalLabelRow:  { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, marginBottom: 6 },
  optionalBadge:     { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: colors.surfaceElevated, borderWidth: 1, borderColor: colors.border },
  optionalBadgeText: { fontFamily: 'DMSans_500Medium', fontSize: 10, color: colors.graphiteLight },
  legalNote:         { ...type.caption1, color: colors.graphiteLight, textAlign: 'right', marginTop: 8, lineHeight: 18 },
  legalNoteRequired: { color: colors.caution },

  // Select field (make + model)
  selectField:     { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, paddingVertical: 12, paddingHorizontal: 14 },
  selectValue:     { ...type.callout, color: colors.graphite, flex: 1, textAlign: 'right' },
  selectPlaceholder: { color: colors.graphiteLight },

  // Save bar
  saveBar:     { paddingHorizontal: 20, paddingTop: 12, paddingBottom: Platform.OS === 'ios' ? 34 : 20, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  saveBtn:     { minHeight: 56, flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.navy, borderRadius: 16, shadowColor: colors.navy, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.22, shadowRadius: 10, elevation: 4 },
  saveBtnText: { ...type.headline, color: '#fff', fontSize: 16 },

  // Notice modal
  noticeBackdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: 'center', paddingHorizontal: 24 },
  noticeDialog: { backgroundColor: colors.surface, borderRadius: 16, padding: 20, borderWidth: 1, borderColor: colors.border, alignItems: 'center', shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.18, shadowRadius: 16, elevation: 8 },
  noticeIcon: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.cautionLight, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  noticeTitle: { ...type.headline, color: colors.graphite, textAlign: 'center', marginBottom: 8 },
  noticeMessage: { ...type.callout, color: colors.graphiteMid, textAlign: 'center', lineHeight: 22, marginBottom: 18 },
  noticeButton: { minHeight: 48, alignSelf: 'stretch', borderRadius: 14, backgroundColor: colors.navy, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  noticeButtonText: { ...type.headline, color: '#fff', fontSize: 15 },

  // Model picker
  pickerBackdrop: { flex: 1, backgroundColor: colors.overlay },
  pickerPanel:    { height: '75%', backgroundColor: colors.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 8, paddingHorizontal: 20, paddingBottom: Platform.OS === 'ios' ? 24 : 12 },
  pickerHandle:   { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 12 },
  pickerHeader:   { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  pickerTitle:    { ...type.headline, color: colors.graphite, textAlign: 'right' },
  searchRow:      { flexDirection: 'row-reverse', alignItems: 'center', gap: 8, backgroundColor: colors.bg, borderWidth: 1.5, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, marginBottom: 12 },
  searchInput:    { ...type.callout, color: colors.graphite, flex: 1, padding: 0 },
  pickerList:     { flex: 1 },
  pickerEmpty:    { ...type.subhead, color: colors.graphiteLight, textAlign: 'center', marginTop: 24 },
  pickerRow:      { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border },
  pickerRowName:  { ...type.callout, color: colors.graphite, flex: 1, textAlign: 'right' },
  pickerRowWeight:{ ...type.footnote, color: colors.graphiteLight, marginLeft: 12 },
});
