import { GlassTheme } from './types';

export const lightGlassTheme: GlassTheme = {
  id: 'light-glass',
  name: 'lightGlass',
  displayName: 'Light Glass',
  description: 'The signature MindStream Glass theme with light, translucent elements',
  category: 'light',
  
  colors: {
    background: {
      primary: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
      secondary: 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%)',
      tertiary: 'linear-gradient(135deg, #f1f5f9 0%, #e2e8f0 100%)',
    },
    
    glass: {
      subtle: 'rgba(255, 255, 255, 0.08)',
      default: 'rgba(255, 255, 255, 0.12)',
      strong: 'rgba(255, 255, 255, 0.16)',
      overlay: 'rgba(255, 255, 255, 0.25)',
    },
    
    border: {
      subtle: 'rgba(255, 255, 255, 0.1)',
      default: 'rgba(255, 255, 255, 0.15)',
      strong: 'rgba(255, 255, 255, 0.2)',
      accent: 'rgba(59, 130, 246, 0.3)',
    },
    
    text: {
      primary: 'rgba(15, 23, 42, 0.95)',
      secondary: 'rgba(51, 65, 85, 0.8)',
      muted: 'rgba(100, 116, 139, 0.6)',
      inverse: 'rgba(255, 255, 255, 0.95)',
    },
    
    accent: {
      primary: 'rgba(59, 130, 246, 1)',
      secondary: 'rgba(147, 197, 253, 1)',
      success: 'rgba(34, 197, 94, 1)',
      warning: 'rgba(251, 191, 36, 1)',
      error: 'rgba(239, 68, 68, 1)',
      info: 'rgba(14, 165, 233, 1)',
    },
  },
  
  glass: {
    blur: {
      subtle: '8px',
      default: '12px',
      strong: '16px',
      intense: '24px',
    },
    opacity: {
      subtle: 0.6,
      default: 0.8,
      strong: 0.9,
    },
    shadow: {
      subtle: '0 4px 12px rgba(0, 0, 0, 0.05)',
      default: '0 8px 24px rgba(0, 0, 0, 0.08)',
      strong: '0 12px 40px rgba(0, 0, 0, 0.12)',
      glow: '0 0 20px rgba(59, 130, 246, 0.15)',
    },
  },
  
  animations: {
    duration: {
      fast: '150ms',
      normal: '300ms',
      slow: '500ms',
    },
    easing: {
      default: 'cubic-bezier(0.16, 1, 0.3, 1)',
      smooth: 'cubic-bezier(0.4, 0, 0.2, 1)',
      bounce: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
    },
    reducedMotion: false,
  },
  
  accessibility: {
    highContrast: false,
    focusVisible: true,
    reducedTransparency: false,
  },
};

export const darkGlassTheme: GlassTheme = {
  id: 'dark-glass',
  name: 'darkGlass',
  displayName: 'Dark Glass',
  description: 'Sleek dark theme with enhanced glass effects for low-light environments',
  category: 'dark',
  
  colors: {
    background: {
      primary: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
      secondary: 'linear-gradient(135deg, #1e293b 0%, #334155 100%)',
      tertiary: 'linear-gradient(135deg, #334155 0%, #475569 100%)',
    },
    
    glass: {
      subtle: 'rgba(0, 0, 0, 0.2)',
      default: 'rgba(0, 0, 0, 0.4)',
      strong: 'rgba(0, 0, 0, 0.6)',
      overlay: 'rgba(0, 0, 0, 0.8)',
    },
    
    border: {
      subtle: 'rgba(255, 255, 255, 0.05)',
      default: 'rgba(255, 255, 255, 0.1)',
      strong: 'rgba(255, 255, 255, 0.15)',
      accent: 'rgba(147, 197, 253, 0.3)',
    },
    
    text: {
      primary: 'rgba(255, 255, 255, 0.95)',
      secondary: 'rgba(226, 232, 240, 0.8)',
      muted: 'rgba(148, 163, 184, 0.6)',
      inverse: 'rgba(15, 23, 42, 0.95)',
    },
    
    accent: {
      primary: 'rgba(147, 197, 253, 1)',
      secondary: 'rgba(59, 130, 246, 1)',
      success: 'rgba(74, 222, 128, 1)',
      warning: 'rgba(253, 224, 71, 1)',
      error: 'rgba(248, 113, 113, 1)',
      info: 'rgba(56, 189, 248, 1)',
    },
  },
  
  glass: {
    blur: {
      subtle: '12px',
      default: '16px',
      strong: '24px',
      intense: '32px',
    },
    opacity: {
      subtle: 0.7,
      default: 0.85,
      strong: 0.95,
    },
    shadow: {
      subtle: '0 4px 12px rgba(0, 0, 0, 0.25)',
      default: '0 8px 24px rgba(0, 0, 0, 0.35)',
      strong: '0 12px 40px rgba(0, 0, 0, 0.45)',
      glow: '0 0 20px rgba(147, 197, 253, 0.2)',
    },
  },
  
  animations: {
    duration: {
      fast: '150ms',
      normal: '300ms',
      slow: '500ms',
    },
    easing: {
      default: 'cubic-bezier(0.16, 1, 0.3, 1)',
      smooth: 'cubic-bezier(0.4, 0, 0.2, 1)',
      bounce: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
    },
    reducedMotion: false,
  },
  
  accessibility: {
    highContrast: false,
    focusVisible: true,
    reducedTransparency: false,
  },
};

export const highContrastTheme: GlassTheme = {
  id: 'high-contrast',
  name: 'highContrast',
  displayName: 'High Contrast',
  description: 'Maximum contrast and accessibility-focused theme',
  category: 'dark',
  
  colors: {
    background: {
      primary: 'linear-gradient(135deg, #000000 0%, #1a1a1a 100%)',
      secondary: 'linear-gradient(135deg, #1a1a1a 0%, #333333 100%)',
      tertiary: 'linear-gradient(135deg, #333333 0%, #4a4a4a 100%)',
    },
    
    glass: {
      subtle: 'rgba(255, 255, 255, 0.1)',
      default: 'rgba(255, 255, 255, 0.15)',
      strong: 'rgba(255, 255, 255, 0.2)',
      overlay: 'rgba(0, 0, 0, 0.9)',
    },
    
    border: {
      subtle: 'rgba(255, 255, 255, 0.3)',
      default: 'rgba(255, 255, 255, 0.5)',
      strong: 'rgba(255, 255, 255, 0.7)',
      accent: 'rgba(255, 255, 0, 0.8)',
    },
    
    text: {
      primary: 'rgba(255, 255, 255, 1)',
      secondary: 'rgba(255, 255, 255, 0.9)',
      muted: 'rgba(255, 255, 255, 0.7)',
      inverse: 'rgba(0, 0, 0, 1)',
    },
    
    accent: {
      primary: 'rgba(255, 255, 0, 1)',
      secondary: 'rgba(0, 255, 255, 1)',
      success: 'rgba(0, 255, 0, 1)',
      warning: 'rgba(255, 165, 0, 1)',
      error: 'rgba(255, 0, 0, 1)',
      info: 'rgba(0, 191, 255, 1)',
    },
  },
  
  glass: {
    blur: {
      subtle: '4px',
      default: '6px',
      strong: '8px',
      intense: '12px',
    },
    opacity: {
      subtle: 0.9,
      default: 0.95,
      strong: 1,
    },
    shadow: {
      subtle: '0 2px 8px rgba(255, 255, 255, 0.1)',
      default: '0 4px 16px rgba(255, 255, 255, 0.15)',
      strong: '0 8px 32px rgba(255, 255, 255, 0.2)',
      glow: '0 0 16px rgba(255, 255, 0, 0.4)',
    },
  },
  
  animations: {
    duration: {
      fast: '100ms',
      normal: '200ms',
      slow: '300ms',
    },
    easing: {
      default: 'ease-out',
      smooth: 'ease-in-out',
      bounce: 'ease-out',
    },
    reducedMotion: true,
  },
  
  accessibility: {
    highContrast: true,
    focusVisible: true,
    reducedTransparency: true,
  },
};

export const midnightBlueTheme: GlassTheme = {
  id: 'midnight-blue',
  name: 'midnightBlue',
  displayName: 'Midnight Blue',
  description: 'Deep blue theme with cosmic glass effects',
  category: 'dark',
  
  colors: {
    background: {
      primary: 'linear-gradient(135deg, #0c1445 0%, #1e3a8a 100%)',
      secondary: 'linear-gradient(135deg, #1e3a8a 0%, #3730a3 100%)',
      tertiary: 'linear-gradient(135deg, #3730a3 0%, #4338ca 100%)',
    },
    
    glass: {
      subtle: 'rgba(30, 58, 138, 0.15)',
      default: 'rgba(30, 58, 138, 0.25)',
      strong: 'rgba(30, 58, 138, 0.35)',
      overlay: 'rgba(12, 20, 69, 0.85)',
    },
    
    border: {
      subtle: 'rgba(99, 179, 237, 0.15)',
      default: 'rgba(99, 179, 237, 0.25)',
      strong: 'rgba(99, 179, 237, 0.35)',
      accent: 'rgba(168, 85, 247, 0.4)',
    },
    
    text: {
      primary: 'rgba(241, 245, 249, 0.95)',
      secondary: 'rgba(203, 213, 225, 0.8)',
      muted: 'rgba(148, 163, 184, 0.6)',
      inverse: 'rgba(30, 58, 138, 0.95)',
    },
    
    accent: {
      primary: 'rgba(99, 179, 237, 1)',
      secondary: 'rgba(168, 85, 247, 1)',
      success: 'rgba(34, 197, 94, 1)',
      warning: 'rgba(251, 191, 36, 1)',
      error: 'rgba(239, 68, 68, 1)',
      info: 'rgba(14, 165, 233, 1)',
    },
  },
  
  glass: {
    blur: {
      subtle: '10px',
      default: '16px',
      strong: '24px',
      intense: '32px',
    },
    opacity: {
      subtle: 0.7,
      default: 0.85,
      strong: 0.9,
    },
    shadow: {
      subtle: '0 4px 12px rgba(30, 58, 138, 0.2)',
      default: '0 8px 24px rgba(30, 58, 138, 0.3)',
      strong: '0 12px 40px rgba(30, 58, 138, 0.4)',
      glow: '0 0 24px rgba(99, 179, 237, 0.3)',
    },
  },
  
  animations: {
    duration: {
      fast: '150ms',
      normal: '300ms',
      slow: '500ms',
    },
    easing: {
      default: 'cubic-bezier(0.16, 1, 0.3, 1)',
      smooth: 'cubic-bezier(0.4, 0, 0.2, 1)',
      bounce: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
    },
    reducedMotion: false,
  },
  
  accessibility: {
    highContrast: false,
    focusVisible: true,
    reducedTransparency: false,
  },
};

export const forestGreenTheme: GlassTheme = {
  id: 'forest-green',
  name: 'forestGreen',
  displayName: 'Forest Green',
  description: 'Natural green theme with organic glass effects',
  category: 'dark',
  
  colors: {
    background: {
      primary: 'linear-gradient(135deg, #064e3b 0%, #166534 100%)',
      secondary: 'linear-gradient(135deg, #166534 0%, #22c55e 15%, #166534 100%)',
      tertiary: 'linear-gradient(135deg, #22c55e 0%, #16a34a 100%)',
    },
    
    glass: {
      subtle: 'rgba(34, 197, 94, 0.1)',
      default: 'rgba(34, 197, 94, 0.15)',
      strong: 'rgba(34, 197, 94, 0.25)',
      overlay: 'rgba(6, 78, 59, 0.85)',
    },
    
    border: {
      subtle: 'rgba(74, 222, 128, 0.15)',
      default: 'rgba(74, 222, 128, 0.25)',
      strong: 'rgba(74, 222, 128, 0.35)',
      accent: 'rgba(34, 197, 94, 0.4)',
    },
    
    text: {
      primary: 'rgba(236, 253, 245, 0.95)',
      secondary: 'rgba(187, 247, 208, 0.8)',
      muted: 'rgba(134, 239, 172, 0.6)',
      inverse: 'rgba(6, 78, 59, 0.95)',
    },
    
    accent: {
      primary: 'rgba(74, 222, 128, 1)',
      secondary: 'rgba(34, 197, 94, 1)',
      success: 'rgba(74, 222, 128, 1)',
      warning: 'rgba(251, 191, 36, 1)',
      error: 'rgba(239, 68, 68, 1)',
      info: 'rgba(14, 165, 233, 1)',
    },
  },
  
  glass: {
    blur: {
      subtle: '12px',
      default: '18px',
      strong: '24px',
      intense: '36px',
    },
    opacity: {
      subtle: 0.75,
      default: 0.85,
      strong: 0.92,
    },
    shadow: {
      subtle: '0 4px 12px rgba(6, 78, 59, 0.2)',
      default: '0 8px 24px rgba(6, 78, 59, 0.3)',
      strong: '0 12px 40px rgba(6, 78, 59, 0.4)',
      glow: '0 0 20px rgba(74, 222, 128, 0.25)',
    },
  },
  
  animations: {
    duration: {
      fast: '150ms',
      normal: '300ms',
      slow: '500ms',
    },
    easing: {
      default: 'cubic-bezier(0.16, 1, 0.3, 1)',
      smooth: 'cubic-bezier(0.4, 0, 0.2, 1)',
      bounce: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
    },
    reducedMotion: false,
  },
  
  accessibility: {
    highContrast: false,
    focusVisible: true,
    reducedTransparency: false,
  },
};

export const defaultThemes: GlassTheme[] = [
  lightGlassTheme,
  darkGlassTheme,
  highContrastTheme,
  midnightBlueTheme,
  forestGreenTheme,
];

export const getThemeById = (id: string): GlassTheme | undefined => {
  return defaultThemes.find(theme => theme.id === id);
};

export const getThemesByCategory = (category: 'light' | 'dark' | 'custom'): GlassTheme[] => {
  return defaultThemes.filter(theme => theme.category === category);
};