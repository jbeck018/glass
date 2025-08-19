// TypeScript errors suppressed during migration
import { BrowserWindow, globalShortcut, screen, app, shell, Display } from 'electron';
import WindowLayoutManager from './windowLayoutManager';
import SmoothMovementManager from './smoothMovementManager';
import * as path from 'node:path';
import * as os from 'os';

// Import services and bridges
const shortcutsServiceModule = require('../features/shortcuts/shortcutsService');
const shortcutsService = shortcutsServiceModule.default || shortcutsServiceModule;
const internalBridge = require('../bridge/internalBridge').default;
const permissionRepository = require('../features/common/repositories/permission').default;

/**
 * Represents a window state name for header transitions
 */
export type HeaderState = 'apikey' | 'permission' | 'main' | 'hidden' | 'visible';

/**
 * Represents a window name that can be managed
 */
export type WindowName = 'header' | 'listen' | 'ask' | 'settings' | 'shortcut-settings';

/**
 * Visibility request data structure
 */
export interface VisibilityRequest {
  name: WindowName;
  visible: boolean;
}

/**
 * Display movement request structure
 */
export interface DisplayMoveRequest {
  displayId: number;
}

/**
 * Edge movement request structure
 */
export interface EdgeMoveRequest {
  direction: 'left' | 'right' | 'up' | 'down';
}

/**
 * Step movement request structure
 */
export interface StepMoveRequest {
  direction: 'left' | 'right' | 'up' | 'down';
}

/**
 * Window resize request structure
 */
export interface ResizeRequest {
  width: number;
  height: number;
}

/**
 * Window position request structure
 */
export interface PositionRequest {
  newX: number;
  newY: number;
}

/**
 * Window height adjustment request structure
 */
export interface HeightAdjustmentRequest {
  winName: WindowName;
  targetHeight: number;
}

/**
 * Optional liquid glass interface (if available)
 */
interface LiquidGlass {
  addView(windowHandle: any): number;
  unstable_setVariant(viewId: number, variant: any): void;
  unstable_setScrim?(viewId: number, value: number): void;
  unstable_setSubdued?(viewId: number, value: number): void;
  GlassMaterialVariant: {
    bubbles: any;
  };
}

/* ────────────────[ GLASS BYPASS ]─────────────── */
let liquidGlass: LiquidGlass | null = null;

/**
 * Checks if Liquid Glass is supported on the current macOS version
 */
const isLiquidGlassSupported = (): boolean => {
  if (process.platform !== 'darwin') {
    return false;
  }
  const majorVersion = parseInt(os.release().split('.')[0], 10);
  return majorVersion >= 26; // See you soon!
};

let shouldUseLiquidGlass = isLiquidGlassSupported();
if (shouldUseLiquidGlass) {
  try {
    liquidGlass = require('electron-liquid-glass');
  } catch (e) {
    console.warn('Could not load optional dependency "electron-liquid-glass". The feature will be disabled.');
    shouldUseLiquidGlass = false;
  }
}
/* ────────────────[ GLASS BYPASS ]─────────────── */

let isContentProtectionOn = true;
const lastVisibleWindows = new Set<WindowName>(['header']);

let currentHeaderState: HeaderState = 'apikey';
const windowPool = new Map<WindowName, BrowserWindow>();

let settingsHideTimer: NodeJS.Timeout | null = null;
let layoutManager: WindowLayoutManager | null = null;
let movementManager: SmoothMovementManager | null = null;

/**
 * Updates the layout of child windows based on currently visible windows
 */
function updateChildWindowLayouts(animated: boolean = true): void {
  const visibleWindows: { [key: string]: boolean } = {};
  const listenWin = windowPool.get('listen');
  const askWin = windowPool.get('ask');
  
  if (listenWin && !listenWin.isDestroyed() && listenWin.isVisible()) {
    visibleWindows.listen = true;
  }
  if (askWin && !askWin.isDestroyed() && askWin.isVisible()) {
    visibleWindows.ask = true;
  }

  if (Object.keys(visibleWindows).length === 0) return;

  if (layoutManager && movementManager) {
    const newLayout = layoutManager.calculateFeatureWindowLayout(visibleWindows);
    movementManager.animateLayout(newLayout, animated);
  }
}

/**
 * Shows the settings window
 */
const showSettingsWindow = (): void => {
  internalBridge.emit('window:requestVisibility', { name: 'settings', visible: true });
};

/**
 * Hides the settings window
 */
const hideSettingsWindow = (): void => {
  internalBridge.emit('window:requestVisibility', { name: 'settings', visible: false });
};

/**
 * Cancels hiding the settings window
 */
const cancelHideSettingsWindow = (): void => {
  internalBridge.emit('window:requestVisibility', { name: 'settings', visible: true });
};

/**
 * Moves window by a step in the specified direction
 */
const moveWindowStep = (direction: StepMoveRequest['direction']): void => {
  internalBridge.emit('window:moveStep', { direction });
};

/**
 * Resizes the header window
 */
const resizeHeaderWindow = ({ width, height }: ResizeRequest): void => {
  internalBridge.emit('window:resizeHeaderWindow', { width, height });
};

/**
 * Handles header animation finished event
 */
const handleHeaderAnimationFinished = (state: HeaderState): void => {
  internalBridge.emit('window:headerAnimationFinished', state);
};

/**
 * Gets the current header window position
 */
const getHeaderPosition = (): Promise<{ x: number; y: number; width: number; height: number }> => {
  return new Promise((resolve) => {
    internalBridge.emit('window:getHeaderPosition', (position: { x: number; y: number; width: number; height: number }) => {
      resolve(position);
    });
  });
};

/**
 * Moves header to a specific position
 */
const moveHeaderTo = (newX: number, newY: number): void => {
  internalBridge.emit('window:moveHeaderTo', { newX, newY });
};

/**
 * Adjusts window height
 */
const adjustWindowHeight = (winName: WindowName, targetHeight: number): void => {
  internalBridge.emit('window:adjustWindowHeight', { winName, targetHeight });
};

/**
 * Sets up window controller event handlers
 */
function setupWindowController(
  windowPool: Map<WindowName, BrowserWindow>,
  layoutManager: WindowLayoutManager,
  movementManager: SmoothMovementManager
): void {
  internalBridge.on('window:requestVisibility', ({ name, visible }: VisibilityRequest) => {
    handleWindowVisibilityRequest(windowPool, layoutManager, movementManager, name, visible);
  });

  internalBridge.on('window:requestToggleAllWindowsVisibility', ({ targetVisibility }: { targetVisibility: boolean }) => {
    changeAllWindowsVisibility(windowPool, targetVisibility);
  });

  internalBridge.on('window:moveToDisplay', ({ displayId }: DisplayMoveRequest) => {
    const header = windowPool.get('header');
    if (header && layoutManager && movementManager) {
      const newPosition = layoutManager.calculateNewPositionForDisplay(header, displayId);
      if (newPosition) {
        movementManager.animateWindowPosition(header, newPosition, {
          onComplete: () => updateChildWindowLayouts(true)
        });
      }
    }
  });

  internalBridge.on('window:moveToEdge', ({ direction }: EdgeMoveRequest) => {
    const header = windowPool.get('header');
    if (header && layoutManager && movementManager) {
      const newPosition = layoutManager.calculateEdgePosition(header, direction);
      if (newPosition) {
        movementManager.animateWindowPosition(header, newPosition, { 
          onComplete: () => updateChildWindowLayouts(true) 
        });
      }
    }
  });

  internalBridge.on('window:moveStep', ({ direction }: StepMoveRequest) => {
    const header = windowPool.get('header');
    if (header && layoutManager && movementManager) { 
      const newHeaderPosition = layoutManager.calculateStepMovePosition(header, direction);
      if (!newHeaderPosition) return;

      const futureHeaderBounds = { ...header.getBounds(), ...newHeaderPosition };
      const visibleWindows: { [key: string]: boolean } = {};
      const listenWin = windowPool.get('listen');
      const askWin = windowPool.get('ask');
      
      if (listenWin && !listenWin.isDestroyed() && listenWin.isVisible()) {
        visibleWindows.listen = true;
      }
      if (askWin && !askWin.isDestroyed() && askWin.isVisible()) {
        visibleWindows.ask = true;
      }

      const newChildLayout = layoutManager.calculateFeatureWindowLayout(visibleWindows, futureHeaderBounds);

      movementManager.animateWindowPosition(header, newHeaderPosition);
      movementManager.animateLayout(newChildLayout);
    }
  });

  internalBridge.on('window:resizeHeaderWindow', ({ width, height }: ResizeRequest) => {
    const header = windowPool.get('header');
    if (!header || movementManager?.isAnimating || !layoutManager) return;

    const newHeaderBounds = layoutManager.calculateHeaderResize(header, { width, height });
    if (!newHeaderBounds) return;
    
    const wasResizable = header.isResizable();
    if (!wasResizable) header.setResizable(true);

    movementManager.animateWindowBounds(header, newHeaderBounds, {
      onComplete: () => {
        if (!wasResizable) header.setResizable(false);
        updateChildWindowLayouts(true);
      }
    });
  });

  internalBridge.on('window:headerAnimationFinished', (state: HeaderState) => {
    const header = windowPool.get('header');
    if (!header || header.isDestroyed()) return;

    if (state === 'hidden') {
      header.hide();
    } else if (state === 'visible') {
      updateChildWindowLayouts(false);
    }
  });

  internalBridge.on('window:getHeaderPosition', (reply: Function) => {
    const header = windowPool.get('header');
    if (header && !header.isDestroyed()) {
      reply(header.getBounds());
    } else {
      reply({ x: 0, y: 0, width: 0, height: 0 });
    }
  });

  internalBridge.on('window:moveHeaderTo', ({ newX, newY }: PositionRequest) => {
    const header = windowPool.get('header');
    if (header && layoutManager) {
      const newPosition = layoutManager.calculateClampedPosition(header, { x: newX, y: newY });
      if (newPosition) {
        header.setPosition(newPosition.x, newPosition.y);
      }
    }
  });

  internalBridge.on('window:adjustWindowHeight', ({ winName, targetHeight }: HeightAdjustmentRequest) => {
    console.log(`[Layout Debug] adjustWindowHeight: targetHeight=${targetHeight}`);
    const senderWindow = windowPool.get(winName);
    if (senderWindow && layoutManager && movementManager) {
      const newBounds = layoutManager.calculateWindowHeightAdjustment(senderWindow, targetHeight);
      if (!newBounds) return;
      
      const wasResizable = senderWindow.isResizable();
      if (!wasResizable) senderWindow.setResizable(true);

      movementManager.animateWindowBounds(senderWindow, newBounds, {
        onComplete: () => {
          if (!wasResizable) senderWindow.setResizable(false);
          updateChildWindowLayouts(true);
        }
      });
    }
  });
}

/**
 * Changes visibility of all windows
 */
function changeAllWindowsVisibility(windowPool: Map<WindowName, BrowserWindow>, targetVisibility?: boolean): void {
  const header = windowPool.get('header');
  if (!header) return;

  if (typeof targetVisibility === 'boolean' && header.isVisible() === targetVisibility) {
    return;
  }

  if (header.isVisible()) {
    lastVisibleWindows.clear();

    windowPool.forEach((win, name) => {
      if (win && !win.isDestroyed() && win.isVisible()) {
        lastVisibleWindows.add(name);
      }
    });

    lastVisibleWindows.forEach(name => {
      if (name === 'header') return;
      const win = windowPool.get(name);
      if (win && !win.isDestroyed()) win.hide();
    });
    header.hide();

    return;
  }

  lastVisibleWindows.forEach(name => {
    const win = windowPool.get(name);
    if (win && !win.isDestroyed()) {
      win.show();
    }
  });
}

/**
 * Handles window visibility requests for specific windows
 */
async function handleWindowVisibilityRequest(
  windowPool: Map<WindowName, BrowserWindow>,
  layoutManager: WindowLayoutManager,
  movementManager: SmoothMovementManager,
  name: WindowName,
  shouldBeVisible: boolean
): Promise<void> {
  console.log(`[WindowManager] Request: set '${name}' visibility to ${shouldBeVisible}`);
  const win = windowPool.get(name);

  if (!win || win.isDestroyed()) {
    console.warn(`[WindowManager] Window '${name}' not found or destroyed.`);
    return;
  }

  if (name !== 'settings') {
    const isCurrentlyVisible = win.isVisible();
    if (isCurrentlyVisible === shouldBeVisible) {
      console.log(`[WindowManager] Window '${name}' is already in the desired state.`);
      return;
    }
  }

  const disableClicks = (selectedWindow: BrowserWindow): void => {
    for (const [name, win] of windowPool) {
      if (win !== selectedWindow && !win.isDestroyed()) {
        win.setIgnoreMouseEvents(true, { forward: true });
      }
    }
  };

  const restoreClicks = (): void => {
    for (const [, win] of windowPool) {
      if (!win.isDestroyed()) win.setIgnoreMouseEvents(false);
    }
  };

  if (name === 'settings') {
    if (shouldBeVisible) {
      // Cancel any pending hide operations
      if (settingsHideTimer) {
        clearTimeout(settingsHideTimer);
        settingsHideTimer = null;
      }
      const position = layoutManager.calculateSettingsWindowPosition();
      if (position) {
        win.setBounds(position);
        (win as any).__lockedByButton = true;
        win.show();
        win.moveTop();
        win.setAlwaysOnTop(true);
      } else {
        console.warn('[WindowManager] Could not calculate settings window position.');
      }
    } else {
      // Hide after a delay
      if (settingsHideTimer) {
        clearTimeout(settingsHideTimer);
      }
      settingsHideTimer = setTimeout(() => {
        if (win && !win.isDestroyed()) {
          win.setAlwaysOnTop(false);
          win.hide();
        }
        settingsHideTimer = null;
      }, 200);

      (win as any).__lockedByButton = false;
    }
    return;
  }

  if (name === 'shortcut-settings') {
    if (shouldBeVisible) {
      const newBounds = layoutManager.calculateShortcutSettingsWindowPosition();
      if (newBounds) win.setBounds(newBounds);
      
      if (process.platform === 'darwin') {
        win.setAlwaysOnTop(true, 'screen-saver');
      } else {
        win.setAlwaysOnTop(true);
      }
      disableClicks(win);
      win.show();
    } else {
      if (process.platform === 'darwin') {
        win.setAlwaysOnTop(false, 'screen-saver');
      } else {
        win.setAlwaysOnTop(false);
      }
      restoreClicks();
      win.hide();
    }
    return;
  }

  if (name === 'listen' || name === 'ask') {
    const win = windowPool.get(name);
    const otherName = name === 'listen' ? 'ask' : 'listen';
    const otherWin = windowPool.get(otherName);
    const isOtherWinVisible = otherWin && !otherWin.isDestroyed() && otherWin.isVisible();
    
    const ANIM_OFFSET_X = 50;
    const ANIM_OFFSET_Y = 20;

    const finalVisibility: { [key: string]: boolean } = {
      listen: (name === 'listen' && shouldBeVisible) || (otherName === 'listen' && Boolean(isOtherWinVisible)),
      ask: (name === 'ask' && shouldBeVisible) || (otherName === 'ask' && Boolean(isOtherWinVisible)),
    };
    if (!shouldBeVisible) {
      finalVisibility[name] = false;
    }

    const targetLayout = layoutManager.calculateFeatureWindowLayout(finalVisibility);

    if (shouldBeVisible) {
      if (!win) return;
      const targetBounds = targetLayout[name];
      if (!targetBounds) return;

      const startPos = { ...targetBounds };
      if (name === 'listen') startPos.x -= ANIM_OFFSET_X;
      else if (name === 'ask') startPos.y -= ANIM_OFFSET_Y;

      win.setOpacity(0);
      win.setBounds(startPos);
      win.show();

      movementManager.fade(win, { to: 1 });
      movementManager.animateLayout(targetLayout);

    } else {
      if (!win || !win.isVisible()) return;

      const currentBounds = win.getBounds();
      const targetPos = { ...currentBounds };
      if (name === 'listen') targetPos.x -= ANIM_OFFSET_X;
      else if (name === 'ask') targetPos.y -= ANIM_OFFSET_Y;

      movementManager.fade(win, { to: 0, onComplete: () => win.hide() });
      movementManager.animateWindowPosition(win, targetPos);
      
      // Animate other windows to new layout
      const otherWindowsLayout = { ...targetLayout };
      delete otherWindowsLayout[name];
      movementManager.animateLayout(otherWindowsLayout);
    }
  }
}

/**
 * Content protection management
 */
const setContentProtection = (status: boolean): void => {
  isContentProtectionOn = status;
  console.log(`[Protection] Content protection toggled to: ${isContentProtectionOn}`);
  windowPool.forEach(win => {
    if (win && !win.isDestroyed()) {
      win.setContentProtection(isContentProtectionOn);
    }
  });
};

const getContentProtectionStatus = (): boolean => isContentProtectionOn;

const toggleContentProtection = (): boolean => {
  const newStatus = !getContentProtectionStatus();
  setContentProtection(newStatus);
  return newStatus;
};

/**
 * Opens the login page in external browser
 */
const openLoginPage = (): void => {
  const webUrl = process.env.pickleglass_WEB_URL || 'http://localhost:3000';
  const personalizeUrl = `${webUrl}/personalize?desktop=true`;
  shell.openExternal(personalizeUrl);
  console.log('Opening personalization page:', personalizeUrl);
};

/**
 * Gets the display containing the window center
 */
function getCurrentDisplay(window: BrowserWindow | null): Display {
  if (!window || window.isDestroyed()) return screen.getPrimaryDisplay();

  const windowBounds = window.getBounds();
  const windowCenter = {
    x: windowBounds.x + windowBounds.width / 2,
    y: windowBounds.y + windowBounds.height / 2,
  };

  return screen.getDisplayNearestPoint(windowCenter);
}

/**
 * Creates feature windows (listen, ask, settings, etc.)
 */
function createFeatureWindows(header: BrowserWindow, namesToCreate?: WindowName[] | WindowName): void {
  const commonChildOptions = {
    parent: header,
    show: false,
    frame: false,
    transparent: true,
    vibrancy: undefined,
    hasShadow: false,
    skipTaskbar: true,
    hiddenInMissionControl: true,
    resizable: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '../preload.js'),
    },
  };

  const createFeatureWindow = (name: WindowName): void => {
    if (windowPool.has(name)) return;
    
    switch (name) {
      case 'listen': {
        const listen = new BrowserWindow({
          ...commonChildOptions, 
          width: 400,
          minWidth: 400,
          maxWidth: 900,
          maxHeight: 900,
        });
        listen.setContentProtection(isContentProtectionOn);
        listen.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        if (process.platform === 'darwin') {
          listen.setWindowButtonVisibility(false);
        }
        const listenLoadOptions: any = { query: { view: 'listen' } };
        if (!shouldUseLiquidGlass) {
          listen.loadFile(path.join(__dirname, '../../public/build/content.html'), listenLoadOptions);
        } else {
          listenLoadOptions.query.glass = 'true';
          listen.loadFile(path.join(__dirname, '../../public/build/content.html'), listenLoadOptions);
          listen.webContents.once('did-finish-load', () => {
            if (liquidGlass) {
              const viewId = liquidGlass.addView(listen.getNativeWindowHandle());
              if (viewId !== -1) {
                liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
              }
            }
          });
        }
        if (!app.isPackaged) {
          listen.webContents.openDevTools({ mode: 'detach' });
        }
        windowPool.set('listen', listen);
        break;
      }

      case 'ask': {
        const ask = new BrowserWindow({ ...commonChildOptions, width: 600 });
        ask.setContentProtection(isContentProtectionOn);
        ask.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        if (process.platform === 'darwin') {
          ask.setWindowButtonVisibility(false);
        }
        const askLoadOptions: any = { query: { view: 'ask' } };
        if (!shouldUseLiquidGlass) {
          ask.loadFile(path.join(__dirname, '../../public/build/content.html'), askLoadOptions);
        } else {
          askLoadOptions.query.glass = 'true';
          ask.loadFile(path.join(__dirname, '../../public/build/content.html'), askLoadOptions);
          ask.webContents.once('did-finish-load', () => {
            if (liquidGlass) {
              const viewId = liquidGlass.addView(ask.getNativeWindowHandle());
              if (viewId !== -1) {
                liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
              }
            }
          });
        }
        
        if (!app.isPackaged) {
          ask.webContents.openDevTools({ mode: 'detach' });
        }
        windowPool.set('ask', ask);
        break;
      }

      case 'settings': {
        const settings = new BrowserWindow({ 
          ...commonChildOptions, 
          width: 240, 
          maxHeight: 400, 
          parent: undefined 
        });
        settings.setContentProtection(isContentProtectionOn);
        settings.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        if (process.platform === 'darwin') {
          settings.setWindowButtonVisibility(false);
        }
        const settingsLoadOptions: any = { query: { view: 'settings' } };
        if (!shouldUseLiquidGlass) {
          settings.loadFile(path.join(__dirname, '../../public/build/content.html'), settingsLoadOptions)
            .catch(console.error);
        } else {
          settingsLoadOptions.query.glass = 'true';
          settings.loadFile(path.join(__dirname, '../../public/build/content.html'), settingsLoadOptions)
            .catch(console.error);
          settings.webContents.once('did-finish-load', () => {
            if (liquidGlass) {
              const viewId = liquidGlass.addView(settings.getNativeWindowHandle());
              if (viewId !== -1) {
                liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
              }
            }
          });
        }
        windowPool.set('settings', settings);  

        if (!app.isPackaged) {
          settings.webContents.openDevTools({ mode: 'detach' });
        }
        break;
      }

      case 'shortcut-settings': {
        const shortcutEditor = new BrowserWindow({
          ...commonChildOptions,
          width: 353,
          height: 720,
          modal: false,
          parent: undefined,
          alwaysOnTop: true,
          titleBarOverlay: false,
        });

        shortcutEditor.setContentProtection(isContentProtectionOn);
        shortcutEditor.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
        if (process.platform === 'darwin') {
          shortcutEditor.setWindowButtonVisibility(false);
        }

        const loadOptions: any = { query: { view: 'shortcut-settings' } };
        if (!shouldUseLiquidGlass) {
          shortcutEditor.loadFile(path.join(__dirname, '../../public/build/content.html'), loadOptions);
        } else {
          loadOptions.query.glass = 'true';
          shortcutEditor.loadFile(path.join(__dirname, '../../public/build/content.html'), loadOptions);
          shortcutEditor.webContents.once('did-finish-load', () => {
            if (liquidGlass) {
              const viewId = liquidGlass.addView(shortcutEditor.getNativeWindowHandle());
              if (viewId !== -1) {
                liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
              }
            }
          });
        }

        windowPool.set('shortcut-settings', shortcutEditor);
        if (!app.isPackaged) {
          shortcutEditor.webContents.openDevTools({ mode: 'detach' });
        }
        break;
      }
    }
  };

  if (Array.isArray(namesToCreate)) {
    namesToCreate.forEach(name => createFeatureWindow(name));
  } else if (typeof namesToCreate === 'string') {
    createFeatureWindow(namesToCreate);
  } else {
    createFeatureWindow('listen');
    createFeatureWindow('ask');
    createFeatureWindow('settings');
    createFeatureWindow('shortcut-settings');
  }
}

/**
 * Destroys all feature windows
 */
function destroyFeatureWindows(): void {
  const featureWindows: WindowName[] = ['listen', 'ask', 'settings', 'shortcut-settings'];
  if (settingsHideTimer) {
    clearTimeout(settingsHideTimer);
    settingsHideTimer = null;
  }
  featureWindows.forEach(name => {
    const win = windowPool.get(name);
    if (win && !win.isDestroyed()) win.destroy();
    windowPool.delete(name);
  });
}

/**
 * Creates all windows
 */
function createWindows(): Map<WindowName, BrowserWindow> {
  // Start with welcome screen dimensions
  const HEADER_HEIGHT = 450;  // Proper height for welcome screen
  const DEFAULT_WINDOW_WIDTH = 456;  // Wider for welcome screen

  const primaryDisplay = screen.getPrimaryDisplay();
  const { y: workAreaY, width: screenWidth } = primaryDisplay.workArea;

  const initialX = Math.round((screenWidth - DEFAULT_WINDOW_WIDTH) / 2);
  const initialY = workAreaY + 21;
      
  const header = new BrowserWindow({
    width: DEFAULT_WINDOW_WIDTH,
    height: HEADER_HEIGHT,
    x: initialX,
    y: initialY,
    frame: false,
    transparent: true,
    vibrancy: undefined,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    hiddenInMissionControl: true,
    resizable: false,
    focusable: true,
    acceptFirstMouse: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, '../preload.js'),
      backgroundThrottling: false,
      webSecurity: false,
      experimentalFeatures: false,
    },
    useContentSize: true,
    disableAutoHideCursor: true,
  });
  
  if (process.platform === 'darwin') {
    header.setWindowButtonVisibility(false);
  }
  
  const headerLoadOptions: any = {};
  if (!shouldUseLiquidGlass) {
    header.loadFile(path.join(__dirname, '../../public/build/header.html'), headerLoadOptions);
  } else {
    headerLoadOptions.query = { glass: 'true' };
    header.loadFile(path.join(__dirname, '../../public/build/header.html'), headerLoadOptions);
    header.webContents.once('did-finish-load', () => {
      if (liquidGlass) {
        const viewId = liquidGlass.addView(header.getNativeWindowHandle());
        if (viewId !== -1) {
          liquidGlass.unstable_setVariant(viewId, liquidGlass.GlassMaterialVariant.bubbles);
        }
      }
    });
  }
  
  windowPool.set('header', header);
  layoutManager = new WindowLayoutManager(windowPool);
  movementManager = new SmoothMovementManager(windowPool);

  header.on('moved', () => {
    if (movementManager?.isAnimating) {
      return;
    }
    updateChildWindowLayouts(false);
  });

  header.webContents.once('dom-ready', () => {
    console.log('[WindowManager] shortcutsService type:', typeof shortcutsService);
    console.log('[WindowManager] shortcutsService.initialize type:', typeof shortcutsService?.initialize);
    if (shortcutsService && typeof shortcutsService.initialize === 'function') {
      shortcutsService.initialize(windowPool);
      shortcutsService.registerShortcuts();
    } else {
      console.error('[WindowManager] shortcutsService.initialize is not a function!', shortcutsService);
    }
  });

  setupIpcHandlers(windowPool, layoutManager);
  setupWindowController(windowPool, layoutManager, movementManager);

  if (currentHeaderState === 'main') {
    createFeatureWindows(header, ['listen', 'ask', 'settings', 'shortcut-settings']);
  }

  header.setContentProtection(isContentProtectionOn);
  header.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  
  // Open DevTools in development
  if (!app.isPackaged) {
    header.webContents.openDevTools({ mode: 'detach' });
  }

  header.on('focus', () => {
    console.log('[WindowManager] Header gained focus');
  });

  header.on('blur', () => {
    console.log('[WindowManager] Header lost focus');
  });

  header.webContents.on('before-input-event', (event, input) => {
    if (input.type === 'mouseDown') {
      const target = (input as any).target;
      if (target && (target.includes('input') || target.includes('apikey'))) {
        header.focus();
      }
    }
  });

  header.on('resize', () => updateChildWindowLayouts(false));

  return windowPool;
}

/**
 * Sets up IPC handlers for display management
 */
function setupIpcHandlers(windowPool: Map<WindowName, BrowserWindow>, layoutManager: WindowLayoutManager): void {
  screen.on('display-added', (event, newDisplay) => {
    console.log('[Display] New display added:', newDisplay.id);
  });

  screen.on('display-removed', (event, oldDisplay) => {
    console.log('[Display] Display removed:', oldDisplay.id);
    const header = windowPool.get('header');

    if (header && getCurrentDisplay(header).id === oldDisplay.id) {
      const primaryDisplay = screen.getPrimaryDisplay();
      const newPosition = layoutManager.calculateNewPositionForDisplay(header, primaryDisplay.id);
      if (newPosition) {
        header.setPosition(newPosition.x, newPosition.y, false);
        updateChildWindowLayouts(false);
      }
    }
  });

  screen.on('display-metrics-changed', (event, display, changedMetrics) => {
    updateChildWindowLayouts(false);
  });
}

/**
 * Handles header state changes
 */
const handleHeaderStateChanged = (state: HeaderState): void => {
  console.log(`[WindowManager] Header state changed to: ${state}`);
  currentHeaderState = state;

  if (state === 'main') {
    const header = windowPool.get('header');
    if (header) {
      createFeatureWindows(header);
    }
  } else {         // 'apikey' | 'permission'
    destroyFeatureWindows();
  }
  internalBridge.emit('reregister-shortcuts');
};

export {
  createWindows,
  windowPool,
  toggleContentProtection,
  resizeHeaderWindow,
  getContentProtectionStatus,
  showSettingsWindow,
  hideSettingsWindow,
  cancelHideSettingsWindow,
  openLoginPage,
  moveWindowStep,
  handleHeaderStateChanged,
  handleHeaderAnimationFinished,
  getHeaderPosition,
  moveHeaderTo,
  adjustWindowHeight,
};