import * as React from 'react';
import { EnhancedButton } from '../EnhancedButton';
import { cn } from '../../lib/utils';
import type { 
  ShortcutRecordingState, 
  KeyCombination, 
  ShortcutConfig,
  ValidationResult 
} from './types';
import { 
  parseAccelerator, 
  formatAccelerator, 
  validateShortcut, 
  getKeyDisplayName 
} from './utils';

interface ShortcutRecorderProps {
  value?: string;
  onRecordingStart?: () => void;
  onRecordingEnd?: (combination: KeyCombination | null) => void;
  onValueChange?: (accelerator: string) => void;
  existingShortcuts?: ShortcutConfig[];
  placeholder?: string;
  disabled?: boolean;
  autoStop?: boolean;
  autoStopTimeout?: number;
  showValidation?: boolean;
  allowMouseButtons?: boolean;
  className?: string;
}

interface KeyVisualizerProps {
  keys: string[];
  modifiers: string[];
  isRecording?: boolean;
  validCombination?: boolean;
  className?: string;
}

const KeyVisualizer: React.FC<KeyVisualizerProps> = ({
  keys,
  modifiers,
  isRecording = false,
  validCombination = true,
  className
}) => {
  const allKeys = [...modifiers, ...keys];
  
  if (allKeys.length === 0 && !isRecording) {
    return (
      <div className={cn(
        'flex items-center justify-center h-12 px-4 glass-bg-subtle border border-dashed border-white/20 rounded-lg',
        className
      )}>
        <span className="text-white/50 text-sm">Press keys to record...</span>
      </div>
    );
  }
  
  return (
    <div className={cn(
      'flex items-center gap-2 min-h-12 px-3 py-2 glass-bg border rounded-lg transition-all',
      {
        'border-green-400/50 bg-green-500/10': validCombination && !isRecording,
        'border-yellow-400/50 bg-yellow-500/10': isRecording,
        'border-red-400/50 bg-red-500/10': !validCombination && !isRecording,
        'border-white/20': !isRecording && validCombination,
      },
      className
    )}>
      {isRecording && allKeys.length === 0 && (
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 bg-red-400 rounded-full animate-pulse"></div>
          <span className="text-sm text-white/70">Recording...</span>
        </div>
      )}
      
      {allKeys.map((key, index) => (
        <div key={`${key}-${index}`} className="flex items-center">
          {index > 0 && (
            <span className="mx-1 text-white/40">+</span>
          )}
          <kbd className={cn(
            'px-2 py-1 text-sm font-medium rounded border transition-all',
            'glass-bg-strong border-white/30',
            {
              'bg-yellow-500/20 border-yellow-400/40 text-yellow-300': isRecording,
              'bg-green-500/20 border-green-400/40 text-green-300': validCombination && !isRecording,
              'bg-red-500/20 border-red-400/40 text-red-300': !validCombination && !isRecording,
            }
          )}>
            {getKeyDisplayName(key)}
          </kbd>
        </div>
      ))}
      
      {isRecording && (
        <div className="ml-auto">
          <div className="w-2 h-2 bg-red-400 rounded-full animate-pulse"></div>
        </div>
      )}
    </div>
  );
};

const ValidationFeedback: React.FC<{
  validation: ValidationResult;
  className?: string;
}> = ({ validation, className }) => {
  if (validation.valid && validation.warnings.length === 0) {
    return null;
  }
  
  return (
    <div className={cn('space-y-2 text-sm', className)}>
      {validation.errors.map((error, index) => (
        <div key={`error-${index}`} className="flex items-start gap-2 text-red-400">
          <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{error}</span>
        </div>
      ))}
      
      {validation.warnings.map((warning, index) => (
        <div key={`warning-${index}`} className="flex items-start gap-2 text-yellow-400">
          <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{warning}</span>
        </div>
      ))}
      
      {validation.suggestions.map((suggestion, index) => (
        <div key={`suggestion-${index}`} className="flex items-start gap-2 text-blue-400">
          <svg className="w-4 h-4 mt-0.5 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
          </svg>
          <span>{suggestion}</span>
        </div>
      ))}
    </div>
  );
};

export const ShortcutRecorder: React.FC<ShortcutRecorderProps> = ({
  value = '',
  onRecordingStart,
  onRecordingEnd,
  onValueChange,
  existingShortcuts = [],
  placeholder = 'Click to record shortcut',
  disabled = false,
  autoStop = true,
  autoStopTimeout = 2000,
  showValidation = true,
  allowMouseButtons = false,
  className
}) => {
  const [recordingState, setRecordingState] = React.useState<ShortcutRecordingState>({
    isRecording: false,
    recordedKeys: [],
    currentCombination: null,
    validCombination: true,
    hasConflict: false
  });
  
  const [validation, setValidation] = React.useState<ValidationResult>({
    valid: true,
    errors: [],
    warnings: [],
    suggestions: []
  });
  
  const timeoutRef = React.useRef<NodeJS.Timeout>();
  const pressedKeys = React.useRef<Set<string>>(new Set());
  const modifiers = React.useRef<Set<string>>(new Set());
  
  // Parse current value
  const currentCombination = React.useMemo(() => {
    if (!value) return null;
    return parseAccelerator(value);
  }, [value]);
  
  // Start recording
  const startRecording = React.useCallback(() => {
    if (disabled) return;
    
    setRecordingState({
      isRecording: true,
      recordedKeys: [],
      currentCombination: null,
      validCombination: true,
      hasConflict: false
    });
    
    pressedKeys.current.clear();
    modifiers.current.clear();
    onRecordingStart?.();
    
    // Clear any existing timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
  }, [disabled, onRecordingStart]);
  
  // Stop recording
  const stopRecording = React.useCallback((combination?: KeyCombination | null) => {
    const finalCombination = combination || recordingState.currentCombination;
    
    setRecordingState(prev => ({
      ...prev,
      isRecording: false
    }));
    
    onRecordingEnd?.(finalCombination);
    
    if (finalCombination && finalCombination.valid) {
      const accelerator = formatAccelerator(finalCombination);
      onValueChange?.(accelerator);
    }
    
    // Clear timeout
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    
    // Clear key states
    pressedKeys.current.clear();
    modifiers.current.clear();
  }, [recordingState.currentCombination, onRecordingEnd, onValueChange]);
  
  // Handle key events
  const handleKeyDown = React.useCallback((e: KeyboardEvent) => {
    if (!recordingState.isRecording) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    const key = e.key;
    const code = e.code;
    
    // Track modifiers
    if (['Control', 'Alt', 'Shift', 'Meta', 'Cmd', 'Command'].includes(key)) {
      modifiers.current.add(key);
      return;
    }
    
    // Track regular keys
    pressedKeys.current.add(key);
    
    // Create combination
    const combination: KeyCombination = {
      key,
      modifiers: Array.from(modifiers.current),
      display: formatAccelerator({
        key,
        modifiers: Array.from(modifiers.current),
        display: '',
        valid: true
      }),
      valid: key.length > 0
    };
    
    // Validate combination
    const validationResult = validateShortcut(combination, existingShortcuts);
    
    setRecordingState(prev => ({
      ...prev,
      recordedKeys: Array.from(pressedKeys.current),
      currentCombination: combination,
      validCombination: validationResult.valid,
      hasConflict: validationResult.errors.some(e => e.includes('conflicts'))
    }));
    
    setValidation(validationResult);
    
    // Auto-stop after timeout
    if (autoStop) {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      
      timeoutRef.current = setTimeout(() => {
        stopRecording(combination);
      }, autoStopTimeout);
    }
  }, [recordingState.isRecording, existingShortcuts, autoStop, autoStopTimeout, stopRecording]);
  
  const handleKeyUp = React.useCallback((e: KeyboardEvent) => {
    if (!recordingState.isRecording) return;
    
    const key = e.key;
    
    // Remove from pressed keys
    pressedKeys.current.delete(key);
    
    // Remove modifiers
    if (['Control', 'Alt', 'Shift', 'Meta', 'Cmd', 'Command'].includes(key)) {
      modifiers.current.delete(key);
    }
  }, [recordingState.isRecording]);
  
  const handleMouseDown = React.useCallback((e: MouseEvent) => {
    if (!recordingState.isRecording || !allowMouseButtons) return;
    
    e.preventDefault();
    e.stopPropagation();
    
    const mouseButtonNames = ['LeftClick', 'MiddleClick', 'RightClick'];
    const buttonName = mouseButtonNames[e.button] || `Mouse${e.button}`;
    
    const combination: KeyCombination = {
      key: buttonName,
      modifiers: Array.from(modifiers.current),
      display: formatAccelerator({
        key: buttonName,
        modifiers: Array.from(modifiers.current),
        display: '',
        valid: true
      }),
      valid: true
    };
    
    stopRecording(combination);
  }, [recordingState.isRecording, allowMouseButtons, stopRecording]);
  
  // Attach event listeners
  React.useEffect(() => {
    if (recordingState.isRecording) {
      document.addEventListener('keydown', handleKeyDown, true);
      document.addEventListener('keyup', handleKeyUp, true);
      
      if (allowMouseButtons) {
        document.addEventListener('mousedown', handleMouseDown, true);
      }
      
      return () => {
        document.removeEventListener('keydown', handleKeyDown, true);
        document.removeEventListener('keyup', handleKeyUp, true);
        
        if (allowMouseButtons) {
          document.removeEventListener('mousedown', handleMouseDown, true);
        }
      };
    }
  }, [recordingState.isRecording, handleKeyDown, handleKeyUp, handleMouseDown, allowMouseButtons]);
  
  // Cleanup on unmount
  React.useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);
  
  // Validate current value
  React.useEffect(() => {
    if (currentCombination && showValidation) {
      const validationResult = validateShortcut(currentCombination, existingShortcuts);
      setValidation(validationResult);
    }
  }, [currentCombination, existingShortcuts, showValidation]);
  
  const displayKeys = recordingState.isRecording ? recordingState.recordedKeys : (currentCombination?.key ? [currentCombination.key] : []);
  const displayModifiers = recordingState.isRecording ? Array.from(modifiers.current) : (currentCombination?.modifiers || []);
  
  return (
    <div className={cn('space-y-3', className)}>
      {/* Recording area */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-white/90">
            Keyboard Shortcut
          </label>
          {recordingState.isRecording && (
            <EnhancedButton
              variant="glass-danger"
              size="xs"
              onClick={() => stopRecording(null)}
            >
              Cancel
            </EnhancedButton>
          )}
        </div>
        
        <div
          className={cn(
            'relative cursor-pointer',
            { 'cursor-not-allowed opacity-50': disabled }
          )}
          onClick={disabled ? undefined : startRecording}
          tabIndex={disabled ? -1 : 0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              startRecording();
            }
          }}
          role="button"
          aria-label={recordingState.isRecording ? 'Recording shortcut...' : 'Click to record shortcut'}
        >
          <KeyVisualizer
            keys={displayKeys}
            modifiers={displayModifiers}
            isRecording={recordingState.isRecording}
            validCombination={recordingState.isRecording ? recordingState.validCombination : validation.valid}
          />
          
          {!recordingState.isRecording && !currentCombination && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <span className="text-white/40 text-sm">{placeholder}</span>
            </div>
          )}
        </div>
      </div>
      
      {/* Validation feedback */}
      {showValidation && (validation.errors.length > 0 || validation.warnings.length > 0 || validation.suggestions.length > 0) && (
        <ValidationFeedback validation={validation} />
      )}
      
      {/* Recording instructions */}
      {recordingState.isRecording && (
        <div className="glass-bg-subtle border border-blue-400/30 rounded-lg p-3">
          <div className="flex items-center gap-2 mb-2">
            <div className="w-2 h-2 bg-blue-400 rounded-full animate-pulse"></div>
            <span className="text-sm font-medium text-blue-300">Recording Mode</span>
          </div>
          <div className="text-xs text-blue-400/80 space-y-1">
            <div>• Press your desired key combination</div>
            <div>• Hold modifiers (Ctrl, Alt, Cmd, Shift) then press a key</div>
            {allowMouseButtons && <div>• Mouse buttons are supported</div>}
            {autoStop && <div>• Recording will auto-stop after {autoStopTimeout / 1000}s</div>}
          </div>
        </div>
      )}
      
      {/* Action buttons */}
      {!recordingState.isRecording && (
        <div className="flex items-center gap-2">
          <EnhancedButton
            variant="glass-outline"
            size="sm"
            onClick={startRecording}
            disabled={disabled}
            leftIcon={
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 14.142M8.464 8.464a5 5 0 000 7.072M5.636 5.636a9 9 0 000 12.728" />
              </svg>
            }
          >
            {currentCombination ? 'Re-record' : 'Record'}
          </EnhancedButton>
          
          {currentCombination && (
            <EnhancedButton
              variant="glass-ghost"
              size="sm"
              onClick={() => {
                onValueChange?.('');
                setValidation({ valid: true, errors: [], warnings: [], suggestions: [] });
              }}
              disabled={disabled}
              leftIcon={
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                </svg>
              }
            >
              Clear
            </EnhancedButton>
          )}
        </div>
      )}
    </div>
  );
};

export default ShortcutRecorder;