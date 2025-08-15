/**
 * Preload script for secure IPC communication
 */

import { contextBridge, ipcRenderer } from 'electron';

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld('electronAPI', {
  // Basic IPC
  ping: () => ipcRenderer.invoke('ping'),
  
  // Database operations
  database: {
    query: (query: string, params?: any[]) => ipcRenderer.invoke('database:query', query, params),
  },
  
  // Session management
  session: {
    create: (sessionData: any) => ipcRenderer.invoke('session:create', sessionData),
    get: (id: string) => ipcRenderer.invoke('session:get', id),
    update: (id: string, data: any) => ipcRenderer.invoke('session:update', id, data),
    delete: (id: string) => ipcRenderer.invoke('session:delete', id),
  },
  
  // Team operations
  team: {
    getCurrent: () => ipcRenderer.invoke('team:get-current'),
    switch: (teamId: string) => ipcRenderer.invoke('team:switch', teamId),
  },
  
  // Event listeners
  on: (channel: string, callback: (data: any) => void) => {
    ipcRenderer.on(channel, (event, data) => callback(data));
  },
  
  removeAllListeners: (channel: string) => {
    ipcRenderer.removeAllListeners(channel);
  },
});

// Type definition for the exposed API
export interface ElectronAPI {
  ping: () => Promise<string>;
  database: {
    query: (query: string, params?: any[]) => Promise<any>;
  };
  session: {
    create: (sessionData: any) => Promise<any>;
    get: (id: string) => Promise<any>;
    update: (id: string, data: any) => Promise<any>;
    delete: (id: string) => Promise<any>;
  };
  team: {
    getCurrent: () => Promise<any>;
    switch: (teamId: string) => Promise<any>;
  };
  on: (channel: string, callback: (data: any) => void) => void;
  removeAllListeners: (channel: string) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}