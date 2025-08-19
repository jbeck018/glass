export interface GlassTheme {
  id: string;
  name: string;
  displayName: string;
  description: string;
  category: 'light' | 'dark' | 'custom';
  
  // Base colors
  colors: {
    // Primary background colors
    background: {
      primary: string;
      secondary: string;
      tertiary: string;
    };
    
    // Glass effect backgrounds
    glass: {
      subtle: string;
      default: string;
      strong: string;
      overlay: string;
    };
    
    // Border colors
    border: {
      subtle: string;
      default: string;
      strong: string;
      accent: string;
    };
    
    // Text colors
    text: {
      primary: string;
      secondary: string;
      muted: string;
      inverse: string;
    };
    
    // Accent colors
    accent: {
      primary: string;
      secondary: string;
      success: string;
      warning: string;
      error: string;
      info: string;
    };
  };
  
  // Glass effects
  glass: {
    blur: {
      subtle: string;
      default: string;
      strong: string;
      intense: string;
    };
    opacity: {
      subtle: number;
      default: number;
      strong: number;
    };
    shadow: {
      subtle: string;
      default: string;
      strong: string;
      glow: string;
    };
  };
  
  // Animation preferences
  animations: {
    duration: {
      fast: string;
      normal: string;
      slow: string;
    };
    easing: {
      default: string;
      smooth: string;
      bounce: string;
    };
    reducedMotion: boolean;
  };
  
  // Accessibility features
  accessibility: {
    highContrast: boolean;
    focusVisible: boolean;
    reducedTransparency: boolean;
  };
  
  // Custom properties
  custom?: Record<string, string | number>;
}

export interface ThemeConfiguration {
  currentTheme: string;
  availableThemes: GlassTheme[];
  customThemes: GlassTheme[];
  preferences: {
    autoDetectSystemTheme: boolean;
    transitionDuration: number;
    persistSelection: boolean;
    applyToSystem: boolean;
  };
}

export interface ThemeContextValue {
  currentTheme: GlassTheme;
  configuration: ThemeConfiguration;
  setTheme: (themeId: string) => void;
  createCustomTheme: (theme: Omit<GlassTheme, 'id'>) => void;
  updateCustomTheme: (themeId: string, updates: Partial<GlassTheme>) => void;
  deleteCustomTheme: (themeId: string) => void;
  resetToDefault: () => void;
  exportTheme: (themeId: string) => string;
  importTheme: (themeData: string) => Promise<void>;
  isTransitioning: boolean;
}

export interface ThemeBuilderState {
  baseTheme: string;
  customizations: {
    colors: Partial<GlassTheme['colors']>;
    glass: Partial<GlassTheme['glass']>;
    animations: Partial<GlassTheme['animations']>;
    accessibility: Partial<GlassTheme['accessibility']>;
  };
  preview: boolean;
  isDirty: boolean;
}

export type ThemeTransition = {
  from: string;
  to: string;
  duration: number;
  easing: string;
};

export type ColorScheme = 'light' | 'dark' | 'auto';
export type AnimationPreference = 'full' | 'reduced' | 'none';
export type BlurPreference = 'full' | 'reduced' | 'none';

export interface UserPreferences {
  colorScheme: ColorScheme;
  animationPreference: AnimationPreference;
  blurPreference: BlurPreference;
  highContrast: boolean;
  reducedTransparency: boolean;
  customScale: number;
}