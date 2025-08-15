/**
 * Migration 003: Performance Indexes
 * Adds optimized indexes for high-performance queries
 */

const migration = {
    version: 3,
    description: 'Add performance indexes for team management queries',
    
    up: async (db) => {
        console.log('[Migration 003] Applying performance indexes...');
        
        // Composite indexes for complex queries
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_team_activity_composite 
            ON team_activity_logs(team_id, created_at DESC, action)
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_collaboration_active 
            ON collaboration_sessions(team_id, status, last_activity_at DESC)
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_team_members_active 
            ON team_members(team_id, status, role)
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_feature_flags_lookup 
            ON team_feature_flags(team_id, feature_key, enabled)
        `);

        // Partial indexes for filtered queries (active records only)
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_active_teams 
            ON teams(owner_id, created_at DESC) 
            WHERE status = 'active'
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_active_team_members 
            ON team_members(user_id, last_active_at DESC) 
            WHERE status = 'active'
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_enabled_feature_flags 
            ON team_feature_flags(team_id, feature_key) 
            WHERE enabled = 1
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_active_collaboration_sessions 
            ON collaboration_sessions(team_id, started_at DESC) 
            WHERE status = 'active'
        `);

        // Time-based indexes for analytics and reporting
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_activity_logs_time_bucket 
            ON team_activity_logs(team_id, 
                date(datetime(created_at, 'unixepoch')), 
                action
            )
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_sessions_time_range 
            ON sessions(uid, started_at DESC, session_type) 
            WHERE ended_at IS NOT NULL
        `);

        // User activity indexes
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_user_recent_activity 
            ON team_activity_logs(user_id, created_at DESC) 
            WHERE created_at > strftime('%s', 'now', '-7 days')
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_user_teams 
            ON team_members(user_id, joined_at DESC, role) 
            WHERE status = 'active'
        `);

        // Resource-specific indexes
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_activity_by_resource 
            ON team_activity_logs(resource_type, resource_id, created_at DESC)
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_session_collaboration 
            ON collaboration_sessions(session_id, team_id, status)
        `);

        // Permission template indexes
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_default_permission_templates 
            ON permission_templates(team_id, is_default, name) 
            WHERE is_default = 1
        `);

        // Metadata search indexes (for JSON fields)
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_activity_metadata_search 
            ON team_activity_logs(team_id, action) 
            WHERE metadata IS NOT NULL
        `);

        // Size optimization indexes (for large text fields)
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_large_transcripts 
            ON transcripts(session_id, length(text) DESC) 
            WHERE length(text) > 1000
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_large_ai_messages 
            ON ai_messages(session_id, length(content) DESC) 
            WHERE length(content) > 500
        `);

        // Foreign key optimization indexes (if not already created)
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_transcripts_session_fk 
            ON transcripts(session_id)
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_ai_messages_session_fk 
            ON ai_messages(session_id)
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_summaries_session_fk 
            ON summaries(session_id)
        `);

        // Multi-tenant optimization indexes
        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_sessions_user_type 
            ON sessions(uid, session_type, started_at DESC)
        `);

        await db.exec(`
            CREATE INDEX IF NOT EXISTS idx_presets_user_default 
            ON prompt_presets(uid, is_default, created_at DESC)
        `);

        // Update statistics after index creation
        await db.exec(`ANALYZE`);

        console.log('[Migration 003] Performance indexes applied successfully');
    },

    down: async (db) => {
        console.log('[Migration 003] Rolling back performance indexes...');
        
        const indexes = [
            'idx_team_activity_composite',
            'idx_collaboration_active',
            'idx_team_members_active',
            'idx_feature_flags_lookup',
            'idx_active_teams',
            'idx_active_team_members',
            'idx_enabled_feature_flags',
            'idx_active_collaboration_sessions',
            'idx_activity_logs_time_bucket',
            'idx_sessions_time_range',
            'idx_user_recent_activity',
            'idx_user_teams',
            'idx_activity_by_resource',
            'idx_session_collaboration',
            'idx_default_permission_templates',
            'idx_activity_metadata_search',
            'idx_large_transcripts',
            'idx_large_ai_messages',
            'idx_transcripts_session_fk',
            'idx_ai_messages_session_fk',
            'idx_summaries_session_fk',
            'idx_sessions_user_type',
            'idx_presets_user_default'
        ];

        for (const index of indexes) {
            await db.exec(`DROP INDEX IF EXISTS ${index}`);
        }

        console.log('[Migration 003] Performance indexes rolled back successfully');
    }
};

module.exports = migration;