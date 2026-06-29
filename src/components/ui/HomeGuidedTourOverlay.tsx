import React, { useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import colors from '@/constants/colors';
import { type } from '@/constants/typography';

interface Props {
  visible: boolean;
  onDone: () => void;
}

const TOP_PAD = Platform.OS === 'ios' ? 54 : 28;
const SCREEN_MARGIN = 20;
const TARGET_GAP = 12;
const ESTIMATED_CARD_HEIGHT = 178;
const MIN_CARD_BOTTOM = 24;
const ARROW_WIDTH = 18;

export const HOME_GUIDED_TOUR_STEPS = [
  {
    icon: 'navigation',
    title: 'בדוק עכשיו',
    body: 'מכאן מתחילים בדיקת טרום-טיסה לפי המיקום והתנאים בזמן אמת.',
    target: 'primary-action',
    cardPlacement: 'below',
  },
  {
    icon: 'radio',
    title: 'הרחפן הפעיל',
    body: 'זה הרחפן שישמש כברירת המחדל בבדיקות הטיסה שלך.',
    target: 'profile-drone',
    cardPlacement: 'below',
  },
  {
    icon: 'clock',
    title: 'היסטוריית טיסות',
    body: 'כאן יופיעו בדיקות וטיסות שאישרת, כדי לחזור אליהן במהירות.',
    target: 'recent-flights',
    cardPlacement: 'above',
  },
  {
    icon: 'user',
    title: 'פרופיל והגדרות',
    body: 'כאן מעדכנים רישיון, רחפנים והעדפות.',
    target: 'profile-button',
    cardPlacement: 'below',
  },
] as const;

type TourStep = (typeof HOME_GUIDED_TOUR_STEPS)[number];
type Spotlight = { top: number; left: number; width: number; height: number };
type CardPlacement = 'above' | 'below';

export type HomeGuidedTourStepLayout = TourStep & {
  spotlight: Spotlight;
  card: { top: number; left: number; width: number };
  arrow: 'up' | 'down';
  arrowLeft: number;
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function boundedSpotlightTop(
  preferredTop: number,
  height: number,
  screenHeight: number,
  topPad: number,
): number {
  const minTop = topPad + 8;
  const maxTop = Math.max(minTop, screenHeight - height - 112);
  return clamp(preferredTop, minTop, maxTop);
}

function resolveCardTop(
  spotlight: Spotlight,
  placement: CardPlacement,
  screenHeight: number,
  topPad: number,
): { top: number; arrow: 'up' | 'down' } {
  const minTop = topPad + 8;
  const maxTop = Math.max(minTop, screenHeight - ESTIMATED_CARD_HEIGHT - MIN_CARD_BOTTOM);
  const belowTop = spotlight.top + spotlight.height + TARGET_GAP;
  const aboveTop = spotlight.top - ESTIMATED_CARD_HEIGHT - TARGET_GAP;
  const preferredTop = placement === 'below' ? belowTop : aboveTop;
  const fallbackTop = placement === 'below' ? aboveTop : belowTop;
  const preferredFits = preferredTop >= minTop && preferredTop <= maxTop;
  const top = preferredFits ? preferredTop : clamp(fallbackTop, minTop, maxTop);

  return {
    top,
    arrow: top > spotlight.top ? 'up' : 'down',
  };
}

function spotlightForTarget(
  target: TourStep['target'],
  screenWidth: number,
  screenHeight: number,
  topPad: number,
): Spotlight {
  const fullWidth = screenWidth - SCREEN_MARGIN * 2;

  switch (target) {
    case 'primary-action':
      return {
        top: boundedSpotlightTop(topPad + 124, 82, screenHeight, topPad),
        left: SCREEN_MARGIN,
        width: fullWidth,
        height: 82,
      };
    case 'profile-drone':
      return {
        top: boundedSpotlightTop(topPad + 308, 110, screenHeight, topPad),
        left: SCREEN_MARGIN,
        width: fullWidth,
        height: 110,
      };
    case 'recent-flights':
      return {
        top: boundedSpotlightTop(topPad + 430, 126, screenHeight, topPad),
        left: SCREEN_MARGIN,
        width: fullWidth,
        height: 126,
      };
    case 'profile-button':
      return {
        top: boundedSpotlightTop(topPad + 12, 42, screenHeight, topPad),
        left: screenWidth - SCREEN_MARGIN - 42,
        width: 42,
        height: 42,
      };
  }
}

export function buildHomeGuidedTourSteps(input: {
  screenWidth: number;
  screenHeight: number;
  topPad?: number;
}): HomeGuidedTourStepLayout[] {
  const topPad = input.topPad ?? TOP_PAD;
  const cardLeft = SCREEN_MARGIN;
  const cardWidth = input.screenWidth - SCREEN_MARGIN * 2;

  return HOME_GUIDED_TOUR_STEPS.map((step) => {
    const spotlight = spotlightForTarget(
      step.target,
      input.screenWidth,
      input.screenHeight,
      topPad,
    );
    const cardPosition = resolveCardTop(
      spotlight,
      step.cardPlacement,
      input.screenHeight,
      topPad,
    );
    const targetCenterX = spotlight.left + spotlight.width / 2;

    return {
      ...step,
      spotlight,
      card: {
        top: cardPosition.top,
        left: cardLeft,
        width: cardWidth,
      },
      arrow: cardPosition.arrow,
      arrowLeft: clamp(
        targetCenterX - cardLeft - ARROW_WIDTH / 2,
        24,
        cardWidth - 42,
      ),
    };
  });
}

export function getHomeGuidedTourNavState(
  step: number,
  total: number = HOME_GUIDED_TOUR_STEPS.length,
) {
  return {
    canGoBack: step > 0,
    isLast: step === total - 1,
  };
}

export function HomeGuidedTourOverlay({ visible, onDone }: Props) {
  const [step, setStep] = useState(0);
  const { width, height } = useWindowDimensions();
  const steps = useMemo(
    () => buildHomeGuidedTourSteps({ screenWidth: width, screenHeight: height }),
    [height, width],
  );
  const current = steps[step] ?? steps[0];
  const { canGoBack, isLast } = getHomeGuidedTourNavState(step, steps.length);

  const complete = () => {
    setStep(0);
    onDone();
  };

  const previous = () => {
    setStep((value) => Math.max(0, value - 1));
  };

  const next = () => {
    if (isLast) complete();
    else setStep((value) => value + 1);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent>
      <View style={styles.root}>
        <View pointerEvents="none" style={[styles.spotlight, current.spotlight]} />

        <View style={[styles.card, current.card]}>
          {current.arrow === 'up' && (
            <View style={[styles.arrow, styles.arrowUp, { left: current.arrowLeft }]} />
          )}

          <View style={styles.titleRow}>
            <View style={styles.iconWrap}>
              <Feather name={current.icon} size={18} color={colors.navy} />
            </View>
            <Text style={styles.title}>{current.title}</Text>
          </View>
          <Text style={styles.body}>{current.body}</Text>

          <View style={styles.footer}>
            <TouchableOpacity onPress={complete} activeOpacity={0.75} hitSlop={8}>
              <Text style={styles.skip}>דלג</Text>
            </TouchableOpacity>

            <View style={styles.dots}>
              {HOME_GUIDED_TOUR_STEPS.map((item, index) => (
                <View
                  key={item.title}
                  style={[styles.dot, index === step && styles.dotActive]}
                />
              ))}
            </View>

            <View style={styles.navButtons}>
              {canGoBack && (
                <TouchableOpacity style={styles.prevBtn} onPress={previous} activeOpacity={0.8}>
                  <Feather name="chevron-right" size={15} color={colors.navy} />
                  <Text style={styles.prevText}>הקודם</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity style={styles.nextBtn} onPress={next} activeOpacity={0.85}>
                <Text style={styles.nextText}>{isLast ? 'סיום' : 'הבא'}</Text>
                {!isLast && <Feather name="chevron-left" size={16} color="#fff" />}
              </TouchableOpacity>
            </View>
          </View>

          {current.arrow === 'down' && (
            <View style={[styles.arrow, styles.arrowDown, { left: current.arrowLeft }]} />
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.68)',
  },
  spotlight: {
    position: 'absolute',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: colors.skyBlue,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  card: {
    position: 'absolute',
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  arrow: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftWidth: 9,
    borderRightWidth: 9,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  arrowUp: {
    top: -9,
    borderBottomWidth: 9,
    borderBottomColor: colors.surface,
  },
  arrowDown: {
    bottom: -9,
    borderTopWidth: 9,
    borderTopColor: colors.surface,
  },
  titleRow: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: colors.skyBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { ...type.headline, color: colors.graphite, textAlign: 'right', flex: 1 },
  body: { ...type.callout, color: colors.graphiteMid, textAlign: 'right', lineHeight: 23 },
  footer: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    gap: 12,
  },
  skip: { ...type.subhead, color: colors.graphiteLight },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.border,
  },
  dotActive: {
    width: 18,
    backgroundColor: colors.skyBlue,
  },
  navButtons: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
  },
  prevBtn: {
    minHeight: 40,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceElevated,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
  },
  prevText: { ...type.subhead, color: colors.navy, fontFamily: 'DMSans_700Bold' },
  nextBtn: {
    minWidth: 82,
    minHeight: 40,
    borderRadius: 12,
    backgroundColor: colors.navy,
    flexDirection: 'row-reverse',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
  },
  nextText: { ...type.subhead, color: '#fff', fontFamily: 'DMSans_700Bold' },
});
