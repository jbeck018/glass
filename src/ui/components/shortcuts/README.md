# Keyboard Shortcuts Editor

A comprehensive, visually appealing keyboard shortcuts editor UI for MindStream Glass with glassmorphism design.

## Features

### ✨ Core Functionality
- **Visual keyboard shortcuts editor** - Intuitive interface for managing shortcuts
- **Keyboard layout visualization** - Interactive keyboard with highlighted shortcuts
- **Conflict detection** - Automatic detection and resolution of duplicate shortcuts
- **Live recording** - Record new shortcuts by pressing key combinations
- **Search and filter** - Powerful search with category-based filtering
- **Import/export** - Save and share shortcut configurations
- **Categories organization** - Organized shortcuts by functional categories
- **Reset to defaults** - Restore platform-specific default shortcuts

### 🎨 Design Features
- **Glassmorphism UI** - Translucent glass effects with backdrop blur
- **Responsive design** - Works on all screen sizes
- **Accessibility compliant** - Full keyboard navigation and screen reader support
- **Smooth animations** - Micro-interactions and transitions
- **Dark theme optimized** - Designed for dark environments

### 🔧 Technical Features
- **TypeScript** - Full type safety and IntelliSense
- **Modular architecture** - Composable components
- **Platform-aware** - Mac vs Windows/Linux key mappings
- **Validation system** - Smart conflict detection and suggestions
- **Export formats** - JSON (importable) and human-readable text

## Components

### ShortcutEditor
Main editor component that orchestrates all functionality.

```tsx
import { ShortcutEditor } from './components/shortcuts';

<ShortcutEditor
  initialShortcuts={currentShortcuts}
  onSave={(shortcuts) => console.log('Saved:', shortcuts)}
  onCancel={() => console.log('Cancelled')}
  onReset={() => console.log('Reset to defaults')}
/>
```

### KeyboardLayout
Interactive keyboard visualization with shortcut highlighting.

```tsx
import { KeyboardLayout } from './components/shortcuts';

<KeyboardLayout
  shortcuts={shortcuts}
  layout="qwerty"
  scale={0.8}
  onKeyPress={(key) => console.log('Key pressed:', key)}
  highlightedKeys={['Ctrl', 'Enter']}
/>
```

### ShortcutRecorder
Live shortcut recording component with validation.

```tsx
import { ShortcutRecorder } from './components/shortcuts';

<ShortcutRecorder
  value={currentShortcut}
  onValueChange={setShortcut}
  existingShortcuts={allShortcuts}
  showValidation={true}
  autoStop={true}
/>
```

### ConflictDetector
Automatic conflict detection with resolution suggestions.

```tsx
import { ConflictDetector } from './components/shortcuts';

<ConflictDetector
  shortcuts={shortcuts}
  onResolveConflict={(conflict, resolution) => 
    handleConflictResolution(conflict, resolution)
  }
  autoDetect={true}
  showInline={true}
/>
```

### ShortcutSearch
Advanced search and filtering functionality.

```tsx
import { ShortcutSearch } from './components/shortcuts';

<ShortcutSearch
  shortcuts={shortcuts}
  onFilterChange={setFilteredShortcuts}
  onSearchResults={setSearchResults}
  categories={categories}
/>
```

### ShortcutCategories
Category-based organization and navigation.

```tsx
import { ShortcutCategories } from './components/shortcuts';

<ShortcutCategories
  shortcuts={shortcuts}
  selectedCategory={selectedCategory}
  onCategorySelect={setSelectedCategory}
  orientation="horizontal"
  showCounts={true}
/>
```

### ImportExport
Configuration import/export functionality.

```tsx
import { ImportExport } from './components/shortcuts';

<ImportExport
  shortcuts={shortcuts}
  onImport={(shortcuts, metadata) => handleImport(shortcuts, metadata)}
  onExportComplete={(config) => handleExport(config)}
/>
```

## Usage Examples

### Basic Setup
```tsx
import React, { useState } from 'react';
import { ShortcutEditor } from './components/shortcuts';
import type { Keybinds } from './features/shortcuts/shortcutsService';

const ShortcutsPage: React.FC = () => {
  const [shortcuts, setShortcuts] = useState<Partial<Keybinds>>({});
  
  return (
    <ShortcutEditor
      initialShortcuts={shortcuts}
      onSave={(newShortcuts) => {
        setShortcuts(newShortcuts);
        // Save to your backend/storage
        saveShortcuts(newShortcuts);
      }}
      onCancel={() => {
        // Handle cancellation
        window.history.back();
      }}
      onReset={() => {
        // Reset to defaults
        setShortcuts({});
      }}
    />
  );
};
```

### Custom Integration
```tsx
import { 
  ShortcutRecorder, 
  ConflictDetector,
  validateShortcut,
  createShortcutConfig 
} from './components/shortcuts';

const CustomShortcutManager: React.FC = () => {
  const [shortcuts, setShortcuts] = useState<ShortcutConfig[]>([]);
  const [recording, setRecording] = useState('');
  
  const handleNewShortcut = (accelerator: string) => {
    const validation = validateShortcut(
      parseAccelerator(accelerator),
      shortcuts
    );
    
    if (validation.valid) {
      const newShortcut = createShortcutConfig('customAction', accelerator, true);
      setShortcuts(prev => [...prev, newShortcut]);
    }
  };
  
  return (
    <div className="space-y-6">
      <ShortcutRecorder
        value={recording}
        onValueChange={setRecording}
        onRecordingEnd={(combination) => {
          if (combination?.valid) {
            handleNewShortcut(formatAccelerator(combination));
          }
        }}
        existingShortcuts={shortcuts}
        showValidation={true}
      />
      
      <ConflictDetector
        shortcuts={shortcuts}
        onResolveConflict={(conflict, resolution) => {
          // Handle conflict resolution
          resolveShortcutConflict(conflict, resolution);
        }}
      />
    </div>
  );
};
```

### Export Configuration
```tsx
import { exportShortcuts, importShortcuts } from './components/shortcuts';

// Export current shortcuts
const handleExport = () => {
  const config = exportShortcuts(shortcuts, {
    name: 'My Custom Shortcuts',
    description: 'Personal MindStream Glass shortcuts',
    author: 'User Name',
    tags: ['productivity', 'custom']
  });
  
  // Download as file
  const blob = new Blob([JSON.stringify(config, null, 2)], { 
    type: 'application/json' 
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'mindstream-shortcuts.json';
  a.click();
};

// Import shortcuts
const handleImport = (configData: string) => {
  const { shortcuts: importedShortcuts, errors } = importShortcuts(configData);
  
  if (errors.length === 0) {
    setShortcuts(prev => [...prev, ...importedShortcuts]);
  } else {
    console.error('Import errors:', errors);
  }
};
```

## Styling

The components use Tailwind CSS with custom glass effect classes:

```css
/* Custom glass effects (already included in your theme) */
.glass-bg {
  background: rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
}

.glass-bg-subtle {
  background: rgba(255, 255, 255, 0.04);
  backdrop-filter: blur(8px);
}

.glass-bg-strong {
  background: rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(16px);
}

.glass-border {
  border: 1px solid rgba(255, 255, 255, 0.15);
}

.shadow-glow {
  box-shadow: 0 8px 32px rgba(255, 255, 255, 0.1);
}
```

## Accessibility

All components include comprehensive accessibility features:

- **Keyboard navigation** - Full keyboard support
- **Screen reader support** - ARIA labels and descriptions
- **Focus management** - Proper focus trapping and indication
- **High contrast support** - Works with system preferences
- **Reduced motion** - Respects user motion preferences

## TypeScript Support

Full TypeScript support with comprehensive type definitions:

```typescript
import type {
  ShortcutConfig,
  ShortcutCategory,
  ShortcutConflict,
  KeyCombination,
  ValidationResult,
  ShortcutImportExportConfig
} from './components/shortcuts';
```

## Platform Support

The editor automatically detects and adapts to different platforms:

- **macOS** - Uses Cmd key combinations and Mac-style formatting
- **Windows/Linux** - Uses Ctrl key combinations and standard formatting
- **Key visualization** - Platform-appropriate modifier key display

## Integration with MindStream Glass

The shortcuts editor integrates seamlessly with the existing MindStream Glass shortcut system:

1. **Service Integration** - Works with `shortcutsService.ts`
2. **Database Storage** - Saves to the existing SQLite/Firebase repositories
3. **Window Management** - Integrates with window management shortcuts
4. **Theme Consistency** - Uses the same glassmorphism design language

## Performance

- **Virtualized lists** - Efficient rendering for large shortcut collections
- **Debounced search** - Optimized search performance
- **Memoized components** - Prevents unnecessary re-renders
- **Lazy loading** - Components load on demand
- **Conflict detection** - Efficient O(n) conflict detection algorithm

## Browser Support

- Chrome 90+
- Firefox 88+
- Safari 14+
- Edge 90+

Requires support for:
- CSS `backdrop-filter`
- ES2020 features
- Web APIs: `navigator.clipboard`, `FileReader`

## File Structure

```
src/ui/components/shortcuts/
├── index.ts                 # Main exports
├── types.ts                 # TypeScript definitions
├── utils.ts                 # Utility functions
├── ShortcutEditor.tsx       # Main editor component
├── KeyboardLayout.tsx       # Keyboard visualization
├── ConflictDetector.tsx     # Conflict detection
├── ShortcutRecorder.tsx     # Live recording
├── ShortcutSearch.tsx       # Search and filtering
├── ShortcutCategories.tsx   # Category organization
├── ImportExport.tsx         # Import/export functionality
└── README.md               # This documentation
```

## Contributing

When contributing to the shortcuts editor:

1. **Follow the existing patterns** - Use the established component structure
2. **Maintain accessibility** - Ensure all new features are accessible
3. **Update types** - Keep TypeScript definitions current
4. **Test thoroughly** - Test on different platforms and screen sizes
5. **Document changes** - Update this README for new features

## License

This component is part of MindStream Glass and follows the project's licensing terms.