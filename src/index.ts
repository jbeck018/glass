// try {
//     const reloader = require('electron-reloader');
//     reloader(module, {
//     });
// } catch (err) {
// }

// TypeScript errors suppressed during migration
import 'dotenv/config';

// Temporarily disabled - causing app to exit on macOS
// if (require('electron-squirrel-startup')) {
//     process.exit(0);
// }

import { app, BrowserWindow, shell, ipcMain, dialog, desktopCapturer, session } from 'electron';
import { createWindows } from './window/windowManager';
import listenService from './features/listen/listenService';
import databaseInitializer from './features/common/services/databaseInitializer';
import authService from './features/common/services/authService';
import path from 'node:path';
import express from 'express';
import fetch from 'node-fetch';
import updateService from './features/common/services/updateService';
import { EventEmitter } from 'events';
import askService from './features/ask/askService';
import settingsService from './features/settings/settingsService';
import sessionRepository from './features/common/repositories/session';
import modelStateService from './features/common/services/modelStateService';
import { bridgeManager } from './bridge';
import { initializeTeamServices } from './features/team/services';
import teamContextService from './features/common/services/teamContextService';
import ollamaService from './features/common/services/ollamaService';
import errorRecoveryService from './features/common/services/errorRecoveryService';
import ollamaModelRepository from './features/common/repositories/ollamaModel';
import userRepository from './features/common/repositories/user';
import presetRepository from './features/common/repositories/preset';
import sttRepository from './features/listen/stt/repositories';
import summaryRepository from './features/listen/summary/repositories';
import askRepository from './features/ask/repositories';
import { Server } from 'http';
import WebSocket from 'ws';
import * as http from 'http';
import * as fs from 'fs';

// TypeScript interfaces
interface ConnectionInfo {
    userId: string | null;
    teamId: string | null;
    sessionToken: string | null;
}

interface ExtendedTeamServices {
    teamService?: {
        getUserTeams: (userId: string) => Promise<any[]>;
        getCurrentTeam: (userId: string) => Promise<any>;
        getTeamDetails: (teamId: string) => Promise<any>;
    };
    collaborationService?: {
        cleanupExpiredSessions?: () => Promise<void>;
    };
    webSocketService?: {
        getStatistics: () => { total_connections: number; active_rooms: number };
        cleanup: () => void;
    };
    shutdown?: () => Promise<void>;
    getUserTeams?: (userId: string) => Promise<any[]>;
    getCurrentTeam?: (userId: string) => Promise<any>;
}

interface RuntimeConfig {
    API_URL: string;
    WEB_URL: string;
    timestamp: number;
}

interface WebDataPayload {
    id?: string;
    title?: string;
    data?: any;
    includes?: string;
    provider?: string;
    apiKey?: string;
    teamId?: string;
    // User profile properties
    uid?: string;
    displayName?: string;
    email?: string;
}

interface AuthCallbackParams {
    token?: string;
    provider?: string;
}

interface PersonalizeParams {
    [key: string]: string;
}

// Global variables
const eventBridge = new EventEmitter();
let WEB_PORT = 3000;
let isShuttingDown = false; // Flag to prevent infinite shutdown loop

//////// after_modelStateService ////////
(global as any).modelStateService = modelStateService;
//////// after_modelStateService ////////

// Global team services
let teamServices: ExtendedTeamServices | null = null;

// Native deep link handling - cross-platform compatible
let pendingDeepLinkUrl: string | null = null;

function setupProtocolHandling(): void {
    // Protocol registration - must be done before app is ready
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

    // Handle protocol URLs on Windows/Linux
    app.on('second-instance', (event, commandLine, workingDirectory) => {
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
    app.on('open-url', (event, url) => {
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

function focusMainWindow(): boolean {
    const { windowPool } = require('./window/windowManager');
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
}

if (process.platform === 'win32') {
    for (const arg of process.argv) {
        if (arg && typeof arg === 'string' && arg.startsWith('mindstream://')) {
            // Clean up the URL by removing problematic characters (korean characters issue...)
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

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
    app.quit();
    process.exit(0);
}

// setup protocol after single instance lock
setupProtocolHandling();

app.whenReady().then(async () => {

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
    
    try {
        await databaseInitializer.initialize();
        console.log('>>> [index.js] Database initialized successfully');
        
        // Clean up zombie sessions from previous runs first - MOVED TO authService
        // sessionRepository.endAllActiveSessions();

        try {
            console.log('[Startup] Attempting to initialize authService...');
            await Promise.race([
                authService.initialize(),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error('AuthService initialization timeout')), 8000)
                )
            ]);
            console.log('[Startup] AuthService initialization completed, moving to modelStateService...');
        } catch (authError) {
            console.warn('[Startup] AuthService initialization failed, continuing without it:', (authError as Error).message);
        }

        //////// after_modelStateService ////////
        try {
            console.log('[Startup] Attempting to initialize modelStateService...');
            await Promise.race([
                modelStateService.initialize(),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error('ModelStateService initialization timeout')), 5000)
                )
            ]);
            console.log('[Startup] ModelStateService initialized successfully');
        } catch (modelError) {
            console.warn('[Startup] ModelStateService initialization failed, continuing without it:', (modelError as Error).message);
        }
        //////// after_modelStateService ////////

        // Initialize team services with dependencies - with robust error handling
        console.log('>>> [index.js] Initializing team services...');
        try {
            teamServices = await Promise.race([
                initializeTeamServices({
                    sessionRepository: sessionRepository,
                    userService: null, // Will be injected if needed
                    emailService: null // Will be injected if needed
                }),
                new Promise((_, reject) => 
                    setTimeout(() => reject(new Error('Team services initialization timeout')), 10000)
                )
            ]) as ExtendedTeamServices;
            
            // Make team services globally available
            global.teamServices = teamServices as any;
            global.teamContextService = teamContextService;
            
            // Set up team context listener to broadcast changes
            if (teamContextService && typeof teamContextService.addListener === 'function') {
                teamContextService.addListener((event, data) => {
                    try {
                        BrowserWindow.getAllWindows().forEach(win => {
                            if (win && !win.isDestroyed()) {
                                win.webContents.send('team-context-changed', { event, data });
                            }
                        });
                    } catch (broadcastError) {
                        console.warn('[index.js] Failed to broadcast team context change:', (broadcastError as Error).message);
                    }
                });
            }
            
            console.log('>>> [index.js] Team services and context initialized successfully');
        } catch (teamInitError) {
            console.warn('>>> [index.js] Team services initialization failed, but app will continue:', (teamInitError as Error).message);
            // Initialize empty team services to prevent app crash
            teamServices = {
                teamService: {
                    getUserTeams: async () => [],
                    getCurrentTeam: async () => null,
                    getTeamDetails: async () => null
                },
                collaborationService: {
                    cleanupExpiredSessions: async () => {}
                },
                webSocketService: {
                    getStatistics: () => ({ total_connections: 0, active_rooms: 0 }),
                    cleanup: () => {}
                },
                shutdown: async () => console.log('[Stub] Team services shutdown called'),
                getUserTeams: async () => [],
                getCurrentTeam: async () => null
            };
            global.teamServices = teamServices as any;
            global.teamContextService = teamContextService;
        }

        // Initialize all IPC bridges using the centralized bridge manager
        await bridgeManager.initializeAll();
        setupWebDataHandlers();

        // Initialize Ollama models in database
        await ollamaModelRepository.initializeDefaultModels();

        // Auto warm-up selected Ollama model in background (non-blocking)
        // TODO: Implement autoWarmUpSelectedModel method in ollamaService
        // setTimeout(async () => {
        //     try {
        //         console.log('[index.js] Starting background Ollama model warm-up...');
        //         await ollamaService.autoWarmUpSelectedModel();
        //     } catch (error) {
        //         console.log('[index.js] Background warm-up failed (non-critical):', error.message);
        //     }
        // }, 2000); // Wait 2 seconds after app start

        // Set up team service health monitoring
        if (teamServices && teamServices.webSocketService) {
            setInterval(() => {
                try {
                    const wsStats = teamServices?.webSocketService?.getStatistics();
                    if (wsStats) {
                        console.log(`[Health] WebSocket connections: ${wsStats.total_connections}, Active rooms: ${wsStats.active_rooms}`);
                    }
                    
                    // Cleanup expired data every 30 minutes
                    teamServices?.webSocketService?.cleanup();
                } catch (healthError) {
                    console.warn('[Health] Team service health check failed:', healthError instanceof Error ? healthError.message : String(healthError));
                }
            }, 30 * 60 * 1000); // Every 30 minutes
        }

        // Start web server and create windows ONLY after all initializations are successful
        WEB_PORT = await startWebStack();
        console.log('Web front-end listening on', WEB_PORT);
        
        createWindows();

    } catch (err) {
        console.error('>>> [index.js] Database initialization failed - some features may not work', err);
        // Optionally, show an error dialog to the user
        dialog.showErrorBox(
            'Application Error',
            'A critical error occurred during startup. Some features might be disabled. Please restart the application.'
        );
    }

    // Initialize update service after auth is initialized
    try {
        await updateService.initialize();
        setupUpdateServiceEventHandlers();
        console.log('[Startup] Update service initialized successfully');
    } catch (updateError) {
        console.warn('[Startup] Update service initialization failed:', (updateError as Error).message);
    }

    // Process any pending deep link after everything is initialized
    if (pendingDeepLinkUrl) {
        console.log('[Protocol] Processing pending URL:', pendingDeepLinkUrl);
        handleCustomUrl(pendingDeepLinkUrl);
        pendingDeepLinkUrl = null;
    }
});

app.on('before-quit', async (event) => {
    // Prevent infinite loop by checking if shutdown is already in progress
    if (isShuttingDown) {
        console.log('[Shutdown] 🔄 Shutdown already in progress, allowing quit...');
        return;
    }
    
    console.log('[Shutdown] App is about to quit. Starting graceful shutdown...');
    
    // Set shutdown flag to prevent infinite loop
    isShuttingDown = true;
    
    // Prevent immediate quit to allow graceful shutdown
    event.preventDefault();
    
    try {
        // 1. Stop audio capture first (immediate)
        await listenService.closeSession();
        console.log('[Shutdown] Audio capture stopped');
        
        // 2. End all team collaboration sessions
        try {
            const extendedServices = global.teamServices as any;
            if (extendedServices?.collaborationService?.cleanupExpiredSessions) {
                await extendedServices.collaborationService.cleanupExpiredSessions();
                console.log('[Shutdown] Team collaboration sessions cleaned up');
            }
        } catch (teamSessionError) {
            console.warn('[Shutdown] Could not cleanup team sessions:', teamSessionError instanceof Error ? teamSessionError.message : String(teamSessionError));
        }
        
        // 3. End all active sessions (database operations) - with error handling
        try {
            await sessionRepository.endAllActiveSessions();
            console.log('[Shutdown] Active sessions ended');
        } catch (dbError) {
            console.warn('[Shutdown] Could not end active sessions (database may be closed):', dbError instanceof Error ? dbError.message : String(dbError));
        }
        
        // 4. Shutdown team services
        console.log('[Shutdown] shutting down team services...');
        try {
            if (teamServices?.shutdown) {
                await teamServices.shutdown();
                console.log('[Shutdown] Team services shut down successfully');
            } else {
                const extendedServices = global.teamServices as any;
                if (extendedServices?.shutdown) {
                    await extendedServices.shutdown();
                    console.log('[Shutdown] Global team services shut down successfully');
                }
            }
        } catch (teamError) {
            console.warn('[Shutdown] Error shutting down team services:', teamError instanceof Error ? teamError.message : String(teamError));
        }
        
        // 5. Shutdown IPC bridges
        console.log('[Shutdown] shutting down IPC bridges...');
        try {
            await bridgeManager.shutdown();
            console.log('[Shutdown] IPC bridges shut down successfully');
        } catch (bridgeError) {
            console.warn('[Shutdown] Error shutting down bridges:', bridgeError instanceof Error ? bridgeError.message : String(bridgeError));
        }
        
        // 6. Shutdown Ollama service (potentially time-consuming)
        // TODO: Implement shutdown method in ollamaService
        console.log('[Shutdown] Ollama service shutdown not implemented yet...');
        
        // 7. Close database connections (final cleanup)
        // TODO: Implement shutdown method in databaseInitializer
        console.log('[Shutdown] Database shutdown not implemented yet...');
        
        console.log('[Shutdown] Graceful shutdown completed successfully');
        
    } catch (error) {
        console.error('[Shutdown] Error during graceful shutdown:', error);
        // Continue with shutdown even if there were errors
    } finally {
        // Actually quit the app now
        console.log('[Shutdown] Exiting application...');
        app.exit(0); // Use app.exit() instead of app.quit() to force quit
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindows();
    }
});

function setupWebDataHandlers(): void {
    const handleRequest = async (channel: string, responseChannel: string, payload: WebDataPayload): Promise<void> => {
        let result: any;
        // const currentUserId = authService.getCurrentUserId(); // No longer needed here
        try {
            switch (channel) {
                // SESSION
                case 'get-sessions':
                    // Adapter injects UID
                    result = await sessionRepository.getAllByUserId();
                    break;
                case 'get-session-details':
                    const session = await sessionRepository.getById(payload.id!);
                    if (!session) {
                        result = null;
                        break;
                    }
                    const [transcripts, ai_messages, summary] = await Promise.all([
                        sttRepository.getAllTranscriptsBySessionId(payload.id!),
                        askRepository.getAllAiMessagesBySessionId(payload.id!),
                        summaryRepository.getSummaryBySessionId(payload.id!)
                    ]);
                    result = { session, transcripts, ai_messages, summary };
                    break;
                case 'delete-session':
                    result = await sessionRepository.deleteWithRelatedData(payload.id!);
                    break;
                case 'create-session':
                    // Adapter injects UID
                    const id = await sessionRepository.create('ask');
                    if (payload && payload.title) {
                        await sessionRepository.updateTitle(id, payload.title);
                    }
                    result = { id };
                    break;
                
                // USER
                case 'get-user-profile':
                    // Adapter injects UID
                    result = await userRepository.getById();
                    break;
                case 'update-user-profile':
                     // Adapter injects UID, validate required fields
                    if (!payload.displayName) {
                        throw new Error('displayName is required for user profile update');
                    }
                    result = await userRepository.update({ displayName: payload.displayName });
                    break;
                case 'find-or-create-user':
                    if (!payload.uid) {
                        throw new Error('uid is required for find-or-create-user');
                    }
                    result = await userRepository.findOrCreate({ 
                        uid: payload.uid,
                        displayName: payload.displayName,
                        email: payload.email 
                    });
                    break;
                case 'save-api-key':
                    // Use ModelStateService as the single source of truth for API key management
                    result = await modelStateService.setApiKey(payload.provider!, payload.apiKey!);
                    break;
                case 'check-api-key-status':
                    // Use ModelStateService to check API key status
                    const hasApiKey = await modelStateService.hasValidApiKey();
                    result = { hasApiKey };
                    break;
                case 'delete-account':
                    // Adapter injects UID
                    result = await userRepository.deleteById();
                    break;

                // PRESET
                case 'get-presets':
                    // Adapter injects UID
                    result = await presetRepository.getPresets(authService.getCurrentUserId());
                    break;
                case 'create-preset':
                    // Adapter injects UID
                    result = await presetRepository.create({
                        uid: authService.getCurrentUserId(),
                        title: payload.title!,
                        prompt: payload.data?.prompt || ''
                    });
                    settingsService.notifyPresetUpdate('created', result.id, payload.title!);
                    break;
                case 'update-preset':
                    // Adapter injects UID
                    result = await presetRepository.update(payload.id!, payload.data, authService.getCurrentUserId());
                    settingsService.notifyPresetUpdate('updated', payload.id!, payload.data.title);
                    break;
                case 'delete-preset':
                    // Adapter injects UID
                    result = await presetRepository.delete(payload.id!, authService.getCurrentUserId());
                    settingsService.notifyPresetUpdate('deleted', payload.id!);
                    break;
                
                // TEAM OPERATIONS
                case 'get-user-teams':
                    const extendedTeamServices = global.teamServices as any;
                    if (extendedTeamServices?.teamService?.getUserTeams) {
                        result = await extendedTeamServices.teamService.getUserTeams(authService.getCurrentUserId());
                    } else {
                        result = [];
                    }
                    break;
                case 'get-current-team':
                    const extendedTeamServices2 = global.teamServices as any;
                    if (extendedTeamServices2?.teamService?.getCurrentTeam) {
                        result = await extendedTeamServices2.teamService.getCurrentTeam(authService.getCurrentUserId());
                    } else {
                        result = null;
                    }
                    break;
                case 'get-team-health':
                    if (global.teamServices) {
                        const extendedTeamServices3 = global.teamServices as any;
                        result = {
                            websocket: extendedTeamServices3.webSocketService?.getStatistics() || null,
                            services_initialized: !!global.teamServices,
                            team_context: global.teamContextService ? global.teamContextService.getStatistics() : null,
                            timestamp: new Date().toISOString()
                        };
                    } else {
                        result = { services_initialized: false };
                    }
                    break;
                case 'switch-team-context':
                    if (global.teamContextService && payload && payload.teamId) {
                        const success = await global.teamContextService.switchTeam(payload.teamId, authService.getCurrentUserId());
                        result = { success, teamId: payload.teamId };
                    } else {
                        result = { success: false, error: 'Team context service not available or invalid payload' };
                    }
                    break;
                case 'clear-team-context':
                    if (global.teamContextService) {
                        global.teamContextService.clearTeamContext(authService.getCurrentUserId());
                        result = { success: true };
                    } else {
                        result = { success: false, error: 'Team context service not available' };
                    }
                    break;
                case 'get-team-context':
                    if (global.teamContextService) {
                        result = await global.teamContextService.getTeamContext();
                    } else {
                        result = null;
                    }
                    break;
                
                // BATCH
                case 'get-batch-data':
                    const includes = payload.includes ? payload.includes.split(',').map((item: string) => item.trim()) : ['profile', 'presets', 'sessions'];
                    const promises: { [key: string]: Promise<any> } = {};
            
                    if (includes.includes('profile')) {
                        // Adapter injects UID
                        promises.profile = Promise.resolve(userRepository.getById());
                    }
                    if (includes.includes('presets')) {
                        // Adapter injects UID  
                        promises.presets = Promise.resolve(presetRepository.getPresets(authService.getCurrentUserId()));
                    }
                    if (includes.includes('sessions')) {
                        // Adapter injects UID
                        promises.sessions = Promise.resolve(sessionRepository.getAllByUserId());
                    }
                    if (includes.includes('teams')) {
                        const extendedTeamServices4 = global.teamServices as any;
                        if (extendedTeamServices4?.teamService?.getUserTeams) {
                            // Add team data to batch requests
                            try {
                                promises.teams = extendedTeamServices4.teamService.getUserTeams(authService.getCurrentUserId());
                                promises.currentTeam = extendedTeamServices4.teamService.getCurrentTeam(authService.getCurrentUserId());
                            } catch (teamError) {
                                console.warn('[WebData] Failed to include team data in batch:', (teamError as Error).message);
                            }
                        }
                    }
                    
                    const batchResult: { [key: string]: any } = {};
                    const promiseResults = await Promise.all(Object.values(promises));
                    Object.keys(promises).forEach((key, index) => {
                        batchResult[key] = promiseResults[index];
                    });

                    result = batchResult;
                    break;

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
            
            eventBridge.emit(responseChannel, { success: false, error: (error as Error).message });
        }
    };
    
    eventBridge.on('web-data-request', handleRequest);
}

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
                await handleAuthCallback(params as AuthCallbackParams);
                break;
            case 'personalize':
                handlePersonalizeFromUrl(params as PersonalizeParams);
                break;
            default:
                const { windowPool } = require('./window/windowManager');
                const header = windowPool.get('header');
                if (header) {
                    if (header.isMinimized()) header.restore();
                    header.focus();
                    
                    const targetUrl = `http://localhost:${WEB_PORT}/${action}`;
                    console.log(`[Custom URL] Navigating webview to: ${targetUrl}`);
                    header.webContents.loadURL(targetUrl);
                }
        }

    } catch (error) {
        console.error('[Custom URL] Error parsing URL:', error);
    }
}

async function handleAuthCallback(params: AuthCallbackParams): Promise<void> {
    const { token, provider } = params;

    if (!token) {
        console.error('[Auth] Auth callback is missing token.');
        return;
    }

    console.log(`[Auth] Received auth callback for provider: ${provider || 'unknown'}`);

    try {
        // For Supabase, we would handle the callback differently
        // This is a simplified version - actual implementation would depend on your auth flow
        if (provider === 'supabase') {
            console.log('[Auth] Handling Supabase auth callback...');
            // Supabase auth would be handled by the auth service through its state listener
            // Just focus the window
            const { windowPool } = require('./window/windowManager');
            const header = windowPool.get('header');
            if (header) {
                if (header.isMinimized()) header.restore();
                header.focus();
            }
        } else {
            console.log('[Auth] Unknown auth provider, focusing window...');
            // Focus the app window
            const { windowPool } = require('./window/windowManager');
            const header = windowPool.get('header');
            if (header) {
                if (header.isMinimized()) header.restore();
                header.focus();
            }
        }
        
    } catch (error) {
        console.error('[Auth] Error during auth callback:', error);
        // Send error event to renderer
        const { windowPool } = require('./window/windowManager');
        const header = windowPool.get('header');
        if (header) {
            header.webContents.send('auth-failed', { message: (error as Error).message });
        }
    }
}

function handlePersonalizeFromUrl(params: PersonalizeParams): void {
    console.log('[Custom URL] Personalize params:', params);
    
    const { windowPool } = require('./window/windowManager');
    const header = windowPool.get('header');
    
    if (header) {
        if (header.isMinimized()) header.restore();
        header.focus();
        
        const personalizeUrl = `http://localhost:${WEB_PORT}/settings`;
        console.log(`[Custom URL] Navigating to personalize page: ${personalizeUrl}`);
        header.webContents.loadURL(personalizeUrl);
        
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


async function startWebStack(): Promise<number> {
  console.log('NODE_ENV =', process.env.NODE_ENV); 
  const isDev = !app.isPackaged;

  const getAvailablePort = (): Promise<number> => {
    return new Promise((resolve, reject) => {
      const server = require('net').createServer();
      server.listen(0, (err: Error | null) => {
        if (err) reject(err);
        const address = server.address();
        const port = address && typeof address === 'object' ? address.port : 0;
        server.close(() => resolve(port));
      });
    });
  };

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
  const nodeApi = createBackendApp(eventBridge);

  const staticDir = app.isPackaged
    ? path.join(process.resourcesPath, 'out')
    : path.join(__dirname, '..', 'mindstream_web', 'out');

  const fs = require('fs');

  if (!fs.existsSync(staticDir)) {
    console.error(`============================================================`);
    console.error(`[ERROR] Frontend build directory not found!`);
    console.error(`Path: ${staticDir}`);
    console.error(`Please run 'npm run build' inside the 'mindstream_web' directory first.`);
    console.error(`============================================================`);
    app.quit();
    return 0;
  }

  const runtimeConfig: RuntimeConfig = {
    API_URL: `http://localhost:${apiPort}`,
    WEB_URL: `http://localhost:${frontendPort}`,
    timestamp: Date.now()
  };
  
  // 쓰기 가능한 임시 폴더에 런타임 설정 파일 생성
  const tempDir = app.getPath('temp');
  const configPath = path.join(tempDir, 'runtime-config.json');
  fs.writeFileSync(configPath, JSON.stringify(runtimeConfig, null, 2));
  console.log(`📝 Runtime config created in temp location: ${configPath}`);

  const frontSrv = express();
  
  // 프론트엔드에서 /runtime-config.json을 요청하면 임시 폴더의 파일을 제공
  frontSrv.get('/runtime-config.json', (req, res) => {
    res.sendFile(configPath);
  });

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
  
  const frontendServer = await new Promise<Server>((resolve, reject) => {
    const server = frontSrv.listen(frontendPort, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
    app.once('before-quit', () => server.close());
  });

  console.log(`✅ Frontend server started on http://localhost:${frontendPort}`);

  const apiSrv = express();
  apiSrv.use(nodeApi);

  const apiServer = await new Promise<Server>((resolve, reject) => {
    const server = apiSrv.listen(apiPort, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
    app.once('before-quit', () => server.close());
  });

  console.log(`✅ API server started on http://localhost:${apiPort}`);

  // Initialize WebSocket server for team collaboration if services are available
  let wsPort: number | null = null;
  try {
    if ((global as any).teamServices && (global as any).teamServices.webSocketService) {
      
      wsPort = await getAvailablePort();
      const wsServer = http.createServer();
      const wss = new WebSocket.Server({ server: wsServer });
      
      // Handle WebSocket connections
      wss.on('connection', async (ws: WebSocket, req) => {
        try {
          // Parse connection info from query parameters or headers
          const url = new URL(req.url!, `http://${req.headers.host}`);
          const connectionInfo: ConnectionInfo = {
            userId: url.searchParams.get('userId'),
            teamId: url.searchParams.get('teamId'),
            sessionToken: url.searchParams.get('token')
          };
          
          await (global as any).teamServices.webSocketService.handleConnection(ws, connectionInfo);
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

// Enhanced auto-updater with comprehensive UI notifications
function setupUpdateServiceEventHandlers(): void {
    // Handle update available notifications
    updateService.on('update-available', (info) => {
        console.log(`[Update] Update available: ${info.version}`);
        
        // Show notification if not auto-downloading
        updateService.showUpdateNotification(info).catch(error => {
            console.warn('[Update] Failed to show update notification:', error);
        });
        
        // Broadcast to renderer processes
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
                win.webContents.send('update-available', {
                    version: info.version,
                    releaseNotes: info.releaseNotes,
                    releaseDate: info.releaseDate
                });
            }
        });
    });
    
    // Handle update downloaded notifications
    updateService.on('update-downloaded', (info) => {
        console.log(`[Update] Update downloaded: ${info.version}`);
        
        // Show installation notification
        updateService.showDownloadCompleteNotification(info).catch(error => {
            console.warn('[Update] Failed to show download complete notification:', error);
        });
        
        // Broadcast to renderer processes
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
                win.webContents.send('update-downloaded', {
                    version: info.version,
                    canRollback: updateService.getStatus().canRollback
                });
            }
        });
    });
    
    // Handle status changes
    updateService.on('status-changed', (status) => {
        // Broadcast status to all renderer processes
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
                win.webContents.send('update-status-changed', status);
            }
        });
    });
    
    // Handle download progress
    updateService.on('download-progress', (progress) => {
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
                win.webContents.send('update-download-progress', progress);
            }
        });
    });
    
    // Handle errors
    updateService.on('error', (error) => {
        console.error('[Update] Update service error:', error);
        
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
                win.webContents.send('update-error', {
                    message: error.message
                });
            }
        });
    });
}