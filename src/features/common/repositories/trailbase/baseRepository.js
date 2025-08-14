/**
 * Base TrailBase Repository
 * Provides common CRUD operations and team-scoped data access
 */

const TrailBaseClient = require('./trailbaseClient');

class TrailBaseRepository {
    constructor(tableName, trailbaseClient = null) {
        this.tableName = tableName;
        this.client = trailbaseClient || new TrailBaseClient();
        this.teamScoped = true; // Most Glass entities are team-scoped
    }

    /**
     * Ensure database connection
     */
    async ensureConnection() {
        if (!this.client.isConnected) {
            await this.client.connect();
        }
    }

    /**
     * Create a new record
     * @param {Object} data - Record data
     * @param {string} teamId - Team ID (required for team-scoped entities)
     * @param {string} userId - User ID of creator
     * @returns {Promise<Object>} Created record
     */
    async create(data, teamId = null, userId = null) {
        await this.ensureConnection();

        const recordData = {
            id: data.id || require('crypto').randomUUID(),
            ...data,
            created_at: new Date(),
            updated_at: new Date()
        };

        // Add team and user context for scoped entities
        if (this.teamScoped && teamId) {
            recordData.team_id = teamId;
        }
        if (userId) {
            recordData.created_by = userId;
        }

        try {
            return await this.client.insert(this.tableName, recordData);
        } catch (error) {
            console.error(`Failed to create ${this.tableName} record:`, error);
            throw error;
        }
    }

    /**
     * Find record by ID
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for team-scoped access
     * @returns {Promise<Object|null>} Record or null
     */
    async findById(id, teamId = null) {
        await this.ensureConnection();
        
        if (this.teamScoped && !teamId) {
            throw new Error(`Team ID required for ${this.tableName} access`);
        }

        return await this.client.findById(this.tableName, id, this.teamScoped ? teamId : null);
    }

    /**
     * Find multiple records with filtering
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Records array
     */
    async find(options = {}) {
        await this.ensureConnection();
        
        const { teamId, ...otherOptions } = options;
        
        if (this.teamScoped && !teamId) {
            throw new Error(`Team ID required for ${this.tableName} access`);
        }

        return await this.client.find(this.tableName, {
            ...otherOptions,
            teamId: this.teamScoped ? teamId : null
        });
    }

    /**
     * Find all records for a team
     * @param {string} teamId - Team ID
     * @param {Object} options - Additional options
     * @returns {Promise<Array>} Records array
     */
    async findByTeam(teamId, options = {}) {
        if (!this.teamScoped) {
            throw new Error(`${this.tableName} is not team-scoped`);
        }

        return await this.find({
            teamId,
            ...options
        });
    }

    /**
     * Find records by user ID
     * @param {string} userId - User ID
     * @param {string} teamId - Team ID (required for team-scoped entities)
     * @param {Object} options - Additional options
     * @returns {Promise<Array>} Records array
     */
    async findByUser(userId, teamId = null, options = {}) {
        return await this.find({
            where: { created_by: userId },
            teamId: this.teamScoped ? teamId : null,
            ...options
        });
    }

    /**
     * Update record by ID
     * @param {string} id - Record ID
     * @param {Object} data - Update data
     * @param {string} teamId - Team ID for team-scoped updates
     * @param {string} userId - User ID for audit trail
     * @returns {Promise<Object|null>} Updated record
     */
    async update(id, data, teamId = null, userId = null) {
        await this.ensureConnection();
        
        if (this.teamScoped && !teamId) {
            throw new Error(`Team ID required for ${this.tableName} updates`);
        }

        const updateData = {
            ...data,
            updated_at: new Date()
        };

        // Add audit info if provided
        if (userId) {
            updateData.updated_by = userId;
        }

        try {
            return await this.client.update(
                this.tableName, 
                id, 
                updateData, 
                this.teamScoped ? teamId : null
            );
        } catch (error) {
            console.error(`Failed to update ${this.tableName} record ${id}:`, error);
            throw error;
        }
    }

    /**
     * Delete record by ID
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for team-scoped deletes
     * @returns {Promise<boolean>} Success status
     */
    async delete(id, teamId = null) {
        await this.ensureConnection();
        
        if (this.teamScoped && !teamId) {
            throw new Error(`Team ID required for ${this.tableName} deletes`);
        }

        try {
            return await this.client.delete(this.tableName, id, this.teamScoped ? teamId : null);
        } catch (error) {
            console.error(`Failed to delete ${this.tableName} record ${id}:`, error);
            throw error;
        }
    }

    /**
     * Count records with optional filtering
     * @param {Object} where - Where conditions
     * @param {string} teamId - Team ID for team-scoped counts
     * @returns {Promise<number>} Record count
     */
    async count(where = {}, teamId = null) {
        await this.ensureConnection();
        
        if (this.teamScoped && !teamId) {
            throw new Error(`Team ID required for ${this.tableName} count`);
        }

        return await this.client.count(this.tableName, where, this.teamScoped ? teamId : null);
    }

    /**
     * Check if record exists
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for team-scoped checks
     * @returns {Promise<boolean>} Existence status
     */
    async exists(id, teamId = null) {
        const record = await this.findById(id, teamId);
        return record !== null;
    }

    /**
     * Validate user permissions for record access
     * @param {string} recordId - Record ID
     * @param {string} userId - User ID
     * @param {string} teamId - Team ID
     * @param {string} permission - Required permission (read, write, delete)
     * @returns {Promise<boolean>} Permission status
     */
    async validatePermissions(recordId, userId, teamId, permission = 'read') {
        // Basic implementation - can be overridden by specific repositories
        const record = await this.findById(recordId, teamId);
        
        if (!record) {
            return false;
        }

        // Owner always has full permissions
        if (record.created_by === userId) {
            return true;
        }

        // For shared resources, check team membership and permissions
        // This would integrate with the team membership system
        return true; // Placeholder - implement actual permission checking
    }

    /**
     * Paginate results
     * @param {Object} options - Pagination options
     * @returns {Promise<Object>} Paginated results
     */
    async paginate(options = {}) {
        const {
            page = 1,
            pageSize = 20,
            teamId,
            where = {},
            orderBy = 'created_at DESC'
        } = options;

        const offset = (page - 1) * pageSize;
        
        const [records, totalCount] = await Promise.all([
            this.find({
                teamId,
                where,
                orderBy,
                limit: pageSize,
                offset
            }),
            this.count(where, teamId)
        ]);

        const totalPages = Math.ceil(totalCount / pageSize);

        return {
            data: records,
            pagination: {
                page,
                pageSize,
                totalCount,
                totalPages,
                hasNext: page < totalPages,
                hasPrev: page > 1
            }
        };
    }

    /**
     * Bulk insert records
     * @param {Array} records - Array of record data
     * @param {string} teamId - Team ID for team-scoped entities
     * @param {string} userId - User ID of creator
     * @returns {Promise<Array>} Created records
     */
    async bulkCreate(records, teamId = null, userId = null) {
        await this.ensureConnection();

        return await this.client.transaction(async (query) => {
            const results = [];
            
            for (const data of records) {
                const recordData = {
                    id: data.id || require('crypto').randomUUID(),
                    ...data,
                    created_at: new Date(),
                    updated_at: new Date()
                };

                if (this.teamScoped && teamId) {
                    recordData.team_id = teamId;
                }
                if (userId) {
                    recordData.created_by = userId;
                }

                const keys = Object.keys(recordData);
                const values = Object.values(recordData);
                const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');

                const result = await query(
                    `INSERT INTO ${this.tableName} (${keys.join(', ')}) 
                     VALUES (${placeholders}) 
                     RETURNING *`,
                    values
                );

                results.push(result.rows[0]);
            }

            return results;
        });
    }

    /**
     * Soft delete (mark as deleted instead of removing)
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for team-scoped soft deletes
     * @param {string} userId - User ID for audit trail
     * @returns {Promise<Object|null>} Updated record
     */
    async softDelete(id, teamId = null, userId = null) {
        return await this.update(id, {
            is_deleted: true,
            deleted_at: new Date(),
            deleted_by: userId
        }, teamId, userId);
    }

    /**
     * Restore soft deleted record
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for team-scoped restores
     * @param {string} userId - User ID for audit trail
     * @returns {Promise<Object|null>} Restored record
     */
    async restore(id, teamId = null, userId = null) {
        return await this.update(id, {
            is_deleted: false,
            deleted_at: null,
            deleted_by: null,
            restored_by: userId,
            restored_at: new Date()
        }, teamId, userId);
    }

    /**
     * Get repository statistics
     * @param {string} teamId - Team ID for team-scoped stats
     * @returns {Promise<Object>} Statistics
     */
    async getStats(teamId = null) {
        await this.ensureConnection();

        const totalCount = await this.count({}, teamId);
        
        // Get records created in last 24 hours
        const recentResult = await this.client.query(
            `SELECT COUNT(*) as count FROM ${this.tableName} 
             WHERE created_at >= NOW() - INTERVAL '24 hours'
             ${this.teamScoped && teamId ? 'AND team_id = $1' : ''}`,
            this.teamScoped && teamId ? [teamId] : []
        );

        return {
            totalCount,
            recentCount: parseInt(recentResult.rows[0].count),
            tableName: this.tableName,
            teamScoped: this.teamScoped
        };
    }
}

module.exports = TrailBaseRepository;