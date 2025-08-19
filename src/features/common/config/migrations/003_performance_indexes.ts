/**
 * Migration 003: Performance Indexes
 * Adds optimized indexes for high-performance queries
 */

import type { Migration, MigrationDatabase } from './001_initial_schema.js';

/**
 * SQL template literal for better syntax highlighting and type safety
 */
function sql(strings: TemplateStringsArray, ...values: any[]): string {
  return strings.reduce((result, string, i) => {
    return result + string + (values[i] || '');
  }, '');
}

/**
 * Performance index configuration
 */
interface IndexConfig {
  name: string;
  table: string;
  type: 'COMPOSITE' | 'PARTIAL' | 'TIME_BASED' | 'USER_ACTIVITY' | 'RESOURCE' | 'FOREIGN_KEY' | 'MULTI_TENANT';
  sql: string;
}

/**
 * All performance indexes to be created
 */
const PERFORMANCE_INDEXES: readonly IndexConfig[] = [
  // Composite indexes for complex queries
  {
    name: 'idx_team_activity_composite',
    table: 'team_activity_logs',
    type: 'COMPOSITE',
    sql: 'CREATE INDEX IF NOT EXISTS idx_team_activity_composite ON team_activity_logs(team_id, created_at DESC, action)'
  },
  {
    name: 'idx_collaboration_active',
    table: 'collaboration_sessions',
    type: 'COMPOSITE',
    sql: 'CREATE INDEX IF NOT EXISTS idx_collaboration_active ON collaboration_sessions(team_id, status, last_activity_at DESC)'
  },
  {
    name: 'idx_team_members_active',
    table: 'team_members',
    type: 'COMPOSITE',
    sql: 'CREATE INDEX IF NOT EXISTS idx_team_members_active ON team_members(team_id, status, role)'
  },
  {
    name: 'idx_feature_flags_lookup',
    table: 'team_feature_flags',
    type: 'COMPOSITE',
    sql: 'CREATE INDEX IF NOT EXISTS idx_feature_flags_lookup ON team_feature_flags(team_id, feature_key, enabled)'
  },
  
  // Partial indexes for filtered queries (active records only)
  {
    name: 'idx_active_teams',
    table: 'teams',
    type: 'PARTIAL',
    sql: `CREATE INDEX IF NOT EXISTS idx_active_teams ON teams(owner_id, created_at DESC) WHERE status = 'active'`
  },
  {
    name: 'idx_active_team_members',
    table: 'team_members',
    type: 'PARTIAL',
    sql: `CREATE INDEX IF NOT EXISTS idx_active_team_members ON team_members(user_id, last_active_at DESC) WHERE status = 'active'`
  },
  {
    name: 'idx_enabled_feature_flags',
    table: 'team_feature_flags',
    type: 'PARTIAL',
    sql: 'CREATE INDEX IF NOT EXISTS idx_enabled_feature_flags ON team_feature_flags(team_id, feature_key) WHERE enabled = 1'
  },
  {
    name: 'idx_active_collaboration_sessions',
    table: 'collaboration_sessions',
    type: 'PARTIAL',
    sql: `CREATE INDEX IF NOT EXISTS idx_active_collaboration_sessions ON collaboration_sessions(team_id, started_at DESC) WHERE status = 'active'`
  },
  
  // Time-based indexes for analytics and reporting
  {
    name: 'idx_activity_logs_time_bucket',
    table: 'team_activity_logs',
    type: 'TIME_BASED',
    sql: `CREATE INDEX IF NOT EXISTS idx_activity_logs_time_bucket ON team_activity_logs(team_id, date(datetime(created_at, 'unixepoch')), action)`
  },
  {
    name: 'idx_sessions_time_range',
    table: 'sessions',
    type: 'TIME_BASED',
    sql: 'CREATE INDEX IF NOT EXISTS idx_sessions_time_range ON sessions(uid, started_at DESC, session_type) WHERE ended_at IS NOT NULL'
  },
  
  // User activity indexes
  {
    name: 'idx_user_recent_activity',
    table: 'team_activity_logs',
    type: 'USER_ACTIVITY',
    sql: `CREATE INDEX IF NOT EXISTS idx_user_recent_activity ON team_activity_logs(user_id, created_at DESC) WHERE created_at > strftime('%s', 'now', '-7 days')`
  },
  {
    name: 'idx_user_teams',
    table: 'team_members',
    type: 'USER_ACTIVITY',
    sql: `CREATE INDEX IF NOT EXISTS idx_user_teams ON team_members(user_id, joined_at DESC, role) WHERE status = 'active'`
  },
  
  // Resource-specific indexes
  {
    name: 'idx_activity_by_resource',
    table: 'team_activity_logs',
    type: 'RESOURCE',
    sql: 'CREATE INDEX IF NOT EXISTS idx_activity_by_resource ON team_activity_logs(resource_type, resource_id, created_at DESC)'
  },
  {
    name: 'idx_session_collaboration',
    table: 'collaboration_sessions',
    type: 'RESOURCE',
    sql: 'CREATE INDEX IF NOT EXISTS idx_session_collaboration ON collaboration_sessions(session_id, team_id, status)'
  },
  
  // Permission template indexes
  {
    name: 'idx_default_permission_templates',
    table: 'permission_templates',
    type: 'PARTIAL',
    sql: 'CREATE INDEX IF NOT EXISTS idx_default_permission_templates ON permission_templates(team_id, is_default, name) WHERE is_default = 1'
  },
  
  // Metadata search indexes (for JSON fields)
  {
    name: 'idx_activity_metadata_search',
    table: 'team_activity_logs',
    type: 'RESOURCE',
    sql: 'CREATE INDEX IF NOT EXISTS idx_activity_metadata_search ON team_activity_logs(team_id, action) WHERE metadata IS NOT NULL'
  },
  
  // Size optimization indexes (for large text fields)
  {
    name: 'idx_large_transcripts',
    table: 'transcripts',
    type: 'PARTIAL',
    sql: 'CREATE INDEX IF NOT EXISTS idx_large_transcripts ON transcripts(session_id, length(text) DESC) WHERE length(text) > 1000'
  },
  {
    name: 'idx_large_ai_messages',
    table: 'ai_messages',
    type: 'PARTIAL',
    sql: 'CREATE INDEX IF NOT EXISTS idx_large_ai_messages ON ai_messages(session_id, length(content) DESC) WHERE length(content) > 500'
  },
  
  // Foreign key optimization indexes (if not already created)
  {
    name: 'idx_transcripts_session_fk',
    table: 'transcripts',
    type: 'FOREIGN_KEY',
    sql: 'CREATE INDEX IF NOT EXISTS idx_transcripts_session_fk ON transcripts(session_id)'
  },
  {
    name: 'idx_ai_messages_session_fk',
    table: 'ai_messages',
    type: 'FOREIGN_KEY',
    sql: 'CREATE INDEX IF NOT EXISTS idx_ai_messages_session_fk ON ai_messages(session_id)'
  },
  {
    name: 'idx_summaries_session_fk',
    table: 'summaries',
    type: 'FOREIGN_KEY',
    sql: 'CREATE INDEX IF NOT EXISTS idx_summaries_session_fk ON summaries(session_id)'
  },
  
  // Multi-tenant optimization indexes
  {
    name: 'idx_sessions_user_type',
    table: 'sessions',
    type: 'MULTI_TENANT',
    sql: 'CREATE INDEX IF NOT EXISTS idx_sessions_user_type ON sessions(uid, session_type, started_at DESC)'
  },
  {
    name: 'idx_presets_user_default',
    table: 'prompt_presets',
    type: 'MULTI_TENANT',
    sql: 'CREATE INDEX IF NOT EXISTS idx_presets_user_default ON prompt_presets(uid, is_default, created_at DESC)'
  }
] as const;

const migration: Migration = {
  version: 3,
  description: 'Add performance indexes for team management queries',
  
  async up(db: MigrationDatabase): Promise<void> {
    console.log('[Migration 003] Applying performance indexes...');
    
    // Create all performance indexes
    for (const index of PERFORMANCE_INDEXES) {
      try {
        await db.exec(index.sql);
        console.log(`[Migration 003] Created ${index.type} index: ${index.name}`);
      } catch (error) {
        console.warn(`[Migration 003] Failed to create index ${index.name}:`, error);
        // Continue with other indexes even if one fails
      }
    }

    // Update statistics after index creation
    await db.exec(sql`ANALYZE`);

    console.log('[Migration 003] Performance indexes applied successfully');
  },

  async down(db: MigrationDatabase): Promise<void> {
    console.log('[Migration 003] Rolling back performance indexes...');
    
    // Drop all indexes in reverse order
    const indexNames = PERFORMANCE_INDEXES.map(idx => idx.name).reverse();

    for (const indexName of indexNames) {
      try {
        await db.exec(sql`DROP INDEX IF EXISTS ${indexName}`);
        console.log(`[Migration 003] Dropped index: ${indexName}`);
      } catch (error) {
        console.warn(`[Migration 003] Failed to drop index ${indexName}:`, error);
        // Continue with other indexes even if one fails
      }
    }

    console.log('[Migration 003] Performance indexes rolled back successfully');
  }
};

export default migration;
