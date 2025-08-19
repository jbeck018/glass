import React, { useState, useEffect, useRef, useCallback } from 'react';
import { cn, layoutUtils } from '../lib/utils';
import { EnhancedSpinner } from './EnhancedSpinner';

interface EnhancedLayoutProps {
  children: React.ReactNode;
  className?: string;
  loading?: boolean;
  error?: string | null;
  header?: React.ReactNode;
  sidebar?: React.ReactNode;
  footer?: React.ReactNode;
  sidebarCollapsed?: boolean;
  onSidebarToggle?: (collapsed: boolean) => void;
  responsive?: boolean;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  padding?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  gap?: 'none' | 'sm' | 'md' | 'lg' | 'xl';
  background?: 'glass' | 'glass-subtle' | 'glass-strong' | 'transparent';
}

const EnhancedLayout: React.FC<EnhancedLayoutProps> = ({
  children,
  className,
  loading = false,
  error = null,
  header,
  sidebar,
  footer,
  sidebarCollapsed = false,
  onSidebarToggle,
  responsive = true,
  maxWidth = 'full',
  padding = 'md',
  gap = 'md',
  background = 'transparent',
}) => {
  const [currentBreakpoint, setCurrentBreakpoint] = useState<string>('lg');
  const [isMobile, setIsMobile] = useState(false);
  const [isTablet, setIsTablet] = useState(false);
  const layoutRef = useRef<HTMLDivElement>(null);
  const resizeObserverRef = useRef<ResizeObserver>();

  // Handle responsive breakpoints
  const handleResize = useCallback(() => {
    if (!responsive) return;
    
    const breakpoint = layoutUtils.getCurrentBreakpoint();
    setCurrentBreakpoint(breakpoint);
    setIsMobile(['xs', 'sm'].includes(breakpoint));
    setIsTablet(breakpoint === 'md');
  }, [responsive]);

  useEffect(() => {
    if (!responsive) return;
    
    // Initial check
    handleResize();
    
    // Set up resize observer for more efficient monitoring
    if (layoutRef.current && 'ResizeObserver' in window) {
      resizeObserverRef.current = new ResizeObserver(handleResize);
      resizeObserverRef.current.observe(layoutRef.current);
    } else {
      // Fallback to window resize
      window.addEventListener('resize', handleResize);
    }
    
    return () => {
      if (resizeObserverRef.current) {
        resizeObserverRef.current.disconnect();
      } else {
        window.removeEventListener('resize', handleResize);
      }
    };
  }, [responsive, handleResize]);

  // Auto-collapse sidebar on mobile
  useEffect(() => {
    if (responsive && isMobile && !sidebarCollapsed && onSidebarToggle) {
      onSidebarToggle(true);
    }
  }, [isMobile, responsive, sidebarCollapsed, onSidebarToggle]);

  // Get responsive classes
  const getMaxWidthClass = () => {
    switch (maxWidth) {
      case 'sm': return 'max-w-screen-sm';
      case 'md': return 'max-w-screen-md';
      case 'lg': return 'max-w-screen-lg';
      case 'xl': return 'max-w-screen-xl';
      case '2xl': return 'max-w-screen-2xl';
      default: return 'max-w-none';
    }
  };

  const getPaddingClass = () => {
    switch (padding) {
      case 'none': return 'p-0';
      case 'sm': return 'p-2 sm:p-3';
      case 'md': return 'p-4 sm:p-6';
      case 'lg': return 'p-6 sm:p-8';
      case 'xl': return 'p-8 sm:p-12';
      default: return 'p-4 sm:p-6';
    }
  };

  const getGapClass = () => {
    switch (gap) {
      case 'none': return 'gap-0';
      case 'sm': return 'gap-2 sm:gap-3';
      case 'md': return 'gap-4 sm:gap-6';
      case 'lg': return 'gap-6 sm:gap-8';
      case 'xl': return 'gap-8 sm:gap-12';
      default: return 'gap-4 sm:gap-6';
    }
  };

  const getBackgroundClass = () => {
    switch (background) {
      case 'glass': return 'glass-bg glass-border';
      case 'glass-subtle': return 'glass-bg-subtle glass-border';
      case 'glass-strong': return 'glass-bg-strong glass-border-strong';
      default: return '';
    }
  };

  const sidebarWidth = sidebarCollapsed ? (isMobile ? 0 : 16) : (isMobile ? 72 : 64);

  return (
    <div
      ref={layoutRef}
      className={cn(
        "min-h-screen flex flex-col",
        getMaxWidthClass(),
        getBackgroundClass(),
        responsive && "transition-all duration-300 ease-out",
        className
      )}
      data-breakpoint={currentBreakpoint}
    >
      {/* Loading Overlay */}
      {loading && (
        <div className="fixed inset-0 z-50 glass-bg backdrop-blur-sm flex items-center justify-center">
          <EnhancedSpinner size="lg" variant="glass" text="Loading..." />
        </div>
      )}

      {/* Error Display */}
      {error && (
        <div className="fixed top-4 left-4 right-4 z-40 animate-slide-in-top">
          <div className="glass-bg-strong border border-red-400/30 bg-red-500/5 rounded-lg p-4">
            <div className="flex items-center gap-3">
              <svg className="w-5 h-5 text-red-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <div className="glass-text text-sm">{error}</div>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      {header && (
        <header className={cn(
          "flex-shrink-0 z-30",
          responsive && "sticky top-0"
        )}>
          {header}
        </header>
      )}

      {/* Main Content Area */}
      <div className="flex flex-1 relative">
        {/* Sidebar */}
        {sidebar && (
          <>
            {/* Mobile Sidebar Overlay */}
            {isMobile && !sidebarCollapsed && (
              <div
                className="fixed inset-0 z-20 glass-bg backdrop-blur-sm animate-fade-in"
                onClick={() => onSidebarToggle?.(true)}
              />
            )}
            
            {/* Sidebar */}
            <aside
              className={cn(
                "flex-shrink-0 z-30 transition-all duration-300 ease-out",
                isMobile ? "fixed left-0 top-0 bottom-0" : "relative",
                sidebarCollapsed 
                  ? isMobile 
                    ? "-translate-x-full" 
                    : "w-16"
                  : isMobile 
                    ? "w-72 translate-x-0" 
                    : "w-64",
                "transform"
              )}
              style={{
                marginTop: header && isMobile ? '0' : 'auto',
              }}
            >
              <div className={cn(
                "h-full glass-bg glass-border",
                isMobile && "glass-bg-strong"
              )}>
                {sidebar}
              </div>
            </aside>
          </>
        )}

        {/* Main Content */}
        <main 
          className={cn(
            "flex-1 flex flex-col min-w-0",
            getPaddingClass(),
            getGapClass(),
            responsive && "transition-all duration-300 ease-out"
          )}
          style={{
            marginLeft: sidebar && !isMobile && !sidebarCollapsed ? 0 : 0,
          }}
        >
          {/* Content */}
          <div className="flex-1">
            {children}
          </div>

          {/* Footer */}
          {footer && (
            <footer className="flex-shrink-0 mt-auto">
              {footer}
            </footer>
          )}
        </main>
      </div>

      {/* Sidebar Toggle Button for Mobile */}
      {sidebar && responsive && (onSidebarToggle) && (
        <button
          onClick={() => onSidebarToggle(!sidebarCollapsed)}
          className={cn(
            "fixed z-40 glass-button-enhanced rounded-full p-3 shadow-lg",
            "transition-all duration-300 ease-out",
            isMobile ? "bottom-4 right-4" : "top-1/2 left-4 -translate-y-1/2",
            !isMobile && sidebarCollapsed ? "opacity-100 visible" : "",
            !isMobile && !sidebarCollapsed ? "opacity-0 invisible" : ""
          )}
          aria-label={sidebarCollapsed ? "Open sidebar" : "Close sidebar"}
        >
          <svg 
            className={cn(
              "w-5 h-5 transition-transform duration-300",
              !sidebarCollapsed && "rotate-180"
            )} 
            fill="none" 
            stroke="currentColor" 
            viewBox="0 0 24 24"
          >
            <path 
              strokeLinecap="round" 
              strokeLinejoin="round" 
              strokeWidth={2} 
              d={isMobile 
                ? "M4 6h16M4 12h16M4 18h16"
                : "M11 19l-7-7 7-7m8 14l-7-7 7-7"
              } 
            />
          </svg>
        </button>
      )}

      {/* Breakpoint Indicator (Development Only) */}
      {process.env.NODE_ENV === 'development' && responsive && (
        <div className="fixed bottom-2 left-2 z-50 glass-bg glass-border px-2 py-1 rounded text-xs glass-text opacity-50">
          {currentBreakpoint}
        </div>
      )}
    </div>
  );
};

// Layout sub-components for better composition
const LayoutHeader: React.FC<{
  children: React.ReactNode;
  className?: string;
  sticky?: boolean;
}> = ({ children, className, sticky = true }) => (
  <div className={cn(
    "glass-bg glass-border-strong shadow-lg",
    sticky && "sticky top-0 z-30",
    className
  )}>
    {children}
  </div>
);

const LayoutSidebar: React.FC<{
  children: React.ReactNode;
  className?: string;
  width?: 'sm' | 'md' | 'lg';
}> = ({ children, className, width = 'md' }) => {
  const widthClass = {
    sm: 'w-48',
    md: 'w-64', 
    lg: 'w-80'
  }[width];
  
  return (
    <div className={cn(
      "h-full glass-bg glass-border overflow-y-auto",
      widthClass,
      className
    )}>
      {children}
    </div>
  );
};

const LayoutContent: React.FC<{
  children: React.ReactNode;
  className?: string;
  centerContent?: boolean;
}> = ({ children, className, centerContent = false }) => (
  <div className={cn(
    "flex-1 min-h-0",
    centerContent && "flex items-center justify-center",
    className
  )}>
    {children}
  </div>
);

const LayoutFooter: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className }) => (
  <div className={cn(
    "glass-bg glass-border-strong shadow-lg",
    className
  )}>
    {children}
  </div>
);

export { 
  EnhancedLayout,
  LayoutHeader,
  LayoutSidebar, 
  LayoutContent,
  LayoutFooter
};