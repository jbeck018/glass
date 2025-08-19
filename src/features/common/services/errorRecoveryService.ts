/**
 * Error Recovery Service
 * Handles application-wide error recovery, crash reporting, and automatic recovery strategies
 */

import { app, dialog, BrowserWindow, crashReporter } from 'electron';
import * as fs from 'fs/promises';
import * as path from 'path';
import Store from 'electron-store';

interface ErrorLog {
  id: string;
  timestamp: string;
  type: 'crash' | 'exception' | 'rejection' | 'warning';
  message: string;
  stack?: string;
  context?: Record<string, any>;
  recovered: boolean;
  recoveryAttempts: number;
}

interface RecoveryStrategy {
  maxAttempts: number;
  delayMs: number;
  backoffMultiplier: number;
  action: () => Promise<void>;
}

interface ServiceState {
  isRecovering: boolean;
  lastError: ErrorLog | null;
  errorCount: number;
  startTime: number;
  crashes: number;
}

/**
 * Error Recovery Service with automatic recovery strategies
 */
class ErrorRecoveryService {
  private store: Store;
  private errorLogs: ErrorLog[] = [];
  private recoveryStrategies: Map<string, RecoveryStrategy> = new Map();
  private state: ServiceState;
  private maxErrorLogs = 100;
  private errorLogPath: string;
  private isShuttingDown = false;

  constructor() {
    this.store = new Store({ name: 'error-recovery' });
    this.errorLogPath = path.join(app.getPath('userData'), 'error-logs');
    
    this.state = {
      isRecovering: false,
      lastError: null,
      errorCount: 0,
      startTime: Date.now(),
      crashes: this.store.get('crashCount', 0) as number
    };

    this.initializeService();
  }

  /**
   * Initialize error recovery service
   */
  private async initializeService() {
    // Ensure error log directory exists
    await this.ensureErrorLogDirectory();

    // Set up crash reporter
    this.setupCrashReporter();

    // Set up global error handlers
    this.setupErrorHandlers();

    // Register default recovery strategies
    this.registerDefaultStrategies();

    // Check for previous crashes
    await this.checkPreviousCrashes();

    console.log('[ErrorRecovery] Service initialized');
  }

  /**
   * Set up Electron crash reporter
   */
  private setupCrashReporter() {
    crashReporter.start({
      productName: 'MindStream Glass',
      companyName: 'MindStream',
      submitURL: '', // Add crash reporting server URL in production
      uploadToServer: false, // Enable in production
      compress: true,
      extra: {
        version: app.getVersion(),
        platform: process.platform,
        arch: process.arch
      }
    });
  }

  /**
   * Set up global error handlers
   */
  private setupErrorHandlers() {
    // Handle uncaught exceptions
    process.on('uncaughtException', (error: Error) => {
      this.handleError({
        type: 'exception',
        message: error.message,
        stack: error.stack,
        context: { name: error.name }
      });
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
      this.handleError({
        type: 'rejection',
        message: reason?.message || String(reason),
        stack: reason?.stack,
        context: { promise: String(promise) }
      });
    });

    // Handle warnings
    process.on('warning', (warning: Error) => {
      this.logError({
        id: `warning-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        timestamp: new Date().toISOString(),
        type: 'warning',
        message: warning.message,
        stack: warning.stack,
        context: { name: warning.name },
        recovered: false,
        recoveryAttempts: 0
      });
    });

    // Handle app crashes
    app.on('render-process-gone', async (event, webContents, details) => {
      console.error('[ErrorRecovery] Renderer process crashed:', details);
      
      if (details.reason === 'crashed' || details.reason === 'oom') {
        await this.handleCrash({
          type: 'crash',
          message: `Renderer process ${details.reason}`,
          context: { 
            reason: details.reason,
            exitCode: details.exitCode,
            webContentsId: webContents.id
          }
        });
      }
    });

    // Handle GPU crashes
    app.on('child-process-gone', async (event, details) => {
      if (details.type === 'GPU') {
        console.error('[ErrorRecovery] GPU process crashed');
        
        await this.handleCrash({
          type: 'crash',
          message: 'GPU process crashed',
          context: { reason: details.reason, exitCode: details.exitCode }
        });
      }
    });

    // Handle child process crashes
    app.on('child-process-gone', async (event, details) => {
      console.error('[ErrorRecovery] Child process gone:', details);
      
      if (details.reason === 'crashed') {
        await this.handleError({
          type: 'crash',
          message: `Child process crashed: ${details.type}`,
          context: details
        });
      }
    });
  }

  /**
   * Register default recovery strategies
   */
  private registerDefaultStrategies() {
    // Restart renderer process
    this.registerStrategy('restart-renderer', {
      maxAttempts: 3,
      delayMs: 1000,
      backoffMultiplier: 2,
      action: async () => {
        const windows = BrowserWindow.getAllWindows();
        for (const window of windows) {
          if (window.webContents.isCrashed()) {
            window.reload();
          }
        }
      }
    });

    // Clear cache and restart
    this.registerStrategy('clear-cache', {
      maxAttempts: 1,
      delayMs: 2000,
      backoffMultiplier: 1,
      action: async () => {
        const session = require('electron').session.defaultSession;
        await session.clearCache();
        await session.clearStorageData();
        app.relaunch();
        app.exit(0);
      }
    });

    // Reset application state
    this.registerStrategy('reset-state', {
      maxAttempts: 1,
      delayMs: 1000,
      backoffMultiplier: 1,
      action: async () => {
        this.store.clear();
        const windows = BrowserWindow.getAllWindows();
        windows.forEach(w => w.reload());
      }
    });

    // Safe mode restart
    this.registerStrategy('safe-mode', {
      maxAttempts: 1,
      delayMs: 3000,
      backoffMultiplier: 1,
      action: async () => {
        app.relaunch({ args: process.argv.slice(1).concat(['--safe-mode']) });
        app.exit(0);
      }
    });
  }

  /**
   * Handle application errors
   */
  async handleError(error: Partial<ErrorLog>) {
    if (this.isShuttingDown) return;

    const errorLog: ErrorLog = {
      id: `error-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      type: error.type || 'exception',
      message: error.message || 'Unknown error',
      stack: error.stack,
      context: error.context,
      recovered: false,
      recoveryAttempts: 0,
      ...error
    };

    // Log the error
    await this.logError(errorLog);

    // Update state
    this.state.errorCount++;
    this.state.lastError = errorLog;

    // Attempt recovery if not already recovering
    if (!this.state.isRecovering) {
      await this.attemptRecovery(errorLog);
    }

    // Show error dialog in development
    if (process.env.NODE_ENV === 'development') {
      this.showErrorDialog(errorLog);
    }
  }

  /**
   * Handle application crashes
   */
  async handleCrash(error: Partial<ErrorLog>) {
    this.state.crashes++;
    this.store.set('crashCount', this.state.crashes);
    this.store.set('lastCrash', new Date().toISOString());

    await this.handleError({
      ...error,
      type: 'crash'
    });

    // If too many crashes, show dialog and exit
    if (this.state.crashes > 5) {
      const result = await dialog.showMessageBox({
        type: 'error',
        title: 'Application Unstable',
        message: 'MindStream Glass has crashed multiple times.',
        detail: 'Would you like to reset the application to default settings?',
        buttons: ['Reset', 'Exit'],
        defaultId: 0
      });

      if (result.response === 0) {
        await this.executeStrategy('reset-state');
      } else {
        app.exit(1);
      }
    }
  }

  /**
   * Attempt automatic recovery
   */
  private async attemptRecovery(error: ErrorLog) {
    this.state.isRecovering = true;

    try {
      // Determine recovery strategy based on error type
      let strategy: string;
      
      if (error.type === 'crash') {
        if (error.context?.reason === 'oom') {
          strategy = 'clear-cache';
        } else if (this.state.crashes > 2) {
          strategy = 'safe-mode';
        } else {
          strategy = 'restart-renderer';
        }
      } else if (error.type === 'exception') {
        if (error.message.includes('Cannot read property') || 
            error.message.includes('undefined')) {
          strategy = 'reset-state';
        } else {
          strategy = 'restart-renderer';
        }
      } else {
        strategy = 'restart-renderer';
      }

      console.log(`[ErrorRecovery] Attempting recovery strategy: ${strategy}`);
      
      const success = await this.executeStrategy(strategy);
      
      if (success) {
        error.recovered = true;
        await this.saveErrorLog(error);
      }
      
    } catch (recoveryError) {
      console.error('[ErrorRecovery] Recovery failed:', recoveryError);
    } finally {
      this.state.isRecovering = false;
    }
  }

  /**
   * Execute a recovery strategy
   */
  async executeStrategy(name: string): Promise<boolean> {
    const strategy = this.recoveryStrategies.get(name);
    if (!strategy) {
      console.warn(`[ErrorRecovery] Unknown strategy: ${name}`);
      return false;
    }

    let attempts = 0;
    let delay = strategy.delayMs;

    while (attempts < strategy.maxAttempts) {
      try {
        await new Promise(resolve => setTimeout(resolve, delay));
        await strategy.action();
        console.log(`[ErrorRecovery] Strategy ${name} succeeded`);
        return true;
      } catch (error) {
        attempts++;
        delay *= strategy.backoffMultiplier;
        console.error(`[ErrorRecovery] Strategy ${name} attempt ${attempts} failed:`, error);
      }
    }

    return false;
  }

  /**
   * Register a custom recovery strategy
   */
  registerStrategy(name: string, strategy: RecoveryStrategy) {
    this.recoveryStrategies.set(name, strategy);
  }

  /**
   * Log an error
   */
  private async logError(error: ErrorLog) {
    // Add to in-memory logs
    this.errorLogs.unshift(error);
    if (this.errorLogs.length > this.maxErrorLogs) {
      this.errorLogs.pop();
    }

    // Save to file
    await this.saveErrorLog(error);
  }

  /**
   * Save error log to file
   */
  private async saveErrorLog(error: ErrorLog) {
    try {
      const filename = `${error.timestamp.split('T')[0]}-errors.json`;
      const filepath = path.join(this.errorLogPath, filename);

      let logs: ErrorLog[] = [];
      try {
        const content = await fs.readFile(filepath, 'utf-8');
        logs = JSON.parse(content);
      } catch {
        // File doesn't exist yet
      }

      logs.push(error);
      await fs.writeFile(filepath, JSON.stringify(logs, null, 2));
    } catch (saveError) {
      console.error('[ErrorRecovery] Failed to save error log:', saveError);
    }
  }

  /**
   * Ensure error log directory exists
   */
  private async ensureErrorLogDirectory() {
    try {
      await fs.mkdir(this.errorLogPath, { recursive: true });
    } catch (error) {
      console.error('[ErrorRecovery] Failed to create error log directory:', error);
    }
  }

  /**
   * Check for previous crashes on startup
   */
  private async checkPreviousCrashes() {
    const lastCrash = this.store.get('lastCrash') as string | undefined;
    
    if (lastCrash) {
      const hoursSinceLastCrash = (Date.now() - new Date(lastCrash).getTime()) / (1000 * 60 * 60);
      
      // Reset crash count if it's been more than 24 hours
      if (hoursSinceLastCrash > 24) {
        this.state.crashes = 0;
        this.store.set('crashCount', 0);
      }
    }
  }

  /**
   * Show error dialog
   */
  private showErrorDialog(error: ErrorLog) {
    dialog.showErrorBox(
      'Application Error',
      `${error.message}\n\nStack:\n${error.stack?.substring(0, 500) || 'No stack trace'}`
    );
  }

  /**
   * Get error statistics
   */
  getStatistics() {
    const uptime = Date.now() - this.state.startTime;
    const errorRate = this.state.errorCount / (uptime / 1000 / 60); // errors per minute

    return {
      uptime,
      errorCount: this.state.errorCount,
      crashCount: this.state.crashes,
      errorRate,
      lastError: this.state.lastError,
      recentErrors: this.errorLogs.slice(0, 10)
    };
  }

  /**
   * Clean up old error logs
   */
  async cleanupOldLogs(daysToKeep = 7) {
    try {
      const files = await fs.readdir(this.errorLogPath);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);

      for (const file of files) {
        if (file.endsWith('-errors.json')) {
          const dateStr = file.split('-errors.json')[0];
          const fileDate = new Date(dateStr);
          
          if (fileDate < cutoffDate) {
            await fs.unlink(path.join(this.errorLogPath, file));
            console.log(`[ErrorRecovery] Deleted old log file: ${file}`);
          }
        }
      }
    } catch (error) {
      console.error('[ErrorRecovery] Failed to cleanup old logs:', error);
    }
  }

  /**
   * Shutdown the service
   */
  async shutdown() {
    this.isShuttingDown = true;
    // Save any pending logs
    for (const error of this.errorLogs) {
      if (!error.recovered) {
        await this.saveErrorLog(error);
      }
    }
  }
}

// Create singleton instance
const errorRecoveryService = new ErrorRecoveryService();

export default errorRecoveryService;
module.exports = errorRecoveryService;