/**
 * Migration 002: Team Management Enhancement
 * Adds team management tables and enhances users table
 */

import { randomUUID } from 'crypto';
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
 * Team management migration configuration
 */
interface TeamMigrationConfig {
  /** List of tables to create in order */
  readonly tablesToCreate: readonly string[];
  /** List of user table columns to add */
  readonly userColumns: readonly {
    name: string;
    type: string;
    defaultValue?: string;
  }[];
  /** List of indexes to create */
  readonly indexesToCreate: readonly {
    name: string;
    table: string;
    columns: string[];
    unique?: boolean;
  }[];
}

const config: TeamMigrationConfig = {
  tablesToCreate: [
    'teams',
    'team_members', 
    'team_activity_logs',
    'collaboration_sessions',
    'team_feature_flags',
    'permission_templates',
    'schema_migrations'
  ],
  userColumns: [
    { name: 'team_id', type: 'TEXT' },
    { name: 'role', type: 'TEXT', defaultValue: "'member'" },
    { name: 'permissions', type: 'TEXT' },
    { name: 'last_active_at', type: 'INTEGER' },
    { name: 'status', type: 'TEXT', defaultValue: "'active'" }
  ],
  indexesToCreate: [
    { name: 'idx_users_team_id', table: 'users', columns: ['team_id'] },
    { name: 'idx_users_role', table: 'users', columns: ['role'] },
    { name: 'idx_users_status', table: 'users', columns: ['status'] },
    { name: 'idx_users_last_active', table: 'users', columns: ['last_active_at'] }
  ]
} as const;

const migration: Migration = {
  version: 2,
  description: 'Add team management tables and enhance users table',
  
  async up(db: MigrationDatabase): Promise<void> {
    console.log('[Migration 002] Applying team management enhancement...');
    
    // Add team-related columns to users table
    for (const column of config.userColumns) {
      const defaultClause = column.defaultValue ? ` DEFAULT ${column.defaultValue}` : '';
      await db.exec(sql`
        ALTER TABLE users ADD COLUMN ${column.name} ${column.type}${defaultClause};
      `);
    }

    // Create indexes for users table
    for (const index of config.indexesToCreate) {
      const uniqueClause = index.unique ? 'UNIQUE ' : '';
      const columnsClause = index.columns.join(', ');
      await db.exec(sql`
        CREATE ${uniqueClause}INDEX IF NOT EXISTS ${index.name} ON ${index.table}(${columnsClause});
      `);
    }

    // Teams table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        owner_id TEXT NOT NULL,
        settings TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        status TEXT DEFAULT 'active',
        FOREIGN KEY (owner_id) REFERENCES users(uid) ON DELETE CASCADE
      )
    `);

    // Create indexes for teams table
    await db.exec(sql`
      CREATE INDEX IF NOT EXISTS idx_teams_owner_id ON teams(owner_id);
    `);
    await db.exec(sql`
      CREATE INDEX IF NOT EXISTS idx_teams_status ON teams(status);
    `);
    await db.exec(sql`
      CREATE INDEX IF NOT EXISTS idx_teams_created_at ON teams(created_at);
    `);

    // Team Members table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS team_members (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        permissions TEXT,
        invited_by TEXT,
        joined_at INTEGER NOT NULL,
        last_active_at INTEGER,
        status TEXT DEFAULT 'active',
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE,
        FOREIGN KEY (invited_by) REFERENCES users(uid) ON DELETE SET NULL
      )
    `);

    // Create indexes for team_members table
    await db.exec(sql`
      CREATE INDEX IF NOT EXISTS idx_team_members_team_id ON team_members(team_id);
    `);
    await db.exec(sql`
      CREATE INDEX IF NOT EXISTS idx_team_members_user_id ON team_members(user_id);
    `);
    await db.exec(sql`
      CREATE INDEX IF NOT EXISTS idx_team_members_role ON team_members(role);
    `);
    await db.exec(sql`
      CREATE INDEX IF NOT EXISTS idx_team_members_status ON team_members(status);
    `);
    await db.exec(sql`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_team_members_unique ON team_members(team_id, user_id);
    `);

    // Team Activity Logs table
    await db.exec(sql`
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
        created_at INTEGER NOT NULL,
        session_id TEXT,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE
      )
    `);

    // Create indexes for team_activity_logs table
    const activityIndexes = [
      'idx_activity_logs_team_id',
      'idx_activity_logs_user_id', 
      'idx_activity_logs_action',
      'idx_activity_logs_created_at',
      'idx_activity_logs_resource',
      'idx_activity_logs_session'
    ];
    
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_activity_logs_team_id ON team_activity_logs(team_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON team_activity_logs(user_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON team_activity_logs(action);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON team_activity_logs(created_at);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_activity_logs_resource ON team_activity_logs(resource_type, resource_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_activity_logs_session ON team_activity_logs(session_id);`);

    // Collaboration Sessions table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS collaboration_sessions (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        session_id TEXT NOT NULL,
        creator_id TEXT NOT NULL,
        participants TEXT,
        session_type TEXT DEFAULT 'ask',
        settings TEXT,
        status TEXT DEFAULT 'active',
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        last_activity_at INTEGER,
        sync_state TEXT DEFAULT 'clean',
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
        FOREIGN KEY (creator_id) REFERENCES users(uid) ON DELETE CASCADE
      )
    `);

    // Create indexes for collaboration_sessions table
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_collab_sessions_team_id ON collaboration_sessions(team_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_collab_sessions_session_id ON collaboration_sessions(session_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_collab_sessions_creator ON collaboration_sessions(creator_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_collab_sessions_status ON collaboration_sessions(status);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_collab_sessions_started_at ON collaboration_sessions(started_at);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_collab_sessions_activity ON collaboration_sessions(last_activity_at);`);

    // Team Feature Flags table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS team_feature_flags (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        feature_key TEXT NOT NULL,
        enabled INTEGER DEFAULT 0,
        config TEXT,
        rollout_percentage INTEGER DEFAULT 100,
        target_users TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        created_by TEXT NOT NULL,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE
      )
    `);

    // Create indexes for team_feature_flags table
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_feature_flags_team_id ON team_feature_flags(team_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_feature_flags_feature_key ON team_feature_flags(feature_key);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_feature_flags_enabled ON team_feature_flags(enabled);`);
    await db.exec(sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_feature_flags_unique ON team_feature_flags(team_id, feature_key);`);

    // Permission Templates table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS permission_templates (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        permissions TEXT NOT NULL,
        is_default INTEGER DEFAULT 0,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        created_by TEXT NOT NULL,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE
      )
    `);

    // Create indexes for permission_templates table
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_permission_templates_team_id ON permission_templates(team_id);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_permission_templates_name ON permission_templates(name);`);
    await db.exec(sql`CREATE INDEX IF NOT EXISTS idx_permission_templates_default ON permission_templates(is_default);`);
    await db.exec(sql`CREATE UNIQUE INDEX IF NOT EXISTS idx_permission_templates_unique ON permission_templates(team_id, name);`);

    // Schema Migrations table
    await db.exec(sql`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL,
        description TEXT
      )
    `);

    // Insert migration record
    const now = Math.floor(Date.now() / 1000);
    await db.exec(sql`
      INSERT OR REPLACE INTO schema_migrations (version, applied_at, description)
      VALUES (2, ${now}, 'Team management enhancement')
    `);

    console.log('[Migration 002] Team management enhancement applied successfully');
  },

  async down(db: MigrationDatabase): Promise<void> {
    console.log('[Migration 002] Rolling back team management enhancement...');
    
    // Drop new tables in reverse order
    const tablesToDrop: readonly string[] = [
      'schema_migrations',
      'permission_templates', 
      'team_feature_flags',
      'collaboration_sessions',
      'team_activity_logs',
      'team_members',
      'teams'
    ] as const;

    for (const table of tablesToDrop) {
      await db.exec(sql`DROP TABLE IF EXISTS ${table}`);
    }

    // Remove added columns from users table (SQLite doesn't support DROP COLUMN easily)
    // Instead, we'll recreate the users table without the new columns
    await db.exec(sql`
      CREATE TABLE users_backup AS 
      SELECT uid, display_name, email, created_at, auto_update_enabled, has_migrated_to_firebase 
      FROM users
    `);
    
    await db.exec(sql`DROP TABLE users`);
    
    await db.exec(sql`
      CREATE TABLE users (
        uid TEXT PRIMARY KEY,
        display_name TEXT NOT NULL,
        email TEXT NOT NULL,
        created_at INTEGER,
        auto_update_enabled INTEGER DEFAULT 1,
        has_migrated_to_firebase INTEGER DEFAULT 0
      )
    `);
    
    await db.exec(sql`
      INSERT INTO users 
      SELECT uid, display_name, email, created_at, auto_update_enabled, has_migrated_to_firebase 
      FROM users_backup
    `);
    
    await db.exec(sql`DROP TABLE users_backup`);

    console.log('[Migration 002] Team management enhancement rolled back successfully');
  }
};

export default migration;
