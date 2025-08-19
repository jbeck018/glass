import React, { useState, useRef, useEffect } from 'react';
import { useTheme } from './ThemeProvider';
import { GlassTheme } from './types';
import { cn } from '../lib/utils';
import { EnhancedButton } from '../components/EnhancedButton';
import { EnhancedCard } from '../components/EnhancedCard';

interface ThemeSwitcherProps {
  variant?: 'dropdown' | 'grid' | 'compact';
  showLabels?: boolean;
  showCategories?: boolean;
  className?: string;
}

export const ThemeSwitcher: React.FC<ThemeSwitcherProps> = ({
  variant = 'dropdown',
  showLabels = true,
  showCategories = true,
  className,
}) => {
  const { currentTheme, configuration, setTheme, isTransitioning } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const allThemes = [...configuration.availableThemes, ...configuration.customThemes];
  
  const categorizedThemes = {
    light: allThemes.filter(theme => theme.category === 'light'),
    dark: allThemes.filter(theme => theme.category === 'dark'),
    custom: allThemes.filter(theme => theme.category === 'custom'),
  };

  const handleThemeSelect = (themeId: string) => {
    setTheme(themeId);
    if (variant === 'dropdown') {
      setIsOpen(false);
    }
  };

  // Theme preview component
  const ThemePreview: React.FC<{ theme: GlassTheme; isActive: boolean }> = ({ theme, isActive }) => (
    <div
      className={cn(
        "relative group cursor-pointer transition-all duration-200",
        isActive && "ring-2 ring-blue-400/50"
      )}
      onClick={() => handleThemeSelect(theme.id)}
    >
      <div className={cn(
        "p-3 rounded-lg border transition-all duration-200",
        isActive 
          ? "glass-bg-strong glass-border-strong" 
          : "glass-bg glass-border hover:glass-bg-strong"
      )}>
        {/* Theme color preview */}
        <div className="flex gap-1 mb-2">
          <div 
            className="w-4 h-4 rounded-full border border-white/20"
            style={{ 
              background: theme.colors.glass.default,
              backdropFilter: `blur(${theme.glass.blur.default})`,
            }}
          />
          <div 
            className="w-4 h-4 rounded-full border border-white/20"
            style={{ background: theme.colors.accent.primary }}
          />
          <div 
            className="w-4 h-4 rounded-full border border-white/20"
            style={{ background: theme.colors.accent.secondary }}
          />
        </div>
        
        {showLabels && (
          <div>
            <h4 className="text-xs font-medium glass-text-primary truncate">
              {theme.displayName}
            </h4>
            <p className="text-xs glass-text-muted truncate">
              {theme.description}
            </p>
          </div>
        )}
        
        {/* Active indicator */}
        {isActive && (
          <div className="absolute top-1 right-1">
            <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse" />
          </div>
        )}
        
        {/* Loading indicator */}
        {isTransitioning && isActive && (
          <div className="absolute inset-0 glass-bg rounded-lg flex items-center justify-center">
            <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
          </div>
        )}
      </div>
    </div>
  );

  // Compact variant (single button)
  if (variant === 'compact') {
    return (
      <div className={cn("relative", className)} ref={dropdownRef}>
        <EnhancedButton
          variant="outline"
          size="sm"
          onClick={() => setIsOpen(!isOpen)}
          disabled={isTransitioning}
          className="gap-2"
        >
          <div className="flex gap-1">
            <div 
              className="w-3 h-3 rounded-full border border-white/30"
              style={{ background: currentTheme.colors.accent.primary }}
            />
          </div>
          {showLabels && currentTheme.displayName}
          <svg 
            className={cn("w-4 h-4 transition-transform", isOpen && "rotate-180")} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </EnhancedButton>

        {isOpen && (
          <div className="absolute top-full left-0 mt-2 z-50 w-64">
            <EnhancedCard className="p-2 max-h-80 overflow-y-auto">
              <div className="grid grid-cols-2 gap-2">
                {allThemes.map(theme => (
                  <ThemePreview
                    key={theme.id}
                    theme={theme}
                    isActive={theme.id === currentTheme.id}
                  />
                ))}
              </div>
            </EnhancedCard>
          </div>
        )}
      </div>
    );
  }

  // Grid variant
  if (variant === 'grid') {
    return (
      <div className={cn("space-y-4", className)}>
        {showCategories ? (
          Object.entries(categorizedThemes).map(([category, themes]) => (
            themes.length > 0 && (
              <div key={category}>
                <h3 className="text-sm font-medium glass-text-secondary mb-2 capitalize">
                  {category} Themes
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                  {themes.map(theme => (
                    <ThemePreview
                      key={theme.id}
                      theme={theme}
                      isActive={theme.id === currentTheme.id}
                    />
                  ))}
                </div>
              </div>
            )
          ))
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {allThemes.map(theme => (
              <ThemePreview
                key={theme.id}
                theme={theme}
                isActive={theme.id === currentTheme.id}
              />
            ))}
          </div>
        )}
      </div>
    );
  }

  // Dropdown variant (default)
  return (
    <div className={cn("relative", className)} ref={dropdownRef}>
      <EnhancedButton
        variant="outline"
        onClick={() => setIsOpen(!isOpen)}
        disabled={isTransitioning}
        className="w-full justify-between gap-2"
      >
        <div className="flex items-center gap-2">
          <div className="flex gap-1">
            <div 
              className="w-3 h-3 rounded-full border border-white/30"
              style={{ background: currentTheme.colors.accent.primary }}
            />
            <div 
              className="w-3 h-3 rounded-full border border-white/30"
              style={{ background: currentTheme.colors.glass.default }}
            />
          </div>
          <span>{currentTheme.displayName}</span>
        </div>
        <svg 
          className={cn("w-4 h-4 transition-transform", isOpen && "rotate-180")} 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </EnhancedButton>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 z-50">
          <EnhancedCard className="p-2 max-h-80 overflow-y-auto">
            {showCategories ? (
              Object.entries(categorizedThemes).map(([category, themes]) => (
                themes.length > 0 && (
                  <div key={category} className="mb-4 last:mb-0">
                    <h4 className="text-xs font-medium glass-text-muted uppercase tracking-wide mb-2 px-2">
                      {category} Themes
                    </h4>
                    <div className="space-y-1">
                      {themes.map(theme => (
                        <button
                          key={theme.id}
                          onClick={() => handleThemeSelect(theme.id)}
                          className={cn(
                            "w-full flex items-center gap-3 p-2 rounded-md transition-all duration-150",
                            "hover:glass-bg-subtle",
                            theme.id === currentTheme.id && "glass-bg glass-border"
                          )}
                        >
                          <div className="flex gap-1">
                            <div 
                              className="w-3 h-3 rounded-full border border-white/30"
                              style={{ background: theme.colors.accent.primary }}
                            />
                            <div 
                              className="w-3 h-3 rounded-full border border-white/30"
                              style={{ background: theme.colors.glass.default }}
                            />
                          </div>
                          <div className="flex-1 text-left">
                            <div className="text-sm font-medium glass-text-primary">
                              {theme.displayName}
                            </div>
                            <div className="text-xs glass-text-muted">
                              {theme.description}
                            </div>
                          </div>
                          {theme.id === currentTheme.id && (
                            <svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 20 20">
                              <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                            </svg>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )
              ))
            ) : (
              <div className="space-y-1">
                {allThemes.map(theme => (
                  <button
                    key={theme.id}
                    onClick={() => handleThemeSelect(theme.id)}
                    className={cn(
                      "w-full flex items-center gap-3 p-2 rounded-md transition-all duration-150",
                      "hover:glass-bg-subtle",
                      theme.id === currentTheme.id && "glass-bg glass-border"
                    )}
                  >
                    <div className="flex gap-1">
                      <div 
                        className="w-3 h-3 rounded-full border border-white/30"
                        style={{ background: theme.colors.accent.primary }}
                      />
                      <div 
                        className="w-3 h-3 rounded-full border border-white/30"
                        style={{ background: theme.colors.glass.default }}
                      />
                    </div>
                    <div className="flex-1 text-left">
                      <div className="text-sm font-medium glass-text-primary">
                        {theme.displayName}
                      </div>
                      <div className="text-xs glass-text-muted">
                        {theme.description}
                      </div>
                    </div>
                    {theme.id === currentTheme.id && (
                      <svg className="w-4 h-4 text-blue-400" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z" clipRule="evenodd" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            )}
          </EnhancedCard>
        </div>
      )}
    </div>
  );
};

export default ThemeSwitcher;