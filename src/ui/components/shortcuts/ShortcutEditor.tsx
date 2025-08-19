import * as React from 'react';
import { EnhancedButton } from '../EnhancedButton';
import { EnhancedModal } from '../EnhancedModal';
import { EnhancedSpinner } from '../EnhancedSpinner';
import { cn } from '../../lib/utils';
import type { 
  ShortcutEditorProps,
  ShortcutEditorState,
  ShortcutConfig,
  ShortcutConflict,
  ShortcutImportExportConfig,
  KeyCombination
} from './types';
import type { Keybinds } from '../../../features/shortcuts/shortcutsService';

// Import all the components we've created
import KeyboardLayout from './KeyboardLayout';
import ConflictDetector from './ConflictDetector';
import ShortcutRecorder from './ShortcutRecorder';
import ShortcutSearch from './ShortcutSearch';
import { ShortcutCategories, CategoryStats } from './ShortcutCategories';
import ImportExport from './ImportExport';

import { 
  createShortcutConfig,
  detectConflicts,
  DEFAULT_CATEGORIES,
  SHORTCUT_DEFINITIONS,
  normalizeAccelerator
} from './utils';

interface ShortcutItemProps {
  shortcut: ShortcutConfig;
  onEdit: () => void;
  onDelete?: () => void;
  onDuplicate?: () => void;
  className?: string;
}

const ShortcutItem: React.FC<ShortcutItemProps> = ({
  shortcut,
  onEdit,
  onDelete,
  onDuplicate,
  className
}) => {
  return (
    <div className={cn(
      'glass-bg border rounded-lg p-4 transition-all hover:border-white/30',
      {
        'border-red-400/50 bg-red-500/5': shortcut.conflict,
        'border-white/20': !shortcut.conflict,
      },
      className
    )}>
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <h3 className="font-semibold text-white/90 truncate">
              {shortcut.displayName}
            </h3>
            <div className="flex items-center gap-1">
              <span className="text-xs px-1.5 py-0.5 glass-bg-strong border border-white/20 rounded text-white/70">
                {shortcut.category.displayName}
              </span>
              {shortcut.isCustom && (
                <span className="text-xs px-1.5 py-0.5 border border-purple-400/40 bg-purple-500/20 rounded text-purple-300">
                  Custom
                </span>
              )}
              {shortcut.conflict && (
                <span className="text-xs px-1.5 py-0.5 border border-red-400/40 bg-red-500/20 rounded text-red-300">
                  Conflict
                </span>
              )}
            </div>
          </div>
          <p className="text-white/60 text-sm mb-2">
            {shortcut.description}
          </p>
          <kbd className="inline-block px-3 py-1.5 text-sm font-mono glass-bg-strong border border-white/30 rounded">
            {shortcut.accelerator}
          </kbd>
        </div>
        
        <div className="flex items-center gap-1 ml-4">
          {onDuplicate && (
            <EnhancedButton
              variant="glass-ghost"
              size="xs"
              onClick={onDuplicate}
              title="Duplicate shortcut"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
              </svg>
            </EnhancedButton>
          )}
          <EnhancedButton
            variant="glass-ghost"
            size="xs"
            onClick={onEdit}
            title="Edit shortcut"
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </EnhancedButton>
          {onDelete && shortcut.isCustom && (
            <EnhancedButton
              variant="glass-ghost"
              size="xs"
              onClick={onDelete}
              title="Delete shortcut"
              className="text-red-400 hover:text-red-300"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </EnhancedButton>
          )}
        </div>
      </div>
    </div>
  );
};

const EditShortcutModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  shortcut: ShortcutConfig | null;
  existingShortcuts: ShortcutConfig[];
  onSave: (accelerator: string) => void;
}> = ({ isOpen, onClose, shortcut, existingShortcuts, onSave }) => {
  const [newAccelerator, setNewAccelerator] = React.useState('');
  
  React.useEffect(() => {
    if (shortcut) {
      setNewAccelerator(shortcut.accelerator);
    }
  }, [shortcut]);
  
  const handleSave = () => {
    if (newAccelerator.trim()) {
      onSave(newAccelerator);
      onClose();
    }
  };
  
  if (!shortcut) return null;
  
  return (
    <EnhancedModal
      isOpen={isOpen}
      onClose={onClose}
      title={`Edit ${shortcut.displayName}`}
    >
      <div className="space-y-4">
        <div>
          <h3 className="text-sm font-medium text-white/90 mb-2">Current Shortcut</h3>
          <div className="glass-bg border border-white/20 rounded-lg p-3">
            <div className="text-white/80 mb-1">{shortcut.displayName}</div>
            <div className="text-white/60 text-sm mb-2">{shortcut.description}</div>
            <kbd className="px-2 py-1 text-sm font-mono glass-bg-strong border border-white/20 rounded">
              {shortcut.accelerator}
            </kbd>
          </div>
        </div>
        
        <ShortcutRecorder
          value={newAccelerator}
          onValueChange={setNewAccelerator}
          existingShortcuts={existingShortcuts.filter(s => s.action !== shortcut.action)}
          showValidation={true}
        />
        
        <div className="flex justify-end gap-2 pt-4 border-t border-white/10">
          <EnhancedButton
            variant="glass-outline"
            onClick={onClose}
          >
            Cancel
          </EnhancedButton>
          <EnhancedButton
            variant="glass-primary"
            onClick={handleSave}
            disabled={!newAccelerator.trim() || newAccelerator === shortcut.accelerator}
          >
            Save Changes
          </EnhancedButton>
        </div>
      </div>
    </EnhancedModal>
  );
};

const ResetDefaultsModal: React.FC<{
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  customCount: number;
}> = ({ isOpen, onClose, onConfirm, customCount }) => {
  return (
    <EnhancedModal
      isOpen={isOpen}
      onClose={onClose}
      title="Reset to Defaults"
    >
      <div className="space-y-4">
        <div className="glass-bg border border-yellow-400/30 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <svg className="w-6 h-6 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
            <div>
              <h3 className="font-semibold text-yellow-300">Warning</h3>
              <p className="text-yellow-400/80 text-sm mt-1">
                This action will reset all shortcuts to their default values.
              </p>
            </div>
          </div>
        </div>
        
        <div className="text-white/80">
          <p className="mb-2">This will:</p>
          <ul className="list-disc list-inside space-y-1 text-sm text-white/70">
            <li>Reset all shortcuts to platform defaults</li>
            <li>Remove all {customCount} custom shortcuts</li>
            <li>Clear any custom key bindings</li>
            <li>This action cannot be undone</li>
          </ul>
        </div>
        
        <div className="glass-bg-subtle border border-blue-400/30 rounded-lg p-3">
          <div className="text-sm text-blue-300">
            💡 Tip: Consider exporting your current configuration before resetting.
          </div>
        </div>
        
        <div className="flex justify-end gap-2 pt-4 border-t border-white/10">
          <EnhancedButton
            variant="glass-outline"
            onClick={onClose}
          >
            Cancel
          </EnhancedButton>
          <EnhancedButton
            variant="glass-danger"
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            Reset to Defaults
          </EnhancedButton>
        </div>
      </div>
    </EnhancedModal>
  );
};

export const ShortcutEditor: React.FC<ShortcutEditorProps> = ({
  initialShortcuts = {},
  onSave,
  onCancel,
  onReset,
  onImport,
  onExport,
  className,
  theme = 'dark',
  disabled = false,
  readonly = false
}) => {
  // Initialize state with default values
  const getDefaultShortcuts = React.useCallback((): ShortcutConfig[] => {
    // Get default shortcuts from the service (this would be injected in real app)
    const isMac = typeof window !== 'undefined' ? navigator.platform.includes('Mac') : false;
    const defaults: Keybinds = {
      moveUp: isMac ? 'Cmd+Up' : 'Ctrl+Up',
      moveDown: isMac ? 'Cmd+Down' : 'Ctrl+Down',
      moveLeft: isMac ? 'Cmd+Left' : 'Ctrl+Left',
      moveRight: isMac ? 'Cmd+Right' : 'Ctrl+Right',
      toggleVisibility: isMac ? 'Cmd+\\' : 'Ctrl+\\',
      toggleClickThrough: isMac ? 'Cmd+M' : 'Ctrl+M',
      nextStep: isMac ? 'Cmd+Enter' : 'Ctrl+Enter',
      manualScreenshot: isMac ? 'Cmd+Shift+S' : 'Ctrl+Shift+S',
      previousResponse: isMac ? 'Cmd+[' : 'Ctrl+[',
      nextResponse: isMac ? 'Cmd+]' : 'Ctrl+]',
      scrollUp: isMac ? 'Cmd+Shift+Up' : 'Ctrl+Shift+Up',
      scrollDown: isMac ? 'Cmd+Shift+Down' : 'Ctrl+Shift+Down',
    };
    
    return Object.entries(defaults).map(([action, accelerator]) =>
      createShortcutConfig(action as keyof Keybinds, accelerator, false)
    );
  }, []);
  
  const [state, setState] = React.useState<ShortcutEditorState>(() => {
    const defaultShortcuts = getDefaultShortcuts();
    
    // Merge with initial shortcuts
    const mergedShortcuts = defaultShortcuts.map(defaultShortcut => {
      const initialAccelerator = initialShortcuts[defaultShortcut.action];
      if (initialAccelerator && initialAccelerator !== defaultShortcut.accelerator) {
        return {
          ...defaultShortcut,
          accelerator: initialAccelerator,
          isDefault: false,
          isCustom: true
        };
      }
      return defaultShortcut;
    });
    
    const conflicts = detectConflicts(mergedShortcuts);
    mergedShortcuts.forEach(shortcut => {
      shortcut.conflict = conflicts.some(c => 
        c.action1 === shortcut.action || c.action2 === shortcut.action
      );
    });
    
    return {
      shortcuts: mergedShortcuts,
      categories: DEFAULT_CATEGORIES,
      searchQuery: '',
      selectedCategory: null,
      selectedShortcut: null,
      recordingState: {
        isRecording: false,
        recordedKeys: [],
        currentCombination: null,
        validCombination: true,
        hasConflict: false
      },
      conflicts,
      hasUnsavedChanges: false,
      showConflicts: false,
      layout: 'qwerty',
      viewMode: 'list'
    };
  });
  
  const [editingShortcut, setEditingShortcut] = React.useState<ShortcutConfig | null>(null);
  const [showResetModal, setShowResetModal] = React.useState(false);
  const [isLoading, setIsLoading] = React.useState(false);
  
  // Filter shortcuts based on search and category
  const [filteredShortcuts, setFilteredShortcuts] = React.useState(state.shortcuts);
  
  // Update conflicts when shortcuts change
  React.useEffect(() => {
    const conflicts = detectConflicts(state.shortcuts);
    const updatedShortcuts = state.shortcuts.map(shortcut => ({
      ...shortcut,
      conflict: conflicts.some(c => 
        c.action1 === shortcut.action || c.action2 === shortcut.action
      )
    }));
    
    if (JSON.stringify(conflicts) !== JSON.stringify(state.conflicts)) {
      setState(prev => ({
        ...prev,
        conflicts,
        shortcuts: updatedShortcuts
      }));
    }
  }, [state.shortcuts, state.conflicts]);
  
  // Handle shortcut editing
  const handleEditShortcut = React.useCallback((shortcut: ShortcutConfig) => {
    setEditingShortcut(shortcut);
  }, []);
  
  const handleSaveShortcut = React.useCallback((newAccelerator: string) => {
    if (!editingShortcut) return;
    
    const normalizedAccelerator = normalizeAccelerator(newAccelerator);
    
    setState(prev => ({
      ...prev,
      shortcuts: prev.shortcuts.map(s => 
        s.action === editingShortcut.action
          ? { ...s, accelerator: normalizedAccelerator, isCustom: true, isDefault: false }
          : s
      ),
      hasUnsavedChanges: true
    }));
    
    setEditingShortcut(null);
  }, [editingShortcut]);
  
  // Handle conflict resolution
  const handleResolveConflict = React.useCallback((
    conflict: ShortcutConflict,
    resolution: 'keep-first' | 'keep-second' | 'modify'
  ) => {
    setState(prev => {
      let updatedShortcuts = [...prev.shortcuts];
      
      if (resolution === 'keep-first') {
        // Clear the second shortcut
        updatedShortcuts = updatedShortcuts.map(s =>
          s.action === conflict.action2 ? { ...s, accelerator: '', isCustom: true } : s
        );
      } else if (resolution === 'keep-second') {
        // Clear the first shortcut
        updatedShortcuts = updatedShortcuts.map(s =>
          s.action === conflict.action1 ? { ...s, accelerator: '', isCustom: true } : s
        );
      } else {
        // Modify both - this would typically open edit dialogs
        // For now, we'll just mark them as needing attention
        console.log('Modify both shortcuts:', conflict);
      }
      
      return {
        ...prev,
        shortcuts: updatedShortcuts,
        hasUnsavedChanges: true
      };
    });
  }, []);
  
  // Handle import
  const handleImport = React.useCallback((
    importedShortcuts: ShortcutConfig[],
    metadata: ShortcutImportExportConfig['metadata']
  ) => {
    setState(prev => ({
      ...prev,
      shortcuts: [...prev.shortcuts, ...importedShortcuts],
      hasUnsavedChanges: true
    }));
  }, []);
  
  // Handle export
  const handleExport = React.useCallback((config: ShortcutImportExportConfig) => {
    onExport?.(config);
  }, [onExport]);
  
  // Handle reset to defaults
  const handleResetToDefaults = React.useCallback(() => {
    const defaultShortcuts = getDefaultShortcuts();
    setState(prev => ({
      ...prev,
      shortcuts: defaultShortcuts,
      hasUnsavedChanges: true
    }));
  }, [getDefaultShortcuts]);
  
  // Handle save
  const handleSave = React.useCallback(async () => {
    setIsLoading(true);
    
    try {
      const shortcutsToSave: Keybinds = state.shortcuts.reduce((acc, shortcut) => {
        if (shortcut.accelerator) {
          acc[shortcut.action] = shortcut.accelerator;
        }
        return acc;
      }, {} as Keybinds);
      
      await onSave?.(shortcutsToSave);
      
      setState(prev => ({ ...prev, hasUnsavedChanges: false }));
    } catch (error) {
      console.error('Failed to save shortcuts:', error);
    } finally {
      setIsLoading(false);
    }
  }, [state.shortcuts, onSave]);
  
  // Handle view mode change
  const handleViewModeChange = React.useCallback((mode: ShortcutEditorState['viewMode']) => {
    setState(prev => ({ ...prev, viewMode: mode }));
  }, []);
  
  const customShortcutsCount = state.shortcuts.filter(s => s.isCustom).length;
  const conflictsCount = state.conflicts.length;
  
  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-8">
        <EnhancedSpinner size="lg" />
      </div>
    );
  }
  
  return (
    <div className={cn('space-y-6', className)}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white/90">Keyboard Shortcuts</h1>
          <p className="text-white/60 mt-1">
            Customize your keyboard shortcuts and organize them by category
          </p>
        </div>
        
        <div className="flex items-center gap-3">
          {/* View mode toggles */}
          <div className="flex items-center glass-bg border border-white/20 rounded-lg p-1">
            <EnhancedButton
              variant={state.viewMode === 'list' ? 'glass-primary' : 'glass-ghost'}
              size="xs"
              onClick={() => handleViewModeChange('list')}
              title="List view"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
              </svg>
            </EnhancedButton>
            <EnhancedButton
              variant={state.viewMode === 'grid' ? 'glass-primary' : 'glass-ghost'}
              size="xs"
              onClick={() => handleViewModeChange('grid')}
              title="Grid view"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
              </svg>
            </EnhancedButton>
            <EnhancedButton
              variant={state.viewMode === 'keyboard' ? 'glass-primary' : 'glass-ghost'}
              size="xs"
              onClick={() => handleViewModeChange('keyboard')}
              title="Keyboard view"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
              </svg>
            </EnhancedButton>
          </div>
          
          <ImportExport
            shortcuts={state.shortcuts}
            onImport={handleImport}
            onExportComplete={handleExport}
            disabled={disabled}
          />
        </div>
      </div>
      
      {/* Status */}
      {(state.hasUnsavedChanges || conflictsCount > 0) && (
        <div className="flex items-center justify-between glass-bg border border-yellow-400/30 rounded-lg p-4">
          <div className="flex items-center gap-3">
            <svg className="w-5 h-5 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <div>
              <div className="text-yellow-300 font-medium">
                {state.hasUnsavedChanges && 'Unsaved changes'}
                {state.hasUnsavedChanges && conflictsCount > 0 && ' • '}
                {conflictsCount > 0 && `${conflictsCount} conflict${conflictsCount > 1 ? 's' : ''}`}
              </div>
              <div className="text-yellow-400/80 text-sm">
                {state.hasUnsavedChanges && 'Remember to save your changes'}
                {conflictsCount > 0 && ' • Resolve conflicts to prevent issues'}
              </div>
            </div>
          </div>
          
          <div className="flex items-center gap-2">
            {conflictsCount > 0 && (
              <EnhancedButton
                variant="glass-outline"
                size="sm"
                onClick={() => setState(prev => ({ ...prev, showConflicts: true }))}
              >
                View Conflicts
              </EnhancedButton>
            )}
            {state.hasUnsavedChanges && !readonly && (
              <EnhancedButton
                variant="glass-primary"
                size="sm"
                onClick={handleSave}
                disabled={disabled}
              >
                Save Changes
              </EnhancedButton>
            )}
          </div>
        </div>
      )}
      
      {/* Search and filters */}
      <ShortcutSearch
        shortcuts={state.shortcuts}
        onFilterChange={setFilteredShortcuts}
        categories={state.categories}
      />
      
      {/* Categories */}
      <ShortcutCategories
        shortcuts={filteredShortcuts}
        categories={state.categories}
        selectedCategory={state.selectedCategory}
        onCategorySelect={(categoryId) => 
          setState(prev => ({ ...prev, selectedCategory: categoryId }))
        }
        orientation="horizontal"
        showCounts={true}
      />
      
      {/* Content based on view mode */}
      {state.viewMode === 'keyboard' && (
        <KeyboardLayout
          layout={state.layout}
          shortcuts={filteredShortcuts}
          scale={0.8}
          showLabels={false}
        />
      )}
      
      {(state.viewMode === 'list' || state.viewMode === 'grid') && (
        <div className={cn(
          'grid gap-4',
          state.viewMode === 'grid' ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3' : 'grid-cols-1'
        )}>
          {filteredShortcuts.map(shortcut => (
            <ShortcutItem
              key={shortcut.action}
              shortcut={shortcut}
              onEdit={() => handleEditShortcut(shortcut)}
              onDelete={shortcut.isCustom ? () => {
                setState(prev => ({
                  ...prev,
                  shortcuts: prev.shortcuts.filter(s => s.action !== shortcut.action),
                  hasUnsavedChanges: true
                }));
              } : undefined}
              onDuplicate={() => {
                // This would create a custom version of the shortcut
                console.log('Duplicate shortcut:', shortcut);
              }}
            />
          ))}
        </div>
      )}
      
      {filteredShortcuts.length === 0 && (
        <div className="text-center py-12">
          <svg className="w-16 h-16 text-white/20 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
          <h3 className="text-lg font-semibold text-white/70 mb-2">No shortcuts found</h3>
          <p className="text-white/50">Try adjusting your search or filter criteria</p>
        </div>
      )}
      
      {/* Conflict detection */}
      <ConflictDetector
        shortcuts={state.shortcuts}
        onResolveConflict={handleResolveConflict}
        showInline={false}
      />
      
      {/* Footer actions */}
      <div className="flex items-center justify-between pt-6 border-t border-white/10">
        <div className="flex items-center gap-3">
          <EnhancedButton
            variant="glass-danger"
            onClick={() => setShowResetModal(true)}
            disabled={disabled || readonly}
          >
            Reset to Defaults
          </EnhancedButton>
        </div>
        
        <div className="flex items-center gap-3">
          {onCancel && (
            <EnhancedButton
              variant="glass-outline"
              onClick={onCancel}
              disabled={disabled}
            >
              Cancel
            </EnhancedButton>
          )}
          <EnhancedButton
            variant="glass-primary"
            onClick={handleSave}
            disabled={disabled || readonly || !state.hasUnsavedChanges}
            loading={isLoading}
          >
            Save Changes
          </EnhancedButton>
        </div>
      </div>
      
      {/* Edit shortcut modal */}
      <EditShortcutModal
        isOpen={editingShortcut !== null}
        onClose={() => setEditingShortcut(null)}
        shortcut={editingShortcut}
        existingShortcuts={state.shortcuts}
        onSave={handleSaveShortcut}
      />
      
      {/* Reset confirmation modal */}
      <ResetDefaultsModal
        isOpen={showResetModal}
        onClose={() => setShowResetModal(false)}
        onConfirm={handleResetToDefaults}
        customCount={customShortcutsCount}
      />
    </div>
  );
};

export default ShortcutEditor;