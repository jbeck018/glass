// Core Integration Service - Manages integration lifecycle

const { v4: uuidv4 } = require('crypto').randomUUID || require('uuid').v4;
const { IntegrationFactory } = require('../factory/IntegrationFactory');
const { WebhookService } = require('./WebhookService');
const { EventBusService } = require('./EventBusService');
const { RateLimitService } = require('./RateLimitService');
const { EncryptionService } = require('../../common/services/EncryptionService');

class IntegrationService {
    constructor(dbService) {
        this.db = dbService;
        this.webhookService = new WebhookService();
        this.eventBus = new EventBusService();
        this.rateLimitService = new RateLimitService(dbService);
        this.encryptionService = new EncryptionService();
        
        // Active integration instances cache
        this.activeIntegrations = new Map();
        
        // Performance monitoring
        this.metrics = {
            totalIntegrations: 0,
            activeConnections: 0,
            requestsPerMinute: 0,
            errorRate: 0
        };
    }

    /**
     * Create new integration
     * @param {string} teamId - Team ID
     * @param {string} provider - Provider ID (slack, salesforce, etc.)
     * @param {string} name - Integration name
     * @param {object} config - Integration configuration
     * @param {object} authData - Authentication data
     * @param {string} userId - User creating the integration
     * @returns {Promise<object>} Created integration
     */
    async createIntegration(teamId, provider, name, config, authData, userId) {
        try {
            // Validate provider exists
            const providerConfig = IntegrationFactory.getProviderConfig(provider);
            if (!providerConfig) {
                throw new Error(`Unknown provider: ${provider}`);
            }

            // Generate unique webhook URL if provider supports webhooks
            let webhookUrl = null;
            let webhookSecret = null;
            if (IntegrationFactory.hasCapability(provider, 'webhooks')) {
                webhookUrl = this.webhookService.generateWebhookUrl(provider, teamId);
                webhookSecret = this.webhookService.generateSecret();
            }

            // Encrypt sensitive data
            const encryptedConfig = await this.encryptionService.encrypt(JSON.stringify(config));
            const encryptedAuthData = await this.encryptionService.encrypt(JSON.stringify(authData));

            // Create integration record
            const integration = {
                id: uuidv4(),
                team_id: teamId,
                provider,
                name,
                description: providerConfig.description,
                config: encryptedConfig,
                auth_type: providerConfig.authConfig.type,
                auth_data: encryptedAuthData,
                webhook_url: webhookUrl,
                webhook_secret: webhookSecret,
                status: 'active',
                sync_frequency: config.syncFrequency || 300,
                rate_limit_per_minute: providerConfig.rateLimits.api_calls_per_minute,
                created_by: userId,
                created_at: Date.now(),
                updated_at: Date.now()
            };

            // Insert into database
            await this.db.query(
                `INSERT INTO integrations (
                    id, team_id, provider, name, description, config, auth_type, auth_data,
                    webhook_url, webhook_secret, status, sync_frequency, rate_limit_per_minute,
                    created_by, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    integration.id, integration.team_id, integration.provider, integration.name,
                    integration.description, integration.config, integration.auth_type, integration.auth_data,
                    integration.webhook_url, integration.webhook_secret, integration.status,
                    integration.sync_frequency, integration.rate_limit_per_minute,
                    integration.created_by, integration.created_at, integration.updated_at
                ]
            );

            // Initialize rate limiting
            await this.rateLimitService.initializeRateLimit(
                integration.id,
                providerConfig.rateLimits.api_calls_per_minute
            );

            // Register webhook if applicable
            if (webhookUrl) {
                await this.webhookService.registerWebhook(integration.id, webhookUrl, webhookSecret);
            }

            // Create and cache integration instance
            const decryptedConfig = JSON.parse(await this.encryptionService.decrypt(integration.config));
            const decryptedAuthData = JSON.parse(await this.encryptionService.decrypt(integration.auth_data));
            
            const integrationInstance = IntegrationFactory.createIntegration(provider, {
                ...decryptedConfig,
                authData: decryptedAuthData,
                webhookUrl,
                webhookSecret
            });

            this.activeIntegrations.set(integration.id, integrationInstance);

            // Audit log
            await this.logAuditEvent(integration.id, userId, 'create', 'integration', integration.id, {
                provider,
                name,
                capabilities: providerConfig.capabilities
            });

            // Emit event
            await this.eventBus.emit('integration.created', {
                integrationId: integration.id,
                teamId,
                provider,
                name
            });

            this.metrics.totalIntegrations++;
            this.metrics.activeConnections++;

            return {
                ...integration,
                config: decryptedConfig, // Return decrypted for immediate use
                auth_data: decryptedAuthData
            };

        } catch (error) {
            console.error(`[IntegrationService] Failed to create integration:`, error);
            throw error;
        }
    }

    /**
     * Get integrations for team
     * @param {string} teamId - Team ID
     * @param {object} filters - Optional filters
     * @returns {Promise<object[]>} Team integrations
     */
    async getTeamIntegrations(teamId, filters = {}) {
        try {
            let query = 'SELECT * FROM integrations WHERE team_id = ?';
            const params = [teamId];

            // Apply filters
            if (filters.provider) {
                query += ' AND provider = ?';
                params.push(filters.provider);
            }
            if (filters.status) {
                query += ' AND status = ?';
                params.push(filters.status);
            }

            query += ' ORDER BY created_at DESC';

            const integrations = await this.db.query(query, params);

            // Decrypt configurations for response
            const decryptedIntegrations = await Promise.all(
                integrations.map(async (integration) => {
                    const decryptedConfig = JSON.parse(await this.encryptionService.decrypt(integration.config));
                    return {
                        ...integration,
                        config: decryptedConfig,
                        auth_data: undefined, // Never return auth data
                        providerConfig: IntegrationFactory.getProviderConfig(integration.provider)
                    };
                })
            );

            return decryptedIntegrations;

        } catch (error) {
            console.error(`[IntegrationService] Failed to get team integrations:`, error);
            throw error;
        }
    }

    /**
     * Update integration
     * @param {string} integrationId - Integration ID
     * @param {object} updates - Updates to apply
     * @param {string} userId - User making the update
     * @returns {Promise<object>} Updated integration
     */
    async updateIntegration(integrationId, updates, userId) {
        try {
            const integration = await this.getIntegrationById(integrationId);
            if (!integration) {
                throw new Error('Integration not found');
            }

            // Prepare update fields
            const updateFields = [];
            const updateValues = [];

            if (updates.name) {
                updateFields.push('name = ?');
                updateValues.push(updates.name);
            }

            if (updates.config) {
                const encryptedConfig = await this.encryptionService.encrypt(JSON.stringify(updates.config));
                updateFields.push('config = ?');
                updateValues.push(encryptedConfig);
            }

            if (updates.status) {
                updateFields.push('status = ?');
                updateValues.push(updates.status);
            }

            if (updates.syncFrequency) {
                updateFields.push('sync_frequency = ?');
                updateValues.push(updates.syncFrequency);
            }

            updateFields.push('updated_at = ?');
            updateValues.push(Date.now());
            updateValues.push(integrationId);

            // Execute update
            await this.db.query(
                `UPDATE integrations SET ${updateFields.join(', ')} WHERE id = ?`,
                updateValues
            );

            // Update cached instance if active
            if (this.activeIntegrations.has(integrationId) && updates.config) {
                const decryptedConfig = JSON.parse(await this.encryptionService.decrypt(updates.config));
                const instance = this.activeIntegrations.get(integrationId);
                if (instance.updateConfig) {
                    instance.updateConfig(decryptedConfig);
                }
            }

            // Audit log
            await this.logAuditEvent(integrationId, userId, 'update', 'integration', integrationId, updates);

            // Emit event
            await this.eventBus.emit('integration.updated', {
                integrationId,
                updates
            });

            return await this.getIntegrationById(integrationId);

        } catch (error) {
            console.error(`[IntegrationService] Failed to update integration:`, error);
            throw error;
        }
    }

    /**
     * Delete integration
     * @param {string} integrationId - Integration ID
     * @param {string} userId - User deleting the integration
     * @returns {Promise<boolean>} Success status
     */
    async deleteIntegration(integrationId, userId) {
        try {
            const integration = await this.getIntegrationById(integrationId);
            if (!integration) {
                throw new Error('Integration not found');
            }

            // Remove webhook if exists
            if (integration.webhook_url) {
                await this.webhookService.unregisterWebhook(integrationId);
            }

            // Remove from cache
            this.activeIntegrations.delete(integrationId);

            // Delete from database (cascade will handle related records)
            await this.db.query('DELETE FROM integrations WHERE id = ?', [integrationId]);

            // Audit log
            await this.logAuditEvent(integrationId, userId, 'delete', 'integration', integrationId, {
                provider: integration.provider,
                name: integration.name
            });

            // Emit event
            await this.eventBus.emit('integration.deleted', {
                integrationId,
                teamId: integration.team_id,
                provider: integration.provider
            });

            this.metrics.totalIntegrations--;
            this.metrics.activeConnections--;

            return true;

        } catch (error) {
            console.error(`[IntegrationService] Failed to delete integration:`, error);
            throw error;
        }
    }

    /**
     * Test integration connection
     * @param {string} integrationId - Integration ID
     * @returns {Promise<object>} Test result
     */
    async testIntegration(integrationId) {
        try {
            const integration = await this.getIntegrationById(integrationId);
            if (!integration) {
                throw new Error('Integration not found');
            }

            let instance = this.activeIntegrations.get(integrationId);
            if (!instance) {
                // Create instance for testing
                const decryptedConfig = JSON.parse(await this.encryptionService.decrypt(integration.config));
                const decryptedAuthData = JSON.parse(await this.encryptionService.decrypt(integration.auth_data));
                
                instance = IntegrationFactory.createIntegration(integration.provider, {
                    ...decryptedConfig,
                    authData: decryptedAuthData
                });
            }

            // Test connection
            const testResult = await instance.testConnection();

            // Update integration status based on test result
            const newStatus = testResult.success ? 'active' : 'error';
            await this.db.query(
                'UPDATE integrations SET status = ?, last_error = ?, updated_at = ? WHERE id = ?',
                [newStatus, testResult.error || null, Date.now(), integrationId]
            );

            return testResult;

        } catch (error) {
            console.error(`[IntegrationService] Failed to test integration:`, error);
            
            // Update status to error
            await this.db.query(
                'UPDATE integrations SET status = ?, last_error = ?, updated_at = ? WHERE id = ?',
                ['error', error.message, Date.now(), integrationId]
            );

            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Get integration by ID
     * @param {string} integrationId - Integration ID
     * @returns {Promise<object|null>} Integration or null
     */
    async getIntegrationById(integrationId) {
        try {
            const [integration] = await this.db.query(
                'SELECT * FROM integrations WHERE id = ?',
                [integrationId]
            );

            if (!integration) {
                return null;
            }

            const decryptedConfig = JSON.parse(await this.encryptionService.decrypt(integration.config));
            
            return {
                ...integration,
                config: decryptedConfig,
                auth_data: undefined, // Never return auth data
                providerConfig: IntegrationFactory.getProviderConfig(integration.provider)
            };

        } catch (error) {
            console.error(`[IntegrationService] Failed to get integration:`, error);
            throw error;
        }
    }

    /**
     * Log audit event
     * @param {string} integrationId - Integration ID
     * @param {string} userId - User ID
     * @param {string} action - Action performed
     * @param {string} resourceType - Resource type
     * @param {string} resourceId - Resource ID
     * @param {object} metadata - Additional metadata
     */
    async logAuditEvent(integrationId, userId, action, resourceType, resourceId, metadata = {}) {
        try {
            await this.db.query(
                `INSERT INTO integration_audit_logs (
                    id, integration_id, user_id, action, resource_type, resource_id, 
                    metadata, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
                [
                    uuidv4(),
                    integrationId,
                    userId,
                    action,
                    resourceType,
                    resourceId,
                    JSON.stringify(metadata),
                    Date.now()
                ]
            );
        } catch (error) {
            console.error(`[IntegrationService] Failed to log audit event:`, error);
            // Don't throw, audit logging failures shouldn't break the main flow
        }
    }

    /**
     * Get service metrics
     * @returns {object} Current metrics
     */
    getMetrics() {
        return {
            ...this.metrics,
            cacheSize: this.activeIntegrations.size,
            timestamp: Date.now()
        };
    }

    /**
     * Cleanup inactive integrations from cache
     */
    cleanup() {
        // Remove inactive integrations from cache after 1 hour
        const oneHourAgo = Date.now() - (60 * 60 * 1000);
        
        for (const [id, instance] of this.activeIntegrations.entries()) {
            if (instance.lastActivity && instance.lastActivity < oneHourAgo) {
                this.activeIntegrations.delete(id);
            }
        }
    }
}

module.exports = { IntegrationService };