import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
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
import { type } from '@/constants/typography';
import { LICENSE_OPTIONS } from '@/constants/licenseOptions';
import { useDroneStore } from '@/stores/droneStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { useUserStore } from '@/stores/userStore';
import { getStableDeviceId } from '@/utils/deviceId';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

type FieldKey = 'username' | 'firstName' | 'lastName' | 'email' | 'licenseType';
type FormData = Record<FieldKey, string>;
type Errors = Partial<Record<FieldKey, string>>;

const EMPTY_FORM: FormData = {
  username: '',
  firstName: '',
  lastName: '',
  email: '',
  licenseType: '',
};

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export default function SetupScreen() {
  const user = useUserStore((s) => s.user);
  const setUser = useUserStore((s) => s.setUser);
  const dronesCount = useDroneStore((s) => s.drones.length);
  const markRegistrationCompleted = useOnboardingStore((s) => s.markRegistrationCompleted);

  const [form, setForm] = useState<FormData>({
    ...EMPTY_FORM,
    username: user?.username ?? '',
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    email: user?.email ?? '',
    licenseType: user?.licenseType ?? '',
  });
  const [errors, setErrors] = useState<Errors>({});
  const [saving, setSaving] = useState(false);

  const setField = (key: FieldKey, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev));
  };

  const validate = (): boolean => {
    const next: Errors = {};
    if (!form.username.trim()) next.username = 'יש להזין שם משתמש';
    if (!form.firstName.trim()) next.firstName = 'יש להזין שם פרטי';
    if (!form.lastName.trim()) next.lastName = 'יש להזין שם משפחה';
    if (!form.email.trim()) next.email = 'יש להזין כתובת אימייל';
    else if (!isValidEmail(form.email)) next.email = 'כתובת האימייל אינה תקינה';
    if (!form.licenseType) next.licenseType = 'יש לבחור רישיון הטסה';
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleContinue = async () => {
    if (!validate()) return;

    setSaving(true);
    try {
      const id = user?.id || await getStableDeviceId();
      const firstName = form.firstName.trim();
      const lastName = form.lastName.trim();
      setUser({
        id,
        username: form.username.trim(),
        firstName,
        lastName,
        name: [firstName, lastName].join(' '),
        email: form.email.trim(),
        licenseType: form.licenseType,
        droneModel: user?.droneModel ?? '',
        droneWeightGrams: user?.droneWeightGrams ?? null,
        droneRegistrationNumber: user?.droneRegistrationNumber ?? null,
      });
      markRegistrationCompleted();
      router.replace(dronesCount > 0 ? '/(tabs)' : '/drone/new?source=setup');
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <View style={styles.iconWrap}>
            <Feather name="user-check" size={26} color={colors.navy} />
          </View>
          <Text style={styles.title}>הגדרת פרופיל</Text>
          <Text style={styles.subtitle}>
            כמה פרטים בסיסיים כדי להתאים את בדיקות הטיסה לרישיון ולרחפן שלך.
          </Text>
        </View>

        <View style={styles.card}>
          <TextField
            label="שם משתמש"
            value={form.username}
            error={errors.username}
            placeholder="לדוגמה: orenpilot"
            onChangeText={(value) => setField('username', value)}
            autoCapitalize="none"
          />
          <TextField
            label="שם פרטי"
            value={form.firstName}
            error={errors.firstName}
            placeholder="שם פרטי"
            onChangeText={(value) => setField('firstName', value)}
          />
          <TextField
            label="שם משפחה"
            value={form.lastName}
            error={errors.lastName}
            placeholder="שם משפחה"
            onChangeText={(value) => setField('lastName', value)}
          />
          <TextField
            label="אימייל"
            value={form.email}
            error={errors.email}
            placeholder="name@example.com"
            onChangeText={(value) => setField('email', value)}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <View style={styles.field}>
            <Text style={styles.fieldLabel}>רישיון הטסה</Text>
            <View style={styles.licenseOptions}>
              {LICENSE_OPTIONS.map((option) => {
                const active = form.licenseType === option.value;
                return (
                  <TouchableOpacity
                    key={option.value}
                    style={[styles.licenseOption, active && styles.licenseOptionActive]}
                    onPress={() => setField('licenseType', option.value)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.licenseOptionText,
                        active && styles.licenseOptionTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                    <View style={[styles.radioOuter, active && styles.radioOuterActive]}>
                      {active && <View style={styles.radioInner} />}
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
            {!!errors.licenseType && <Text style={styles.fieldError}>{errors.licenseType}</Text>}
          </View>
        </View>
      </ScrollView>

      <View style={styles.saveBar}>
        <TouchableOpacity
          style={[styles.saveBtn, saving && styles.saveBtnDisabled]}
          onPress={handleContinue}
          activeOpacity={0.85}
          disabled={saving}
        >
          <Text style={styles.saveBtnText}>{saving ? 'שומר...' : 'המשך'}</Text>
          <Feather name="chevron-left" size={20} color="#fff" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

function TextField({
  label,
  value,
  error,
  placeholder,
  onChangeText,
  keyboardType,
  autoCapitalize,
}: {
  label: string;
  value: string;
  error?: string;
  placeholder: string;
  onChangeText: (value: string) => void;
  keyboardType?: 'default' | 'email-address';
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  return (
    <View style={styles.fieldSpacing}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={[styles.fieldInput, error ? styles.fieldInputError : null]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.graphiteLight}
        keyboardType={keyboardType}
        autoCapitalize={autoCapitalize}
        autoCorrect={false}
        textAlign="right"
      />
      {!!error && <Text style={styles.fieldError}>{error}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingTop: TOP_PAD + 20, paddingHorizontal: 20, paddingBottom: 28 },
  header: { alignItems: 'center', marginBottom: 18 },
  iconWrap: {
    width: 58,
    height: 58,
    borderRadius: 18,
    backgroundColor: colors.skyBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { ...type.title1, color: colors.graphite, textAlign: 'center' },
  subtitle: {
    ...type.callout,
    color: colors.graphiteMid,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 23,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  field: { marginTop: 2 },
  fieldSpacing: { marginBottom: 16 },
  fieldLabel: { ...type.footnote, color: colors.graphiteLight, textAlign: 'right', marginBottom: 6 },
  fieldInput: {
    ...type.callout,
    color: colors.graphite,
    backgroundColor: colors.bg,
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  fieldInputError: { borderColor: colors.unsafe },
  fieldError: { ...type.caption1, color: colors.unsafe, textAlign: 'right', marginTop: 6 },
  licenseOptions: { gap: 8 },
  licenseOption: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.bg,
  },
  licenseOptionActive: { borderColor: colors.skyBlue, backgroundColor: colors.skyBlueLight },
  licenseOptionText: { ...type.subhead, color: colors.graphiteMid, flex: 1, textAlign: 'right' },
  licenseOptionTextActive: { color: colors.navy, fontFamily: 'DMSans_700Bold' },
  radioOuter: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: colors.graphiteLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOuterActive: { borderColor: colors.skyBlue },
  radioInner: { width: 9, height: 9, borderRadius: 4.5, backgroundColor: colors.skyBlue },
  saveBar: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: Platform.OS === 'ios' ? 34 : 20,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  saveBtn: {
    minHeight: 56,
    borderRadius: 16,
    backgroundColor: colors.navy,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  saveBtnDisabled: { opacity: 0.65 },
  saveBtnText: { ...type.headline, color: '#fff', fontSize: 16 },
});
