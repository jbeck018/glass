import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { GlassTheme, ThemeBuilderState } from './types';
import { defaultThemes } from './presets';
import { useTheme } from './ThemeProvider';
import { cn } from '../lib/utils';
import { EnhancedCard } from '../components/EnhancedCard';
import { EnhancedButton } from '../components/EnhancedButton';
import { EnhancedInput } from '../components/EnhancedInput';

interface ThemeBuilderProps {
  onSave?: (theme: GlassTheme) => void;
  onCancel?: () => void;
  initialTheme?: GlassTheme;
  className?: string;
}

export const ThemeBuilder: React.FC<ThemeBuilderProps> = ({
  onSave,
  onCancel,
  initialTheme,
  className,
}) => {
  const { createCustomTheme, setTheme } = useTheme();
  
  const [builderState, setBuilderState] = useState<ThemeBuilderState>(() => ({
    baseTheme: initialTheme?.id || 'light-glass',
    customizations: {
      colors: initialTheme?.colors || {},
      glass: initialTheme?.glass || {},
      animations: initialTheme?.animations || {},
      accessibility: initialTheme?.accessibility || {},
    },
    preview: false,
    isDirty: false,
  }));

  const [themeData, setThemeData] = useState(() => ({
    name: initialTheme?.name || '',
    displayName: initialTheme?.displayName || '',
    description: initialTheme?.description || '',
  }));

  // Get base theme
  const baseTheme = useMemo(() => {
    return defaultThemes.find(theme => theme.id === builderState.baseTheme) || defaultThemes[0];
  }, [builderState.baseTheme]);

  // Create preview theme
  const previewTheme = useMemo((): GlassTheme => {
    return {
      ...baseTheme,
      id: 'preview-theme',
      name: themeData.name || 'custom-theme',
      displayName: themeData.displayName || 'Custom Theme',
      description: themeData.description || 'Custom theme',
      category: 'custom',
      colors: {
        ...baseTheme.colors,
        ...builderState.customizations.colors,
      },
      glass: {
        ...baseTheme.glass,
        ...builderState.customizations.glass,
      },
      animations: {
        ...baseTheme.animations,
        ...builderState.customizations.animations,
      },
      accessibility: {
        ...baseTheme.accessibility,
        ...builderState.customizations.accessibility,
      },
    };
  }, [baseTheme, builderState.customizations, themeData]);

  // Update customizations
  const updateCustomization = useCallback((
    section: keyof ThemeBuilderState['customizations'],
    key: string,
    value: any
  ) => {
    setBuilderState(prev => ({
      ...prev,
      customizations: {
        ...prev.customizations,
        [section]: {
          ...prev.customizations[section],
          [key]: value,
        },
      },
      isDirty: true,
    }));
  }, []);

  const updateThemeData = useCallback((key: keyof typeof themeData, value: string) => {
    setThemeData(prev => ({ ...prev, [key]: value }));
    setBuilderState(prev => ({ ...prev, isDirty: true }));
  }, []);

  // Color input component
  const ColorInput: React.FC<{
    label: string;
    value: string;
    onChange: (value: string) => void;
    section: keyof ThemeBuilderState['customizations'];
    property: string;
  }> = ({ label, value, onChange, section, property }) => (
    <div className="space-y-2">
      <label className="text-sm font-medium glass-text-secondary">{label}</label>
      <div className="flex gap-2">
        <input
          type="color"
          value={value.replace(/rgba?\([^)]+\)/, '#000000')} // Simplified for demo
          onChange={(e) => onChange(e.target.value)}
          className="w-12 h-8 rounded border-none bg-transparent cursor-pointer"
        />
        <EnhancedInput
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="rgba(255, 255, 255, 0.1)"
          className="flex-1"
        />
      </div>
    </div>
  );

  // Number input component
  const NumberInput: React.FC<{
    label: string;
    value: number | string;
    onChange: (value: string) => void;
    min?: number;
    max?: number;
    step?: number;
    unit?: string;
  }> = ({ label, value, onChange, min, max, step = 1, unit }) => (
    <div className="space-y-2">
      <label className="text-sm font-medium glass-text-secondary">
        {label} {unit && `(${unit})`}
      </label>
      <EnhancedInput
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        min={min}
        max={max}
        step={step}
      />
    </div>
  );

  const handleSave = useCallback(() => {
    if (!themeData.name || !themeData.displayName) {
      alert('Please provide a name and display name for your theme.');
      return;
    }

    const newTheme: Omit<GlassTheme, 'id'> = {
      ...previewTheme,
      name: themeData.name,
      displayName: themeData.displayName,
      description: themeData.description,
    };

    const themeId = createCustomTheme(newTheme);
    onSave?.(previewTheme);
    
    // Optionally switch to the new theme
    setTheme(themeId);
  }, [themeData, previewTheme, createCustomTheme, onSave, setTheme]);

  const handlePreviewToggle = useCallback(() => {
    setBuilderState(prev => ({ ...prev, preview: !prev.preview }));
  }, []);

  return (
    <div className={cn("space-y-6", className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold glass-text-primary">Theme Builder</h2>
          <p className="glass-text-muted">Create your custom MindStream Glass theme</p>
        </div>
        <div className="flex gap-2">
          <EnhancedButton
            variant="outline"
            size="sm"
            onClick={handlePreviewToggle}
          >
            {builderState.preview ? 'Stop Preview' : 'Preview'}
          </EnhancedButton>
          {onCancel && (
            <EnhancedButton variant="outline" size="sm" onClick={onCancel}>
              Cancel
            </EnhancedButton>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Theme Configuration */}
        <div className="space-y-6">
          {/* Basic Information */}
          <EnhancedCard>
            <h3 className="text-lg font-semibold glass-text-primary mb-4">Theme Information</h3>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium glass-text-secondary">Base Theme</label>
                <select
                  value={builderState.baseTheme}
                  onChange={(e) => setBuilderState(prev => ({ 
                    ...prev, 
                    baseTheme: e.target.value,
                    isDirty: true,
                  }))}
                  className="w-full mt-1 glass-input-enhanced"
                >
                  {defaultThemes.map(theme => (
                    <option key={theme.id} value={theme.id}>
                      {theme.displayName}
                    </option>
                  ))}
                </select>
              </div>
              
              <EnhancedInput
                label="Theme Name (ID)"
                value={themeData.name}
                onChange={(e) => updateThemeData('name', e.target.value)}
                placeholder="my-custom-theme"
              />
              
              <EnhancedInput
                label="Display Name"
                value={themeData.displayName}
                onChange={(e) => updateThemeData('displayName', e.target.value)}
                placeholder="My Custom Theme"
              />
              
              <EnhancedInput
                label="Description"
                value={themeData.description}
                onChange={(e) => updateThemeData('description', e.target.value)}
                placeholder="A beautiful custom theme"
              />
            </div>
          </EnhancedCard>

          {/* Colors */}
          <EnhancedCard>
            <h3 className="text-lg font-semibold glass-text-primary mb-4">Colors</h3>
            <div className="space-y-4">
              <h4 className="font-medium glass-text-secondary">Glass Effects</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ColorInput
                  label="Subtle"
                  value={builderState.customizations.colors?.glass?.subtle || baseTheme.colors.glass.subtle}
                  onChange={(value) => updateCustomization('colors', 'glass.subtle', value)}
                  section="colors"
                  property="glass.subtle"
                />
                <ColorInput
                  label="Default"
                  value={builderState.customizations.colors?.glass?.default || baseTheme.colors.glass.default}
                  onChange={(value) => updateCustomization('colors', 'glass.default', value)}
                  section="colors"
                  property="glass.default"
                />
                <ColorInput
                  label="Strong"
                  value={builderState.customizations.colors?.glass?.strong || baseTheme.colors.glass.strong}
                  onChange={(value) => updateCustomization('colors', 'glass.strong', value)}
                  section="colors"
                  property="glass.strong"
                />
                <ColorInput
                  label="Overlay"
                  value={builderState.customizations.colors?.glass?.overlay || baseTheme.colors.glass.overlay}
                  onChange={(value) => updateCustomization('colors', 'glass.overlay', value)}
                  section="colors"
                  property="glass.overlay"
                />
              </div>

              <h4 className="font-medium glass-text-secondary mt-6">Accent Colors</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <ColorInput
                  label="Primary"
                  value={builderState.customizations.colors?.accent?.primary || baseTheme.colors.accent.primary}
                  onChange={(value) => updateCustomization('colors', 'accent.primary', value)}
                  section="colors"
                  property="accent.primary"
                />
                <ColorInput
                  label="Secondary"
                  value={builderState.customizations.colors?.accent?.secondary || baseTheme.colors.accent.secondary}
                  onChange={(value) => updateCustomization('colors', 'accent.secondary', value)}
                  section="colors"
                  property="accent.secondary"
                />
              </div>
            </div>
          </EnhancedCard>

          {/* Glass Effects */}
          <EnhancedCard>
            <h3 className="text-lg font-semibold glass-text-primary mb-4">Glass Effects</h3>
            <div className="space-y-4">
              <h4 className="font-medium glass-text-secondary">Blur Intensity</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NumberInput
                  label="Default Blur"
                  value={builderState.customizations.glass?.blur?.default || baseTheme.glass.blur.default}
                  onChange={(value) => updateCustomization('glass', 'blur.default', `${value}px`)}
                  min={0}
                  max={50}
                  unit="px"
                />
                <NumberInput
                  label="Strong Blur"
                  value={builderState.customizations.glass?.blur?.strong || baseTheme.glass.blur.strong}
                  onChange={(value) => updateCustomization('glass', 'blur.strong', `${value}px`)}
                  min={0}
                  max={50}
                  unit="px"
                />
              </div>

              <h4 className="font-medium glass-text-secondary">Opacity</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NumberInput
                  label="Default Opacity"
                  value={builderState.customizations.glass?.opacity?.default || baseTheme.glass.opacity.default}
                  onChange={(value) => updateCustomization('glass', 'opacity.default', parseFloat(value))}
                  min={0}
                  max={1}
                  step={0.1}
                />
                <NumberInput
                  label="Strong Opacity"
                  value={builderState.customizations.glass?.opacity?.strong || baseTheme.glass.opacity.strong}
                  onChange={(value) => updateCustomization('glass', 'opacity.strong', parseFloat(value))}
                  min={0}
                  max={1}
                  step={0.1}
                />
              </div>
            </div>
          </EnhancedCard>
        </div>

        {/* Preview */}
        <div className="space-y-6">
          <EnhancedCard>
            <h3 className="text-lg font-semibold glass-text-primary mb-4">Preview</h3>
            <div className="space-y-4">
              {/* Theme Preview Components */}
              <div className="space-y-3">
                <div className="p-4 glass-bg glass-border rounded-lg">
                  <h4 className="font-medium glass-text-primary">Glass Panel</h4>
                  <p className="glass-text-muted text-sm">
                    This shows how glass effects look with your customizations.
                  </p>
                </div>
                
                <div className="flex gap-2">
                  <EnhancedButton size="sm">Primary Button</EnhancedButton>
                  <EnhancedButton variant="outline" size="sm">Outline Button</EnhancedButton>
                </div>
                
                <EnhancedInput placeholder="Sample input field" />
                
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2 glass-bg-subtle glass-border rounded">
                    <span className="glass-text-muted">Subtle</span>
                  </div>
                  <div className="p-2 glass-bg glass-border rounded">
                    <span className="glass-text-secondary">Default</span>
                  </div>
                  <div className="p-2 glass-bg-strong glass-border-strong rounded">
                    <span className="glass-text-primary">Strong</span>
                  </div>
                  <div className="p-2 bg-gradient-to-r from-purple-500/20 to-blue-500/20 border border-purple-400/30 rounded">
                    <span className="glass-text-primary">Accent</span>
                  </div>
                </div>
              </div>
            </div>
          </EnhancedCard>

          {/* Actions */}
          <EnhancedCard>
            <div className="flex gap-2">
              <EnhancedButton 
                onClick={handleSave}
                disabled={!builderState.isDirty || !themeData.name || !themeData.displayName}
                className="flex-1"
              >
                Save Theme
              </EnhancedButton>
              <EnhancedButton 
                variant="outline"
                onClick={() => setBuilderState(prev => ({ 
                  ...prev, 
                  customizations: { colors: {}, glass: {}, animations: {}, accessibility: {} },
                  isDirty: false,
                }))}
              >
                Reset
              </EnhancedButton>
            </div>
          </EnhancedCard>
        </div>
      </div>
    </div>
  );
};

export default ThemeBuilder;