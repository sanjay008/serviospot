import { Platform } from 'react-native';

/** ServioSpot design tokens: porcelain, evergreen and citrus. */
export const palette = {
  bg: '#F6F5EF',
  surface: '#FFFFFF',
  surfaceRaised: '#FAFCF9',
  saffron: '#FFBD60',
  ink: '#112F2D',
  inkSecondary: '#384F4C',
  muted: '#596D69',
  mutedSoft: '#71827F',
  line: '#E2E6DE',
  lineStrong: '#BBCBC5',
  accent: '#006C60',
  accentDark: '#005249',
  accentSoft: '#DDF4EA',
  accentMid: '#A9DCCC',
  mint: '#C6F3DA',
  mintDark: '#08734D',
  gold: '#D97706',
  goldSoft: '#FEF3C7',
  goldMember: '#C7A252',
  goldMemberSoft: '#F9F18E',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  warning: '#D97706',
  warningSoft: '#FEF3C7',
  info: '#0284C7',
  infoSoft: '#E0F2FE',
  well: '#EBF0EA',
  overlay: 'rgba(7, 30, 28, 0.54)',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xxs: 4,
  xs: 6,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 999,
} as const;

export const control = {
  height: 52,
  heightSm: 44,
  icon: 40,
  hitSlop: 8,
  search: 48,
} as const;

export const icon = {
  sm: 16,
  md: 18,
  lg: 20,
  xl: 24,
} as const;

export const fontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
  heavy: '800' as const,
};

export const layout = {
  cardPadding: 16,
  listGap: 12,
  touch: 44,
} as const;

export const shadow = Platform.select({
  android: {
    elevation: 2,
    shadowColor: '#123833',
  },
  default: {
    shadowColor: '#123833',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
  },
}) ?? { elevation: 2 };

export const shadowSoft = Platform.select({
  android: {
    elevation: 1,
    shadowColor: '#123833',
  },
  default: {
    shadowColor: '#123833',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
  },
}) ?? { elevation: 1 };
