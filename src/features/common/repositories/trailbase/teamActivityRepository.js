/**
 * Team Activity Repository
 * Handles team activity logging and audit trails with TrailBase
 */

const TrailBaseRepository = require('./baseRepository');

class TeamActivityRepository extends TrailBaseRepository {
    constructor(trailbaseClient = null) {
        super('team_activity_logs', trailbaseClient);
    }

    /**
     * Log team activity
     * @param {Object} activityData - Activity data
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Created activity log
     */
    async logActivity(activityData, teamId, userId) {
        const {
            action,
            resourceType = null,
            resourceId = null,
            metadata = {},
            ipAddress = null,
            userAgent = null,
            sessionId = null
        } = activityData;

        return await this.create({
            action,
            resource_type: resourceType,
            resource_id: resourceId,
            metadata: JSON.stringify(metadata),
            ip_address: ipAddress,
            user_agent: userAgent,
            session_id: sessionId,
            created_at: Math.floor(Date.now() / 1000)
        }, teamId, userId);
    }

    /**
     * Get recent activities for team
     * @param {string} teamId - Team ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Activity logs
     */
    async getRecentActivities(teamId, options = {}) {
        const {
            limit = 50,
            offset = 0,
            hours = 24,
            actions = null,
            userId = null,
            includeUser = true
        } = options;

        await this.ensureConnection();

        let query = `
            SELECT 
                tal.*
                ${includeUser ? ', u.display_name, u.email' : ''}
            FROM team_activity_logs tal
            ${includeUser ? 'LEFT JOIN users u ON tal.user_id = u.uid' : ''}
            WHERE tal.team_id = $1
            AND tal.created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${hours} hours')
        `;

        const params = [teamId];

        if (actions && actions.length > 0) {
            query += ` AND tal.action = ANY($${params.length + 1})`;
            params.push(actions);
        }

        if (userId) {
            query += ` AND tal.user_id = $${params.length + 1}`;
            params.push(userId);
        }

        query += ` ORDER BY tal.created_at DESC LIMIT ${limit} OFFSET ${offset}`;

        const result = await this.client.query(query, params);
        return (result.rows || []).map(row => ({
            ...row,
            metadata: row.metadata ? JSON.parse(row.metadata) : {}
        }));
    }

    /**
     * Get activity summary by action type
     * @param {string} teamId - Team ID
     * @param {Object} options - Query options
     * @returns {Promise<Object>} Activity summary
     */
    async getActivitySummary(teamId, options = {}) {
        const { hours = 24, days = null } = options;
        
        await this.ensureConnection();

        const timeCondition = days 
            ? `tal.created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${days} days')`
            : `tal.created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${hours} hours')`;

        const query = `
            SELECT 
                action,
                COUNT(*) as count,
                COUNT(DISTINCT user_id) as unique_users,
                MIN(created_at) as first_occurrence,
                MAX(created_at) as last_occurrence
            FROM team_activity_logs tal
            WHERE team_id = $1 AND ${timeCondition}
            GROUP BY action
            ORDER BY count DESC
        `;

        const result = await this.client.query(query, [teamId]);
        return result.rows || [];
    }

    /**
     * Get user activity in team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} User activities
     */
    async getUserActivity(teamId, userId, options = {}) {
        const { limit = 100, days = 7, actions = null } = options;

        let query = `
            SELECT * FROM team_activity_logs 
            WHERE team_id = $1 AND user_id = $2
            AND created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${days} days')
        `;

        const params = [teamId, userId];

        if (actions && actions.length > 0) {
            query += ` AND action = ANY($${params.length + 1})`;
            params.push(actions);
        }

        query += ` ORDER BY created_at DESC LIMIT ${limit}`;

        const result = await this.client.query(query, params);
        return (result.rows || []).map(row => ({
            ...row,
            metadata: row.metadata ? JSON.parse(row.metadata) : {}
        }));
    }

    /**
     * Get resource activity
     * @param {string} teamId - Team ID
     * @param {string} resourceType - Resource type
     * @param {string} resourceId - Resource ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Resource activities
     */
    async getResourceActivity(teamId, resourceType, resourceId, options = {}) {
        const { limit = 50, includeUser = true } = options;

        await this.ensureConnection();

        let query = `
            SELECT 
                tal.*
                ${includeUser ? ', u.display_name, u.email' : ''}
            FROM team_activity_logs tal
            ${includeUser ? 'LEFT JOIN users u ON tal.user_id = u.uid' : ''}
            WHERE tal.team_id = $1 
            AND tal.resource_type = $2 
            AND tal.resource_id = $3
            ORDER BY tal.created_at DESC
            LIMIT ${limit}
        `;

        const result = await this.client.query(query, [teamId, resourceType, resourceId]);
        return (result.rows || []).map(row => ({
            ...row,
            metadata: row.metadata ? JSON.parse(row.metadata) : {}
        }));
    }

    /**
     * Search activities
     * @param {string} teamId - Team ID
     * @param {string} searchTerm - Search term
     * @param {Object} options - Search options
     * @returns {Promise<Array>} Search results
     */
    async searchActivities(teamId, searchTerm, options = {}) {
        const { limit = 50, actions = null, resourceTypes = null } = options;

        await this.ensureConnection();

        let query = `
            SELECT tal.*, u.display_name, u.email
            FROM team_activity_logs tal
            LEFT JOIN users u ON tal.user_id = u.uid
            WHERE tal.team_id = $1
            AND (
                tal.action ILIKE $2
                OR tal.metadata::text ILIKE $2
                OR u.display_name ILIKE $2
                OR u.email ILIKE $2
            )
        `;

        const params = [teamId, `%${searchTerm}%`];

        if (actions && actions.length > 0) {
            query += ` AND tal.action = ANY($${params.length + 1})`;
            params.push(actions);
        }

        if (resourceTypes && resourceTypes.length > 0) {
            query += ` AND tal.resource_type = ANY($${params.length + 1})`;
            params.push(resourceTypes);
        }

        query += ` ORDER BY tal.created_at DESC LIMIT ${limit}`;

        const result = await this.client.query(query, params);
        return (result.rows || []).map(row => ({
            ...row,
            metadata: row.metadata ? JSON.parse(row.metadata) : {}
        }));
    }

    /**
     * Get activity timeline
     * @param {string} teamId - Team ID
     * @param {Object} options - Timeline options
     * @returns {Promise<Array>} Activity timeline
     */
    async getActivityTimeline(teamId, options = {}) {
        const { 
            startDate = null, 
            endDate = null, 
            groupBy = 'hour',
            actions = null 
        } = options;

        await this.ensureConnection();

        let timeFormat, timeCondition = '';
        switch (groupBy) {
            case 'hour':
                timeFormat = "date_trunc('hour', to_timestamp(created_at))";
                break;
            case 'day':
                timeFormat = "date_trunc('day', to_timestamp(created_at))";
                break;
            case 'week':
                timeFormat = "date_trunc('week', to_timestamp(created_at))";
                break;
            default:
                timeFormat = "date_trunc('hour', to_timestamp(created_at))";
        }

        if (startDate && endDate) {
            timeCondition = `AND created_at >= EXTRACT(EPOCH FROM '${startDate}'::timestamp) 
                           AND created_at <= EXTRACT(EPOCH FROM '${endDate}'::timestamp)`;
        } else {
            // Default to last 7 days
            timeCondition = `AND created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days')`;
        }

        let query = `
            SELECT 
                ${timeFormat} as time_bucket,
                action,
                COUNT(*) as count
            FROM team_activity_logs
            WHERE team_id = $1 ${timeCondition}
        `;

        const params = [teamId];

        if (actions && actions.length > 0) {
            query += ` AND action = ANY($${params.length + 1})`;
            params.push(actions);
        }

        query += ` 
            GROUP BY time_bucket, action
            ORDER BY time_bucket DESC, count DESC
        `;

        const result = await this.client.query(query, params);
        return result.rows || [];
    }

    /**
     * Clean old activities (data retention)
     * @param {string} teamId - Team ID
     * @param {number} retentionDays - Days to retain
     * @returns {Promise<number>} Number of deleted records
     */
    async cleanOldActivities(teamId, retentionDays = 90) {
        await this.ensureConnection();

        const query = `
            DELETE FROM team_activity_logs 
            WHERE team_id = $1 
            AND created_at < EXTRACT(EPOCH FROM NOW() - INTERVAL '${retentionDays} days')
        `;

        const result = await this.client.query(query, [teamId]);
        return result.rowCount || 0;
    }

    /**
     * Export activities to CSV format
     * @param {string} teamId - Team ID
     * @param {Object} options - Export options
     * @returns {Promise<string>} CSV data
     */
    async exportActivities(teamId, options = {}) {
        const { 
            startDate = null, 
            endDate = null,
            actions = null,
            includeMetadata = false 
        } = options;

        const activities = await this.find({
            teamId,
            where: {
                ...(startDate && { created_at: { '>=': Math.floor(new Date(startDate).getTime() / 1000) } }),
                ...(endDate && { created_at: { '<=': Math.floor(new Date(endDate).getTime() / 1000) } }),
                ...(actions && { action: { 'in': actions } })
            },
            orderBy: 'created_at DESC',
            limit: 10000 // Reasonable export limit
        });

        // Convert to CSV
        const headers = [
            'ID', 'Team ID', 'User ID', 'Action', 'Resource Type', 'Resource ID',
            'IP Address', 'User Agent', 'Created At', 'Session ID'
        ];

        if (includeMetadata) {
            headers.push('Metadata');
        }

        const csvRows = [headers.join(',')];

        for (const activity of activities) {
            const row = [
                activity.id,
                activity.team_id,
                activity.user_id,
                activity.action,
                activity.resource_type || '',
                activity.resource_id || '',
                activity.ip_address || '',
                activity.user_agent || '',
                new Date(activity.created_at * 1000).toISOString(),
                activity.session_id || ''
            ];

            if (includeMetadata) {
                row.push(activity.metadata || '{}');
            }

            csvRows.push(row.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','));
        }

        return csvRows.join('\n');
    }
}

module.exports = TeamActivityRepository;