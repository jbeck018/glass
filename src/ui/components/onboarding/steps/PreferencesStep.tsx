import React, { useState, useEffect } from 'react';
import { OnboardingStepProps, PreferencesData } from '../types';
import { EnhancedButton } from '../../EnhancedButton';
import { EnhancedCard } from '../../EnhancedCard';
import { cn } from '../../../lib/utils';

// Import theme presets from the app's theme system
const THEME_PRESETS = [
  {
    id: 'light-glass',
    name: 'Light Glass',
    description: 'Clean and bright with subtle glass effects',
    preview: {
      background: 'linear-gradient(135deg, #f8fafc 0%, #e2e8f0 100%)',
      accent: '#3b82f6',
      text: '#0f172a',
    },
    icon: '☀️',
  },
  {
    id: 'dark-glass',
    name: 'Dark Glass',
    description: 'Sleek dark theme with enhanced glass effects',
    preview: {
      background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
      accent: '#93c5fd',
      text: '#f8fafc',
    },
    icon: '🌙',
  },
  {
    id: 'midnight-blue',
    name: 'Midnight Blue',
    description: 'Deep blue theme with cosmic glass effects',
    preview: {
      background: 'linear-gradient(135deg, #0c1445 0%, #1e3a8a 100%)',
      accent: '#63b3ed',
      text: '#f1f5f9',
    },
    icon: '🌌',
  },
  {
    id: 'forest-green',
    name: 'Forest Green',
    description: 'Natural green theme with organic glass effects',
    preview: {
      background: 'linear-gradient(135deg, #064e3b 0%, #166534 100%)',
      accent: '#4ade80',
      text: '#ecfdf5',
    },
    icon: '🌲',
  },
  {
    id: 'high-contrast',
    name: 'High Contrast',
    description: 'Maximum contrast for accessibility',
    preview: {
      background: 'linear-gradient(135deg, #000000 0%, #1a1a1a 100%)',
      accent: '#ffff00',
      text: '#ffffff',
    },
    icon: '⚡',
  },
];

const DEFAULT_SHORTCUTS = {
  'record-toggle': 'Cmd+R',
  'ask-ai': 'Cmd+K',
  'new-session': 'Cmd+N',
  'search': 'Cmd+F',
  'quick-summary': 'Cmd+S',
  'show-window': 'Cmd+Shift+M',
  'hide-window': 'Cmd+H',
  'settings': 'Cmd+,',
};

const SHORTCUT_DESCRIPTIONS = {
  'record-toggle': 'Start/Stop Recording',
  'ask-ai': 'Open AI Chat',
  'new-session': 'New Session',
  'search': 'Search Sessions',
  'quick-summary': 'Quick Summary',
  'show-window': 'Show MindStream',
  'hide-window': 'Hide Window',
  'settings': 'Open Settings',
};

const LANGUAGES = [
  { code: 'en', name: 'English', flag: '🇺🇸' },
  { code: 'es', name: 'Español', flag: '🇪🇸' },
  { code: 'fr', name: 'Français', flag: '🇫🇷' },
  { code: 'de', name: 'Deutsch', flag: '🇩🇪' },
  { code: 'it', name: 'Italiano', flag: '🇮🇹' },
  { code: 'pt', name: 'Português', flag: '🇵🇹' },
  { code: 'ja', name: '日本語', flag: '🇯🇵' },
  { code: 'ko', name: '한국어', flag: '🇰🇷' },
  { code: 'zh', name: '中文', flag: '🇨🇳' },
];

export const PreferencesStep: React.FC<OnboardingStepProps> = ({
  onNext,
  stepData,
}) => {
  const [selectedTheme, setSelectedTheme] = useState(stepData?.theme || 'dark-glass');
  const [shortcuts, setShortcuts] = useState(stepData?.shortcuts || DEFAULT_SHORTCUTS);
  const [language, setLanguage] = useState(stepData?.language || 'en');
  const [autoStart, setAutoStart] = useState(stepData?.autoStart ?? true);
  const [minimizeToTray, setMinimizeToTray] = useState(stepData?.minimizeToTray ?? true);
  const [showNotifications, setShowNotifications] = useState(stepData?.showNotifications ?? true);
  const [editingShortcut, setEditingShortcut] = useState<string | null>(null);
  const [previewTheme, setPreviewTheme] = useState<string | null>(null);

  const selectedThemeInfo = THEME_PRESETS.find(t => t.id === selectedTheme);
  const selectedLanguage = LANGUAGES.find(l => l.code === language);

  // Live theme preview
  useEffect(() => {
    if (previewTheme) {
      const timer = setTimeout(() => {
        setPreviewTheme(null);
      }, 2000);
      return () => clearTimeout(timer);
    }
  }, [previewTheme]);

  const handleShortcutEdit = (shortcutId: string, newShortcut: string) => {
    setShortcuts(prev => ({
      ...prev,
      [shortcutId]: newShortcut,
    }));
    setEditingShortcut(null);
  };

  const resetShortcuts = () => {
    setShortcuts(DEFAULT_SHORTCUTS);
  };

  const handleContinue = () => {
    const data: PreferencesData = {
      theme: selectedTheme,
      shortcuts,
      language,
      autoStart,
      minimizeToTray,
      showNotifications,
    };
    onNext(data);
  };

  const handleThemeSelect = (themeId: string) => {
    setSelectedTheme(themeId);
    setPreviewTheme(themeId);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="text-center space-y-2">
        <h2 className="text-2xl font-bold text-white">
          Customize Your Experience
        </h2>
        <p className="text-white/70">
          Set up your preferences to make MindStream Glass work exactly how you want
        </p>
      </div>

      {/* Theme Selection */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">
            Choose Your Theme
          </h3>
          {previewTheme && (
            <span className="text-sm text-blue-400 animate-pulse">
              Previewing {THEME_PRESETS.find(t => t.id === previewTheme)?.name}...
            </span>
          )}
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {THEME_PRESETS.map((theme) => (
            <EnhancedCard
              key={theme.id}
              variant={selectedTheme === theme.id ? 'glass-strong' : 'glass-subtle'}
              className={cn(
                'cursor-pointer transition-all duration-300 group relative overflow-hidden',
                'hover:scale-105 hover:glass-bg-strong',
                selectedTheme === theme.id && 'ring-2 ring-blue-400/50',
                previewTheme === theme.id && 'ring-2 ring-blue-400 animate-pulse'
              )}
              onClick={() => handleThemeSelect(theme.id)}
            >
              {/* Theme Preview */}
              <div 
                className="w-full h-20 rounded-lg mb-3 relative overflow-hidden"
                style={{ background: theme.preview.background }}
              >
                <div className="absolute inset-0 bg-black/20" />
                <div 
                  className="absolute top-2 left-2 w-3 h-3 rounded-full"
                  style={{ backgroundColor: theme.preview.accent }}
                />
                <div 
                  className="absolute bottom-2 right-2 w-8 h-1 rounded"
                  style={{ backgroundColor: theme.preview.text, opacity: 0.7 }}
                />
                <div 
                  className="absolute bottom-2 right-12 w-6 h-1 rounded"
                  style={{ backgroundColor: theme.preview.text, opacity: 0.5 }}
                />
              </div>
              
              <div className="flex items-center space-x-3">
                <div className="text-2xl">{theme.icon}</div>
                <div className="flex-1">
                  <h4 className="font-semibold text-white">{theme.name}</h4>
                  <p className="text-white/60 text-sm">{theme.description}</p>
                </div>
                
                <div className={cn(
                  'w-5 h-5 rounded-full border-2 flex items-center justify-center transition-all',
                  selectedTheme === theme.id
                    ? 'border-blue-400 bg-blue-400'
                    : 'border-white/30'
                )}>
                  {selectedTheme === theme.id && (
                    <div className="w-2 h-2 bg-white rounded-full" />
                  )}
                </div>
              </div>
            </EnhancedCard>
          ))}
        </div>
      </div>

      {/* Language Selection */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-white">
          Language & Region
        </h3>
        
        <div className="grid grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {LANGUAGES.map((lang) => (
            <EnhancedCard
              key={lang.code}
              variant={language === lang.code ? 'glass-strong' : 'glass-subtle'}
              className={cn(
                'cursor-pointer transition-all duration-300 text-center py-3',
                'hover:scale-105 hover:glass-bg-strong',
                language === lang.code && 'ring-2 ring-blue-400/50'
              )}
              onClick={() => setLanguage(lang.code)}
            >
              <div className="text-2xl mb-1">{lang.flag}</div>
              <div className="text-white text-sm font-medium">{lang.name}</div>
            </EnhancedCard>
          ))}
        </div>
      </div>

      {/* Keyboard Shortcuts */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-semibold text-white">
            Keyboard Shortcuts
          </h3>
          <EnhancedButton
            variant="glass-outline"
            size="sm"
            onClick={resetShortcuts}
          >
            Reset to Defaults
          </EnhancedButton>
        </div>
        
        <div className="grid gap-2">
          {Object.entries(shortcuts).map(([shortcutId, shortcut]) => (
            <div
              key={shortcutId}
              className="flex items-center justify-between glass-bg-subtle glass-border rounded-lg p-3"
            >
              <div className="flex-1">
                <span className="text-white font-medium">
                  {SHORTCUT_DESCRIPTIONS[shortcutId as keyof typeof SHORTCUT_DESCRIPTIONS]}
                </span>
              </div>
              
              <div className="flex items-center space-x-2">
                {editingShortcut === shortcutId ? (
                  <input
                    type="text"
                    value={shortcut}
                    onChange={(e) => handleShortcutEdit(shortcutId, e.target.value)}
                    onBlur={() => setEditingShortcut(null)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        setEditingShortcut(null);
                      }
                    }}
                    className="glass-bg glass-border rounded px-2 py-1 text-white text-sm outline-none focus:ring-2 focus:ring-blue-400/50"
                    autoFocus
                  />
                ) : (
                  <code
                    className="glass-bg-strong px-3 py-1 rounded text-white text-sm font-mono cursor-pointer hover:glass-bg"
                    onClick={() => setEditingShortcut(shortcutId)}
                  >
                    {shortcut}
                  </code>
                )}
              </div>
            </div>
          ))}
        </div>
        
        <div className="text-white/50 text-sm">
          💡 Click on any shortcut to customize it
        </div>
      </div>

      {/* System Preferences */}
      <div className="space-y-4">
        <h3 className="text-lg font-semibold text-white">
          System Behavior
        </h3>
        
        <div className="space-y-3">
          <div className="flex items-center justify-between glass-bg-subtle glass-border rounded-lg p-4">
            <div>
              <h4 className="text-white font-medium">Start with System</h4>
              <p className="text-white/60 text-sm">Launch MindStream automatically when you log in</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={autoStart}
                onChange={(e) => setAutoStart(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-600 peer-focus:ring-4 peer-focus:ring-blue-300/25 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>
          
          <div className="flex items-center justify-between glass-bg-subtle glass-border rounded-lg p-4">
            <div>
              <h4 className="text-white font-medium">Minimize to System Tray</h4>
              <p className="text-white/60 text-sm">Keep MindStream running in the background when closed</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={minimizeToTray}
                onChange={(e) => setMinimizeToTray(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-600 peer-focus:ring-4 peer-focus:ring-blue-300/25 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>
          
          <div className="flex items-center justify-between glass-bg-subtle glass-border rounded-lg p-4">
            <div>
              <h4 className="text-white font-medium">Desktop Notifications</h4>
              <p className="text-white/60 text-sm">Show notifications for recordings and AI processing</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={showNotifications}
                onChange={(e) => setShowNotifications(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-gray-600 peer-focus:ring-4 peer-focus:ring-blue-300/25 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
            </label>
          </div>
        </div>
      </div>

      {/* Preview Section */}
      {selectedThemeInfo && (
        <div className="glass-bg-subtle glass-border rounded-xl p-4">
          <h3 className="font-semibold text-white text-sm mb-2">
            Preview: {selectedThemeInfo.name}
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <p className="text-white/70 text-sm mb-2">Selected Language:</p>
              <div className="flex items-center space-x-2">
                <span className="text-lg">{selectedLanguage?.flag}</span>
                <span className="text-white text-sm">{selectedLanguage?.name}</span>
              </div>
            </div>
            <div>
              <p className="text-white/70 text-sm mb-2">Quick Record Shortcut:</p>
              <code className="glass-bg-strong px-2 py-1 rounded text-white text-sm font-mono">
                {shortcuts['record-toggle']}
              </code>
            </div>
          </div>
        </div>
      )}

      {/* Continue Button */}
      <div className="flex items-center justify-center pt-6 border-t glass-border">
        <EnhancedButton
          variant="glass-primary"
          size="xl"
          animation="shimmer"
          onClick={handleContinue}
          rightIcon={
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          }
        >
          Apply Preferences
        </EnhancedButton>
      </div>
    </div>
  );
};