# MindStream Glass Theme System - Usage Examples

## Basic Setup

### 1. App-level Setup

```tsx
// App.tsx
import React from 'react';
import { ThemeProvider } from './ui/themes';

function App() {
  return (
    <ThemeProvider 
      defaultThemeId="light-glass"
      enableSystemTheme={true}
      transitionDuration={300}
      storageKey="mindstream-theme"
    >
      <div className="min-h-screen bg-glass-primary">
        <Header />
        <MainContent />
        <Footer />
      </div>
    </ThemeProvider>
  );
}

export default App;
```

### 2. CSS Import

Add to your main CSS file:

```css
/* globals.css */
@import './ui/themes/theme-transitions.css';

/* Your existing styles... */
```

## Component Examples

### Header with Theme Switcher

```tsx
// components/Header.tsx
import React from 'react';
import { ThemeSwitcher, useTheme } from '../ui/themes';

export const Header: React.FC = () => {
  const { currentTheme } = useTheme();
  
  return (
    <header className="glass-bg glass-border-strong shadow-lg">
      <div className="container mx-auto px-4 py-3">
        <div className="flex justify-between items-center">
          <h1 className="text-2xl font-bold glass-text-primary">
            MindStream Glass
          </h1>
          
          <div className="flex items-center gap-4">
            <span className="text-sm glass-text-muted">
              Theme: {currentTheme.displayName}
            </span>
            <ThemeSwitcher variant="compact" showLabels={false} />
          </div>
        </div>
      </div>
    </header>
  );
};
```

### Settings Page with Full Theme Management

```tsx
// pages/SettingsPage.tsx
import React from 'react';
import { ThemeSettings } from '../ui/themes';

export const SettingsPage: React.FC = () => {
  return (
    <div className="container mx-auto px-4 py-8">
      <ThemeSettings showAdvanced={true} />
    </div>
  );
};
```

### Custom Theme Creation

```tsx
// components/CustomThemeCreator.tsx
import React, { useState } from 'react';
import { ThemeBuilder, useTheme } from '../ui/themes';

export const CustomThemeCreator: React.FC = () => {
  const { createCustomTheme, setTheme } = useTheme();
  const [isBuilderOpen, setIsBuilderOpen] = useState(false);

  const handleThemeSave = (theme: any) => {
    const themeId = createCustomTheme(theme);
    setTheme(themeId);
    setIsBuilderOpen(false);
  };

  if (isBuilderOpen) {
    return (
      <ThemeBuilder
        onSave={handleThemeSave}
        onCancel={() => setIsBuilderOpen(false)}
      />
    );
  }

  return (
    <div className="glass-card-enhanced p-6">
      <h3 className="text-lg font-semibold glass-text-primary mb-4">
        Create Custom Theme
      </h3>
      <p className="glass-text-muted mb-4">
        Design your own unique theme with our visual theme builder.
      </p>
      <button
        onClick={() => setIsBuilderOpen(true)}
        className="glass-button-enhanced"
      >
        Open Theme Builder
      </button>
    </div>
  );
};
```

## Advanced Usage

### Theme-aware Components

```tsx
// components/GlassCard.tsx
import React from 'react';
import { useCurrentTheme } from '../ui/themes';

interface GlassCardProps {
  children: React.ReactNode;
  variant?: 'subtle' | 'default' | 'strong';
}

export const GlassCard: React.FC<GlassCardProps> = ({ 
  children, 
  variant = 'default' 
}) => {
  const theme = useCurrentTheme();
  
  const bgColor = theme.colors.glass[variant];
  const borderColor = theme.colors.border[variant];
  const blur = theme.glass.blur[variant];
  
  return (
    <div
      className="rounded-lg p-6 transition-all duration-300"
      style={{
        background: bgColor,
        borderColor,
        backdropFilter: `blur(${blur})`,
        border: '1px solid',
      }}
    >
      {children}
    </div>
  );
};
```

### System Theme Detection

```tsx
// hooks/useSystemTheme.ts
import { useEffect } from 'react';
import { useTheme, getSystemTheme } from '../ui/themes';

export const useSystemTheme = () => {
  const { setTheme, configuration } = useTheme();
  
  useEffect(() => {
    if (!configuration.preferences.autoDetectSystemTheme) return;
    
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    
    const handleChange = () => {
      const systemTheme = getSystemTheme();
      const targetTheme = systemTheme === 'dark' ? 'dark-glass' : 'light-glass';
      setTheme(targetTheme);
    };
    
    // Initial check
    handleChange();
    
    // Listen for changes
    mediaQuery.addEventListener('change', handleChange);
    
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, [setTheme, configuration.preferences.autoDetectSystemTheme]);
};
```

### Custom Theme Variants

```tsx
// utils/createVariants.ts
import { createThemeVariant, lightGlassTheme } from '../ui/themes';

export const createCompanyTheme = () => {
  return createThemeVariant(lightGlassTheme, {
    name: 'company-theme',
    displayName: 'Company Brand',
    description: 'Branded theme matching company colors',
    colors: {
      accent: {
        primary: '#FF6B35', // Company orange
        secondary: '#004E89', // Company blue
        success: '#2E7D32',
        warning: '#F57C00',
        error: '#D32F2F',
        info: '#1976D2',
      },
      glass: {
        subtle: 'rgba(255, 107, 53, 0.08)',
        default: 'rgba(255, 107, 53, 0.12)',
        strong: 'rgba(255, 107, 53, 0.16)',
        overlay: 'rgba(0, 78, 137, 0.85)',
      }
    }
  });
};
```

### Performance Optimization

```tsx
// components/OptimizedThemeConsumer.tsx
import React, { memo } from 'react';
import { useThemeActions } from '../ui/themes'; // Only gets theme actions

const ThemeToggle = memo(() => {
  const { setTheme, isTransitioning } = useThemeActions();
  
  const toggleTheme = () => {
    // Toggle between light and dark
    setTheme(currentId => 
      currentId === 'light-glass' ? 'dark-glass' : 'light-glass'
    );
  };
  
  return (
    <button 
      onClick={toggleTheme}
      disabled={isTransitioning}
      className="glass-button-enhanced"
    >
      {isTransitioning ? 'Switching...' : 'Toggle Theme'}
    </button>
  );
});
```

## Testing Examples

### Jest Tests

```tsx
// __tests__/themes.test.tsx
import { render, screen } from '@testing-library/react';
import { ThemeProvider } from '../ui/themes';

const TestComponent = () => (
  <div className="glass-text-primary">Test Content</div>
);

describe('Theme System', () => {
  it('provides theme context', () => {
    render(
      <ThemeProvider defaultThemeId="light-glass">
        <TestComponent />
      </ThemeProvider>
    );
    
    expect(screen.getByText('Test Content')).toBeInTheDocument();
  });
  
  it('applies theme classes', () => {
    const { container } = render(
      <ThemeProvider defaultThemeId="dark-glass">
        <div className="glass-bg">Dark theme content</div>
      </ThemeProvider>
    );
    
    const element = container.querySelector('.glass-bg');
    expect(element).toHaveClass('glass-bg');
  });
});
```

### Cypress E2E Tests

```tsx
// cypress/integration/themes.spec.ts
describe('Theme System', () => {
  beforeEach(() => {
    cy.visit('/');
  });
  
  it('switches themes', () => {
    // Open theme switcher
    cy.get('[data-testid="theme-switcher"]').click();
    
    // Select dark theme
    cy.get('[data-theme-id="dark-glass"]').click();
    
    // Verify theme change
    cy.get('[data-theme="dark-glass"]').should('exist');
  });
  
  it('persists theme selection', () => {
    // Switch to dark theme
    cy.get('[data-testid="theme-switcher"]').click();
    cy.get('[data-theme-id="dark-glass"]').click();
    
    // Reload page
    cy.reload();
    
    // Verify theme persisted
    cy.get('[data-theme="dark-glass"]').should('exist');
  });
});
```

## CSS Custom Properties Usage

```css
/* Custom component using theme variables */
.my-custom-component {
  background: var(--glass-default);
  border: 1px solid var(--glass-border-default);
  color: var(--glass-text-primary);
  backdrop-filter: blur(var(--glass-blur-default));
  transition-duration: var(--theme-transition-duration);
  transition-timing-function: var(--theme-transition-easing);
}

.my-custom-component:hover {
  background: var(--glass-strong);
  border-color: var(--glass-border-strong);
  box-shadow: var(--glass-shadow-glow);
}

/* Accent color variations */
.accent-button {
  background: var(--glass-accent-primary);
  color: var(--glass-text-inverse);
}

.success-indicator {
  background: var(--glass-accent-success);
}

.error-message {
  color: var(--glass-accent-error);
  border-color: var(--glass-accent-error);
}
```

## Accessibility Considerations

```tsx
// components/AccessibleThemeControls.tsx
import React from 'react';
import { useTheme, prefersReducedMotion, prefersHighContrast } from '../ui/themes';

export const AccessibleThemeControls: React.FC = () => {
  const { setTheme, currentTheme } = useTheme();
  
  const reducedMotion = prefersReducedMotion();
  const highContrast = prefersHighContrast();
  
  const handleAccessibilityTheme = () => {
    if (highContrast || reducedMotion) {
      setTheme('high-contrast');
    }
  };
  
  return (
    <div className="space-y-4">
      <button
        onClick={handleAccessibilityTheme}
        className="glass-button-enhanced"
        aria-label="Switch to high contrast theme"
      >
        High Contrast Mode
      </button>
      
      <div className="text-sm glass-text-muted">
        <p>Current preferences:</p>
        <ul>
          <li>Reduced Motion: {reducedMotion ? 'Yes' : 'No'}</li>
          <li>High Contrast: {highContrast ? 'Yes' : 'No'}</li>
          <li>Current Theme: {currentTheme.displayName}</li>
        </ul>
      </div>
    </div>
  );
};
```

This comprehensive theme system provides everything needed for a robust, accessible, and user-friendly theming experience in MindStream Glass!