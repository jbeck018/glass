/**
 * Auto-Updater Service for MindStream Glass
 * Handles automatic application updates using electron-updater
 */

const { autoUpdater } = require('electron-updater');
const { app, dialog, BrowserWindow, shell } = require('electron');
const log = require('electron-log');
const path = require('path');

class AutoUpdaterService {
  constructor() {
    this.isUpdateAvailable = false;
    this.isUpdateDownloaded = false;
    this.updateCheckInProgress = false;
    this.lastCheckTime = null;
    this.checkIntervalMs = 6 * 60 * 60 * 1000; // 6 hours
    this.autoCheckTimer = null;
    
    this.setupAutoUpdater();
    this.setupEventHandlers();
  }

  setupAutoUpdater() {
    // Configure logging
    autoUpdater.logger = log;
    autoUpdater.logger.transports.file.level = 'info';
    
    // Configure auto-updater
    autoUpdater.autoDownload = false; // Manual download for user control
    autoUpdater.autoInstallOnAppQuit = true;
    
    // Development configuration
    if (process.env.NODE_ENV === 'development') {
      autoUpdater.updateConfigPath = path.join(__dirname, '..', '..', '..', '..', 'dev-app-update.yml');
      autoUpdater.forceDevUpdateConfig = true;
    }
    
    // Configure update server
    if (process.env.AUTO_UPDATE_SERVER) {
      autoUpdater.setFeedURL({
        provider: 'generic',
        url: process.env.AUTO_UPDATE_SERVER
      });
    }
  }

  setupEventHandlers() {
    // Update available
    autoUpdater.on('update-available', (info) => {
      log.info('Update available:', info);
      this.isUpdateAvailable = true;
      this.notifyUpdateAvailable(info);
    });

    // Update not available
    autoUpdater.on('update-not-available', (info) => {
      log.info('Update not available:', info);
      this.isUpdateAvailable = false;
      this.updateCheckInProgress = false;
    });

    // Update downloaded
    autoUpdater.on('update-downloaded', (info) => {
      log.info('Update downloaded:', info);
      this.isUpdateDownloaded = true;
      this.updateCheckInProgress = false;
      this.notifyUpdateDownloaded(info);
    });

    // Download progress
    autoUpdater.on('download-progress', (progress) => {
      this.notifyDownloadProgress(progress);
    });

    // Error handling
    autoUpdater.on('error', (error) => {
      log.error('Auto-updater error:', error);
      this.updateCheckInProgress = false;
      this.notifyError(error);
    });

    // Before quit for update
    autoUpdater.on('before-quit-for-update', () => {
      log.info('App will quit for update');
      this.notifyBeforeQuitForUpdate();
    });
  }

  /**
   * Check for updates manually
   */
  async checkForUpdates() {
    if (this.updateCheckInProgress) {
      log.info('Update check already in progress');
      return false;
    }

    if (!app.isReady()) {
      log.warn('App not ready for update check');
      return false;
    }

    try {
      this.updateCheckInProgress = true;
      this.lastCheckTime = Date.now();
      
      log.info('Checking for updates...');
      const result = await autoUpdater.checkForUpdates();
      
      return result !== null;
    } catch (error) {
      log.error('Failed to check for updates:', error);
      this.updateCheckInProgress = false;
      return false;
    }
  }

  /**
   * Download available update
   */
  async downloadUpdate() {
    if (!this.isUpdateAvailable) {
      log.warn('No update available to download');
      return false;
    }

    if (this.isUpdateDownloaded) {
      log.info('Update already downloaded');
      return true;
    }

    try {
      log.info('Starting update download...');
      await autoUpdater.downloadUpdate();
      return true;
    } catch (error) {
      log.error('Failed to download update:', error);
      return false;
    }
  }

  /**
   * Install downloaded update and restart app
   */
  quitAndInstall() {
    if (!this.isUpdateDownloaded) {
      log.warn('No update downloaded to install');
      return false;
    }

    log.info('Quitting and installing update...');
    autoUpdater.quitAndInstall();
    return true;
  }

  /**
   * Start automatic update checking
   */
  startAutoCheck() {
    if (this.autoCheckTimer) {
      this.stopAutoCheck();
    }

    // Initial check after 5 minutes
    setTimeout(() => {
      this.checkForUpdates();
    }, 5 * 60 * 1000);

    // Regular interval checks
    this.autoCheckTimer = setInterval(() => {
      this.checkForUpdates();
    }, this.checkIntervalMs);

    log.info(`Started automatic update checking every ${this.checkIntervalMs / 1000 / 60 / 60} hours`);
  }

  /**
   * Stop automatic update checking
   */
  stopAutoCheck() {
    if (this.autoCheckTimer) {
      clearInterval(this.autoCheckTimer);
      this.autoCheckTimer = null;
      log.info('Stopped automatic update checking');
    }
  }

  /**
   * Get current update status
   */
  getStatus() {
    return {
      isUpdateAvailable: this.isUpdateAvailable,
      isUpdateDownloaded: this.isUpdateDownloaded,
      updateCheckInProgress: this.updateCheckInProgress,
      lastCheckTime: this.lastCheckTime,
      version: app.getVersion()
    };
  }

  /**
   * Notify main window about update availability
   */
  notifyUpdateAvailable(info) {
    const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('update-available', {
        version: info.version,
        releaseNotes: info.releaseNotes,
        releaseDate: info.releaseDate,
        size: info.files?.[0]?.size
      });
    }

    // Show notification dialog
    this.showUpdateAvailableDialog(info);
  }

  /**
   * Notify main window about download progress
   */
  notifyDownloadProgress(progress) {
    const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('update-download-progress', {
        percent: progress.percent,
        bytesPerSecond: progress.bytesPerSecond,
        total: progress.total,
        transferred: progress.transferred
      });
    }
  }

  /**
   * Notify main window about completed download
   */
  notifyUpdateDownloaded(info) {
    const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('update-downloaded', {
        version: info.version
      });
    }

    // Show install prompt
    this.showUpdateDownloadedDialog(info);
  }

  /**
   * Notify about errors
   */
  notifyError(error) {
    const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('update-error', {
        message: error.message,
        stack: error.stack
      });
    }
  }

  /**
   * Notify before quit for update
   */
  notifyBeforeQuitForUpdate() {
    const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    if (mainWindow) {
      mainWindow.webContents.send('before-quit-for-update');
    }
  }

  /**
   * Show dialog when update is available
   */
  async showUpdateAvailableDialog(info) {
    const response = await dialog.showMessageBox({
      type: 'info',
      title: 'Update Available',
      message: `MindStream Glass ${info.version} is available`,
      detail: `Current version: ${app.getVersion()}\nNew version: ${info.version}\n\nWould you like to download it now?`,
      buttons: ['Download Now', 'Download Later', 'View Release Notes'],
      defaultId: 0,
      cancelId: 1
    });

    switch (response.response) {
      case 0: // Download Now
        this.downloadUpdate();
        break;
      case 2: // View Release Notes
        if (info.releaseNotes) {
          shell.openExternal(`https://github.com/mindstream-ai/glass/releases/tag/v${info.version}`);
        }
        break;
      // Download Later - do nothing
    }
  }

  /**
   * Show dialog when update is downloaded
   */
  async showUpdateDownloadedDialog(info) {
    const response = await dialog.showMessageBox({
      type: 'info',
      title: 'Update Ready',
      message: `MindStream Glass ${info.version} has been downloaded`,
      detail: 'The update will be installed when you restart the application. Would you like to restart now?',
      buttons: ['Restart Now', 'Restart Later'],
      defaultId: 0,
      cancelId: 1
    });

    if (response.response === 0) {
      this.quitAndInstall();
    }
  }

  /**
   * Handle IPC calls from renderer
   */
  handleIPC(ipcMain) {
    ipcMain.handle('auto-updater:check-for-updates', async () => {
      return await this.checkForUpdates();
    });

    ipcMain.handle('auto-updater:download-update', async () => {
      return await this.downloadUpdate();
    });

    ipcMain.handle('auto-updater:quit-and-install', () => {
      return this.quitAndInstall();
    });

    ipcMain.handle('auto-updater:get-status', () => {
      return this.getStatus();
    });

    ipcMain.handle('auto-updater:start-auto-check', () => {
      this.startAutoCheck();
      return true;
    });

    ipcMain.handle('auto-updater:stop-auto-check', () => {
      this.stopAutoCheck();
      return true;
    });
  }
}

module.exports = AutoUpdaterService;