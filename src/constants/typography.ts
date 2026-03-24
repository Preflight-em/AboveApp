import { Dimensions } from 'react-native';

const W = Dimensions.get('window').width;
const scale = (size: number) => Math.round(size * (W / 390));

export const type = {
  displayXL: {
    fontFamily: 'DMSans_700Bold',
    fontSize: scale(48),
    lineHeight: scale(54),
    letterSpacing: -1,
  },
  title1: {
    fontFamily: 'DMSans_700Bold',
    fontSize: scale(28),
    lineHeight: scale(34),
    letterSpacing: -0.3,
  },
  title2: {
    fontFamily: 'DMSans_700Bold',
    fontSize: scale(22),
    lineHeight: scale(28),
  },
  title3: {
    fontFamily: 'DMSans_500Medium',
    fontSize: scale(20),
    lineHeight: scale(26),
  },
  headline: {
    fontFamily: 'DMSans_700Bold',
    fontSize: scale(17),
    lineHeight: scale(22),
  },
  body: {
    fontFamily: 'DMSans_400Regular',
    fontSize: scale(17),
    lineHeight: scale(24),
  },
  callout: {
    fontFamily: 'DMSans_400Regular',
    fontSize: scale(16),
    lineHeight: scale(22),
  },
  subhead: {
    fontFamily: 'DMSans_500Medium',
    fontSize: scale(15),
    lineHeight: scale(20),
  },
  footnote: {
    fontFamily: 'DMSans_400Regular',
    fontSize: scale(13),
    lineHeight: scale(18),
  },
  caption1: {
    fontFamily: 'DMSans_400Regular',
    fontSize: scale(12),
    lineHeight: scale(16),
  },
  caption2: {
    fontFamily: 'DMSans_400Regular',
    fontSize: scale(11),
    lineHeight: scale(14),
    letterSpacing: 0.4,
  },
  dataXL: {
    fontFamily: 'SpaceMono_700Bold',
    fontSize: scale(36),
    lineHeight: scale(42),
  },
  dataLg: {
    fontFamily: 'SpaceMono_700Bold',
    fontSize: scale(28),
    lineHeight: scale(34),
  },
  dataMd: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: scale(20),
    lineHeight: scale(26),
  },
  dataSm: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: scale(15),
    lineHeight: scale(20),
  },
  dataXs: {
    fontFamily: 'SpaceMono_400Regular',
    fontSize: scale(12),
    lineHeight: scale(16),
  },
  labelLg: {
    fontFamily: 'DMSans_700Bold',
    fontSize: scale(13),
    lineHeight: scale(16),
    letterSpacing: 0.8,
    textTransform: 'uppercase' as const,
  },
  labelSm: {
    fontFamily: 'DMSans_500Medium',
    fontSize: scale(11),
    lineHeight: scale(14),
    letterSpacing: 0.8,
    textTransform: 'uppercase' as const,
  },
};
