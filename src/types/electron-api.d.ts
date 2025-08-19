/**
 * Electron API Type Definitions
 * Defines the structure of window.electronAPI for type safety in renderer processes
 */

import type { UpdateStatus, UpdateConfiguration } from '../features/common/services/updateService';
import type { UPDATE_IPC_CHANNELS } from '../bridge/updateBridge';

// Update-related types
interface UpdateInfo {
    version: string;
    releaseNotes?: string;
    releaseDate?: string;
}

interface UpdateProgressInfo {
    percent: number;
    bytesPerSecond: number;
    total: number;
    transferred: number;
}

interface UpdateChannelOption {
    label: string;
    value: string;
    description: string;
}

// IPC Response types
interface IPCResponse<T = any> {
    success: boolean;
    data?: T;
    error?: string;
}

interface UpdateCheckResponse extends IPCResponse {
    updateAvailable: boolean;
    updateInfo?: UpdateInfo | null;
}

interface ConfigUpdateResponse extends IPCResponse {
    config?: UpdateConfiguration;
}

// Electron API interface
interface ElectronAPI {
    // Core IPC methods
    invoke<T = any>(channel: string, ...args: any[]): Promise<T>;
    send(channel: string, ...args: any[]): void;
    on(channel: string, callback: (...args: any[]) => void): void;
    once(channel: string, callback: (...args: any[]) => void): void;
    removeListener(channel: string, callback: (...args: any[]) => void): void;
    removeAllListeners(channel: string): void;

    // Update-specific methods (strongly typed)
    update: {
        // Check for updates
        checkForUpdates(manual?: boolean): Promise<UpdateCheckResponse>;
        
        // Download and install
        downloadUpdate(): Promise<IPCResponse>;
        installUpdate(): Promise<IPCResponse>;
        
        // Status and configuration
        getStatus(): Promise<UpdateStatus>;
        getConfig(): Promise<UpdateConfiguration>;
        updateConfig(config: Partial<UpdateConfiguration>): Promise<ConfigUpdateResponse>;
        
        // Rollback
        rollback(): Promise<IPCResponse>;
        
        // Utility methods
        getAvailableChannels(): Promise<UpdateChannelOption[]>;
        openReleaseNotes(): Promise<IPCResponse>;
        dismissUpdate(): Promise<IPCResponse>;
        
        // Event listeners (strongly typed)
        onStatusChanged(callback: (status: UpdateStatus) => void): void;
        onUpdateAvailable(callback: (info: UpdateInfo) => void): void;
        onUpdateDownloaded(callback: (info: { version: string; canRollback: boolean }) => void): void;
        onDownloadProgress(callback: (progress: UpdateProgressInfo) => void): void;
        onConfigChanged(callback: (config: UpdateConfiguration) => void): void;
        onError(callback: (error: { message: string; timestamp: number }) => void): void;
        
        // Remove listeners
        removeStatusListener(callback: (status: UpdateStatus) => void): void;
        removeUpdateAvailableListener(callback: (info: UpdateInfo) => void): void;
        removeUpdateDownloadedListener(callback: (info: { version: string; canRollback: boolean }) => void): void;
        removeDownloadProgressListener(callback: (progress: UpdateProgressInfo) => void): void;
        removeConfigChangedListener(callback: (config: UpdateConfiguration) => void): void;
        removeErrorListener(callback: (error: { message: string; timestamp: number }) => void): void;
    };

    // Application info
    app: {
        getVersion(): Promise<string>;
        getName(): Promise<string>;
        isPackaged(): Promise<boolean>;
    };

    // Window management
    window: {
        minimize(): Promise<void>;
        maximize(): Promise<void>;
        close(): Promise<void>;
        hide(): Promise<void>;
        show(): Promise<void>;
        focus(): Promise<void>;
    };

    // Development utilities
    dev?: {
        openDevTools(): Promise<void>;
        reload(): Promise<void>;
        toggleDevTools(): Promise<void>;
    };
}

// Extend the Window interface
declare global {
    interface Window {
        electronAPI: ElectronAPI;
    }
}

// Channel constants for type safety
export const ELECTRON_CHANNELS = {
    // Update channels
    UPDATE_CHECK: 'update:check-for-updates',
    UPDATE_DOWNLOAD: 'update:download-update',
    UPDATE_INSTALL: 'update:install-update',
    UPDATE_STATUS: 'update:get-status',
    UPDATE_CONFIG_GET: 'update:get-config',
    UPDATE_CONFIG_SET: 'update:update-config',
    UPDATE_ROLLBACK: 'update:rollback',
    UPDATE_CHANNELS: 'update:get-channels',
    UPDATE_RELEASE_NOTES: 'update:open-release-notes',
    UPDATE_DISMISS: 'update:dismiss-update',
    
    // Update events
    UPDATE_STATUS_CHANGED: 'update:status-changed',
    UPDATE_AVAILABLE: 'update:available',
    UPDATE_DOWNLOADED: 'update:downloaded',
    UPDATE_PROGRESS: 'update:download-progress',
    UPDATE_CONFIG_CHANGED: 'update:config-changed',
    UPDATE_ERROR: 'update:error',
    
    // Application channels
    APP_VERSION: 'app:get-version',
    APP_NAME: 'app:get-name',
    APP_IS_PACKAGED: 'app:is-packaged',
    
    // Window channels
    WINDOW_MINIMIZE: 'window:minimize',
    WINDOW_MAXIMIZE: 'window:maximize',
    WINDOW_CLOSE: 'window:close',
    WINDOW_HIDE: 'window:hide',
    WINDOW_SHOW: 'window:show',
    WINDOW_FOCUS: 'window:focus',
} as const;

// Export types for use in components
export type {
    ElectronAPI,
    UpdateInfo,
    UpdateProgressInfo,
    UpdateChannelOption,
    IPCResponse,
    UpdateCheckResponse,
    ConfigUpdateResponse,
};

// Re-export update service types for convenience
export type {
    UpdateStatus,
    UpdateConfiguration,
} from '../features/common/services/updateService';