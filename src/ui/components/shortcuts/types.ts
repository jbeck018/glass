import type { 
  ShortcutAction, 
  KeyboardAccelerator, 
  Keybinds 
} from '../../../features/shortcuts/shortcutsService';

export interface ShortcutConfig {
  action: ShortcutAction;
  accelerator: KeyboardAccelerator;
  category: ShortcutCategory;
  description: string;
  displayName: string;
  isDefault: boolean;
  isCustom: boolean;
  conflict?: boolean;
}

export interface ShortcutCategory {
  id: string;
  name: string;
  displayName: string;
  description: string;
  icon: string;
  color: string;
}

export interface KeyCombination {
  key: string;
  modifiers: string[];
  display: string;
  valid: boolean;
}

export interface KeyboardLayoutProps {
  layout: 'qwerty' | 'dvorak' | 'colemak';
  highlightedKeys?: string[];
  pressedKeys?: string[];
  onKeyPress?: (key: string) => void;
}

export interface ShortcutRecordingState {
  isRecording: boolean;
  recordedKeys: string[];
  currentCombination: KeyCombination | null;
  validCombination: boolean;
  hasConflict: boolean;
  conflictWith?: ShortcutAction;
}

export interface ShortcutConflict {
  action1: ShortcutAction;
  action2: ShortcutAction;
  accelerator: KeyboardAccelerator;
  severity: 'error' | 'warning';
  description: string;
}

export interface ShortcutImportExportConfig {
  version: string;
  platform: string;
  timestamp: number;
  shortcuts: ShortcutConfig[];
  metadata: {
    name?: string;
    description?: string;
    author?: string;
    tags?: string[];
  };
}

export interface ShortcutEditorState {
  shortcuts: ShortcutConfig[];
  categories: ShortcutCategory[];
  searchQuery: string;
  selectedCategory: string | null;
  selectedShortcut: ShortcutAction | null;
  recordingState: ShortcutRecordingState;
  conflicts: ShortcutConflict[];
  hasUnsavedChanges: boolean;
  showConflicts: boolean;
  layout: KeyboardLayoutProps['layout'];
  viewMode: 'grid' | 'list' | 'keyboard';
}

export interface ShortcutEditorProps {
  initialShortcuts?: Partial<Keybinds>;
  onSave?: (shortcuts: Keybinds) => void;
  onCancel?: () => void;
  onReset?: () => void;
  onImport?: (config: ShortcutImportExportConfig) => void;
  onExport?: () => ShortcutImportExportConfig;
  className?: string;
  theme?: 'light' | 'dark' | 'auto';
  disabled?: boolean;
  readonly?: boolean;
}

// Keyboard layout definitions
export interface KeyDefinition {
  key: string;
  display?: string;
  code: string;
  width?: number;
  height?: number;
  x: number;
  y: number;
  category: 'letter' | 'number' | 'function' | 'modifier' | 'navigation' | 'special';
}

export interface KeyboardLayoutDefinition {
  name: string;
  keys: KeyDefinition[];
  modifiers: {
    [key: string]: {
      display: string;
      position: { x: number; y: number };
      width?: number;
    };
  };
}

// Search and filter types
export interface ShortcutFilter {
  category?: string;
  hasConflict?: boolean;
  isCustom?: boolean;
  isDefault?: boolean;
  modifiers?: string[];
  searchQuery?: string;
}

export interface ShortcutSearchResult {
  shortcut: ShortcutConfig;
  relevance: number;
  matchedFields: string[];
}

// Animation and interaction types
export interface KeyPressAnimation {
  key: string;
  startTime: number;
  duration: number;
  intensity: number;
}

export interface ShortcutPreview {
  action: ShortcutAction;
  oldAccelerator: KeyboardAccelerator;
  newAccelerator: KeyboardAccelerator;
  previewActive: boolean;
}

// Validation types
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
}

export interface ShortcutValidationRule {
  name: string;
  description: string;
  validate: (combination: KeyCombination, existingShortcuts: ShortcutConfig[]) => ValidationResult;
  severity: 'error' | 'warning' | 'info';
}

// Event types
export interface ShortcutEvent {
  type: 'shortcut-changed' | 'shortcut-added' | 'shortcut-removed' | 'conflict-detected' | 'recording-started' | 'recording-stopped';
  shortcut: ShortcutConfig;
  oldValue?: KeyboardAccelerator;
  newValue?: KeyboardAccelerator;
  conflicts?: ShortcutConflict[];
  timestamp: number;
}

export type ShortcutEventHandler = (event: ShortcutEvent) => void;