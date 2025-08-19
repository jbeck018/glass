import * as React from 'react';
import { EnhancedButton } from '../EnhancedButton';
import { EnhancedModal } from '../EnhancedModal';
import { EnhancedInput } from '../EnhancedInput';
import { cn } from '../../lib/utils';
import type { 
  ShortcutConfig, 
  ShortcutImportExportConfig,
  ShortcutCategory 
} from './types';
import { 
  exportShortcuts, 
  importShortcuts, 
  DEFAULT_CATEGORIES 
} from './utils';

interface ImportExportProps {
  shortcuts: ShortcutConfig[];
  onImport?: (shortcuts: ShortcutConfig[], metadata: ShortcutImportExportConfig['metadata']) => void;
  onExportComplete?: (config: ShortcutImportExportConfig) => void;
  disabled?: boolean;
  className?: string;
}

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  shortcuts: ShortcutConfig[];
  onExport: (config: ShortcutImportExportConfig) => void;
}

interface ImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (shortcuts: ShortcutConfig[], metadata: ShortcutImportExportConfig['metadata']) => void;
}

const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  shortcuts,
  onExport
}) => {
  const [metadata, setMetadata] = React.useState<ShortcutImportExportConfig['metadata']>({
    name: 'MindStream Glass Shortcuts',
    description: 'Custom keyboard shortcuts configuration',
    author: '',
    tags: []
  });
  const [selectedShortcuts, setSelectedShortcuts] = React.useState<Set<string>>(
    new Set(shortcuts.map(s => s.action))
  );
  const [exportFormat, setExportFormat] = React.useState<'json' | 'readable'>('json');
  const [newTag, setNewTag] = React.useState('');
  
  const handleExport = React.useCallback(() => {
    const filteredShortcuts = shortcuts.filter(s => selectedShortcuts.has(s.action));
    const config = exportShortcuts(filteredShortcuts, metadata);
    onExport(config);
    onClose();
  }, [shortcuts, selectedShortcuts, metadata, onExport, onClose]);
  
  const handleDownload = React.useCallback(() => {
    const filteredShortcuts = shortcuts.filter(s => selectedShortcuts.has(s.action));
    const config = exportShortcuts(filteredShortcuts, metadata);
    
    let content: string;
    let filename: string;
    let mimeType: string;
    
    if (exportFormat === 'json') {
      content = JSON.stringify(config, null, 2);
      filename = `mindstream-shortcuts-${new Date().toISOString().split('T')[0]}.json`;
      mimeType = 'application/json';
    } else {
      // Readable format
      content = generateReadableFormat(config);
      filename = `mindstream-shortcuts-${new Date().toISOString().split('T')[0]}.txt`;
      mimeType = 'text/plain';
    }
    
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    
    onExport(config);
    onClose();
  }, [shortcuts, selectedShortcuts, metadata, exportFormat, onExport, onClose]);
  
  const toggleShortcut = (action: string) => {
    setSelectedShortcuts(prev => {
      const next = new Set(prev);
      if (next.has(action)) {
        next.delete(action);
      } else {
        next.add(action);
      }
      return next;
    });
  };
  
  const toggleAll = () => {
    if (selectedShortcuts.size === shortcuts.length) {
      setSelectedShortcuts(new Set());
    } else {
      setSelectedShortcuts(new Set(shortcuts.map(s => s.action)));
    }
  };
  
  const addTag = () => {
    if (newTag.trim() && !metadata.tags?.includes(newTag.trim())) {
      setMetadata(prev => ({
        ...prev,
        tags: [...(prev.tags || []), newTag.trim()]
      }));
      setNewTag('');
    }
  };
  
  const removeTag = (tag: string) => {
    setMetadata(prev => ({
      ...prev,
      tags: prev.tags?.filter(t => t !== tag) || []
    }));
  };
  
  const generateReadableFormat = (config: ShortcutImportExportConfig): string => {
    let output = `MindStream Glass - Keyboard Shortcuts\n`;
    output += `Generated: ${new Date(config.timestamp).toLocaleString()}\n`;
    output += `Platform: ${config.platform}\n`;
    
    if (config.metadata.name) output += `Name: ${config.metadata.name}\n`;
    if (config.metadata.description) output += `Description: ${config.metadata.description}\n`;
    if (config.metadata.author) output += `Author: ${config.metadata.author}\n`;
    if (config.metadata.tags?.length) output += `Tags: ${config.metadata.tags.join(', ')}\n`;
    
    output += `\n${'='.repeat(50)}\n\n`;
    
    // Group by category
    const categoryGroups = config.shortcuts.reduce((groups, shortcut) => {
      const categoryName = shortcut.category.displayName;
      if (!groups[categoryName]) {
        groups[categoryName] = [];
      }
      groups[categoryName].push(shortcut);
      return groups;
    }, {} as Record<string, ShortcutConfig[]>);
    
    Object.entries(categoryGroups).forEach(([categoryName, shortcuts]) => {
      output += `${categoryName}\n`;
      output += `${'-'.repeat(categoryName.length)}\n`;
      
      shortcuts.forEach(shortcut => {
        output += `${shortcut.displayName}\n`;
        output += `  Shortcut: ${shortcut.accelerator}\n`;
        output += `  Description: ${shortcut.description}\n`;
        if (shortcut.isCustom) output += `  Type: Custom\n`;
        output += `\n`;
      });
      
      output += `\n`;
    });
    
    return output;
  };
  
  const groupedShortcuts = React.useMemo(() => {
    return shortcuts.reduce((groups, shortcut) => {
      const categoryName = shortcut.category.displayName;
      if (!groups[categoryName]) {
        groups[categoryName] = [];
      }
      groups[categoryName].push(shortcut);
      return groups;
    }, {} as Record<string, ShortcutConfig[]>);
  }, [shortcuts]);
  
  return (
    <EnhancedModal
      isOpen={isOpen}
      onClose={onClose}
      title="Export Shortcuts"
      size="lg"
    >
      <div className="space-y-6">
        {/* Export metadata */}
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-white/90">Export Settings</h3>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <EnhancedInput
              label="Name"
              value={metadata.name || ''}
              onChange={(value) => setMetadata(prev => ({ ...prev, name: value }))}
              placeholder="Configuration name"
            />
            
            <EnhancedInput
              label="Author"
              value={metadata.author || ''}
              onChange={(value) => setMetadata(prev => ({ ...prev, author: value }))}
              placeholder="Your name"
            />
          </div>
          
          <EnhancedInput
            label="Description"
            value={metadata.description || ''}
            onChange={(value) => setMetadata(prev => ({ ...prev, description: value }))}
            placeholder="Brief description of this configuration"
          />
          
          {/* Tags */}
          <div>
            <label className="text-sm font-medium text-white/90 mb-2 block">Tags</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {metadata.tags?.map(tag => (
                <span
                  key={tag}
                  className="inline-flex items-center gap-1 px-2 py-1 text-xs glass-bg border border-blue-400/30 rounded-full text-blue-300"
                >
                  {tag}
                  <button
                    onClick={() => removeTag(tag)}
                    className="ml-1 p-0.5 hover:bg-white/20 rounded-full"
                  >
                    <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <EnhancedInput
                value={newTag}
                onChange={setNewTag}
                placeholder="Add tag"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addTag();
                  }
                }}
                className="flex-1"
              />
              <EnhancedButton
                variant="glass-outline"
                onClick={addTag}
                disabled={!newTag.trim()}
              >
                Add
              </EnhancedButton>
            </div>
          </div>
          
          {/* Export format */}
          <div>
            <label className="text-sm font-medium text-white/90 mb-2 block">Format</label>
            <div className="flex gap-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="json"
                  checked={exportFormat === 'json'}
                  onChange={(e) => setExportFormat(e.target.value as 'json')}
                  className="text-blue-500"
                />
                <span className="text-sm text-white/90">JSON (importable)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="readable"
                  checked={exportFormat === 'readable'}
                  onChange={(e) => setExportFormat(e.target.value as 'readable')}
                  className="text-blue-500"
                />
                <span className="text-sm text-white/90">Text (readable)</span>
              </label>
            </div>
          </div>
        </div>
        
        {/* Shortcut selection */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-white/90">Select Shortcuts</h3>
            <EnhancedButton
              variant="glass-ghost"
              size="sm"
              onClick={toggleAll}
            >
              {selectedShortcuts.size === shortcuts.length ? 'Deselect All' : 'Select All'}
            </EnhancedButton>
          </div>
          
          <div className="max-h-64 overflow-y-auto space-y-3">
            {Object.entries(groupedShortcuts).map(([categoryName, categoryShortcuts]) => (
              <div key={categoryName}>
                <h4 className="text-xs font-medium text-white/70 mb-1">{categoryName}</h4>
                <div className="space-y-1">
                  {categoryShortcuts.map(shortcut => (
                    <label
                      key={shortcut.action}
                      className="flex items-center gap-3 p-2 glass-bg-subtle rounded-lg cursor-pointer hover:bg-white/5"
                    >
                      <input
                        type="checkbox"
                        checked={selectedShortcuts.has(shortcut.action)}
                        onChange={() => toggleShortcut(shortcut.action)}
                        className="text-blue-500"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm text-white/90 truncate">{shortcut.displayName}</div>
                        <div className="text-xs text-white/60 truncate">{shortcut.description}</div>
                      </div>
                      <kbd className="px-2 py-1 text-xs font-mono glass-bg border border-white/20 rounded">
                        {shortcut.accelerator}
                      </kbd>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>
          
          <div className="text-xs text-white/60">
            {selectedShortcuts.size} of {shortcuts.length} shortcuts selected
          </div>
        </div>
        
        {/* Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
          <EnhancedButton
            variant="glass-outline"
            onClick={onClose}
          >
            Cancel
          </EnhancedButton>
          <EnhancedButton
            variant="glass-secondary"
            onClick={handleExport}
            disabled={selectedShortcuts.size === 0}
          >
            Copy to Clipboard
          </EnhancedButton>
          <EnhancedButton
            variant="glass-primary"
            onClick={handleDownload}
            disabled={selectedShortcuts.size === 0}
            leftIcon={
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            }
          >
            Download File
          </EnhancedButton>
        </div>
      </div>
    </EnhancedModal>
  );
};

const ImportModal: React.FC<ImportModalProps> = ({
  isOpen,
  onClose,
  onImport
}) => {
  const [importText, setImportText] = React.useState('');
  const [dragActive, setDragActive] = React.useState(false);
  const [previewData, setPreviewData] = React.useState<{
    shortcuts: ShortcutConfig[];
    metadata: ShortcutImportExportConfig['metadata'];
    errors: string[];
  } | null>(null);
  const [importMode, setImportMode] = React.useState<'merge' | 'replace'>('merge');
  
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  
  const processImportData = React.useCallback((data: string) => {
    try {
      const result = importShortcuts(data);
      setPreviewData({
        shortcuts: result.shortcuts,
        metadata: {},
        errors: result.errors
      });
      
      // Try to extract metadata from the original config
      try {
        const config: ShortcutImportExportConfig = JSON.parse(data);
        setPreviewData(prev => prev ? {
          ...prev,
          metadata: config.metadata
        } : null);
      } catch {
        // Ignore metadata extraction errors
      }
    } catch (error) {
      setPreviewData({
        shortcuts: [],
        metadata: {},
        errors: [error instanceof Error ? error.message : 'Unknown error']
      });
    }
  }, []);
  
  React.useEffect(() => {
    if (importText.trim()) {
      processImportData(importText);
    } else {
      setPreviewData(null);
    }
  }, [importText, processImportData]);
  
  const handleFileSelect = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      setImportText(content);
    };
    reader.readAsText(file);
  };
  
  const handleDrop = React.useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    
    const files = e.dataTransfer.files;
    if (files.length > 0 && files[0].type === 'application/json') {
      handleFileSelect(files[0]);
    }
  }, []);
  
  const handleImport = () => {
    if (previewData && previewData.shortcuts.length > 0) {
      onImport(previewData.shortcuts, previewData.metadata);
      onClose();
    }
  };
  
  return (
    <EnhancedModal
      isOpen={isOpen}
      onClose={onClose}
      title="Import Shortcuts"
      size="lg"
    >
      <div className="space-y-6">
        {/* File upload area */}
        <div
          className={cn(
            'border-2 border-dashed rounded-lg p-6 transition-colors text-center',
            dragActive ? 'border-blue-400 bg-blue-500/10' : 'border-white/20 hover:border-white/30'
          )}
          onDrop={handleDrop}
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
        >
          <div className="space-y-3">
            <svg className="w-12 h-12 text-white/40 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <div>
              <p className="text-white/80">Drop JSON file here or</p>
              <EnhancedButton
                variant="glass-outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                className="mt-2"
              >
                Browse Files
              </EnhancedButton>
            </div>
          </div>
          
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFileSelect(file);
            }}
            className="hidden"
          />
        </div>
        
        {/* Text input */}
        <div>
          <label className="text-sm font-medium text-white/90 mb-2 block">
            Or paste configuration JSON:
          </label>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            placeholder="Paste your shortcuts configuration here..."
            rows={8}
            className={cn(
              'w-full p-3 glass-bg border border-white/20 rounded-lg',
              'text-white placeholder-white/40 font-mono text-sm',
              'focus:outline-none focus:ring-2 focus:ring-blue-400/50'
            )}
          />
        </div>
        
        {/* Import mode */}
        {previewData && previewData.shortcuts.length > 0 && (
          <div>
            <label className="text-sm font-medium text-white/90 mb-2 block">Import Mode</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="merge"
                  checked={importMode === 'merge'}
                  onChange={(e) => setImportMode(e.target.value as 'merge')}
                  className="text-blue-500"
                />
                <span className="text-sm text-white/90">Merge (keep existing shortcuts)</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  value="replace"
                  checked={importMode === 'replace'}
                  onChange={(e) => setImportMode(e.target.value as 'replace')}
                  className="text-blue-500"
                />
                <span className="text-sm text-white/90">Replace (overwrite all)</span>
              </label>
            </div>
          </div>
        )}
        
        {/* Preview */}
        {previewData && (
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-white/90">Preview</h3>
            
            {previewData.errors.length > 0 && (
              <div className="glass-bg border border-red-400/50 rounded-lg p-3">
                <div className="text-sm font-medium text-red-300 mb-2">Import Errors:</div>
                <div className="space-y-1">
                  {previewData.errors.map((error, index) => (
                    <div key={index} className="text-xs text-red-400">• {error}</div>
                  ))}
                </div>
              </div>
            )}
            
            {previewData.shortcuts.length > 0 && (
              <div className="glass-bg border border-green-400/30 rounded-lg p-3">
                <div className="text-sm font-medium text-green-300 mb-2">
                  {previewData.shortcuts.length} shortcuts found
                </div>
                
                {previewData.metadata.name && (
                  <div className="text-xs text-white/70 mb-1">
                    Name: {previewData.metadata.name}
                  </div>
                )}
                
                {previewData.metadata.description && (
                  <div className="text-xs text-white/70 mb-1">
                    Description: {previewData.metadata.description}
                  </div>
                )}
                
                <div className="mt-2 max-h-32 overflow-y-auto space-y-1">
                  {previewData.shortcuts.slice(0, 5).map((shortcut, index) => (
                    <div key={index} className="flex items-center justify-between text-xs">
                      <span className="text-white/80">{shortcut.displayName}</span>
                      <kbd className="px-1.5 py-0.5 font-mono glass-bg-strong border border-white/20 rounded">
                        {shortcut.accelerator}
                      </kbd>
                    </div>
                  ))}
                  {previewData.shortcuts.length > 5 && (
                    <div className="text-xs text-white/60 text-center py-1">
                      ... and {previewData.shortcuts.length - 5} more
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
        
        {/* Actions */}
        <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
          <EnhancedButton
            variant="glass-outline"
            onClick={onClose}
          >
            Cancel
          </EnhancedButton>
          <EnhancedButton
            variant="glass-primary"
            onClick={handleImport}
            disabled={!previewData || previewData.shortcuts.length === 0 || previewData.errors.length > 0}
            leftIcon={
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 12l2 2 4-4" />
              </svg>
            }
          >
            Import {previewData?.shortcuts.length || 0} Shortcuts
          </EnhancedButton>
        </div>
      </div>
    </EnhancedModal>
  );
};

export const ImportExport: React.FC<ImportExportProps> = ({
  shortcuts,
  onImport,
  onExportComplete,
  disabled = false,
  className
}) => {
  const [showExportModal, setShowExportModal] = React.useState(false);
  const [showImportModal, setShowImportModal] = React.useState(false);
  
  const handleExport = React.useCallback((config: ShortcutImportExportConfig) => {
    // Copy to clipboard
    navigator.clipboard.writeText(JSON.stringify(config, null, 2)).then(() => {
      // Could show a toast notification here
    });
    
    onExportComplete?.(config);
  }, [onExportComplete]);
  
  const handleImport = React.useCallback((
    importedShortcuts: ShortcutConfig[], 
    metadata: ShortcutImportExportConfig['metadata']
  ) => {
    onImport?.(importedShortcuts, metadata);
  }, [onImport]);
  
  return (
    <>
      <div className={cn('flex items-center gap-3', className)}>
        <EnhancedButton
          variant="glass-outline"
          onClick={() => setShowImportModal(true)}
          disabled={disabled}
          leftIcon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
          }
        >
          Import
        </EnhancedButton>
        
        <EnhancedButton
          variant="glass-outline"
          onClick={() => setShowExportModal(true)}
          disabled={disabled || shortcuts.length === 0}
          leftIcon={
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 11l3-3m0 0l3 3m-3-3v12" />
            </svg>
          }
        >
          Export
        </EnhancedButton>
      </div>
      
      <ExportModal
        isOpen={showExportModal}
        onClose={() => setShowExportModal(false)}
        shortcuts={shortcuts}
        onExport={handleExport}
      />
      
      <ImportModal
        isOpen={showImportModal}
        onClose={() => setShowImportModal(false)}
        onImport={handleImport}
      />
    </>
  );
};

export default ImportExport;