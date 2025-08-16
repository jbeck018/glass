/**
 * Database Configuration Manager
 * Centralized configuration and client management for PGLite optimization
 */

const OptimizedPGLiteClient = require('./pgliteClientOptimized');
const SimplePGLiteClient = require('./pgliteClientSimple');
const path = require('path');
const fs = require('fs');

/**
 * Database Configuration Manager
 * Manages database client selection and configuration for optimal performance
 */
class DatabaseConfigManager {
    constructor() {
        this.clients = new Map();
        this.defaultClient = null;
        this.config = this.loadConfiguration();
        this.initializeClients();
    }

    /**
     * Load database configuration from environment and defaults
     * @returns {Object} Database configuration
     */
    loadConfiguration() {
        return {
            // Primary database provider
            provider: process.env.MINDSTREAM_DB_PROVIDER || 'pglite',
            
            // Use optimized client by default
            useOptimizedClient: process.env.MINDSTREAM_USE_OPTIMIZED_PGLITE !== 'false',
            
            // Fallback to SQLite if needed
            useSQLiteFallback: process.env.USE_SQLITE === 'true',
            
            // Organization configuration
            defaultOrganizationId: process.env.MINDSTREAM_ORG_ID || 'default',
            
            // Performance settings
            enablePerformanceMonitoring: process.env.MINDSTREAM_PERF_MONITORING !== 'false',
            enableQueryLogging: process.env.MINDSTREAM_QUERY_LOGGING === 'true',
            
            // Migration settings
            autoMigration: process.env.MINDSTREAM_AUTO_MIGRATION !== 'false',
            migrationBatchSize: parseInt(process.env.MINDSTREAM_MIGRATION_BATCH_SIZE) || 100,
            
            // Cache settings
            enableConnectionPooling: process.env.MINDSTREAM_CONNECTION_POOLING !== 'false',
            maxConnections: parseInt(process.env.MINDSTREAM_MAX_CONNECTIONS) || 5,
            
            // Directory settings
            dataDirectory: process.env.MINDSTREAM_DATA_DIR || path.join(process.cwd(), 'data', 'pglite')
        };
    }

    /**
     * Initialize database clients based on configuration
     */
    initializeClients() {
        try {
            // Initialize optimized PGLite client (primary)
            if (this.config.useOptimizedClient) {
                const optimizedClient = new OptimizedPGLiteClient();
                this.clients.set('optimized', optimizedClient);
                this.defaultClient = optimizedClient;
                console.log('[DatabaseConfigManager] Initialized optimized PGLite client');
            }
            
            // Initialize simple PGLite client (fallback)
            const simpleClient = new SimplePGLiteClient();
            this.clients.set('simple', simpleClient);
            
            if (!this.defaultClient) {
                this.defaultClient = simpleClient;
                console.log('[DatabaseConfigManager] Using simple PGLite client as default');
            }
            
            console.log('[DatabaseConfigManager] Database clients initialized successfully');
            
        } catch (error) {
            console.error('[DatabaseConfigManager] Failed to initialize clients:', error);
            throw error;
        }
    }

    /**
     * Get the optimal database client based on configuration
     * @param {string} clientType - Specific client type ('optimized', 'simple', 'auto')
     * @returns {Object} Database client instance
     */
    getClient(clientType = 'auto') {
        if (clientType === 'auto') {
            return this.defaultClient;
        }
        
        if (this.clients.has(clientType)) {
            return this.clients.get(clientType);
        }
        
        console.warn(`[DatabaseConfigManager] Client type '${clientType}' not found, using default`);
        return this.defaultClient;
    }

    /**
     * Get database connection for organization with optimal client
     * @param {string} organizationId - Organization identifier
     * @param {string} clientType - Client type preference
     * @returns {Promise<Object>} Database connection
     */
    async getConnection(organizationId = null, clientType = 'auto') {
        const orgId = organizationId || this.config.defaultOrganizationId;
        const client = this.getClient(clientType);
        
        try {
            return await client.getDb(orgId);
        } catch (error) {
            console.error(`[DatabaseConfigManager] Failed to get connection for ${orgId}:`, error);
            
            // Fallback to simple client if optimized fails
            if (clientType === 'auto' && this.clients.has('simple')) {
                console.log('[DatabaseConfigManager] Falling back to simple client');
                const simpleClient = this.clients.get('simple');
                return await simpleClient.getDb(orgId);
            }
            
            throw error;
        }
    }

    /**
     * Execute query with optimal client and error handling
     * @param {string} sql - SQL query
     * @param {Array} params - Query parameters
     * @param {string} organizationId - Organization ID
     * @param {Object} options - Query options
     * @returns {Promise<Object>} Query result
     */
    async executeQuery(sql, params = [], organizationId = null, options = {}) {
        const startTime = Date.now();
        const orgId = organizationId || this.config.defaultOrganizationId;
        const client = this.getClient(options.clientType || 'auto');
        
        try {
            const result = await client.runQuery(orgId, sql, params);
            
            const duration = Date.now() - startTime;
            
            if (this.config.enableQueryLogging) {
                console.log(`[DatabaseConfigManager] Query executed in ${duration}ms: ${sql.substring(0, 100)}...`);
            }
            
            if (this.config.enablePerformanceMonitoring && duration > 1000) {
                console.warn(`[DatabaseConfigManager] Slow query detected (${duration}ms): ${sql.substring(0, 100)}...`);
            }
            
            return result;
            
        } catch (error) {
            const duration = Date.now() - startTime;
            console.error(`[DatabaseConfigManager] Query failed after ${duration}ms:`, error.message);
            throw error;
        }
    }

    /**
     * Execute transaction with optimal client
     * @param {Function} callback - Transaction callback
     * @param {string} organizationId - Organization ID
     * @param {Object} options - Transaction options
     * @returns {Promise<*>} Transaction result
     */
    async executeTransaction(callback, organizationId = null, options = {}) {
        const orgId = organizationId || this.config.defaultOrganizationId;
        const client = this.getClient(options.clientType || 'auto');
        
        // Use optimized transaction if available
        if (client.transaction) {
            return await client.transaction(orgId, callback, options.maxRetries || 3);
        }
        
        // Fallback to basic transaction
        const connection = await this.getConnection(orgId, options.clientType);
        
        try {
            await connection.query('BEGIN');
            const result = await callback(connection);
            await connection.query('COMMIT');
            return result;
        } catch (error) {
            await connection.query('ROLLBACK');
            throw error;
        }
    }

    /**
     * Get comprehensive database status and performance metrics
     * @returns {Promise<Object>} Database status information
     */
    async getDatabaseStatus() {
        const status = {
            configuration: this.config,
            clients: {
                available: Array.from(this.clients.keys()),
                default: this.defaultClient ? 'optimized' : 'simple'
            },
            tenants: [],
            performance: {},
            errors: []
        };
        
        try {
            // Get tenant information
            for (const [clientType, client] of this.clients) {
                try {
                    const tenants = client.listTenants();
                    status.tenants = [...new Set([...status.tenants, ...tenants])];
                    
                    // Get performance stats if available
                    if (client.getPerformanceStats) {
                        for (const tenant of tenants) {
                            try {
                                const perfStats = await client.getPerformanceStats(tenant);
                                status.performance[`${clientType}_${tenant}`] = perfStats;
                            } catch (error) {
                                status.errors.push(`Performance stats failed for ${clientType}/${tenant}: ${error.message}`);
                            }
                        }
                    }
                } catch (error) {
                    status.errors.push(`Client ${clientType} status check failed: ${error.message}`);
                }
            }
            
        } catch (error) {
            status.errors.push(`Status check failed: ${error.message}`);
        }
        
        return status;
    }

    /**
     * Optimize database performance across all tenants
     * @returns {Promise<Object>} Optimization results
     */
    async optimizePerformance() {
        const results = {
            analyzed: [],
            optimized: [],
            errors: []
        };
        
        try {
            const tenants = this.defaultClient.listTenants();
            
            for (const tenant of tenants) {
                try {
                    const connection = await this.getConnection(tenant);
                    
                    // Run ANALYZE for better query planning
                    await connection.query('ANALYZE');
                    results.analyzed.push(tenant);
                    
                    // Run VACUUM if supported
                    try {
                        await connection.query('VACUUM');
                        results.optimized.push(tenant);
                    } catch (vacuumError) {
                        // VACUUM might not be supported in all configurations
                        console.log(`VACUUM not supported for ${tenant}:`, vacuumError.message);
                    }
                    
                } catch (error) {
                    results.errors.push(`Optimization failed for ${tenant}: ${error.message}`);
                }
            }
            
        } catch (error) {
            results.errors.push(`Performance optimization failed: ${error.message}`);
        }
        
        return results;
    }

    /**
     * Check migration status and trigger if needed
     * @returns {Promise<Object>} Migration status
     */
    async checkMigrationStatus() {
        if (!this.config.autoMigration) {
            return { autoMigration: false, status: 'disabled' };
        }
        
        try {
            // Check if SQLite databases exist that need migration
            const sqliteDataDir = path.join(process.cwd(), 'data');
            const sqliteDatabases = [];
            
            if (fs.existsSync(sqliteDataDir)) {
                const files = fs.readdirSync(sqliteDataDir);
                for (const file of files) {
                    if (file.endsWith('.db') && !file.includes('backup')) {
                        sqliteDatabases.push(file);
                    }
                }
            }
            
            // Check PGLite tenants
            const pgliteTenants = this.defaultClient.listTenants();
            
            return {
                autoMigration: true,
                sqliteDatabases: sqliteDatabases.length,
                pgliteTenants: pgliteTenants.length,
                migrationNeeded: sqliteDatabases.length > 0 && pgliteTenants.length === 0,
                status: 'ready'
            };
            
        } catch (error) {
            return {
                autoMigration: true,
                status: 'error',
                error: error.message
            };
        }
    }

    /**
     * Get configuration value with fallback
     * @param {string} key - Configuration key
     * @param {*} fallback - Fallback value
     * @returns {*} Configuration value
     */
    getConfig(key, fallback = null) {
        return this.config[key] !== undefined ? this.config[key] : fallback;
    }

    /**
     * Update configuration at runtime
     * @param {Object} updates - Configuration updates
     */
    updateConfig(updates) {
        this.config = { ...this.config, ...updates };
        console.log('[DatabaseConfigManager] Configuration updated:', Object.keys(updates));
    }

    /**
     * Close all database connections and cleanup
     */
    async shutdown() {
        console.log('[DatabaseConfigManager] Shutting down database connections...');
        
        const shutdownPromises = [];
        
        for (const [clientType, client] of this.clients) {
            try {
                if (client.closeAllConnections) {
                    shutdownPromises.push(client.closeAllConnections());
                }
            } catch (error) {
                console.error(`Failed to shutdown ${clientType} client:`, error);
            }
        }
        
        await Promise.all(shutdownPromises);
        this.clients.clear();
        this.defaultClient = null;
        
        console.log('[DatabaseConfigManager] Shutdown completed');
    }
}

// Create singleton instance
const databaseConfigManager = new DatabaseConfigManager();

module.exports = databaseConfigManager;
module.exports.DatabaseConfigManager = DatabaseConfigManager;
