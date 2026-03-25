/**
 * NOTAM Decoder — placeholder screen.
 *
 * Full NOTAM parsing is not yet implemented.
 * This screen exists to provide a navigation destination for the NOTAM
 * reminder on the result screen, and to establish the route structure for
 * the feature.
 *
 * When implemented, this screen will allow the user to search, decode,
 * and understand active NOTAMs for a specific location and date.
 */
import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

export default function NotamDecoderScreen() {
  return (
    <ScrollView
      style={[styles.container, { paddingTop: TOP_PAD }]}
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Feather name="chevron-left" size={26} color={colors.graphite} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>NOTAM Decoder</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Placeholder content */}
      <View style={styles.placeholderCard}>
        <View style={styles.iconCircle}>
          <Feather name="radio" size={36} color={colors.skyBlue} />
        </View>

        <Text style={styles.placeholderTitle}>בדיקת NOTAM</Text>
        <Text style={styles.placeholderSubtitle}>
          פיצ׳ר זה יאפשר חיפוש, פענוח והצגת NOTAM פעילים לפי מיקום ותאריך.
        </Text>

        <View style={styles.divider} />

        <Text style={styles.explainHeader}>למה חשוב לבדוק NOTAM?</Text>
        <Text style={styles.explainBody}>
          NOTAM (Notice to Air Missions) הם הודעות רשמיות המפרסמות מגבלות זמניות במרחב האווירי —
          כגון תרגילים צבאיים, אירועים מיוחדים, או איסורי טיסה לפרקי זמן מוגדרים.{'\n\n'}
          מגבלות אלה לא תמיד מופיעות במפות קבועות ועשויות להשתנות מיום ליום.
          בדיקת NOTAM לפני כל טיסה היא חובה תפעולית.
        </Text>

        <View style={styles.comingSoonBadge}>
          <Feather name="clock" size={14} color={colors.navy} />
          <Text style={styles.comingSoonText}>בפיתוח — בקרוב</Text>
        </View>
      </View>

      {/* External reference hint */}
      <View style={styles.hintCard}>
        <Feather name="info" size={15} color={colors.graphiteMid} />
        <Text style={styles.hintText}>
          עד לשחרור הפיצ׳ר, ניתן לבדוק NOTAM דרך אתר רשות התעופה האזרחית או מערכות NOTAMam המורשות.
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container:           { flex: 1, backgroundColor: colors.bg },
  header:              { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, marginBottom: 8 },
  backBtn:             { width: 36, height: 36, justifyContent: 'center' },
  headerTitle:         { fontFamily: 'DMSans_700Bold', fontSize: 18, color: colors.graphite },
  placeholderCard:     { marginHorizontal: 16, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 28, alignItems: 'center', borderWidth: 1, borderColor: '#E2E8F0', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, shadowRadius: 8, elevation: 3, marginBottom: 14 },
  iconCircle:          { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.skyBlueLight, alignItems: 'center', justifyContent: 'center', marginBottom: 20, borderWidth: 1.5, borderColor: 'rgba(14,165,233,0.2)' },
  placeholderTitle:    { fontFamily: 'DMSans_700Bold', fontSize: 22, color: colors.graphite, marginBottom: 10, textAlign: 'center' },
  placeholderSubtitle: { fontFamily: 'DMSans_400Regular', fontSize: 14, color: colors.graphiteLight, textAlign: 'center', lineHeight: 22, marginBottom: 20 },
  divider:             { width: '100%', height: 1, backgroundColor: '#E2E8F0', marginBottom: 20 },
  explainHeader:       { fontFamily: 'DMSans_700Bold', fontSize: 15, color: colors.graphite, marginBottom: 10, alignSelf: 'flex-start' },
  explainBody:         { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteMid, lineHeight: 21, alignSelf: 'flex-start', marginBottom: 24 },
  comingSoonBadge:     { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#EEF4FF', paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20 },
  comingSoonText:      { fontFamily: 'DMSans_700Bold', fontSize: 13, color: colors.navy },
  hintCard:            { marginHorizontal: 16, flexDirection: 'row', alignItems: 'flex-start', gap: 10, backgroundColor: '#F8FAFC', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E2E8F0' },
  hintText:            { fontFamily: 'DMSans_400Regular', fontSize: 12, color: colors.graphiteMid, flex: 1, lineHeight: 18 },
});
