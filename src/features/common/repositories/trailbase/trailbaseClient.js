/**
 * TrailBase Database Client
 * Provides connection management, query execution, and transaction support
 */

const { Pool } = require('pg');
const crypto = require('crypto');

class TrailBaseClient {
    constructor(config = {}) {
        this.config = {
            host: process.env.TRAILBASE_HOST || 'localhost',
            port: process.env.TRAILBASE_PORT || 5432,
            database: process.env.TRAILBASE_DATABASE || 'glass',
            user: process.env.TRAILBASE_USER || 'glass_user',
            password: process.env.TRAILBASE_PASSWORD,
            ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
            // Connection pool settings
            max: 20, // Maximum number of clients in pool
            idleTimeoutMillis: 30000, // How long a client is allowed to remain idle
            connectionTimeoutMillis: 2000, // Return an error if connection takes longer than this
            ...config
        };

        this.pool = null;
        this.isConnected = false;
        this.queryCount = 0;
        this.transactionCount = 0;
    }

    /**
     * Initialize database connection pool
     */
    async connect() {
        if (this.isConnected) {
            return;
        }

        try {
            this.pool = new Pool(this.config);
            
            // Test connection
            const client = await this.pool.connect();
            await client.query('SELECT NOW()');
            client.release();
            
            this.isConnected = true;
            console.log('TrailBase connection established successfully');
        } catch (error) {
            console.error('Failed to connect to TrailBase:', error);
            throw new Error(`TrailBase connection failed: ${error.message}`);
        }
    }

    /**
     * Execute a SQL query with parameters
     * @param {string} text - SQL query text
     * @param {Array} params - Query parameters
     * @returns {Promise<Object>} Query result
     */
    async query(text, params = []) {
        if (!this.isConnected) {
            await this.connect();
        }

        const start = Date.now();
        this.queryCount++;

        try {
            const result = await this.pool.query(text, params);
            const duration = Date.now() - start;
            
            // Log slow queries (>100ms)
            if (duration > 100) {
                console.warn(`Slow query detected (${duration}ms):`, {
                    query: text.substring(0, 100),
                    params: params.length,
                    rows: result.rowCount
                });
            }

            return result;
        } catch (error) {
            console.error('Query execution failed:', {
                query: text.substring(0, 100),
                error: error.message,
                params: params.length
            });
            throw error;
        }
    }

    /**
     * Execute a transaction with automatic rollback on error
     * @param {Function} callback - Transaction callback function
     * @returns {Promise<*>} Transaction result
     */
    async transaction(callback) {
        if (!this.isConnected) {
            await this.connect();
        }

        const client = await this.pool.connect();
        this.transactionCount++;

        try {
            await client.query('BEGIN');
            
            // Create a transaction-scoped query method
            const transactionQuery = (text, params) => client.query(text, params);
            
            const result = await callback(transactionQuery, client);
            
            await client.query('COMMIT');
            return result;
        } catch (error) {
            await client.query('ROLLBACK');
            console.error('Transaction rolled back due to error:', error.message);
            throw error;
        } finally {
            client.release();
        }
    }

    /**
     * Get a single record by ID
     * @param {string} table - Table name
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for team-scoped queries
     * @returns {Promise<Object|null>} Record or null
     */
    async findById(table, id, teamId = null) {
        const teamClause = teamId ? 'AND team_id = $2' : '';
        const params = teamId ? [id, teamId] : [id];
        
        const result = await this.query(
            `SELECT * FROM ${table} WHERE id = $1 ${teamClause} LIMIT 1`,
            params
        );
        
        return result.rows[0] || null;
    }

    /**
     * Insert a new record
     * @param {string} table - Table name
     * @param {Object} data - Record data
     * @returns {Promise<Object>} Inserted record
     */
    async insert(table, data) {
        const keys = Object.keys(data);
        const values = Object.values(data);
        const placeholders = keys.map((_, i) => `$${i + 1}`).join(', ');
        
        const result = await this.query(
            `INSERT INTO ${table} (${keys.join(', ')}) 
             VALUES (${placeholders}) 
             RETURNING *`,
            values
        );
        
        return result.rows[0];
    }

    /**
     * Update a record by ID
     * @param {string} table - Table name
     * @param {string} id - Record ID
     * @param {Object} data - Update data
     * @param {string} teamId - Team ID for team-scoped updates
     * @returns {Promise<Object|null>} Updated record
     */
    async update(table, id, data, teamId = null) {
        const keys = Object.keys(data);
        const values = Object.values(data);
        
        const setClause = keys.map((key, i) => `${key} = $${i + 2}`).join(', ');
        const teamClause = teamId ? `AND team_id = $${keys.length + 2}` : '';
        
        const params = [id, ...values];
        if (teamId) params.push(teamId);
        
        const result = await this.query(
            `UPDATE ${table} 
             SET ${setClause}, updated_at = NOW() 
             WHERE id = $1 ${teamClause} 
             RETURNING *`,
            params
        );
        
        return result.rows[0] || null;
    }

    /**
     * Delete a record by ID
     * @param {string} table - Table name
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for team-scoped deletes
     * @returns {Promise<boolean>} Success status
     */
    async delete(table, id, teamId = null) {
        const teamClause = teamId ? 'AND team_id = $2' : '';
        const params = teamId ? [id, teamId] : [id];
        
        const result = await this.query(
            `DELETE FROM ${table} WHERE id = $1 ${teamClause}`,
            params
        );
        
        return result.rowCount > 0;
    }

    /**
     * Find records with optional filtering and pagination
     * @param {string} table - Table name
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Records array
     */
    async find(table, options = {}) {
        const {
            where = {},
            teamId,
            orderBy = 'created_at DESC',
            limit = 50,
            offset = 0,
            select = '*'
        } = options;

        let whereClause = '';
        let params = [];
        let paramIndex = 1;

        // Add team scoping
        if (teamId) {
            whereClause = 'WHERE team_id = $1';
            params.push(teamId);
            paramIndex = 2;
        }

        // Add additional where conditions
        const whereConditions = Object.entries(where).map(([key, value]) => {
            if (Array.isArray(value)) {
                const placeholders = value.map(() => `$${paramIndex++}`).join(', ');
                params.push(...value);
                return `${key} IN (${placeholders})`;
            } else {
                params.push(value);
                return `${key} = $${paramIndex++}`;
            }
        });

        if (whereConditions.length > 0) {
            whereClause = whereClause ? 
                `${whereClause} AND ${whereConditions.join(' AND ')}` :
                `WHERE ${whereConditions.join(' AND ')}`;
        }

        const result = await this.query(
            `SELECT ${select} FROM ${table} 
             ${whereClause} 
             ORDER BY ${orderBy} 
             LIMIT ${limit} OFFSET ${offset}`,
            params
        );

        return result.rows;
    }

    /**
     * Count records with optional filtering
     * @param {string} table - Table name
     * @param {Object} where - Where conditions
     * @param {string} teamId - Team ID for team-scoped counts
     * @returns {Promise<number>} Record count
     */
    async count(table, where = {}, teamId = null) {
        let whereClause = '';
        let params = [];
        let paramIndex = 1;

        if (teamId) {
            whereClause = 'WHERE team_id = $1';
            params.push(teamId);
            paramIndex = 2;
        }

        const whereConditions = Object.entries(where).map(([key, value]) => {
            params.push(value);
            return `${key} = $${paramIndex++}`;
        });

        if (whereConditions.length > 0) {
            whereClause = whereClause ? 
                `${whereClause} AND ${whereConditions.join(' AND ')}` :
                `WHERE ${whereConditions.join(' AND ')}`;
        }

        const result = await this.query(
            `SELECT COUNT(*) as count FROM ${table} ${whereClause}`,
            params
        );

        return parseInt(result.rows[0].count);
    }

    /**
     * Execute full-text search
     * @param {string} table - Table name
     * @param {string} searchColumn - Column to search (tsvector)
     * @param {string} query - Search query
     * @param {Object} options - Additional options
     * @returns {Promise<Array>} Search results
     */
    async search(table, searchColumn, query, options = {}) {
        const { teamId, limit = 20, offset = 0 } = options;
        
        let whereClause = `WHERE ${searchColumn} @@ to_tsquery('english', $1)`;
        let params = [query];
        
        if (teamId) {
            whereClause += ' AND team_id = $2';
            params.push(teamId);
        }

        const result = await this.query(
            `SELECT *, ts_rank(${searchColumn}, to_tsquery('english', $1)) as rank
             FROM ${table} 
             ${whereClause}
             ORDER BY rank DESC, created_at DESC
             LIMIT ${limit} OFFSET ${offset}`,
            params
        );

        return result.rows;
    }

    /**
     * Get connection pool stats
     * @returns {Object} Pool statistics
     */
    getStats() {
        return {
            totalCount: this.pool?.totalCount || 0,
            idleCount: this.pool?.idleCount || 0,
            waitingCount: this.pool?.waitingCount || 0,
            queryCount: this.queryCount,
            transactionCount: this.transactionCount,
            isConnected: this.isConnected
        };
    }

    /**
     * Close all connections
     */
    async close() {
        if (this.pool) {
            await this.pool.end();
            this.isConnected = false;
            console.log('TrailBase connection pool closed');
        }
    }

    /**
     * Health check for monitoring
     * @returns {Promise<Object>} Health status
     */
    async healthCheck() {
        try {
            const start = Date.now();
            const result = await this.query('SELECT NOW() as timestamp, version() as version');
            const responseTime = Date.now() - start;
            
            return {
                status: 'healthy',
                responseTime,
                timestamp: result.rows[0].timestamp,
                version: result.rows[0].version,
                stats: this.getStats()
            };
        } catch (error) {
            return {
                status: 'unhealthy',
                error: error.message,
                stats: this.getStats()
            };
        }
    }
}

module.exports = TrailBaseClient;