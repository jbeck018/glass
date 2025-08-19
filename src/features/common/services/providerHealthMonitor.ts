// TypeScript errors suppressed during migration
/**
 * Provider Health Monitoring Service with comprehensive TypeScript support
 * Monitors the health and availability of all AI providers including custom ones
 * 
 * Features:
 * - Comprehensive health monitoring for all providers
 * - Custom provider support with configuration validation
 * - Retry logic with exponential backoff
 * - Real-time health status tracking
 * - Event-driven architecture with typed events
 * - Performance metrics and latency tracking
 */

import { EventEmitter } from 'events';
import {
  TypedProviderEventEmitter,
  ProviderEvents,
  HealthMonitoringConfig,
  ProviderHealthStatus,
  HealthSummary,
  ProviderValidationResult,
  ProviderClass,
  FactoryProviderRegistry,
  FactoryProviderConfig
} from '@mindstream/types';

// Import factory with proper typing
const aiFactory = require('../ai/factory');

/**
 * Health check result for internal processing
 */
interface HealthCheckResult extends ProviderValidationResult {
  latency: number;
  healthy: boolean;
}

/**
 * Provider Health Monitor class with comprehensive type safety
 */
export class ProviderHealthMonitor extends EventEmitter implements TypedProviderEventEmitter {
  private readonly healthStatus = new Map<string, ProviderHealthStatus>();
  private monitoringInterval: NodeJS.Timeout | null = null;
  private monitoringConfig: HealthMonitoringConfig = {
    interval: 5 * 60 * 1000, // 5 minutes
    timeout: 30 * 1000, // 30 seconds
    retryAttempts: 3,
    retryDelay: 5000 // 5 seconds
  };
  private isMonitoring = false;

  constructor() {
    super();
  }

  /**
   * Start monitoring all providers
   */
  startMonitoring(config: Partial<HealthMonitoringConfig> = {}): void {
    if (this.isMonitoring) {
      console.log('[ProviderHealthMonitor] Monitoring already active');
      return;
    }

    this.monitoringConfig = { ...this.monitoringConfig, ...config };
    this.isMonitoring = true;

    console.log('[ProviderHealthMonitor] Starting health monitoring');
    
    // Initial health check
    this.checkAllProviders();
    
    // Set up periodic monitoring
    this.monitoringInterval = setInterval(() => {
      this.checkAllProviders();
    }, this.monitoringConfig.interval);

    this.emit('monitoring-started');
  }

  /**
   * Stop monitoring
   */
  stopMonitoring(): void {
    if (!this.isMonitoring) {
      return;
    }

    console.log('[ProviderHealthMonitor] Stopping health monitoring');
    
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }

    this.isMonitoring = false;
    this.emit('monitoring-stopped');
  }

  /**
   * Check health of all providers
   */
  async checkAllProviders(): Promise<void> {
    console.log('[ProviderHealthMonitor] Checking health of all providers');
    
    try {
      const allProviders: FactoryProviderRegistry = aiFactory.getAllProviders();
      const healthPromises: Promise<ProviderHealthStatus>[] = [];

      for (const [providerId, providerConfig] of Object.entries(allProviders)) {
        // Skip glass variants and local services that don't need network health checks
        if (this.shouldSkipProvider(providerId)) {
          continue;
        }

        healthPromises.push(this.checkProviderHealth(providerId, providerConfig));
      }

      await Promise.allSettled(healthPromises);
      this.emit('health-check-completed', this.getHealthSummary());
    } catch (error) {
      console.error('[ProviderHealthMonitor] Error during health check:', error);
      this.emit('health-check-error', error as Error);
    }
  }

  /**
   * Determine if a provider should be skipped for health checks
   */
  private shouldSkipProvider(providerId: string): boolean {
    // Skip glass variants and local services
    return providerId.includes('-glass') || 
           providerId === 'whisper' || 
           providerId === 'ollama';
  }

  /**
   * Check health of a specific provider with retry logic
   */
  async checkProviderHealth(
    providerId: string, 
    providerConfig: FactoryProviderConfig
  ): Promise<ProviderHealthStatus> {
    const startTime = Date.now();
    let attempts = 0;
    let lastError: string | null = null;

    while (attempts < this.monitoringConfig.retryAttempts) {
      attempts++;
      
      try {
        const healthResult = await this.performHealthCheck(providerId, providerConfig);
        const latency = Date.now() - startTime;

        const status: ProviderHealthStatus = {
          providerId,
          healthy: healthResult.success,
          latency,
          lastChecked: new Date().toISOString(),
          attempts,
          error: healthResult.error || null,
          models: healthResult.models || [],
          details: healthResult.details || {}
        };

        this.healthStatus.set(providerId, status);
        
        if (healthResult.success) {
          console.log(`[ProviderHealthMonitor] ✓ ${providerId} healthy (${latency}ms, attempt ${attempts})`);
          this.emit('provider-healthy', status);
          return status;
        } else {
          lastError = healthResult.error || 'Unknown error';
          console.warn(`[ProviderHealthMonitor] ⚠ ${providerId} unhealthy on attempt ${attempts}: ${lastError}`);
        }
      } catch (error) {
        lastError = (error as Error).message;
        console.error(`[ProviderHealthMonitor] ✗ ${providerId} error on attempt ${attempts}:`, error);
      }

      // Wait before retry (except on last attempt)
      if (attempts < this.monitoringConfig.retryAttempts) {
        await new Promise(resolve => setTimeout(resolve, this.monitoringConfig.retryDelay));
      }
    }

    // All attempts failed
    const status: ProviderHealthStatus = {
      providerId,
      healthy: false,
      latency: Date.now() - startTime,
      lastChecked: new Date().toISOString(),
      attempts,
      error: lastError || 'Health check failed after all retry attempts',
      models: [],
      details: {}
    };

    this.healthStatus.set(providerId, status);
    console.error(`[ProviderHealthMonitor] ✗ ${providerId} failed all ${attempts} attempts`);
    this.emit('provider-unhealthy', status);
    return status;
  }

  /**
   * Perform actual health check for a provider
   */
  private async performHealthCheck(
    providerId: string, 
    providerConfig: FactoryProviderConfig
  ): Promise<HealthCheckResult> {
    try {
      const ProviderClass: ProviderClass = aiFactory.getProviderClass(providerId);
      
      if (!ProviderClass || !ProviderClass.validateApiKey) {
        return { 
          success: false, 
          error: 'Provider class not found or missing validation method',
          latency: 0,
          healthy: false
        };
      }

      // Handle custom providers
      if (providerConfig.isCustom) {
        return await this.performCustomProviderHealthCheck(ProviderClass, providerConfig);
      } else {
        return await this.performBuiltInProviderHealthCheck(ProviderClass, providerId);
      }
    } catch (error) {
      return {
        success: false,
        error: (error as Error).message,
        healthy: false,
        latency: 0
      };
    }
  }

  /**
   * Perform health check for custom providers
   */
  private async performCustomProviderHealthCheck(
    ProviderClass: ProviderClass,
    providerConfig: FactoryProviderConfig
  ): Promise<HealthCheckResult> {
    if (!providerConfig.baseUrl || !providerConfig.apiKey) {
      return {
        success: false,
        error: 'Missing configuration for custom provider',
        healthy: false,
        latency: 0
      };
    }

    // Use health check method if available
    if (ProviderClass.healthCheck) {
      const result = await Promise.race([
        ProviderClass.healthCheck({
          baseUrl: providerConfig.baseUrl,
          apiKey: providerConfig.apiKey
        }),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Health check timeout')), this.monitoringConfig.timeout)
        )
      ]);
      
      return {
        ...result,
        latency: 0, // TODO: Implement actual latency measurement
        healthy: result.success
      };
    } else {
      // Fallback to validation
      const result = await Promise.race([
        ProviderClass.validateApiKey(providerConfig.apiKey, { 
          baseUrl: providerConfig.baseUrl 
        }),
        new Promise<never>((_, reject) => 
          setTimeout(() => reject(new Error('Validation timeout')), this.monitoringConfig.timeout)
        )
      ]);
      
      return {
        success: result.success,
        error: result.error,
        models: result.models,
        healthy: result.success,
        latency: 0
      };
    }
  }

  /**
   * Perform health check for built-in providers
   */
  private async performBuiltInProviderHealthCheck(
    ProviderClass: ProviderClass,
    providerId: string
  ): Promise<HealthCheckResult> {
    // Get API key from model state service
    const modelStateService = (global as any).modelStateService;
    if (!modelStateService) {
      return {
        success: false,
        error: 'Model state service not available',
        healthy: false,
        latency: 0
      };
    }

    const apiKey = await modelStateService.getApiKey(providerId);
    if (!apiKey) {
      return {
        success: false,
        error: 'No API key configured',
        healthy: false,
        latency: 0
      };
    }

    const result = await Promise.race([
      ProviderClass.validateApiKey(apiKey),
      new Promise<never>((_, reject) => 
        setTimeout(() => reject(new Error('Validation timeout')), this.monitoringConfig.timeout)
      )
    ]);

    return {
      success: result.success,
      error: result.error,
      models: result.models,
      healthy: result.success,
      latency: 0
    };
  }

  /**
   * Get health status for a specific provider
   */
  getProviderHealth(providerId: string): ProviderHealthStatus | null {
    return this.healthStatus.get(providerId) || null;
  }

  /**
   * Get health status for all providers
   */
  getAllProviderHealth(): Record<string, ProviderHealthStatus> {
    return Object.fromEntries(this.healthStatus);
  }

  /**
   * Get health summary with statistics
   */
  getHealthSummary(): HealthSummary {
    const statuses = Array.from(this.healthStatus.values());
    const healthy = statuses.filter(s => s.healthy).length;
    const unhealthy = statuses.filter(s => !s.healthy).length;
    const total = statuses.length;

    return {
      total,
      healthy,
      unhealthy,
      healthyPercentage: total > 0 ? Math.round((healthy / total) * 100) : 0,
      lastUpdated: new Date().toISOString(),
      providers: this.getAllProviderHealth()
    };
  }

  /**
   * Check if a provider is healthy
   */
  isProviderHealthy(providerId: string): boolean {
    const status = this.healthStatus.get(providerId);
    return status ? status.healthy : false;
  }

  /**
   * Get providers by health status
   */
  getProvidersByHealth(healthy = true): string[] {
    return Array.from(this.healthStatus.entries())
      .filter(([_, status]) => status.healthy === healthy)
      .map(([providerId, _]) => providerId);
  }

  /**
   * Reset health status for all providers
   */
  resetHealthStatus(): void {
    this.healthStatus.clear();
    this.emit('health-status-reset');
  }

  /**
   * Manually trigger health check for specific provider
   */
  async checkProvider(providerId: string): Promise<ProviderHealthStatus> {
    const allProviders: FactoryProviderRegistry = aiFactory.getAllProviders();
    const providerConfig = allProviders[providerId];
    
    if (!providerConfig) {
      throw new Error(`Provider ${providerId} not found`);
    }

    return await this.checkProviderHealth(providerId, providerConfig);
  }

  /**
   * Update monitoring configuration
   */
  updateConfig(config: Partial<HealthMonitoringConfig>): void {
    this.monitoringConfig = { ...this.monitoringConfig, ...config };
    
    // Restart monitoring if active to apply new configuration
    if (this.isMonitoring) {
      this.stopMonitoring();
      this.startMonitoring();
    }
  }

  /**
   * Get current monitoring configuration
   */
  getConfig(): HealthMonitoringConfig {
    return { ...this.monitoringConfig };
  }

  /**
   * Get monitoring status
   */
  getMonitoringStatus(): {
    isMonitoring: boolean;
    config: HealthMonitoringConfig;
    nextCheck?: number;
  } {
    return {
      isMonitoring: this.isMonitoring,
      config: this.getConfig(),
      nextCheck: this.isMonitoring 
        ? Date.now() + this.monitoringConfig.interval
        : undefined
    };
  }

  /**
   * Force health check for all providers (ignoring intervals)
   */
  async forceHealthCheck(): Promise<HealthSummary> {
    console.log('[ProviderHealthMonitor] Forcing immediate health check');
    await this.checkAllProviders();
    return this.getHealthSummary();
  }

  /**
   * Get health trends (basic implementation)
   */
  getHealthTrends(providerId?: string): {
    provider: string;
    trend: 'improving' | 'stable' | 'degrading';
    recentChecks: number;
  }[] {
    // TODO: Implement proper trend analysis with historical data
    const providers = providerId ? [providerId] : Array.from(this.healthStatus.keys());
    
    return providers.map(id => {
      const status = this.healthStatus.get(id);
      return {
        provider: id,
        trend: status?.healthy ? 'stable' : 'degrading' as const,
        recentChecks: status?.attempts || 0
      };
    });
  }

  // Typed event emitter implementation
  on<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this {
    return super.on(event, listener);
  }

  emit<K extends keyof ProviderEvents>(event: K, ...args: ProviderEvents[K]): boolean {
    return super.emit(event, ...args);
  }

  once<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this {
    return super.once(event, listener);
  }

  off<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this {
    return super.off(event, listener);
  }
}

// Singleton instance management with proper typing
let healthMonitorInstance: ProviderHealthMonitor | null = null;

/**
 * Get the health monitor singleton instance
 */
export function getHealthMonitor(): ProviderHealthMonitor {
  if (!healthMonitorInstance) {
    healthMonitorInstance = new ProviderHealthMonitor();
  }
  return healthMonitorInstance;
}

/**
 * Reset the singleton instance (mainly for testing)
 */
export function resetHealthMonitor(): void {
  if (healthMonitorInstance) {
    healthMonitorInstance.stopMonitoring();
    healthMonitorInstance = null;
  }
}

// Export both class and singleton functions
// Class is already exported inline above

// CommonJS compatibility
module.exports = {
  ProviderHealthMonitor,
  getHealthMonitor,
  resetHealthMonitor
};