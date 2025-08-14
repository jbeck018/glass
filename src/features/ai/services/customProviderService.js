/**
 * Custom AI Provider Service
 * Manages custom AI provider lifecycle, health monitoring, and usage
 */

const CustomAIProvider = require('../providers/customProvider');
const AIProviderRepository = require('../repositories/aiProviderRepository');
const TeamRepository = require('../../team/repositories/teamRepository');

class CustomProviderService {
    constructor(providerRepository, teamRepository) {
        this.providerRepo = providerRepository || new AIProviderRepository();
        this.teamRepo = teamRepository || new TeamRepository();
        this.providerInstances = new Map(); // Cache for provider instances
        this.healthCheckInterval = 5 * 60 * 1000; // 5 minutes
        this.healthCheckTimer = null;
        this.startHealthChecking();
    }

    /**
     * Create a custom AI provider
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID creating the provider
     * @param {Object} config - Provider configuration
     * @returns {Promise<Object>} Created provider with health status
     */
    async createCustomProvider(teamId, userId, config) {
        // Validate user permissions
        const userRole = await this.teamRepo.getUserRole(teamId, userId);
        if (!userRole || !['admin', 'member'].includes(userRole.role)) {
            throw new Error('Insufficient permissions to create AI providers');
        }

        // Validate configuration
        const validation = await this.validateProviderConfig(config);
        if (!validation.valid) {
            throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
        }

        // Test connection before creating
        const healthCheck = await this.testProviderConnection(config);
        console.log(`Provider health check result:`, {
            name: config.name,
            healthy: healthCheck.healthy,
            responseTime: healthCheck.responseTime
        });

        // Create provider record
        const provider = await this.providerRepo.createCustomProvider(teamId, userId, config);

        // Store initial health status
        await this.providerRepo.updateHealth(provider.id, healthCheck);

        // Log creation event
        console.log(`Custom provider created: ${provider.name} (${provider.id}) by user ${userId}`);

        return {
            ...provider,
            healthCheck,
            canEdit: true // Creator can always edit
        };
    }

    /**
     * Update an existing provider
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID making the update
     * @param {Object} updates - Update data
     * @returns {Promise<Object>} Updated provider
     */
    async updateProvider(providerId, teamId, userId, updates) {
        const provider = await this.providerRepo.findById(providerId, teamId);
        if (!provider) {
            throw new Error('Provider not found');
        }

        // Check permissions
        const userRole = await this.teamRepo.getUserRole(teamId, userId);
        const canUpdate = provider.created_by === userId || userRole?.role === 'admin';
        
        if (!canUpdate) {
            throw new Error('Insufficient permissions to update this provider');
        }

        // Validate updates
        if (updates.base_url || updates.api_key || updates.model_config) {
            const testConfig = { ...provider, ...updates };
            const validation = await this.validateProviderConfig(testConfig);
            if (!validation.valid) {
                throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
            }
        }

        // Update provider
        const updatedProvider = await this.providerRepo.updateProvider(
            providerId, 
            teamId, 
            userId, 
            updates
        );

        // Clear cached instance if configuration changed
        if (updates.base_url || updates.api_key || updates.model_config) {
            this.providerInstances.delete(providerId);
            
            // Test new configuration
            const healthCheck = await this.testProviderConnection({
                ...provider,
                ...updates
            });
            await this.providerRepo.updateHealth(providerId, healthCheck);
        }

        return updatedProvider;
    }

    /**
     * Get available providers for a team user
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} Available providers with usage stats
     */
    async getAvailableProviders(teamId, userId, filters = {}) {
        const userRole = await this.teamRepo.getUserRole(teamId, userId);
        if (!userRole) {
            throw new Error('User is not a team member');
        }

        const providers = await this.providerRepo.getAvailableProviders(teamId, userId, filters);

        // Add usage statistics for each provider
        const providersWithStats = await Promise.all(
            providers.map(async (provider) => {
                const usage = await this.providerRepo.getProviderUsage(provider.id, '24h');
                return {
                    ...provider,
                    usage_stats: usage,
                    can_edit: provider.created_by === userId || userRole.role === 'admin'
                };
            })
        );

        return providersWithStats;
    }

    /**
     * Get or create provider instance
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<CustomAIProvider>} Provider instance
     */
    async getProviderInstance(providerId, teamId, userId) {
        // Check cache first
        if (this.providerInstances.has(providerId)) {
            return this.providerInstances.get(providerId);
        }

        // Get provider with credentials
        const provider = await this.providerRepo.getProviderWithCredentials(
            providerId, 
            teamId, 
            userId
        );

        if (!provider) {
            throw new Error('Provider not found or access denied');
        }

        if (!provider.is_active) {
            throw new Error('Provider is not active');
        }

        // Create provider instance
        const providerInstance = new CustomAIProvider({
            id: provider.id,
            name: provider.name,
            base_url: provider.base_url,
            api_key: provider.api_key,
            model_config: provider.model_config
        });

        // Cache instance for performance
        this.providerInstances.set(providerId, providerInstance);

        return providerInstance;
    }

    /**
     * Process AI request using custom provider
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} sessionId - Session ID (optional)
     * @param {*} prompt - AI prompt
     * @param {Object} options - Request options
     * @returns {Promise<Object>} AI response
     */
    async processAIRequest(providerId, teamId, userId, sessionId, prompt, options = {}) {
        const startTime = Date.now();

        try {
            const providerInstance = await this.getProviderInstance(providerId, teamId, userId);
            
            // Process the request
            const response = await providerInstance.generateContent(prompt, options);
            
            const responseTime = Date.now() - startTime;

            // Log usage
            await this.providerRepo.logUsage(providerId, sessionId, userId, {
                model_used: options.model || providerInstance.defaultModel,
                prompt_tokens: response.usage?.prompt_tokens || 0,
                completion_tokens: response.usage?.completion_tokens || 0,
                total_tokens: response.usage?.total_tokens || 0,
                response_time_ms: responseTime,
                status: 'success'
            });

            return response;

        } catch (error) {
            const responseTime = Date.now() - startTime;

            // Log error
            await this.providerRepo.logUsage(providerId, sessionId, userId, {
                model_used: options.model || 'unknown',
                response_time_ms: responseTime,
                status: 'error',
                error_message: error.message
            });

            console.error(`AI request failed for provider ${providerId}:`, error.message);
            throw error;
        }
    }

    /**
     * Stream AI response using custom provider
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {Array} messages - Chat messages
     * @param {Object} options - Streaming options
     * @returns {Promise<ReadableStream>} Streaming response
     */
    async streamAIResponse(providerId, teamId, userId, messages, options = {}) {
        const providerInstance = await this.getProviderInstance(providerId, teamId, userId);
        return await providerInstance.streamChat(messages, options);
    }

    /**
     * Test provider connection
     * @param {Object} config - Provider configuration
     * @returns {Promise<Object>} Test result
     */
    async testProviderConnection(config) {
        try {
            const tempProvider = new CustomAIProvider(config);
            const healthCheck = await tempProvider.validateConnection();
            
            // Also perform a functional test if basic health check passes
            if (healthCheck.healthy) {
                const functionalTest = await tempProvider.test();
                healthCheck.functionalTest = functionalTest;
                
                if (!functionalTest.success) {
                    healthCheck.healthy = false;
                    healthCheck.error = `Functional test failed: ${functionalTest.error}`;
                }
            }
            
            return healthCheck;
            
        } catch (error) {
            return {
                healthy: false,
                responseTime: 0,
                error: error.message
            };
        }
    }

    /**
     * Validate provider configuration
     * @param {Object} config - Provider configuration to validate
     * @returns {Object} Validation result
     */
    async validateProviderConfig(config) {
        const errors = [];

        // Basic validation
        if (!config.name || config.name.trim().length === 0) {
            errors.push('Provider name is required');
        }

        if (!config.base_url) {
            errors.push('Base URL is required');
        } else {
            try {
                const url = new URL(config.base_url);
                if (!['http:', 'https:'].includes(url.protocol)) {
                    errors.push('Base URL must use HTTP or HTTPS protocol');
                }
            } catch (error) {
                errors.push('Invalid base URL format');
            }
        }

        if (!config.api_key || config.api_key.trim().length === 0) {
            errors.push('API key is required');
        }

        // Model configuration validation
        if (config.model_config) {
            const modelConfig = config.model_config;
            
            if (modelConfig.models && !Array.isArray(modelConfig.models)) {
                errors.push('Models must be an array');
            }

            if (modelConfig.models && modelConfig.models.length === 0) {
                errors.push('At least one model must be specified');
            }

            if (modelConfig.timeout && (
                typeof modelConfig.timeout !== 'number' || 
                modelConfig.timeout < 1000 || 
                modelConfig.timeout > 300000
            )) {
                errors.push('Timeout must be a number between 1000 and 300000 milliseconds');
            }

            // Validate parameters
            if (modelConfig.parameters) {
                const params = modelConfig.parameters;
                
                if (params.temperature !== undefined && (
                    typeof params.temperature !== 'number' || 
                    params.temperature < 0 || 
                    params.temperature > 2
                )) {
                    errors.push('Temperature must be a number between 0 and 2');
                }

                if (params.max_tokens !== undefined && (
                    typeof params.max_tokens !== 'number' || 
                    params.max_tokens < 1
                )) {
                    errors.push('Max tokens must be a positive number');
                }

                if (params.top_p !== undefined && (
                    typeof params.top_p !== 'number' || 
                    params.top_p < 0 || 
                    params.top_p > 1
                )) {
                    errors.push('Top P must be a number between 0 and 1');
                }
            }
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /**
     * Delete a custom provider
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID making the deletion
     * @returns {Promise<boolean>} Success status
     */
    async deleteProvider(providerId, teamId, userId) {
        const provider = await this.providerRepo.findById(providerId, teamId);
        if (!provider) {
            throw new Error('Provider not found');
        }

        // Check permissions
        const userRole = await this.teamRepo.getUserRole(teamId, userId);
        const canDelete = provider.created_by === userId || userRole?.role === 'admin';
        
        if (!canDelete) {
            throw new Error('Insufficient permissions to delete this provider');
        }

        // Remove from cache
        this.providerInstances.delete(providerId);

        // Delete from database
        const success = await this.providerRepo.delete(providerId, teamId);

        if (success) {
            console.log(`Provider deleted: ${provider.name} (${providerId}) by user ${userId}`);
        }

        return success;
    }

    /**
     * Share/unshare provider with team
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {boolean} isShared - Share status
     * @returns {Promise<Object>} Updated provider
     */
    async updateProviderSharing(providerId, teamId, userId, isShared) {
        const provider = await this.providerRepo.findById(providerId, teamId);
        if (!provider) {
            throw new Error('Provider not found');
        }

        // Only owner can change sharing settings
        if (provider.created_by !== userId) {
            throw new Error('Only the provider owner can change sharing settings');
        }

        return await this.providerRepo.updateProvider(providerId, teamId, userId, {
            is_shared: isShared
        });
    }

    /**
     * Get provider usage analytics
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} timeRange - Time range
     * @returns {Promise<Object>} Usage analytics
     */
    async getProviderAnalytics(providerId, teamId, userId, timeRange = '30d') {
        const provider = await this.providerRepo.findById(providerId, teamId);
        if (!provider) {
            throw new Error('Provider not found');
        }

        // Check access
        if (!provider.is_shared && provider.created_by !== userId) {
            throw new Error('Access denied to provider analytics');
        }

        return await this.providerRepo.getProviderUsage(providerId, timeRange);
    }

    /**
     * Start health checking background process
     */
    startHealthChecking() {
        if (this.healthCheckTimer) return;

        this.healthCheckTimer = setInterval(async () => {
            await this.performHealthChecks();
        }, this.healthCheckInterval);

        console.log('Provider health checking started');
    }

    /**
     * Perform health checks on active providers
     */
    async performHealthChecks() {
        try {
            const providers = await this.providerRepo.getProvidersForHealthCheck(5);
            
            if (providers.length === 0) return;

            console.log(`Performing health checks for ${providers.length} providers`);

            for (const provider of providers) {
                try {
                    // Decrypt API key for health check
                    if (provider.api_key_encrypted) {
                        const encryptionService = require('../../common/services/encryptionService');
                        provider.api_key = await encryptionService.decrypt(provider.api_key_encrypted);
                    }

                    const healthCheck = await this.testProviderConnection({
                        name: provider.name,
                        provider_type: provider.provider_type,
                        base_url: provider.base_url,
                        api_key: provider.api_key,
                        model_config: provider.model_config
                    });

                    await this.providerRepo.updateHealth(provider.id, healthCheck);

                    // Clear cached instance if unhealthy
                    if (!healthCheck.healthy) {
                        this.providerInstances.delete(provider.id);
                    }

                } catch (error) {
                    console.error(`Health check failed for provider ${provider.id}:`, error.message);
                    
                    await this.providerRepo.updateHealth(provider.id, {
                        healthy: false,
                        responseTime: 0,
                        error: error.message
                    });

                    this.providerInstances.delete(provider.id);
                }
            }

        } catch (error) {
            console.error('Health check process failed:', error);
        }
    }

    /**
     * Stop health checking
     */
    stopHealthChecking() {
        if (this.healthCheckTimer) {
            clearInterval(this.healthCheckTimer);
            this.healthCheckTimer = null;
            console.log('Provider health checking stopped');
        }
    }

    /**
     * Get provider statistics for team dashboard
     * @param {string} teamId - Team ID
     * @param {string} timeRange - Time range
     * @returns {Promise<Object>} Team provider statistics
     */
    async getTeamProviderStats(teamId, timeRange = '30d') {
        return await this.providerRepo.getTeamProviderStats(teamId, timeRange);
    }

    /**
     * Clean up service resources
     */
    destroy() {
        this.stopHealthChecking();
        this.providerInstances.clear();
    }
}

module.exports = CustomProviderService;