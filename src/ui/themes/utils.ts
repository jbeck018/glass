import { GlassTheme, ThemeConfiguration, UserPreferences } from './types';

/**
 * Apply theme to DOM by setting CSS custom properties
 */
export const applyThemeToDOM = (theme: GlassTheme, transitionDuration = 300) => {
  const root = document.documentElement;
  const style = root.style;

  // Add transition for smooth theme switching
  style.setProperty('--theme-transition-duration', `${transitionDuration}ms`);
  
  // Apply background colors
  style.setProperty('--glass-bg-primary', theme.colors.background.primary);
  style.setProperty('--glass-bg-secondary', theme.colors.background.secondary);
  style.setProperty('--glass-bg-tertiary', theme.colors.background.tertiary);
  
  // Apply glass effect colors
  style.setProperty('--glass-subtle', theme.colors.glass.subtle);
  style.setProperty('--glass-default', theme.colors.glass.default);
  style.setProperty('--glass-strong', theme.colors.glass.strong);
  style.setProperty('--glass-overlay', theme.colors.glass.overlay);
  
  // Apply border colors
  style.setProperty('--glass-border-subtle', theme.colors.border.subtle);
  style.setProperty('--glass-border-default', theme.colors.border.default);
  style.setProperty('--glass-border-strong', theme.colors.border.strong);
  style.setProperty('--glass-border-accent', theme.colors.border.accent);
  
  // Apply text colors
  style.setProperty('--glass-text-primary', theme.colors.text.primary);
  style.setProperty('--glass-text-secondary', theme.colors.text.secondary);
  style.setProperty('--glass-text-muted', theme.colors.text.muted);
  style.setProperty('--glass-text-inverse', theme.colors.text.inverse);
  
  // Apply accent colors
  style.setProperty('--glass-accent-primary', theme.colors.accent.primary);
  style.setProperty('--glass-accent-secondary', theme.colors.accent.secondary);
  style.setProperty('--glass-accent-success', theme.colors.accent.success);
  style.setProperty('--glass-accent-warning', theme.colors.accent.warning);
  style.setProperty('--glass-accent-error', theme.colors.accent.error);
  style.setProperty('--glass-accent-info', theme.colors.accent.info);
  
  // Apply glass effects
  style.setProperty('--glass-blur-subtle', theme.glass.blur.subtle);
  style.setProperty('--glass-blur-default', theme.glass.blur.default);
  style.setProperty('--glass-blur-strong', theme.glass.blur.strong);
  style.setProperty('--glass-blur-intense', theme.glass.blur.intense);
  
  style.setProperty('--glass-opacity-subtle', theme.glass.opacity.subtle.toString());
  style.setProperty('--glass-opacity-default', theme.glass.opacity.default.toString());
  style.setProperty('--glass-opacity-strong', theme.glass.opacity.strong.toString());
  
  // Apply shadows
  style.setProperty('--glass-shadow-subtle', theme.glass.shadow.subtle);
  style.setProperty('--glass-shadow-default', theme.glass.shadow.default);
  style.setProperty('--glass-shadow-strong', theme.glass.shadow.strong);
  style.setProperty('--glass-shadow-glow', theme.glass.shadow.glow);
  
  // Apply animation settings
  style.setProperty('--glass-duration-fast', theme.animations.duration.fast);
  style.setProperty('--glass-duration-normal', theme.animations.duration.normal);
  style.setProperty('--glass-duration-slow', theme.animations.duration.slow);
  
  style.setProperty('--glass-easing-default', theme.animations.easing.default);
  style.setProperty('--glass-easing-smooth', theme.animations.easing.smooth);
  style.setProperty('--glass-easing-bounce', theme.animations.easing.bounce);
  
  // Apply accessibility settings
  if (theme.accessibility.reducedTransparency) {
    style.setProperty('--glass-reduced-transparency', '1');
  } else {
    style.setProperty('--glass-reduced-transparency', '0');
  }
  
  if (theme.accessibility.highContrast) {
    style.setProperty('--glass-high-contrast', '1');
  } else {
    style.setProperty('--glass-high-contrast', '0');
  }
  
  // Apply custom properties
  if (theme.custom) {
    Object.entries(theme.custom).forEach(([key, value]) => {
      style.setProperty(`--glass-custom-${key}`, value.toString());
    });
  }
  
  // Set theme category for CSS targeting
  root.setAttribute('data-theme', theme.id);
  root.setAttribute('data-theme-category', theme.category);
  
  // Handle reduced motion
  if (theme.animations.reducedMotion || prefersReducedMotion()) {
    root.classList.add('reduce-motion');
  } else {
    root.classList.remove('reduce-motion');
  }
};

/**
 * Detect system theme preference
 */
export const getSystemTheme = (): 'light' | 'dark' => {
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
};

/**
 * Check if user prefers reduced motion
 */
export const prefersReducedMotion = (): boolean => {
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
};

/**
 * Check if user prefers high contrast
 */
export const prefersHighContrast = (): boolean => {
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-contrast: high)').matches;
  }
  return false;
};

/**
 * Check if user prefers reduced transparency
 */
export const prefersReducedTransparency = (): boolean => {
  if (typeof window !== 'undefined') {
    return window.matchMedia('(prefers-reduced-transparency: reduce)').matches;
  }
  return false;
};

/**
 * Get user accessibility preferences
 */
export const getUserPreferences = (): UserPreferences => {
  return {
    colorScheme: getSystemTheme() === 'dark' ? 'dark' : 'light',
    animationPreference: prefersReducedMotion() ? 'reduced' : 'full',
    blurPreference: prefersReducedTransparency() ? 'reduced' : 'full',
    highContrast: prefersHighContrast(),
    reducedTransparency: prefersReducedTransparency(),
    customScale: 1,
  };
};

/**
 * Save theme configuration to localStorage
 */
export const saveThemeToStorage = (key: string, config: ThemeConfiguration): void => {
  try {
    const serialized = JSON.stringify({
      currentTheme: config.currentTheme,
      customThemes: config.customThemes,
      preferences: config.preferences,
      savedAt: new Date().toISOString(),
    });
    localStorage.setItem(key, serialized);
  } catch (error) {
    console.warn('Failed to save theme to localStorage:', error);
  }
};

/**
 * Load theme configuration from localStorage
 */
export const loadThemeFromStorage = (key: string): Partial<ThemeConfiguration> | null => {
  try {
    const stored = localStorage.getItem(key);
    if (!stored) return null;
    
    const parsed = JSON.parse(stored);
    
    // Validate structure
    if (!parsed.currentTheme) return null;
    
    return {
      currentTheme: parsed.currentTheme,
      customThemes: parsed.customThemes || [],
      preferences: parsed.preferences || {},
    };
  } catch (error) {
    console.warn('Failed to load theme from localStorage:', error);
    return null;
  }
};

/**
 * Clear theme configuration from localStorage
 */
export const clearThemeFromStorage = (key: string): void => {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.warn('Failed to clear theme from localStorage:', error);
  }
};

/**
 * Generate CSS custom properties from theme
 */
export const generateThemeCSS = (theme: GlassTheme): string => {
  const properties: string[] = [];
  
  // Background colors
  properties.push(`--glass-bg-primary: ${theme.colors.background.primary};`);
  properties.push(`--glass-bg-secondary: ${theme.colors.background.secondary};`);
  properties.push(`--glass-bg-tertiary: ${theme.colors.background.tertiary};`);
  
  // Glass colors
  properties.push(`--glass-subtle: ${theme.colors.glass.subtle};`);
  properties.push(`--glass-default: ${theme.colors.glass.default};`);
  properties.push(`--glass-strong: ${theme.colors.glass.strong};`);
  properties.push(`--glass-overlay: ${theme.colors.glass.overlay};`);
  
  // Border colors
  properties.push(`--glass-border-subtle: ${theme.colors.border.subtle};`);
  properties.push(`--glass-border-default: ${theme.colors.border.default};`);
  properties.push(`--glass-border-strong: ${theme.colors.border.strong};`);
  properties.push(`--glass-border-accent: ${theme.colors.border.accent};`);
  
  // Text colors
  properties.push(`--glass-text-primary: ${theme.colors.text.primary};`);
  properties.push(`--glass-text-secondary: ${theme.colors.text.secondary};`);
  properties.push(`--glass-text-muted: ${theme.colors.text.muted};`);
  properties.push(`--glass-text-inverse: ${theme.colors.text.inverse};`);
  
  // Accent colors
  properties.push(`--glass-accent-primary: ${theme.colors.accent.primary};`);
  properties.push(`--glass-accent-secondary: ${theme.colors.accent.secondary};`);
  properties.push(`--glass-accent-success: ${theme.colors.accent.success};`);
  properties.push(`--glass-accent-warning: ${theme.colors.accent.warning};`);
  properties.push(`--glass-accent-error: ${theme.colors.accent.error};`);
  properties.push(`--glass-accent-info: ${theme.colors.accent.info};`);
  
  // Glass effects
  properties.push(`--glass-blur-subtle: ${theme.glass.blur.subtle};`);
  properties.push(`--glass-blur-default: ${theme.glass.blur.default};`);
  properties.push(`--glass-blur-strong: ${theme.glass.blur.strong};`);
  properties.push(`--glass-blur-intense: ${theme.glass.blur.intense};`);
  
  // Shadows
  properties.push(`--glass-shadow-subtle: ${theme.glass.shadow.subtle};`);
  properties.push(`--glass-shadow-default: ${theme.glass.shadow.default};`);
  properties.push(`--glass-shadow-strong: ${theme.glass.shadow.strong};`);
  properties.push(`--glass-shadow-glow: ${theme.glass.shadow.glow};`);
  
  // Animation settings
  properties.push(`--glass-duration-fast: ${theme.animations.duration.fast};`);
  properties.push(`--glass-duration-normal: ${theme.animations.duration.normal};`);
  properties.push(`--glass-duration-slow: ${theme.animations.duration.slow};`);
  
  return `:root {\n  ${properties.join('\n  ')}\n}`;
};

/**
 * Create a theme variant with modified properties
 */
export const createThemeVariant = (
  baseTheme: GlassTheme,
  modifications: Partial<GlassTheme>
): GlassTheme => {
  return {
    ...baseTheme,
    ...modifications,
    id: modifications.id || `${baseTheme.id}-variant`,
    colors: {
      ...baseTheme.colors,
      ...modifications.colors,
    },
    glass: {
      ...baseTheme.glass,
      ...modifications.glass,
    },
    animations: {
      ...baseTheme.animations,
      ...modifications.animations,
    },
    accessibility: {
      ...baseTheme.accessibility,
      ...modifications.accessibility,
    },
  };
};

/**
 * Validate theme structure
 */
export const validateTheme = (theme: any): theme is GlassTheme => {
  if (!theme || typeof theme !== 'object') return false;
  
  const requiredFields = ['id', 'name', 'displayName', 'colors', 'glass', 'animations'];
  
  for (const field of requiredFields) {
    if (!(field in theme)) return false;
  }
  
  // Validate colors structure
  if (!theme.colors.background || !theme.colors.glass || !theme.colors.text) {
    return false;
  }
  
  // Validate glass structure
  if (!theme.glass.blur || !theme.glass.opacity || !theme.glass.shadow) {
    return false;
  }
  
  return true;
};

/**
 * Get contrast ratio between two colors
 */
export const getContrastRatio = (color1: string, color2: string): number => {
  // This is a simplified version - in production you'd want a more robust implementation
  // that can handle different color formats (rgba, hex, hsl, etc.)
  return 4.5; // Placeholder - implement proper contrast calculation
};

/**
 * Check if theme meets accessibility standards
 */
export const validateAccessibility = (theme: GlassTheme): { valid: boolean; issues: string[] } => {
  const issues: string[] = [];
  
  // Check if high contrast mode provides sufficient contrast
  if (theme.accessibility.highContrast) {
    // Add specific high contrast validation
  }
  
  // Check if reduced transparency is respected
  if (theme.accessibility.reducedTransparency) {
    // Validate that glass effects are reduced appropriately
  }
  
  return {
    valid: issues.length === 0,
    issues,
  };
};