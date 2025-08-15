/**
 * Team Feature Flags Repository
 * Handles feature flag management with TrailBase
 */

const TrailBaseRepository = require('./baseRepository');

class TeamFeatureFlagsRepository extends TrailBaseRepository {
    constructor(trailbaseClient = null) {
        super('team_feature_flags', trailbaseClient);
    }

    /**
     * Create or update a feature flag
     * @param {string} teamId - Team ID
     * @param {string} featureKey - Feature key
     * @param {Object} flagData - Flag configuration
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Feature flag record
     */
    async setFeatureFlag(teamId, featureKey, flagData, userId) {
        const {
            enabled = false,
            config = {},
            rolloutPercentage = 100,
            targetUsers = []
        } = flagData;

        // Check if flag already exists
        const existing = await this.getFeatureFlag(teamId, featureKey);
        
        const flagRecord = {
            feature_key: featureKey,
            enabled: enabled ? 1 : 0,
            config: JSON.stringify(config),
            rollout_percentage: rolloutPercentage,
            target_users: JSON.stringify(targetUsers),
            updated_at: Math.floor(Date.now() / 1000)
        };

        if (existing) {
            // Update existing flag
            return await this.update(existing.id, flagRecord, teamId, userId);
        } else {
            // Create new flag
            return await this.create({
                ...flagRecord,
                created_at: Math.floor(Date.now() / 1000)
            }, teamId, userId);
        }
    }

    /**
     * Get a specific feature flag
     * @param {string} teamId - Team ID
     * @param {string} featureKey - Feature key
     * @returns {Promise<Object|null>} Feature flag record
     */
    async getFeatureFlag(teamId, featureKey) {
        const results = await this.find({
            teamId,
            where: { feature_key: featureKey },
            limit: 1
        });

        const flag = results[0] || null;
        if (flag) {
            // Parse JSON fields
            flag.config = flag.config ? JSON.parse(flag.config) : {};
            flag.target_users = flag.target_users ? JSON.parse(flag.target_users) : [];
        }

        return flag;
    }

    /**
     * Get all feature flags for a team
     * @param {string} teamId - Team ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Feature flags array
     */
    async getTeamFeatureFlags(teamId, options = {}) {
        const { enabledOnly = false, includeMeta = true } = options;

        const whereConditions = {};
        if (enabledOnly) {
            whereConditions.enabled = 1;
        }

        const flags = await this.find({
            teamId,
            where: whereConditions,
            orderBy: 'feature_key ASC'
        });

        // Parse JSON fields
        return flags.map(flag => ({
            ...flag,
            config: flag.config ? JSON.parse(flag.config) : {},
            target_users: flag.target_users ? JSON.parse(flag.target_users) : [],
            ...(includeMeta && {
                meta: {
                    isEnabled: flag.enabled === 1,
                    hasTargetUsers: flag.target_users && JSON.parse(flag.target_users).length > 0,
                    isPartialRollout: flag.rollout_percentage < 100
                }
            })
        }));
    }

    /**
     * Check if feature is enabled for a user
     * @param {string} teamId - Team ID
     * @param {string} featureKey - Feature key
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} Whether feature is enabled
     */
    async isFeatureEnabled(teamId, featureKey, userId) {
        const flag = await this.getFeatureFlag(teamId, featureKey);
        
        if (!flag || !flag.enabled) {
            return false;
        }

        // Check if user is specifically targeted
        if (flag.target_users && flag.target_users.length > 0) {
            return flag.target_users.includes(userId);
        }

        // Check rollout percentage
        if (flag.rollout_percentage < 100) {
            // Use consistent hash based on user ID and feature key
            const hash = this.hashUserFeature(userId, featureKey);
            const userPercentile = hash % 100;
            return userPercentile < flag.rollout_percentage;
        }

        return true;
    }

    /**
     * Get feature flags for a specific user
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Enabled features for user
     */
    async getUserFeatures(teamId, userId) {
        const allFlags = await this.getTeamFeatureFlags(teamId, { enabledOnly: true });
        const userFeatures = {};

        for (const flag of allFlags) {
            const isEnabled = await this.isFeatureEnabled(teamId, flag.feature_key, userId);
            if (isEnabled) {
                userFeatures[flag.feature_key] = {
                    enabled: true,
                    config: flag.config,
                    rolloutPercentage: flag.rollout_percentage
                };
            }
        }

        return userFeatures;
    }

    /**
     * Bulk enable/disable features
     * @param {string} teamId - Team ID
     * @param {Array} featureKeys - Array of feature keys
     * @param {boolean} enabled - Whether to enable or disable
     * @param {string} userId - User ID
     * @returns {Promise<Array>} Updated feature flags
     */
    async bulkToggleFeatures(teamId, featureKeys, enabled, userId) {
        const results = [];

        for (const featureKey of featureKeys) {
            try {
                const result = await this.setFeatureFlag(teamId, featureKey, { enabled }, userId);
                results.push({ featureKey, success: true, flag: result });
            } catch (error) {
                results.push({ featureKey, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Create feature flag template
     * @param {string} teamId - Team ID
     * @param {Object} template - Template data
     * @param {string} userId - User ID
     * @returns {Promise<Array>} Created feature flags
     */
    async createFeatureTemplate(teamId, template, userId) {
        const { name, features } = template;
        const results = [];

        for (const [featureKey, config] of Object.entries(features)) {
            try {
                const flag = await this.setFeatureFlag(teamId, featureKey, config, userId);
                results.push({ featureKey, success: true, flag });
            } catch (error) {
                results.push({ featureKey, success: false, error: error.message });
            }
        }

        return results;
    }

    /**
     * Get feature flag usage statistics
     * @param {string} teamId - Team ID
     * @param {Object} options - Query options
     * @returns {Promise<Object>} Usage statistics
     */
    async getFeatureFlagStats(teamId, options = {}) {
        await this.ensureConnection();

        const { days = 30 } = options;

        const statsQuery = `
            SELECT 
                COUNT(*) as total_flags,
                COUNT(CASE WHEN enabled = 1 THEN 1 END) as enabled_flags,
                COUNT(CASE WHEN rollout_percentage < 100 THEN 1 END) as partial_rollout_flags,
                COUNT(CASE WHEN target_users IS NOT NULL AND target_users != '[]' THEN 1 END) as targeted_flags,
                AVG(rollout_percentage) as avg_rollout_percentage
            FROM team_feature_flags
            WHERE team_id = $1
        `;

        const recentQuery = `
            SELECT COUNT(*) as recent_updates
            FROM team_feature_flags
            WHERE team_id = $1 
            AND updated_at >= ${Math.floor(Date.now() / 1000) - (days * 24 * 60 * 60)}
        `;

        const [stats, recent] = await Promise.all([
            this.client.query(statsQuery, [teamId]),
            this.client.query(recentQuery, [teamId])
        ]);

        return {
            total: parseInt(stats.rows[0].total_flags),
            enabled: parseInt(stats.rows[0].enabled_flags),
            disabled: parseInt(stats.rows[0].total_flags) - parseInt(stats.rows[0].enabled_flags),
            partialRollout: parseInt(stats.rows[0].partial_rollout_flags),
            targeted: parseInt(stats.rows[0].targeted_flags),
            averageRolloutPercentage: parseFloat(stats.rows[0].avg_rollout_percentage) || 0,
            recentUpdates: parseInt(recent.rows[0].recent_updates)
        };
    }

    /**
     * Search feature flags
     * @param {string} teamId - Team ID
     * @param {string} searchTerm - Search term
     * @param {Object} options - Search options
     * @returns {Promise<Array>} Search results
     */
    async searchFeatureFlags(teamId, searchTerm, options = {}) {
        const { enabledOnly = false, limit = 50 } = options;

        await this.ensureConnection();

        let query = `
            SELECT * FROM team_feature_flags
            WHERE team_id = $1
            AND (
                feature_key ILIKE $2
                OR config::text ILIKE $2
            )
        `;

        const params = [teamId, `%${searchTerm}%`];

        if (enabledOnly) {
            query += ` AND enabled = 1`;
        }

        query += ` ORDER BY feature_key ASC LIMIT ${limit}`;

        const result = await this.client.query(query, params);
        return (result.rows || []).map(flag => ({
            ...flag,
            config: flag.config ? JSON.parse(flag.config) : {},
            target_users: flag.target_users ? JSON.parse(flag.target_users) : []
        }));
    }

    /**
     * Export feature flags
     * @param {string} teamId - Team ID
     * @param {Object} options - Export options
     * @returns {Promise<Object>} Export data
     */
    async exportFeatureFlags(teamId, options = {}) {
        const { format = 'json', enabledOnly = false } = options;

        const flags = await this.getTeamFeatureFlags(teamId, { enabledOnly });

        if (format === 'json') {
            return {
                teamId,
                exportedAt: new Date().toISOString(),
                flags: flags.reduce((acc, flag) => {
                    acc[flag.feature_key] = {
                        enabled: flag.enabled === 1,
                        config: flag.config,
                        rolloutPercentage: flag.rollout_percentage,
                        targetUsers: flag.target_users
                    };
                    return acc;
                }, {})
            };
        }

        if (format === 'csv') {
            const headers = ['Feature Key', 'Enabled', 'Rollout %', 'Config', 'Target Users', 'Created At', 'Updated At'];
            const rows = [headers.join(',')];

            flags.forEach(flag => {
                const row = [
                    flag.feature_key,
                    flag.enabled === 1 ? 'true' : 'false',
                    flag.rollout_percentage,
                    JSON.stringify(flag.config),
                    JSON.stringify(flag.target_users),
                    new Date(flag.created_at * 1000).toISOString(),
                    new Date(flag.updated_at * 1000).toISOString()
                ];
                rows.push(row.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','));
            });

            return rows.join('\n');
        }

        throw new Error(`Unsupported export format: ${format}`);
    }

    /**
     * Import feature flags
     * @param {string} teamId - Team ID
     * @param {Object} data - Import data
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Import results
     */
    async importFeatureFlags(teamId, data, userId) {
        const results = {
            imported: 0,
            errors: [],
            flags: []
        };

        for (const [featureKey, config] of Object.entries(data.flags || {})) {
            try {
                const flag = await this.setFeatureFlag(teamId, featureKey, config, userId);
                results.imported++;
                results.flags.push({ featureKey, success: true, flag });
            } catch (error) {
                results.errors.push({ featureKey, error: error.message });
            }
        }

        return results;
    }

    /**
     * Delete feature flag
     * @param {string} teamId - Team ID
     * @param {string} featureKey - Feature key
     * @returns {Promise<boolean>} Success status
     */
    async deleteFeatureFlag(teamId, featureKey) {
        const flag = await this.getFeatureFlag(teamId, featureKey);
        if (!flag) {
            return false;
        }

        return await this.delete(flag.id, teamId);
    }

    /**
     * Create consistent hash for user-feature combination
     * @param {string} userId - User ID
     * @param {string} featureKey - Feature key
     * @returns {number} Hash value
     */
    hashUserFeature(userId, featureKey) {
        const str = `${userId}:${featureKey}`;
        let hash = 0;
        for (let i = 0; i < str.length; i++) {
            const char = str.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash; // Convert to 32bit integer
        }
        return Math.abs(hash);
    }
}

module.exports = TeamFeatureFlagsRepository;