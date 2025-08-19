// Main components
export { ShortcutEditor as default } from './ShortcutEditor';
export { ShortcutEditor } from './ShortcutEditor';

// Individual components
export { default as KeyboardLayout } from './KeyboardLayout';
export { default as ConflictDetector } from './ConflictDetector';
export { default as ShortcutRecorder } from './ShortcutRecorder';
export { default as ShortcutSearch } from './ShortcutSearch';
export { default as ShortcutCategories, CategoryStats } from './ShortcutCategories';
export { default as ImportExport } from './ImportExport';

// Types
export type {
  ShortcutConfig,
  ShortcutCategory,
  ShortcutConflict,
  ShortcutImportExportConfig,
  ShortcutEditorProps,
  ShortcutEditorState,
  KeyCombination,
  KeyboardLayoutProps,
  ShortcutRecordingState,
  ShortcutFilter,
  ShortcutSearchResult,
  ValidationResult,
  ShortcutEvent,
  ShortcutEventHandler
} from './types';

// Utilities
export {
  DEFAULT_CATEGORIES,
  SHORTCUT_DEFINITIONS,
  QWERTY_LAYOUT,
  parseAccelerator,
  formatAccelerator,
  normalizeAccelerator,
  detectConflicts,
  filterShortcuts,
  searchShortcuts,
  validateShortcut,
  exportShortcuts,
  importShortcuts,
  createShortcutConfig,
  getKeyDisplayName
} from './utils';

// Re-export shortcut service types for convenience
export type {
  ShortcutAction,
  KeyboardAccelerator,
  Keybinds,
  PartialKeybinds,
  KeybindRecord,
  WindowName,
  MovementDirection
} from '../../../features/shortcuts/shortcutsService';