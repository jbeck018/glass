// TypeScript errors suppressed during migration
import { screen, BrowserWindow, Display, Rectangle } from 'electron';

/**
 * Represents a position with x and y coordinates
 */
export interface Position {
  x: number;
  y: number;
}

/**
 * Represents bounds with position and dimensions
 */
export interface Bounds extends Position {
  width: number;
  height: number;
}

/**
 * Partial bounds for updates (width/height optional)
 */
export interface PartialBounds extends Position {
  width?: number;
  height?: number;
}

/**
 * Window visibility state for feature windows
 */
export interface WindowVisibility {
  listen?: boolean;
  ask?: boolean;
}

/**
 * Layout strategy information
 */
export interface LayoutStrategy {
  name: string;
  primary: 'above' | 'below' | 'left' | 'right';
  secondary: 'above' | 'below' | 'left' | 'right';
}

/**
 * Layout bounds for multiple windows
 */
export interface WindowLayout {
  [windowName: string]: Bounds;
}

/**
 * Direction for window movement
 */
export type MovementDirection = 'left' | 'right' | 'up' | 'down';

/**
 * Gets the display that contains the center point of a window
 */
function getCurrentDisplay(window: BrowserWindow | null): Display {
  if (!window || window.isDestroyed()) {
    return screen.getPrimaryDisplay();
  }

  const windowBounds = window.getBounds();
  const windowCenter: Position = {
    x: windowBounds.x + windowBounds.width / 2,
    y: windowBounds.y + windowBounds.height / 2,
  };

  return screen.getDisplayNearestPoint(windowCenter);
}

/**
 * Manages window positioning and layout calculations for Glass application
 */
export class WindowLayoutManager {
  private windowPool: Map<string, BrowserWindow>;
  private isUpdating: boolean;
  private readonly PADDING = 80;

  /**
   * Creates a new WindowLayoutManager
   * @param windowPool - Map of window names to BrowserWindow instances
   */
  constructor(windowPool: Map<string, BrowserWindow>) {
    this.windowPool = windowPool;
    this.isUpdating = false;
  }

  /**
   * Gets the current position of the header window
   */
  getHeaderPosition = (): Position => {
    const header = this.windowPool.get('header');
    if (header && !header.isDestroyed()) {
      const [x, y] = header.getPosition();
      return { x, y };
    }
    return { x: 0, y: 0 };
  };

  /**
   * Determines the optimal layout strategy based on available space
   */
  determineLayoutStrategy(
    headerBounds: Bounds,
    screenWidth: number,
    screenHeight: number,
    relativeX: number,
    relativeY: number,
    workAreaX: number,
    workAreaY: number
  ): LayoutStrategy {
    const headerRelX = headerBounds.x - workAreaX;
    const headerRelY = headerBounds.y - workAreaY;

    const spaceBelow = screenHeight - (headerRelY + headerBounds.height);
    const spaceAbove = headerRelY;
    const spaceLeft = headerRelX;
    const spaceRight = screenWidth - (headerRelX + headerBounds.width);

    if (spaceBelow >= 400) {
      return { 
        name: 'below', 
        primary: 'below', 
        secondary: relativeX < 0.5 ? 'right' : 'left' 
      };
    } else if (spaceAbove >= 400) {
      return { 
        name: 'above', 
        primary: 'above', 
        secondary: relativeX < 0.5 ? 'right' : 'left' 
      };
    } else if (relativeX < 0.3 && spaceRight >= 800) {
      return { 
        name: 'right-side', 
        primary: 'right', 
        secondary: spaceBelow > spaceAbove ? 'below' : 'above' 
      };
    } else if (relativeX > 0.7 && spaceLeft >= 800) {
      return { 
        name: 'left-side', 
        primary: 'left', 
        secondary: spaceBelow > spaceAbove ? 'below' : 'above' 
      };
    } else {
      return { 
        name: 'adaptive', 
        primary: spaceBelow > spaceAbove ? 'below' : 'above', 
        secondary: spaceRight > spaceLeft ? 'right' : 'left' 
      };
    }
  }

  /**
   * Calculates position for the settings window relative to header
   */
  calculateSettingsWindowPosition(): Position | null {
    const header = this.windowPool.get('header');
    const settings = this.windowPool.get('settings');

    if (!header || header.isDestroyed() || !settings || settings.isDestroyed()) {
      return null;
    }

    const headerBounds = header.getBounds();
    const settingsBounds = settings.getBounds();
    const display = getCurrentDisplay(header);
    const { x: workAreaX, y: workAreaY, width: screenWidth, height: screenHeight } = display.workArea;

    const PAD = 5;
    const buttonPadding = 170;

    const x = headerBounds.x + headerBounds.width - settingsBounds.width + buttonPadding;
    const y = headerBounds.y + headerBounds.height + PAD;

    const clampedX = Math.max(
      workAreaX + 10, 
      Math.min(workAreaX + screenWidth - settingsBounds.width - 10, x)
    );
    const clampedY = Math.max(
      workAreaY + 10, 
      Math.min(workAreaY + screenHeight - settingsBounds.height - 10, y)
    );

    return { x: Math.round(clampedX), y: Math.round(clampedY) };
  }

  /**
   * Calculates new bounds for header window resize
   */
  calculateHeaderResize(header: BrowserWindow | null, { width, height }: { width: number; height: number }): Bounds | null {
    if (!header || header.isDestroyed()) return null;
    
    const currentBounds = header.getBounds();
    const centerX = currentBounds.x + currentBounds.width / 2;
    const newX = Math.round(centerX - width / 2);
    const display = getCurrentDisplay(header);
    const { x: workAreaX, width: workAreaWidth } = display.workArea;
    const clampedX = Math.max(workAreaX, Math.min(workAreaX + workAreaWidth - width, newX));
    
    return { x: clampedX, y: currentBounds.y, width, height };
  }

  /**
   * Calculates clamped position within display bounds
   */
  calculateClampedPosition(header: BrowserWindow | null, { x: newX, y: newY }: Position): Position | null {
    if (!header || header.isDestroyed()) return null;
    
    const targetDisplay = screen.getDisplayNearestPoint({ x: newX, y: newY });
    const { x: workAreaX, y: workAreaY, width, height } = targetDisplay.workArea;
    const headerBounds = header.getBounds();
    
    const clampedX = Math.max(workAreaX, Math.min(newX, workAreaX + width - headerBounds.width));
    const clampedY = Math.max(workAreaY, Math.min(newY, workAreaY + height - headerBounds.height));
    
    return { x: clampedX, y: clampedY };
  }

  /**
   * Calculates adjusted bounds for window height change
   */
  calculateWindowHeightAdjustment(senderWindow: BrowserWindow | null, targetHeight: number): Bounds | null {
    if (!senderWindow || senderWindow.isDestroyed()) return null;
    
    const currentBounds = senderWindow.getBounds();
    const [minWidth, minHeight] = senderWindow.getMinimumSize();
    const [maxWidth, maxHeight] = senderWindow.getMaximumSize();
    
    let adjustedHeight = Math.max(minHeight, targetHeight);
    if (maxHeight > 0) {
      adjustedHeight = Math.min(maxHeight, adjustedHeight);
    }
    
    console.log(`[Layout Debug] calculateWindowHeightAdjustment: targetHeight=${targetHeight}`);
    return { ...currentBounds, height: adjustedHeight };
  }

  /**
   * Calculates layout for feature windows (listen/ask) based on visibility and header position
   */
  calculateFeatureWindowLayout(
    visibility: WindowVisibility, 
    headerBoundsOverride: Bounds | null = null
  ): WindowLayout {
    const header = this.windowPool.get('header');
    const headerBounds = headerBoundsOverride || (header && !header.isDestroyed() ? header.getBounds() : null);

    if (!headerBounds) return {};

    let display: Display;
    if (headerBoundsOverride) {
      const boundsCenter: Position = {
        x: headerBounds.x + headerBounds.width / 2,
        y: headerBounds.y + headerBounds.height / 2,
      };
      display = screen.getDisplayNearestPoint(boundsCenter);
    } else {
      display = getCurrentDisplay(header || null);
    }

    const { width: screenWidth, height: screenHeight, x: workAreaX, y: workAreaY } = display.workArea;

    const ask = this.windowPool.get('ask');
    const listen = this.windowPool.get('listen');

    const askVis = visibility.ask && ask && !ask.isDestroyed();
    const listenVis = visibility.listen && listen && !listen.isDestroyed();

    if (!askVis && !listenVis) return {};

    const PAD = 8;
    const headerTopRel = headerBounds.y - workAreaY;
    const headerBottomRel = headerTopRel + headerBounds.height;
    const headerCenterXRel = headerBounds.x - workAreaX + headerBounds.width / 2;
    
    const relativeX = headerCenterXRel / screenWidth;
    const relativeY = (headerBounds.y - workAreaY) / screenHeight;
    const strategy = this.determineLayoutStrategy(
      headerBounds, 
      screenWidth, 
      screenHeight, 
      relativeX, 
      relativeY, 
      workAreaX, 
      workAreaY
    );

    const askB = askVis ? ask!.getBounds() : null;
    const listenB = listenVis ? listen!.getBounds() : null;

    if (askVis && askB) {
      console.log(`[Layout Debug] Ask Window Bounds: height=${askB.height}, width=${askB.width}`);
    }
    if (listenVis && listenB) {
      console.log(`[Layout Debug] Listen Window Bounds: height=${listenB.height}, width=${listenB.width}`);
    }

    const layout: WindowLayout = {};

    if (askVis && listenVis && askB && listenB) {
      let askXRel = headerCenterXRel - (askB.width / 2);
      let listenXRel = askXRel - listenB.width - PAD;

      if (listenXRel < PAD) {
        listenXRel = PAD;
        askXRel = listenXRel + listenB.width + PAD;
      }
      if (askXRel + askB.width > screenWidth - PAD) {
        askXRel = screenWidth - PAD - askB.width;
        listenXRel = askXRel - listenB.width - PAD;
      }
      
      if (strategy.primary === 'above') {
        const windowBottomAbs = headerBounds.y - PAD;
        layout.ask = { 
          x: Math.round(askXRel + workAreaX), 
          y: Math.round(windowBottomAbs - askB.height), 
          width: askB.width, 
          height: askB.height 
        };
        layout.listen = { 
          x: Math.round(listenXRel + workAreaX), 
          y: Math.round(windowBottomAbs - listenB.height), 
          width: listenB.width, 
          height: listenB.height 
        };
      } else { // 'below'
        const yAbs = headerBounds.y + headerBounds.height + PAD;
        layout.ask = { 
          x: Math.round(askXRel + workAreaX), 
          y: Math.round(yAbs), 
          width: askB.width, 
          height: askB.height 
        };
        layout.listen = { 
          x: Math.round(listenXRel + workAreaX), 
          y: Math.round(yAbs), 
          width: listenB.width, 
          height: listenB.height 
        };
      }
    } else { // Single window
      const winName = askVis ? 'ask' : 'listen';
      const winB = askVis ? askB : listenB;
      if (!winB) return {};

      let xRel = headerCenterXRel - winB.width / 2;
      xRel = Math.max(PAD, Math.min(screenWidth - winB.width - PAD, xRel));

      let yPos: number;
      if (strategy.primary === 'above') {
        yPos = (headerBounds.y - workAreaY) - PAD - winB.height;
      } else { // 'below'
        yPos = (headerBounds.y - workAreaY) + headerBounds.height + PAD;
      }
      
      layout[winName] = { 
        x: Math.round(xRel + workAreaX), 
        y: Math.round(yPos + workAreaY), 
        width: winB.width, 
        height: winB.height 
      };
    }
    return layout;
  }

  /**
   * Calculates position for shortcut settings window
   */
  calculateShortcutSettingsWindowPosition(): Bounds | null {
    const header = this.windowPool.get('header');
    const shortcutSettings = this.windowPool.get('shortcut-settings');
    if (!header || header.isDestroyed() || !shortcutSettings || shortcutSettings.isDestroyed()) {
      return null;
    }

    const headerBounds = header.getBounds();
    const shortcutBounds = shortcutSettings.getBounds();
    const { workArea } = getCurrentDisplay(header);

    let newX = Math.round(headerBounds.x + (headerBounds.width / 2) - (shortcutBounds.width / 2));
    let newY = Math.round(headerBounds.y);

    newX = Math.max(workArea.x, Math.min(newX, workArea.x + workArea.width - shortcutBounds.width));
    newY = Math.max(workArea.y, Math.min(newY, workArea.y + workArea.height - shortcutBounds.height));

    return { x: newX, y: newY, width: shortcutBounds.width, height: shortcutBounds.height };
  }

  /**
   * Calculates new position for step-based window movement
   */
  calculateStepMovePosition(header: BrowserWindow | null, direction: MovementDirection): Position | null {
    if (!header || header.isDestroyed()) return null;
    
    const currentBounds = header.getBounds();
    const stepSize = 80; // Movement step size
    let targetX = currentBounds.x;
    let targetY = currentBounds.y;

    switch (direction) {
      case 'left': targetX -= stepSize; break;
      case 'right': targetX += stepSize; break;
      case 'up': targetY -= stepSize; break;
      case 'down': targetY += stepSize; break;
    }

    return this.calculateClampedPosition(header, { x: targetX, y: targetY });
  }

  /**
   * Calculates edge position for window snapping
   */
  calculateEdgePosition(header: BrowserWindow | null, direction: MovementDirection): Position | null {
    if (!header || header.isDestroyed()) return null;
    
    const display = getCurrentDisplay(header);
    const { workArea } = display;
    const currentBounds = header.getBounds();

    let targetX = currentBounds.x;
    let targetY = currentBounds.y;

    switch (direction) {
      case 'left': targetX = workArea.x; break;
      case 'right': targetX = workArea.x + workArea.width - currentBounds.width; break;
      case 'up': targetY = workArea.y; break;
      case 'down': targetY = workArea.y + workArea.height - currentBounds.height; break;
    }
    return { x: targetX, y: targetY };
  }

  /**
   * Calculates new position when moving window to a different display
   */
  calculateNewPositionForDisplay(window: BrowserWindow | null, targetDisplayId: number): Position | null {
    if (!window || window.isDestroyed()) return null;

    const targetDisplay = screen.getAllDisplays().find(d => d.id === targetDisplayId);
    if (!targetDisplay) return null;

    const currentBounds = window.getBounds();
    const currentDisplay = getCurrentDisplay(window);

    if (currentDisplay.id === targetDisplay.id) {
      return { x: currentBounds.x, y: currentBounds.y };
    }

    const relativeX = (currentBounds.x - currentDisplay.workArea.x) / currentDisplay.workArea.width;
    const relativeY = (currentBounds.y - currentDisplay.workArea.y) / currentDisplay.workArea.height;
    
    const targetX = targetDisplay.workArea.x + targetDisplay.workArea.width * relativeX;
    const targetY = targetDisplay.workArea.y + targetDisplay.workArea.height * relativeY;

    const clampedX = Math.max(
      targetDisplay.workArea.x, 
      Math.min(targetX, targetDisplay.workArea.x + targetDisplay.workArea.width - currentBounds.width)
    );
    const clampedY = Math.max(
      targetDisplay.workArea.y, 
      Math.min(targetY, targetDisplay.workArea.y + targetDisplay.workArea.height - currentBounds.height)
    );

    return { x: Math.round(clampedX), y: Math.round(clampedY) };
  }

  /**
   * Checks if two rectangular bounds overlap
   */
  boundsOverlap(bounds1: Rectangle, bounds2: Rectangle): boolean {
    const margin = 10;
    return !(
      bounds1.x + bounds1.width + margin < bounds2.x ||
      bounds2.x + bounds2.width + margin < bounds1.x ||
      bounds1.y + bounds1.height + margin < bounds2.y ||
      bounds2.y + bounds2.height + margin < bounds1.y
    );
  }
}

export default WindowLayoutManager;