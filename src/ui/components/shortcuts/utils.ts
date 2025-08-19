import type { 
  ShortcutAction, 
  KeyboardAccelerator 
} from '../../../features/shortcuts/shortcutsService';
import type {
  ShortcutConfig,
  ShortcutCategory,
  KeyCombination,
  ShortcutConflict,
  KeyDefinition,
  KeyboardLayoutDefinition,
  ShortcutFilter,
  ShortcutSearchResult,
  ValidationResult,
  ShortcutImportExportConfig
} from './types';

// Default categories for organizing shortcuts
export const DEFAULT_CATEGORIES: ShortcutCategory[] = [
  {
    id: 'window',
    name: 'window',
    displayName: 'Window Management',
    description: 'Controls for window positioning, visibility, and behavior',
    icon: '🪟',
    color: 'blue'
  },
  {
    id: 'navigation',
    name: 'navigation',
    displayName: 'Navigation',
    description: 'Movement and navigation shortcuts',
    icon: '🧭',
    color: 'green'
  },
  {
    id: 'interaction',
    name: 'interaction',
    displayName: 'Interaction',
    description: 'User interaction and response navigation',
    icon: '🎯',
    color: 'purple'
  },
  {
    id: 'capture',
    name: 'capture',
    displayName: 'Capture & Recording',
    description: 'Screenshot and recording controls',
    icon: '📷',
    color: 'red'
  },
  {
    id: 'system',
    name: 'system',
    displayName: 'System',
    description: 'System-level shortcuts and controls',
    icon: '⚙️',
    color: 'gray'
  }
];

// Map actions to categories and descriptions
export const SHORTCUT_DEFINITIONS: Record<ShortcutAction, {
  category: string;
  displayName: string;
  description: string;
}> = {
  toggleVisibility: {
    category: 'window',
    displayName: 'Toggle Window Visibility',
    description: 'Show or hide all application windows'
  },
  toggleClickThrough: {
    category: 'window',
    displayName: 'Toggle Click-Through Mode',
    description: 'Enable or disable click-through for windows'
  },
  moveUp: {
    category: 'navigation',
    displayName: 'Move Window Up',
    description: 'Move the active window upward'
  },
  moveDown: {
    category: 'navigation',
    displayName: 'Move Window Down',
    description: 'Move the active window downward'
  },
  moveLeft: {
    category: 'navigation',
    displayName: 'Move Window Left',
    description: 'Move the active window to the left'
  },
  moveRight: {
    category: 'navigation',
    displayName: 'Move Window Right',
    description: 'Move the active window to the right'
  },
  nextStep: {
    category: 'interaction',
    displayName: 'Next Step',
    description: 'Proceed to the next step or action'
  },
  previousResponse: {
    category: 'interaction',
    displayName: 'Previous Response',
    description: 'Navigate to the previous response'
  },
  nextResponse: {
    category: 'interaction',
    displayName: 'Next Response',
    description: 'Navigate to the next response'
  },
  scrollUp: {
    category: 'interaction',
    displayName: 'Scroll Response Up',
    description: 'Scroll up in the response window'
  },
  scrollDown: {
    category: 'interaction',
    displayName: 'Scroll Response Down',
    description: 'Scroll down in the response window'
  },
  manualScreenshot: {
    category: 'capture',
    displayName: 'Manual Screenshot',
    description: 'Capture a screenshot manually'
  }
};

// Keyboard layout definitions
export const QWERTY_LAYOUT: KeyboardLayoutDefinition = {
  name: 'QWERTY',
  keys: [
    // Function row
    { key: 'F1', code: 'F1', x: 0, y: 0, category: 'function' },
    { key: 'F2', code: 'F2', x: 1, y: 0, category: 'function' },
    { key: 'F3', code: 'F3', x: 2, y: 0, category: 'function' },
    { key: 'F4', code: 'F4', x: 3, y: 0, category: 'function' },
    { key: 'F5', code: 'F5', x: 4.5, y: 0, category: 'function' },
    { key: 'F6', code: 'F6', x: 5.5, y: 0, category: 'function' },
    { key: 'F7', code: 'F7', x: 6.5, y: 0, category: 'function' },
    { key: 'F8', code: 'F8', x: 7.5, y: 0, category: 'function' },
    { key: 'F9', code: 'F9', x: 9, y: 0, category: 'function' },
    { key: 'F10', code: 'F10', x: 10, y: 0, category: 'function' },
    { key: 'F11', code: 'F11', x: 11, y: 0, category: 'function' },
    { key: 'F12', code: 'F12', x: 12, y: 0, category: 'function' },
    
    // Number row
    { key: '`', display: '~', code: 'Backquote', x: 0, y: 1.5, category: 'special' },
    { key: '1', display: '!', code: 'Digit1', x: 1, y: 1.5, category: 'number' },
    { key: '2', display: '@', code: 'Digit2', x: 2, y: 1.5, category: 'number' },
    { key: '3', display: '#', code: 'Digit3', x: 3, y: 1.5, category: 'number' },
    { key: '4', display: '$', code: 'Digit4', x: 4, y: 1.5, category: 'number' },
    { key: '5', display: '%', code: 'Digit5', x: 5, y: 1.5, category: 'number' },
    { key: '6', display: '^', code: 'Digit6', x: 6, y: 1.5, category: 'number' },
    { key: '7', display: '&', code: 'Digit7', x: 7, y: 1.5, category: 'number' },
    { key: '8', display: '*', code: 'Digit8', x: 8, y: 1.5, category: 'number' },
    { key: '9', display: '(', code: 'Digit9', x: 9, y: 1.5, category: 'number' },
    { key: '0', display: ')', code: 'Digit0', x: 10, y: 1.5, category: 'number' },
    { key: '-', display: '_', code: 'Minus', x: 11, y: 1.5, category: 'special' },
    { key: '=', display: '+', code: 'Equal', x: 12, y: 1.5, category: 'special' },
    
    // QWERTY row
    { key: 'Q', code: 'KeyQ', x: 1.5, y: 2.5, category: 'letter' },
    { key: 'W', code: 'KeyW', x: 2.5, y: 2.5, category: 'letter' },
    { key: 'E', code: 'KeyE', x: 3.5, y: 2.5, category: 'letter' },
    { key: 'R', code: 'KeyR', x: 4.5, y: 2.5, category: 'letter' },
    { key: 'T', code: 'KeyT', x: 5.5, y: 2.5, category: 'letter' },
    { key: 'Y', code: 'KeyY', x: 6.5, y: 2.5, category: 'letter' },
    { key: 'U', code: 'KeyU', x: 7.5, y: 2.5, category: 'letter' },
    { key: 'I', code: 'KeyI', x: 8.5, y: 2.5, category: 'letter' },
    { key: 'O', code: 'KeyO', x: 9.5, y: 2.5, category: 'letter' },
    { key: 'P', code: 'KeyP', x: 10.5, y: 2.5, category: 'letter' },
    { key: '[', display: '{', code: 'BracketLeft', x: 11.5, y: 2.5, category: 'special' },
    { key: ']', display: '}', code: 'BracketRight', x: 12.5, y: 2.5, category: 'special' },
    { key: '\\', display: '|', code: 'Backslash', x: 13.5, y: 2.5, category: 'special' },
    
    // ASDF row
    { key: 'A', code: 'KeyA', x: 1.75, y: 3.5, category: 'letter' },
    { key: 'S', code: 'KeyS', x: 2.75, y: 3.5, category: 'letter' },
    { key: 'D', code: 'KeyD', x: 3.75, y: 3.5, category: 'letter' },
    { key: 'F', code: 'KeyF', x: 4.75, y: 3.5, category: 'letter' },
    { key: 'G', code: 'KeyG', x: 5.75, y: 3.5, category: 'letter' },
    { key: 'H', code: 'KeyH', x: 6.75, y: 3.5, category: 'letter' },
    { key: 'J', code: 'KeyJ', x: 7.75, y: 3.5, category: 'letter' },
    { key: 'K', code: 'KeyK', x: 8.75, y: 3.5, category: 'letter' },
    { key: 'L', code: 'KeyL', x: 9.75, y: 3.5, category: 'letter' },
    { key: ';', display: ':', code: 'Semicolon', x: 10.75, y: 3.5, category: 'special' },
    { key: "'", display: '"', code: 'Quote', x: 11.75, y: 3.5, category: 'special' },
    
    // ZXCV row
    { key: 'Z', code: 'KeyZ', x: 2.25, y: 4.5, category: 'letter' },
    { key: 'X', code: 'KeyX', x: 3.25, y: 4.5, category: 'letter' },
    { key: 'C', code: 'KeyC', x: 4.25, y: 4.5, category: 'letter' },
    { key: 'V', code: 'KeyV', x: 5.25, y: 4.5, category: 'letter' },
    { key: 'B', code: 'KeyB', x: 6.25, y: 4.5, category: 'letter' },
    { key: 'N', code: 'KeyN', x: 7.25, y: 4.5, category: 'letter' },
    { key: 'M', code: 'KeyM', x: 8.25, y: 4.5, category: 'letter' },
    { key: ',', display: '<', code: 'Comma', x: 9.25, y: 4.5, category: 'special' },
    { key: '.', display: '>', code: 'Period', x: 10.25, y: 4.5, category: 'special' },
    { key: '/', display: '?', code: 'Slash', x: 11.25, y: 4.5, category: 'special' },
    
    // Arrow keys
    { key: '↑', code: 'ArrowUp', x: 15, y: 3, category: 'navigation' },
    { key: '←', code: 'ArrowLeft', x: 14, y: 4, category: 'navigation' },
    { key: '↓', code: 'ArrowDown', x: 15, y: 4, category: 'navigation' },
    { key: '→', code: 'ArrowRight', x: 16, y: 4, category: 'navigation' },
  ],
  modifiers: {
    Control: { display: 'Ctrl', position: { x: 0, y: 4.5 }, width: 2 },
    Alt: { display: 'Alt', position: { x: 2.5, y: 5.5 }, width: 1.5 },
    Meta: { display: 'Cmd', position: { x: 4, y: 5.5 }, width: 1.5 },
    Shift: { display: 'Shift', position: { x: 0, y: 4.5 }, width: 2 },
    Space: { display: 'Space', position: { x: 4, y: 5.5 }, width: 6 },
  }
};

// Utility functions
export const parseAccelerator = (accelerator: KeyboardAccelerator): KeyCombination => {
  const parts = accelerator.split('+');
  const modifiers: string[] = [];
  let key = '';
  
  for (const part of parts) {
    const normalizedPart = part.trim();
    if (['Ctrl', 'Control', 'Cmd', 'Command', 'Meta', 'Alt', 'Option', 'Shift'].includes(normalizedPart)) {
      modifiers.push(normalizedPart);
    } else {
      key = normalizedPart;
    }
  }
  
  return {
    key,
    modifiers,
    display: accelerator,
    valid: key.length > 0
  };
};

export const formatAccelerator = (combination: KeyCombination): KeyboardAccelerator => {
  const platform = process.platform;
  const isMac = platform === 'darwin';
  
  const formatModifier = (mod: string): string => {
    switch (mod.toLowerCase()) {
      case 'ctrl':
      case 'control':
        return isMac ? '⌘' : 'Ctrl';
      case 'cmd':
      case 'command':
      case 'meta':
        return isMac ? '⌘' : 'Ctrl';
      case 'alt':
      case 'option':
        return isMac ? '⌥' : 'Alt';
      case 'shift':
        return isMac ? '⇧' : 'Shift';
      default:
        return mod;
    }
  };
  
  const formattedModifiers = combination.modifiers.map(formatModifier);
  const separator = isMac ? '' : '+';
  
  if (formattedModifiers.length === 0) {
    return combination.key;
  }
  
  return `${formattedModifiers.join(separator)}${separator}${combination.key}`;
};

export const normalizeAccelerator = (accelerator: KeyboardAccelerator): KeyboardAccelerator => {
  const combination = parseAccelerator(accelerator);
  return formatAccelerator(combination);
};

export const detectConflicts = (shortcuts: ShortcutConfig[]): ShortcutConflict[] => {
  const conflicts: ShortcutConflict[] = [];
  const acceleratorMap = new Map<KeyboardAccelerator, ShortcutAction[]>();
  
  // Group shortcuts by accelerator
  shortcuts.forEach(shortcut => {
    const normalizedAccelerator = normalizeAccelerator(shortcut.accelerator);
    if (!acceleratorMap.has(normalizedAccelerator)) {
      acceleratorMap.set(normalizedAccelerator, []);
    }
    acceleratorMap.get(normalizedAccelerator)!.push(shortcut.action);
  });
  
  // Find conflicts
  acceleratorMap.forEach((actions, accelerator) => {
    if (actions.length > 1) {
      for (let i = 0; i < actions.length - 1; i++) {
        for (let j = i + 1; j < actions.length; j++) {
          conflicts.push({
            action1: actions[i],
            action2: actions[j],
            accelerator,
            severity: 'error',
            description: `Both "${SHORTCUT_DEFINITIONS[actions[i]].displayName}" and "${SHORTCUT_DEFINITIONS[actions[j]].displayName}" use the same shortcut`
          });
        }
      }
    }
  });
  
  return conflicts;
};

export const filterShortcuts = (
  shortcuts: ShortcutConfig[],
  filter: ShortcutFilter
): ShortcutConfig[] => {
  return shortcuts.filter(shortcut => {
    if (filter.category && shortcut.category.id !== filter.category) {
      return false;
    }
    
    if (filter.hasConflict !== undefined && shortcut.conflict !== filter.hasConflict) {
      return false;
    }
    
    if (filter.isCustom !== undefined && shortcut.isCustom !== filter.isCustom) {
      return false;
    }
    
    if (filter.isDefault !== undefined && shortcut.isDefault !== filter.isDefault) {
      return false;
    }
    
    if (filter.searchQuery) {
      const query = filter.searchQuery.toLowerCase();
      const searchableText = [
        shortcut.displayName,
        shortcut.description,
        shortcut.accelerator,
        shortcut.category.displayName
      ].join(' ').toLowerCase();
      
      if (!searchableText.includes(query)) {
        return false;
      }
    }
    
    return true;
  });
};

export const searchShortcuts = (
  shortcuts: ShortcutConfig[],
  query: string
): ShortcutSearchResult[] => {
  if (!query.trim()) {
    return shortcuts.map(shortcut => ({
      shortcut,
      relevance: 1,
      matchedFields: []
    }));
  }
  
  const queryWords = query.toLowerCase().split(/\s+/);
  
  return shortcuts
    .map(shortcut => {
      let relevance = 0;
      const matchedFields: string[] = [];
      
      // Check display name (highest weight)
      if (shortcut.displayName.toLowerCase().includes(query.toLowerCase())) {
        relevance += 10;
        matchedFields.push('displayName');
      }
      
      // Check accelerator (high weight)
      if (shortcut.accelerator.toLowerCase().includes(query.toLowerCase())) {
        relevance += 8;
        matchedFields.push('accelerator');
      }
      
      // Check description (medium weight)
      if (shortcut.description.toLowerCase().includes(query.toLowerCase())) {
        relevance += 5;
        matchedFields.push('description');
      }
      
      // Check category (low weight)
      if (shortcut.category.displayName.toLowerCase().includes(query.toLowerCase())) {
        relevance += 2;
        matchedFields.push('category');
      }
      
      // Bonus for exact matches
      queryWords.forEach(word => {
        if (shortcut.displayName.toLowerCase().includes(word)) relevance += 1;
        if (shortcut.accelerator.toLowerCase() === word) relevance += 5;
      });
      
      return {
        shortcut,
        relevance,
        matchedFields
      };
    })
    .filter(result => result.relevance > 0)
    .sort((a, b) => b.relevance - a.relevance);
};

export const validateShortcut = (
  combination: KeyCombination,
  existingShortcuts: ShortcutConfig[]
): ValidationResult => {
  const errors: string[] = [];
  const warnings: string[] = [];
  const suggestions: string[] = [];
  
  // Check if key combination is valid
  if (!combination.valid || !combination.key) {
    errors.push('Please provide a valid key combination');
  }
  
  // Check for conflicts
  const normalizedAccelerator = formatAccelerator(combination);
  const conflictingShortcuts = existingShortcuts.filter(
    s => normalizeAccelerator(s.accelerator) === normalizedAccelerator
  );
  
  if (conflictingShortcuts.length > 0) {
    errors.push(`This combination conflicts with: ${conflictingShortcuts.map(s => s.displayName).join(', ')}`);
  }
  
  // Check for modifier requirements
  if (combination.modifiers.length === 0 && combination.key.length === 1) {
    warnings.push('Consider adding modifiers (Ctrl, Alt, Cmd) to avoid conflicts with text input');
  }
  
  // Platform-specific suggestions
  const isMac = process.platform === 'darwin';
  if (!isMac && combination.modifiers.includes('Cmd')) {
    suggestions.push('On Windows/Linux, consider using Ctrl instead of Cmd');
  }
  
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    suggestions
  };
};

export const exportShortcuts = (
  shortcuts: ShortcutConfig[],
  metadata: ShortcutImportExportConfig['metadata'] = {}
): ShortcutImportExportConfig => {
  return {
    version: '1.0.0',
    platform: process.platform,
    timestamp: Date.now(),
    shortcuts,
    metadata: {
      name: 'MindStream Glass Shortcuts',
      description: 'Exported keyboard shortcuts configuration',
      ...metadata
    }
  };
};

export const importShortcuts = (
  configData: string
): { shortcuts: ShortcutConfig[]; errors: string[] } => {
  const errors: string[] = [];
  
  try {
    const config: ShortcutImportExportConfig = JSON.parse(configData);
    
    // Validate structure
    if (!config.shortcuts || !Array.isArray(config.shortcuts)) {
      errors.push('Invalid configuration format: shortcuts array not found');
      return { shortcuts: [], errors };
    }
    
    // Validate each shortcut
    const validShortcuts: ShortcutConfig[] = [];
    config.shortcuts.forEach((shortcut, index) => {
      if (!shortcut.action || !shortcut.accelerator) {
        errors.push(`Shortcut at index ${index} is missing required fields`);
        return;
      }
      
      // Find matching category
      const category = DEFAULT_CATEGORIES.find(
        cat => cat.id === shortcut.category?.id
      ) || DEFAULT_CATEGORIES[0];
      
      validShortcuts.push({
        ...shortcut,
        category,
        isCustom: true,
        isDefault: false
      });
    });
    
    return { shortcuts: validShortcuts, errors };
  } catch (error) {
    errors.push('Failed to parse configuration file: ' + (error instanceof Error ? error.message : 'Unknown error'));
    return { shortcuts: [], errors };
  }
};

export const createShortcutConfig = (
  action: ShortcutAction,
  accelerator: KeyboardAccelerator,
  isCustom = false
): ShortcutConfig => {
  const definition = SHORTCUT_DEFINITIONS[action];
  const category = DEFAULT_CATEGORIES.find(cat => cat.id === definition.category) || DEFAULT_CATEGORIES[0];
  
  return {
    action,
    accelerator,
    category,
    description: definition.description,
    displayName: definition.displayName,
    isDefault: !isCustom,
    isCustom,
    conflict: false
  };
};

export const getKeyDisplayName = (key: string): string => {
  const keyMap: Record<string, string> = {
    ' ': 'Space',
    'ArrowUp': '↑',
    'ArrowDown': '↓',
    'ArrowLeft': '←',
    'ArrowRight': '→',
    'Enter': '↵',
    'Escape': 'Esc',
    'Backspace': '⌫',
    'Tab': '⇥',
    'Delete': '⌦',
    'Home': '↖',
    'End': '↘',
    'PageUp': '⇞',
    'PageDown': '⇟',
    'Insert': 'Ins'
  };
  
  return keyMap[key] || key;
};