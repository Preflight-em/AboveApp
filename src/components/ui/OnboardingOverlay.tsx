/**
 * OnboardingOverlay — 2-step first-launch overlay.
 *
 * Step 1: What is Above?
 * Step 2: Two modes — immediate check / planned check
 * CTA:    "התחל" — dismisses and enters the app
 *
 * Non-blocking: user can tap through in under 10 seconds.
 */
import React, { useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';

interface Props {
  visible: boolean;
  onDone: () => void;
}

export function OnboardingOverlay({ visible, onDone }: Props) {
  const [step, setStep] = useState(0);

  const handleNext = () => {
    if (step === 0) setStep(1);
    else onDone();
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card}>

          {step === 0 ? (
            <>
              <View style={styles.iconWrap}>
                <Feather name="navigation" size={52} color={colors.navy} />
              </View>
              <Text style={styles.headline}>בדוק אם מותר לטוס — תוך שניות</Text>
              <Text style={styles.subtext}>קבל החלטה ברורה לפי מיקום וזמן</Text>
            </>
          ) : (
            <>
              <Text style={styles.headline}>שני מצבים פשוטים</Text>
              <View style={styles.bullets}>
                <View style={styles.bullet}>
                  <View style={styles.bulletIcon}>
                    <Feather name="navigation" size={18} color={colors.navy} />
                  </View>
                  <Text style={styles.bulletText}>בדיקה מיידית לפי המיקום שלך</Text>
                </View>
                <View style={styles.bullet}>
                  <View style={styles.bulletIcon}>
                    <Feather name="calendar" size={18} color={colors.navy} />
                  </View>
                  <Text style={styles.bulletText}>תכנון טיסה מראש לפי אזור וזמן</Text>
                </View>
              </View>
            </>
          )}

          <TouchableOpacity style={styles.btn} onPress={handleNext} activeOpacity={0.85}>
            <Text style={styles.btnText}>{step === 0 ? 'הבא' : 'בדוק עכשיו'}</Text>
          </TouchableOpacity>

          {/* Step dots */}
          <View style={styles.dots}>
            <View style={[styles.dot, step === 0 && styles.dotActive]} />
            <View style={[styles.dot, step === 1 && styles.dotActive]} />
          </View>

        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 28,
  },
  card: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: 24,
    padding: 32,
    alignItems: 'center',
  },
  iconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.skyBlueLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  headline: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 24,
    color: colors.graphite,
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 32,
  },
  subtext: {
    fontFamily: 'DMSans_400Regular',
    fontSize: 16,
    color: colors.graphiteMid,
    textAlign: 'center',
    marginBottom: 32,
    lineHeight: 24,
  },
  bullets: {
    width: '100%',
    gap: 16,
    marginBottom: 32,
    marginTop: 8,
  },
  bullet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  bulletIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.skyBlueLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bulletText: {
    fontFamily: 'DMSans_500Medium',
    fontSize: 16,
    color: colors.graphite,
    flex: 1,
  },
  btn: {
    width: '100%',
    backgroundColor: colors.navy,
    paddingVertical: 16,
    borderRadius: 16,
    alignItems: 'center',
    marginBottom: 20,
  },
  btnText: {
    fontFamily: 'DMSans_700Bold',
    fontSize: 17,
    color: '#fff',
  },
  dots: {
    flexDirection: 'row',
    gap: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  dotActive: {
    backgroundColor: colors.navy,
    width: 20,
  },
});
