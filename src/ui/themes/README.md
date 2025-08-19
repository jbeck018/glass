# MindStream Glass Theme System

A comprehensive theming system for MindStream Glass with multiple built-in themes, custom theme creation, and smooth transition animations.

## Features

- 🎨 **Multiple Built-in Themes**: Light Glass, Dark Glass, High Contrast, Midnight Blue, Forest Green
- 🛠️ **Custom Theme Creator**: Visual theme builder with real-time preview
- 🔄 **Smooth Transitions**: Animated theme switching with customizable duration
- 💾 **Persistent Settings**: Automatic theme persistence to user settings
- ♿ **Accessibility Support**: High contrast mode, reduced motion, and transparency options
- 🎯 **System Theme Detection**: Automatic light/dark mode following system preferences
- 📱 **Responsive Design**: Works seamlessly across all device sizes

## Quick Start

### 1. Setup Theme Provider

Wrap your app with the `ThemeProvider`:

```tsx
import React from 'react';
import { ThemeProvider } from '@/ui/themes';

function App() {
  return (
    <ThemeProvider 
      defaultThemeId="light-glass"
      enableSystemTheme={true}
      transitionDuration={300}
    >
      <YourAppContent />
    </ThemeProvider>
  );
}
```

### 2. Use Themes in Components

```tsx
import { useTheme, useCurrentTheme } from '@/ui/themes';

function MyComponent() {
  const { currentTheme, setTheme } = useTheme();
  
  return (
    <div className="glass-card-enhanced">
      <h1 className="glass-text-primary">
        Current theme: {currentTheme.displayName}
      </h1>
      <button 
        onClick={() => setTheme('dark-glass')}
        className="glass-button-enhanced"
      >
        Switch to Dark
      </button>
    </div>
  );
}
```

### 3. Add Theme Switcher UI

```tsx
import { ThemeSwitcher } from '@/ui/themes';

function Header() {
  return (
    <header className="glass-bg glass-border">
      <div className="flex justify-between items-center p-4">
        <h1>MindStream Glass</h1>
        <ThemeSwitcher variant="dropdown" showLabels={true} />
      </div>
    </header>
  );
}
```

## Available Components

### ThemeSwitcher

Choose between different display variants:

```tsx
// Dropdown (default)
<ThemeSwitcher variant="dropdown" showCategories={true} />

// Grid layout
<ThemeSwitcher variant="grid" showLabels={true} />

// Compact button
<ThemeSwitcher variant="compact" />
```

### ThemeBuilder

Create custom themes with a visual builder:

```tsx
import { ThemeBuilder } from '@/ui/themes';

function CustomThemePage() {
  return (
    <ThemeBuilder 
      onSave={(theme) => console.log('Theme saved:', theme)}
      onCancel={() => history.back()}
    />
  );
}
```

### ThemeSettings

Complete theme management interface:

```tsx
import { ThemeSettings } from '@/ui/themes';

function SettingsPage() {
  return (
    <ThemeSettings showAdvanced={true} />
  );
}
```

## Built-in Themes

### Light Glass (Default)
- Bright, translucent design
- Optimal for well-lit environments
- High readability with subtle glass effects

### Dark Glass
- Dark theme with enhanced glass effects
- Perfect for low-light environments
- Reduced eye strain for extended use

### High Contrast
- Maximum accessibility compliance
- Enhanced text contrast
- Reduced transparency for clarity

### Midnight Blue
- Deep blue cosmic theme
- Elegant glass effects with blue accents
- Professional appearance

### Forest Green
- Natural green theme
- Organic glass effects
- Calming, nature-inspired design

## Custom Theme Creation

### Using the Theme Builder

1. Navigate to the Theme Builder
2. Select a base theme to start from
3. Customize colors, glass effects, and animations
4. Preview changes in real-time
5. Save your custom theme

### Programmatic Theme Creation

```tsx
import { useTheme, createThemeVariant } from '@/ui/themes';

function createMyTheme() {
  const { createCustomTheme } = useTheme();
  
  const myTheme = createThemeVariant(lightGlassTheme, {
    name: 'my-purple-theme',
    displayName: 'Purple Glass',
    description: 'A custom purple-themed variant',
    colors: {
      accent: {
        primary: 'rgba(147, 51, 234, 1)',
        secondary: 'rgba(196, 130, 255, 1)',
      }
    }
  });
  
  createCustomTheme(myTheme);
}
```

## CSS Custom Properties

The theme system uses CSS custom properties for dynamic theming:

```css
/* Background colors */
--glass-bg-primary
--glass-bg-secondary
--glass-bg-tertiary

/* Glass effects */
--glass-subtle
--glass-default
--glass-strong
--glass-overlay

/* Borders */
--glass-border-subtle
--glass-border-default
--glass-border-strong
--glass-border-accent

/* Text colors */
--glass-text-primary
--glass-text-secondary
--glass-text-muted
--glass-text-inverse

/* Accent colors */
--glass-accent-primary
--glass-accent-secondary
--glass-accent-success
--glass-accent-warning
--glass-accent-error
--glass-accent-info

/* Glass blur effects */
--glass-blur-subtle: 8px
--glass-blur-default: 12px
--glass-blur-strong: 16px
--glass-blur-intense: 24px

/* Shadows */
--glass-shadow-subtle
--glass-shadow-default
--glass-shadow-strong
--glass-shadow-glow

/* Animation settings */
--glass-duration-fast: 150ms
--glass-duration-normal: 300ms
--glass-duration-slow: 500ms

--glass-easing-default
--glass-easing-smooth
--glass-easing-bounce
```

## CSS Classes

### Background Classes
- `.glass-bg` - Default glass background
- `.glass-bg-subtle` - Subtle glass background
- `.glass-bg-strong` - Strong glass background

### Border Classes
- `.glass-border` - Default glass border
- `.glass-border-subtle` - Subtle glass border
- `.glass-border-strong` - Strong glass border

### Text Classes
- `.glass-text-primary` - Primary text color
- `.glass-text-secondary` - Secondary text color
- `.glass-text-muted` - Muted text color

### Component Classes
- `.glass-card-enhanced` - Enhanced card with hover effects
- `.glass-button-enhanced` - Enhanced button with animations
- `.glass-input-enhanced` - Enhanced input with focus effects

## Accessibility Features

### High Contrast Mode
Automatically detected and applied based on system preferences:

```tsx
const { currentTheme } = useTheme();
const isHighContrast = currentTheme.accessibility.highContrast;
```

### Reduced Motion
Respects user's motion preferences:

```css
@media (prefers-reduced-motion: reduce) {
  :root {
    --theme-transition-duration: 0ms;
  }
}
```

### Reduced Transparency
Automatically adjusts glass effects for users who prefer reduced transparency.

## Import/Export Themes

### Export Theme

```tsx
import { useTheme } from '@/ui/themes';

function exportCurrentTheme() {
  const { exportTheme, currentTheme } = useTheme();
  const themeData = exportTheme(currentTheme.id);
  
  // Download as JSON file
  const blob = new Blob([themeData], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${currentTheme.name}-theme.json`;
  a.click();
}
```

### Import Theme

```tsx
import { useTheme } from '@/ui/themes';

function importTheme(themeJsonString: string) {
  const { importTheme } = useTheme();
  
  try {
    await importTheme(themeJsonString);
    console.log('Theme imported successfully!');
  } catch (error) {
    console.error('Failed to import theme:', error);
  }
}
```

## Advanced Usage

### Custom Hooks

```tsx
// Get only theme actions (optimized)
import { useThemeActions } from '@/ui/themes';

function ThemeSwitchButton() {
  const { setTheme, isTransitioning } = useThemeActions();
  
  return (
    <button 
      onClick={() => setTheme('dark-glass')}
      disabled={isTransitioning}
    >
      Switch Theme
    </button>
  );
}

// Get only custom themes
import { useCustomThemes } from '@/ui/themes';

function CustomThemeManager() {
  const { customThemes, deleteCustomTheme } = useCustomThemes();
  
  return (
    <div>
      {customThemes.map(theme => (
        <div key={theme.id}>
          <span>{theme.displayName}</span>
          <button onClick={() => deleteCustomTheme(theme.id)}>
            Delete
          </button>
        </div>
      ))}
    </div>
  );
}
```

### Theme System Integration

```tsx
// Full theme system with helpers
import { useThemeSystem } from '@/ui/themes';

function MyComponent() {
  const {
    currentTheme,
    setTheme,
    isLightTheme,
    isDarkTheme,
    hasCustomThemes,
    totalThemes
  } = useThemeSystem();
  
  return (
    <div>
      <p>Current: {currentTheme.displayName}</p>
      <p>Is Light: {isLightTheme ? 'Yes' : 'No'}</p>
      <p>Total Themes: {totalThemes}</p>
    </div>
  );
}
```

## Performance Considerations

1. **CSS Custom Properties**: All theme changes use CSS custom properties for optimal performance
2. **Transition Optimization**: Smooth transitions without layout recalculation
3. **Reduced Motion**: Automatically disables animations when user prefers reduced motion
4. **Efficient Updates**: Context optimization prevents unnecessary re-renders

## Browser Support

- Chrome/Edge 88+
- Firefox 72+
- Safari 14+
- Full CSS custom properties support required
- Backdrop-filter support recommended for optimal glass effects

## Migration Guide

If you're upgrading from the legacy glass system:

1. Replace hardcoded glass classes with theme-aware versions
2. Wrap your app with `ThemeProvider`
3. Update CSS custom properties
4. Test with different themes

The theme system is fully backward compatible with existing glass components.