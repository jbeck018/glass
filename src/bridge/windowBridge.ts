/**
 * Window Bridge - IPC Bridge for Window Management Operations
 * Handles window positioning, resizing, content protection, and other window-related functionality
 * Type-safe implementation with comprehensive window management features
 */

import { ipcMain, shell, IpcMainInvokeEvent, BrowserWindow } from 'electron';
import type {
  IPCChannelName,
  IPCChannelArgs,
  IPCChannelReturn,
  WindowDimensions,
  WindowPosition,
  HeaderMovement
} from '../../packages/types/src/ipc/channels';

/**
 * Window Manager interface for type safety
 */
interface WindowManager {
  toggleContentProtection(): Promise<boolean>;
  resizeHeaderWindow(dimensions: WindowDimensions): Promise<void>;
  getContentProtectionStatus(): boolean;
  showSettingsWindow(): void;
  hideSettingsWindow(): void;
  cancelHideSettingsWindow(): void;
  openLoginPage(): Promise<void>;
  moveWindowStep(direction: 'up' | 'down' | 'left' | 'right'): Promise<void>;
  handleHeaderStateChanged(state: string): void;
  handleHeaderAnimationFinished(state: string): void;
  getHeaderPosition(): WindowPosition;
  moveHeaderTo(x: number, y: number): Promise<void>;
  adjustWindowHeight(winName: string, height: number): Promise<void>;
}

/**
 * Type-safe IPC handler registration for window operations
 */
type WindowIPCHandler<T extends IPCChannelName> = (
  event: IpcMainInvokeEvent,
  ...args: IPCChannelArgs<T>
) => Promise<IPCChannelReturn<T>> | IPCChannelReturn<T>;

/**
 * Register a type-safe window IPC handler
 */
function registerWindowHandler<T extends IPCChannelName>(
  channel: T,
  handler: WindowIPCHandler<T>
): void {
  ipcMain.handle(channel, handler);
}

/**
 * Register a type-safe window IPC listener (for events that don't return values)
 */
function registerWindowListener(
  channel: string,
  handler: (event: IpcMainInvokeEvent, ...args: unknown[]) => void
): void {
  ipcMain.on(channel, handler);
}

/**
 * Window Bridge Interface
 */
interface IWindowBridge {
  initialize(): Promise<void>;
  notifyFocusChange(win: BrowserWindow, isFocused: boolean): void;
  isInitialized(): boolean;
  getStatus(): Record<string, unknown>;
}

/**
 * Window Bridge Implementation
 */
class WindowBridge implements IWindowBridge {
  private initialized = false;
  private windowManager: WindowManager | null = null;

  /**
   * Initialize window management IPC handlers
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      console.warn('[WindowBridge] Already initialized');
      return;
    }

    console.log('[WindowBridge] Initializing window management IPC handlers...');

    try {
      // Lazy load windowManager to avoid circular dependency
      this.loadWindowManager();
      
      this.registerContentProtectionHandlers();
      this.registerWindowManagementHandlers();
      this.registerNavigationHandlers();
      this.registerHeaderHandlers();
      this.registerSettingsHandlers();
      this.registerEventListeners();

      this.initialized = true;
      console.log('[WindowBridge] Window management IPC handlers initialized successfully.');
    } catch (error) {
      console.error('[WindowBridge] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Load window manager with circular dependency protection
   */
  private loadWindowManager(): void {
    try {
      // Initialize at runtime to avoid circular dependency issues
      this.windowManager = require('../window/windowManager');
    } catch (error) {
      console.error('[WindowBridge] Failed to load window manager:', error);
      throw error;
    }
  }

  /**
   * Get window manager instance
   */
  private getWindowManager(): WindowManager {
    if (!this.windowManager) {
      this.loadWindowManager();
    }
    
    if (!this.windowManager) {
      throw new Error('Window manager not available');
    }
    
    return this.windowManager;
  }

  /**
   * Register content protection IPC handlers
   */
  private registerContentProtectionHandlers(): void {
    // Toggle content protection
    registerWindowHandler('toggle-content-protection', async (event) => {
      try {
        const wm = this.getWindowManager();
        const enabled = await wm.toggleContentProtection();
        console.log(`[WindowBridge] Content protection toggled: ${enabled}`);
        return enabled;
      } catch (error) {
        console.error('[WindowBridge] Failed to toggle content protection:', error);
        throw error;
      }
    });

    // Get content protection status
    registerWindowHandler('get-content-protection-status', (event) => {
      try {
        const wm = this.getWindowManager();
        const status = wm.getContentProtectionStatus();
        return status;
      } catch (error) {
        console.error('[WindowBridge] Failed to get content protection status:', error);
        throw error;
      }
    });
  }

  /**
   * Register window management IPC handlers
   */
  private registerWindowManagementHandlers(): void {
    // Resize header window
    registerWindowHandler('resize-header-window', async (event, dimensions) => {
      try {
        if (!dimensions || typeof dimensions.width !== 'number' || typeof dimensions.height !== 'number') {
          throw new Error('Invalid window dimensions provided');
        }

        const wm = this.getWindowManager();
        await wm.resizeHeaderWindow(dimensions);
        console.log(`[WindowBridge] Header window resized to ${dimensions.width}x${dimensions.height}`);
      } catch (error) {
        console.error('[WindowBridge] Failed to resize header window:', error);
        throw error;
      }
    });

    // Move window step
    registerWindowHandler('move-window-step', async (event, direction) => {
      try {
        if (!['up', 'down', 'left', 'right'].includes(direction)) {
          throw new Error('Invalid direction provided');
        }

        const wm = this.getWindowManager();
        await wm.moveWindowStep(direction);
        console.log(`[WindowBridge] Window moved ${direction}`);
      } catch (error) {
        console.error('[WindowBridge] Failed to move window:', error);
        throw error;
      }
    });
  }

  /**
   * Register navigation IPC handlers
   */
  private registerNavigationHandlers(): void {
    // Open login page
    registerWindowHandler('open-login-page', async (event) => {
      try {
        const wm = this.getWindowManager();
        await wm.openLoginPage();
        console.log('[WindowBridge] Login page opened');
      } catch (error) {
        console.error('[WindowBridge] Failed to open login page:', error);
        throw error;
      }
    });

    // Open personalize page
    registerWindowHandler('open-personalize-page', async (event) => {
      try {
        const wm = this.getWindowManager();
        await wm.openLoginPage(); // Same as login page for now
        console.log('[WindowBridge] Personalize page opened');
      } catch (error) {
        console.error('[WindowBridge] Failed to open personalize page:', error);
        throw error;
      }
    });

    // Open external URL
    registerWindowHandler('open-external', async (event, url) => {
      try {
        if (!url || typeof url !== 'string') {
          throw new Error('Valid URL is required');
        }

        // Validate URL format
        try {
          new URL(url);
        } catch {
          throw new Error('Invalid URL format');
        }

        await shell.openExternal(url);
        console.log(`[WindowBridge] External URL opened: ${url}`);
      } catch (error) {
        console.error('[WindowBridge] Failed to open external URL:', error);
        throw error;
      }
    });
  }

  /**
   * Register header management IPC handlers
   */
  private registerHeaderHandlers(): void {
    // Get header position
    registerWindowHandler('get-header-position', (event) => {
      try {
        const wm = this.getWindowManager();
        const position = wm.getHeaderPosition();
        return position;
      } catch (error) {
        console.error('[WindowBridge] Failed to get header position:', error);
        throw error;
      }
    });

    // Move header to position
    registerWindowHandler('move-header-to', async (event, x, y) => {
      try {
        if (typeof x !== 'number' || typeof y !== 'number') {
          throw new Error('Valid coordinates are required');
        }

        const wm = this.getWindowManager();
        await wm.moveHeaderTo(x, y);
        console.log(`[WindowBridge] Header moved to (${x}, ${y})`);
      } catch (error) {
        console.error('[WindowBridge] Failed to move header:', error);
        throw error;
      }
    });

    // Adjust window height
    registerWindowHandler('adjust-window-height', async (event, data) => {
      try {
        if (!data || typeof data.winName !== 'string' || typeof data.height !== 'number') {
          throw new Error('Valid window name and height are required');
        }

        const wm = this.getWindowManager();
        await wm.adjustWindowHeight(data.winName, data.height);
        console.log(`[WindowBridge] Window ${data.winName} height adjusted to ${data.height}`);
      } catch (error) {
        console.error('[WindowBridge] Failed to adjust window height:', error);
        throw error;
      }
    });
  }

  /**
   * Register settings window IPC handlers
   */
  private registerSettingsHandlers(): void {
    // Show settings window
    registerWindowListener('show-settings-window', (event) => {
      try {
        const wm = this.getWindowManager();
        wm.showSettingsWindow();
        console.log('[WindowBridge] Settings window shown');
      } catch (error) {
        console.error('[WindowBridge] Failed to show settings window:', error);
      }
    });

    // Hide settings window
    registerWindowListener('hide-settings-window', (event) => {
      try {
        const wm = this.getWindowManager();
        wm.hideSettingsWindow();
        console.log('[WindowBridge] Settings window hidden');
      } catch (error) {
        console.error('[WindowBridge] Failed to hide settings window:', error);
      }
    });

    // Cancel hide settings window
    registerWindowListener('cancel-hide-settings-window', (event) => {
      try {
        const wm = this.getWindowManager();
        wm.cancelHideSettingsWindow();
        console.log('[WindowBridge] Settings window hide cancelled');
      } catch (error) {
        console.error('[WindowBridge] Failed to cancel hide settings window:', error);
      }
    });
  }

  /**
   * Register event listeners for window state changes
   */
  private registerEventListeners(): void {
    // Header state changed
    registerWindowListener('header-state-changed', (event, state) => {
      try {
        if (typeof state !== 'string') {
          console.warn('[WindowBridge] Invalid header state received:', state);
          return;
        }

        const wm = this.getWindowManager();
        wm.handleHeaderStateChanged(state);
        console.log(`[WindowBridge] Header state changed: ${state}`);
      } catch (error) {
        console.error('[WindowBridge] Failed to handle header state change:', error);
      }
    });

    // Header animation finished
    registerWindowListener('header-animation-finished', (event, state) => {
      try {
        if (typeof state !== 'string') {
          console.warn('[WindowBridge] Invalid animation state received:', state);
          return;
        }

        const wm = this.getWindowManager();
        wm.handleHeaderAnimationFinished(state);
        console.log(`[WindowBridge] Header animation finished: ${state}`);
      } catch (error) {
        console.error('[WindowBridge] Failed to handle header animation finished:', error);
      }
    });
  }

  /**
   * Notify renderer of focus change
   */
  notifyFocusChange(win: BrowserWindow, isFocused: boolean): void {
    try {
      if (!win || win.isDestroyed()) {
        console.warn('[WindowBridge] Cannot notify focus change - window is destroyed');
        return;
      }

      win.webContents.send('window:focus-change', isFocused);
      console.log(`[WindowBridge] Focus change notified: ${isFocused}`);
    } catch (error) {
      console.error('[WindowBridge] Failed to notify focus change:', error);
    }
  }

  /**
   * Check if the bridge is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get bridge status information
   */
  getStatus(): Record<string, unknown> {
    return {
      initialized: this.initialized,
      window_manager_loaded: !!this.windowManager,
      handlers_registered: {
        content_protection: 2, // toggle + get status
        window_management: 2, // resize + move step
        navigation: 3, // login + personalize + external
        header: 3, // position + move + adjust height
        settings: 3, // show + hide + cancel hide
        events: 2 // state change + animation finished
      }
    };
  }

  /**
   * Get window management statistics
   */
  getWindowStatistics(): Record<string, unknown> {
    try {
      const wm = this.getWindowManager();
      return {
        content_protection_enabled: wm.getContentProtectionStatus(),
        header_position: wm.getHeaderPosition(),
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      console.error('[WindowBridge] Failed to get window statistics:', error);
      return {
        error: 'Failed to get window statistics',
        timestamp: new Date().toISOString()
      };
    }
  }
}

// Create and export singleton instance
const windowBridge = new WindowBridge();

export default windowBridge;
export { WindowBridge, type IWindowBridge };

// Legacy CommonJS export for backward compatibility
module.exports = windowBridge;