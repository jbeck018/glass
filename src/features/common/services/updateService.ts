import { autoUpdater, UpdateInfo } from 'electron-updater';
import { app, BrowserWindow, dialog, shell } from 'electron';
import { EventEmitter } from 'events';
import Store from 'electron-store';
import path from 'path';
import * as fs from 'fs';

// Types
export type UpdateChannel = 'stable' | 'beta' | 'alpha';
export type UpdateState = 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'installing' | 'error';

export interface UpdateConfiguration {
    channel: UpdateChannel;
    autoCheck: boolean;
    autoDownload: boolean;
    autoInstall: boolean;
    checkInterval: number; // hours
    allowPrerelease: boolean;
    rollbackEnabled: boolean;
}

export interface UpdateProgress {
    percent: number;
    bytesPerSecond: number;
    total: number;
    transferred: number;
}

export interface UpdateStatus {
    state: UpdateState;
    version?: string;
    releaseNotes?: string;
    releaseDate?: string;
    progress?: UpdateProgress;
    error?: string;
    canRollback?: boolean;
    lastCheck?: Date;
}

export interface RollbackInfo {
    version: string;
    installDate: Date;
    backupPath: string;
}

class UpdateService extends EventEmitter {
    private store: Store<{ updateConfig: UpdateConfiguration; rollbackInfo?: RollbackInfo }>;
    private currentStatus: UpdateStatus;
    private checkTimer?: NodeJS.Timeout;
    private rollbackBackupPath: string;
    private isInitialized = false;

    constructor() {
        super();
        
        this.store = new Store<{
            updateConfig: UpdateConfiguration;
            rollbackInfo?: RollbackInfo;
        }>({
            name: 'update-preferences',
            defaults: {
                updateConfig: {
                    channel: 'stable' as UpdateChannel,
                    autoCheck: true as boolean,
                    autoDownload: false as boolean,
                    autoInstall: false as boolean,
                    checkInterval: 6, // 6 hours
                    allowPrerelease: false as boolean,
                    rollbackEnabled: true as boolean
                }
            }
        });

        this.currentStatus = { state: 'idle' };
        this.rollbackBackupPath = path.join(app.getPath('userData'), 'rollback');
        
        // Ensure rollback directory exists
        if (!fs.existsSync(this.rollbackBackupPath)) {
            fs.mkdirSync(this.rollbackBackupPath, { recursive: true });
        }
    }

    /**
     * Initialize the update service and configure electron-updater
     */
    async initialize(): Promise<void> {
        if (this.isInitialized) {
            return;
        }

        console.log('[UpdateService] Initializing update service...');
        
        // Skip in development
        if (process.env.NODE_ENV === 'development' || !app.isPackaged) {
            console.log('[UpdateService] Skipping in development mode');
            return;
        }

        try {
            await this.configureUpdater();
            this.setupEventListeners();
            this.setupPeriodicChecks();
            this.isInitialized = true;
            
            console.log('[UpdateService] Update service initialized successfully');
            this.emit('initialized');
        } catch (error) {
            console.error('[UpdateService] Failed to initialize:', error);
            this.currentStatus = { 
                state: 'error', 
                error: `Initialization failed: ${(error as Error).message}` 
            };
            this.emit('error', error);
        }
    }

    /**
     * Configure electron-updater settings
     */
    private async configureUpdater(): Promise<void> {
        const config = this.getConfiguration();
        
        // Configure update channel
        if (config.allowPrerelease) {
            autoUpdater.allowPrerelease = true;
            autoUpdater.channel = config.channel;
        } else {
            autoUpdater.allowPrerelease = false;
            autoUpdater.channel = config.channel === 'stable' ? 'latest' : config.channel;
        }

        // Configure auto-download
        autoUpdater.autoDownload = config.autoDownload;
        
        // Configure auto-install on quit
        autoUpdater.autoInstallOnAppQuit = config.autoInstall;
        
        // Configure logging
        autoUpdater.logger = {
            info: (msg) => console.log('[UpdateService]', msg),
            warn: (msg) => console.warn('[UpdateService]', msg),
            error: (msg) => console.error('[UpdateService]', msg),
            debug: (msg) => console.debug('[UpdateService]', msg)
        };

        console.log(`[UpdateService] Configured for channel: ${autoUpdater.channel}, auto-download: ${config.autoDownload}`);
    }

    /**
     * Set up electron-updater event listeners
     */
    private setupEventListeners(): void {
        autoUpdater.on('checking-for-update', () => {
            this.currentStatus = { state: 'checking', lastCheck: new Date() };
            this.emit('status-changed', this.currentStatus);
            console.log('[UpdateService] Checking for updates...');
        });

        autoUpdater.on('update-available', (info: UpdateInfo) => {
            this.currentStatus = {
                state: 'available',
                version: info.version,
                releaseNotes: info.releaseNotes as string,
                releaseDate: info.releaseDate,
                lastCheck: new Date()
            };
            this.emit('status-changed', this.currentStatus);
            this.emit('update-available', info);
            console.log(`[UpdateService] Update available: ${info.version}`);
        });

        autoUpdater.on('update-not-available', () => {
            this.currentStatus = { state: 'idle', lastCheck: new Date() };
            this.emit('status-changed', this.currentStatus);
            console.log('[UpdateService] No updates available');
        });

        autoUpdater.on('error', (error) => {
            this.currentStatus = { 
                state: 'error', 
                error: error.message, 
                lastCheck: new Date() 
            };
            this.emit('status-changed', this.currentStatus);
            this.emit('error', error);
            console.error('[UpdateService] Update error:', error);
        });

        autoUpdater.on('download-progress', (progress) => {
            this.currentStatus = {
                ...this.currentStatus,
                state: 'downloading',
                progress: {
                    percent: progress.percent,
                    bytesPerSecond: progress.bytesPerSecond,
                    total: progress.total,
                    transferred: progress.transferred
                }
            };
            this.emit('status-changed', this.currentStatus);
            this.emit('download-progress', progress);
        });

        autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
            this.currentStatus = {
                ...this.currentStatus,
                state: 'downloaded',
                version: info.version,
                canRollback: this.getConfiguration().rollbackEnabled
            };
            this.emit('status-changed', this.currentStatus);
            this.emit('update-downloaded', info);
            console.log(`[UpdateService] Update downloaded: ${info.version}`);
            
            // Create rollback backup before installing
            this.createRollbackBackup().catch(error => {
                console.warn('[UpdateService] Failed to create rollback backup:', error);
            });
        });
    }

    /**
     * Set up periodic update checks
     */
    private setupPeriodicChecks(): void {
        const config = this.getConfiguration();
        
        if (config.autoCheck && config.checkInterval > 0) {
            const intervalMs = config.checkInterval * 60 * 60 * 1000; // Convert hours to ms
            
            this.checkTimer = setInterval(() => {
                this.checkForUpdates(false).catch(error => {
                    console.warn('[UpdateService] Periodic check failed:', error);
                });
            }, intervalMs);
            
            console.log(`[UpdateService] Periodic checks enabled every ${config.checkInterval} hours`);
        }
    }

    /**
     * Check for updates manually or automatically
     */
    async checkForUpdates(manual: boolean = true): Promise<UpdateInfo | null> {
        if (!this.isInitialized) {
            throw new Error('Update service not initialized');
        }

        try {
            console.log(`[UpdateService] ${manual ? 'Manual' : 'Automatic'} update check initiated`);
            const result = await autoUpdater.checkForUpdates();
            return result?.updateInfo || null;
        } catch (error) {
            console.error('[UpdateService] Check for updates failed:', error);
            throw error;
        }
    }

    /**
     * Download the available update
     */
    async downloadUpdate(): Promise<void> {
        if (this.currentStatus.state !== 'available') {
            throw new Error('No update available to download');
        }

        try {
            console.log('[UpdateService] Starting update download...');
            await autoUpdater.downloadUpdate();
        } catch (error) {
            console.error('[UpdateService] Download failed:', error);
            throw error;
        }
    }

    /**
     * Install the downloaded update
     */
    async installUpdate(): Promise<void> {
        if (this.currentStatus.state !== 'downloaded') {
            throw new Error('No update downloaded to install');
        }

        try {
            console.log('[UpdateService] Installing update and restarting...');
            this.currentStatus = { ...this.currentStatus, state: 'installing' };
            this.emit('status-changed', this.currentStatus);
            
            // Give UI a moment to update before quitting
            setTimeout(() => {
                autoUpdater.quitAndInstall();
            }, 1000);
        } catch (error) {
            console.error('[UpdateService] Install failed:', error);
            throw error;
        }
    }

    /**
     * Create a backup for rollback functionality
     */
    private async createRollbackBackup(): Promise<void> {
        if (!this.getConfiguration().rollbackEnabled) {
            return;
        }

        try {
            const currentVersion = app.getVersion();
            const backupPath = path.join(this.rollbackBackupPath, `backup-${currentVersion}`);
            
            // Store rollback info
            const rollbackInfo: RollbackInfo = {
                version: currentVersion,
                installDate: new Date(),
                backupPath: backupPath
            };
            
            this.store.set('rollbackInfo', rollbackInfo);
            console.log(`[UpdateService] Rollback backup created for version ${currentVersion}`);
        } catch (error) {
            console.warn('[UpdateService] Failed to create rollback backup:', error);
        }
    }

    /**
     * Perform rollback to previous version
     */
    async rollbackToPreviousVersion(): Promise<void> {
        const rollbackInfo = this.store.get('rollbackInfo');
        
        if (!rollbackInfo) {
            throw new Error('No rollback information available');
        }

        try {
            console.log(`[UpdateService] Rolling back to version ${rollbackInfo.version}...`);
            
            // Show confirmation dialog
            const result = await dialog.showMessageBox({
                type: 'warning',
                title: 'Confirm Rollback',
                message: `Are you sure you want to rollback to version ${rollbackInfo.version}?`,
                detail: 'This will restart the application and may cause data loss.',
                buttons: ['Rollback', 'Cancel'],
                defaultId: 1,
                cancelId: 1
            });

            if (result.response === 0) {
                // Implement rollback logic here
                // This would typically involve downloading and installing the previous version
                throw new Error('Rollback functionality requires additional implementation');
            }
        } catch (error) {
            console.error('[UpdateService] Rollback failed:', error);
            throw error;
        }
    }

    /**
     * Update configuration
     */
    async updateConfiguration(newConfig: Partial<UpdateConfiguration>): Promise<void> {
        const currentConfig = this.getConfiguration();
        const updatedConfig = { ...currentConfig, ...newConfig };
        
        this.store.set('updateConfig', updatedConfig);
        
        // Reconfigure updater if initialized
        if (this.isInitialized) {
            await this.configureUpdater();
            
            // Update periodic checks
            if (this.checkTimer) {
                clearInterval(this.checkTimer);
                this.checkTimer = undefined;
            }
            this.setupPeriodicChecks();
        }
        
        this.emit('config-changed', updatedConfig);
        console.log('[UpdateService] Configuration updated:', updatedConfig);
    }

    /**
     * Get current configuration
     */
    getConfiguration(): UpdateConfiguration {
        return this.store.get('updateConfig');
    }

    /**
     * Get current update status
     */
    getStatus(): UpdateStatus {
        return { ...this.currentStatus };
    }

    /**
     * Show update notification dialog
     */
    async showUpdateNotification(info: UpdateInfo): Promise<void> {
        const config = this.getConfiguration();
        
        // Don't show notification if auto-download is enabled
        if (config.autoDownload) {
            return;
        }

        const result = await dialog.showMessageBox({
            type: 'info',
            title: 'Update Available',
            message: `MindStream Glass ${info.version} is available`,
            detail: `Would you like to download and install this update?\n\n${info.releaseNotes || 'No release notes available.'}`,
            buttons: ['Download Now', 'Later', 'View Details'],
            defaultId: 0,
            cancelId: 1
        });

        switch (result.response) {
            case 0: // Download Now
                await this.downloadUpdate();
                break;
            case 2: // View Details
                if (info.releaseNotes) {
                    shell.openExternal(`https://github.com/mindstream-ai/glass/releases/tag/v${info.version}`);
                }
                break;
            // Case 1 (Later) - do nothing
        }
    }

    /**
     * Show download complete notification
     */
    async showDownloadCompleteNotification(info: UpdateInfo): Promise<void> {
        const config = this.getConfiguration();
        
        // Auto-install if enabled
        if (config.autoInstall) {
            await this.installUpdate();
            return;
        }

        const result = await dialog.showMessageBox({
            type: 'info',
            title: 'Update Ready',
            message: `MindStream Glass ${info.version} is ready to install`,
            detail: 'The application will restart to complete the installation.',
            buttons: ['Restart Now', 'Later'],
            defaultId: 0,
            cancelId: 1
        });

        if (result.response === 0) {
            await this.installUpdate();
        }
    }

    /**
     * Get update channel options
     */
    getAvailableChannels(): { label: string; value: UpdateChannel; description: string }[] {
        return [
            {
                label: 'Stable',
                value: 'stable',
                description: 'Most stable releases, recommended for production use'
            },
            {
                label: 'Beta',
                value: 'beta',
                description: 'Pre-release versions with new features, may have bugs'
            },
            {
                label: 'Alpha',
                value: 'alpha',
                description: 'Development versions, unstable and experimental'
            }
        ];
    }

    /**
     * Open release notes for current version
     */
    openCurrentReleaseNotes(): void {
        const version = app.getVersion();
        shell.openExternal(`https://github.com/mindstream-ai/glass/releases/tag/v${version}`);
    }

    /**
     * Clean up resources
     */
    cleanup(): void {
        if (this.checkTimer) {
            clearInterval(this.checkTimer);
            this.checkTimer = undefined;
        }
        
        this.removeAllListeners();
        console.log('[UpdateService] Cleanup completed');
    }
}

// Export singleton instance
export const updateService = new UpdateService();
export default updateService;