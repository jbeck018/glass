import React, { useState } from 'react';
import { useTheme } from './ThemeProvider';
import ThemeSwitcher from './ThemeSwitcher';
import ThemeBuilder from './ThemeBuilder';
import { EnhancedCard, CardHeader, CardTitle, CardContent } from '../components/EnhancedCard';
import { EnhancedButton } from '../components/EnhancedButton';
import { EnhancedInput } from '../components/EnhancedInput';
import { cn } from '../lib/utils';

interface ThemeShowcaseProps {
  className?: string;
}

export const ThemeShowcase: React.FC<ThemeShowcaseProps> = ({ className }) => {
  const { currentTheme, isTransitioning } = useTheme();
  const [activeDemo, setActiveDemo] = useState<'components' | 'builder' | 'effects'>('components');
  const [inputValue, setInputValue] = useState('Sample text');
  const [isLoading, setIsLoading] = useState(false);

  const handleLoadingDemo = () => {
    setIsLoading(true);
    setTimeout(() => setIsLoading(false), 2000);
  };

  const DemoButton: React.FC<{ id: string; children: React.ReactNode; isActive: boolean }> = ({ 
    id, 
    children, 
    isActive 
  }) => (
    <EnhancedButton
      variant={isActive ? "default" : "outline"}
      size="sm"
      onClick={() => setActiveDemo(id as any)}
      className={cn(
        "transition-all duration-200",
        isActive && "glass-bg-strong glass-border-strong"
      )}
    >
      {children}
    </EnhancedButton>
  );

  return (
    <div className={cn("space-y-8 p-6", className)}>
      {/* Header */}
      <div className="text-center space-y-4">
        <h1 className="text-4xl font-bold glass-text-primary">
          MindStream Glass Theme System
        </h1>
        <p className="text-lg glass-text-secondary max-w-2xl mx-auto">
          Experience the power of dynamic theming with smooth transitions, 
          accessibility features, and custom theme creation.
        </p>
        
        {/* Current Theme Info */}
        <div className="inline-flex items-center gap-3 glass-bg glass-border rounded-lg px-4 py-2">
          <div className="flex gap-1">
            <div 
              className="w-4 h-4 rounded-full border border-white/30"
              style={{ background: currentTheme.colors.accent.primary }}
            />
            <div 
              className="w-4 h-4 rounded-full border border-white/30"
              style={{ background: currentTheme.colors.glass.default }}
            />
          </div>
          <span className="glass-text-primary font-medium">
            {currentTheme.displayName}
          </span>
          <span className="text-xs glass-text-muted">
            ({currentTheme.category})
          </span>
          {isTransitioning && (
            <div className="w-3 h-3 border border-blue-400 border-t-transparent rounded-full animate-spin" />
          )}
        </div>
      </div>

      {/* Theme Switcher */}
      <EnhancedCard className="max-w-4xl mx-auto">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zM21 5a2 2 0 00-2-2h-4a2 2 0 00-2 2v12a4 4 0 004 4h4a2 2 0 002-2V5z" />
            </svg>
            Theme Selection
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ThemeSwitcher variant="grid" showCategories={true} />
        </CardContent>
      </EnhancedCard>

      {/* Demo Navigation */}
      <div className="flex justify-center gap-2">
        <DemoButton id="components" isActive={activeDemo === 'components'}>
          Components
        </DemoButton>
        <DemoButton id="effects" isActive={activeDemo === 'effects'}>
          Glass Effects
        </DemoButton>
        <DemoButton id="builder" isActive={activeDemo === 'builder'}>
          Theme Builder
        </DemoButton>
      </div>

      {/* Demo Content */}
      <div className="max-w-6xl mx-auto">
        {activeDemo === 'components' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Interactive Components */}
            <EnhancedCard>
              <CardHeader>
                <CardTitle>Interactive Components</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium glass-text-secondary">
                    Sample Input
                  </label>
                  <EnhancedInput
                    value={inputValue}
                    onChange={(e) => setInputValue(e.target.value)}
                    placeholder="Type something..."
                  />
                </div>
                
                <div className="flex gap-2 flex-wrap">
                  <EnhancedButton size="sm">
                    Primary
                  </EnhancedButton>
                  <EnhancedButton variant="outline" size="sm">
                    Outline
                  </EnhancedButton>
                  <EnhancedButton 
                    variant="outline" 
                    size="sm"
                    onClick={handleLoadingDemo}
                    loading={isLoading}
                  >
                    {isLoading ? 'Loading...' : 'Test Loading'}
                  </EnhancedButton>
                </div>

                <div className="space-y-2">
                  <div className="glass-bg-subtle glass-border rounded p-3">
                    <span className="glass-text-muted text-sm">Subtle background</span>
                  </div>
                  <div className="glass-bg glass-border rounded p-3">
                    <span className="glass-text-secondary text-sm">Default background</span>
                  </div>
                  <div className="glass-bg-strong glass-border-strong rounded p-3">
                    <span className="glass-text-primary text-sm">Strong background</span>
                  </div>
                </div>
              </CardContent>
            </EnhancedCard>

            {/* Status Indicators */}
            <EnhancedCard>
              <CardHeader>
                <CardTitle>Status & Feedback</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="glass-bg border border-green-400/30 bg-green-500/10 rounded-lg p-3 text-center">
                    <div className="w-3 h-3 bg-green-400 rounded-full mx-auto mb-2"></div>
                    <span className="text-xs text-green-400">Success</span>
                  </div>
                  <div className="glass-bg border border-yellow-400/30 bg-yellow-500/10 rounded-lg p-3 text-center">
                    <div className="w-3 h-3 bg-yellow-400 rounded-full mx-auto mb-2"></div>
                    <span className="text-xs text-yellow-400">Warning</span>
                  </div>
                  <div className="glass-bg border border-red-400/30 bg-red-500/10 rounded-lg p-3 text-center">
                    <div className="w-3 h-3 bg-red-400 rounded-full mx-auto mb-2"></div>
                    <span className="text-xs text-red-400">Error</span>
                  </div>
                  <div className="glass-bg border border-blue-400/30 bg-blue-500/10 rounded-lg p-3 text-center">
                    <div className="w-3 h-3 bg-blue-400 rounded-full mx-auto mb-2"></div>
                    <span className="text-xs text-blue-400">Info</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <h4 className="font-medium glass-text-primary">Typography</h4>
                  <p className="glass-text-primary text-lg">Primary Text</p>
                  <p className="glass-text-secondary">Secondary Text</p>
                  <p className="glass-text-muted text-sm">Muted Text</p>
                </div>
              </CardContent>
            </EnhancedCard>

            {/* Glass Variations */}
            <EnhancedCard className="lg:col-span-2">
              <CardHeader>
                <CardTitle>Glass Effect Variations</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div 
                    className="relative p-6 rounded-lg border"
                    style={{
                      background: currentTheme.colors.glass.subtle,
                      borderColor: currentTheme.colors.border.subtle,
                      backdropFilter: `blur(${currentTheme.glass.blur.subtle})`,
                    }}
                  >
                    <div className="text-center">
                      <h4 className="font-medium glass-text-primary mb-2">Subtle</h4>
                      <p className="text-xs glass-text-muted">
                        Light transparency<br/>
                        Blur: {currentTheme.glass.blur.subtle}
                      </p>
                    </div>
                  </div>
                  
                  <div 
                    className="relative p-6 rounded-lg border"
                    style={{
                      background: currentTheme.colors.glass.default,
                      borderColor: currentTheme.colors.border.default,
                      backdropFilter: `blur(${currentTheme.glass.blur.default})`,
                    }}
                  >
                    <div className="text-center">
                      <h4 className="font-medium glass-text-primary mb-2">Default</h4>
                      <p className="text-xs glass-text-muted">
                        Standard glass effect<br/>
                        Blur: {currentTheme.glass.blur.default}
                      </p>
                    </div>
                  </div>
                  
                  <div 
                    className="relative p-6 rounded-lg border"
                    style={{
                      background: currentTheme.colors.glass.strong,
                      borderColor: currentTheme.colors.border.strong,
                      backdropFilter: `blur(${currentTheme.glass.blur.strong})`,
                    }}
                  >
                    <div className="text-center">
                      <h4 className="font-medium glass-text-primary mb-2">Strong</h4>
                      <p className="text-xs glass-text-muted">
                        Enhanced effect<br/>
                        Blur: {currentTheme.glass.blur.strong}
                      </p>
                    </div>
                  </div>
                  
                  <div 
                    className="relative p-6 rounded-lg border"
                    style={{
                      background: currentTheme.colors.glass.overlay,
                      borderColor: currentTheme.colors.border.accent,
                      backdropFilter: `blur(${currentTheme.glass.blur.intense})`,
                    }}
                  >
                    <div className="text-center">
                      <h4 className="font-medium glass-text-primary mb-2">Overlay</h4>
                      <p className="text-xs glass-text-muted">
                        Maximum intensity<br/>
                        Blur: {currentTheme.glass.blur.intense}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </EnhancedCard>
          </div>
        )}

        {activeDemo === 'effects' && (
          <EnhancedCard>
            <CardHeader>
              <CardTitle>Glass Effects & Animations</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Color Palette */}
              <div>
                <h3 className="text-lg font-medium glass-text-primary mb-4">Color Palette</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  {Object.entries(currentTheme.colors.accent).map(([key, value]) => (
                    <div key={key} className="text-center">
                      <div 
                        className="w-12 h-12 rounded-lg border border-white/20 mx-auto mb-2"
                        style={{ background: value }}
                      />
                      <span className="text-xs glass-text-muted capitalize">{key}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Blur Levels */}
              <div>
                <h3 className="text-lg font-medium glass-text-primary mb-4">Blur Intensity</h3>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {Object.entries(currentTheme.glass.blur).map(([key, value]) => (
                    <div 
                      key={key}
                      className="relative h-20 rounded-lg border overflow-hidden"
                      style={{ 
                        background: 'linear-gradient(45deg, #ff6b6b, #4ecdc4, #45b7d1, #96ceb4)',
                        borderColor: currentTheme.colors.border.default,
                      }}
                    >
                      <div 
                        className="absolute inset-0 flex items-center justify-center glass-text-primary font-medium"
                        style={{ 
                          background: currentTheme.colors.glass.default,
                          backdropFilter: `blur(${value})`,
                        }}
                      >
                        <div className="text-center">
                          <div className="capitalize">{key}</div>
                          <div className="text-xs glass-text-muted">{value}</div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Shadows */}
              <div>
                <h3 className="text-lg font-medium glass-text-primary mb-4">Shadow Effects</h3>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
                  {Object.entries(currentTheme.glass.shadow).map(([key, value]) => (
                    <div key={key} className="text-center">
                      <div 
                        className="w-16 h-16 glass-bg glass-border rounded-lg mx-auto mb-2"
                        style={{ boxShadow: value }}
                      />
                      <span className="text-xs glass-text-muted capitalize">{key}</span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </EnhancedCard>
        )}

        {activeDemo === 'builder' && (
          <ThemeBuilder />
        )}
      </div>

      {/* Theme Info */}
      <EnhancedCard className="max-w-2xl mx-auto">
        <CardHeader>
          <CardTitle>Theme Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <span className="glass-text-muted">Name:</span>
              <span className="glass-text-primary ml-2">{currentTheme.displayName}</span>
            </div>
            <div>
              <span className="glass-text-muted">Category:</span>
              <span className="glass-text-primary ml-2 capitalize">{currentTheme.category}</span>
            </div>
            <div>
              <span className="glass-text-muted">High Contrast:</span>
              <span className="glass-text-primary ml-2">
                {currentTheme.accessibility.highContrast ? 'Yes' : 'No'}
              </span>
            </div>
            <div>
              <span className="glass-text-muted">Reduced Motion:</span>
              <span className="glass-text-primary ml-2">
                {currentTheme.animations.reducedMotion ? 'Yes' : 'No'}
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-white/10">
            <span className="glass-text-muted text-sm">{currentTheme.description}</span>
          </div>
        </CardContent>
      </EnhancedCard>
    </div>
  );
};

export default ThemeShowcase;