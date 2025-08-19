import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Animation utilities
export const animations = {
  // Easing functions
  easing: {
    ease: 'ease',
    linear: 'linear',
    easeIn: 'ease-in',
    easeOut: 'ease-out',
    easeInOut: 'ease-in-out',
    bounceIn: 'cubic-bezier(0.68, -0.55, 0.265, 1.55)',
    bounceOut: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
    spring: 'cubic-bezier(0.16, 1, 0.3, 1)',
    glass: 'cubic-bezier(0.16, 1, 0.3, 1)', // Our signature glass animation curve
  },
  
  // Duration presets
  duration: {
    fast: '150ms',
    normal: '300ms',
    slow: '500ms',
    slower: '700ms',
    slowest: '1000ms',
  },
  
  // Common animation combinations
  presets: {
    fadeIn: 'animate-fade-in',
    slideIn: 'animate-slide-in',
    scaleIn: 'animate-scale-in',
    bounceIn: 'animate-bounce-in',
    shimmer: 'animate-glass-shimmer',
    pulse: 'animate-pulse-soft',
    float: 'animate-float',
  }
};

// Focus management utilities
export const focusUtils = {
  /**
   * Get all focusable elements within a container
   */
  getFocusableElements: (container: Element): HTMLElement[] => {
    const selector = [
      'button:not([disabled])',
      'input:not([disabled])',
      'textarea:not([disabled])',
      'select:not([disabled])',
      'a[href]',
      '[tabindex]:not([tabindex="-1"])',
      '[contenteditable]',
    ].join(', ');
    
    return Array.from(container.querySelectorAll(selector)) as HTMLElement[];
  },
  
  /**
   * Trap focus within a container
   */
  trapFocus: (container: Element, e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;
    
    const focusableElements = focusUtils.getFocusableElements(container);
    if (focusableElements.length === 0) return;
    
    const firstElement = focusableElements[0];
    const lastElement = focusableElements[focusableElements.length - 1];
    
    if (e.shiftKey) {
      if (document.activeElement === firstElement) {
        e.preventDefault();
        lastElement.focus();
      }
    } else {
      if (document.activeElement === lastElement) {
        e.preventDefault();
        firstElement.focus();
      }
    }
  },
  
  /**
   * Focus the first focusable element in container
   */
  focusFirst: (container: Element) => {
    const focusableElements = focusUtils.getFocusableElements(container);
    if (focusableElements.length > 0) {
      focusableElements[0].focus();
    }
  },
};

// Accessibility utilities
export const a11yUtils = {
  /**
   * Generate a unique ID for accessibility purposes
   */
  generateId: (prefix = 'id'): string => {
    return `${prefix}-${Math.random().toString(36).substr(2, 9)}`;
  },
  
  /**
   * Announce to screen readers
   */
  announce: (message: string, priority: 'polite' | 'assertive' = 'polite') => {
    const announcer = document.createElement('div');
    announcer.setAttribute('aria-live', priority);
    announcer.setAttribute('aria-atomic', 'true');
    announcer.className = 'sr-only';
    announcer.textContent = message;
    
    document.body.appendChild(announcer);
    
    // Clean up after announcement
    setTimeout(() => {
      document.body.removeChild(announcer);
    }, 1000);
  },
  
  /**
   * Check if user prefers reduced motion
   */
  prefersReducedMotion: (): boolean => {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  },
  
  /**
   * Get appropriate ARIA attributes for interactive elements
   */
  getInteractiveAttributes: (role?: string) => {
    const base = {
      tabIndex: 0,
      role: role || 'button',
    };
    
    return base;
  },
};

// Color utilities for glass effects
export const colorUtils = {
  /**
   * Convert hex to rgba with opacity
   */
  hexToRgba: (hex: string, opacity: number): string => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  },
  
  /**
   * Glass effect color variations
   */
  glass: {
    background: {
      subtle: 'rgba(255, 255, 255, 0.08)',
      default: 'rgba(255, 255, 255, 0.12)',
      strong: 'rgba(255, 255, 255, 0.16)',
    },
    border: {
      subtle: 'rgba(255, 255, 255, 0.1)',
      default: 'rgba(255, 255, 255, 0.15)',
      strong: 'rgba(255, 255, 255, 0.2)',
    },
    text: {
      muted: 'rgba(255, 255, 255, 0.6)',
      default: 'rgba(255, 255, 255, 0.85)',
      primary: 'rgba(255, 255, 255, 1)',
    },
  },
};

// Layout utilities
export const layoutUtils = {
  /**
   * Check if element is in viewport
   */
  isInViewport: (element: Element): boolean => {
    const rect = element.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.right <= (window.innerWidth || document.documentElement.clientWidth)
    );
  },
  
  /**
   * Get element position relative to viewport
   */
  getElementPosition: (element: Element) => {
    const rect = element.getBoundingClientRect();
    return {
      top: rect.top,
      left: rect.left,
      bottom: rect.bottom,
      right: rect.right,
      width: rect.width,
      height: rect.height,
      centerX: rect.left + rect.width / 2,
      centerY: rect.top + rect.height / 2,
    };
  },
  
  /**
   * Responsive breakpoints
   */
  breakpoints: {
    xs: 480,
    sm: 640,
    md: 768,
    lg: 1024,
    xl: 1280,
    '2xl': 1536,
  },
  
  /**
   * Check current breakpoint
   */
  getCurrentBreakpoint: (): string => {
    const width = window.innerWidth;
    const { breakpoints } = layoutUtils;
    
    if (width >= breakpoints['2xl']) return '2xl';
    if (width >= breakpoints.xl) return 'xl';
    if (width >= breakpoints.lg) return 'lg';
    if (width >= breakpoints.md) return 'md';
    if (width >= breakpoints.sm) return 'sm';
    return 'xs';
  },
};

// Performance utilities
export const performanceUtils = {
  /**
   * Debounce function calls
   */
  debounce: <T extends (...args: any[]) => any>(
    func: T,
    wait: number
  ): ((...args: Parameters<T>) => void) => {
    let timeout: NodeJS.Timeout;
    return (...args: Parameters<T>) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => func(...args), wait);
    };
  },
  
  /**
   * Throttle function calls
   */
  throttle: <T extends (...args: any[]) => any>(
    func: T,
    limit: number
  ): ((...args: Parameters<T>) => void) => {
    let inThrottle: boolean;
    return (...args: Parameters<T>) => {
      if (!inThrottle) {
        func(...args);
        inThrottle = true;
        setTimeout(() => (inThrottle = false), limit);
      }
    };
  },
  
  /**
   * Request animation frame with fallback
   */
  raf: (callback: FrameRequestCallback): number => {
    return window.requestAnimationFrame || 
           window.setTimeout(callback, 1000 / 60);
  },
  
  /**
   * Cancel animation frame with fallback
   */
  cancelRaf: (id: number): void => {
    if (window.cancelAnimationFrame) {
      window.cancelAnimationFrame(id);
    } else {
      clearTimeout(id);
    }
  },
};

// Event utilities
export const eventUtils = {
  /**
   * Add event listener with cleanup
   */
  addListener: <K extends keyof WindowEventMap>(
    element: Element | Window,
    event: K,
    handler: (event: WindowEventMap[K]) => void,
    options?: AddEventListenerOptions
  ): (() => void) => {
    element.addEventListener(event, handler as EventListener, options);
    return () => element.removeEventListener(event, handler as EventListener);
  },
  
  /**
   * Check if event is from keyboard navigation
   */
  isKeyboardEvent: (event: Event): boolean => {
    return event.type === 'keydown' || event.type === 'keyup';
  },
  
  /**
   * Check if event target is interactive element
   */
  isInteractiveElement: (target: EventTarget | null): boolean => {
    if (!target || !(target instanceof Element)) return false;
    
    const interactiveTags = ['button', 'input', 'textarea', 'select', 'a'];
    const tagName = target.tagName.toLowerCase();
    
    return (
      interactiveTags.includes(tagName) ||
      target.hasAttribute('tabindex') ||
      target.hasAttribute('contenteditable') ||
      target.getAttribute('role') === 'button'
    );
  },
};

// Type utilities
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type RequiredKeys<T, K extends keyof T> = T & Required<Pick<T, K>>;

export type OptionalKeys<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

// Export all utilities as a single object for easier importing
export const glassUtils = {
  animations,
  focusUtils,
  a11yUtils,
  colorUtils,
  layoutUtils,
  performanceUtils,
  eventUtils,
};