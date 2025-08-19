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
    query: (query: string, params?: unknown[]) => ipcRenderer.invoke('database:query', query, params),
  },
  
  // Session management
  session: {
    create: (sessionData: Record<string, unknown>) => ipcRenderer.invoke('session:create', sessionData),
    get: (id: string) => ipcRenderer.invoke('session:get', id),
    update: (id: string, data: Record<string, unknown>) => ipcRenderer.invoke('session:update', id, data),
    delete: (id: string) => ipcRenderer.invoke('session:delete', id),
  },
  
  // Team operations
  team: {
    getCurrent: () => ipcRenderer.invoke('team:get-current'),
    switch: (teamId: string) => ipcRenderer.invoke('team:switch', teamId),
  },
  
  // Event listeners
  on: (channel: string, callback: (data: unknown) => void) => {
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
    query: (query: string, params?: unknown[]) => Promise<{ success: boolean; data: unknown[] }>;
  };
  session: {
    create: (sessionData: Record<string, unknown>) => Promise<{ success: boolean; id: string }>;
    get: (id: string) => Promise<unknown>;
    update: (id: string, data: Record<string, unknown>) => Promise<unknown>;
    delete: (id: string) => Promise<unknown>;
  };
  team: {
    getCurrent: () => Promise<{ success: boolean; data: unknown }>;
    switch: (teamId: string) => Promise<unknown>;
  };
  on: (channel: string, callback: (data: unknown) => void) => void;
  removeAllListeners: (channel: string) => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}