/**
 * Provider Health Monitoring Service
 * Monitors the health and availability of all AI providers including custom ones
 */

const { EventEmitter } = require('events');
const aiFactory = require('../ai/factory');

class ProviderHealthMonitor extends EventEmitter {
    constructor() {
        super();
        this.healthStatus = new Map();
        this.monitoringInterval = null;
        this.monitoringConfig = {
            interval: 5 * 60 * 1000, // 5 minutes
            timeout: 30 * 1000, // 30 seconds
            retryAttempts: 3,
            retryDelay: 5000 // 5 seconds
        };
        this.isMonitoring = false;
    }

    /**
     * Start monitoring all providers
     * @param {object} [config] - Monitoring configuration
     */
    startMonitoring(config = {}) {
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
    stopMonitoring() {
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
    async checkAllProviders() {
        console.log('[ProviderHealthMonitor] Checking health of all providers');
        
        try {
            const allProviders = aiFactory.getAllProviders();
            const healthPromises = [];

            for (const [providerId, providerConfig] of Object.entries(allProviders)) {
                // Skip glass variants and whisper/ollama (local services)
                if (providerId.includes('-glass') || providerId === 'whisper' || providerId === 'ollama') {
                    continue;
                }

                healthPromises.push(this.checkProviderHealth(providerId, providerConfig));
            }

            await Promise.allSettled(healthPromises);
            this.emit('health-check-completed', this.getHealthSummary());
        } catch (error) {
            console.error('[ProviderHealthMonitor] Error during health check:', error);
            this.emit('health-check-error', error);
        }
    }

    /**
     * Check health of a specific provider
     * @param {string} providerId - Provider ID
     * @param {object} providerConfig - Provider configuration
     */
    async checkProviderHealth(providerId, providerConfig) {
        const startTime = Date.now();
        let attempts = 0;
        let lastError = null;

        while (attempts < this.monitoringConfig.retryAttempts) {
            attempts++;
            
            try {
                const healthResult = await this.performHealthCheck(providerId, providerConfig);
                const latency = Date.now() - startTime;

                const status = {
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
                    lastError = healthResult.error;
                    console.warn(`[ProviderHealthMonitor] ⚠ ${providerId} unhealthy on attempt ${attempts}: ${healthResult.error}`);
                }
            } catch (error) {
                lastError = error.message;
                console.error(`[ProviderHealthMonitor] ✗ ${providerId} error on attempt ${attempts}:`, error);
            }

            // Wait before retry (except on last attempt)
            if (attempts < this.monitoringConfig.retryAttempts) {
                await new Promise(resolve => setTimeout(resolve, this.monitoringConfig.retryDelay));
            }
        }

        // All attempts failed
        const status = {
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
     * @param {string} providerId - Provider ID
     * @param {object} providerConfig - Provider configuration
     */
    async performHealthCheck(providerId, providerConfig) {
        try {
            const ProviderClass = aiFactory.getProviderClass(providerId);
            
            if (!ProviderClass || !ProviderClass.validateApiKey) {
                return { success: false, error: 'Provider class not found or missing validation method' };
            }

            // For custom providers, we need the configuration
            if (providerConfig.isCustom) {
                if (!providerConfig.baseUrl || !providerConfig.apiKey) {
                    return { success: false, error: 'Missing configuration for custom provider' };
                }

                // Use the health check method if available
                if (ProviderClass.healthCheck) {
                    return await Promise.race([
                        ProviderClass.healthCheck({
                            baseUrl: providerConfig.baseUrl,
                            apiKey: providerConfig.apiKey
                        }),
                        new Promise((_, reject) => 
                            setTimeout(() => reject(new Error('Health check timeout')), this.monitoringConfig.timeout)
                        )
                    ]);
                } else {
                    // Fallback to validation
                    const result = await Promise.race([
                        ProviderClass.validateApiKey(providerConfig.apiKey, { baseUrl: providerConfig.baseUrl }),
                        new Promise((_, reject) => 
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
            } else {
                // For built-in providers, we need to get API keys from storage
                // This would typically come from the settings service
                const modelStateService = global.modelStateService;
                if (!modelStateService) {
                    return { success: false, error: 'Model state service not available' };
                }

                const apiKey = await modelStateService.getApiKey(providerId);
                if (!apiKey) {
                    return { success: false, error: 'No API key configured' };
                }

                const result = await Promise.race([
                    ProviderClass.validateApiKey(apiKey),
                    new Promise((_, reject) => 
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
        } catch (error) {
            return {
                success: false,
                error: error.message,
                healthy: false,
                latency: 0
            };
        }
    }

    /**
     * Get health status for a specific provider
     * @param {string} providerId - Provider ID
     * @returns {object|null} Health status or null if not found
     */
    getProviderHealth(providerId) {
        return this.healthStatus.get(providerId) || null;
    }

    /**
     * Get health status for all providers
     * @returns {object} Map of provider health statuses
     */
    getAllProviderHealth() {
        return Object.fromEntries(this.healthStatus);
    }

    /**
     * Get health summary
     * @returns {object} Health summary statistics
     */
    getHealthSummary() {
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
     * @param {string} providerId - Provider ID
     * @returns {boolean} True if healthy, false otherwise
     */
    isProviderHealthy(providerId) {
        const status = this.healthStatus.get(providerId);
        return status ? status.healthy : false;
    }

    /**
     * Get providers by health status
     * @param {boolean} healthy - Filter by health status
     * @returns {string[]} Array of provider IDs
     */
    getProvidersByHealth(healthy = true) {
        return Array.from(this.healthStatus.entries())
            .filter(([_, status]) => status.healthy === healthy)
            .map(([providerId, _]) => providerId);
    }

    /**
     * Reset health status for all providers
     */
    resetHealthStatus() {
        this.healthStatus.clear();
        this.emit('health-status-reset');
    }

    /**
     * Manually trigger health check for specific provider
     * @param {string} providerId - Provider ID
     * @returns {Promise<object>} Health status
     */
    async checkProvider(providerId) {
        const allProviders = aiFactory.getAllProviders();
        const providerConfig = allProviders[providerId];
        
        if (!providerConfig) {
            throw new Error(`Provider ${providerId} not found`);
        }

        return await this.checkProviderHealth(providerId, providerConfig);
    }
}

// Singleton instance
let healthMonitorInstance = null;

/**
 * Get the health monitor singleton instance
 * @returns {ProviderHealthMonitor}
 */
function getHealthMonitor() {
    if (!healthMonitorInstance) {
        healthMonitorInstance = new ProviderHealthMonitor();
    }
    return healthMonitorInstance;
}

module.exports = {
    ProviderHealthMonitor,
    getHealthMonitor
};