/**
 * MindStream Glass - Electron Renderer Process Entry Point
 * 
 * TypeScript version of the renderer process with type-safe IPC communication.
 */

import { createTypeSafeAPI } from '@mindstream/ipc/renderer';
import type { PlatformInfo } from '@mindstream/types';

// Get platform info from preload script
const platform: PlatformInfo = (window as any).api?.platform || {
  isLinux: false,
  isMacOS: false,
  isWindows: false,
  platform: process.platform,
};

// Create type-safe API instance
const api = createTypeSafeAPI(
  (window as any).require?.('electron').ipcRenderer,
  platform
);

// Make API available globally for existing components
(window as any).mindStreamAPI = api;

// Export for TypeScript modules
export { api };

// Initialize renderer process
async function initializeRenderer(): Promise<void> {
  console.log('[Renderer] Initializing MindStream Glass renderer process...');
  
  try {
    // Check if user is authenticated
    const user = await api.getCurrentUser();
    console.log('[Renderer] Current user:', user?.display_name || 'Not authenticated');
    
    // Setup event listeners
    setupEventListeners();
    
    // Initialize UI components
    await initializeUI();
    
    console.log('[Renderer] Renderer process initialized successfully');
  } catch (error) {
    console.error('[Renderer] Failed to initialize renderer:', error);
  }
}

function setupEventListeners(): void {
  // User state changes
  api.onUserStateChanged((user) => {
    console.log('[Renderer] User state changed:', user?.display_name || 'Logged out');
    // Update UI based on authentication state
    updateAuthenticationUI(user);
  });
  
  // Team events
  api.onTeamCreated((team) => {
    console.log('[Renderer] Team created:', team.name);
    // Update team UI
  });
  
  // LocalAI progress events
  api.onLocalAIProgress((progress) => {
    console.log('[Renderer] LocalAI progress:', progress);
    // Update installation progress UI
  });
  
  // Session sharing events
  api.onSessionShared((session) => {
    console.log('[Renderer] Session shared:', session.id);
    // Update collaboration UI
  });
}

async function initializeUI(): Promise<void> {
  // This would initialize React components or vanilla JS UI
  // For now, just log that UI is ready
  console.log('[Renderer] UI components initialized');
  
  // Example: Initialize header controller
  if (typeof initializeHeaderController === 'function') {
    initializeHeaderController();
  }
  
  // Example: Initialize main app components
  if (typeof initializeMainApp === 'function') {
    initializeMainApp();
  }
}

function updateAuthenticationUI(user: any): void {
  // Update UI elements based on authentication state
  const authElements = document.querySelectorAll('[data-auth-required]');
  authElements.forEach((element) => {
    if (user) {
      element.classList.remove('hidden');
    } else {
      element.classList.add('hidden');
    }
  });
  
  // Update user display elements
  const userDisplayElements = document.querySelectorAll('[data-user-display]');
  userDisplayElements.forEach((element) => {
    if (user && element.textContent !== undefined) {
      element.textContent = user.display_name || user.email;
    }
  });
}

// Declare global functions that might exist in the current codebase
declare global {
  function initializeHeaderController(): void;
  function initializeMainApp(): void;
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeRenderer);
} else {
  initializeRenderer();
}

// Export platform info and API for use in other modules
export { platform };