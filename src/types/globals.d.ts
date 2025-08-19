/**
 * Global declarations for Electron main process
 * Provides minimal browser-like globals when they don't exist
 */

declare global {
  // Window object for main process compatibility
  interface Window {
    addEventListener?(type: string, listener: EventListener): void;
    removeEventListener?(type: string, listener: EventListener): void;
  }

  // Navigator object for main process compatibility  
  interface Navigator {
    onLine?: boolean;
    userAgent?: string;
  }

  // EventListener type for window events
  interface EventListener {
    (evt: Event): void;
  }

  // Event type for compatibility
  interface Event {
    type: string;
  }

  // Make window and navigator available but optional
  var window: Window | undefined;
  var navigator: Navigator | undefined;
}

export {};