/**
 * Local AI Manager
 * Central manager for managing Ollama and Whisper services
 * Provides unified interface for local AI service management
 */


// TypeScript errors suppressed during migration
import { EventEmitter } from 'events';
import ollamaService from './ollamaService';
import whisperService from './whisperService';

// =============================================================================
// Interface Definitions
// =============================================================================

interface ServiceState {
  ollama: {
    installed: boolean;
    running: boolean;
    models: any[];
  };
  whisper: {
    installed: boolean;
    initialized: boolean;
    models: any[];
  };
}

interface ServiceStatus {
  success: boolean;
  installed?: boolean;
  running?: boolean;
  models?: any[];
  error?: string;
}

interface DiagnosticCheck {
  check: string;
  status: 'pass' | 'fail';
  details: any;
}

interface DiagnosticSummary {
  total?: number;
  passed?: number;
  failed?: number;
  overallStatus: 'healthy' | 'unhealthy' | 'error';
}

interface Diagnostics {
  service: string;
  timestamp: string;
  checks: Record<string, DiagnosticCheck>;
  summary: DiagnosticSummary;
  error?: string;
}

interface RepairResult {
  success: boolean;
  repairLog: string[];
  diagnostics?: Diagnostics;
  error?: string;
}

interface HealthCheck {
  healthy: boolean;
  checks: {
    apiResponsive: boolean;
    [key: string]: any;
  };
}

interface InstallResult {
  success: boolean;
}

interface ErrorDetails {
  service: string;
  errorType: string;
  error?: string;
  model?: string;
  canRetry?: boolean;
  repairAttempted?: boolean;
  repairSuccessful?: boolean;
}

interface ServiceMethods {
  isInstalled(): Promise<boolean>;
  isServiceRunning(): Promise<boolean>;
  handleInstall?(): Promise<InstallResult>;
  initialize?(): Promise<void>;
  getStatus?(): Promise<ServiceStatus>;
  getInstalledModels(): Promise<any[]>;
  startService(): Promise<boolean>;
  stopService(): Promise<boolean>;
  shutdown?(force: boolean): Promise<boolean>;
  pullModel?(modelId: string): Promise<any>;
  downloadModel?(modelId: string): Promise<any>;
  getAllModelsWithStatus?(): Promise<any[]>;
  healthCheck?(): Promise<HealthCheck>;
  getWarmUpStatus?(): Promise<any>;
  cleanup?(): Promise<void>;
  whisperPath?: string;
  modelsDir?: string;
  installState?: {
    isInitialized: boolean;
  };
}

// =============================================================================
// Service Implementation
// =============================================================================

/**
 * Central manager for managing Ollama and Whisper services
 */
export class LocalAIManager extends EventEmitter {
  private services: Record<string, ServiceMethods>;
  private state: ServiceState;
  private syncInterval: NodeJS.Timeout | null = null;

  constructor() {
    super();

    // service map
    this.services = {
      ollama: ollamaService as unknown as ServiceMethods,
      whisper: whisperService as unknown as ServiceMethods
    };

    // unified state management
    this.state = {
      ollama: {
        installed: false,
        running: false,
        models: []
      },
      whisper: {
        installed: false,
        initialized: false,
        models: []
      }
    };

    // setup event listeners
    this.setupEventListeners();
  }

  /**
   * Subscribe to events from each service and re-emit as unified events
   */
  private setupEventListeners(): void {
    // ollama events
    ollamaService.on('install-progress', (data: any) => {
      this.emit('install-progress', 'ollama', data);
    });

    ollamaService.on('installation-complete', () => {
      this.emit('installation-complete', 'ollama');
      this.updateServiceState('ollama');
    });

    ollamaService.on('error', (error: any) => {
      this.emit('error', { service: 'ollama', ...error });
    });

    ollamaService.on('model-pull-complete', (data: any) => {
      this.emit('model-ready', { service: 'ollama', ...data });
      this.updateServiceState('ollama');
    });

    ollamaService.on('state-changed', (state: any) => {
      this.emit('state-changed', 'ollama', state);
    });

    // Whisper events
    whisperService.on('install-progress', (data: any) => {
      this.emit('install-progress', 'whisper', data);
    });

    whisperService.on('installation-complete', () => {
      this.emit('installation-complete', 'whisper');
      this.updateServiceState('whisper');
    });

    whisperService.on('error', (error: any) => {
      this.emit('error', { service: 'whisper', ...error });
    });

    whisperService.on('model-download-complete', (data: any) => {
      this.emit('model-ready', { service: 'whisper', ...data });
      this.updateServiceState('whisper');
    });
  }

  /**
   * Install service
   */
  public async installService(serviceName: string, options: Record<string, any> = {}): Promise<InstallResult> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    try {
      if (serviceName === 'ollama') {
        return await service.handleInstall!();
      } else if (serviceName === 'whisper') {
        // Whisper auto-install
        await service.initialize!();
        return { success: true };
      }
      return { success: false };
    } catch (error: any) {
      this.emit('error', {
        service: serviceName,
        errorType: 'installation-failed',
        error: error.message
      });
      throw error;
    }
  }

  /**
   * Get service status
   */
  public async getServiceStatus(serviceName: string): Promise<ServiceStatus> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    if (serviceName === 'ollama') {
      return await service.getStatus!();
    } else if (serviceName === 'whisper') {
      const installed = await service.isInstalled();
      const running = await service.isServiceRunning();
      const models = await service.getInstalledModels();
      return {
        success: true,
        installed,
        running,
        models
      };
    }
    return { success: false };
  }

  /**
   * Start service
   */
  public async startService(serviceName: string): Promise<{ success: boolean }> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    const result = await service.startService();
    await this.updateServiceState(serviceName);
    return { success: result };
  }

  /**
   * Stop service
   */
  public async stopService(serviceName: string): Promise<boolean> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    let result: boolean;
    if (serviceName === 'ollama') {
      result = await service.shutdown!(false);
    } else if (serviceName === 'whisper') {
      result = await service.stopService();
    } else {
      result = false;
    }

    // Update state after stopping service
    await this.updateServiceState(serviceName);

    return result;
  }

  /**
   * Install/download model
   */
  public async installModel(serviceName: string, modelId: string, options: Record<string, any> = {}): Promise<any> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    if (serviceName === 'ollama') {
      return await service.pullModel!(modelId);
    } else if (serviceName === 'whisper') {
      return await service.downloadModel!(modelId);
    }
    return null;
  }

  /**
   * Get installed models list
   */
  public async getInstalledModels(serviceName: string): Promise<any[]> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    if (serviceName === 'ollama') {
      return await service.getAllModelsWithStatus!();
    } else if (serviceName === 'whisper') {
      return await service.getInstalledModels();
    }
    return [];
  }

  /**
   * Model warm-up (Ollama only)
   */
  public async warmUpModel(modelName: string, forceRefresh: boolean = false): Promise<any> {
    return await (ollamaService as any).warmUpModel(modelName, forceRefresh);
  }

  /**
   * Auto warm-up (Ollama only)
   */
  public async autoWarmUp(): Promise<any> {
    return await (ollamaService as any).autoWarmUpSelectedModel();
  }

  /**
   * Run diagnostics
   */
  public async runDiagnostics(serviceName: string): Promise<Diagnostics> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    const diagnostics: Diagnostics = {
      service: serviceName,
      timestamp: new Date().toISOString(),
      checks: {},
      summary: { overallStatus: 'error' }
    };

    try {
      // 1. Installation status check
      diagnostics.checks.installation = {
        check: 'Installation',
        status: await service.isInstalled() ? 'pass' : 'fail',
        details: {}
      };

      // 2. Service running status
      diagnostics.checks.running = {
        check: 'Service Running',
        status: await service.isServiceRunning() ? 'pass' : 'fail',
        details: {}
      };

      // 3. Port connection test and detailed health check (Ollama)
      if (serviceName === 'ollama') {
        try {
          // Use comprehensive health check
          const health = await service.healthCheck!();
          diagnostics.checks.health = {
            check: 'Service Health',
            status: health.healthy ? 'pass' : 'fail',
            details: health
          };

          // Legacy port check for compatibility
          diagnostics.checks.port = {
            check: 'Port Connectivity',
            status: health.checks.apiResponsive ? 'pass' : 'fail',
            details: { connected: health.checks.apiResponsive }
          };
        } catch (error: any) {
          diagnostics.checks.health = {
            check: 'Service Health',
            status: 'fail',
            details: { error: error.message }
          };
          diagnostics.checks.port = {
            check: 'Port Connectivity',
            status: 'fail',
            details: { error: error.message }
          };
        }

        // 4. Model list
        if (diagnostics.checks.running.status === 'pass') {
          try {
            const models = await service.getInstalledModels();
            diagnostics.checks.models = {
              check: 'Installed Models',
              status: 'pass',
              details: { count: models.length, models: models.map((m: any) => m.name) }
            };

            // 5. Warm-up status
            const warmupStatus = await service.getWarmUpStatus!();
            diagnostics.checks.warmup = {
              check: 'Model Warm-up',
              status: 'pass',
              details: warmupStatus
            };
          } catch (error: any) {
            diagnostics.checks.models = {
              check: 'Installed Models',
              status: 'fail',
              details: { error: error.message }
            };
          }
        }
      }

      // 4. Whisper-specific diagnostics
      if (serviceName === 'whisper') {
        // Binary check
        diagnostics.checks.binary = {
          check: 'Whisper Binary',
          status: service.whisperPath ? 'pass' : 'fail',
          details: { path: service.whisperPath }
        };

        // Model directory
        diagnostics.checks.modelDir = {
          check: 'Model Directory',
          status: service.modelsDir ? 'pass' : 'fail',
          details: { path: service.modelsDir }
        };
      }

      // Overall diagnostic result
      const allChecks = Object.values(diagnostics.checks);
      diagnostics.summary = {
        total: allChecks.length,
        passed: allChecks.filter(c => c.status === 'pass').length,
        failed: allChecks.filter(c => c.status === 'fail').length,
        overallStatus: allChecks.every(c => c.status === 'pass') ? 'healthy' : 'unhealthy'
      };

    } catch (error: any) {
      diagnostics.error = error.message;
      diagnostics.summary = {
        overallStatus: 'error'
      };
    }

    return diagnostics;
  }

  /**
   * Repair service
   */
  public async repairService(serviceName: string): Promise<RepairResult> {
    const service = this.services[serviceName];
    if (!service) {
      throw new Error(`Unknown service: ${serviceName}`);
    }

    console.log(`[LocalAIManager] Starting repair for ${serviceName}...`);
    const repairLog: string[] = [];

    try {
      // 1. Run diagnostics
      repairLog.push('Running diagnostics...');
      const diagnostics = await this.runDiagnostics(serviceName);

      if (diagnostics.summary.overallStatus === 'healthy') {
        repairLog.push('Service is already healthy, no repair needed');
        return {
          success: true,
          repairLog,
          diagnostics
        };
      }

      // 2. Fix installation issues
      if (diagnostics.checks.installation?.status === 'fail') {
        repairLog.push('Installation missing, attempting to install...');
        try {
          await this.installService(serviceName);
          repairLog.push('Installation completed');
        } catch (error: any) {
          repairLog.push(`Installation failed: ${error.message}`);
          throw error;
        }
      }

      // 3. Restart service
      if (diagnostics.checks.running?.status === 'fail') {
        repairLog.push('Service not running, attempting to start...');

        // Try to stop
        try {
          await this.stopService(serviceName);
          repairLog.push('Stopped existing service');
        } catch (error) {
          repairLog.push('Service was not running');
        }

        // Wait briefly
        await new Promise(resolve => setTimeout(resolve, 2000));

        // Start
        try {
          await this.startService(serviceName);
          repairLog.push('Service started successfully');
        } catch (error: any) {
          repairLog.push(`Failed to start service: ${error.message}`);
          throw error;
        }
      }

      // 4. Fix port issues (Ollama)
      if (serviceName === 'ollama' && diagnostics.checks.port?.status === 'fail') {
        repairLog.push('Port connectivity issue detected');

        // Force kill processes
        if (process.platform === 'darwin') {
          try {
            const { exec } = require('child_process');
            const { promisify } = require('util');
            const execAsync = promisify(exec);
            await execAsync('pkill -f ollama');
            repairLog.push('Killed stale Ollama processes');
          } catch (error) {
            repairLog.push('No stale processes found');
          }
        } else if (process.platform === 'win32') {
          try {
            const { exec } = require('child_process');
            const { promisify } = require('util');
            const execAsync = promisify(exec);
            await execAsync('taskkill /F /IM ollama.exe');
            repairLog.push('Killed stale Ollama processes');
          } catch (error) {
            repairLog.push('No stale processes found');
          }
        } else if (process.platform === 'linux') {
          try {
            const { exec } = require('child_process');
            const { promisify } = require('util');
            const execAsync = promisify(exec);
            await execAsync('pkill -f ollama');
            repairLog.push('Killed stale Ollama processes');
          } catch (error) {
            repairLog.push('No stale processes found');
          }
        }

        await new Promise(resolve => setTimeout(resolve, 1000));

        // Restart
        await this.startService(serviceName);
        repairLog.push('Restarted service after port cleanup');
      }

      // 5. Whisper-specific repair
      if (serviceName === 'whisper') {
        // Clean up sessions
        if (diagnostics.checks.running?.status === 'pass') {
          repairLog.push('Cleaning up Whisper sessions...');
          await service.cleanup!();
          repairLog.push('Sessions cleaned up');
        }

        // Initialize
        if (!service.installState?.isInitialized) {
          repairLog.push('Re-initializing Whisper...');
          await service.initialize!();
          repairLog.push('Whisper re-initialized');
        }
      }

      // 6. Final status check
      repairLog.push('Verifying repair...');
      const finalDiagnostics = await this.runDiagnostics(serviceName);

      const success = finalDiagnostics.summary.overallStatus === 'healthy';
      repairLog.push(success ? 'Repair successful!' : 'Repair failed - manual intervention may be required');

      // Update state on success
      if (success) {
        await this.updateServiceState(serviceName);
      }

      return {
        success,
        repairLog,
        diagnostics: finalDiagnostics
      };

    } catch (error: any) {
      repairLog.push(`Repair error: ${error.message}`);
      return {
        success: false,
        repairLog,
        error: error.message
      };
    }
  }

  /**
   * Update state
   */
  private async updateServiceState(serviceName: string): Promise<void> {
    try {
      const status = await this.getServiceStatus(serviceName);
      (this.state as any)[serviceName] = status;

      // Emit state change event
      this.emit('state-changed', serviceName, status);
    } catch (error: any) {
      console.error(`[LocalAIManager] Failed to update ${serviceName} state:`, error);
    }
  }

  /**
   * Get all service states
   */
  public async getAllServiceStates(): Promise<Record<string, ServiceStatus>> {
    const states: Record<string, ServiceStatus> = {};

    for (const serviceName of Object.keys(this.services)) {
      try {
        states[serviceName] = await this.getServiceStatus(serviceName);
      } catch (error: any) {
        states[serviceName] = {
          success: false,
          error: error.message
        };
      }
    }

    return states;
  }

  /**
   * Start periodic state sync
   */
  public startPeriodicSync(interval: number = 30000): void {
    if (this.syncInterval) {
      return;
    }

    this.syncInterval = setInterval(async () => {
      for (const serviceName of Object.keys(this.services)) {
        await this.updateServiceState(serviceName);
      }
    }, interval);

    // Start periodic sync for each service too
    (ollamaService as any).startPeriodicSync();
  }

  /**
   * Stop periodic state sync
   */
  public stopPeriodicSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
      this.syncInterval = null;
    }

    // Stop periodic sync for each service too
    (ollamaService as any).stopPeriodicSync();
  }

  /**
   * Complete shutdown
   */
  public async shutdown(): Promise<Record<string, boolean>> {
    this.stopPeriodicSync();

    const results: Record<string, boolean> = {};
    for (const [serviceName, service] of Object.entries(this.services)) {
      try {
        if (serviceName === 'ollama') {
          results[serviceName] = await service.shutdown!(false);
        } else if (serviceName === 'whisper') {
          await service.cleanup!();
          results[serviceName] = true;
        }
      } catch (error: any) {
        results[serviceName] = false;
        console.error(`[LocalAIManager] Failed to shutdown ${serviceName}:`, error);
      }
    }

    return results;
  }

  /**
   * Error handling
   */
  public async handleError(serviceName: string, errorType: string, details: any = {}): Promise<void> {
    console.error(`[LocalAIManager] Error in ${serviceName}: ${errorType}`, details);

    // Service-specific error handling
    switch (errorType) {
      case 'installation-failed':
        // Installation failure event
        this.emit('error-occurred', {
          service: serviceName,
          errorType,
          error: details.error || 'Installation failed',
          canRetry: true
        });
        break;

      case 'model-pull-failed':
      case 'model-download-failed':
        // Model download failure
        this.emit('error-occurred', {
          service: serviceName,
          errorType,
          model: details.model,
          error: details.error || 'Model download failed',
          canRetry: true
        });
        break;

      case 'service-not-responding':
        // Service not responding
        console.log(`[LocalAIManager] Attempting to repair ${serviceName}...`);
        const repairResult = await this.repairService(serviceName);

        this.emit('error-occurred', {
          service: serviceName,
          errorType,
          error: details.error || 'Service not responding',
          repairAttempted: true,
          repairSuccessful: repairResult.success
        });
        break;

      default:
        // Other errors
        this.emit('error-occurred', {
          service: serviceName,
          errorType,
          error: details.error || `Unknown error: ${errorType}`,
          canRetry: false
        });
    }
  }
}

// Singleton
const localAIManager = new LocalAIManager();
export default localAIManager;