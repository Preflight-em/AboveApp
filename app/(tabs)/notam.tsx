/**
 * NOTAM Decoder — core tab screen.
 *
 * Entry point for checking active NOTAMs before a flight.
 * ICAO search currently links out to the official CAAI NOTAM portal.
 * Full in-app decoding is a post-MVP feature.
 */
import React, { useState } from 'react';
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;
const CAAI_NOTAM_URL = 'https://caai.gov.il';

export default function NotamScreen() {
  const [query, setQuery] = useState('');

  function handleSearch() {
    Linking.openURL(CAAI_NOTAM_URL);
  }

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: TOP_PAD }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* ── Title ──────────────────────────────────────────────────────────── */}
      <View style={styles.titleSection}>
        <Text style={styles.title}>פענוח NOTAM</Text>
        <Text style={styles.subtitle}>קריאה מהירה של הודעות מרחב אווירי לפני הטיסה</Text>
      </View>

      {/* ── Search card ────────────────────────────────────────────────────── */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>חיפוש לפי שדה / ICAO</Text>
        <View style={styles.inputRow}>
          <TextInput
            style={styles.input}
            value={query}
            onChangeText={setQuery}
            placeholder="לדוגמה: LLBG, LLHZ..."
            placeholderTextColor={colors.graphiteLight}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={handleSearch}
          />
          <TouchableOpacity
            style={[styles.searchBtn, !query.trim() && styles.searchBtnDisabled]}
            onPress={handleSearch}
            activeOpacity={0.8}
            disabled={!query.trim()}
          >
            <Feather name="search" size={18} color="#fff" />
          </TouchableOpacity>
        </View>
        <Text style={styles.inputHint}>
          החיפוש יפתח את פורטל NOTAM של רשות התעופה האזרחית
        </Text>
      </View>

      {/* ── Primary action ─────────────────────────────────────────────────── */}
      <TouchableOpacity
        style={styles.primaryAction}
        onPress={() => Linking.openURL(CAAI_NOTAM_URL)}
        activeOpacity={0.8}
      >
        <View style={styles.primaryActionLeft}>
          <View style={styles.primaryIconBubble}>
            <Feather name="external-link" size={18} color={colors.skyBlue} />
          </View>
          <View style={styles.primaryTextBlock}>
            <Text style={styles.primaryActionTitle}>פורטל NOTAM רשמי</Text>
            <Text style={styles.primaryActionSub}>caai.gov.il — בדיקה ישירה</Text>
          </View>
        </View>
        <Feather name="chevron-left" size={18} color={colors.skyBlue} />
      </TouchableOpacity>

      {/* ── What is a NOTAM ────────────────────────────────────────────────── */}
      <View style={styles.infoCard}>
        <Text style={styles.infoHeader}>מה זה NOTAM?</Text>
        <Text style={styles.infoBody}>
          NOTAM (Notice to Air Missions) הן הודעות רשמיות המפרסמות מגבלות זמניות במרחב האווירי —
          תרגילים צבאיים, אירועים מיוחדים, איסורי טיסה זמניים ועוד.{'\n\n'}
          מגבלות אלה אינן מופיעות במפות קבועות ומשתנות לעיתים קרובות. בדיקת NOTAM לפני כל טיסה
          היא חובה תפעולית.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingBottom: 48 },

  // Title
  titleSection: { marginBottom: 24, paddingHorizontal: 2 },
  title:        { fontFamily: 'DMSans_700Bold', fontSize: 26, color: colors.graphite, textAlign: 'right', marginBottom: 6 },
  subtitle:     { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteLight, textAlign: 'right', lineHeight: 20 },

  // Search card
  card: {
    backgroundColor: '#fff',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 3,
  },
  cardLabel: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 13,
    color: colors.graphite,
    textAlign: 'right',
    marginBottom: 12,
  },
  inputRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
  },
  input: {
    flex: 1,
    height: 46,
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 14,
    fontFamily: 'DMSans_400Regular',
    fontSize: 15,
    color: colors.graphite,
    textAlign: 'right',
  },
  searchBtn: {
    width: 46,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.skyBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnDisabled: { backgroundColor: '#CBD5E1' },
  inputHint: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 11,
    color: colors.graphiteLight,
    textAlign: 'right',
  },

  // Primary action row
  primaryAction: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#EFF6FF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    paddingHorizontal: 16,
    paddingVertical: 14,
    marginBottom: 24,
  },
  primaryActionLeft:  { flexDirection: 'row-reverse', alignItems: 'center', gap: 12, flex: 1 },
  primaryIconBubble:  { width: 38, height: 38, borderRadius: 10, backgroundColor: '#DBEAFE', alignItems: 'center', justifyContent: 'center' },
  primaryTextBlock:   { flex: 1 },
  primaryActionTitle: { fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.navy, textAlign: 'right', marginBottom: 2 },
  primaryActionSub:   { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteMid, textAlign: 'right' },

  // Info card
  infoCard: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  infoHeader: { fontFamily: 'DMSans_700Bold', fontSize: 14, color: colors.graphite, textAlign: 'right', marginBottom: 10 },
  infoBody:   { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteMid, textAlign: 'right', lineHeight: 20 },
});
