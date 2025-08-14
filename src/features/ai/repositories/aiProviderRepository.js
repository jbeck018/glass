/**
 * AI Provider Repository - TrailBase Implementation
 * Manages custom and built-in AI provider configurations
 */

const TrailBaseRepository = require('../../common/repositories/trailbase/baseRepository');
const encryptionService = require('../../common/services/encryptionService');

class AIProviderRepository extends TrailBaseRepository {
    constructor(trailbaseClient) {
        super('ai_providers', trailbaseClient);
    }

    /**
     * Create a custom AI provider
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID creating the provider
     * @param {Object} config - Provider configuration
     * @returns {Promise<Object>} Created provider
     */
    async createCustomProvider(teamId, userId, config) {
        const providerData = {
            team_id: teamId,
            created_by: userId,
            name: config.name,
            provider_type: config.provider_type || 'custom',
            base_url: config.base_url,
            api_key_encrypted: await encryptionService.encrypt(config.api_key),
            model_config: config.model_config || {},
            is_active: config.is_active !== false,
            is_shared: config.is_shared || false,
            health_status: 'unknown'
        };

        return await this.create(providerData, teamId, userId);
    }

    /**
     * Update AI provider
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID making the update
     * @param {Object} updates - Update data
     * @returns {Promise<Object>} Updated provider
     */
    async updateProvider(providerId, teamId, userId, updates) {
        const updateData = { ...updates };

        // Encrypt API key if being updated
        if (updates.api_key) {
            updateData.api_key_encrypted = await encryptionService.encrypt(updates.api_key);
            delete updateData.api_key;
        }

        // Update model_config as JSONB
        if (updates.model_config) {
            updateData.model_config = JSON.stringify(updates.model_config);
        }

        return await this.update(providerId, updateData, teamId, userId);
    }

    /**
     * Get provider with decrypted credentials
     * @param {string} providerId - Provider ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID requesting access
     * @returns {Promise<Object|null>} Provider with credentials
     */
    async getProviderWithCredentials(providerId, teamId, userId) {
        const provider = await this.findById(providerId, teamId);
        if (!provider) return null;

        // Check access permissions
        if (!provider.is_shared && provider.created_by !== userId) {
            return null; // User doesn't have access to this provider
        }

        // Decrypt API key
        if (provider.api_key_encrypted) {
            try {
                provider.api_key = await encryptionService.decrypt(provider.api_key_encrypted);
            } catch (error) {
                console.error(`Failed to decrypt API key for provider ${providerId}:`, error);
                provider.api_key = null;
            }
        }

        // Parse model config if it's a string
        if (typeof provider.model_config === 'string') {
            try {
                provider.model_config = JSON.parse(provider.model_config);
            } catch (error) {
                console.error(`Failed to parse model config for provider ${providerId}:`, error);
                provider.model_config = {};
            }
        }

        return provider;
    }

    /**
     * Get available providers for a user in a team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {Object} filters - Optional filters
     * @returns {Promise<Array>} Available providers
     */
    async getAvailableProviders(teamId, userId, filters = {}) {
        const whereConditions = ['team_id = $1'];
        const params = [teamId];
        let paramIndex = 2;

        // User can access shared providers or their own providers
        whereConditions.push(`(is_shared = true OR created_by = $${paramIndex})`);
        params.push(userId);
        paramIndex++;

        // Apply additional filters
        if (filters.is_active !== undefined) {
            whereConditions.push(`is_active = $${paramIndex}`);
            params.push(filters.is_active);
            paramIndex++;
        }

        if (filters.provider_type) {
            whereConditions.push(`provider_type = $${paramIndex}`);
            params.push(filters.provider_type);
            paramIndex++;
        }

        if (filters.health_status) {
            whereConditions.push(`health_status = $${paramIndex}`);
            params.push(filters.health_status);
            paramIndex++;
        }

        const result = await this.client.query(`
            SELECT 
                ap.*,
                u.display_name as created_by_name,
                CASE WHEN created_by = $2 THEN true ELSE false END as is_owner
            FROM ai_providers ap
            JOIN users u ON ap.created_by = u.id
            WHERE ${whereConditions.join(' AND ')}
            ORDER BY is_owner DESC, ap.is_shared DESC, ap.name ASC
        `, params);

        return result.rows.map(provider => {
            // Parse model_config if it's a string
            if (typeof provider.model_config === 'string') {
                try {
                    provider.model_config = JSON.parse(provider.model_config);
                } catch (error) {
                    provider.model_config = {};
                }
            }
            
            // Don't return encrypted API key in list views
            delete provider.api_key_encrypted;
            
            return provider;
        });
    }

    /**
     * Update provider health status
     * @param {string} providerId - Provider ID
     * @param {Object} healthData - Health check data
     * @returns {Promise<void>}
     */
    async updateHealth(providerId, healthData) {
        const healthStatus = healthData.healthy ? 'healthy' : 'unhealthy';
        const healthDetails = {
            responseTime: healthData.responseTime,
            lastChecked: new Date().toISOString(),
            error: healthData.error,
            details: healthData.details
        };

        await this.client.query(`
            UPDATE ai_providers 
            SET 
                last_health_check = NOW(),
                health_status = $2,
                health_details = $3
            WHERE id = $1
        `, [providerId, healthStatus, JSON.stringify(healthDetails)]);
    }

    /**
     * Get provider usage analytics
     * @param {string} providerId - Provider ID
     * @param {string} timeRange - Time range (24h, 7d, 30d)
     * @returns {Promise<Object>} Usage statistics
     */
    async getProviderUsage(providerId, timeRange = '24h') {
        const timeFilter = this.getTimeFilter(timeRange);
        
        const result = await this.client.query(`
            SELECT 
                COUNT(*) as total_requests,
                COUNT(CASE WHEN status = 'success' THEN 1 END) as successful_requests,
                COUNT(CASE WHEN status = 'error' THEN 1 END) as failed_requests,
                AVG(response_time_ms)::int as avg_response_time,
                SUM(total_tokens) as total_tokens_used,
                SUM(prompt_tokens) as total_prompt_tokens,
                SUM(completion_tokens) as total_completion_tokens,
                COUNT(DISTINCT user_id) as unique_users,
                COUNT(DISTINCT model_used) as models_used
            FROM provider_usage_logs
            WHERE provider_id = $1 AND created_at >= $2
        `, [providerId, timeFilter]);

        const stats = result.rows[0];
        
        // Get top models used
        const topModels = await this.client.query(`
            SELECT 
                model_used,
                COUNT(*) as usage_count,
                AVG(response_time_ms)::int as avg_response_time
            FROM provider_usage_logs
            WHERE provider_id = $1 AND created_at >= $2 AND model_used IS NOT NULL
            GROUP BY model_used
            ORDER BY usage_count DESC
            LIMIT 5
        `, [providerId, timeFilter]);

        // Get top users
        const topUsers = await this.client.query(`
            SELECT 
                u.display_name,
                COUNT(*) as usage_count,
                SUM(total_tokens) as tokens_used
            FROM provider_usage_logs pul
            JOIN users u ON pul.user_id = u.id
            WHERE pul.provider_id = $1 AND pul.created_at >= $2
            GROUP BY u.id, u.display_name
            ORDER BY usage_count DESC
            LIMIT 5
        `, [providerId, timeFilter]);

        return {
            ...stats,
            total_requests: parseInt(stats.total_requests),
            successful_requests: parseInt(stats.successful_requests),
            failed_requests: parseInt(stats.failed_requests),
            total_tokens_used: parseInt(stats.total_tokens_used || 0),
            total_prompt_tokens: parseInt(stats.total_prompt_tokens || 0),
            total_completion_tokens: parseInt(stats.total_completion_tokens || 0),
            unique_users: parseInt(stats.unique_users),
            models_used: parseInt(stats.models_used),
            success_rate: stats.total_requests > 0 ? 
                (stats.successful_requests / stats.total_requests * 100).toFixed(2) : 0,
            top_models: topModels.rows,
            top_users: topUsers.rows
        };
    }

    /**
     * Log provider usage
     * @param {string} providerId - Provider ID
     * @param {string} sessionId - Session ID (optional)
     * @param {string} userId - User ID
     * @param {Object} usageData - Usage data
     * @returns {Promise<void>}
     */
    async logUsage(providerId, sessionId, userId, usageData) {
        try {
            await this.client.insert('provider_usage_logs', {
                provider_id: providerId,
                session_id: sessionId,
                user_id: userId,
                model_used: usageData.model_used,
                prompt_tokens: usageData.prompt_tokens || 0,
                completion_tokens: usageData.completion_tokens || 0,
                total_tokens: usageData.total_tokens || 0,
                response_time_ms: usageData.response_time_ms,
                status: usageData.status || 'success',
                error_message: usageData.error_message
            });
        } catch (error) {
            console.error('Failed to log provider usage:', error);
            // Don't throw - logging failure shouldn't break the main request
        }
    }

    /**
     * Get team provider statistics
     * @param {string} teamId - Team ID
     * @param {string} timeRange - Time range
     * @returns {Promise<Object>} Team-wide provider stats
     */
    async getTeamProviderStats(teamId, timeRange = '30d') {
        const timeFilter = this.getTimeFilter(timeRange);
        
        const result = await this.client.query(`
            SELECT 
                ap.name as provider_name,
                ap.provider_type,
                COUNT(pul.*) as request_count,
                AVG(pul.response_time_ms)::int as avg_response_time,
                SUM(pul.total_tokens) as total_tokens,
                COUNT(DISTINCT pul.user_id) as active_users
            FROM ai_providers ap
            LEFT JOIN provider_usage_logs pul ON ap.id = pul.provider_id 
                AND pul.created_at >= $2
            WHERE ap.team_id = $1 AND ap.is_active = true
            GROUP BY ap.id, ap.name, ap.provider_type
            ORDER BY request_count DESC
        `, [teamId, timeFilter]);

        return result.rows;
    }

    /**
     * Clean up old usage logs
     * @param {number} retentionDays - Number of days to retain logs
     * @returns {Promise<number>} Number of deleted records
     */
    async cleanupUsageLogs(retentionDays = 90) {
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

        const result = await this.client.query(
            'DELETE FROM provider_usage_logs WHERE created_at < $1',
            [cutoffDate]
        );

        return result.rowCount;
    }

    /**
     * Find providers needing health checks
     * @param {number} intervalMinutes - Health check interval in minutes
     * @returns {Promise<Array>} Providers needing health checks
     */
    async getProvidersForHealthCheck(intervalMinutes = 5) {
        const result = await this.client.query(`
            SELECT id, team_id, name, provider_type, base_url, api_key_encrypted, model_config
            FROM ai_providers
            WHERE is_active = true 
            AND (
                last_health_check IS NULL 
                OR last_health_check < NOW() - INTERVAL '${intervalMinutes} minutes'
            )
            LIMIT 50
        `);

        return result.rows.map(provider => {
            // Parse model_config if it's a string
            if (typeof provider.model_config === 'string') {
                try {
                    provider.model_config = JSON.parse(provider.model_config);
                } catch (error) {
                    provider.model_config = {};
                }
            }
            return provider;
        });
    }

    /**
     * Get time filter for queries
     * @param {string} timeRange - Time range string
     * @returns {Date} Filter date
     * @private
     */
    getTimeFilter(timeRange) {
        const now = new Date();
        switch (timeRange) {
            case '1h':
                return new Date(now.getTime() - 60 * 60 * 1000);
            case '24h':
                return new Date(now.getTime() - 24 * 60 * 60 * 1000);
            case '7d':
                return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            case '30d':
                return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            default:
                return new Date(now.getTime() - 24 * 60 * 60 * 1000);
        }
    }
}

module.exports = AIProviderRepository;