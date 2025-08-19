/**
 * Update Bridge - IPC Communication for Auto-Updates
 * Handles communication between main process update service and renderer processes
 */

import { ipcMain, BrowserWindow } from 'electron';
import { EventEmitter } from 'events';
import updateService, { UpdateConfiguration, UpdateStatus, UpdateChannel } from '../features/common/services/updateService';
import type { UpdateInfo } from 'electron-updater';

/**
 * Update Bridge Events
 */
interface UpdateBridgeEvents {
    'update-check-started': { manual: boolean; timestamp: number };
    'update-check-completed': { updateAvailable: boolean; info?: UpdateInfo };
    'download-started': { version: string; timestamp: number };
    'download-progress': { percent: number; bytesPerSecond: number; total: number; transferred: number };
    'download-completed': { version: string; timestamp: number };
    'install-started': { version: string; timestamp: number };
    'rollback-started': { fromVersion: string; toVersion: string; timestamp: number };
    'error': { error: string; context: string; timestamp: number };
    'config-updated': { config: UpdateConfiguration; timestamp: number };
}

/**
 * IPC Channels for Update Communication
 */
const IPC_CHANNELS = {
    // Outbound (main -> renderer)
    UPDATE_STATUS_CHANGED: 'update:status-changed',
    UPDATE_AVAILABLE: 'update:available',
    UPDATE_DOWNLOADED: 'update:downloaded',
    DOWNLOAD_PROGRESS: 'update:download-progress',
    UPDATE_ERROR: 'update:error',
    CONFIG_CHANGED: 'update:config-changed',
    
    // Inbound (renderer -> main)
    CHECK_FOR_UPDATES: 'update:check-for-updates',
    DOWNLOAD_UPDATE: 'update:download-update',
    INSTALL_UPDATE: 'update:install-update',
    GET_UPDATE_STATUS: 'update:get-status',
    GET_UPDATE_CONFIG: 'update:get-config',
    UPDATE_CONFIG: 'update:update-config',
    ROLLBACK_UPDATE: 'update:rollback',
    GET_AVAILABLE_CHANNELS: 'update:get-channels',
    OPEN_RELEASE_NOTES: 'update:open-release-notes',
    DISMISS_UPDATE: 'update:dismiss-update'
} as const;

/**
 * Update Bridge Interface
 */
export interface IUpdateBridge {
    initialize(): Promise<void>;
    shutdown(): Promise<void>;
    getStatus(): Record<string, unknown>;
    getHealthInfo(): Record<string, unknown>;
    
    // Event emitter interface
    on<K extends keyof UpdateBridgeEvents>(event: K, listener: (data: UpdateBridgeEvents[K]) => void): this;
    off<K extends keyof UpdateBridgeEvents>(event: K, listener: (data: UpdateBridgeEvents[K]) => void): this;
    emit<K extends keyof UpdateBridgeEvents>(event: K, data: UpdateBridgeEvents[K]): boolean;
}

/**
 * Update Bridge Implementation
 */
class UpdateBridge extends EventEmitter implements IUpdateBridge {
    private initialized = false;
    private lastUpdateCheck: Date | null = null;
    private activeDownload: { version: string; startTime: Date } | null = null;

    constructor() {
        super();
    }

    /**
     * Initialize the update bridge
     */
    async initialize(): Promise<void> {
        if (this.initialized) {
            console.warn('[UpdateBridge] Already initialized');
            return;
        }

        try {
            console.log('[UpdateBridge] Initializing update IPC bridge...');

            // Setup IPC handlers
            this.setupIPCHandlers();
            
            // Setup update service event listeners
            this.setupUpdateServiceListeners();
            
            this.initialized = true;
            console.log('[UpdateBridge] Update bridge initialized successfully');
        } catch (error) {
            console.error('[UpdateBridge] Failed to initialize:', error);
            throw error;
        }
    }

    /**
     * Setup IPC handlers for renderer communication
     */
    private setupIPCHandlers(): void {
        // Check for updates
        ipcMain.handle(IPC_CHANNELS.CHECK_FOR_UPDATES, async (event, manual: boolean = true) => {
            try {
                this.lastUpdateCheck = new Date();
                this.emit('update-check-started', { manual, timestamp: Date.now() });
                
                const updateInfo = await updateService.checkForUpdates(manual);
                
                this.emit('update-check-completed', { 
                    updateAvailable: !!updateInfo, 
                    info: updateInfo || undefined 
                });
                
                return {
                    success: true,
                    updateAvailable: !!updateInfo,
                    updateInfo: updateInfo || null
                };
            } catch (error) {
                const errorMsg = (error as Error).message;
                this.emit('error', { error: errorMsg, context: 'check-for-updates', timestamp: Date.now() });
                return { success: false, error: errorMsg };
            }
        });

        // Download update
        ipcMain.handle(IPC_CHANNELS.DOWNLOAD_UPDATE, async () => {
            try {
                const status = updateService.getStatus();
                if (status.state !== 'available') {
                    throw new Error('No update available to download');
                }

                this.activeDownload = {
                    version: status.version!,
                    startTime: new Date()
                };

                this.emit('download-started', { version: status.version!, timestamp: Date.now() });
                
                await updateService.downloadUpdate();
                
                return { success: true };
            } catch (error) {
                const errorMsg = (error as Error).message;
                this.emit('error', { error: errorMsg, context: 'download-update', timestamp: Date.now() });
                return { success: false, error: errorMsg };
            }
        });

        // Install update
        ipcMain.handle(IPC_CHANNELS.INSTALL_UPDATE, async () => {
            try {
                const status = updateService.getStatus();
                if (status.state !== 'downloaded') {
                    throw new Error('No update downloaded to install');
                }

                this.emit('install-started', { version: status.version!, timestamp: Date.now() });
                
                await updateService.installUpdate();
                
                return { success: true };
            } catch (error) {
                const errorMsg = (error as Error).message;
                this.emit('error', { error: errorMsg, context: 'install-update', timestamp: Date.now() });
                return { success: false, error: errorMsg };
            }
        });

        // Get update status
        ipcMain.handle(IPC_CHANNELS.GET_UPDATE_STATUS, () => {
            return updateService.getStatus();
        });

        // Get update configuration
        ipcMain.handle(IPC_CHANNELS.GET_UPDATE_CONFIG, () => {
            return updateService.getConfiguration();
        });

        // Update configuration
        ipcMain.handle(IPC_CHANNELS.UPDATE_CONFIG, async (event, newConfig: Partial<UpdateConfiguration>) => {
            try {
                await updateService.updateConfiguration(newConfig);
                
                const updatedConfig = updateService.getConfiguration();
                this.emit('config-updated', { config: updatedConfig, timestamp: Date.now() });
                
                return { success: true, config: updatedConfig };
            } catch (error) {
                const errorMsg = (error as Error).message;
                this.emit('error', { error: errorMsg, context: 'update-config', timestamp: Date.now() });
                return { success: false, error: errorMsg };
            }
        });

        // Rollback update
        ipcMain.handle(IPC_CHANNELS.ROLLBACK_UPDATE, async () => {
            try {
                const currentVersion = require('electron').app.getVersion();
                const rollbackInfo = updateService['store'].get('rollbackInfo'); // Access private store
                
                this.emit('rollback-started', { 
                    fromVersion: currentVersion, 
                    toVersion: rollbackInfo?.version || 'unknown',
                    timestamp: Date.now() 
                });
                
                await updateService.rollbackToPreviousVersion();
                
                return { success: true };
            } catch (error) {
                const errorMsg = (error as Error).message;
                this.emit('error', { error: errorMsg, context: 'rollback-update', timestamp: Date.now() });
                return { success: false, error: errorMsg };
            }
        });

        // Get available channels
        ipcMain.handle(IPC_CHANNELS.GET_AVAILABLE_CHANNELS, () => {
            return updateService.getAvailableChannels();
        });

        // Open release notes
        ipcMain.handle(IPC_CHANNELS.OPEN_RELEASE_NOTES, () => {
            updateService.openCurrentReleaseNotes();
            return { success: true };
        });

        // Dismiss update notification
        ipcMain.handle(IPC_CHANNELS.DISMISS_UPDATE, () => {
            // This could be used to track user preferences about update notifications
            console.log('[UpdateBridge] Update notification dismissed by user');
            return { success: true };
        });

        console.log('[UpdateBridge] IPC handlers setup completed');
    }

    /**
     * Setup event listeners for update service
     */
    private setupUpdateServiceListeners(): void {
        // Status changes
        updateService.on('status-changed', (status: UpdateStatus) => {
            this.broadcastToRenderers(IPC_CHANNELS.UPDATE_STATUS_CHANGED, status);
        });

        // Update available
        updateService.on('update-available', (info: UpdateInfo) => {
            this.broadcastToRenderers(IPC_CHANNELS.UPDATE_AVAILABLE, {
                version: info.version,
                releaseNotes: info.releaseNotes,
                releaseDate: info.releaseDate
            });
        });

        // Update downloaded
        updateService.on('update-downloaded', (info: UpdateInfo) => {
            this.activeDownload = null; // Clear active download
            
            this.emit('download-completed', { version: info.version, timestamp: Date.now() });
            
            this.broadcastToRenderers(IPC_CHANNELS.UPDATE_DOWNLOADED, {
                version: info.version,
                canRollback: updateService.getStatus().canRollback
            });
        });

        // Download progress
        updateService.on('download-progress', (progress) => {
            this.emit('download-progress', progress);
            this.broadcastToRenderers(IPC_CHANNELS.DOWNLOAD_PROGRESS, progress);
        });

        // Configuration changes
        updateService.on('config-changed', (config: UpdateConfiguration) => {
            this.broadcastToRenderers(IPC_CHANNELS.CONFIG_CHANGED, config);
        });

        // Errors
        updateService.on('error', (error: Error) => {
            this.emit('error', { error: error.message, context: 'update-service', timestamp: Date.now() });
            
            this.broadcastToRenderers(IPC_CHANNELS.UPDATE_ERROR, {
                message: error.message,
                timestamp: Date.now()
            });
        });

        console.log('[UpdateBridge] Update service event listeners setup completed');
    }

    /**
     * Broadcast message to all renderer processes
     */
    private broadcastToRenderers(channel: string, data: any): void {
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed()) {
                win.webContents.send(channel, data);
            }
        });
    }

    /**
     * Get current status of the bridge
     */
    getStatus(): Record<string, unknown> {
        return {
            initialized: this.initialized,
            lastUpdateCheck: this.lastUpdateCheck?.toISOString() || null,
            activeDownload: this.activeDownload,
            updateServiceStatus: updateService.getStatus(),
            channelHandlers: Object.keys(IPC_CHANNELS).length,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Get health information
     */
    getHealthInfo(): Record<string, unknown> {
        const status = updateService.getStatus();
        
        return {
            status: this.initialized ? 'healthy' : 'not_initialized',
            updateService: {
                initialized: status.state !== 'error',
                lastCheck: status.lastCheck?.toISOString() || null,
                currentState: status.state,
                hasError: !!status.error
            },
            ipcHandlers: {
                registered: Object.keys(IPC_CHANNELS).length,
                working: true // Could add actual IPC handler validation
            },
            activeDownload: this.activeDownload,
            memoryUsage: process.memoryUsage(),
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Shutdown the bridge
     */
    async shutdown(): Promise<void> {
        if (!this.initialized) {
            return;
        }

        console.log('[UpdateBridge] Shutting down update bridge...');

        try {
            // Remove IPC handlers
            Object.values(IPC_CHANNELS).forEach(channel => {
                ipcMain.removeAllListeners(channel);
            });

            // Remove update service listeners
            updateService.removeAllListeners();

            // Clean up active download if any
            this.activeDownload = null;

            // Remove all event listeners
            this.removeAllListeners();

            this.initialized = false;
            console.log('[UpdateBridge] Update bridge shutdown completed');
        } catch (error) {
            console.error('[UpdateBridge] Error during shutdown:', error);
            throw error;
        }
    }

    /**
     * Type-safe event emitter methods
     */
    emit<K extends keyof UpdateBridgeEvents>(event: K, data: UpdateBridgeEvents[K]): boolean {
        return super.emit(event, data);
    }

    on<K extends keyof UpdateBridgeEvents>(event: K, listener: (data: UpdateBridgeEvents[K]) => void): this {
        return super.on(event, listener);
    }

    off<K extends keyof UpdateBridgeEvents>(event: K, listener: (data: UpdateBridgeEvents[K]) => void): this {
        return super.off(event, listener);
    }
}

// Export singleton instance
export const updateBridge = new UpdateBridge();
export default updateBridge;

// Export IPC channels for renderer use
export { IPC_CHANNELS as UPDATE_IPC_CHANNELS };

// Export types
export type { UpdateBridgeEvents };