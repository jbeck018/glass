import React, { useState, useEffect, useRef } from 'react';
import { EnhancedButton } from './EnhancedButton';
import { EnhancedCard } from './EnhancedCard';
import { cn } from '../lib/utils';

interface EnhancedMainHeaderProps {
  className?: string;
  onListenClick?: () => void;
  onAskClick?: () => void;
  onSettingsClick?: () => void;
  isListening?: boolean;
  isProcessing?: boolean;
}

export function EnhancedMainHeader({ 
  className,
  onListenClick,
  onAskClick,
  onSettingsClick,
  isListening = false,
  isProcessing = false,
}: EnhancedMainHeaderProps) {
  const [mounted, setMounted] = useState(false);
  const [showTooltip, setShowTooltip] = useState<string | null>(null);
  const headerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
    
    // Add entrance animation
    if (headerRef.current) {
      headerRef.current.classList.add('animate-slide-in');
    }
  }, []);

  const handleButtonClick = (action: () => void, type: string) => {
    // Add click feedback
    if (headerRef.current) {
      headerRef.current.classList.add('animate-scale-in');
      setTimeout(() => {
        headerRef.current?.classList.remove('animate-scale-in');
      }, 200);
    }
    
    action();
  };

  if (!mounted) {
    return (
      <div className={cn("w-full h-full glass-bg rounded-lg", className)}>
        <div className="flex items-center justify-center h-full">
          <div className="loading-shimmer w-8 h-8 rounded-full" />
        </div>
      </div>
    );
  }

  return (
    <EnhancedCard
      ref={headerRef}
      variant="strong"
      size="sm"
      interactive="glow"
      animation="fade-in"
      className={cn("w-full h-full p-3", className)}
    >
      <div className="flex items-center justify-between h-full">
        {/* Brand Section */}
        <div className="flex items-center gap-3">
          {/* Logo with pulse effect when processing */}
          <div 
            className={cn(
              "relative w-7 h-7 rounded-full glass-bg-strong flex items-center justify-center",
              "border border-white/20 shadow-inner",
              isProcessing && "animate-pulse-soft"
            )}
          >
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-white/20 to-transparent" />
            <span className="relative text-xs font-bold glass-text-primary tracking-wider">
              MS
            </span>
            
            {/* Activity indicator */}
            {isListening && (
              <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full animate-pulse">
                <div className="absolute inset-0 bg-green-400 rounded-full animate-ping opacity-75" />
              </div>
            )}
          </div>
          
          {/* Brand name with gradient text */}
          <div className="flex flex-col">
            <span className="text-sm font-semibold glass-text-primary leading-none">
              MindStream
            </span>
            <span className="text-xs glass-text-muted leading-none">
              Glass
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Listen Button */}
          <div className="relative">
            <EnhancedButton
              variant={isListening ? "glass-success" : "glass-secondary"}
              size="sm"
              animation={isListening ? "pulse" : "none"}
              onClick={() => onListenClick && handleButtonClick(onListenClick, 'listen')}
              onMouseEnter={() => setShowTooltip('listen')}
              onMouseLeave={() => setShowTooltip(null)}
              leftIcon={
                <svg 
                  className={cn("w-3 h-3", isListening && "animate-pulse")} 
                  fill="none" 
                  stroke="currentColor" 
                  viewBox="0 0 24 24"
                >
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={2} 
                    d="M12 1a3 3 0 013 3v8a3 3 0 01-6 0V4a3 3 0 013-3z" 
                  />
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={2} 
                    d="M19 10v2a7 7 0 01-14 0v-2" 
                  />
                  <line x1="12" y1="19" x2="12" y2="23" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                  <line x1="8" y1="23" x2="16" y2="23" strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} />
                </svg>
              }
              className="relative overflow-hidden"
            >
              <span className="text-xs font-medium">
                {isListening ? 'Listening' : 'Listen'}
              </span>
              
              {/* Listening wave animation */}
              {isListening && (
                <div className="absolute inset-0 pointer-events-none">
                  {[0, 1, 2].map((i) => (
                    <div
                      key={i}
                      className="absolute inset-0 border border-green-400/30 rounded-md animate-ping"
                      style={{
                        animationDelay: `${i * 0.3}s`,
                        animationDuration: '1.5s',
                      }}
                    />
                  ))}
                </div>
              )}
            </EnhancedButton>

            {/* Tooltip */}
            {showTooltip === 'listen' && (
              <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 z-10 animate-fade-in">
                <div className="glass-bg-strong glass-border-strong px-2 py-1 rounded text-xs glass-text whitespace-nowrap">
                  {isListening ? 'Stop listening' : 'Start voice recording'}
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-2 border-r-2 border-t-2 border-transparent border-t-white/20" />
                </div>
              </div>
            )}
          </div>

          {/* Ask Button */}
          <div className="relative">
            <EnhancedButton
              variant="glass-primary"
              size="sm"
              animation={isProcessing ? "shimmer" : "none"}
              onClick={() => onAskClick && handleButtonClick(onAskClick, 'ask')}
              onMouseEnter={() => setShowTooltip('ask')}
              onMouseLeave={() => setShowTooltip(null)}
              leftIcon={
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path 
                    strokeLinecap="round" 
                    strokeLinejoin="round" 
                    strokeWidth={2} 
                    d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" 
                  />
                </svg>
              }
              loading={isProcessing}
              loadingText="Processing..."
              className="relative"
            >
              <span className="text-xs font-medium">Ask</span>
            </EnhancedButton>

            {/* Tooltip */}
            {showTooltip === 'ask' && (
              <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 z-10 animate-fade-in">
                <div className="glass-bg-strong glass-border-strong px-2 py-1 rounded text-xs glass-text whitespace-nowrap">
                  Open AI chat interface
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-2 border-r-2 border-t-2 border-transparent border-t-white/20" />
                </div>
              </div>
            )}
          </div>

          {/* Settings Button */}
          <div className="relative">
            <EnhancedButton
              variant="glass-ghost"
              size="icon"
              onClick={() => onSettingsClick && handleButtonClick(onSettingsClick, 'settings')}
              onMouseEnter={() => setShowTooltip('settings')}
              onMouseLeave={() => setShowTooltip(null)}
              className="w-8 h-8 p-1.5 hover:rotate-180 transition-transform duration-500"
            >
              <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" 
                />
                <path 
                  strokeLinecap="round" 
                  strokeLinejoin="round" 
                  strokeWidth={2} 
                  d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" 
                />
              </svg>
            </EnhancedButton>

            {/* Tooltip */}
            {showTooltip === 'settings' && (
              <div className="absolute bottom-full left-1/2 transform -translate-x-1/2 mb-2 z-10 animate-fade-in">
                <div className="glass-bg-strong glass-border-strong px-2 py-1 rounded text-xs glass-text whitespace-nowrap">
                  Open settings
                  <div className="absolute top-full left-1/2 transform -translate-x-1/2 w-0 h-0 border-l-2 border-r-2 border-t-2 border-transparent border-t-white/20" />
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Status Bar - Shows when listening or processing */}
      {(isListening || isProcessing) && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 overflow-hidden rounded-b-lg">
          <div 
            className={cn(
              "h-full transition-all duration-300",
              isListening && "bg-green-400 animate-pulse",
              isProcessing && "bg-blue-400 loading-shimmer"
            )}
          />
        </div>
      )}
    </EnhancedCard>
  );
}

export default EnhancedMainHeader;