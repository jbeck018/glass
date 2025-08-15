/**
 * MindStream Glass - Main Electron Process
 * 
 * TypeScript implementation of the main Electron process with comprehensive
 * type safety for app lifecycle, service initialization, and IPC handling.
 * 
 * This is the primary entry point for the Electron application, responsible for:
 * - App lifecycle management with proper event handling
 * - Service initialization in correct dependency order
 * - Window creation and management
 * - Deep link protocol handling
 * - Graceful shutdown with cleanup
 * - WebSocket and Express server management
 * - Auto-updater integration
 */

import 'dotenv/config';

import { 
  app, 
  BrowserWindow, 
  shell, 
  ipcMain, 
  dialog, 
  desktopCapturer, 
  session,
  type IpcMainEvent
} from 'electron';
import { autoUpdater } from 'electron-updater';
import { EventEmitter } from 'events';
import express, { type Express, type Server as ExpressServer } from 'express';
import fetch from 'node-fetch';
import * as path from 'node:path';
import * as fs from 'fs';
import * as net from 'net';
import http from 'http';
import WebSocket from 'ws';

// =============================================================================
// Type-safe Service Imports
// =============================================================================

// Import window manager types - these will be dynamically loaded to avoid circular deps

// Note: Type imports will be inferred from usage since some types are not properly exported yet

// Service imports with proper typing
import listenService from './features/listen/listenService';
import * as databaseInitializer from './features/common/services/databaseInitializer';
import authService from './features/common/services/authService';
import askService from './features/ask/askService';
import settingsService from './features/settings/settingsService';
import * as sessionRepository from './features/common/repositories/session/index';
import * as modelStateService from './features/common/services/modelStateService';
import { bridgeManager } from './bridge';
import { initializeTeamServices } from './features/team/services';
import * as teamContextService from './features/common/services/teamContextService';
import * as ollamaService from './features/common/services/ollamaService';
import * as ollamaModelRepository from './features/common/repositories/ollamaModel';

// Repository imports for web data handlers
import * as sttRepository from './features/listen/stt/repositories/index';
import * as summaryRepository from './features/listen/summary/repositories/index';
import * as askRepository from './features/ask/repositories/index';
import * as userRepository from './features/common/repositories/user/index';
import * as presetRepository from './features/common/repositories/preset/index';

// =============================================================================
// Type Definitions
// =============================================================================

/**
 * Platform information for protocol handling
 */
interface PlatformInfo {
  isLinux: boolean;
  isMacOS: boolean;
  isWindows: boolean;
  platform: NodeJS.Platform;
}

/**
 * Window pool from window manager
 */
interface WindowPoolInstance {
  get(name: string): BrowserWindow | undefined;
}

/**
 * Window manager interface
 */
interface WindowManagerInstance {
  createWindows(): Promise<void>;
  windowPool: WindowPoolInstance;
}

/**
 * Runtime configuration for web stack
 */
interface RuntimeConfig {
  API_URL: string;
  WEB_URL: string;
  timestamp: number;
}

/**
 * Service initialization result
 */
interface ServiceInitializationResult {
  success: boolean;
  service: string;
  error?: Error;
  duration: number;
}

/**
 * Team services initialization result
 */
interface TeamServicesInstance {
  teamService: any;
  collaborationService: any;
  webSocketService: any;
  shutdown: () => Promise<void>;
}

/**
 * Global services type definition
 */
interface GlobalServices {
  modelStateService: any;
  teamServices: TeamServicesInstance | null;
  teamContextService: any;
}

/**
 * Web data handler request structure
 */
interface WebDataRequest {
  channel: string;
  payload?: any;
  userId?: string;
}

/**
 * Web data handler response structure
 */
interface WebDataResponse {
  success: boolean;
  data?: any;
  error?: string;
}

/**
 * Event bridge with typed event handling
 */
interface TypedEventBridge extends EventEmitter {
  emit(event: 'web-data-request', channel: string, responseChannel: string, payload?: any): boolean;
  on(event: 'web-data-request', listener: (channel: string, responseChannel: string, payload?: any) => void): this;
}

/**
 * Shutdown state tracking
 */
interface ShutdownState {
  isShuttingDown: boolean;
  startTime?: number;
  completedServices: string[];
  failedServices: Array<{ service: string; error: string }>;
}

/**
 * Global type declarations for services
 */
declare global {
  var modelStateService: any;
  var teamServices: TeamServicesInstance | null;
  var teamContextService: any;
}

// =============================================================================
// Global State Management
// =============================================================================

/**
 * Global event bridge for IPC communication
 */
const eventBridge: TypedEventBridge = new EventEmitter() as TypedEventBridge;

/**
 * Web server port allocation
 */
let WEB_PORT: number = 3000;

/**
 * Shutdown state tracking to prevent infinite loops
 */
const shutdownState: ShutdownState = {
  isShuttingDown: false,
  completedServices: [],
  failedServices: []
};

/**
 * Pending deep link URL storage
 */
let pendingDeepLinkUrl: string | null = null;

/**
 * Global team services instance
 */
let teamServices: TeamServicesInstance | null = null;

// Global service registration
global.modelStateService = modelStateService;

// =============================================================================
// Protocol Handling & Deep Link Management
// =============================================================================

/**
 * Set up protocol handling for deep links across platforms
 * Registers the app as handler for mindstream:// URLs
 */
function setupProtocolHandling(): void {
  try {
    if (!app.isDefaultProtocolClient('mindstream')) {
      const success = app.setAsDefaultProtocolClient('mindstream');
      if (success) {
        console.log('[Protocol] Successfully set as default protocol client for mindstream://');
      } else {
        console.warn('[Protocol] Failed to set as default protocol client - this may affect deep linking');
      }
    } else {
      console.log('[Protocol] Already registered as default protocol client for mindstream://');
    }
  } catch (error) {
    console.error('[Protocol] Error during protocol registration:', error);
  }

  // Handle protocol URLs on Windows/Linux (second instance)
  app.on('second-instance', (event: Electron.Event, commandLine: string[], workingDirectory: string) => {
    console.log('[Protocol] Second instance command line:', commandLine);
    
    focusMainWindow();
    
    let protocolUrl: string | null = null;
    
    // Search through all command line arguments for a valid protocol URL
    for (const arg of commandLine) {
      if (arg && typeof arg === 'string' && arg.startsWith('mindstream://')) {
        // Clean up the URL by removing problematic characters
        const cleanUrl = arg.replace(/[\\₩]/g, '');
        
        // Additional validation for Windows
        if (process.platform === 'win32') {
          // On Windows, ensure the URL doesn't contain file path indicators
          if (!cleanUrl.includes(':') || cleanUrl.indexOf('://') === cleanUrl.lastIndexOf(':')) {
            protocolUrl = cleanUrl;
            break;
          }
        } else {
          protocolUrl = cleanUrl;
          break;
        }
      }
    }
    
    if (protocolUrl) {
      console.log('[Protocol] Valid URL found from second instance:', protocolUrl);
      handleCustomUrl(protocolUrl);
    } else {
      console.log('[Protocol] No valid protocol URL found in command line arguments');
      console.log('[Protocol] Command line args:', commandLine);
    }
  });

  // Handle protocol URLs on macOS
  app.on('open-url', (event: Electron.Event, url: string) => {
    event.preventDefault();
    console.log('[Protocol] Received URL via open-url:', url);
    
    if (!url || !url.startsWith('mindstream://')) {
      console.warn('[Protocol] Invalid URL format:', url);
      return;
    }

    if (app.isReady()) {
      handleCustomUrl(url);
    } else {
      pendingDeepLinkUrl = url;
      console.log('[Protocol] App not ready, storing URL for later');
    }
  });
}

/**
 * Focus the main application window
 * @returns boolean indicating success
 */
function focusMainWindow(): boolean {
  try {
    const { windowPool }: WindowManagerInstance = require('./window/windowManager.js');
    if (windowPool) {
      const header = windowPool.get('header');
      if (header && !header.isDestroyed()) {
        if (header.isMinimized()) header.restore();
        header.focus();
        return true;
      }
    }
    
    // Fallback: focus any available window
    const windows = BrowserWindow.getAllWindows();
    if (windows.length > 0) {
      const mainWindow = windows[0];
      if (!mainWindow.isDestroyed()) {
        if (mainWindow.isMinimized()) mainWindow.restore();
        mainWindow.focus();
        return true;
      }
    }
    
    return false;
  } catch (error) {
    console.error('[Window] Error focusing main window:', error);
    return false;
  }
}

// Platform-specific URL handling for Windows startup
if (process.platform === 'win32') {
  for (const arg of process.argv) {
    if (arg && typeof arg === 'string' && arg.startsWith('mindstream://')) {
      // Clean up the URL by removing problematic characters
      const cleanUrl = arg.replace(/[\\₩]/g, '');
      
      if (!cleanUrl.includes(':') || cleanUrl.indexOf('://') === cleanUrl.lastIndexOf(':')) {
        console.log('[Protocol] Found protocol URL in initial arguments:', cleanUrl);
        pendingDeepLinkUrl = cleanUrl;
        break;
      }
    }
  }
  
  console.log('[Protocol] Initial process.argv:', process.argv);
}

// =============================================================================
// Single Instance Lock
// =============================================================================

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
  process.exit(0);
}

// Setup protocol after single instance lock
setupProtocolHandling();

// =============================================================================
// Main App Initialization
// =============================================================================

/**
 * Initialize all core services in proper dependency order
 */
async function initializeCoreServices(): Promise<ServiceInitializationResult[]> {
  const results: ServiceInitializationResult[] = [];
  
  // Database initialization
  try {
    const start = Date.now();
    await databaseInitializer.initialize();
    results.push({
      success: true,
      service: 'database',
      duration: Date.now() - start
    });
    console.log('>>> [index.ts] Database initialized successfully');
  } catch (error) {
    const duration = Date.now();
    results.push({
      success: false,
      service: 'database',
      error: error as Error,
      duration
    });
    throw error;
  }

  // Auth service initialization
  try {
    const start = Date.now();
    await authService.initialize();
    results.push({
      success: true,
      service: 'auth',
      duration: Date.now() - start
    });
    console.log('>>> [index.ts] Auth service initialized successfully');
  } catch (error) {
    const duration = Date.now();
    results.push({
      success: false,
      service: 'auth',
      error: error as Error,
      duration
    });
    throw error;
  }

  // Model state service initialization
  try {
    const start = Date.now();
    await modelStateService.initialize();
    results.push({
      success: true,
      service: 'modelState',
      duration: Date.now() - start
    });
    console.log('>>> [index.ts] Model state service initialized successfully');
  } catch (error) {
    const duration = Date.now();
    results.push({
      success: false,
      service: 'modelState',
      error: error as Error,
      duration
    });
    throw error;
  }

  return results;
}

/**
 * Initialize team services with robust error handling and timeout
 */
async function initializeTeamServicesWithTimeout(): Promise<TeamServicesInstance> {
  console.log('>>> [index.ts] Initializing team services...');
  
  try {
    teamServices = await Promise.race([
      initializeTeamServices({
        sessionRepository: sessionRepository,
        userService: null, // Will be injected if needed
        emailService: null // Will be injected if needed
      }),
      new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('Team services initialization timeout')), 10000)
      )
    ]);
    
    // Make team services globally available
    global.teamServices = teamServices;
    global.teamContextService = teamContextService;
    
    // Set up team context listener to broadcast changes
    if (teamContextService && typeof teamContextService.addListener === 'function') {
      teamContextService.addListener((event: string, data: any) => {
        try {
          BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
              win.webContents.send('team-context-changed', { event, data });
            }
          });
        } catch (broadcastError) {
          console.warn('[index.ts] Failed to broadcast team context change:', (broadcastError as Error).message);
        }
      });
    }
    
    console.log('>>> [index.ts] Team services and context initialized successfully');
    return teamServices;
    
  } catch (teamInitError) {
    console.warn('>>> [index.ts] Team services initialization failed, but app will continue:', (teamInitError as Error).message);
    
    // Initialize empty team services to prevent app crash
    const stubServices: TeamServicesInstance = {
      teamService: null,
      collaborationService: null,
      webSocketService: null,
      shutdown: async () => console.log('[Stub] Team services shutdown called')
    };
    
    global.teamServices = stubServices;
    global.teamContextService = teamContextService;
    
    return stubServices;
  }
}

/**
 * Main app ready handler with comprehensive initialization
 */
app.whenReady().then(async (): Promise<void> => {
  try {
    // Setup native loopback audio capture for Windows
    session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
      desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
        // Grant access to the first screen found with loopback audio
        callback({ video: sources[0], audio: 'loopback' });
      }).catch((error) => {
        console.error('Failed to get desktop capturer sources:', error);
        callback({});
      });
    });

    // Initialize core services
    const serviceResults = await initializeCoreServices();
    
    // Log service initialization results
    serviceResults.forEach(result => {
      if (result.success) {
        console.log(`[Init] ${result.service} service: ✅ ${result.duration}ms`);
      } else {
        console.error(`[Init] ${result.service} service: ❌ ${result.error?.message} (${result.duration}ms)`);
      }
    });

    // Initialize team services
    teamServices = await initializeTeamServicesWithTimeout();

    // Initialize all IPC bridges using the centralized bridge manager
    await bridgeManager.initializeAll();
    setupWebDataHandlers();

    // Initialize Ollama models in database
    await ollamaModelRepository.initializeDefaultModels();

    // Auto warm-up selected Ollama model in background (non-blocking)
    setTimeout(async () => {
      try {
        console.log('[index.ts] Starting background Ollama model warm-up...');
        await ollamaService.autoWarmUpSelectedModel();
      } catch (error) {
        console.log('[index.ts] Background warm-up failed (non-critical):', (error as Error).message);
      }
    }, 2000); // Wait 2 seconds after app start

    // Set up team service health monitoring
    if (teamServices && teamServices.webSocketService) {
      setInterval(() => {
        try {
          const wsStats = teamServices!.webSocketService.getStatistics();
          console.log(`[Health] WebSocket connections: ${wsStats.total_connections}, Active rooms: ${wsStats.active_rooms}`);
          
          // Cleanup expired data every 30 minutes
          teamServices!.webSocketService.cleanup();
        } catch (healthError) {
          console.warn('[Health] Team service health check failed:', (healthError as Error).message);
        }
      }, 30 * 60 * 1000); // Every 30 minutes
    }

    // Start web server and create windows ONLY after all initializations are successful
    WEB_PORT = await startWebStack();
    console.log('Web front-end listening on', WEB_PORT);
    
    const { createWindows }: WindowManagerInstance = require('./window/windowManager.js');
    await createWindows();

  } catch (err) {
    console.error('>>> [index.ts] Critical initialization error:', err);
    
    // Show error dialog to user
    await dialog.showErrorBox(
      'Application Error',
      'A critical error occurred during startup. Some features might be disabled. Please restart the application.'
    );
  }

  // Initialize auto-updater after auth is initialized
  await initAutoUpdater();

  // Process any pending deep link after everything is initialized
  if (pendingDeepLinkUrl) {
    console.log('[Protocol] Processing pending URL:', pendingDeepLinkUrl);
    await handleCustomUrl(pendingDeepLinkUrl);
    pendingDeepLinkUrl = null;
  }
});

// =============================================================================
// App Lifecycle Events
// =============================================================================

/**
 * Graceful shutdown handler with comprehensive cleanup
 */
app.on('before-quit', async (event: Electron.Event): Promise<void> => {
  // Prevent infinite loop by checking if shutdown is already in progress
  if (shutdownState.isShuttingDown) {
    console.log('[Shutdown] 🔄 Shutdown already in progress, allowing quit...');
    return;
  }
  
  console.log('[Shutdown] App is about to quit. Starting graceful shutdown...');
  
  // Set shutdown flag and start time
  shutdownState.isShuttingDown = true;
  shutdownState.startTime = Date.now();
  
  // Prevent immediate quit to allow graceful shutdown
  event.preventDefault();
  
  try {
    // 1. Stop audio capture first (immediate)
    try {
      await listenService.closeSession();
      shutdownState.completedServices.push('audio-capture');
      console.log('[Shutdown] Audio capture stopped');
    } catch (error) {
      shutdownState.failedServices.push({ 
        service: 'audio-capture', 
        error: (error as Error).message 
      });
      console.warn('[Shutdown] Audio capture stop failed:', (error as Error).message);
    }
    
    // 2. End all team collaboration sessions
    try {
      if (global.teamServices && global.teamServices.collaborationService) {
        await global.teamServices.collaborationService.cleanupExpiredSessions();
        shutdownState.completedServices.push('team-collaboration');
        console.log('[Shutdown] Team collaboration sessions cleaned up');
      }
    } catch (teamSessionError) {
      shutdownState.failedServices.push({ 
        service: 'team-collaboration', 
        error: (teamSessionError as Error).message 
      });
      console.warn('[Shutdown] Could not cleanup team sessions:', (teamSessionError as Error).message);
    }
    
    // 3. End all active sessions (database operations)
    try {
      await sessionRepository.endAllActiveSessions();
      shutdownState.completedServices.push('active-sessions');
      console.log('[Shutdown] Active sessions ended');
    } catch (dbError) {
      shutdownState.failedServices.push({ 
        service: 'active-sessions', 
        error: (dbError as Error).message 
      });
      console.warn('[Shutdown] Could not end active sessions:', (dbError as Error).message);
    }
    
    // 4. Shutdown team services
    console.log('[Shutdown] Shutting down team services...');
    try {
      if (teamServices && typeof teamServices.shutdown === 'function') {
        await teamServices.shutdown();
        shutdownState.completedServices.push('team-services');
        console.log('[Shutdown] Team services shut down successfully');
      } else if (global.teamServices && typeof global.teamServices.shutdown === 'function') {
        await global.teamServices.shutdown();
        shutdownState.completedServices.push('global-team-services');
        console.log('[Shutdown] Global team services shut down successfully');
      }
    } catch (teamError) {
      shutdownState.failedServices.push({ 
        service: 'team-services', 
        error: (teamError as Error).message 
      });
      console.warn('[Shutdown] Error shutting down team services:', (teamError as Error).message);
    }
    
    // 5. Shutdown IPC bridges
    console.log('[Shutdown] Shutting down IPC bridges...');
    try {
      await bridgeManager.shutdown();
      shutdownState.completedServices.push('ipc-bridges');
      console.log('[Shutdown] IPC bridges shut down successfully');
    } catch (bridgeError) {
      shutdownState.failedServices.push({ 
        service: 'ipc-bridges', 
        error: (bridgeError as Error).message 
      });
      console.warn('[Shutdown] Error shutting down bridges:', (bridgeError as Error).message);
    }
    
    // 6. Shutdown Ollama service (potentially time-consuming)
    console.log('[Shutdown] Shutting down Ollama service...');
    const ollamaShutdownSuccess = await Promise.race([
      ollamaService.shutdown(false), // Graceful shutdown
      new Promise<boolean>(resolve => setTimeout(() => resolve(false), 8000)) // 8s timeout
    ]);
    
    if (ollamaShutdownSuccess) {
      shutdownState.completedServices.push('ollama-graceful');
      console.log('[Shutdown] Ollama service shut down gracefully');
    } else {
      console.log('[Shutdown] Ollama shutdown timeout, forcing...');
      // Force shutdown if graceful failed
      try {
        await ollamaService.shutdown(true);
        shutdownState.completedServices.push('ollama-forced');
      } catch (forceShutdownError) {
        shutdownState.failedServices.push({ 
          service: 'ollama-forced', 
          error: (forceShutdownError as Error).message 
        });
        console.warn('[Shutdown] Force shutdown also failed:', (forceShutdownError as Error).message);
      }
    }
    
    // 7. Close database connections (final cleanup)
    try {
      databaseInitializer.close();
      shutdownState.completedServices.push('database');
      console.log('[Shutdown] Database connections closed');
    } catch (closeError) {
      shutdownState.failedServices.push({ 
        service: 'database', 
        error: (closeError as Error).message 
      });
      console.warn('[Shutdown] Error closing database:', (closeError as Error).message);
    }
    
    // Log shutdown summary
    const shutdownDuration = shutdownState.startTime ? Date.now() - shutdownState.startTime : 0;
    console.log(`[Shutdown] Graceful shutdown completed in ${shutdownDuration}ms`);
    console.log(`[Shutdown] ✅ Completed: ${shutdownState.completedServices.join(', ')}`);
    if (shutdownState.failedServices.length > 0) {
      console.log(`[Shutdown] ❌ Failed: ${shutdownState.failedServices.map(f => f.service).join(', ')}`);
    }
    
  } catch (error) {
    console.error('[Shutdown] Error during graceful shutdown:', error);
    // Continue with shutdown even if there were errors
  } finally {
    // Actually quit the app now
    console.log('[Shutdown] Exiting application...');
    app.exit(0); // Use app.exit() instead of app.quit() to force quit
  }
});

/**
 * macOS dock icon click handler
 */
app.on('activate', (): void => {
  if (BrowserWindow.getAllWindows().length === 0) {
    const { createWindows }: WindowManagerInstance = require('./window/windowManager.js');
    createWindows().catch(error => {
      console.error('[Activate] Failed to create windows:', error);
    });
  }
});

// =============================================================================
// Web Data Handlers
// =============================================================================

/**
 * Setup comprehensive web data request handlers for IPC communication
 */
function setupWebDataHandlers(): void {
  /**
   * Handle web data requests with type safety and error handling
   */
  const handleRequest = async (channel: string, responseChannel: string, payload?: any): Promise<void> => {
    let result: any;
    
    try {
      switch (channel) {
        // SESSION OPERATIONS
        case 'get-sessions':
          result = await (sessionRepository as any).getAllByUserId();
          break;
          
        case 'get-session-details': {
          const session = await sessionRepository.getById(payload);
          if (!session) {
            result = null;
            break;
          }
          const [transcripts, ai_messages, summary] = await Promise.all([
            sttRepository.getAllTranscriptsBySessionId(payload),
            askRepository.getAllAiMessagesBySessionId(payload),
            summaryRepository.getSummaryBySessionId(payload)
          ]);
          result = { session, transcripts, ai_messages, summary };
          break;
        }
        
        case 'delete-session':
          result = await sessionRepository.deleteWithRelatedData(payload);
          break;
          
        case 'create-session': {
          const id = await (sessionRepository as any).create('ask');
          if (payload && payload.title) {
            await (sessionRepository as any).updateTitle(id, payload.title);
          }
          result = { id };
          break;
        }
        
        // USER OPERATIONS
        case 'get-user-profile':
          result = await userRepository.getById();
          break;
          
        case 'update-user-profile':
          result = await userRepository.update(payload);
          break;
          
        case 'find-or-create-user':
          result = await userRepository.findOrCreate(payload);
          break;
          
        case 'save-api-key':
          result = await (modelStateService as any).setApiKey(payload.provider, payload.apiKey);
          break;
          
        case 'check-api-key-status': {
          const hasApiKey = await (modelStateService as any).hasValidApiKey();
          result = { hasApiKey };
          break;
        }
        
        case 'delete-account':
          result = await userRepository.deleteById();
          break;

        // PRESET OPERATIONS
        case 'get-presets':
          result = await presetRepository.getPresets();
          break;
          
        case 'create-preset':
          result = await (presetRepository as any).create(payload);
          (settingsService as any).notifyPresetUpdate('created', result.id, payload.title);
          break;
          
        case 'update-preset':
          result = await (presetRepository as any).update(payload.id, payload.data);
          (settingsService as any).notifyPresetUpdate('updated', payload.id, payload.data.title);
          break;
          
        case 'delete-preset':
          result = await (presetRepository as any).delete(payload);
          (settingsService as any).notifyPresetUpdate('deleted', payload);
          break;
        
        // TEAM OPERATIONS
        case 'get-user-teams':
          if (global.teamServices && global.teamServices.teamService) {
            result = await global.teamServices.teamService.getUserTeams(authService.getCurrentUserId());
          } else {
            result = [];
          }
          break;
          
        case 'get-current-team':
          if (global.teamServices && global.teamServices.teamService) {
            result = await global.teamServices.teamService.getCurrentTeam(authService.getCurrentUserId());
          } else {
            result = null;
          }
          break;
          
        case 'get-team-health':
          if (global.teamServices) {
            result = {
              websocket: global.teamServices.webSocketService 
                ? global.teamServices.webSocketService.getStatistics() 
                : null,
              services_initialized: !!global.teamServices,
              team_context: global.teamContextService 
                ? global.teamContextService.getStatistics() 
                : null,
              timestamp: new Date().toISOString()
            };
          } else {
            result = { services_initialized: false };
          }
          break;
          
        case 'switch-team-context':
          if (global.teamContextService && payload && payload.teamId) {
            const success = await global.teamContextService.switchTeam(
              payload.teamId, 
              authService.getCurrentUserId()
            );
            result = { success, teamId: payload.teamId };
          } else {
            result = { 
              success: false, 
              error: 'Team context service not available or invalid payload' 
            };
          }
          break;
          
        case 'clear-team-context':
          if (global.teamContextService) {
            global.teamContextService.clearTeamContext(authService.getCurrentUserId());
            result = { success: true };
          } else {
            result = { 
              success: false, 
              error: 'Team context service not available' 
            };
          }
          break;
          
        case 'get-team-context':
          if (global.teamContextService) {
            result = await global.teamContextService.getTeamContext();
          } else {
            result = null;
          }
          break;
        
        // BATCH OPERATIONS
        case 'get-batch-data': {
          const includes = payload 
            ? payload.split(',').map((item: string) => item.trim()) 
            : ['profile', 'presets', 'sessions'];
          const promises: Record<string, Promise<any>> = {};
    
          if (includes.includes('profile')) {
            promises.profile = userRepository.getById();
          }
          if (includes.includes('presets')) {
            promises.presets = presetRepository.getPresets();
          }
          if (includes.includes('sessions')) {
            promises.sessions = (sessionRepository as any).getAllByUserId();
          }
          if (includes.includes('teams') && global.teamServices && global.teamServices.teamService) {
            try {
              promises.teams = global.teamServices.teamService.getUserTeams(authService.getCurrentUserId());
              promises.currentTeam = global.teamServices.teamService.getCurrentTeam(authService.getCurrentUserId());
            } catch (teamError) {
              console.warn('[WebData] Failed to include team data in batch:', (teamError as Error).message);
            }
          }
          
          const batchResult: Record<string, any> = {};
          const promiseResults = await Promise.all(Object.values(promises));
          Object.keys(promises).forEach((key, index) => {
            batchResult[key] = promiseResults[index];
          });

          result = batchResult;
          break;
        }

        default:
          throw new Error(`Unknown web data channel: ${channel}`);
      }
      
      eventBridge.emit(responseChannel, { success: true, data: result });
      
    } catch (error) {
      console.error(`Error handling web data request for ${channel}:`, error);
      
      // Log team-related errors specifically
      if ((error as Error).message.includes('team') || (error as Error).message.includes('Team')) {
        console.error('[TeamError] Team operation failed:', {
          channel,
          error: (error as Error).message,
          payload,
          timestamp: new Date().toISOString()
        });
      }
      
      eventBridge.emit(responseChannel, { 
        success: false, 
        error: (error as Error).message 
      });
    }
  };
  
  eventBridge.on('web-data-request', handleRequest);
}

// =============================================================================
// Custom URL Handling
// =============================================================================

/**
 * Handle custom URL protocols with comprehensive validation
 */
async function handleCustomUrl(url: string): Promise<void> {
  try {
    console.log('[Custom URL] Processing URL:', url);
    
    // Validate and clean URL
    if (!url || typeof url !== 'string' || !url.startsWith('mindstream://')) {
      console.error('[Custom URL] Invalid URL format:', url);
      return;
    }
    
    // Clean up URL by removing problematic characters
    const cleanUrl = url.replace(/[\\₩]/g, '');
    
    // Additional validation
    if (cleanUrl !== url) {
      console.log('[Custom URL] Cleaned URL from:', url, 'to:', cleanUrl);
      url = cleanUrl;
    }
    
    const urlObj = new URL(url);
    const action = urlObj.hostname;
    const params = Object.fromEntries(urlObj.searchParams);
    
    console.log('[Custom URL] Action:', action, 'Params:', params);

    switch (action) {
      case 'login':
      case 'auth-success':
        await handleAuthCallback(params);
        break;
        
      case 'personalize':
        handlePersonalizeFromUrl(params);
        break;
        
      default: {
        const { windowPool }: WindowManagerInstance = require('./window/windowManager.js');
        const header = windowPool.get('header');
        if (header) {
          if (header.isMinimized()) header.restore();
          header.focus();
          
          const targetUrl = `http://localhost:${WEB_PORT}/${action}`;
          console.log(`[Custom URL] Navigating webview to: ${targetUrl}`);
          await header.webContents.loadURL(targetUrl);
        }
        break;
      }
    }

  } catch (error) {
    console.error('[Custom URL] Error parsing URL:', error);
  }
}

/**
 * Handle authentication callback from deep links
 */
async function handleAuthCallback(params: Record<string, string>): Promise<void> {
  const { token, provider } = params;

  if (!token) {
    console.error('[Auth] Auth callback is missing token.');
    return;
  }

  console.log(`[Auth] Received auth callback for provider: ${provider || 'unknown'}`);

  try {
    if (provider === 'supabase') {
      console.log('[Auth] Handling Supabase auth callback...');
      // Supabase auth would be handled by the auth service through its state listener
      // Just focus the window
      focusMainWindow();
    } else {
      console.log('[Auth] Unknown auth provider, focusing window...');
      focusMainWindow();
    }
    
  } catch (error) {
    console.error('[Auth] Error during auth callback:', error);
    
    // Send error event to renderer
    const { windowPool }: WindowManagerInstance = require('./window/windowManager.js');
    const header = windowPool.get('header');
    if (header) {
      header.webContents.send('auth-failed', { message: (error as Error).message });
    }
  }
}

/**
 * Handle personalization URL parameters
 */
function handlePersonalizeFromUrl(params: Record<string, string>): void {
  console.log('[Custom URL] Personalize params:', params);
  
  const { windowPool }: WindowManagerInstance = require('./window/windowManager.js');
  const header = windowPool.get('header');
  
  if (header) {
    if (header.isMinimized()) header.restore();
    header.focus();
    
    const personalizeUrl = `http://localhost:${WEB_PORT}/settings`;
    console.log(`[Custom URL] Navigating to personalize page: ${personalizeUrl}`);
    header.webContents.loadURL(personalizeUrl).catch(error => {
      console.error('[Custom URL] Failed to navigate to personalize page:', error);
    });
    
    BrowserWindow.getAllWindows().forEach(win => {
      win.webContents.send('enter-personalize-mode', {
        message: 'Personalization mode activated',
        params: params
      });
    });
  } else {
    console.error('[Custom URL] Header window not found for personalize');
  }
}

// =============================================================================
// Web Stack Management
// =============================================================================

/**
 * Get available port for server allocation
 */
function getAvailablePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, (err) => {
      if (err) reject(err);
      const port = (server.address() as net.AddressInfo).port;
      server.close(() => resolve(port));
    });
  });
}

/**
 * Start the complete web stack (frontend + API + WebSocket)
 */
async function startWebStack(): Promise<number> {
  console.log('NODE_ENV =', process.env.NODE_ENV); 
  const isDev = !app.isPackaged;

  const apiPort = await getAvailablePort();
  const frontendPort = await getAvailablePort();

  console.log(`🔧 Allocated ports: API=${apiPort}, Frontend=${frontendPort}`);

  // Set both old and new environment variable names for compatibility
  process.env.mindstream_API_PORT = apiPort.toString();
  process.env.mindstream_API_URL = `http://localhost:${apiPort}`;
  process.env.mindstream_WEB_PORT = frontendPort.toString();
  process.env.mindstream_WEB_URL = `http://localhost:${frontendPort}`;
  
  // Legacy compatibility for backend
  process.env.pickleglass_API_PORT = apiPort.toString();
  process.env.pickleglass_API_URL = `http://localhost:${apiPort}`;
  process.env.pickleglass_WEB_PORT = frontendPort.toString();
  process.env.pickleglass_WEB_URL = `http://localhost:${frontendPort}`;

  console.log(`🌍 Environment variables set:`, {
    mindstream_API_URL: process.env.mindstream_API_URL,
    mindstream_WEB_URL: process.env.mindstream_WEB_URL,
    pickleglass_API_URL: process.env.pickleglass_API_URL,
    pickleglass_WEB_URL: process.env.pickleglass_WEB_URL
  });

  const createBackendApp = require('../mindstream_web/backend_node');
  const nodeApi: Express = createBackendApp(eventBridge);

  const staticDir = app.isPackaged
    ? path.join(process.resourcesPath, 'out')
    : path.join(__dirname, '..', 'mindstream_web', 'out');

  if (!fs.existsSync(staticDir)) {
    console.error(`============================================================`);
    console.error(`[ERROR] Frontend build directory not found!`);
    console.error(`Path: ${staticDir}`);
    console.error(`Please run 'npm run build' inside the 'mindstream_web' directory first.`);
    console.error(`============================================================`);
    app.quit();
    return frontendPort;
  }

  const runtimeConfig: RuntimeConfig = {
    API_URL: `http://localhost:${apiPort}`,
    WEB_URL: `http://localhost:${frontendPort}`,
    timestamp: Date.now()
  };
  
  // Create runtime config file in temp location
  const tempDir = app.getPath('temp');
  const configPath = path.join(tempDir, 'runtime-config.json');
  fs.writeFileSync(configPath, JSON.stringify(runtimeConfig, null, 2));
  console.log(`📝 Runtime config created in temp location: ${configPath}`);

  const frontSrv = express();
  
  // Serve runtime config
  frontSrv.get('/runtime-config.json', (req, res) => {
    res.sendFile(configPath);
  });

  // SPA routing handler
  frontSrv.use((req, res, next) => {
    if (req.path.indexOf('.') === -1 && req.path !== '/') {
      const htmlPath = path.join(staticDir, req.path + '.html');
      if (fs.existsSync(htmlPath)) {
        return res.sendFile(htmlPath);
      }
    }
    next();
  });
  
  frontSrv.use(express.static(staticDir));
  
  // Start frontend server
  const frontendServer: ExpressServer = await new Promise((resolve, reject) => {
    const server = frontSrv.listen(frontendPort, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
    app.once('before-quit', () => server.close());
  });

  console.log(`✅ Frontend server started on http://localhost:${frontendPort}`);

  // Start API server
  const apiSrv = express();
  apiSrv.use(nodeApi);

  const apiServer: ExpressServer = await new Promise((resolve, reject) => {
    const server = apiSrv.listen(apiPort, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
    app.once('before-quit', () => server.close());
  });

  console.log(`✅ API server started on http://localhost:${apiPort}`);

  // Initialize WebSocket server for team collaboration if services are available
  let wsPort: number | null = null;
  try {
    if (global.teamServices && global.teamServices.webSocketService) {
      wsPort = await getAvailablePort();
      const wsServer = http.createServer();
      const wss = new WebSocket.Server({ server: wsServer });
      
      // Handle WebSocket connections
      wss.on('connection', async (ws: WebSocket, req: http.IncomingMessage) => {
        try {
          // Parse connection info from query parameters
          const url = new URL(req.url!, `http://${req.headers.host}`);
          const connectionInfo = {
            userId: url.searchParams.get('userId'),
            teamId: url.searchParams.get('teamId'),
            sessionToken: url.searchParams.get('token')
          };
          
          await global.teamServices!.webSocketService.handleConnection(ws, connectionInfo);
        } catch (error) {
          console.error('[WebSocket] Connection failed:', error);
          ws.close(4000, 'Connection failed');
        }
      });
      
      wsServer.listen(wsPort, '127.0.0.1', () => {
        console.log(`✅ WebSocket server started on ws://localhost:${wsPort}`);
      });
      
      app.once('before-quit', () => wsServer.close());
    }
  } catch (wsError) {
    console.warn('[WebSocket] Failed to start WebSocket server:', (wsError as Error).message);
  }

  console.log(`🚀 All services ready:
   Frontend: http://localhost:${frontendPort}
   API:      http://localhost:${apiPort}${wsPort ? `\n   WebSocket: ws://localhost:${wsPort}` : ''}`);

  return frontendPort;
}

// =============================================================================
// Auto-updater Integration
// =============================================================================

/**
 * Initialize auto-updater with comprehensive error handling
 */
async function initAutoUpdater(): Promise<void> {
  if (process.env.NODE_ENV === 'development') {
    console.log('Development environment, skipping auto-updater.');
    return;
  }

  try {
    await autoUpdater.checkForUpdates();
    
    autoUpdater.on('update-available', () => {
      console.log('Update available!');
      autoUpdater.downloadUpdate();
    });
    
    autoUpdater.on('update-downloaded', (info) => {
      console.log('Update downloaded:', info);
      
      dialog.showMessageBox({
        type: 'info',
        title: 'Application Update',
        message: `A new version of MindStream Glass (${info.version}) has been downloaded. It will be installed the next time you launch the application.`,
        buttons: ['Restart', 'Later']
      }).then(response => {
        if (response.response === 0) {
          autoUpdater.quitAndInstall();
        }
      });
    });
    
    autoUpdater.on('error', (err) => {
      console.error('Error in auto-updater:', err);
    });
    
  } catch (err) {
    console.error('Error initializing auto-updater:', err);
  }
}