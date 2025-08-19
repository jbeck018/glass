import * as React from 'react';
import { cn } from '../../lib/utils';
import type { 
  KeyboardLayoutProps, 
  KeyDefinition, 
  KeyPressAnimation,
  ShortcutConfig 
} from './types';
import { QWERTY_LAYOUT, getKeyDisplayName } from './utils';

interface KeyboardLayoutComponentProps extends KeyboardLayoutProps {
  shortcuts?: ShortcutConfig[];
  activeShortcut?: string;
  onKeyHover?: (key: string | null) => void;
  scale?: number;
  showLabels?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
}

interface KeyComponentProps {
  keyDef: KeyDefinition;
  isHighlighted?: boolean;
  isPressed?: boolean;
  isActive?: boolean;
  hasShortcut?: boolean;
  shortcutCount?: number;
  animation?: KeyPressAnimation;
  scale: number;
  showLabels: boolean;
  onClick?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  className?: string;
}

const KeyComponent: React.FC<KeyComponentProps> = ({
  keyDef,
  isHighlighted = false,
  isPressed = false,
  isActive = false,
  hasShortcut = false,
  shortcutCount = 0,
  animation,
  scale,
  showLabels,
  onClick,
  onMouseEnter,
  onMouseLeave,
  className
}) => {
  const keyRef = React.useRef<HTMLDivElement>(null);
  const [isAnimating, setIsAnimating] = React.useState(false);
  
  React.useEffect(() => {
    if (animation && keyRef.current) {
      setIsAnimating(true);
      const timeout = setTimeout(() => setIsAnimating(false), animation.duration);
      return () => clearTimeout(timeout);
    }
  }, [animation]);
  
  const keySize = 40 * scale;
  const keyWidth = (keyDef.width || 1) * keySize;
  const keyHeight = (keyDef.height || 1) * keySize;
  
  const getCategoryColor = (category: KeyDefinition['category']) => {
    switch (category) {
      case 'letter': return 'text-blue-300 border-blue-400/30';
      case 'number': return 'text-green-300 border-green-400/30';
      case 'function': return 'text-purple-300 border-purple-400/30';
      case 'modifier': return 'text-yellow-300 border-yellow-400/30';
      case 'navigation': return 'text-red-300 border-red-400/30';
      case 'special': return 'text-gray-300 border-gray-400/30';
      default: return 'text-white border-white/30';
    }
  };
  
  return (
    <div
      ref={keyRef}
      className={cn(
        'absolute flex items-center justify-center rounded-lg transition-all duration-200',
        'glass-bg border backdrop-blur-sm cursor-pointer select-none',
        'hover:scale-105 active:scale-95',
        'focus:outline-none focus:ring-2 focus:ring-white/20',
        getCategoryColor(keyDef.category),
        {
          'bg-white/20 border-white/50 shadow-glow': isHighlighted,
          'bg-white/30 border-white/60 scale-95': isPressed,
          'bg-blue-500/20 border-blue-400/50 shadow-blue-glow': isActive,
          'bg-green-500/20 border-green-400/50': hasShortcut,
          'animate-pulse-soft': isAnimating,
          'hover:bg-white/15': !isPressed && !isActive,
        },
        className
      )}
      style={{
        left: `${keyDef.x * keySize + keyDef.x * 4 * scale}px`,
        top: `${keyDef.y * keySize + keyDef.y * 4 * scale}px`,
        width: `${keyWidth}px`,
        height: `${keyHeight}px`,
        fontSize: `${12 * scale}px`,
      }}
      onClick={onClick}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      tabIndex={0}
      role="button"
      aria-label={`Key ${getKeyDisplayName(keyDef.key)}${hasShortcut ? ` (${shortcutCount} shortcut${shortcutCount > 1 ? 's' : ''})` : ''}`}
    >
      {/* Key label */}
      <div className="flex flex-col items-center justify-center">
        <span className="font-medium leading-none">
          {getKeyDisplayName(keyDef.display || keyDef.key)}
        </span>
        {showLabels && keyDef.code && (
          <span className="text-xs opacity-60 mt-1 leading-none">
            {keyDef.code}
          </span>
        )}
      </div>
      
      {/* Shortcut indicator */}
      {hasShortcut && shortcutCount > 0 && (
        <div className="absolute -top-1 -right-1 flex items-center justify-center">
          <div className="w-4 h-4 bg-green-500 text-white text-xs rounded-full flex items-center justify-center font-bold">
            {shortcutCount > 9 ? '9+' : shortcutCount}
          </div>
        </div>
      )}
      
      {/* Animation effect */}
      {isAnimating && (
        <div className="absolute inset-0 rounded-lg bg-white/20 animate-ping pointer-events-none" />
      )}
    </div>
  );
};

const ModifierComponent: React.FC<{
  name: string;
  display: string;
  position: { x: number; y: number };
  width?: number;
  scale: number;
  isActive?: boolean;
  onClick?: () => void;
}> = ({ name, display, position, width = 1, scale, isActive = false, onClick }) => {
  const keySize = 40 * scale;
  const keyWidth = width * keySize;
  const keyHeight = keySize;
  
  return (
    <div
      className={cn(
        'absolute flex items-center justify-center rounded-lg transition-all duration-200',
        'glass-bg border backdrop-blur-sm cursor-pointer select-none',
        'text-yellow-300 border-yellow-400/30',
        'hover:scale-105 active:scale-95',
        'focus:outline-none focus:ring-2 focus:ring-white/20',
        {
          'bg-yellow-500/20 border-yellow-400/50 shadow-yellow-glow': isActive,
          'hover:bg-white/15': !isActive,
        }
      )}
      style={{
        left: `${position.x * keySize + position.x * 4 * scale}px`,
        top: `${position.y * keySize + position.y * 4 * scale}px`,
        width: `${keyWidth}px`,
        height: `${keyHeight}px`,
        fontSize: `${10 * scale}px`,
      }}
      onClick={onClick}
      tabIndex={0}
      role="button"
      aria-label={`Modifier key ${display}`}
    >
      <span className="font-medium">{display}</span>
    </div>
  );
};

export const KeyboardLayout: React.FC<KeyboardLayoutComponentProps> = ({
  layout = 'qwerty',
  highlightedKeys = [],
  pressedKeys = [],
  shortcuts = [],
  activeShortcut,
  onKeyPress,
  onKeyHover,
  scale = 1,
  showLabels = false,
  theme = 'dark',
  className
}) => {
  const [pressAnimations, setPressAnimations] = React.useState<KeyPressAnimation[]>([]);
  const [hoveredKey, setHoveredKey] = React.useState<string | null>(null);
  
  const layoutDef = QWERTY_LAYOUT; // Only QWERTY for now, can be extended
  
  // Create a map of key shortcuts for quick lookup
  const keyShortcutMap = React.useMemo(() => {
    const map = new Map<string, ShortcutConfig[]>();
    
    shortcuts.forEach(shortcut => {
      const keys = shortcut.accelerator.split('+').map(k => k.trim());
      const mainKey = keys[keys.length - 1]; // Last part is usually the main key
      
      if (!map.has(mainKey)) {
        map.set(mainKey, []);
      }
      map.get(mainKey)!.push(shortcut);
    });
    
    return map;
  }, [shortcuts]);
  
  const handleKeyClick = React.useCallback((key: string) => {
    // Add press animation
    const animation: KeyPressAnimation = {
      key,
      startTime: Date.now(),
      duration: 200,
      intensity: 1
    };
    
    setPressAnimations(prev => [...prev, animation]);
    
    // Clean up animation after duration
    setTimeout(() => {
      setPressAnimations(prev => prev.filter(a => a.key !== key || a.startTime !== animation.startTime));
    }, animation.duration);
    
    onKeyPress?.(key);
  }, [onKeyPress]);
  
  const handleKeyHover = React.useCallback((key: string | null) => {
    setHoveredKey(key);
    onKeyHover?.(key);
  }, [onKeyHover]);
  
  // Calculate layout dimensions
  const maxX = Math.max(...layoutDef.keys.map(k => k.x + (k.width || 1)));
  const maxY = Math.max(...layoutDef.keys.map(k => k.y + (k.height || 1)));
  const layoutWidth = (maxX * 40 + maxX * 4 + 40) * scale;
  const layoutHeight = (maxY * 40 + maxY * 4 + 40) * scale;
  
  return (
    <div className={cn('relative p-8', className)}>
      {/* Keyboard container */}
      <div
        className="relative mx-auto glass-bg-subtle border border-white/10 rounded-2xl p-6"
        style={{
          width: layoutWidth + 48,
          height: layoutHeight + 48,
        }}
      >
        {/* Keyboard keys */}
        {layoutDef.keys.map((keyDef, index) => {
          const keyShortcuts = keyShortcutMap.get(keyDef.key) || [];
          const hasShortcut = keyShortcuts.length > 0;
          const isHighlighted = highlightedKeys.includes(keyDef.key);
          const isPressed = pressedKeys.includes(keyDef.key);
          const isActive = activeShortcut && keyShortcuts.some(s => s.accelerator === activeShortcut);
          const animation = pressAnimations.find(a => a.key === keyDef.key);
          
          return (
            <KeyComponent
              key={`key-${index}-${keyDef.key}`}
              keyDef={keyDef}
              isHighlighted={isHighlighted}
              isPressed={isPressed}
              isActive={isActive}
              hasShortcut={hasShortcut}
              shortcutCount={keyShortcuts.length}
              animation={animation}
              scale={scale}
              showLabels={showLabels}
              onClick={() => handleKeyClick(keyDef.key)}
              onMouseEnter={() => handleKeyHover(keyDef.key)}
              onMouseLeave={() => handleKeyHover(null)}
            />
          );
        })}
        
        {/* Modifier keys */}
        {Object.entries(layoutDef.modifiers).map(([name, config]) => (
          <ModifierComponent
            key={`modifier-${name}`}
            name={name}
            display={config.display}
            position={config.position}
            width={config.width}
            scale={scale}
            onClick={() => handleKeyClick(name)}
          />
        ))}
        
        {/* Hover info */}
        {hoveredKey && (
          <div className="absolute top-4 left-4 glass-bg border border-white/20 rounded-lg p-3 z-10">
            <div className="text-sm text-white/90 font-medium mb-1">
              {getKeyDisplayName(hoveredKey)}
            </div>
            {keyShortcutMap.has(hoveredKey) && (
              <div className="space-y-1">
                {keyShortcutMap.get(hoveredKey)!.map((shortcut, index) => (
                  <div key={index} className="text-xs text-white/70">
                    <span className="font-mono bg-white/10 px-1 rounded">
                      {shortcut.accelerator}
                    </span>
                    <span className="ml-2">{shortcut.displayName}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
      
      {/* Legend */}
      <div className="mt-6 flex flex-wrap justify-center gap-4 text-xs">
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 glass-bg border border-white/30 rounded"></div>
          <span className="text-white/70">Standard Key</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 glass-bg border border-green-400/50 bg-green-500/20 rounded"></div>
          <span className="text-white/70">Has Shortcuts</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 glass-bg border border-blue-400/50 bg-blue-500/20 rounded"></div>
          <span className="text-white/70">Active Shortcut</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-4 h-4 glass-bg border border-white/50 bg-white/20 rounded"></div>
          <span className="text-white/70">Highlighted</span>
        </div>
      </div>
    </div>
  );
};

export default KeyboardLayout;