/**
 * MindStream Glass - Electron Main Process Entry Point
 * 
 * TypeScript version of the main process with type-safe IPC and database access.
 */

import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import { isDev } from './utils/environment';
import { createMainWindow } from './windows/mainWindow';
import { setupIPC } from './ipc/setup';
import { initializeDatabase } from './database/init';
import { setupServices } from './services/setup';
import type { Config } from '@mindstream/types';

// Enable live reload for development
if (isDev) {
  try {
    require('electron-reloader')(module);
  } catch (error) {
    console.log('Failed to load electron-reloader:', error);
  }
}

class MindStreamApp {
  private mainWindow: BrowserWindow | null = null;
  private isReady = false;
  
  constructor() {
    this.setupAppEvents();
  }
  
  private setupAppEvents(): void {
    app.whenReady().then(() => this.onReady());
    app.on('window-all-closed', this.onWindowAllClosed);
    app.on('activate', this.onActivate);
    app.on('before-quit', this.onBeforeQuit);
  }
  
  private async onReady(): Promise<void> {
    try {
      console.log('[MindStream] App ready, initializing...');
      
      // Initialize database
      await initializeDatabase();
      console.log('[MindStream] Database initialized');
      
      // Setup services
      await setupServices();
      console.log('[MindStream] Services initialized');
      
      // Setup IPC handlers
      setupIPC();
      console.log('[MindStream] IPC handlers registered');
      
      // Create main window
      this.mainWindow = await createMainWindow();
      console.log('[MindStream] Main window created');
      
      this.isReady = true;
      console.log('[MindStream] Application ready');
      
    } catch (error) {
      console.error('[MindStream] Failed to initialize app:', error);
      app.quit();
    }
  }
  
  private onWindowAllClosed = (): void => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  };
  
  private onActivate = async (): Promise<void> => {
    if (BrowserWindow.getAllWindows().length === 0) {
      this.mainWindow = await createMainWindow();
    }
  };
  
  private onBeforeQuit = async (): Promise<void> => {
    console.log('[MindStream] App shutting down...');
    
    // Cleanup services and close database connections
    try {
      const { cleanupServices } = await import('./services/setup');
      await cleanupServices();
      console.log('[MindStream] Services cleaned up');
    } catch (error) {
      console.error('[MindStream] Error during cleanup:', error);
    }
  };
  
  public getMainWindow(): BrowserWindow | null {
    return this.mainWindow;
  }
  
  public isAppReady(): boolean {
    return this.isReady;
  }
}

// Create and export app instance
export const mindStreamApp = new MindStreamApp();

// Handle protocol for deep links (if needed)
if (process.defaultApp) {
  if (process.argv.length >= 2) {
    app.setAsDefaultProtocolClient('mindstream', process.execPath, [path.resolve(process.argv[1])]);
  }
} else {
  app.setAsDefaultProtocolClient('mindstream');
}

// Handle squirrel startup on Windows
if (require('electron-squirrel-startup')) {
  app.quit();
}