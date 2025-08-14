const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const LATEST_SCHEMA = require('../config/schema');

/**
 * Tenant-Aware SQLite Client
 * Manages separate database connections per organization
 */
class TenantSQLiteClient {
    constructor() {
        this.connections = new Map(); // organizationId -> database connection
        this.defaultUserId = 'default_user';
        this.dataDirectory = path.join(process.cwd(), 'data');
        this.ensureDataDirectory();
    }

    ensureDataDirectory() {
        if (!fs.existsSync(this.dataDirectory)) {
            fs.mkdirSync(this.dataDirectory, { recursive: true });
        }
    }

    /**
     * Get database path for organization
     * @param {string} organizationId - Organization identifier
     * @returns {string} Database file path
     */
    getDatabasePath(organizationId) {
        const safeOrgId = this.sanitizeOrganizationId(organizationId);
        return path.join(this.dataDirectory, `glass_org_${safeOrgId}.db`);
    }

    /**
     * Sanitize organization ID for filename safety
     * @param {string} organizationId - Raw organization ID
     * @returns {string} Safe filename
     */
    sanitizeOrganizationId(organizationId) {
        return organizationId
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_')
            .substring(0, 50); // Limit length
    }

    /**
     * Connect to organization-specific database
     * @param {string} organizationId - Organization identifier
     * @returns {Database} SQLite database connection
     */
    connectToTenant(organizationId) {
        if (!organizationId) {
            organizationId = 'default';
        }

        // Return existing connection if available
        if (this.connections.has(organizationId)) {
            return this.connections.get(organizationId);
        }

        try {
            const dbPath = this.getDatabasePath(organizationId);
            const db = new Database(dbPath);
            
            // Configure database
            db.pragma('journal_mode = WAL');
            db.pragma('foreign_keys = ON');
            
            // Store connection
            this.connections.set(organizationId, db);
            
            console.log(`[TenantSQLiteClient] Connected to tenant database: ${organizationId}`);
            
            // Initialize schema if needed
            this.initializeSchema(db, organizationId);
            
            return db;
            
        } catch (err) {
            console.error(`[TenantSQLiteClient] Could not connect to tenant database ${organizationId}`, err);
            throw err;
        }
    }

    /**
     * Get database connection for current tenant
     * @param {string} organizationId - Organization identifier
     * @returns {Database} SQLite database connection
     */
    getDb(organizationId) {
        if (!organizationId) {
            throw new Error("Organization ID is required for tenant database access");
        }
        
        return this.connectToTenant(organizationId);
    }

    /**
     * Initialize database schema for tenant
     * @param {Database} db - Database connection
     * @param {string} organizationId - Organization identifier
     */
    initializeSchema(db, organizationId) {
        try {
            // Apply schema migrations for tenant database
            const tables = LATEST_SCHEMA.getAllTables();
            
            for (const table of tables) {
                if (!this.tableExists(db, table.name)) {
                    db.exec(table.createStatement);
                }
            }
            
            console.log(`[TenantSQLiteClient] Schema initialized for tenant: ${organizationId}`);
            
        } catch (error) {
            console.error(`[TenantSQLiteClient] Schema initialization failed for ${organizationId}`, error);
        }
    }

    /**
     * Check if table exists in database
     * @param {Database} db - Database connection
     * @param {string} tableName - Table name to check
     * @returns {boolean} True if table exists
     */
    tableExists(db, tableName) {
        const result = db.prepare(
            "SELECT name FROM sqlite_master WHERE type='table' AND name=?"
        ).get(tableName);
        return !!result;
    }

    /**
     * Close connection for specific tenant
     * @param {string} organizationId - Organization identifier
     */
    closeTenantConnection(organizationId) {
        if (this.connections.has(organizationId)) {
            const db = this.connections.get(organizationId);
            db.close();
            this.connections.delete(organizationId);
            console.log(`[TenantSQLiteClient] Closed connection for tenant: ${organizationId}`);
        }
    }

    /**
     * Close all tenant connections
     */
    closeAllConnections() {
        for (const [organizationId, db] of this.connections) {
            try {
                db.close();
                console.log(`[TenantSQLiteClient] Closed connection for tenant: ${organizationId}`);
            } catch (error) {
                console.error(`[TenantSQLiteClient] Error closing connection for ${organizationId}`, error);
            }
        }
        this.connections.clear();
    }

    /**
     * List all tenant databases
     * @returns {Array<string>} Array of organization IDs with databases
     */
    listTenants() {
        const tenants = [];
        const files = fs.readdirSync(this.dataDirectory);
        
        for (const file of files) {
            if (file.startsWith('glass_org_') && file.endsWith('.db')) {
                const orgId = file.replace('glass_org_', '').replace('.db', '');
                tenants.push(orgId);
            }
        }
        
        return tenants;
    }

    /**
     * Get tenant database statistics
     * @param {string} organizationId - Organization identifier
     * @returns {Object} Database statistics
     */
    getTenantStats(organizationId) {
        try {
            const db = this.getDb(organizationId);
            const dbPath = this.getDatabasePath(organizationId);
            const stats = fs.statSync(dbPath);
            
            return {
                organizationId,
                size: stats.size,
                lastModified: stats.mtime,
                tables: this.getTableCounts(db)
            };
            
        } catch (error) {
            console.error(`Error getting stats for tenant ${organizationId}`, error);
            return null;
        }
    }

    /**
     * Get table row counts for database
     * @param {Database} db - Database connection
     * @returns {Object} Table name -> row count mapping
     */
    getTableCounts(db) {
        const tables = {};
        const tableNames = db.prepare(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        ).all();
        
        for (const table of tableNames) {
            try {
                const count = db.prepare(`SELECT COUNT(*) as count FROM ${table.name}`).get();
                tables[table.name] = count.count;
            } catch (error) {
                tables[table.name] = 'error';
            }
        }
        
        return tables;
    }
}

module.exports = TenantSQLiteClient;