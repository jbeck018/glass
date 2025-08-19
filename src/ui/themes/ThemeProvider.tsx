import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import { GlassTheme, ThemeContextValue, ThemeConfiguration, UserPreferences } from './types';
import { defaultThemes, lightGlassTheme } from './presets';
import { applyThemeToDOM, getSystemTheme, saveThemeToStorage, loadThemeFromStorage } from './utils';

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

interface ThemeProviderProps {
  children: React.ReactNode;
  defaultThemeId?: string;
  enableSystemTheme?: boolean;
  transitionDuration?: number;
  storageKey?: string;
}

export const ThemeProvider: React.FC<ThemeProviderProps> = ({
  children,
  defaultThemeId = 'light-glass',
  enableSystemTheme = true,
  transitionDuration = 300,
  storageKey = 'mindstream-theme',
}) => {
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [customThemes, setCustomThemes] = useState<GlassTheme[]>([]);
  
  // Initialize configuration
  const [configuration, setConfiguration] = useState<ThemeConfiguration>(() => {
    const savedConfig = loadThemeFromStorage(storageKey);
    return {
      currentTheme: savedConfig?.currentTheme || defaultThemeId,
      availableThemes: defaultThemes,
      customThemes: savedConfig?.customThemes || [],
      preferences: {
        autoDetectSystemTheme: enableSystemTheme,
        transitionDuration,
        persistSelection: true,
        applyToSystem: false,
        ...savedConfig?.preferences,
      },
    };
  });

  // Get current theme object
  const currentTheme = useMemo(() => {
    const allThemes = [...defaultThemes, ...customThemes];
    return allThemes.find(theme => theme.id === configuration.currentTheme) || lightGlassTheme;
  }, [configuration.currentTheme, customThemes]);

  // Apply theme to DOM
  useEffect(() => {
    applyThemeToDOM(currentTheme, transitionDuration);
  }, [currentTheme, transitionDuration]);

  // System theme detection
  useEffect(() => {
    if (!configuration.preferences.autoDetectSystemTheme) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    
    const handleSystemThemeChange = (e: MediaQueryListEvent) => {
      const systemTheme = getSystemTheme();
      const targetTheme = systemTheme === 'dark' ? 'dark-glass' : 'light-glass';
      
      if (configuration.currentTheme !== targetTheme) {
        setTheme(targetTheme);
      }
    };

    mediaQuery.addEventListener('change', handleSystemThemeChange);
    
    // Initial system theme detection
    if (configuration.currentTheme === defaultThemeId) {
      const systemTheme = getSystemTheme();
      const targetTheme = systemTheme === 'dark' ? 'dark-glass' : 'light-glass';
      if (targetTheme !== defaultThemeId) {
        setTheme(targetTheme);
      }
    }

    return () => {
      mediaQuery.removeEventListener('change', handleSystemThemeChange);
    };
  }, [configuration.preferences.autoDetectSystemTheme, configuration.currentTheme, defaultThemeId]);

  // Save configuration changes
  useEffect(() => {
    if (configuration.preferences.persistSelection) {
      saveThemeToStorage(storageKey, configuration);
    }
  }, [configuration, storageKey]);

  // Theme switching with transition
  const setTheme = useCallback(async (themeId: string) => {
    if (themeId === configuration.currentTheme || isTransitioning) return;

    setIsTransitioning(true);
    
    try {
      const newConfiguration = {
        ...configuration,
        currentTheme: themeId,
      };
      
      setConfiguration(newConfiguration);
      
      // Wait for transition to complete
      await new Promise(resolve => setTimeout(resolve, transitionDuration));
    } finally {
      setIsTransitioning(false);
    }
  }, [configuration, isTransitioning, transitionDuration]);

  // Custom theme management
  const createCustomTheme = useCallback((theme: Omit<GlassTheme, 'id'>) => {
    const id = `custom-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
    const newTheme: GlassTheme = {
      ...theme,
      id,
      category: 'custom',
    };

    const updatedCustomThemes = [...customThemes, newTheme];
    setCustomThemes(updatedCustomThemes);
    
    setConfiguration(prev => ({
      ...prev,
      customThemes: updatedCustomThemes,
    }));

    return id;
  }, [customThemes]);

  const updateCustomTheme = useCallback((themeId: string, updates: Partial<GlassTheme>) => {
    const updatedCustomThemes = customThemes.map(theme =>
      theme.id === themeId ? { ...theme, ...updates } : theme
    );
    
    setCustomThemes(updatedCustomThemes);
    setConfiguration(prev => ({
      ...prev,
      customThemes: updatedCustomThemes,
    }));
  }, [customThemes]);

  const deleteCustomTheme = useCallback((themeId: string) => {
    const updatedCustomThemes = customThemes.filter(theme => theme.id !== themeId);
    setCustomThemes(updatedCustomThemes);
    
    // Switch to default theme if current theme is being deleted
    if (configuration.currentTheme === themeId) {
      setTheme(defaultThemeId);
    }
    
    setConfiguration(prev => ({
      ...prev,
      customThemes: updatedCustomThemes,
    }));
  }, [customThemes, configuration.currentTheme, defaultThemeId, setTheme]);

  const resetToDefault = useCallback(() => {
    setTheme(defaultThemeId);
  }, [defaultThemeId, setTheme]);

  const exportTheme = useCallback((themeId: string): string => {
    const allThemes = [...defaultThemes, ...customThemes];
    const theme = allThemes.find(t => t.id === themeId);
    
    if (!theme) {
      throw new Error(`Theme with id "${themeId}" not found`);
    }

    return JSON.stringify({
      ...theme,
      exportedAt: new Date().toISOString(),
      version: '1.0.0',
    }, null, 2);
  }, [customThemes]);

  const importTheme = useCallback(async (themeData: string): Promise<void> => {
    try {
      const parsedTheme = JSON.parse(themeData);
      
      // Validate theme structure
      if (!parsedTheme.name || !parsedTheme.colors || !parsedTheme.glass) {
        throw new Error('Invalid theme format');
      }

      // Remove version metadata for import
      const { exportedAt, version, ...cleanTheme } = parsedTheme;
      
      createCustomTheme({
        ...cleanTheme,
        name: `${cleanTheme.name}-imported`,
        displayName: `${cleanTheme.displayName} (Imported)`,
      });
    } catch (error) {
      throw new Error(`Failed to import theme: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }, [createCustomTheme]);

  const contextValue: ThemeContextValue = useMemo(() => ({
    currentTheme,
    configuration,
    setTheme,
    createCustomTheme,
    updateCustomTheme,
    deleteCustomTheme,
    resetToDefault,
    exportTheme,
    importTheme,
    isTransitioning,
  }), [
    currentTheme,
    configuration,
    setTheme,
    createCustomTheme,
    updateCustomTheme,
    deleteCustomTheme,
    resetToDefault,
    exportTheme,
    importTheme,
    isTransitioning,
  ]);

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextValue => {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};

// Hook for accessing only the current theme (optimized)
export const useCurrentTheme = (): GlassTheme => {
  const { currentTheme } = useTheme();
  return currentTheme;
};

// Hook for theme switching without full context
export const useThemeActions = () => {
  const { setTheme, resetToDefault, isTransitioning } = useTheme();
  return { setTheme, resetToDefault, isTransitioning };
};

// Hook for custom theme management
export const useCustomThemes = () => {
  const { 
    configuration, 
    createCustomTheme, 
    updateCustomTheme, 
    deleteCustomTheme,
    exportTheme,
    importTheme 
  } = useTheme();
  
  return {
    customThemes: configuration.customThemes,
    createCustomTheme,
    updateCustomTheme,
    deleteCustomTheme,
    exportTheme,
    importTheme,
  };
};