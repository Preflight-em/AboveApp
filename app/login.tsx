/**
 * Login / registration screen — Google sign-in UI shell.
 *
 * ⚠️  REQUIRES MANUAL SETUP before Google sign-in will function:
 *
 *  1. Install packages:
 *       npx expo install expo-auth-session expo-crypto expo-web-browser
 *
 *  2. Enable Google provider in your Supabase project:
 *       Dashboard → Authentication → Providers → Google → Enable
 *       Paste in your Google OAuth Client ID and Secret.
 *
 *  3. Create a Google OAuth 2.0 Client in Google Cloud Console:
 *       https://console.cloud.google.com/
 *       Application type: Web (for Supabase redirect)
 *       Also create an iOS / Android client for native deep-link redirect.
 *       Authorized redirect URI: https://<your-project>.supabase.co/auth/v1/callback
 *
 *  4. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.local
 *     (already required by the rest of the app).
 *
 *  5. Replace the placeholder `handleGoogleSignIn` below with the real implementation
 *     using makeRedirectUri + supabase.auth.signInWithOAuth.
 *
 * Once auth is complete, wire supabase.auth.onAuthStateChange in app/_layout.tsx
 * to call setUser and navigate to /(tabs) on successful session.
 */
import React, { useState } from 'react';
import {
  Alert,
  Image,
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

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;

export default function LoginScreen() {
  const [loading, setLoading] = useState(false);

  // TODO: replace stub with real OAuth flow (see setup notes above).
  const handleGoogleSignIn = async () => {
    setLoading(true);
    try {
      Alert.alert(
        'הגדרה נדרשת',
        'כניסה עם Google טרם הוגדרה. ראה הנחיות ההתקנה בקובץ app/login.tsx.',
        [{ text: 'הבנתי', style: 'default' }],
      );
    } finally {
      setLoading(false);
    }
  };

  const handleContinueWithoutAccount = () => {
    // Device-ID flow is still active — navigates directly into the app.
    router.replace('/(tabs)');
  };

  return (
    <ScrollView
      style={[styles.screen, { paddingTop: TOP_PAD }]}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      {/* Logo */}
      <View style={styles.logoSection}>
        <Image
          source={require('../assets/app logo.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </View>

      {/* Welcome text */}
      <View style={styles.titleSection}>
        <Text style={styles.title}>ברוכים הבאים ל-Above</Text>
        <Text style={styles.subtitle}>
          בדיקת היתר טיסה מהירה ומדויקת, לפני כל יציאה לשטח
        </Text>
      </View>

      {/* Google sign-in button */}
      <TouchableOpacity
        style={[styles.googleBtn, loading && styles.googleBtnDisabled]}
        onPress={handleGoogleSignIn}
        activeOpacity={0.85}
        disabled={loading}
      >
        <Feather name="log-in" size={20} color={colors.navy} />
        <Text style={styles.googleBtnText}>כניסה עם Google</Text>
      </TouchableOpacity>

      {/* Divider */}
      <View style={styles.dividerRow}>
        <View style={styles.dividerLine} />
        <Text style={styles.dividerText}>או</Text>
        <View style={styles.dividerLine} />
      </View>

      {/* Continue without account */}
      <TouchableOpacity
        style={styles.skipBtn}
        onPress={handleContinueWithoutAccount}
        activeOpacity={0.7}
      >
        <Text style={styles.skipBtnText}>המשך ללא חשבון</Text>
      </TouchableOpacity>

      {/* Privacy note */}
      <Text style={styles.privacyNote}>
        בכניסה לאפליקציה אתה מסכים למדיניות הפרטיות ולתנאי השימוש שלנו
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen:  { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: 24, paddingBottom: 48, alignItems: 'stretch' },

  logoSection: { alignItems: 'center', marginBottom: 32, marginTop: 24 },
  logo:        { width: 160, height: 56 },

  titleSection: { marginBottom: 40, alignItems: 'center' },
  title:        { fontFamily: 'DMSans_700Bold', fontSize: 26, color: colors.graphite, textAlign: 'center', marginBottom: 10 },
  subtitle:     { fontFamily: 'DMSans_400Regular', fontSize: 15, color: colors.graphiteLight, textAlign: 'center', lineHeight: 22 },

  // Google button — white card style
  googleBtn:         { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: colors.surface, borderRadius: 16, paddingVertical: 16, borderWidth: 1.5, borderColor: colors.border, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.07, shadowRadius: 6, elevation: 2, marginBottom: 20 },
  googleBtnDisabled: { opacity: 0.5 },
  googleBtnText:     { fontFamily: 'DMSans_700Bold', fontSize: 16, color: colors.navy },

  // Divider
  dividerRow:  { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontFamily: 'DMSans_400Regular', fontSize: 13, color: colors.graphiteLight },

  // Skip button
  skipBtn:     { alignItems: 'center', paddingVertical: 14, marginBottom: 24 },
  skipBtnText: { fontFamily: 'DMSans_500Medium', fontSize: 15, color: colors.skyBlue },

  privacyNote: { fontFamily: 'DMSans_400Regular', fontSize: 11, color: colors.graphiteLight, textAlign: 'center', lineHeight: 17 },
});
