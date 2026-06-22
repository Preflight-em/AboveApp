/**
 * NOTAM Decoder — core tab screen.
 *
 * Entry point for checking active NOTAMs before a flight.
 * Links to the official CAAI NOTAM portal and an auxiliary Telegram bot.
 */
import React from 'react';
import {
  Linking,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;
const CAAI_NOTAM_URL = 'https://caai.gov.il';

export default function NotamScreen() {
  const openTelegramBot = () => {
    Linking.openURL('https://t.me/ControlTower_IL_bot');
  };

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

      {/* ── Daily obligation notice ─────────────────────────────────────────── */}
      <View style={styles.obligationCard}>
        <Feather name="alert-triangle" size={16} color="#92400E" style={styles.obligationIcon} />
        <Text style={styles.obligationText}>
          חובה לבדוק NOTAM בכל יום טיסה, גם אם האזור נבדק בעבר.
        </Text>
      </View>

      {/* ── Telegram primary CTA ────────────────────────────────────────────── */}
      <TouchableOpacity
        style={styles.telegramCTA}
        onPress={openTelegramBot}
        activeOpacity={0.85}
      >
        <Feather name="send" size={18} color="#fff" />
        <Text style={styles.telegramCTAText}>פתח בוט NOTAM בטלגרם</Text>
      </TouchableOpacity>

      {/* ── Telegram disclaimer ─────────────────────────────────────────────── */}
      <Text style={styles.disclaimer}>
        בוט הטלגרם הוא כלי עזר בלבד ואינו מחליף בדיקה במקור הרשמי. האחריות לבדוק NOTAM לפני כל טיסה חלה על המשתמש.
      </Text>

      {/* ── Official NOTAM portal ───────────────────────────────────────────── */}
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
          {'NOTAM (Notice to Airmen) הן הודעות רשמיות המפרסמות מגבלות זמניות במרחב האווירי — תרגילים צבאיים, אירועים מיוחדים, איסורי טיסה זמניים ועוד.\n\nמגבלות אלה אינן מופיעות במפות קבועות ומשתנות לעיתים קרובות. בדיקת NOTAM לפני כל טיסה היא חובה תפעולית.'}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 16, paddingBottom: 48 },

  // Title
  titleSection: { marginBottom: 20, paddingTop: 8 },
  title:        { fontFamily: 'DMSans_700Bold', fontSize: 28, color: colors.graphite, textAlign: 'right', marginBottom: 6 },
  subtitle:     { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteLight, textAlign: 'right', lineHeight: 20 },

  // Daily obligation notice
  obligationCard: {
    flexDirection: 'row-reverse',
    alignItems: 'flex-start',
    backgroundColor: colors.cautionLight,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.caution,
    padding: 14,
    marginBottom: 20,
    gap: 10,
  },
  obligationIcon: { marginTop: 1 },
  obligationText: {
    flex: 1,
    fontFamily: 'DMSans_700Bold',
    fontSize: 13,
    color: '#92400E',
    textAlign: 'right',
    lineHeight: 20,
  },

  // Telegram primary CTA
  telegramCTA: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.skyBlue,
    borderRadius: 16,
    paddingVertical: 16,
    paddingHorizontal: 20,
    gap: 10,
    marginBottom: 10,
    shadowColor: colors.skyBlue,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 4,
  },
  telegramCTAText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 17,
    color: '#fff',
    textAlign: 'right',
  },

  // Telegram disclaimer
  disclaimer: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 12,
    color: colors.graphiteLight,
    textAlign: 'right',
    lineHeight: 18,
    marginBottom: 24,
    paddingHorizontal: 4,
  },

  // Official portal action row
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
