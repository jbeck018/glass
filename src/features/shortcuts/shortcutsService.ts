// TypeScript errors suppressed during migration
import { globalShortcut, screen, BrowserWindow } from 'electron';

const shortcutsRepository = require('./repositories').default;
const internalBridge = require('../../bridge/internalBridge').default;
const askService = require('../ask/askService').default;

/**
 * Keyboard shortcut accelerator string (e.g., 'Cmd+Enter', 'Ctrl+Shift+S')
 */
export type KeyboardAccelerator = string;

/**
 * Shortcut action names that can be configured
 */
export type ShortcutAction = 
  | 'moveUp' 
  | 'moveDown' 
  | 'moveLeft' 
  | 'moveRight'
  | 'toggleVisibility'
  | 'toggleClickThrough'
  | 'nextStep'
  | 'manualScreenshot'
  | 'previousResponse'
  | 'nextResponse'
  | 'scrollUp'
  | 'scrollDown';

/**
 * Window names that can be managed
 */
export type WindowName = 'header' | 'listen' | 'ask' | 'settings' | 'shortcut-settings';

/**
 * Keybind configuration object
 */
export type Keybinds = {
  [action in ShortcutAction]: KeyboardAccelerator;
}

/**
 * Partial keybind configuration for updates
 */
export type PartialKeybinds = Partial<Keybinds>;

/**
 * Database keybind record structure
 */
export interface KeybindRecord {
  action: ShortcutAction;
  accelerator: KeyboardAccelerator;
}

/**
 * Service result interface
 */
export interface ServiceResult {
  success: boolean;
  error?: string;
}

/**
 * Movement direction for window operations
 */
export type MovementDirection = 'up' | 'down' | 'left' | 'right';

/**
 * Manages keyboard shortcuts for the application
 */
class ShortcutsService {
  private lastVisibleWindows: Set<WindowName>;
  private mouseEventsIgnored: boolean;
  private windowPool: Map<WindowName, BrowserWindow> | null;
  private allWindowVisibility: boolean;

  constructor() {
    this.lastVisibleWindows = new Set<WindowName>(['header']);
    this.mouseEventsIgnored = false;
    this.windowPool = null;
    this.allWindowVisibility = true;
  }

  /**
   * Initializes the shortcuts service with window pool
   */
  initialize(windowPool: Map<WindowName, BrowserWindow>): void {
    this.windowPool = windowPool;
    internalBridge.on('reregister-shortcuts', () => {
      console.log('[ShortcutsService] Reregistering shortcuts due to header state change.');
      this.registerShortcuts();
    });
    console.log('[ShortcutsService] Initialized with dependencies and event listener.');
  }

  /**
   * Opens the shortcut settings window
   */
  async openShortcutSettingsWindow(): Promise<ServiceResult> {
    if (!this.windowPool) {
      return { success: false, error: 'Service not initialized' };
    }

    const keybinds = await this.loadKeybinds();
    const shortcutWin = this.windowPool.get('shortcut-settings');
    if (!shortcutWin) {
      return { success: false, error: 'Shortcut settings window not found' };
    }

    shortcutWin.webContents.send('shortcut:loadShortcuts', keybinds);

    globalShortcut.unregisterAll();
    internalBridge.emit('window:requestVisibility', { name: 'shortcut-settings', visible: true });
    console.log('[ShortcutsService] Shortcut settings window opened.');
    return { success: true };
  }

  /**
   * Closes the shortcut settings window
   */
  async closeShortcutSettingsWindow(): Promise<ServiceResult> {
    await this.registerShortcuts();
    internalBridge.emit('window:requestVisibility', { name: 'shortcut-settings', visible: false });
    console.log('[ShortcutsService] Shortcut settings window closed.');
    return { success: true };
  }

  /**
   * Handles saving shortcuts from the settings window
   */
  async handleSaveShortcuts(newKeybinds: PartialKeybinds): Promise<ServiceResult> {
    try {
      await this.saveKeybinds(newKeybinds);
      await this.closeShortcutSettingsWindow();
      return { success: true };
    } catch (error) {
      console.error("Failed to save shortcuts:", error);
      await this.closeShortcutSettingsWindow();
      return { 
        success: false, 
        error: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Restores default shortcuts
   */
  async handleRestoreDefaults(): Promise<Keybinds> {
    return this.getDefaultKeybinds();
  }

  /**
   * Gets the default keyboard shortcuts based on platform
   */
  getDefaultKeybinds(): Keybinds {
    const isMac = process.platform === 'darwin';
    return {
      moveUp: isMac ? 'Cmd+Up' : 'Ctrl+Up',
      moveDown: isMac ? 'Cmd+Down' : 'Ctrl+Down',
      moveLeft: isMac ? 'Cmd+Left' : 'Ctrl+Left',
      moveRight: isMac ? 'Cmd+Right' : 'Ctrl+Right',
      toggleVisibility: isMac ? 'Cmd+\\' : 'Ctrl+\\',
      toggleClickThrough: isMac ? 'Cmd+M' : 'Ctrl+M',
      nextStep: isMac ? 'Cmd+Enter' : 'Ctrl+Enter',
      manualScreenshot: isMac ? 'Cmd+Shift+S' : 'Ctrl+Shift+S',
      previousResponse: isMac ? 'Cmd+[' : 'Ctrl+[',
      nextResponse: isMac ? 'Cmd+]' : 'Ctrl+]',
      scrollUp: isMac ? 'Cmd+Shift+Up' : 'Ctrl+Shift+Up',
      scrollDown: isMac ? 'Cmd+Shift+Down' : 'Ctrl+Shift+Down',
    };
  }

  /**
   * Loads keybinds from database with fallback to defaults
   */
  async loadKeybinds(): Promise<Keybinds> {
    const keybindsArray: KeybindRecord[] = await shortcutsRepository.getAllKeybinds();

    if (!keybindsArray || keybindsArray.length === 0) {
      console.log(`[Shortcuts] No keybinds found. Loading defaults.`);
      const defaults = this.getDefaultKeybinds();
      await this.saveKeybinds(defaults); 
      return defaults;
    }

    const keybinds: Partial<Keybinds> = {};
    keybindsArray.forEach(k => {
      keybinds[k.action] = k.accelerator;
    });

    const defaults = this.getDefaultKeybinds();
    let needsUpdate = false;
    for (const action in defaults) {
      const typedAction = action as ShortcutAction;
      if (!keybinds[typedAction]) {
        keybinds[typedAction] = defaults[typedAction];
        needsUpdate = true;
      }
    }

    if (needsUpdate) {
      console.log('[Shortcuts] Updating missing keybinds with defaults.');
      await this.saveKeybinds(keybinds as Keybinds);
    }

    return keybinds as Keybinds;
  }

  /**
   * Saves keybinds to database
   */
  async saveKeybinds(newKeybinds: PartialKeybinds): Promise<void> {
    const keybindsToSave: KeybindRecord[] = [];
    for (const action in newKeybinds) {
      if (Object.prototype.hasOwnProperty.call(newKeybinds, action)) {
        const typedAction = action as ShortcutAction;
        const accelerator = newKeybinds[typedAction];
        if (accelerator) {
          keybindsToSave.push({
            action: typedAction,
            accelerator: accelerator,
          });
        }
      }
    }
    await shortcutsRepository.upsertKeybinds(keybindsToSave);
    console.log(`[Shortcuts] Saved keybinds.`);
  }

  /**
   * Toggles visibility of all windows
   */
  async toggleAllWindowsVisibility(): Promise<void> {
    const targetVisibility = !this.allWindowVisibility;
    internalBridge.emit('window:requestToggleAllWindowsVisibility', {
      targetVisibility: targetVisibility
    });

    if (this.allWindowVisibility) {
      await this.registerShortcuts(true);
    } else {
      await this.registerShortcuts();
    }

    this.allWindowVisibility = !this.allWindowVisibility;
  }

  /**
   * Registers all shortcuts with the global shortcut system
   */
  async registerShortcuts(registerOnlyToggleVisibility: boolean = false): Promise<void> {
    if (!this.windowPool) {
      console.error('[Shortcuts] Service not initialized. Cannot register shortcuts.');
      return;
    }

    const keybinds = await this.loadKeybinds();
    globalShortcut.unregisterAll();
    
    const header = this.windowPool.get('header');
    const mainWindow = header;

    const sendToRenderer = (channel: string, ...args: any[]): void => {
      if (!this.windowPool) return;
      
      this.windowPool.forEach(win => {
        if (win && !win.isDestroyed()) {
          try {
            win.webContents.send(channel, ...args);
          } catch (e) {
            // Ignore errors for destroyed windows
          }
        }
      });
    };
    
    sendToRenderer('shortcuts-updated', keybinds);

    if (registerOnlyToggleVisibility) {
      const toggleKey = keybinds['toggleVisibility'];
      if (toggleKey) {
        globalShortcut.register(toggleKey, () => this.toggleAllWindowsVisibility());
      }
      console.log('[Shortcuts] registerOnlyToggleVisibility, only toggleVisibility shortcut is registered.');
      return;
    }

    // --- Hardcoded shortcuts ---
    const isMac = process.platform === 'darwin';
    const modifier = isMac ? 'Cmd' : 'Ctrl';
    
    // Monitor switching
    const displays = screen.getAllDisplays();
    if (displays.length > 1) {
      displays.forEach((display, index) => {
        const key = `${modifier}+Shift+${index + 1}`;
        globalShortcut.register(key, () => 
          internalBridge.emit('window:moveToDisplay', { displayId: display.id })
        );
      });
    }

    // Edge snapping
    const edgeDirections: Array<{ key: string; direction: MovementDirection }> = [
      { key: `${modifier}+Shift+Left`, direction: 'left' },
      { key: `${modifier}+Shift+Right`, direction: 'right' },
    ];
    edgeDirections.forEach(({ key, direction }) => {
      globalShortcut.register(key, () => {
        if (header && header.isVisible()) {
          internalBridge.emit('window:moveToEdge', { direction });
        }
      });
    });

    // --- User-configurable shortcuts ---
    const headerCurrentState = (header as any)?.currentHeaderState;
    if (headerCurrentState === 'apikey') {
      const toggleKey = keybinds['toggleVisibility'];
      if (toggleKey) {
        globalShortcut.register(toggleKey, () => this.toggleAllWindowsVisibility());
      }
      console.log('[Shortcuts] ApiKeyHeader is active, only toggleVisibility shortcut is registered.');
      return;
    }

    for (const action in keybinds) {
      const typedAction = action as ShortcutAction;
      const accelerator = keybinds[typedAction];
      if (!accelerator) continue;

      let callback: (() => void) | null = null;
      switch(typedAction) {
        case 'toggleVisibility':
          callback = () => this.toggleAllWindowsVisibility();
          break;
        case 'nextStep':
          callback = () => askService.toggleAskButton(true);
          break;
        case 'scrollUp':
          callback = () => {
            const askWindow = this.windowPool?.get('ask');
            if (askWindow && !askWindow.isDestroyed() && askWindow.isVisible()) {
              askWindow.webContents.send('scroll-response-up');
            }
          };
          break;
        case 'scrollDown':
          callback = () => {
            const askWindow = this.windowPool?.get('ask');
            if (askWindow && !askWindow.isDestroyed() && askWindow.isVisible()) {
              askWindow.webContents.send('scroll-response-down');
            }
          };
          break;
        case 'moveUp':
          callback = () => { 
            if (header && header.isVisible()) {
              internalBridge.emit('window:moveStep', { direction: 'up' }); 
            }
          };
          break;
        case 'moveDown':
          callback = () => { 
            if (header && header.isVisible()) {
              internalBridge.emit('window:moveStep', { direction: 'down' }); 
            }
          };
          break;
        case 'moveLeft':
          callback = () => { 
            if (header && header.isVisible()) {
              internalBridge.emit('window:moveStep', { direction: 'left' }); 
            }
          };
          break;
        case 'moveRight':
          callback = () => { 
            if (header && header.isVisible()) {
              internalBridge.emit('window:moveStep', { direction: 'right' }); 
            }
          };
          break;
        case 'toggleClickThrough':
          callback = () => {
            this.mouseEventsIgnored = !this.mouseEventsIgnored;
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.setIgnoreMouseEvents(this.mouseEventsIgnored, { forward: true });
              mainWindow.webContents.send('click-through-toggled', this.mouseEventsIgnored);
            }
          };
          break;
        case 'manualScreenshot':
          callback = () => {
            if (mainWindow && !mainWindow.isDestroyed()) {
              mainWindow.webContents.executeJavaScript(
                'window.captureManualScreenshot && window.captureManualScreenshot();'
              );
            }
          };
          break;
        case 'previousResponse':
          callback = () => sendToRenderer('navigate-previous-response');
          break;
        case 'nextResponse':
          callback = () => sendToRenderer('navigate-next-response');
          break;
      }
      
      if (callback) {
        try {
          globalShortcut.register(accelerator, callback);
        } catch(e) {
          console.error(`[Shortcuts] Failed to register shortcut for "${typedAction}" (${accelerator}):`, 
            e instanceof Error ? e.message : 'Unknown error');
        }
      }
    }
    console.log('[Shortcuts] All shortcuts have been registered.');
  }

  /**
   * Unregisters all shortcuts
   */
  unregisterAll(): void {
    globalShortcut.unregisterAll();
    console.log('[Shortcuts] All shortcuts have been unregistered.');
  }
}

const shortcutsService = new ShortcutsService();

export default shortcutsService;
module.exports = shortcutsService;