export const COLORS = {
  paper: '#F7F5F0',
  surface: '#FFFFFF',
  softFill: '#EFECE5',
  border: '#E4E1D9',
  strongLine: '#CFCBC0',

  ink: '#121318',
  inkHover: '#272933',
  inkSecondary: '#464852',
  inkMuted: '#6A6C76',

  sun: '#FF5A2C',
  sunDark: '#E2461B',
  sunPillText: '#B43714',
  sunSoft: '#FFECE5',

  sky: '#2F5BEA',
  skyDark: '#2549C9',
  skySoft: '#E9EFFF',

  mint: '#1E7A55',
  mintSoft: '#E3F4EC',

  gold: '#FFC93C',
  goldSoft: '#FFF6D9',
  amberText: '#8A5A12',

  errorBg: '#FDECEC',
  errorBorder: '#F3C5C5',
  errorText: '#9B2626',
} as const;

export const CARD_SHADOW = {
  shadowColor: '#121318',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.04,
  shadowRadius: 3,
  elevation: 1,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const RADII = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  pill: 999,
} as const;

// Minimum readable font size is strictly 12px across the entire app.
export const FONT_SIZE = {
  xs: 12,
  sm: 13,
  base: 14,
  md: 15,
  lg: 16,
  xl: 21,
  xxl: 22,
  hero: 24,
} as const;

export const FONT_FAMILY = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semiBold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extraBoldItalic: 'Inter_800ExtraBold_Italic',
} as const;
