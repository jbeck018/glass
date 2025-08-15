import { BrowserWindow } from 'electron';
import { Position, Bounds, WindowLayout } from './windowLayoutManager';

/**
 * Animation options for window movements
 */
export interface AnimationOptions {
  sizeOverride?: { width: number; height: number };
  onComplete?: () => void;
  duration?: number;
}

/**
 * Fade animation options
 */
export interface FadeOptions {
  from?: number;
  to: number;
  duration?: number;
  onComplete?: () => void;
}

/**
 * Manages smooth animations and movements for application windows
 */
export class SmoothMovementManager {
  private windowPool: Map<string, BrowserWindow>;
  private stepSize: number;
  private animationDuration: number;
  private headerPosition: Position;
  public isAnimating: boolean;
  private hiddenPosition: Position | null;
  private lastVisiblePosition: Position | null;
  private currentDisplayId: number | null;
  private animationFrameId: NodeJS.Timeout | null;
  private animationTimers: Map<BrowserWindow, NodeJS.Timeout>;

  constructor(windowPool: Map<string, BrowserWindow>) {
    this.windowPool = windowPool;
    this.stepSize = 80;
    this.animationDuration = 300;
    this.headerPosition = { x: 0, y: 0 };
    this.isAnimating = false;
    this.hiddenPosition = null;
    this.lastVisiblePosition = null;
    this.currentDisplayId = null;
    this.animationFrameId = null;
    this.animationTimers = new Map();
  }

  /**
   * Validates if a window is still valid for operations
   */
  private _isWindowValid(win: BrowserWindow): boolean {
    if (!win || win.isDestroyed()) {
      // Clean up any associated timer
      if (this.animationTimers.has(win)) {
        clearTimeout(this.animationTimers.get(win)!);
        this.animationTimers.delete(win);
      }
      return false;
    }
    return true;
  }

  /**
   * Animates a window to a target position with optional size override
   */
  animateWindow(
    win: BrowserWindow,
    targetX: number,
    targetY: number,
    options: AnimationOptions = {}
  ): void {
    if (!this._isWindowValid(win)) {
      if (options.onComplete) options.onComplete();
      return;
    }

    const { sizeOverride, onComplete, duration: animDuration } = options;
    const start = win.getBounds();
    const startTime = Date.now();
    const duration = animDuration || this.animationDuration;
    const { width, height } = sizeOverride || start;

    const step = (): void => {
      if (!this._isWindowValid(win)) {
        if (onComplete) onComplete();
        return;
      }

      const p = Math.min((Date.now() - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3); // ease-out-cubic
      const x = start.x + (targetX - start.x) * eased;
      const y = start.y + (targetY - start.y) * eased;

      win.setBounds({ x: Math.round(x), y: Math.round(y), width, height });

      if (p < 1) {
        setTimeout(step, 8);
      } else {
        if (onComplete) {
          onComplete();
        }
      }
    };
    step();
  }

  /**
   * Fades a window in or out
   */
  fade(win: BrowserWindow, options: FadeOptions): void {
    if (!this._isWindowValid(win)) {
      if (options.onComplete) options.onComplete();
      return;
    }

    const { from, to, duration = 250, onComplete } = options;
    const startOpacity = from ?? win.getOpacity();
    const startTime = Date.now();
    
    const step = (): void => {
      if (!this._isWindowValid(win)) {
        if (onComplete) onComplete();
        return;
      }
      
      const progress = Math.min(1, (Date.now() - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      win.setOpacity(startOpacity + (to - startOpacity) * eased);

      if (progress < 1) {
        setTimeout(step, 8);
      } else {
        win.setOpacity(to);
        if (onComplete) onComplete();
      }
    };
    step();
  }

  /**
   * Animates window bounds (position and size)
   */
  animateWindowBounds(win: BrowserWindow, targetBounds: Bounds, options: AnimationOptions = {}): void {
    if (this.animationTimers.has(win)) {
      clearTimeout(this.animationTimers.get(win)!);
    }

    if (!this._isWindowValid(win)) {
      if (options.onComplete) options.onComplete();
      return;
    }

    this.isAnimating = true;

    const startBounds = win.getBounds();
    const startTime = Date.now();
    const duration = options.duration || this.animationDuration;

    const step = (): void => {
      if (!this._isWindowValid(win)) {
        if (options.onComplete) options.onComplete();
        return;
      }
      
      const progress = Math.min(1, (Date.now() - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);

      const newBounds: Bounds = {
        x: Math.round(startBounds.x + (targetBounds.x - startBounds.x) * eased),
        y: Math.round(startBounds.y + (targetBounds.y - startBounds.y) * eased),
        width: Math.round(startBounds.width + ((targetBounds.width ?? startBounds.width) - startBounds.width) * eased),
        height: Math.round(startBounds.height + ((targetBounds.height ?? startBounds.height) - startBounds.height) * eased),
      };
      win.setBounds(newBounds);

      if (progress < 1) {
        const timerId = setTimeout(step, 8);
        this.animationTimers.set(win, timerId);
      } else {
        win.setBounds(targetBounds);
        this.animationTimers.delete(win);
        
        if (this.animationTimers.size === 0) {
          this.isAnimating = false;
        }
        
        if (options.onComplete) options.onComplete();
      }
    };
    step();
  }

  /**
   * Animates window to a new position while maintaining size
   */
  animateWindowPosition(win: BrowserWindow, targetPosition: Position, options: AnimationOptions = {}): void {
    if (!this._isWindowValid(win)) {
      if (options.onComplete) options.onComplete();
      return;
    }
    
    const currentBounds = win.getBounds();
    const targetBounds: Bounds = { ...currentBounds, ...targetPosition };
    this.animateWindowBounds(win, targetBounds, options);
  }

  /**
   * Animates multiple windows to their target layout positions
   */
  animateLayout(layout: WindowLayout, animated: boolean = true): void {
    if (!layout) return;
    
    for (const winName in layout) {
      const win = this.windowPool.get(winName);
      const targetBounds = layout[winName];
      if (win && !win.isDestroyed() && targetBounds) {
        if (animated) {
          this.animateWindowBounds(win, targetBounds);
        } else {
          win.setBounds(targetBounds);
        }
      }
    }
  }

  /**
   * Destroys the movement manager and cleans up resources
   */
  destroy(): void {
    if (this.animationFrameId) {
      clearTimeout(this.animationFrameId);
      this.animationFrameId = null;
    }
    
    // Clear all animation timers
    for (const timer of this.animationTimers.values()) {
      clearTimeout(timer);
    }
    this.animationTimers.clear();
    
    this.isAnimating = false;
    console.log('[Movement] Manager destroyed');
  }
}

export default SmoothMovementManager;