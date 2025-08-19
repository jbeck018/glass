/**
 * Real Database Test Fixtures and Setup Utilities
 * 
 * Provides utilities for creating and managing real database instances
 * for integration testing without mocking critical functionality.
 */

import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import Database from 'better-sqlite3';
import { createClient } from '@supabase/supabase-js';
import type { User, Session, Team, TeamMember } from '@mindstream/types';

/**
 * Test database configuration
 */
export interface TestDatabaseConfig {
  name: string;
  tempDir?: string;
  enableForeignKeys?: boolean;
  enableWAL?: boolean;
}

/**
 * Test data generators
 */
export class TestDataGenerator {
  private static counter = 0;

  static generateUser(overrides: Partial<User> = {}): User {
    this.counter++;
    return {
      uid: randomUUID(),
      email: `test-user-${this.counter}@mindstream-test.local`,
      display_name: `Test User ${this.counter}`,
      created_at: Date.now(),
      auto_update_enabled: 1,
      has_migrated_to_firebase: 1,
      team_id: null,
      role: 'member',
      permissions: null,
      last_active_at: Date.now(),
      status: 'active',
      updated_at: Date.now(),
      ...overrides
    };
  }

  static generateTeam(overrides: Partial<Team> = {}): Team {
    this.counter++;
    return {
      id: randomUUID(),
      name: `Test Team ${this.counter}`,
      description: `Test team for integration testing ${this.counter}`,
      owner_id: randomUUID(),
      settings: JSON.stringify({ theme: 'dark', notifications: true }),
      created_at: Date.now(),
      updated_at: Date.now(),
      status: 'active',
      ...overrides
    };
  }

  static generateSession(userId: string, overrides: Partial<Session> = {}): Session {
    this.counter++;
    return {
      id: randomUUID(),
      uid: userId,
      title: `Test Session ${this.counter}`,
      session_type: 'ask',
      started_at: Date.now(),
      ended_at: null,
      sync_state: 'clean',
      updated_at: Date.now(),
      ...overrides
    };
  }

  static generateTeamMember(teamId: string, userId: string, overrides: Partial<TeamMember> = {}): TeamMember {
    return {
      id: randomUUID(),
      team_id: teamId,
      user_id: userId,
      role: 'member',
      joined_at: Date.now(),
      status: 'active',
      permissions: JSON.stringify(['read', 'write']),
      ...overrides
    };
  }

  /**
   * Generate realistic test data variations with unique emails
   */
  static generateVariedUsers(count: number): User[] {
    const users: User[] = [];
    const roles = ['admin', 'member', 'viewer'];
    const statuses = ['active', 'inactive', 'pending'];
    const domains = ['@company.com', '@organization.org', '@team.dev'];

    for (let i = 0; i < count; i++) {
      // Ensure unique emails by including counter and timestamp
      const uniqueId = `${this.counter}-${i}-${Date.now()}`;
      const user = this.generateUser({
        role: roles[i % roles.length] as any,
        status: statuses[i % statuses.length] as any,
        email: `user${uniqueId}${domains[i % domains.length]}`,
        display_name: i % 5 === 0 ? undefined : `User ${i}`, // Some users without display name
      });
      users.push(user);
    }
    return users;
  }

  /**
   * Generate realistic session data with different patterns
   */
  static generateVariedSessions(userId: string, count: number): Session[] {
    const sessions: Session[] = [];
    const types = ['ask', 'listen'] as const;
    const syncStates = ['clean', 'dirty', 'syncing', 'error'] as const;
    const baseTime = Date.now() - (count * 24 * 60 * 60 * 1000); // Spread over days

    for (let i = 0; i < count; i++) {
      const startTime = baseTime + (i * 24 * 60 * 60 * 1000);
      const session = this.generateSession(userId, {
        session_type: types[i % types.length],
        sync_state: syncStates[i % syncStates.length],
        started_at: startTime,
        ended_at: i % 3 === 0 ? startTime + (60 * 60 * 1000) : null, // Some ended sessions
        title: i % 4 === 0 ? undefined : `Session ${i}`, // Some without titles
        updated_at: startTime + (Math.random() * 60 * 60 * 1000)
      });
      sessions.push(session);
    }
    return sessions;
  }
}

/**
 * SQLite Test Database Manager
 */
export class SQLiteTestDatabase {
  public db: Database.Database;
  public dbPath: string;
  private tempDir: string;

  constructor(config: TestDatabaseConfig) {
    this.tempDir = config.tempDir || path.join(os.tmpdir(), `mindstream-test-${randomUUID()}`);
    this.dbPath = path.join(this.tempDir, `${config.name}.db`);
  }

  async setup(): Promise<void> {
    // Create temp directory
    await fs.mkdir(this.tempDir, { recursive: true });

    // Create database
    this.db = new Database(this.dbPath);

    // Configure database
    if (this.db) {
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('journal_mode = WAL');
    }

    // Create schema
    await this.createSchema();
  }

  async teardown(): Promise<void> {
    if (this.db) {
      this.db.close();
    }

    // Clean up temp files
    try {
      await fs.rm(this.tempDir, { recursive: true, force: true });
    } catch (error) {
      console.warn('Failed to clean up test database:', error);
    }
  }

  private async createSchema(): Promise<void> {
    const schema = `
      -- Users table
      CREATE TABLE IF NOT EXISTS users (
        uid TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT,
        created_at INTEGER NOT NULL DEFAULT (strftime('%s', 'now')),
        auto_update_enabled INTEGER NOT NULL DEFAULT 1,
        has_migrated_to_firebase INTEGER NOT NULL DEFAULT 0,
        team_id TEXT,
        role TEXT NOT NULL DEFAULT 'member',
        permissions TEXT, -- JSON string for flexible permissions
        last_active_at INTEGER,
        status TEXT NOT NULL DEFAULT 'active',
        updated_at INTEGER,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL
      );

      -- Teams table
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        owner_id TEXT NOT NULL,
        settings TEXT,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        FOREIGN KEY (owner_id) REFERENCES users(uid) ON DELETE CASCADE
      );

      -- Sessions table
      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        title TEXT,
        session_type TEXT NOT NULL DEFAULT 'ask',
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'clean',
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
      );

      -- Team members table
      CREATE TABLE IF NOT EXISTS team_members (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        joined_at INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        permissions TEXT,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE,
        UNIQUE(team_id, user_id)
      );

      -- Transcripts table
      CREATE TABLE IF NOT EXISTS transcripts (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        content TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        confidence REAL,
        speaker TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );

      -- AI messages table
      CREATE TABLE IF NOT EXISTS ai_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        model TEXT,
        tokens_used INTEGER,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );

      -- Summaries table
      CREATE TABLE IF NOT EXISTS summaries (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        content TEXT NOT NULL,
        summary_type TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        model TEXT,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );

      -- Additional required tables from production schema
      CREATE TABLE IF NOT EXISTS prompt_presets (
        id TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        title TEXT NOT NULL,
        prompt TEXT NOT NULL,
        is_default INTEGER NOT NULL,
        created_at INTEGER,
        sync_state TEXT DEFAULT 'clean'
      );

      CREATE TABLE IF NOT EXISTS ollama_models (
        name TEXT PRIMARY KEY,
        size TEXT NOT NULL,
        installed INTEGER DEFAULT 0,
        installing INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS whisper_models (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        size TEXT NOT NULL,
        installed INTEGER DEFAULT 0,
        installing INTEGER DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS provider_settings (
        provider TEXT NOT NULL,
        api_key TEXT,
        selected_llm_model TEXT,
        selected_stt_model TEXT,
        is_active_llm INTEGER DEFAULT 0,
        is_active_stt INTEGER DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER,
        PRIMARY KEY (provider)
      );

      CREATE TABLE IF NOT EXISTS shortcuts (
        action TEXT PRIMARY KEY,
        accelerator TEXT NOT NULL,
        created_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS permissions (
        uid TEXT PRIMARY KEY,
        keychain_completed INTEGER DEFAULT 0
      );

      -- Schema migrations table for version tracking
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL,
        description TEXT
      );

      -- Insert current schema version
      INSERT OR REPLACE INTO schema_migrations (version, applied_at, description)
      VALUES (2, strftime('%s', 'now'), 'Test schema synchronized with production');

      -- Create indexes for performance
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_team_id ON users(team_id);
      CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
      CREATE INDEX IF NOT EXISTS idx_users_last_active ON users(last_active_at);
      CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid);
      CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions(started_at);
      CREATE INDEX IF NOT EXISTS idx_sessions_sync_state ON sessions(sync_state);
      CREATE INDEX IF NOT EXISTS idx_team_members_team_id ON team_members(team_id);
      CREATE INDEX IF NOT EXISTS idx_team_members_user_id ON team_members(user_id);
      CREATE INDEX IF NOT EXISTS idx_transcripts_session_id ON transcripts(session_id);
      CREATE INDEX IF NOT EXISTS idx_ai_messages_session_id ON ai_messages(session_id);
      CREATE INDEX IF NOT EXISTS idx_summaries_session_id ON summaries(session_id);
    `;

    this.db.exec(schema);
  }

  /**
   * Seed database with test data
   */
  async seedTestData(): Promise<{
    users: User[];
    teams: Team[];
    sessions: Session[];
    teamMembers: TeamMember[];
  }> {
    // Generate test data - users first without team_id to avoid FK constraints
    const users = TestDataGenerator.generateVariedUsers(5);
    const teams = [
      TestDataGenerator.generateTeam({ owner_id: users[0].uid }),
      TestDataGenerator.generateTeam({ owner_id: users[1].uid })
    ];
    
    // Don't assign team_id initially to avoid foreign key constraint errors
    // We'll update users after teams are inserted

    const sessions = [
      ...TestDataGenerator.generateVariedSessions(users[0].uid, 3),
      ...TestDataGenerator.generateVariedSessions(users[1].uid, 2),
      ...TestDataGenerator.generateVariedSessions(users[2].uid, 4)
    ];

    const teamMembers = [
      TestDataGenerator.generateTeamMember(teams[0].id, users[1].uid, { role: 'admin' }),
      TestDataGenerator.generateTeamMember(teams[0].id, users[2].uid, { role: 'member' }),
      TestDataGenerator.generateTeamMember(teams[1].id, users[3].uid, { role: 'member' })
    ];

    // Insert data using transactions
    const insertData = this.db.transaction(() => {
      // Insert users
      const insertUser = this.db.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, auto_update_enabled, 
                          has_migrated_to_firebase, team_id, role, permissions, 
                          last_active_at, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      users.forEach(user => {
        insertUser.run(
          user.uid, user.email, user.display_name, user.created_at,
          user.auto_update_enabled, user.has_migrated_to_firebase,
          user.team_id, user.role, user.permissions, user.last_active_at,
          user.status, user.updated_at
        );
      });

      // Insert teams
      const insertTeam = this.db.prepare(`
        INSERT INTO teams (id, name, description, owner_id, settings, created_at, updated_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      teams.forEach(team => {
        insertTeam.run(
          team.id, team.name, team.description, team.owner_id,
          team.settings, team.created_at, team.updated_at, team.status
        );
      });

      // Insert sessions
      const insertSession = this.db.prepare(`
        INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      sessions.forEach(session => {
        insertSession.run(
          session.id, session.uid, session.title, session.session_type,
          session.started_at, session.ended_at, session.sync_state, session.updated_at
        );
      });

      // Update users with team_id after teams are inserted
      const updateUser = this.db.prepare(`
        UPDATE users SET team_id = ?, updated_at = ? WHERE uid = ?
      `);
      
      // Assign users to teams
      updateUser.run(teams[0].id, Date.now(), users[1].uid);
      updateUser.run(teams[0].id, Date.now(), users[2].uid);
      updateUser.run(teams[1].id, Date.now(), users[3].uid);
      
      // Insert team members
      const insertTeamMember = this.db.prepare(`
        INSERT INTO team_members (id, team_id, user_id, role, joined_at, status, permissions)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      teamMembers.forEach(member => {
        insertTeamMember.run(
          member.id, member.team_id, member.user_id, member.role,
          member.joined_at, member.status, member.permissions
        );
      });
    });

    insertData();

    return { users, teams, sessions, teamMembers };
  }

  /**
   * Clear all data from tables
   */
  async clearData(): Promise<void> {
    const clearAll = this.db.transaction(() => {
      // Clear in reverse dependency order
      this.db.exec('DELETE FROM summaries');
      this.db.exec('DELETE FROM ai_messages');
      this.db.exec('DELETE FROM transcripts');
      this.db.exec('DELETE FROM team_members');
      this.db.exec('DELETE FROM sessions');
      this.db.exec('DELETE FROM prompt_presets');
      this.db.exec('DELETE FROM permissions');
      this.db.exec('DELETE FROM teams');
      this.db.exec('DELETE FROM users');
      this.db.exec('DELETE FROM ollama_models');
      this.db.exec('DELETE FROM whisper_models');
      this.db.exec('DELETE FROM provider_settings');
      this.db.exec('DELETE FROM shortcuts');
    });
    clearAll();
  }

  /**
   * Simulate database corruption for error testing
   */
  async simulateCorruption(): Promise<void> {
    // Write invalid data to corrupt the database
    await fs.writeFile(this.dbPath, 'CORRUPTED_DATA', { flag: 'a' });
  }

  /**
   * Get table row counts for verification
   */
  getTableCounts(): Record<string, number> {
    const tables = [
      'users', 'teams', 'sessions', 'team_members', 'transcripts', 'ai_messages', 'summaries',
      'prompt_presets', 'ollama_models', 'whisper_models', 'provider_settings', 'shortcuts', 
      'permissions', 'schema_migrations'
    ];
    const counts: Record<string, number> = {};
    
    tables.forEach(table => {
      try {
        const result = this.db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get() as { count: number };
        counts[table] = result.count;
      } catch (error) {
        // Table might not exist in some test setups
        counts[table] = 0;
      }
    });
    
    return counts;
  }
}

/**
 * Supabase Test Environment Manager
 */
export class SupabaseTestEnvironment {
  private client: any;
  private config: {
    url?: string;
    anonKey?: string;
    serviceKey?: string;
  };

  constructor() {
    this.config = {
      url: process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL,
      anonKey: process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY
    };
  }

  /**
   * Check if Supabase is available for testing
   */
  isAvailable(): boolean {
    return !!(this.config.url && (this.config.anonKey || this.config.serviceKey));
  }

  /**
   * Setup Supabase client for testing
   */
  async setup(): Promise<boolean> {
    if (!this.isAvailable()) {
      console.warn('Supabase not available for testing - missing credentials');
      return false;
    }

    try {
      this.client = createClient(this.config.url!, this.config.anonKey!);
      
      // Test connection
      const { error } = await this.client.from('users').select('*').limit(1);
      if (error && error.code !== 'PGRST116') { // PGRST116 = relation does not exist, which is fine
        console.warn('Supabase connection test failed:', error.message);
        return false;
      }
      
      return true;
    } catch (error) {
      console.warn('Failed to setup Supabase client:', error);
      return false;
    }
  }

  /**
   * Get Supabase client for testing
   */
  getClient() {
    return this.client;
  }

  /**
   * Create test schema if needed
   */
  async createTestSchema(): Promise<void> {
    if (!this.client) {
      throw new Error('Supabase client not initialized');
    }

    // Note: In a real test environment, you'd use service role key
    // to create tables via SQL. For now, this is a placeholder.
    console.log('Supabase test schema creation - would require service role key');
  }

  /**
   * Clean up test data
   */
  async cleanup(): Promise<void> {
    if (!this.client) return;

    try {
      // Note: This would require proper permissions
      // In a real test environment, you'd clean up test data
      console.log('Supabase test cleanup - would clean test data');
    } catch (error) {
      console.warn('Supabase cleanup failed:', error);
    }
  }

  /**
   * Test Supabase auth functionality
   */
  async testAuthFlow(): Promise<{
    signUp: boolean;
    signIn: boolean;
    getUser: boolean;
    signOut: boolean;
  }> {
    if (!this.client) {
      throw new Error('Supabase client not initialized');
    }

    const testEmail = `test-${randomUUID()}@mindstream-test.local`;
    const testPassword = 'TestPassword123!';
    
    const results = {
      signUp: false,
      signIn: false,
      getUser: false,
      signOut: false
    };

    try {
      // Test sign up
      const { data: signUpData, error: signUpError } = await this.client.auth.signUp({
        email: testEmail,
        password: testPassword
      });
      results.signUp = !signUpError;

      if (signUpData?.user) {
        // Test get user
        const { data: userData, error: userError } = await this.client.auth.getUser();
        results.getUser = !userError && !!userData?.user;

        // Test sign out
        const { error: signOutError } = await this.client.auth.signOut();
        results.signOut = !signOutError;
      }
    } catch (error) {
      console.warn('Supabase auth test failed:', error);
    }

    return results;
  }
}

/**
 * Test Environment Manager
 */
export class TestEnvironmentManager {
  private sqliteDb?: SQLiteTestDatabase;
  private supabaseEnv?: SupabaseTestEnvironment;

  /**
   * Setup complete test environment
   */
  async setup(config: {
    sqlite?: TestDatabaseConfig;
    supabase?: boolean;
  } = {}): Promise<{
    sqlite?: SQLiteTestDatabase;
    supabase?: SupabaseTestEnvironment;
  }> {
    const env: any = {};

    // Setup SQLite if requested
    if (config.sqlite) {
      this.sqliteDb = new SQLiteTestDatabase(config.sqlite);
      await this.sqliteDb.setup();
      env.sqlite = this.sqliteDb;
    }

    // Setup Supabase if requested and available
    if (config.supabase) {
      this.supabaseEnv = new SupabaseTestEnvironment();
      const available = await this.supabaseEnv.setup();
      if (available) {
        env.supabase = this.supabaseEnv;
      }
    }

    return env;
  }

  /**
   * Teardown test environment
   */
  async teardown(): Promise<void> {
    if (this.sqliteDb) {
      await this.sqliteDb.teardown();
    }
    
    if (this.supabaseEnv) {
      await this.supabaseEnv.cleanup();
    }
  }

  /**
   * Get test environment status
   */
  getStatus(): {
    sqlite: boolean;
    supabase: boolean;
  } {
    return {
      sqlite: !!this.sqliteDb,
      supabase: !!this.supabaseEnv
    };
  }
}

export default TestEnvironmentManager;