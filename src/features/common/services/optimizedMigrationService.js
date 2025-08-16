/**
 * Optimized Database Migration Service
 * Handles high-performance migration from SQLite to optimized PGLite
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const OptimizedPGLiteClient = require('./pgliteClientOptimized');

/**
 * Optimized Database Migration Service
 * Orchestrates high-performance migration from SQLite to PGLite
 */
class OptimizedMigrationService {
    constructor() {
        this.pgliteClient = new OptimizedPGLiteClient();
        this.sqliteDataDir = path.join(process.cwd(), 'data');
        this.migrationLogPath = path.join(process.cwd(), 'data', 'migration.log');
        this.migrationCompleted = new Set();
        this.performanceMetrics = new Map();
    }

    /**
     * Log migration activity with performance tracking
     * @param {string} message - Log message
     * @param {string} level - Log level (info, warn, error)
     * @param {Object} metrics - Performance metrics
     */
    log(message, level = 'info', metrics = null) {
        const timestamp = new Date().toISOString();
        let logEntry = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
        
        if (metrics) {
            logEntry += ` | Duration: ${metrics.duration}ms | Records: ${metrics.records || 0}`;
        }
        
        logEntry += '\n';
        
        console.log(logEntry.trim());
        
        try {
            fs.appendFileSync(this.migrationLogPath, logEntry);
        } catch (error) {
            console.error('Failed to write to migration log:', error);
        }
    }

    /**
     * Find all SQLite databases with size information
     * @returns {Array<{orgId: string, path: string, size: number}>} SQLite database files
     */
    findSQLiteDatabases() {
        const databases = [];
        
        if (!fs.existsSync(this.sqliteDataDir)) {
            return databases;
        }
        
        const files = fs.readdirSync(this.sqliteDataDir);
        
        for (const file of files) {
            if (file.startsWith('glass_org_') && file.endsWith('.db')) {
                const orgId = file.replace('glass_org_', '').replace('.db', '');
                const dbPath = path.join(this.sqliteDataDir, file);
                const stats = fs.statSync(dbPath);
                databases.push({ orgId, path: dbPath, size: stats.size });
            }
        }
        
        // Also check for main database
        const mainDbPath = path.join(this.sqliteDataDir, 'glass.db');
        if (fs.existsSync(mainDbPath)) {
            const stats = fs.statSync(mainDbPath);
            databases.push({ orgId: 'default', path: mainDbPath, size: stats.size });
        }
        
        // Sort by size (largest first) for optimal migration ordering
        databases.sort((a, b) => b.size - a.size);
        
        return databases;
    }

    /**
     * Extract data from SQLite database with performance monitoring
     * @param {string} dbPath - Path to SQLite database
     * @returns {Promise<Object>} Extracted data organized by table
     */
    async extractSQLiteData(dbPath) {
        const startTime = Date.now();
        
        return new Promise((resolve, reject) => {
            let db = null;
            
            try {
                db = new Database(dbPath, { readonly: true });
                const data = {};
                let totalRecords = 0;
                
                // Get all tables
                const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
                    .all()
                    .map(row => row.name);
                
                this.log(`Found ${tables.length} tables in ${dbPath}`);
                
                // Extract data from each table with progress tracking
                for (const tableName of tables) {
                    try {
                        const tableStartTime = Date.now();
                        const rows = db.prepare(`SELECT * FROM ${tableName}`).all();
                        data[tableName] = rows;
                        totalRecords += rows.length;
                        
                        const tableDuration = Date.now() - tableStartTime;
                        this.log(
                            `Extracted ${rows.length} records from ${tableName}`,
                            'info',
                            { duration: tableDuration, records: rows.length }
                        );
                    } catch (error) {
                        this.log(`Failed to extract data from ${tableName}: ${error.message}`, 'warn');
                        data[tableName] = [];
                    }
                }
                
                const totalDuration = Date.now() - startTime;
                this.log(
                    `SQLite extraction completed for ${dbPath}`,
                    'info',
                    { duration: totalDuration, records: totalRecords }
                );
                
                resolve(data);
                
            } catch (error) {
                reject(new Error(`Failed to extract data from ${dbPath}: ${error.message}`));
            } finally {
                if (db) {
                    try {
                        db.close();
                    } catch (closeError) {
                        this.log(`Failed to close SQLite database: ${closeError.message}`, 'warn');
                    }
                }
            }
        });
    }

    /**
     * Transform SQLite data for optimized PostgreSQL compatibility
     * @param {Object} sqliteData - Raw SQLite data
     * @returns {Object} Transformed and optimized data
     */
    transformDataForPostgreSQL(sqliteData) {
        const startTime = Date.now();
        const transformedData = {};
        let totalRecords = 0;
        
        for (const [tableName, records] of Object.entries(sqliteData)) {
            if (!Array.isArray(records)) {
                continue;
            }
            
            const tableStartTime = Date.now();
            transformedData[tableName] = records.map(record => {
                const transformedRecord = {};
                
                for (const [key, value] of Object.entries(record)) {
                    // Enhanced data transformation for PostgreSQL optimization
                    if (value === null || value === undefined) {
                        transformedRecord[key] = null;
                        continue;
                    }
                    
                    // Boolean columns - keep as integers for PG compatibility
                    if (this.isBooleanColumn(tableName, key)) {
                        transformedRecord[key] = value === 1 ? 1 : 0;
                    }
                    // JSON columns - validate and optimize
                    else if (this.isJSONColumn(tableName, key)) {
                        if (typeof value === 'string') {
                            try {
                                // Validate JSON and minify
                                const parsed = JSON.parse(value);
                                transformedRecord[key] = JSON.stringify(parsed);
                            } catch (error) {
                                this.log(`Invalid JSON in ${tableName}.${key}: ${value}`, 'warn');
                                transformedRecord[key] = null;
                            }
                        } else {
                            transformedRecord[key] = JSON.stringify(value);
                        }
                    }
                    // Timestamp columns - ensure integer format
                    else if (this.isTimestampColumn(key)) {
                        transformedRecord[key] = typeof value === 'number' ? Math.floor(value) : parseInt(value) || null;
                    }
                    // Text columns - trim whitespace for better performance
                    else if (typeof value === 'string') {
                        transformedRecord[key] = value.trim();
                    }
                    // Default case
                    else {
                        transformedRecord[key] = value;
                    }
                }
                
                return transformedRecord;
            });
            
            totalRecords += transformedData[tableName].length;
            
            const tableDuration = Date.now() - tableStartTime;
            this.log(
                `Transformed ${transformedData[tableName].length} records for ${tableName}`,
                'info',
                { duration: tableDuration, records: transformedData[tableName].length }
            );
        }
        
        const totalDuration = Date.now() - startTime;
        this.log(
            'Data transformation completed',
            'info',
            { duration: totalDuration, records: totalRecords }
        );
        
        return transformedData;
    }

    /**
     * Check if a column should be treated as boolean
     * @param {string} tableName - Table name
     * @param {string} columnName - Column name
     * @returns {boolean} True if column is boolean
     */
    isBooleanColumn(tableName, columnName) {
        const booleanColumns = {
            users: ['auto_update_enabled', 'has_migrated_to_firebase'],
            ollama_models: ['installed', 'installing'],
            whisper_models: ['installed', 'installing'],
            provider_settings: ['is_active_llm', 'is_active_stt'],
            prompt_presets: ['is_default'],
            permissions: ['keychain_completed'],
            team_members: [],
            team_feature_flags: ['enabled'],
            permission_templates: ['is_default'],
            integration_data_mappings: ['is_bidirectional']
        };
        
        return booleanColumns[tableName]?.includes(columnName) || false;
    }

    /**
     * Check if a column contains JSON data
     * @param {string} tableName - Table name
     * @param {string} columnName - Column name
     * @returns {boolean} True if column contains JSON
     */
    isJSONColumn(tableName, columnName) {
        const jsonColumns = [
            'permissions', 'settings', 'metadata', 'participants', 'config',
            'bullet_json', 'action_json', 'transformation_rules', 'changes',
            'target_users', 'auth_data', 'payload'
        ];
        
        return jsonColumns.includes(columnName);
    }

    /**
     * Check if a column contains timestamp data
     * @param {string} columnName - Column name
     * @returns {boolean} True if column contains timestamp
     */
    isTimestampColumn(columnName) {
        return columnName.includes('_at') || columnName.includes('_time') || 
               columnName === 'created' || columnName === 'updated';
    }

    /**
     * Migrate a single organization's data with performance optimization
     * @param {string} orgId - Organization ID
     * @param {string} sqliteDbPath - Path to SQLite database
     * @returns {Promise<Object>} Migration result with metrics
     */
    async migrateSingleOrganization(orgId, sqliteDbPath) {
        const startTime = Date.now();
        
        try {
            this.log(`Starting optimized migration for organization: ${orgId}`);
            
            // Check if migration already completed
            if (this.migrationCompleted.has(orgId)) {
                this.log(`Migration already completed for ${orgId}`, 'info');
                return { success: true, cached: true };
            }
            
            // Extract data from SQLite with timing
            const extractStartTime = Date.now();
            this.log(`Extracting data from SQLite: ${sqliteDbPath}`);
            const sqliteData = await this.extractSQLiteData(sqliteDbPath);
            const extractDuration = Date.now() - extractStartTime;
            
            // Transform data for PostgreSQL with timing
            const transformStartTime = Date.now();
            this.log(`Transforming data for PostgreSQL compatibility`);
            const transformedData = this.transformDataForPostgreSQL(sqliteData);
            const transformDuration = Date.now() - transformStartTime;
            
            // Migrate to PGLite with timing
            const migrateStartTime = Date.now();
            this.log(`Migrating data to optimized PGLite`);
            await this.pgliteClient.migrateFromSQLite(orgId, transformedData);
            const migrateDuration = Date.now() - migrateStartTime;
            
            // Mark as completed
            this.migrationCompleted.add(orgId);
            
            const totalDuration = Date.now() - startTime;
            const metrics = {
                totalDuration,
                extractDuration,
                transformDuration,
                migrateDuration,
                recordCount: Object.values(transformedData).reduce((sum, records) => sum + records.length, 0)
            };
            
            this.performanceMetrics.set(orgId, metrics);
            
            this.log(
                `Optimized migration completed successfully for organization: ${orgId}`,
                'info',
                { duration: totalDuration, records: metrics.recordCount }
            );
            
            return { success: true, metrics };
            
        } catch (error) {
            const totalDuration = Date.now() - startTime;
            this.log(
                `Migration failed for ${orgId}: ${error.message}`,
                'error',
                { duration: totalDuration }
            );
            throw error;
        }
    }

    /**
     * Create backup of SQLite database before migration
     * @param {string} sqliteDbPath - Path to SQLite database
     * @returns {string} Backup file path
     */
    createSQLiteBackup(sqliteDbPath) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const basename = path.basename(sqliteDbPath, '.db');
        const backupPath = path.join(path.dirname(sqliteDbPath), `${basename}_backup_${timestamp}.db`);
        
        try {
            fs.copyFileSync(sqliteDbPath, backupPath);
            this.log(`Created backup: ${backupPath}`);
            return backupPath;
        } catch (error) {
            this.log(`Failed to create backup: ${error.message}`, 'error');
            throw error;
        }
    }

    /**
     * Migrate all SQLite databases to optimized PGLite
     * @param {boolean} createBackups - Whether to create backups before migration
     * @returns {Promise<Object>} Migration results with performance metrics
     */
    async migrateAllDatabases(createBackups = true) {
        const startTime = Date.now();
        
        const results = {
            successful: [],
            failed: [],
            backups: [],
            performanceMetrics: {},
            totalDuration: 0
        };
        
        try {
            this.log('Starting optimized database migration from SQLite to PGLite');
            
            const databases = this.findSQLiteDatabases();
            
            if (databases.length === 0) {
                this.log('No SQLite databases found to migrate');
                return results;
            }
            
            this.log(`Found ${databases.length} SQLite databases to migrate`);
            
            // Process databases in parallel for better performance
            const migrationPromises = databases.map(async ({ orgId, path: dbPath, size }) => {
                try {
                    this.log(`Processing ${orgId} (${(size / 1024 / 1024).toFixed(2)} MB)`);
                    
                    // Create backup if requested
                    if (createBackups) {
                        const backupPath = this.createSQLiteBackup(dbPath);
                        results.backups.push(backupPath);
                    }
                    
                    // Perform migration
                    const migrationResult = await this.migrateSingleOrganization(orgId, dbPath);
                    
                    results.successful.push(orgId);
                    results.performanceMetrics[orgId] = migrationResult.metrics;
                    
                } catch (error) {
                    this.log(`Failed to migrate ${orgId}: ${error.message}`, 'error');
                    results.failed.push({ orgId, error: error.message });
                }
            });
            
            // Wait for all migrations to complete
            await Promise.all(migrationPromises);
            
            results.totalDuration = Date.now() - startTime;
            
            this.log(
                `Optimized migration completed. Success: ${results.successful.length}, Failed: ${results.failed.length}`,
                'info',
                { duration: results.totalDuration }
            );
            
        } catch (error) {
            results.totalDuration = Date.now() - startTime;
            this.log(`Migration process failed: ${error.message}`, 'error', { duration: results.totalDuration });
            throw error;
        }
        
        return results;
    }

    /**
     * Verify migration integrity with performance validation
     * @param {string} orgId - Organization ID
     * @param {string} sqliteDbPath - Original SQLite database path
     * @returns {Promise<Object>} Comprehensive verification results
     */
    async verifyMigration(orgId, sqliteDbPath) {
        const startTime = Date.now();
        
        try {
            this.log(`Verifying optimized migration for organization: ${orgId}`);
            
            // Extract original data
            const originalData = await this.extractSQLiteData(sqliteDbPath);
            
            // Get PGLite connection
            const pglite = await this.pgliteClient.getDb(orgId);
            
            const verification = {
                tables: {},
                totalRecordsOriginal: 0,
                totalRecordsMigrated: 0,
                success: true,
                performanceCheck: true,
                duration: 0
            };
            
            // Verify each table
            for (const [tableName, originalRecords] of Object.entries(originalData)) {
                const tableStartTime = Date.now();
                
                try {
                    const result = await pglite.query(`SELECT COUNT(*) as count FROM ${tableName}`);
                    const migratedCount = parseInt(result.rows[0].count);
                    const originalCount = originalRecords.length;
                    
                    // Performance check: ensure query is fast
                    const queryDuration = Date.now() - tableStartTime;
                    const performanceOk = queryDuration < 1000; // Should be under 1 second
                    
                    verification.tables[tableName] = {
                        original: originalCount,
                        migrated: migratedCount,
                        match: originalCount === migratedCount,
                        queryPerformance: queryDuration,
                        performanceOk
                    };
                    
                    verification.totalRecordsOriginal += originalCount;
                    verification.totalRecordsMigrated += migratedCount;
                    
                    if (originalCount !== migratedCount) {
                        verification.success = false;
                        this.log(`Record count mismatch in ${tableName}: ${originalCount} -> ${migratedCount}`, 'warn');
                    }
                    
                    if (!performanceOk) {
                        verification.performanceCheck = false;
                        this.log(`Performance issue in ${tableName}: ${queryDuration}ms`, 'warn');
                    }
                    
                } catch (error) {
                    verification.tables[tableName] = {
                        original: originalRecords.length,
                        migrated: 'error',
                        match: false,
                        error: error.message,
                        performanceOk: false
                    };
                    verification.success = false;
                    verification.performanceCheck = false;
                }
            }
            
            verification.duration = Date.now() - startTime;
            
            this.log(
                `Verification completed for ${orgId}. Success: ${verification.success}, Performance: ${verification.performanceCheck}`,
                'info',
                { duration: verification.duration }
            );
            
            return verification;
            
        } catch (error) {
            const duration = Date.now() - startTime;
            this.log(`Verification failed for ${orgId}: ${error.message}`, 'error', { duration });
            throw error;
        }
    }

    /**
     * Get comprehensive migration status and performance metrics
     * @returns {Promise<Object>} Migration status with performance data
     */
    async getMigrationStatus() {
        const status = {
            sqliteDatabases: this.findSQLiteDatabases(),
            pgliteTenants: this.pgliteClient.listTenants(),
            migrationLog: this.migrationLogPath,
            completedMigrations: Array.from(this.migrationCompleted),
            performanceMetrics: Object.fromEntries(this.performanceMetrics),
            systemStatus: {
                memory: process.memoryUsage(),
                uptime: process.uptime()
            }
        };
        
        // Get PGLite performance stats for each tenant
        for (const tenant of status.pgliteTenants) {
            try {
                const tenantStats = await this.pgliteClient.getTenantStats(tenant);
                status[`tenant_${tenant}_stats`] = tenantStats;
            } catch (error) {
                this.log(`Failed to get stats for tenant ${tenant}: ${error.message}`, 'warn');
            }
        }
        
        return status;
    }

    /**
     * Clean up migration resources and optimize database
     */
    async cleanup() {
        try {
            this.log('Starting migration service cleanup');
            
            // Close all PGLite connections
            await this.pgliteClient.closeAllConnections();
            
            // Clear caches
            this.migrationCompleted.clear();
            this.performanceMetrics.clear();
            
            this.log('Migration service cleanup completed');
        } catch (error) {
            this.log(`Cleanup failed: ${error.message}`, 'error');
        }
    }

    /**
     * Run performance benchmarks on PGLite
     * @param {string} orgId - Organization ID to benchmark
     * @returns {Promise<Object>} Benchmark results
     */
    async runPerformanceBenchmark(orgId) {
        const startTime = Date.now();
        
        try {
            this.log(`Running performance benchmark for organization: ${orgId}`);
            
            const pglite = await this.pgliteClient.getDb(orgId);
            
            const benchmarks = {
                simpleSelect: 0,
                complexJoin: 0,
                indexScan: 0,
                bulkInsert: 0,
                totalDuration: 0
            };
            
            // Simple SELECT benchmark
            let testStartTime = Date.now();
            await pglite.query('SELECT COUNT(*) FROM users');
            benchmarks.simpleSelect = Date.now() - testStartTime;
            
            // Complex JOIN benchmark
            testStartTime = Date.now();
            await pglite.query(`
                SELECT s.id, s.title, COUNT(t.id) as transcript_count
                FROM sessions s
                LEFT JOIN transcripts t ON s.id = t.session_id
                GROUP BY s.id, s.title
                LIMIT 100
            `);
            benchmarks.complexJoin = Date.now() - testStartTime;
            
            // Index scan benchmark
            testStartTime = Date.now();
            await pglite.query('SELECT * FROM sessions WHERE uid = $1 ORDER BY started_at DESC LIMIT 10', ['test_user']);
            benchmarks.indexScan = Date.now() - testStartTime;
            
            // Bulk insert benchmark
            testStartTime = Date.now();
            for (let i = 0; i < 100; i++) {
                await pglite.query(
                    'INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)',
                    [`bench_${i}`, 'bench_user', `Benchmark Session ${i}`, 'ask', Date.now(), Date.now()]
                );
            }
            benchmarks.bulkInsert = Date.now() - testStartTime;
            
            // Cleanup benchmark data
            await pglite.query('DELETE FROM sessions WHERE uid = $1', ['bench_user']);
            
            benchmarks.totalDuration = Date.now() - startTime;
            
            this.log(
                `Performance benchmark completed for ${orgId}`,
                'info',
                { duration: benchmarks.totalDuration }
            );
            
            return benchmarks;
            
        } catch (error) {
            const duration = Date.now() - startTime;
            this.log(`Performance benchmark failed for ${orgId}: ${error.message}`, 'error', { duration });
            throw error;
        }
    }
}

module.exports = OptimizedMigrationService;
