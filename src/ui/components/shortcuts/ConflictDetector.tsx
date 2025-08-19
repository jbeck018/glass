import * as React from 'react';
import { EnhancedButton } from '../EnhancedButton';
import { EnhancedModal } from '../EnhancedModal';
import { cn } from '../../lib/utils';
import type { ShortcutConfig, ShortcutConflict } from './types';
import { detectConflicts, SHORTCUT_DEFINITIONS } from './utils';

interface ConflictDetectorProps {
  shortcuts: ShortcutConfig[];
  onResolveConflict?: (conflict: ShortcutConflict, resolution: 'keep-first' | 'keep-second' | 'modify') => void;
  autoDetect?: boolean;
  showInline?: boolean;
  className?: string;
}

interface ConflictItemProps {
  conflict: ShortcutConflict;
  onResolve: (resolution: 'keep-first' | 'keep-second' | 'modify') => void;
  onIgnore?: () => void;
  className?: string;
}

const ConflictItem: React.FC<ConflictItemProps> = ({
  conflict,
  onResolve,
  onIgnore,
  className
}) => {
  const [showDetails, setShowDetails] = React.useState(false);
  const [selectedResolution, setSelectedResolution] = React.useState<'keep-first' | 'keep-second' | 'modify' | null>(null);
  
  const getSeverityColor = (severity: ShortcutConflict['severity']) => {
    switch (severity) {
      case 'error':
        return 'border-red-400/50 bg-red-500/10 text-red-300';
      case 'warning':
        return 'border-yellow-400/50 bg-yellow-500/10 text-yellow-300';
      default:
        return 'border-blue-400/50 bg-blue-500/10 text-blue-300';
    }
  };
  
  const getSeverityIcon = (severity: ShortcutConflict['severity']) => {
    switch (severity) {
      case 'error':
        return (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        );
      case 'warning':
        return (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
      default:
        return (
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
    }
  };
  
  const action1Info = SHORTCUT_DEFINITIONS[conflict.action1];
  const action2Info = SHORTCUT_DEFINITIONS[conflict.action2];
  
  return (
    <div className={cn(
      'glass-bg border rounded-lg p-4 space-y-3 transition-all',
      getSeverityColor(conflict.severity),
      className
    )}>
      {/* Conflict header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          {getSeverityIcon(conflict.severity)}
          <div>
            <h4 className="font-semibold text-sm">
              {conflict.severity === 'error' ? 'Shortcut Conflict' : 'Potential Conflict'}
            </h4>
            <p className="text-xs opacity-80 mt-1">{conflict.description}</p>
          </div>
        </div>
        
        <EnhancedButton
          variant="glass-ghost"
          size="sm"
          onClick={() => setShowDetails(!showDetails)}
          className="text-xs"
        >
          {showDetails ? 'Hide' : 'Details'}
        </EnhancedButton>
      </div>
      
      {/* Conflicting shortcuts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="glass-bg-subtle border border-white/10 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h5 className="text-sm font-medium">{action1Info.displayName}</h5>
            <code className="text-xs font-mono bg-white/10 px-2 py-1 rounded">
              {conflict.accelerator}
            </code>
          </div>
          <p className="text-xs opacity-70">{action1Info.description}</p>
          <div className="text-xs opacity-60 mt-1">
            Category: {action1Info.category}
          </div>
        </div>
        
        <div className="glass-bg-subtle border border-white/10 rounded-lg p-3">
          <div className="flex items-center justify-between mb-2">
            <h5 className="text-sm font-medium">{action2Info.displayName}</h5>
            <code className="text-xs font-mono bg-white/10 px-2 py-1 rounded">
              {conflict.accelerator}
            </code>
          </div>
          <p className="text-xs opacity-70">{action2Info.description}</p>
          <div className="text-xs opacity-60 mt-1">
            Category: {action2Info.category}
          </div>
        </div>
      </div>
      
      {/* Detailed information */}
      {showDetails && (
        <div className="border-t border-white/10 pt-3 space-y-2">
          <div className="text-xs">
            <span className="opacity-70">Accelerator:</span>
            <code className="ml-2 font-mono bg-white/10 px-1 rounded">{conflict.accelerator}</code>
          </div>
          <div className="text-xs">
            <span className="opacity-70">Severity:</span>
            <span className="ml-2 capitalize">{conflict.severity}</span>
          </div>
          
          {/* Resolution suggestions */}
          <div className="mt-3">
            <p className="text-xs font-medium mb-2 opacity-80">Suggested resolutions:</p>
            <div className="space-y-1 text-xs opacity-70">
              <div>• Keep "{action1Info.displayName}" and modify "{action2Info.displayName}"</div>
              <div>• Keep "{action2Info.displayName}" and modify "{action1Info.displayName}"</div>
              <div>• Manually assign new shortcuts to both actions</div>
            </div>
          </div>
        </div>
      )}
      
      {/* Resolution actions */}
      <div className="flex items-center justify-between pt-3 border-t border-white/10">
        <div className="text-xs opacity-60">
          Choose how to resolve this conflict:
        </div>
        
        <div className="flex items-center gap-2">
          {onIgnore && (
            <EnhancedButton
              variant="glass-ghost"
              size="xs"
              onClick={onIgnore}
              className="text-xs"
            >
              Ignore
            </EnhancedButton>
          )}
          
          <EnhancedButton
            variant="glass-outline"
            size="xs"
            onClick={() => onResolve('keep-first')}
            className="text-xs"
            title={`Keep "${action1Info.displayName}" shortcut`}
          >
            Keep First
          </EnhancedButton>
          
          <EnhancedButton
            variant="glass-outline"
            size="xs"
            onClick={() => onResolve('keep-second')}
            className="text-xs"
            title={`Keep "${action2Info.displayName}" shortcut`}
          >
            Keep Second
          </EnhancedButton>
          
          <EnhancedButton
            variant="glass-primary"
            size="xs"
            onClick={() => onResolve('modify')}
            className="text-xs"
          >
            Modify Both
          </EnhancedButton>
        </div>
      </div>
    </div>
  );
};

const ConflictSummary: React.FC<{
  conflicts: ShortcutConflict[];
  onShowDetails: () => void;
  onResolveAll: () => void;
}> = ({ conflicts, onShowDetails, onResolveAll }) => {
  const errorCount = conflicts.filter(c => c.severity === 'error').length;
  const warningCount = conflicts.filter(c => c.severity === 'warning').length;
  
  if (conflicts.length === 0) {
    return (
      <div className="glass-bg-subtle border border-green-400/30 rounded-lg p-4">
        <div className="flex items-center gap-3">
          <svg className="w-5 h-5 text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          <div>
            <h3 className="font-semibold text-green-300">No Conflicts Detected</h3>
            <p className="text-xs text-green-400/70 mt-1">
              All shortcuts are unique and properly configured.
            </p>
          </div>
        </div>
      </div>
    );
  }
  
  return (
    <div className="glass-bg-subtle border border-yellow-400/30 rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <svg className="w-5 h-5 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
          <div>
            <h3 className="font-semibold text-yellow-300">
              {conflicts.length} Conflict{conflicts.length > 1 ? 's' : ''} Found
            </h3>
            <div className="text-xs text-yellow-400/70 mt-1 space-x-4">
              {errorCount > 0 && <span>{errorCount} error{errorCount > 1 ? 's' : ''}</span>}
              {warningCount > 0 && <span>{warningCount} warning{warningCount > 1 ? 's' : ''}</span>}
            </div>
          </div>
        </div>
        
        <div className="flex items-center gap-2">
          <EnhancedButton
            variant="glass-outline"
            size="sm"
            onClick={onShowDetails}
            className="text-xs"
          >
            Show Details
          </EnhancedButton>
          <EnhancedButton
            variant="glass-primary"
            size="sm"
            onClick={onResolveAll}
            className="text-xs"
          >
            Resolve All
          </EnhancedButton>
        </div>
      </div>
    </div>
  );
};

export const ConflictDetector: React.FC<ConflictDetectorProps> = ({
  shortcuts,
  onResolveConflict,
  autoDetect = true,
  showInline = true,
  className
}) => {
  const [conflicts, setConflicts] = React.useState<ShortcutConflict[]>([]);
  const [showModal, setShowModal] = React.useState(false);
  const [ignoredConflicts, setIgnoredConflicts] = React.useState<Set<string>>(new Set());
  
  // Detect conflicts when shortcuts change
  React.useEffect(() => {
    if (autoDetect) {
      const detectedConflicts = detectConflicts(shortcuts);
      setConflicts(detectedConflicts);
    }
  }, [shortcuts, autoDetect]);
  
  // Filter out ignored conflicts
  const activeConflicts = React.useMemo(() => {
    return conflicts.filter(conflict => {
      const conflictId = `${conflict.action1}-${conflict.action2}-${conflict.accelerator}`;
      return !ignoredConflicts.has(conflictId);
    });
  }, [conflicts, ignoredConflicts]);
  
  const handleResolveConflict = React.useCallback((
    conflict: ShortcutConflict, 
    resolution: 'keep-first' | 'keep-second' | 'modify'
  ) => {
    onResolveConflict?.(conflict, resolution);
    
    // Remove resolved conflict
    setConflicts(prev => prev.filter(c => 
      !(c.action1 === conflict.action1 && c.action2 === conflict.action2 && c.accelerator === conflict.accelerator)
    ));
  }, [onResolveConflict]);
  
  const handleIgnoreConflict = React.useCallback((conflict: ShortcutConflict) => {
    const conflictId = `${conflict.action1}-${conflict.action2}-${conflict.accelerator}`;
    setIgnoredConflicts(prev => new Set(prev).add(conflictId));
  }, []);
  
  const handleResolveAll = React.useCallback(() => {
    // Auto-resolve conflicts with intelligent defaults
    activeConflicts.forEach(conflict => {
      // Prefer keeping navigation shortcuts over others
      const action1Category = SHORTCUT_DEFINITIONS[conflict.action1].category;
      const action2Category = SHORTCUT_DEFINITIONS[conflict.action2].category;
      
      if (action1Category === 'navigation' && action2Category !== 'navigation') {
        handleResolveConflict(conflict, 'keep-first');
      } else if (action2Category === 'navigation' && action1Category !== 'navigation') {
        handleResolveConflict(conflict, 'keep-second');
      } else {
        // Default to modifying both
        handleResolveConflict(conflict, 'modify');
      }
    });
  }, [activeConflicts, handleResolveConflict]);
  
  if (!showInline && activeConflicts.length === 0) {
    return null;
  }
  
  return (
    <div className={cn('space-y-4', className)}>
      {/* Summary */}
      <ConflictSummary 
        conflicts={activeConflicts}
        onShowDetails={() => setShowModal(true)}
        onResolveAll={handleResolveAll}
      />
      
      {/* Inline conflicts (show first 3) */}
      {showInline && activeConflicts.length > 0 && (
        <div className="space-y-3">
          {activeConflicts.slice(0, 3).map((conflict, index) => {
            const conflictId = `${conflict.action1}-${conflict.action2}-${conflict.accelerator}`;
            return (
              <ConflictItem
                key={conflictId}
                conflict={conflict}
                onResolve={(resolution) => handleResolveConflict(conflict, resolution)}
                onIgnore={() => handleIgnoreConflict(conflict)}
              />
            );
          })}
          
          {activeConflicts.length > 3 && (
            <div className="text-center">
              <EnhancedButton
                variant="glass-outline"
                size="sm"
                onClick={() => setShowModal(true)}
                className="text-xs"
              >
                Show {activeConflicts.length - 3} more conflict{activeConflicts.length - 3 > 1 ? 's' : ''}
              </EnhancedButton>
            </div>
          )}
        </div>
      )}
      
      {/* Full conflicts modal */}
      <EnhancedModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title="Shortcut Conflicts"
        size="lg"
      >
        <div className="space-y-4 max-h-96 overflow-y-auto">
          {activeConflicts.length === 0 ? (
            <div className="text-center py-8">
              <svg className="w-12 h-12 text-green-400 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
              </svg>
              <h3 className="text-lg font-semibold text-green-300">No Conflicts</h3>
              <p className="text-sm text-green-400/70 mt-1">
                All shortcuts are properly configured.
              </p>
            </div>
          ) : (
            activeConflicts.map((conflict, index) => {
              const conflictId = `${conflict.action1}-${conflict.action2}-${conflict.accelerator}`;
              return (
                <ConflictItem
                  key={conflictId}
                  conflict={conflict}
                  onResolve={(resolution) => handleResolveConflict(conflict, resolution)}
                  onIgnore={() => handleIgnoreConflict(conflict)}
                />
              );
            })
          )}
        </div>
        
        {activeConflicts.length > 0 && (
          <div className="flex justify-end gap-2 mt-6 pt-4 border-t border-white/10">
            <EnhancedButton
              variant="glass-outline"
              onClick={() => setShowModal(false)}
            >
              Close
            </EnhancedButton>
            <EnhancedButton
              variant="glass-primary"
              onClick={handleResolveAll}
            >
              Resolve All
            </EnhancedButton>
          </div>
        )}
      </EnhancedModal>
    </div>
  );
};

export default ConflictDetector;