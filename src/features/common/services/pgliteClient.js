/**
 * PGLite Client Service
 * Provides PostgreSQL WASM database connections using PGLite
 * Replaces SQLite with PostgreSQL for better SQL compatibility and cloud sync
 */

const { PGlite } = require('@electric-sql/pglite');
const { Kysely } = require('kysely');
const { PgliteDialect } = require('@jadejr/kysely-pglite');
const path = require('path');
const fs = require('fs');

/**
 * PGLite Database Client
 * Manages PostgreSQL WASM database connections for local storage
 */
class PGLiteClient {
    constructor() {
        this.connections = new Map(); // organizationId -> { pglite, kysely }
        this.dataDirectory = path.join(process.cwd(), 'data', 'pglite');
        this.defaultUserId = 'default_user';
        this.isInitialized = false;
        this.ensureDataDirectory();
    }

    /**
     * Ensure data directory exists
     */
    ensureDataDirectory() {
        if (!fs.existsSync(this.dataDirectory)) {
            fs.mkdirSync(this.dataDirectory, { recursive: true });
        }
    }

    /**
     * Get database path for organization
     * @param {string} organizationId - Organization identifier
     * @returns {string} Database directory path
     */
    getDatabasePath(organizationId) {
        const safeOrgId = this.sanitizeOrganizationId(organizationId);
        return path.join(this.dataDirectory, `glass_org_${safeOrgId}`);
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
     * @returns {Promise<{pglite: PGlite, kysely: Kysely}>} Database connections
     */
    async connectToTenant(organizationId) {
        if (!organizationId) {
            organizationId = 'default';
        }

        // Return existing connection if available
        if (this.connections.has(organizationId)) {
            return this.connections.get(organizationId);
        }

        try {
            const dbPath = this.getDatabasePath(organizationId);
            
            // Create PGLite instance
            const pglite = new PGlite(dbPath, {
                relaxedDurability: true, // Improve performance for local usage
            });

            // Create Kysely instance with PGLite dialect
            const kysely = new Kysely({
                dialect: new PgliteDialect({
                    database: pglite,
                }),
            });

            const connection = { pglite, kysely };
            
            // Store connection
            this.connections.set(organizationId, connection);
            
            console.log(`[PGLiteClient] Connected to tenant database: ${organizationId}`);
            
            // Initialize schema if needed
            await this.initializeSchema(connection, organizationId);
            
            return connection;
            
        } catch (err) {
            console.error(`[PGLiteClient] Could not connect to tenant database ${organizationId}`, err);
            throw err;
        }
    }

    /**
     * Get database connection for current tenant
     * @param {string} organizationId - Organization identifier
     * @returns {Promise<{pglite: PGlite, kysely: Kysely}>} Database connections
     */
    async getDb(organizationId) {
        if (!organizationId) {
            throw new Error("Organization ID is required for tenant database access");
        }
        
        return await this.connectToTenant(organizationId);
    }

    /**
     * Get Kysely query builder for organization
     * @param {string} organizationId - Organization identifier
     * @returns {Promise<Kysely>} Kysely instance
     */
    async getKysely(organizationId) {
        const { kysely } = await this.getDb(organizationId);
        return kysely;
    }

    /**
     * Get raw PGLite instance for organization
     * @param {string} organizationId - Organization identifier
     * @returns {Promise<PGlite>} PGLite instance
     */
    async getPGLite(organizationId) {
        const { pglite } = await this.getDb(organizationId);
        return pglite;
    }

    /**
     * Initialize database schema for tenant
     * @param {{pglite: PGlite, kysely: Kysely}} connection - Database connections
     * @param {string} organizationId - Organization identifier
     */
    async initializeSchema(connection, organizationId) {
        try {
            const { pglite } = connection;
            
            // Check if schema is already initialized
            const result = await pglite.query(`
                SELECT COUNT(*) as count 
                FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name = 'schema_migrations'
            `);
            
            const hasMigrations = parseInt(result.rows[0].count) > 0;
            
            if (!hasMigrations) {
                // Apply initial schema creation
                await this.createInitialSchema(pglite);
                console.log(`[PGLiteClient] Schema initialized for tenant: ${organizationId}`);
            } else {
                console.log(`[PGLiteClient] Schema already exists for tenant: ${organizationId}`);
            }
            
        } catch (error) {
            console.error(`[PGLiteClient] Schema initialization failed for ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Create initial PostgreSQL schema
     * @param {PGlite} pglite - PGLite instance
     */
    async createInitialSchema(pglite) {
        const schemaSQL = this.getPostgreSQLSchema();
        
        try {
            // Execute schema creation in a transaction
            await pglite.query('BEGIN');
            
            // Split schema into individual statements and execute
            const statements = schemaSQL.split(';').filter(stmt => stmt.trim());
            
            for (const statement of statements) {
                if (statement.trim()) {
                    await pglite.query(statement);
                }
            }
            
            await pglite.query('COMMIT');
            
        } catch (error) {
            await pglite.query('ROLLBACK');
            throw error;
        }
    }

    /**
     * Get PostgreSQL schema DDL
     * @returns {string} PostgreSQL schema SQL
     */
    getPostgreSQLSchema() {
        return `
-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Users table
CREATE TABLE IF NOT EXISTS users (
    uid TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    auto_update_enabled INTEGER DEFAULT 1,
    has_migrated_to_firebase INTEGER DEFAULT 0,
    team_id TEXT,
    role TEXT DEFAULT 'member',
    permissions TEXT,
    last_active_at BIGINT,
    status TEXT DEFAULT 'active'
);

-- Sessions table
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    title TEXT,
    session_type TEXT DEFAULT 'ask',
    started_at BIGINT,
    ended_at BIGINT,
    sync_state TEXT DEFAULT 'clean',
    updated_at BIGINT,
    FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
);

-- Transcripts table
CREATE TABLE IF NOT EXISTS transcripts (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    start_at BIGINT,
    end_at BIGINT,
    speaker TEXT,
    text TEXT,
    lang TEXT,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    sync_state TEXT DEFAULT 'clean',
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

-- AI Messages table
CREATE TABLE IF NOT EXISTS ai_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    sent_at BIGINT,
    role TEXT,
    content TEXT,
    tokens INTEGER,
    model TEXT,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    sync_state TEXT DEFAULT 'clean',
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

-- Summaries table
CREATE TABLE IF NOT EXISTS summaries (
    session_id TEXT PRIMARY KEY,
    generated_at BIGINT,
    model TEXT,
    text TEXT,
    tldr TEXT,
    bullet_json TEXT,
    action_json TEXT,
    tokens_used INTEGER,
    updated_at BIGINT,
    sync_state TEXT DEFAULT 'clean',
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

-- Prompt Presets table
CREATE TABLE IF NOT EXISTS prompt_presets (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    title TEXT NOT NULL,
    prompt TEXT NOT NULL,
    is_default INTEGER DEFAULT 0,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    sync_state TEXT DEFAULT 'clean',
    FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
);

-- Ollama Models table
CREATE TABLE IF NOT EXISTS ollama_models (
    name TEXT PRIMARY KEY,
    size TEXT,
    installed INTEGER DEFAULT 0,
    installing INTEGER DEFAULT 0
);

-- Whisper Models table
CREATE TABLE IF NOT EXISTS whisper_models (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    size TEXT,
    installed INTEGER DEFAULT 0,
    installing INTEGER DEFAULT 0
);

-- Provider Settings table
CREATE TABLE IF NOT EXISTS provider_settings (
    provider TEXT PRIMARY KEY,
    api_key TEXT,
    selected_llm_model TEXT,
    selected_stt_model TEXT,
    is_active_llm INTEGER DEFAULT 0,
    is_active_stt INTEGER DEFAULT 0,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    updated_at BIGINT DEFAULT EXTRACT(epoch FROM NOW())
);

-- Shortcuts table
CREATE TABLE IF NOT EXISTS shortcuts (
    action TEXT PRIMARY KEY,
    accelerator TEXT NOT NULL,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW())
);

-- Permissions table
CREATE TABLE IF NOT EXISTS permissions (
    uid TEXT PRIMARY KEY,
    keychain_completed INTEGER DEFAULT 0,
    FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
);

-- Teams table
CREATE TABLE IF NOT EXISTS teams (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    owner_id TEXT NOT NULL,
    settings TEXT,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    updated_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    status TEXT DEFAULT 'active'
);

-- Team Members table
CREATE TABLE IF NOT EXISTS team_members (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    role TEXT DEFAULT 'member',
    permissions TEXT,
    invited_by TEXT,
    joined_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    last_active_at BIGINT,
    status TEXT DEFAULT 'active',
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE
);

-- Team Activity Logs table
CREATE TABLE IF NOT EXISTS team_activity_logs (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    metadata TEXT,
    ip_address TEXT,
    user_agent TEXT,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    session_id TEXT,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE
);

-- Collaboration Sessions table
CREATE TABLE IF NOT EXISTS collaboration_sessions (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    creator_id TEXT NOT NULL,
    participants TEXT,
    session_type TEXT DEFAULT 'ask',
    settings TEXT,
    status TEXT DEFAULT 'active',
    started_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    ended_at BIGINT,
    last_activity_at BIGINT,
    sync_state TEXT DEFAULT 'clean',
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (creator_id) REFERENCES users(uid) ON DELETE CASCADE
);

-- Team Feature Flags table
CREATE TABLE IF NOT EXISTS team_feature_flags (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    feature_key TEXT NOT NULL,
    enabled INTEGER DEFAULT 0,
    config TEXT,
    rollout_percentage INTEGER DEFAULT 0,
    target_users TEXT,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    updated_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    created_by TEXT NOT NULL,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE
);

-- Permission Templates table
CREATE TABLE IF NOT EXISTS permission_templates (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    permissions TEXT NOT NULL,
    is_default INTEGER DEFAULT 0,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    updated_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    created_by TEXT NOT NULL,
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE
);

-- Integrations table
CREATE TABLE IF NOT EXISTS integrations (
    id TEXT PRIMARY KEY,
    team_id TEXT NOT NULL,
    provider TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    config TEXT NOT NULL,
    auth_type TEXT NOT NULL,
    auth_data TEXT,
    webhook_url TEXT,
    webhook_secret TEXT,
    status TEXT DEFAULT 'active',
    last_sync_at BIGINT,
    next_sync_at BIGINT,
    sync_frequency INTEGER DEFAULT 3600,
    rate_limit_per_minute INTEGER DEFAULT 60,
    retry_count INTEGER DEFAULT 0,
    last_error TEXT,
    created_by TEXT NOT NULL,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    updated_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE
);

-- Integration Events table
CREATE TABLE IF NOT EXISTS integration_events (
    id TEXT PRIMARY KEY,
    integration_id TEXT NOT NULL,
    event_type TEXT NOT NULL,
    event_source TEXT NOT NULL,
    payload TEXT,
    processing_status TEXT DEFAULT 'pending',
    workflow_id TEXT,
    retry_count INTEGER DEFAULT 0,
    error_message TEXT,
    processed_at BIGINT,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE
);

-- Integration Data Mappings table
CREATE TABLE IF NOT EXISTS integration_data_mappings (
    id TEXT PRIMARY KEY,
    integration_id TEXT NOT NULL,
    source_field TEXT NOT NULL,
    target_field TEXT NOT NULL,
    transformation_rules TEXT,
    is_bidirectional INTEGER DEFAULT 0,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    updated_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE
);

-- Integration Audit Logs table
CREATE TABLE IF NOT EXISTS integration_audit_logs (
    id TEXT PRIMARY KEY,
    integration_id TEXT NOT NULL,
    user_id TEXT,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    changes TEXT,
    metadata TEXT,
    ip_address TEXT,
    user_agent TEXT,
    created_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE SET NULL
);

-- Integration Rate Limits table
CREATE TABLE IF NOT EXISTS integration_rate_limits (
    integration_id TEXT PRIMARY KEY,
    current_requests INTEGER DEFAULT 0,
    window_start BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    window_duration INTEGER DEFAULT 60,
    max_requests INTEGER DEFAULT 60,
    reset_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()) + 60,
    updated_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE
);

-- Schema Migrations table
CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at BIGINT DEFAULT EXTRACT(epoch FROM NOW()),
    description TEXT
);

-- Create indexes for better query performance
CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid);
CREATE INDEX IF NOT EXISTS idx_sessions_type ON sessions(session_type);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(uid, ended_at) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_transcripts_session ON transcripts(session_id);
CREATE INDEX IF NOT EXISTS idx_ai_messages_session ON ai_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_team_activity_team ON team_activity_logs(team_id);
CREATE INDEX IF NOT EXISTS idx_collaboration_sessions_team ON collaboration_sessions(team_id);
CREATE INDEX IF NOT EXISTS idx_integrations_team ON integrations(team_id);
CREATE INDEX IF NOT EXISTS idx_integration_events_integration ON integration_events(integration_id);

-- Insert initial migration record
INSERT INTO schema_migrations (version, description) VALUES (1, 'Initial PostgreSQL schema migration from SQLite');
        `;
    }

    /**
     * Check if table exists in database
     * @param {PGlite} pglite - PGLite instance
     * @param {string} tableName - Table name to check
     * @returns {Promise<boolean>} True if table exists
     */
    async tableExists(pglite, tableName) {
        const result = await pglite.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public' 
            AND table_name = $1
        `, [tableName]);
        
        return result.rows.length > 0;
    }

    /**
     * Close connection for specific tenant
     * @param {string} organizationId - Organization identifier
     */
    async closeTenantConnection(organizationId) {
        if (this.connections.has(organizationId)) {
            const { pglite } = this.connections.get(organizationId);
            await pglite.close();
            this.connections.delete(organizationId);
            console.log(`[PGLiteClient] Closed connection for tenant: ${organizationId}`);
        }
    }

    /**
     * Close all tenant connections
     */
    async closeAllConnections() {
        for (const [organizationId, { pglite }] of this.connections) {
            try {
                await pglite.close();
                console.log(`[PGLiteClient] Closed connection for tenant: ${organizationId}`);
            } catch (error) {
                console.error(`[PGLiteClient] Error closing connection for ${organizationId}`, error);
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
        
        if (!fs.existsSync(this.dataDirectory)) {
            return tenants;
        }
        
        const files = fs.readdirSync(this.dataDirectory);
        
        for (const file of files) {
            if (file.startsWith('glass_org_')) {
                const orgId = file.replace('glass_org_', '');
                tenants.push(orgId);
            }
        }
        
        return tenants;
    }

    /**
     * Get tenant database statistics
     * @param {string} organizationId - Organization identifier
     * @returns {Promise<Object|null>} Database statistics
     */
    async getTenantStats(organizationId) {
        try {
            const { pglite } = await this.getDb(organizationId);
            const dbPath = this.getDatabasePath(organizationId);
            
            // Get database size (approximate)
            let size = 0;
            if (fs.existsSync(dbPath)) {
                const stats = fs.statSync(dbPath);
                size = stats.size;
            }
            
            return {
                organizationId,
                size,
                lastModified: new Date(),
                tables: await this.getTableCounts(pglite)
            };
            
        } catch (error) {
            console.error(`Error getting stats for tenant ${organizationId}`, error);
            return null;
        }
    }

    /**
     * Get table row counts for database
     * @param {PGlite} pglite - PGLite instance
     * @returns {Promise<Object>} Table name -> row count mapping
     */
    async getTableCounts(pglite) {
        const tables = {};
        
        try {
            const result = await pglite.query(`
                SELECT table_name 
                FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_type = 'BASE TABLE'
                AND table_name NOT LIKE 'pg_%'
            `);
            
            for (const row of result.rows) {
                try {
                    const countResult = await pglite.query(`SELECT COUNT(*) as count FROM ${row.table_name}`);
                    tables[row.table_name] = parseInt(countResult.rows[0].count);
                } catch (error) {
                    tables[row.table_name] = 'error';
                }
            }
        } catch (error) {
            console.error('Error getting table counts:', error);
        }
        
        return tables;
    }

    /**
     * Execute migration from SQLite to PGLite
     * @param {string} organizationId - Organization identifier
     * @param {Object} sqliteData - SQLite data to migrate
     * @returns {Promise<boolean>} Migration success status
     */
    async migrateFromSQLite(organizationId, sqliteData) {
        try {
            const { pglite } = await this.getDb(organizationId);
            
            console.log(`[PGLiteClient] Starting migration for tenant: ${organizationId}`);
            
            await pglite.query('BEGIN');
            
            // Migrate each table's data
            for (const [tableName, records] of Object.entries(sqliteData)) {
                if (!Array.isArray(records) || records.length === 0) {
                    continue;
                }
                
                console.log(`[PGLiteClient] Migrating ${records.length} records to ${tableName}`);
                
                // Clear existing data
                await pglite.query(`DELETE FROM ${tableName}`);
                
                // Insert records
                for (const record of records) {
                    const columns = Object.keys(record);
                    const values = Object.values(record);
                    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
                    
                    const sql = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`;
                    await pglite.query(sql, values);
                }
            }
            
            await pglite.query('COMMIT');
            console.log(`[PGLiteClient] Migration completed for tenant: ${organizationId}`);
            
            return true;
            
        } catch (error) {
            console.error(`[PGLiteClient] Migration failed for ${organizationId}`, error);
            
            try {
                const { pglite } = await this.getDb(organizationId);
                await pglite.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Rollback failed:', rollbackError);
            }
            
            throw error;
        }
    }
}

module.exports = PGLiteClient;