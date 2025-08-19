import React, { useState, useCallback } from 'react';
import { useTheme } from './ThemeProvider';
import { getUserPreferences } from './utils';
import { cn } from '../lib/utils';
import { EnhancedCard, CardHeader, CardTitle, CardContent } from '../components/EnhancedCard';
import { EnhancedButton } from '../components/EnhancedButton';
import ThemeSwitcher from './ThemeSwitcher';
import ThemeBuilder from './ThemeBuilder';

interface ThemeSettingsProps {
  className?: string;
  showAdvanced?: boolean;
}

export const ThemeSettings: React.FC<ThemeSettingsProps> = ({
  className,
  showAdvanced = true,
}) => {
  const { 
    currentTheme, 
    configuration, 
    deleteCustomTheme, 
    resetToDefault, 
    exportTheme, 
    importTheme 
  } = useTheme();
  
  const [activeTab, setActiveTab] = useState<'themes' | 'builder' | 'advanced'>('themes');
  const [importInput, setImportInput] = useState('');
  const [importError, setImportError] = useState('');

  const userPreferences = getUserPreferences();

  const handleExportTheme = useCallback((themeId: string) => {
    try {
      const themeData = exportTheme(themeId);
      const blob = new Blob([themeData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${themeId}-theme.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Failed to export theme:', error);
    }
  }, [exportTheme]);

  const handleImportTheme = useCallback(async () => {
    if (!importInput.trim()) return;
    
    try {
      setImportError('');
      await importTheme(importInput);
      setImportInput('');
      setActiveTab('themes'); // Switch back to themes tab
    } catch (error) {
      setImportError(error instanceof Error ? error.message : 'Failed to import theme');
    }
  }, [importTheme, importInput]);

  const handleFileImport = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      if (content) {
        setImportInput(content);
      }
    };
    reader.readAsText(file);
  }, []);

  const TabButton: React.FC<{ id: string; children: React.ReactNode; isActive: boolean }> = ({ 
    id, 
    children, 
    isActive 
  }) => (
    <button
      onClick={() => setActiveTab(id as any)}
      className={cn(
        "px-4 py-2 text-sm font-medium rounded-lg transition-all duration-200",
        isActive 
          ? "glass-bg-strong glass-border glass-text-primary" 
          : "glass-text-secondary hover:glass-bg-subtle"
      )}
    >
      {children}
    </button>
  );

  return (
    <div className={cn("space-y-6", className)}>
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold glass-text-primary">Theme Settings</h2>
        <p className="glass-text-muted">Customize the appearance of MindStream Glass</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 p-1 glass-bg glass-border rounded-lg">
        <TabButton id="themes" isActive={activeTab === 'themes'}>
          Themes
        </TabButton>
        <TabButton id="builder" isActive={activeTab === 'builder'}>
          Builder
        </TabButton>
        {showAdvanced && (
          <TabButton id="advanced" isActive={activeTab === 'advanced'}>
            Advanced
          </TabButton>
        )}
      </div>

      {/* Content */}
      <div className="space-y-6">
        {activeTab === 'themes' && (
          <div className="space-y-6">
            {/* Current Theme Info */}
            <EnhancedCard>
              <CardHeader>
                <CardTitle>Current Theme</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center gap-4">
                  <div className="flex gap-1">
                    <div 
                      className="w-6 h-6 rounded-lg border border-white/30"
                      style={{ background: currentTheme.colors.accent.primary }}
                    />
                    <div 
                      className="w-6 h-6 rounded-lg border border-white/30"
                      style={{ background: currentTheme.colors.glass.default }}
                    />
                  </div>
                  <div className="flex-1">
                    <h3 className="font-medium glass-text-primary">
                      {currentTheme.displayName}
                    </h3>
                    <p className="text-sm glass-text-muted">
                      {currentTheme.description}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {currentTheme.category === 'custom' && (
                      <EnhancedButton
                        variant="outline"
                        size="sm"
                        onClick={() => handleExportTheme(currentTheme.id)}
                      >
                        Export
                      </EnhancedButton>
                    )}
                    <EnhancedButton
                      variant="outline" 
                      size="sm"
                      onClick={resetToDefault}
                    >
                      Reset to Default
                    </EnhancedButton>
                  </div>
                </div>
              </CardContent>
            </EnhancedCard>

            {/* Theme Selection */}
            <EnhancedCard>
              <CardHeader>
                <CardTitle>Available Themes</CardTitle>
              </CardHeader>
              <CardContent>
                <ThemeSwitcher 
                  variant="grid" 
                  showCategories={true} 
                  showLabels={true}
                />
              </CardContent>
            </EnhancedCard>

            {/* Custom Themes Management */}
            {configuration.customThemes.length > 0 && (
              <EnhancedCard>
                <CardHeader>
                  <CardTitle>Custom Themes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {configuration.customThemes.map(theme => (
                      <div key={theme.id} className="flex items-center justify-between p-3 glass-bg glass-border rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="flex gap-1">
                            <div 
                              className="w-4 h-4 rounded border border-white/30"
                              style={{ background: theme.colors.accent.primary }}
                            />
                            <div 
                              className="w-4 h-4 rounded border border-white/30"
                              style={{ background: theme.colors.glass.default }}
                            />
                          </div>
                          <div>
                            <h4 className="font-medium glass-text-primary">
                              {theme.displayName}
                            </h4>
                            <p className="text-xs glass-text-muted">
                              {theme.description}
                            </p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <EnhancedButton
                            variant="outline"
                            size="sm"
                            onClick={() => handleExportTheme(theme.id)}
                          >
                            Export
                          </EnhancedButton>
                          <EnhancedButton
                            variant="outline"
                            size="sm"
                            onClick={() => deleteCustomTheme(theme.id)}
                            className="text-red-400 hover:text-red-300"
                          >
                            Delete
                          </EnhancedButton>
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </EnhancedCard>
            )}
          </div>
        )}

        {activeTab === 'builder' && (
          <ThemeBuilder />
        )}

        {activeTab === 'advanced' && showAdvanced && (
          <div className="space-y-6">
            {/* System Preferences */}
            <EnhancedCard>
              <CardHeader>
                <CardTitle>System Preferences</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-medium glass-text-primary">Auto-detect System Theme</h4>
                      <p className="text-sm glass-text-muted">
                        Automatically switch between light and dark themes based on your system preference
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={configuration.preferences.autoDetectSystemTheme}
                        onChange={() => {/* Handle toggle */}}
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 glass-bg rounded-full peer-checked:glass-bg-strong peer-checked:bg-blue-600 transition-all duration-200">
                        <div className="absolute top-1 left-1 w-4 h-4 bg-white rounded-full shadow-lg transition-transform duration-200 peer-checked:translate-x-5" />
                      </div>
                    </label>
                  </div>

                  <div className="space-y-2">
                    <h4 className="font-medium glass-text-primary">Accessibility</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div className="flex items-center gap-2">
                        <span className="glass-text-muted">Prefers Reduced Motion:</span>
                        <span className={cn(
                          "px-2 py-1 rounded text-xs",
                          userPreferences.animationPreference === 'reduced' 
                            ? "bg-yellow-500/20 text-yellow-400" 
                            : "bg-green-500/20 text-green-400"
                        )}>
                          {userPreferences.animationPreference === 'reduced' ? 'Yes' : 'No'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="glass-text-muted">High Contrast:</span>
                        <span className={cn(
                          "px-2 py-1 rounded text-xs",
                          userPreferences.highContrast 
                            ? "bg-blue-500/20 text-blue-400" 
                            : "bg-gray-500/20 text-gray-400"
                        )}>
                          {userPreferences.highContrast ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="glass-text-muted">Reduced Transparency:</span>
                        <span className={cn(
                          "px-2 py-1 rounded text-xs",
                          userPreferences.reducedTransparency 
                            ? "bg-orange-500/20 text-orange-400" 
                            : "bg-gray-500/20 text-gray-400"
                        )}>
                          {userPreferences.reducedTransparency ? 'Yes' : 'No'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </EnhancedCard>

            {/* Import/Export */}
            <EnhancedCard>
              <CardHeader>
                <CardTitle>Import/Export Themes</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <h4 className="font-medium glass-text-primary mb-2">Import Theme</h4>
                    <div className="space-y-3">
                      <div className="flex gap-2">
                        <input
                          type="file"
                          accept=".json"
                          onChange={handleFileImport}
                          className="hidden"
                          id="theme-file-input"
                        />
                        <label
                          htmlFor="theme-file-input"
                          className="glass-button-enhanced cursor-pointer inline-block"
                        >
                          Choose File
                        </label>
                        <span className="glass-text-muted text-sm self-center">
                          Or paste theme JSON below
                        </span>
                      </div>
                      
                      <textarea
                        value={importInput}
                        onChange={(e) => setImportInput(e.target.value)}
                        placeholder="Paste theme JSON here..."
                        className="w-full h-32 glass-input-enhanced resize-none"
                      />
                      
                      {importError && (
                        <div className="text-red-400 text-sm bg-red-500/10 border border-red-400/20 rounded-lg p-2">
                          {importError}
                        </div>
                      )}
                      
                      <EnhancedButton
                        onClick={handleImportTheme}
                        disabled={!importInput.trim()}
                      >
                        Import Theme
                      </EnhancedButton>
                    </div>
                  </div>
                </div>
              </CardContent>
            </EnhancedCard>
          </div>
        )}
      </div>
    </div>
  );
};

export default ThemeSettings;