// Types
export type {
  GlassTheme,
  ThemeConfiguration,
  ThemeContextValue,
  ThemeBuilderState,
  ThemeTransition,
  ColorScheme,
  AnimationPreference,
  BlurPreference,
  UserPreferences,
} from './types';

// Theme Provider and Context
export {
  ThemeProvider,
  useTheme,
  useCurrentTheme,
  useThemeActions,
  useCustomThemes,
} from './ThemeProvider';

// Built-in Themes
export {
  lightGlassTheme,
  darkGlassTheme,
  highContrastTheme,
  midnightBlueTheme,
  forestGreenTheme,
  defaultThemes,
  getThemeById,
  getThemesByCategory,
} from './presets';

// Components
export { default as ThemeSwitcher } from './ThemeSwitcher';
export { default as ThemeBuilder } from './ThemeBuilder';
export { default as ThemeSettings } from './ThemeSettings';
export { default as ThemeShowcase } from './ThemeShowcase';

// Utilities
export {
  applyThemeToDOM,
  getSystemTheme,
  prefersReducedMotion,
  prefersHighContrast,
  prefersReducedTransparency,
  getUserPreferences,
  saveThemeToStorage,
  loadThemeFromStorage,
  clearThemeFromStorage,
  generateThemeCSS,
  createThemeVariant,
  validateTheme,
  validateAccessibility,
} from './utils';

// Import useTheme for internal use
import { useTheme } from './ThemeProvider';

// Theme System Setup Hook  
export const useThemeSystem = () => {
  const theme = useTheme();
  
  return {
    ...theme,
    // Additional helper methods for common theme operations
    isLightTheme: theme.currentTheme.category === 'light',
    isDarkTheme: theme.currentTheme.category === 'dark',
    isCustomTheme: theme.currentTheme.category === 'custom',
    hasCustomThemes: theme.configuration.customThemes.length > 0,
    totalThemes: theme.configuration.availableThemes.length + theme.configuration.customThemes.length,
  };
};

// Quick Setup Function for Theme System
export const setupThemeSystem = (config?: {
  defaultTheme?: string;
  enableSystemTheme?: boolean;
  transitionDuration?: number;
  storageKey?: string;
}) => {
  return {
    defaultThemeId: config?.defaultTheme || 'light-glass',
    enableSystemTheme: config?.enableSystemTheme ?? true,
    transitionDuration: config?.transitionDuration || 300,
    storageKey: config?.storageKey || 'mindstream-theme',
  };
};

// Theme System Constants
export const THEME_CONSTANTS = {
  DEFAULT_THEME: 'light-glass',
  STORAGE_KEY: 'mindstream-theme',
  TRANSITION_DURATION: 300,
  CATEGORIES: ['light', 'dark', 'custom'] as const,
  BLUR_LEVELS: ['subtle', 'default', 'strong', 'intense'] as const,
  OPACITY_LEVELS: ['subtle', 'default', 'strong'] as const,
} as const;

// CSS Custom Properties Map
export const CSS_VARIABLES = {
  // Backgrounds
  bgPrimary: '--glass-bg-primary',
  bgSecondary: '--glass-bg-secondary',
  bgTertiary: '--glass-bg-tertiary',
  
  // Glass Effects
  glassSubtle: '--glass-subtle',
  glassDefault: '--glass-default',
  glassStrong: '--glass-strong',
  glassOverlay: '--glass-overlay',
  
  // Borders
  borderSubtle: '--glass-border-subtle',
  borderDefault: '--glass-border-default',
  borderStrong: '--glass-border-strong',
  borderAccent: '--glass-border-accent',
  
  // Text
  textPrimary: '--glass-text-primary',
  textSecondary: '--glass-text-secondary',
  textMuted: '--glass-text-muted',
  textInverse: '--glass-text-inverse',
  
  // Accents
  accentPrimary: '--glass-accent-primary',
  accentSecondary: '--glass-accent-secondary',
  accentSuccess: '--glass-accent-success',
  accentWarning: '--glass-accent-warning',
  accentError: '--glass-accent-error',
  accentInfo: '--glass-accent-info',
  
  // Blur
  blurSubtle: '--glass-blur-subtle',
  blurDefault: '--glass-blur-default',
  blurStrong: '--glass-blur-strong',
  blurIntense: '--glass-blur-intense',
  
  // Shadows
  shadowSubtle: '--glass-shadow-subtle',
  shadowDefault: '--glass-shadow-default',
  shadowStrong: '--glass-shadow-strong',
  shadowGlow: '--glass-shadow-glow',
  
  // Animations
  durationFast: '--glass-duration-fast',
  durationNormal: '--glass-duration-normal',
  durationSlow: '--glass-duration-slow',
  
  easingDefault: '--glass-easing-default',
  easingSmooth: '--glass-easing-smooth',
  easingBounce: '--glass-easing-bounce',
  
  // Theme System
  transitionDuration: '--theme-transition-duration',
  transitionEasing: '--theme-transition-easing',
} as const;

// Default export for main theme system
export default {
  ThemeProvider,
  ThemeSwitcher,
  ThemeBuilder,
  ThemeSettings,
  ThemeShowcase,
  useTheme,
  useThemeSystem,
  setupThemeSystem,
  defaultThemes,
  THEME_CONSTANTS,
  CSS_VARIABLES,
};