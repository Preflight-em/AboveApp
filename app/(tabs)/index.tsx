/**
 * Entry screen — the main entry point for Above.
 *
 * Two actions:
 * - Immediate check: get current location → analysis → result
 * - Plan a flight: navigate to the planning tab
 */
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import * as Location from 'expo-location';
import colors from '@/constants/colors';
import { type } from '@/constants/typography';
import { useFlightStore } from '@/stores/flightStore';
import { useOnboardingStore } from '@/stores/onboardingStore';
import { OnboardingOverlay } from '@/components/ui/OnboardingOverlay';
import { readValidLocationUpdate } from '@/utils/location';

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

export default function HomeScreen() {
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState<string | null>(null);
  const [needsSettings, setNeedsSettings] = useState(false);

  const hasSeenOnboarding   = useOnboardingStore((s) => s.hasSeenOnboarding);
  const markOnboardingSeen  = useOnboardingStore((s) => s.markOnboardingSeen);

  const setCenter = useFlightStore((s) => s.setCenter);
  const setRadius = useFlightStore((s) => s.setRadius);
  const setDate   = useFlightStore((s) => s.setDate);
  const setHour   = useFlightStore((s) => s.setHour);

  const handleCheckNow = async () => {
    try {
      setLoading(true);
      setError(null);
      setNeedsSettings(false);

      const { status, canAskAgain } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (!canAskAgain) {
          // Permission permanently denied — user must enable in device Settings
          setError('גישה למיקום חסומה. יש לאפשר גישה בהגדרות המכשיר.');
          setNeedsSettings(true);
        } else {
          // Denied this time but can ask again
          setError('נדרשת גישה למיקום כדי לבדוק היתר טיסה במיקום הנוכחי.');
        }
        return;
      }

      const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { coordinate, isValid } = readValidLocationUpdate(loc, 'home immediate check');
      if (!isValid || !coordinate) {
        setError('המיקום שהתקבל אינו תקין. נסה שוב.');
        return;
      }
      const now = new Date();

      setCenter(coordinate);
      setRadius(50);
      setDate(now);
      setHour(now.getHours());

      router.push('/flight/analysis');
    } catch {
      setError('לא ניתן לקבל מיקום. בדוק שה-GPS מופעל ונסה שוב.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <OnboardingOverlay visible={!hasSeenOnboarding} onDone={markOnboardingSeen} />
      <TouchableOpacity
        style={styles.profileBtn}
        onPress={() => router.push('/(tabs)/profile')}
        activeOpacity={0.7}
      >
        <Feather name="user" size={20} color={colors.graphiteMid} />
      </TouchableOpacity>

      <View style={styles.hero}>
        <Text style={styles.appName}>Above</Text>
        <Text style={styles.tagline}>בדוק אם מותר לך לטוס, לפני כל המראה</Text>
      </View>

      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primaryBtn}
          onPress={handleCheckNow}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <>
              <Feather name="navigation" size={22} color="#fff" />
              <Text style={styles.primaryBtnText}>בדוק אם מותר לטוס עכשיו</Text>
            </>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryBtn}
          onPress={() => router.push('/(tabs)/planning')}
          activeOpacity={0.85}
        >
          <Feather name="calendar" size={22} color={colors.navy} />
          <Text style={styles.secondaryBtnText}>תכנן טיסה מראש</Text>
        </TouchableOpacity>
      </View>

      {error && (
        <>
          <View style={needsSettings ? styles.errorBox : styles.infoBox}>
            <Feather name="map-pin" size={15} color={needsSettings ? colors.unsafe : colors.skyBlue} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={needsSettings ? styles.errorText : styles.infoText}>{error}</Text>
              {needsSettings && (
                <TouchableOpacity onPress={() => Linking.openSettings()}>
                  <Text style={styles.errorSettingsLink}>פתח הגדרות ←</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
          <TouchableOpacity
            style={styles.manualAreaBtn}
            onPress={() => router.push('/(tabs)/planning')}
            activeOpacity={0.85}
          >
            <Feather name="map" size={18} color={colors.graphite} />
            <Text style={styles.manualAreaBtnText}>בחר אזור ידנית</Text>
          </TouchableOpacity>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container:         { flex: 1, backgroundColor: colors.bg, paddingTop: TOP_PAD, paddingHorizontal: 24, justifyContent: 'center' },
  profileBtn:        { position: 'absolute', top: TOP_PAD + 12, right: 24, width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, alignItems: 'center', justifyContent: 'center' },
  hero:              { alignItems: 'center', marginBottom: 56 },
  appName:           { ...type.title1, color: colors.graphite, marginBottom: 10 },
  tagline:           { ...type.subhead, color: colors.graphiteLight, textAlign: 'center' },
  actions:           { gap: 14 },
  primaryBtn:        { backgroundColor: colors.navy, paddingVertical: 22, borderRadius: 20, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 12 },
  primaryBtnText:    { ...type.headline, color: '#fff', fontSize: 18 },
  secondaryBtn:      { backgroundColor: colors.surface, paddingVertical: 22, borderRadius: 20, alignItems: 'center', flexDirection: 'row', justifyContent: 'center', gap: 12, borderWidth: 1.5, borderColor: colors.border },
  secondaryBtnText:  { ...type.headline, color: colors.navy, fontSize: 18 },
  errorBox:          { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, backgroundColor: colors.unsafeLight, padding: 12, borderRadius: 12 },
  errorText:         { ...type.footnote, color: colors.unsafe },
  errorSettingsLink: { ...type.footnote, color: colors.unsafe, fontFamily: 'DMSans_700Bold', textDecorationLine: 'underline' },
  infoBox:           { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 20, backgroundColor: colors.skyBlueLight, padding: 12, borderRadius: 12 },
  infoText:          { ...type.footnote, color: colors.skyBlueDark },
  manualAreaBtn:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 12, paddingVertical: 14, borderRadius: 16, backgroundColor: colors.surface, borderWidth: 1.5, borderColor: colors.border },
  manualAreaBtnText: { ...type.headline, color: colors.graphite, fontSize: 16 },
});
