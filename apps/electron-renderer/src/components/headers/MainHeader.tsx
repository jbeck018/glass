import React, { useEffect } from 'react';
import { cn } from '../../lib/utils';

interface MainHeaderProps {
  className?: string;
}

export function MainHeader({ className }: MainHeaderProps) {
  // Trigger slide-in animation when mounted
  useEffect(() => {
    // This mimics the startSlideInAnimation from the original component
    console.log('[MainHeader] Starting slide-in animation');
  }, []);

  return (
    <div className={cn("main-header w-full h-full glass-bg glass-border rounded-lg animate-slide-in", className)}>
      <div className="flex items-center justify-between h-full px-4">
        <div className="flex items-center gap-3">
          <div className="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center">
            <span className="text-xs glass-text font-medium">M</span>
          </div>
          <span className="text-sm glass-text font-medium">MindStream</span>
        </div>
        
        <div className="flex items-center gap-2">
          <button className="glass-button text-xs px-2 py-1">
            Listen
          </button>
          <button className="glass-button text-xs px-2 py-1">
            Ask
          </button>
        </div>
      </div>
    </div>
  );
}

export default MainHeader;