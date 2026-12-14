import {
  DarkTheme as NavigationDarkTheme,
  DefaultTheme as NavigationDefaultTheme,
} from '@react-navigation/native';
import {
  adaptNavigationTheme,
  MD3DarkTheme,
  MD3LightTheme,
  useTheme,
  configureFonts,
} from 'react-native-paper';

const palette = {
  green: {
    50: '#F0FDF4',
    100: '#DCFCE7',
    200: '#BBF7D0',
    300: '#86EFAC',
    400: '#4ADE80',
    500: '#22C55E',
    600: '#16A34A',
    700: '#15803D',
    800: '#166534',
    900: '#14532D',
    950: '#052E16',
  },
  emerald: {
    900: '#064E3B',
    950: '#065F46',
  },
  slate: {
    50: '#F8FAFC',
    100: '#F1F5F9',
    200: '#E2E8F0',
    300: '#CBD5E1',
    400: '#94A3B8',
    500: '#64748B',
    600: '#475569',
    700: '#334155',
    800: '#1E293B',
    900: '#0F172A',
    950: '#020617',
  },
  amber: {
    400: '#FBBF24',
    500: '#F59E0B',
    600: '#D97706',
    700: '#B45309',
  },
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const chartColors = [
  '#22C55E',
  '#3B82F6',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
  '#06B6D4',
  '#F97316',
  '#10B981',
  '#6366F1',
];

export const radius = {
  sm: 8,
  md: 12,
  lg: 14,
  xl: 16,
  full: 100,
};

export const featureColors = {
  accounts: chartColors[8], // #10B981
  categories: chartColors[4], // #8B5CF6
  budgets: chartColors[1], // #3B82F6
  goals: chartColors[2], // #F59E0B
  calendar: chartColors[5], // #EC4899
  analytics: chartColors[9], // #6366F1
  export: chartColors[9], // #6366F1
  backup: '#4F46E5',
  restore: '#A855F7',
  feedback: '#64748B',
  rateApp: chartColors[2], // #F59E0B
  donate: chartColors[2], // #F59E0B
};

const fontConfig = {
  displayLarge: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600' as const,
    fontSize: 40,
    lineHeight: 48,
    letterSpacing: -1,
  },
  displayMedium: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600' as const,
    fontSize: 34,
    lineHeight: 40,
    letterSpacing: -0.5,
  },
  displaySmall: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600' as const,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: 0,
  },
  headlineLarge: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600' as const,
    fontSize: 28,
    lineHeight: 34,
    letterSpacing: 0,
  },
  headlineMedium: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600' as const,
    fontSize: 24,
    lineHeight: 30,
    letterSpacing: 0,
  },
  headlineSmall: {
    fontFamily: 'Inter-SemiBold',
    fontWeight: '600' as const,
    fontSize: 20,
    lineHeight: 26,
    letterSpacing: 0,
  },
  titleLarge: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500' as const,
    fontSize: 18,
    lineHeight: 24,
    letterSpacing: 0.15,
  },
  titleMedium: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500' as const,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0.15,
  },
  titleSmall: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500' as const,
    fontSize: 15,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  bodyLarge: {
    fontFamily: 'Inter-Regular',
    fontWeight: '400' as const,
    fontSize: 15,
    lineHeight: 22,
    letterSpacing: 0.15,
  },
  bodyMedium: {
    fontFamily: 'Inter-Regular',
    fontWeight: '400' as const,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.25,
  },
  bodySmall: {
    fontFamily: 'Inter-Regular',
    fontWeight: '400' as const,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0.4,
  },
  labelLarge: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500' as const,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.1,
  },
  labelMedium: {
    fontFamily: 'Inter-Medium',
    fontWeight: '500' as const,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.5,
  },
  labelSmall: {
    fontFamily: 'Inter-Regular',
    fontWeight: '400' as const,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.5,
  },
};

const customFonts = configureFonts({ config: fontConfig });

declare module 'react-native-paper' {
  export interface MD3Colors {
    income: string;
    incomeSurface: string;
    incomeContainer: string;
    incomeBorder: string;
    expense: string;
    expenseSurface: string;
    expenseContainer: string;
    expenseBorder: string;
    transfer: string;
    transferSurface: string;
    transferContainer: string;
    transferBorder: string;
    surfaceSubtle: string;
    warning: string;
    warningContainer: string;
  }
}

export type AppTheme = typeof lightTheme;
export const useAppTheme = () => useTheme<AppTheme>();

export const lightTheme = {
  ...MD3LightTheme,
  roundness: 12,
  fonts: customFonts,
  colors: {
    ...MD3LightTheme.colors,
    primary: palette.green[500],
    onPrimary: palette.slate[950],
    secondary: palette.green[300],
    onSecondary: palette.green[950],
    tertiary: palette.green[200],
    surface: palette.slate[50],
    surfaceSubtle: '#F0F4F2',
    background: '#F8FAFC',
    onSurface: palette.slate[900],
    onSurfaceVariant: palette.slate[700],
    income: palette.green[700],
    incomeSurface: palette.green[50],
    incomeContainer: palette.green[100],
    incomeBorder: palette.green[100],
    expense: '#DC2626',
    expenseSurface: '#FFF5F5',
    expenseContainer: '#FEE2E2',
    expenseBorder: '#FEE2E2',
    transfer: '#3B82F6',
    transferSurface: '#F0F9FF',
    transferContainer: '#E0F2FE',
    transferBorder: '#E0F2FE',
    warning: palette.amber[700],
    warningContainer: '#FEF3C7',
    elevation: {
      ...MD3LightTheme.colors.elevation,
      level1: palette.slate[50],
    },
  },
};

export const darkTheme = {
  ...MD3DarkTheme,
  roundness: 12,
  fonts: customFonts,
  colors: {
    ...MD3DarkTheme.colors,
    primary: palette.green[500],
    onPrimary: palette.slate[950],
    secondary: palette.green[400],
    onSecondary: palette.green[950],
    tertiary: palette.green[300],
    surface: '#0A110F',
    surfaceSubtle: '#1A2421',
    background: '#040908',
    onSurface: palette.slate[200],
    onSurfaceVariant: palette.slate[400],
    income: palette.green[400],
    incomeSurface: '#0E1F15',
    incomeContainer: palette.emerald[900],
    incomeBorder: '#1E462E',
    expense: '#F87171',
    expenseSurface: '#2A1818',
    expenseContainer: '#3A1E1E',
    expenseBorder: '#5E2727',
    transfer: '#60A5FA',
    transferSurface: '#0F1E2E',
    transferContainer: '#1E293B',
    transferBorder: '#1E3A5F',
    warning: palette.amber[400],
    warningContainer: '#451A03',
    elevation: {
      ...MD3DarkTheme.colors.elevation,
      level0: 'transparent',
      level1: '#0A110F',
      level2: '#101A17',
      level3: '#16221E',
      level4: '#1A2823',
      level5: '#1F2F2A',
    },
  },
};

const { LightTheme, DarkTheme } = adaptNavigationTheme({
  reactNavigationLight: NavigationDefaultTheme,
  reactNavigationDark: NavigationDarkTheme,
});

export const CombinedDefaultTheme = {
  ...LightTheme,
  ...lightTheme,
  colors: {
    ...LightTheme.colors,
    ...lightTheme.colors,
  },
  fonts: lightTheme.fonts,
};

export const CombinedDarkTheme = {
  ...DarkTheme,
  ...darkTheme,
  colors: {
    ...DarkTheme.colors,
    ...darkTheme.colors,
  },
  fonts: darkTheme.fonts,
};
