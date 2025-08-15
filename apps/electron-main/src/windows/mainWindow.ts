/**
 * Main window creation and management
 */

import { BrowserWindow } from 'electron';
import path from 'path';
import { isDev, getResourcePath } from '../utils/environment';

export async function createMainWindow(): Promise<BrowserWindow> {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    show: false,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      preload: path.join(__dirname, '../preload.js'),
    },
  });

  // Load the React app
  if (isDev) {
    // In development, the renderer might be served by Vite
    mainWindow.loadURL('http://localhost:5173');
    mainWindow.webContents.openDevTools();
  } else {
    // In production, load the built HTML file
    const rendererPath = getResourcePath('public/build/index.html');
    mainWindow.loadFile(rendererPath);
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  mainWindow.on('closed', () => {
    // Dereference the window object
  });

  return mainWindow;
}