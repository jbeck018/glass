/**
 * Optimized PGLite Client Service
 * Provides high-performance PostgreSQL WASM database connections using PGLite
 * Optimized for local operations with enhanced performance configurations
 */

const { PGlite } = require('@electric-sql/pglite');
const path = require('path');
const fs = require('fs');

/**
 * Performance-optimized PGLite Database Client
 * Manages PostgreSQL WASM database connections with advanced optimizations
 */
class OptimizedPGLiteClient {
    constructor() {
        this.connections = new Map(); // organizationId -> pglite
        this.dataDirectory = path.join(process.cwd(), 'data', 'pglite');
        this.defaultUserId = 'default_user';
        this.isInitialized = false;
        this.connectionPool = new Map(); // Pool of reusable connections
        this.maxConnections = 5; // Maximum connections per tenant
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
     * Get optimized PGLite configuration for performance
     * @returns {Object} PGLite configuration options
     */
    getOptimizedConfig() {
        return {
            // Performance optimizations
            relaxedDurability: true,
            
            // Custom PostgreSQL configuration for performance
            options: {
                // Memory settings
                shared_buffers: '32MB',
                effective_cache_size: '128MB',
                work_mem: '4MB',
                maintenance_work_mem: '16MB',
                
                // Checkpoint settings for performance
                checkpoint_segments: 32,
                checkpoint_completion_target: 0.9,
                wal_buffers: '16MB',
                
                // Query planning
                random_page_cost: 1.1,
                effective_io_concurrency: 200,
                
                // Logging (minimal for performance)
                log_statement: 'none',
                log_min_duration_statement: -1,
                
                // Connection settings
                max_connections: 20,
                
                // Autovacuum tuning
                autovacuum: 'on',
                autovacuum_max_workers: 3,
                autovacuum_naptime: '20s'
            }
        };
    }

    /**
     * Connect to organization-specific database with optimizations
     * @param {string} organizationId - Organization identifier
     * @returns {Promise<PGlite>} Database connection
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
            const config = this.getOptimizedConfig();
            
            // Create optimized PGLite instance
            const pglite = new PGlite(dbPath, config);

            // Apply runtime optimizations
            await this.applyRuntimeOptimizations(pglite);

            // Store connection
            this.connections.set(organizationId, pglite);
            
            console.log(`[OptimizedPGLiteClient] Connected to tenant database: ${organizationId}`);
            
            // Initialize schema if needed
            await this.initializeSchema(pglite, organizationId);
            
            return pglite;
            
        } catch (err) {
            console.error(`[OptimizedPGLiteClient] Could not connect to tenant database ${organizationId}`, err);
            throw err;
        }
    }

    /**
     * Apply runtime performance optimizations
     * @param {PGlite} pglite - PGLite instance
     */
    async applyRuntimeOptimizations(pglite) {
        try {
            // Performance-oriented PRAGMA settings
            await pglite.query('SET synchronous_commit = OFF');
            await pglite.query('SET wal_writer_delay = 10ms');
            await pglite.query('SET commit_delay = 100');
            await pglite.query('SET commit_siblings = 5');
            
            // Query optimization settings
            await pglite.query('SET enable_seqscan = ON');
            await pglite.query('SET enable_indexscan = ON');
            await pglite.query('SET enable_bitmapscan = ON');
            await pglite.query('SET enable_hashjoin = ON');
            await pglite.query('SET enable_mergejoin = ON');
            await pglite.query('SET enable_nestloop = ON');
            
            // Statistics collection for better query planning
            await pglite.query('SET default_statistics_target = 100');
            
            console.log('[OptimizedPGLiteClient] Applied runtime optimizations');
        } catch (error) {
            console.warn('[OptimizedPGLiteClient] Failed to apply some optimizations:', error.message);
        }
    }

    /**
     * Get database connection for current tenant
     * @param {string} organizationId - Organization identifier
     * @returns {Promise<PGlite>} Database connection
     */
    async getDb(organizationId) {
        if (!organizationId) {
            throw new Error("Organization ID is required for tenant database access");
        }
        
        return await this.connectToTenant(organizationId);
    }

    /**
     * Initialize database schema for tenant with optimized DDL
     * @param {PGlite} pglite - PGLite instance
     * @param {string} organizationId - Organization identifier
     */
    async initializeSchema(pglite, organizationId) {
        try {
            // Check if schema is already initialized
            const result = await pglite.query(`
                SELECT COUNT(*) as count 
                FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name = 'schema_migrations'
            `);
            
            const hasMigrations = parseInt(result.rows[0].count) > 0;
            
            if (!hasMigrations) {
                // Apply initial schema creation with performance optimizations
                await this.createOptimizedSchema(pglite);
                console.log(`[OptimizedPGLiteClient] Optimized schema initialized for tenant: ${organizationId}`);
            } else {
                // Apply performance optimizations to existing schema
                await this.optimizeExistingSchema(pglite);
                console.log(`[OptimizedPGLiteClient] Schema optimizations applied for tenant: ${organizationId}`);
            }
            
        } catch (error) {
            console.error(`[OptimizedPGLiteClient] Schema initialization failed for ${organizationId}`, error);
            throw error;
        }
    }

    /**
     * Create optimized PostgreSQL schema with performance indexes
     * @param {PGlite} pglite - PGLite instance
     */
    async createOptimizedSchema(pglite) {
        const schemaSQL = this.getOptimizedPostgreSQLSchema();
        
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
            
            // Run initial ANALYZE for better query planning
            await pglite.query('ANALYZE');
            
        } catch (error) {
            await pglite.query('ROLLBACK');
            throw error;
        }
    }

    /**
     * Optimize existing schema with performance enhancements
     * @param {PGlite} pglite - PGLite instance
     */
    async optimizeExistingSchema(pglite) {
        try {
            // Create missing performance indexes
            const optimizationQueries = [
                'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sessions_uid_ended ON sessions(uid, ended_at) WHERE ended_at IS NULL',
                'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_sessions_updated_at ON sessions(updated_at DESC)',
                'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_transcripts_session_created ON transcripts(session_id, created_at DESC)',
                'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ai_messages_session_sent ON ai_messages(session_id, sent_at DESC)',
                'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_summaries_generated_at ON summaries(generated_at DESC)',
                'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_active ON users(last_active_at DESC) WHERE status = \'active\'',
                'CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_team_members_active ON team_members(team_id, last_active_at DESC) WHERE status = \'active\''
            ];

            for (const query of optimizationQueries) {
                try {
                    await pglite.query(query);
                } catch (error) {
                    // Index might already exist, continue with others
                    console.log(`[OptimizedPGLiteClient] Index creation skipped: ${error.message}`);
                }
            }

            // Update table statistics
            await pglite.query('ANALYZE');

        } catch (error) {
            console.warn('[OptimizedPGLiteClient] Some schema optimizations failed:', error.message);
        }
    }

    /**
     * Get optimized PostgreSQL schema DDL with performance indexes
     * @returns {string} PostgreSQL schema SQL with optimizations
     */
    getOptimizedPostgreSQLSchema() {
        return `
-- Users table with optimizations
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

-- Sessions table with performance optimizations
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    title TEXT,
    session_type TEXT DEFAULT 'ask',
    started_at BIGINT,
    ended_at BIGINT,
    sync_state TEXT DEFAULT 'clean',
    updated_at BIGINT,
    metadata JSONB DEFAULT '{}',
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
    settings JSONB DEFAULT '{}',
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
    permissions JSONB DEFAULT '{}',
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
    metadata JSONB DEFAULT '{}',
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
    participants JSONB DEFAULT '[]',
    session_type TEXT DEFAULT 'ask',
    settings JSONB DEFAULT '{}',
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
    config JSONB DEFAULT '{}',
    rollout_percentage INTEGER DEFAULT 0,
    target_users JSONB DEFAULT '[]',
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
    permissions JSONB NOT NULL DEFAULT '{}',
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
    config JSONB NOT NULL DEFAULT '{}',
    auth_type TEXT NOT NULL,
    auth_data JSONB DEFAULT '{}',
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
    payload JSONB DEFAULT '{}',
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
    transformation_rules JSONB DEFAULT '{}',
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
    changes JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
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

-- OPTIMIZED INDEXES FOR PERFORMANCE

-- Core session indexes for high-frequency queries
CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid);
CREATE INDEX IF NOT EXISTS idx_sessions_type ON sessions(session_type);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(uid, ended_at) WHERE ended_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_updated ON sessions(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_sessions_started ON sessions(started_at DESC);

-- Transcript indexes for content search and session retrieval
CREATE INDEX IF NOT EXISTS idx_transcripts_session ON transcripts(session_id);
CREATE INDEX IF NOT EXISTS idx_transcripts_created ON transcripts(session_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transcripts_text_search ON transcripts USING gin(to_tsvector('english', text));

-- AI message indexes for conversation flow
CREATE INDEX IF NOT EXISTS idx_ai_messages_session ON ai_messages(session_id);
CREATE INDEX IF NOT EXISTS idx_ai_messages_sent ON ai_messages(session_id, sent_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_messages_role ON ai_messages(session_id, role, sent_at DESC);

-- User and team indexes for authentication and collaboration
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(last_active_at DESC) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_users_team ON users(team_id) WHERE team_id IS NOT NULL;

-- Team member indexes for collaborative features
CREATE INDEX IF NOT EXISTS idx_team_members_team ON team_members(team_id);
CREATE INDEX IF NOT EXISTS idx_team_members_user ON team_members(user_id);
CREATE INDEX IF NOT EXISTS idx_team_members_active ON team_members(team_id, last_active_at DESC) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_team_members_role ON team_members(team_id, role);

-- Team activity tracking
CREATE INDEX IF NOT EXISTS idx_team_activity_team ON team_activity_logs(team_id);
CREATE INDEX IF NOT EXISTS idx_team_activity_user ON team_activity_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_team_activity_created ON team_activity_logs(team_id, created_at DESC);

-- Collaboration session indexes
CREATE INDEX IF NOT EXISTS idx_collaboration_sessions_team ON collaboration_sessions(team_id);
CREATE INDEX IF NOT EXISTS idx_collaboration_sessions_creator ON collaboration_sessions(creator_id);
CREATE INDEX IF NOT EXISTS idx_collaboration_sessions_active ON collaboration_sessions(team_id, status) WHERE status = 'active';

-- Integration system indexes
CREATE INDEX IF NOT EXISTS idx_integrations_team ON integrations(team_id);
CREATE INDEX IF NOT EXISTS idx_integrations_provider ON integrations(team_id, provider);
CREATE INDEX IF NOT EXISTS idx_integrations_status ON integrations(status) WHERE status = 'active';

-- Integration events for workflow processing
CREATE INDEX IF NOT EXISTS idx_integration_events_integration ON integration_events(integration_id);
CREATE INDEX IF NOT EXISTS idx_integration_events_status ON integration_events(processing_status) WHERE processing_status = 'pending';
CREATE INDEX IF NOT EXISTS idx_integration_events_created ON integration_events(created_at DESC);

-- Prompt presets for quick access
CREATE INDEX IF NOT EXISTS idx_prompt_presets_uid ON prompt_presets(uid);
CREATE INDEX IF NOT EXISTS idx_prompt_presets_default ON prompt_presets(uid, is_default) WHERE is_default = 1;

-- Provider settings for model selection
CREATE INDEX IF NOT EXISTS idx_provider_settings_active_llm ON provider_settings(provider) WHERE is_active_llm = 1;
CREATE INDEX IF NOT EXISTS idx_provider_settings_active_stt ON provider_settings(provider) WHERE is_active_stt = 1;

-- Insert initial migration record
INSERT INTO schema_migrations (version, description) VALUES (1, 'Optimized PostgreSQL schema with performance indexes') ON CONFLICT DO NOTHING;
        `;
    }

    /**
     * Execute migration from SQLite to PGLite with performance optimizations
     * @param {string} organizationId - Organization identifier
     * @param {Object} sqliteData - SQLite data to migrate
     * @returns {Promise<boolean>} Migration success status
     */
    async migrateFromSQLite(organizationId, sqliteData) {
        try {
            const pglite = await this.getDb(organizationId);
            
            console.log(`[OptimizedPGLiteClient] Starting optimized migration for tenant: ${organizationId}`);
            
            await pglite.query('BEGIN');
            
            // Disable some checks during bulk insert for performance
            await pglite.query('SET foreign_key_checks = OFF');
            await pglite.query('SET unique_checks = OFF');
            
            // Migrate each table's data with batch processing
            for (const [tableName, records] of Object.entries(sqliteData)) {
                if (!Array.isArray(records) || records.length === 0) {
                    continue;
                }
                
                console.log(`[OptimizedPGLiteClient] Migrating ${records.length} records to ${tableName}`);
                
                // Clear existing data
                await pglite.query(`DELETE FROM ${tableName}`);
                
                // Batch insert for better performance
                await this.batchInsertRecords(pglite, tableName, records);
            }
            
            // Re-enable checks
            await pglite.query('SET foreign_key_checks = ON');
            await pglite.query('SET unique_checks = ON');
            
            await pglite.query('COMMIT');
            
            // Update statistics for optimal query planning
            await pglite.query('ANALYZE');
            
            console.log(`[OptimizedPGLiteClient] Optimized migration completed for tenant: ${organizationId}`);
            
            return true;
            
        } catch (error) {
            console.error(`[OptimizedPGLiteClient] Migration failed for ${organizationId}`, error);
            
            try {
                const pglite = await this.getDb(organizationId);
                await pglite.query('ROLLBACK');
            } catch (rollbackError) {
                console.error('Rollback failed:', rollbackError);
            }
            
            throw error;
        }
    }

    /**
     * Batch insert records for better performance
     * @param {PGlite} pglite - PGLite instance
     * @param {string} tableName - Table name
     * @param {Array} records - Records to insert
     */
    async batchInsertRecords(pglite, tableName, records) {
        const batchSize = 100; // Optimal batch size for PGLite
        
        for (let i = 0; i < records.length; i += batchSize) {
            const batch = records.slice(i, i + batchSize);
            
            if (batch.length === 0) continue;
            
            // Build multi-value INSERT statement
            const columns = Object.keys(batch[0]);
            const values = [];
            const params = [];
            
            let paramIndex = 1;
            for (const record of batch) {
                const recordValues = columns.map(() => `$${paramIndex++}`);
                values.push(`(${recordValues.join(', ')})`);
                params.push(...Object.values(record));
            }
            
            const sql = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES ${values.join(', ')}`;
            
            try {
                await pglite.query(sql, params);
            } catch (error) {
                // Fallback to individual inserts if batch fails
                console.warn(`Batch insert failed for ${tableName}, falling back to individual inserts`);
                for (const record of batch) {
                    const individualColumns = Object.keys(record);
                    const individualValues = Object.values(record);
                    const placeholders = individualValues.map((_, i) => `$${i + 1}`).join(', ');
                    const individualSql = `INSERT INTO ${tableName} (${individualColumns.join(', ')}) VALUES (${placeholders})`;
                    await pglite.query(individualSql, individualValues);
                }
            }
        }
    }

    /**
     * Execute raw SQL query with performance monitoring
     * @param {string} organizationId - Organization identifier  
     * @param {string} sql - SQL query
     * @param {Array} params - Query parameters
     * @returns {Promise<Object>} Query result
     */
    async runQuery(organizationId, sql, params = []) {
        const startTime = Date.now();
        const pglite = await this.getDb(organizationId);
        
        try {
            const result = await pglite.query(sql, params);
            
            const duration = Date.now() - startTime;
            if (duration > 100) { // Log slow queries
                console.warn(`[OptimizedPGLiteClient] Slow query detected (${duration}ms): ${sql.substring(0, 100)}...`);
            }
            
            return result;
        } catch (error) {
            const duration = Date.now() - startTime;
            console.error(`[OptimizedPGLiteClient] Query failed after ${duration}ms:`, error.message);
            throw error;
        }
    }

    /**
     * Execute transaction with deadlock retry logic
     * @param {string} organizationId - Organization identifier
     * @param {Function} callback - Transaction callback
     * @param {number} maxRetries - Maximum retry attempts
     * @returns {Promise<*>} Transaction result
     */
    async transaction(organizationId, callback, maxRetries = 3) {
        const pglite = await this.getDb(organizationId);
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                await pglite.query('BEGIN');
                const result = await callback(pglite);
                await pglite.query('COMMIT');
                return result;
            } catch (error) {
                await pglite.query('ROLLBACK');
                
                // Retry on deadlock or serialization failure
                if ((error.message.includes('deadlock') || error.message.includes('serialization')) && attempt < maxRetries) {
                    console.warn(`[OptimizedPGLiteClient] Transaction retry ${attempt}/${maxRetries} due to: ${error.message}`);
                    await new Promise(resolve => setTimeout(resolve, 10 * attempt)); // Exponential backoff
                    continue;
                }
                
                throw error;
            }
        }
    }

    /**
     * Get comprehensive performance statistics
     * @param {string} organizationId - Organization identifier
     * @returns {Promise<Object>} Performance statistics
     */
    async getPerformanceStats(organizationId) {
        try {
            const pglite = await this.getDb(organizationId);
            
            // Get table statistics
            const tableStats = await this.getTableCounts(pglite);
            
            // Get index usage statistics
            const indexStats = await pglite.query(`
                SELECT 
                    schemaname,
                    tablename,
                    indexname,
                    idx_scan,
                    idx_tup_read,
                    idx_tup_fetch
                FROM pg_stat_user_indexes 
                ORDER BY idx_scan DESC
            `);
            
            // Get query performance stats
            const queryStats = await pglite.query(`
                SELECT 
                    query,
                    calls,
                    total_time,
                    mean_time,
                    rows
                FROM pg_stat_statements 
                ORDER BY total_time DESC 
                LIMIT 10
            `);
            
            return {
                organizationId,
                tables: tableStats,
                indexes: indexStats.rows,
                topQueries: queryStats.rows,
                timestamp: new Date().toISOString()
            };
            
        } catch (error) {
            console.error(`Error getting performance stats for tenant ${organizationId}`, error);
            return null;
        }
    }

    /**
     * Close connection for specific tenant
     * @param {string} organizationId - Organization identifier
     */
    async closeTenantConnection(organizationId) {
        if (this.connections.has(organizationId)) {
            const pglite = this.connections.get(organizationId);
            await pglite.close();
            this.connections.delete(organizationId);
            console.log(`[OptimizedPGLiteClient] Closed connection for tenant: ${organizationId}`);
        }
    }

    /**
     * Close all tenant connections
     */
    async closeAllConnections() {
        for (const [organizationId, pglite] of this.connections) {
            try {
                await pglite.close();
                console.log(`[OptimizedPGLiteClient] Closed connection for tenant: ${organizationId}`);
            } catch (error) {
                console.error(`[OptimizedPGLiteClient] Error closing connection for ${organizationId}`, error);
            }
        }
        this.connections.clear();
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
            const pglite = await this.getDb(organizationId);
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
                tables: await this.getTableCounts(pglite),
                performance: await this.getPerformanceStats(organizationId)
            };
            
        } catch (error) {
            console.error(`Error getting stats for tenant ${organizationId}`, error);
            return null;
        }
    }
}

module.exports = OptimizedPGLiteClient;
