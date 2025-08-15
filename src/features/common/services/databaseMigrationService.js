/**
 * Database Migration Service
 * Handles migration from SQLite to PGLite (PostgreSQL WASM)
 */

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const SimplePGLiteClient = require('./pgliteClientSimple');

/**
 * Database Migration Service
 * Orchestrates the migration from SQLite to PGLite
 */
class DatabaseMigrationService {
    constructor() {
        this.pgliteClient = new SimplePGLiteClient();
        this.sqliteDataDir = path.join(process.cwd(), 'data');
        this.migrationLogPath = path.join(process.cwd(), 'data', 'migration.log');
        this.migrationCompleted = new Set(); // Track completed migrations
    }

    /**
     * Log migration activity
     * @param {string} message - Log message
     * @param {string} level - Log level (info, warn, error)
     */
    log(message, level = 'info') {
        const timestamp = new Date().toISOString();
        const logEntry = `[${timestamp}] [${level.toUpperCase()}] ${message}\n`;
        
        console.log(logEntry.trim());
        
        try {
            fs.appendFileSync(this.migrationLogPath, logEntry);
        } catch (error) {
            console.error('Failed to write to migration log:', error);
        }
    }

    /**
     * Find all SQLite databases
     * @returns {Array<{orgId: string, path: string}>} SQLite database files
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
                databases.push({ orgId, path: dbPath });
            }
        }
        
        // Also check for main database
        const mainDbPath = path.join(this.sqliteDataDir, 'glass.db');
        if (fs.existsSync(mainDbPath)) {
            databases.push({ orgId: 'default', path: mainDbPath });
        }
        
        return databases;
    }

    /**
     * Extract data from SQLite database
     * @param {string} dbPath - Path to SQLite database
     * @returns {Promise<Object>} Extracted data organized by table
     */
    async extractSQLiteData(dbPath) {
        return new Promise((resolve, reject) => {
            let db = null;
            
            try {
                db = new Database(dbPath, { readonly: true });
                const data = {};
                
                // Get all tables
                const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
                    .all()
                    .map(row => row.name);
                
                this.log(`Found ${tables.length} tables in ${dbPath}`);
                
                // Extract data from each table
                for (const tableName of tables) {
                    try {
                        const rows = db.prepare(`SELECT * FROM ${tableName}`).all();
                        data[tableName] = rows;
                        this.log(`Extracted ${rows.length} records from ${tableName}`);
                    } catch (error) {
                        this.log(`Failed to extract data from ${tableName}: ${error.message}`, 'warn');
                        data[tableName] = [];
                    }
                }
                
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
     * Transform SQLite data for PostgreSQL compatibility
     * @param {Object} sqliteData - Raw SQLite data
     * @returns {Object} Transformed data
     */
    transformDataForPostgreSQL(sqliteData) {
        const transformedData = {};
        
        for (const [tableName, records] of Object.entries(sqliteData)) {
            if (!Array.isArray(records)) {
                continue;
            }
            
            transformedData[tableName] = records.map(record => {
                const transformedRecord = {};
                
                for (const [key, value] of Object.entries(record)) {
                    // Handle NULL values
                    if (value === null || value === undefined) {
                        transformedRecord[key] = null;
                        continue;
                    }
                    
                    // Convert SQLite boolean integers to proper booleans where appropriate
                    if (this.isBooleanColumn(tableName, key)) {
                        transformedRecord[key] = value === 1 ? 1 : 0; // Keep as integer for PG compatibility
                    }
                    // Handle JSON columns
                    else if (this.isJSONColumn(tableName, key)) {
                        if (typeof value === 'string') {
                            try {
                                JSON.parse(value); // Validate JSON
                                transformedRecord[key] = value;
                            } catch (error) {
                                this.log(`Invalid JSON in ${tableName}.${key}: ${value}`, 'warn');
                                transformedRecord[key] = null;
                            }
                        } else {
                            transformedRecord[key] = JSON.stringify(value);
                        }
                    }
                    // Handle timestamp columns - ensure they're integers
                    else if (this.isTimestampColumn(key)) {
                        transformedRecord[key] = typeof value === 'number' ? Math.floor(value) : parseInt(value) || null;
                    }
                    // Default case
                    else {
                        transformedRecord[key] = value;
                    }
                }
                
                return transformedRecord;
            });
        }
        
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
     * Migrate a single organization's data
     * @param {string} orgId - Organization ID
     * @param {string} sqliteDbPath - Path to SQLite database
     * @returns {Promise<boolean>} Migration success status
     */
    async migrateSingleOrganization(orgId, sqliteDbPath) {
        try {
            this.log(`Starting migration for organization: ${orgId}`);
            
            // Check if migration already completed
            if (this.migrationCompleted.has(orgId)) {
                this.log(`Migration already completed for ${orgId}`, 'info');
                return true;
            }
            
            // Extract data from SQLite
            this.log(`Extracting data from SQLite: ${sqliteDbPath}`);
            const sqliteData = await this.extractSQLiteData(sqliteDbPath);
            
            // Transform data for PostgreSQL
            this.log(`Transforming data for PostgreSQL compatibility`);
            const transformedData = this.transformDataForPostgreSQL(sqliteData);
            
            // Migrate to PGLite
            this.log(`Migrating data to PGLite`);
            await this.pgliteClient.migrateFromSQLite(orgId, transformedData);
            
            // Mark as completed
            this.migrationCompleted.add(orgId);
            
            this.log(`Migration completed successfully for organization: ${orgId}`);
            return true;
            
        } catch (error) {
            this.log(`Migration failed for ${orgId}: ${error.message}`, 'error');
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
     * Migrate all SQLite databases to PGLite
     * @param {boolean} createBackups - Whether to create backups before migration
     * @returns {Promise<Object>} Migration results
     */
    async migrateAllDatabases(createBackups = true) {
        const results = {
            successful: [],
            failed: [],
            backups: []
        };
        
        try {
            this.log('Starting database migration from SQLite to PGLite');
            
            const databases = this.findSQLiteDatabases();
            
            if (databases.length === 0) {
                this.log('No SQLite databases found to migrate');
                return results;
            }
            
            this.log(`Found ${databases.length} SQLite databases to migrate`);
            
            for (const { orgId, path: dbPath } of databases) {
                try {
                    // Create backup if requested
                    if (createBackups) {
                        const backupPath = this.createSQLiteBackup(dbPath);
                        results.backups.push(backupPath);
                    }
                    
                    // Perform migration
                    await this.migrateSingleOrganization(orgId, dbPath);
                    results.successful.push(orgId);
                    
                } catch (error) {
                    this.log(`Failed to migrate ${orgId}: ${error.message}`, 'error');
                    results.failed.push({ orgId, error: error.message });
                }
            }
            
            this.log(`Migration completed. Success: ${results.successful.length}, Failed: ${results.failed.length}`);
            
        } catch (error) {
            this.log(`Migration process failed: ${error.message}`, 'error');
            throw error;
        }
        
        return results;
    }

    /**
     * Verify migration integrity
     * @param {string} orgId - Organization ID
     * @param {string} sqliteDbPath - Original SQLite database path
     * @returns {Promise<Object>} Verification results
     */
    async verifyMigration(orgId, sqliteDbPath) {
        try {
            this.log(`Verifying migration for organization: ${orgId}`);
            
            // Extract original data
            const originalData = await this.extractSQLiteData(sqliteDbPath);
            
            // Get PGLite connection
            const pglite = await this.pgliteClient.getDb(orgId);
            
            const verification = {
                tables: {},
                totalRecordsOriginal: 0,
                totalRecordsMigrated: 0,
                success: true
            };
            
            // Verify each table
            for (const [tableName, originalRecords] of Object.entries(originalData)) {
                try {
                    const result = await pglite.query(`SELECT COUNT(*) as count FROM ${tableName}`);
                    const migratedCount = parseInt(result.rows[0].count);
                    const originalCount = originalRecords.length;
                    
                    verification.tables[tableName] = {
                        original: originalCount,
                        migrated: migratedCount,
                        match: originalCount === migratedCount
                    };
                    
                    verification.totalRecordsOriginal += originalCount;
                    verification.totalRecordsMigrated += migratedCount;
                    
                    if (originalCount !== migratedCount) {
                        verification.success = false;
                        this.log(`Record count mismatch in ${tableName}: ${originalCount} -> ${migratedCount}`, 'warn');
                    }
                    
                } catch (error) {
                    verification.tables[tableName] = {
                        original: originalRecords.length,
                        migrated: 'error',
                        match: false,
                        error: error.message
                    };
                    verification.success = false;
                }
            }
            
            this.log(`Verification completed for ${orgId}. Success: ${verification.success}`);
            return verification;
            
        } catch (error) {
            this.log(`Verification failed for ${orgId}: ${error.message}`, 'error');
            throw error;
        }
    }

    /**
     * Get migration status for all organizations
     * @returns {Promise<Object>} Migration status summary
     */
    async getMigrationStatus() {
        const status = {
            sqliteDatabases: this.findSQLiteDatabases(),
            pgliteTenants: this.pgliteClient.listTenants(),
            migrationLog: this.migrationLogPath,
            completedMigrations: Array.from(this.migrationCompleted)
        };
        
        return status;
    }

    /**
     * Clean up migration resources
     */
    async cleanup() {
        try {
            await this.pgliteClient.closeAllConnections();
            this.migrationCompleted.clear();
            this.log('Migration service cleanup completed');
        } catch (error) {
            this.log(`Cleanup failed: ${error.message}`, 'error');
        }
    }
}

module.exports = DatabaseMigrationService;