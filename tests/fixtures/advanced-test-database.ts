/**
 * Advanced Test Database Infrastructure
 * 
 * Comprehensive database testing utilities supporting multiple database backends
 * with advanced features for isolation, performance testing, and realistic scenarios.
 */

import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import Database from 'better-sqlite3';
import { createClient } from '@supabase/supabase-js';
import { AdvancedTestDataGenerator, TestDatabaseConfig, TestDataOptions, TestEnvironmentMetadata, PerformanceTestConfig } from './database-fixtures';
import type { Database as DatabaseSchema } from '@mindstream/types';

/**
 * Multi-database test configuration
 */
export interface MultiDatabaseTestConfig {
  sqlite?: TestDatabaseConfig;
  supabase?: {
    url?: string;
    anonKey?: string;
    serviceKey?: string;
    projectRef?: string;
    schema?: string;
  };
  trailbase?: {
    url?: string;
    apiKey?: string;
    database?: string;
  };
  pglite?: {
    dataDir?: string;
    extensions?: string[];
  };
}

/**
 * Test isolation levels for database operations
 */
export type TestIsolationLevel = 'none' | 'transaction' | 'database' | 'schema' | 'connection';

/**
 * Advanced SQLite Test Database with enhanced features
 */
export class AdvancedSQLiteTestDatabase {
  public db: Database.Database;
  public dbPath: string;
  private tempDir: string;
  private config: TestDatabaseConfig;
  private metadata: TestEnvironmentMetadata;
  private isolationLevel: TestIsolationLevel;
  private transactionStack: string[] = [];

  constructor(config: TestDatabaseConfig, isolationLevel: TestIsolationLevel = 'database') {
    this.config = config;
    this.isolationLevel = isolationLevel;
    this.tempDir = config.tempDir || path.join(os.tmpdir(), `mindstream-test-${randomUUID()}`);
    this.dbPath = path.join(this.tempDir, `${config.name}.db`);
    
    this.metadata = {
      created_at: Date.now(),
      test_run_id: randomUUID(),
      database_type: 'sqlite',
      schema_version: '1.0.0',
      data_size: 'small',
      features_enabled: ['foreign_keys', 'wal_mode', 'transactions'],
      isolation_level: isolationLevel
    };
  }

  /**
   * Setup database with advanced configuration
   */
  async setup(): Promise<void> {
    try {
      // Create temp directory
      await fs.mkdir(this.tempDir, { recursive: true });

      // Create database with timeout
      const setupPromise = new Promise<void>((resolve, reject) => {
        try {
          this.db = new Database(this.dbPath);
          resolve();
        } catch (error) {
          reject(error);
        }
      });

      const timeout = this.config.initTimeout || 10000;
      await Promise.race([
        setupPromise,
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Database initialization timeout')), timeout)
        )
      ]);

      // Configure database with enhanced settings
      await this.configurePragmas();
      
      // Create comprehensive schema
      await this.createAdvancedSchema();
      
      // Setup performance monitoring
      await this.setupPerformanceMonitoring();
      
      console.log(`✅ Advanced SQLite test database initialized: ${this.dbPath}`);
    } catch (error) {
      console.error('❌ Failed to setup advanced SQLite database:', error);
      throw error;
    }
  }

  /**
   * Configure advanced SQLite pragmas
   */
  private async configurePragmas(): Promise<void> {
    const defaultPragmas = {
      foreign_keys: 'ON',
      journal_mode: this.config.enableWAL !== false ? 'WAL' : 'DELETE',
      synchronous: 'NORMAL',
      cache_size: '-64000', // 64MB cache
      temp_store: 'MEMORY',
      mmap_size: '268435456', // 256MB mmap
      optimize: null, // Run PRAGMA optimize
      wal_autocheckpoint: '1000',
      journal_size_limit: '67108864', // 64MB journal limit
      ...this.config.pragmas
    };

    for (const [pragma, value] of Object.entries(defaultPragmas)) {
      if (value !== null) {
        this.db.pragma(`${pragma} = ${value}`);
      } else {
        this.db.pragma(pragma);
      }
    }
  }

  /**
   * Create comprehensive database schema with all tables
   */
  private async createAdvancedSchema(): Promise<void> {
    const schema = `
      -- Enable foreign key support
      PRAGMA foreign_keys = ON;
      
      -- Users table with enhanced fields (matching production schema)
      CREATE TABLE IF NOT EXISTS users (
        uid TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        auto_update_enabled INTEGER NOT NULL DEFAULT 1,
        has_migrated_to_firebase INTEGER NOT NULL DEFAULT 0,
        team_id TEXT,
        role TEXT NOT NULL DEFAULT 'member',
        permissions TEXT, -- JSON string
        last_active_at INTEGER,
        status TEXT NOT NULL DEFAULT 'active',
        updated_at INTEGER, -- Missing column added to match production
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE SET NULL
      );

      -- Teams table
      CREATE TABLE IF NOT EXISTS teams (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT,
        owner_id TEXT NOT NULL,
        settings TEXT, -- JSON string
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
        started_at INTEGER,
        ended_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'clean',
        updated_at INTEGER,
        FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
      );

      -- AI Messages table
      CREATE TABLE IF NOT EXISTS ai_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        sent_at INTEGER,
        role TEXT,
        content TEXT,
        tokens INTEGER,
        model TEXT,
        created_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'clean',
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );

      -- Transcripts table
      CREATE TABLE IF NOT EXISTS transcripts (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        start_at INTEGER,
        end_at INTEGER,
        speaker TEXT,
        text TEXT,
        lang TEXT,
        created_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'clean',
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );

      -- Summaries table
      CREATE TABLE IF NOT EXISTS summaries (
        session_id TEXT PRIMARY KEY,
        generated_at INTEGER,
        model TEXT,
        text TEXT,
        tldr TEXT,
        bullet_json TEXT,
        action_json TEXT,
        tokens_used INTEGER,
        updated_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'clean',
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
      );

      -- Team Members table
      CREATE TABLE IF NOT EXISTS team_members (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'member',
        permissions TEXT, -- JSON string
        invited_by TEXT,
        joined_at INTEGER NOT NULL,
        last_active_at INTEGER,
        status TEXT NOT NULL DEFAULT 'active',
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE,
        FOREIGN KEY (invited_by) REFERENCES users(uid) ON DELETE SET NULL,
        UNIQUE(team_id, user_id)
      );

      -- Team Activity Logs table
      CREATE TABLE IF NOT EXISTS team_activity_logs (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        user_id TEXT NOT NULL,
        action TEXT NOT NULL,
        resource_type TEXT,
        resource_id TEXT,
        metadata TEXT, -- JSON string
        ip_address TEXT,
        user_agent TEXT,
        created_at INTEGER NOT NULL,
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
        participants TEXT, -- JSON array
        session_type TEXT NOT NULL DEFAULT 'ask',
        settings TEXT, -- JSON string
        status TEXT NOT NULL DEFAULT 'active',
        started_at INTEGER NOT NULL,
        ended_at INTEGER,
        last_activity_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'clean',
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
        FOREIGN KEY (creator_id) REFERENCES users(uid) ON DELETE CASCADE
      );

      -- Integrations table
      CREATE TABLE IF NOT EXISTS integrations (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        provider TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        config TEXT NOT NULL, -- JSON config (encrypted)
        auth_type TEXT NOT NULL,
        auth_data TEXT, -- Encrypted auth credentials
        webhook_url TEXT,
        webhook_secret TEXT,
        status TEXT NOT NULL DEFAULT 'active',
        last_sync_at INTEGER,
        next_sync_at INTEGER,
        sync_frequency INTEGER DEFAULT 3600,
        rate_limit_per_minute INTEGER DEFAULT 60,
        retry_count INTEGER DEFAULT 0,
        last_error TEXT,
        created_by TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE
      );

      -- AI Providers table
      CREATE TABLE IF NOT EXISTS ai_providers (
        id TEXT PRIMARY KEY,
        team_id TEXT NOT NULL,
        created_by TEXT NOT NULL,
        name TEXT NOT NULL,
        provider_type TEXT NOT NULL,
        base_url TEXT,
        api_key_encrypted TEXT,
        model_config TEXT, -- JSON string
        is_active INTEGER NOT NULL DEFAULT 0,
        is_shared INTEGER NOT NULL DEFAULT 0,
        last_health_check INTEGER,
        health_status TEXT DEFAULT 'unknown',
        health_details TEXT, -- JSON string
        usage_stats TEXT, -- JSON string
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE
      );

      -- Provider Usage Logs table
      CREATE TABLE IF NOT EXISTS provider_usage_logs (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL,
        session_id TEXT,
        user_id TEXT NOT NULL,
        model_used TEXT,
        prompt_tokens INTEGER DEFAULT 0,
        completion_tokens INTEGER DEFAULT 0,
        total_tokens INTEGER DEFAULT 0,
        response_time_ms INTEGER,
        status TEXT NOT NULL,
        error_message TEXT,
        created_at INTEGER NOT NULL,
        FOREIGN KEY (provider_id) REFERENCES ai_providers(id) ON DELETE CASCADE,
        FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE SET NULL,
        FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE
      );

      -- Performance optimization indexes
      CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
      CREATE INDEX IF NOT EXISTS idx_users_team_id ON users(team_id);
      CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
      CREATE INDEX IF NOT EXISTS idx_users_last_active ON users(last_active_at);
      
      CREATE INDEX IF NOT EXISTS idx_teams_owner_id ON teams(owner_id);
      CREATE INDEX IF NOT EXISTS idx_teams_status ON teams(status);
      CREATE INDEX IF NOT EXISTS idx_teams_created_at ON teams(created_at);
      
      CREATE INDEX IF NOT EXISTS idx_sessions_uid ON sessions(uid);
      CREATE INDEX IF NOT EXISTS idx_sessions_started_at ON sessions(started_at);
      CREATE INDEX IF NOT EXISTS idx_sessions_sync_state ON sessions(sync_state);
      CREATE INDEX IF NOT EXISTS idx_sessions_type ON sessions(session_type);
      
      CREATE INDEX IF NOT EXISTS idx_ai_messages_session_id ON ai_messages(session_id);
      CREATE INDEX IF NOT EXISTS idx_ai_messages_created_at ON ai_messages(created_at);
      CREATE INDEX IF NOT EXISTS idx_ai_messages_role ON ai_messages(role);
      
      CREATE INDEX IF NOT EXISTS idx_transcripts_session_id ON transcripts(session_id);
      CREATE INDEX IF NOT EXISTS idx_transcripts_start_at ON transcripts(start_at);
      
      CREATE INDEX IF NOT EXISTS idx_team_members_team_id ON team_members(team_id);
      CREATE INDEX IF NOT EXISTS idx_team_members_user_id ON team_members(user_id);
      CREATE INDEX IF NOT EXISTS idx_team_members_role ON team_members(role);
      
      CREATE INDEX IF NOT EXISTS idx_team_activity_team_id ON team_activity_logs(team_id);
      CREATE INDEX IF NOT EXISTS idx_team_activity_user_id ON team_activity_logs(user_id);
      CREATE INDEX IF NOT EXISTS idx_team_activity_created_at ON team_activity_logs(created_at);
      CREATE INDEX IF NOT EXISTS idx_team_activity_action ON team_activity_logs(action);
      
      CREATE INDEX IF NOT EXISTS idx_collaboration_team_id ON collaboration_sessions(team_id);
      CREATE INDEX IF NOT EXISTS idx_collaboration_session_id ON collaboration_sessions(session_id);
      CREATE INDEX IF NOT EXISTS idx_collaboration_status ON collaboration_sessions(status);
      
      CREATE INDEX IF NOT EXISTS idx_integrations_team_id ON integrations(team_id);
      CREATE INDEX IF NOT EXISTS idx_integrations_provider ON integrations(provider);
      CREATE INDEX IF NOT EXISTS idx_integrations_status ON integrations(status);
      
      CREATE INDEX IF NOT EXISTS idx_ai_providers_team_id ON ai_providers(team_id);
      CREATE INDEX IF NOT EXISTS idx_ai_providers_type ON ai_providers(provider_type);
      CREATE INDEX IF NOT EXISTS idx_ai_providers_active ON ai_providers(is_active);
      
      CREATE INDEX IF NOT EXISTS idx_usage_logs_provider_id ON provider_usage_logs(provider_id);
      CREATE INDEX IF NOT EXISTS idx_usage_logs_user_id ON provider_usage_logs(user_id);
      CREATE INDEX IF NOT EXISTS idx_usage_logs_created_at ON provider_usage_logs(created_at);

      -- Additional tables from production schema
      CREATE TABLE IF NOT EXISTS prompt_presets (
        id TEXT PRIMARY KEY,
        uid TEXT NOT NULL,
        title TEXT NOT NULL,
        prompt TEXT NOT NULL,
        is_default INTEGER NOT NULL,
        created_at INTEGER,
        sync_state TEXT NOT NULL DEFAULT 'clean'
      );

      CREATE TABLE IF NOT EXISTS ollama_models (
        name TEXT PRIMARY KEY,
        size TEXT NOT NULL,
        installed INTEGER NOT NULL DEFAULT 0,
        installing INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS whisper_models (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        size TEXT NOT NULL,
        installed INTEGER NOT NULL DEFAULT 0,
        installing INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS provider_settings (
        provider TEXT PRIMARY KEY,
        api_key TEXT,
        selected_llm_model TEXT,
        selected_stt_model TEXT,
        is_active_llm INTEGER NOT NULL DEFAULT 0,
        is_active_stt INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER,
        updated_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS shortcuts (
        action TEXT PRIMARY KEY,
        accelerator TEXT NOT NULL,
        created_at INTEGER
      );

      CREATE TABLE IF NOT EXISTS permissions (
        uid TEXT PRIMARY KEY,
        keychain_completed INTEGER NOT NULL DEFAULT 0
      );

      -- Schema migrations table for version tracking
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL,
        description TEXT
      );

      -- Insert current schema version
      INSERT OR REPLACE INTO schema_migrations (version, applied_at, description)
      VALUES (2, unixepoch(), 'Advanced test schema synchronized with production');

      -- Views for common queries
      CREATE VIEW IF NOT EXISTS active_team_members AS
      SELECT tm.*, u.email, u.display_name, u.last_active_at as user_last_active
      FROM team_members tm
      JOIN users u ON tm.user_id = u.uid
      WHERE tm.status = 'active' AND u.status = 'active';

      CREATE VIEW IF NOT EXISTS recent_sessions AS
      SELECT s.*, u.email, u.display_name
      FROM sessions s
      JOIN users u ON s.uid = u.uid
      WHERE s.started_at > unixepoch() - 86400; -- Last 24 hours

      CREATE VIEW IF NOT EXISTS team_statistics AS
      SELECT 
        t.id as team_id,
        t.name as team_name,
        COUNT(DISTINCT tm.user_id) as member_count,
        COUNT(DISTINCT s.id) as session_count,
        MAX(s.started_at) as last_session_at
      FROM teams t
      LEFT JOIN team_members tm ON t.id = tm.team_id AND tm.status = 'active'
      LEFT JOIN sessions s ON tm.user_id = s.uid
      WHERE t.status = 'active'
      GROUP BY t.id, t.name;
    `;

    this.db.exec(schema);
    console.log('✅ Advanced database schema created successfully');
  }

  /**
   * Setup performance monitoring and statistics
   */
  private async setupPerformanceMonitoring(): Promise<void> {
    // Enable query statistics
    this.db.pragma('stats = ON');
    
    // Create performance tracking table
    const perfSchema = `
      CREATE TABLE IF NOT EXISTS test_performance_metrics (
        id TEXT PRIMARY KEY,
        test_name TEXT NOT NULL,
        operation_type TEXT NOT NULL,
        record_count INTEGER NOT NULL,
        execution_time_ms INTEGER NOT NULL,
        memory_used_mb REAL,
        cpu_usage_percent REAL,
        timestamp INTEGER NOT NULL,
        metadata TEXT -- JSON
      );
      
      CREATE INDEX IF NOT EXISTS idx_perf_test_name ON test_performance_metrics(test_name);
      CREATE INDEX IF NOT EXISTS idx_perf_timestamp ON test_performance_metrics(timestamp);
    `;
    
    this.db.exec(perfSchema);
  }

  /**
   * Begin transaction with savepoint for nested transactions
   */
  beginTransaction(name?: string): string {
    const transactionName = name || `sp_${randomUUID().substr(0, 8)}`;
    
    if (this.transactionStack.length === 0) {
      this.db.exec('BEGIN IMMEDIATE');
    } else {
      this.db.exec(`SAVEPOINT ${transactionName}`);
    }
    
    this.transactionStack.push(transactionName);
    return transactionName;
  }

  /**
   * Commit transaction or release savepoint
   */
  commitTransaction(name?: string): void {
    if (this.transactionStack.length === 0) {
      throw new Error('No active transaction to commit');
    }
    
    const transactionName = name || this.transactionStack[this.transactionStack.length - 1];
    const index = this.transactionStack.indexOf(transactionName);
    
    if (index === -1) {
      throw new Error(`Transaction ${transactionName} not found`);
    }
    
    if (index === 0) {
      this.db.exec('COMMIT');
    } else {
      this.db.exec(`RELEASE SAVEPOINT ${transactionName}`);
    }
    
    this.transactionStack.splice(index);
  }

  /**
   * Rollback transaction or to savepoint
   */
  rollbackTransaction(name?: string): void {
    if (this.transactionStack.length === 0) {
      throw new Error('No active transaction to rollback');
    }
    
    const transactionName = name || this.transactionStack[this.transactionStack.length - 1];
    const index = this.transactionStack.indexOf(transactionName);
    
    if (index === -1) {
      throw new Error(`Transaction ${transactionName} not found`);
    }
    
    if (index === 0) {
      this.db.exec('ROLLBACK');
      this.transactionStack = [];
    } else {
      this.db.exec(`ROLLBACK TO SAVEPOINT ${transactionName}`);
      this.transactionStack.splice(index);
    }
  }

  /**
   * Seed database with comprehensive test data
   */
  async seedComprehensiveData(options: TestDataOptions = {}): Promise<{
    users: any[];
    teams: any[];
    sessions: any[];
    messages: any[];
    transcripts: any[];
    summaries: any[];
    teamMembers: any[];
    integrations: any[];
  }> {
    const {
      userCount = 10,
      teamCount = 3,
      sessionCount = 20,
      messagesPerSession = 5,
      transcriptsPerSession = 3,
      integrationCount = 2,
      timeSpanDays = 30,
      includeEdgeCases = true,
      seedValue
    } = options;

    if (seedValue) {
      AdvancedTestDataGenerator.setSeed(seedValue);
    }

    const data = {
      users: [] as any[],
      teams: [] as any[],
      sessions: [] as any[],
      messages: [] as any[],
      transcripts: [] as any[],
      summaries: [] as any[],
      teamMembers: [] as any[],
      integrations: [] as any[]
    };

    const transaction = this.beginTransaction('seed_data');
    
    try {
      // Generate users
      for (let i = 0; i < userCount; i++) {
        const user = AdvancedTestDataGenerator.generateRealisticUser();
        data.users.push(user);
      }

      // Generate teams
      for (let i = 0; i < teamCount; i++) {
        const owner = data.users[i % data.users.length];
        const team = AdvancedTestDataGenerator.generateRealisticTeam(owner.uid);
        data.teams.push(team);
      }

      // Assign users to teams
      for (let i = 1; i < data.users.length; i++) {
        const user = data.users[i];
        const team = data.teams[i % data.teams.length];
        user.team_id = team.id;
        
        const teamMember = {
          id: randomUUID(),
          team_id: team.id,
          user_id: user.uid,
          role: i % 3 === 0 ? 'admin' : 'member',
          permissions: JSON.stringify(['read', 'write']),
          invited_by: team.owner_id,
          joined_at: Date.now() - Math.floor(Math.random() * timeSpanDays * 24 * 60 * 60 * 1000),
          last_active_at: Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000),
          status: 'active'
        };
        data.teamMembers.push(teamMember);
      }

      // Generate sessions
      for (let i = 0; i < sessionCount; i++) {
        const user = data.users[i % data.users.length];
        const session = AdvancedTestDataGenerator.generateRealisticSession(user.uid);
        data.sessions.push(session);

        // Generate messages for each session
        for (let j = 0; j < messagesPerSession; j++) {
          const message = AdvancedTestDataGenerator.generateRealisticAIMessage(session.id);
          data.messages.push(message);
        }

        // Generate transcripts for each session
        for (let k = 0; k < transcriptsPerSession; k++) {
          const transcript = AdvancedTestDataGenerator.generateRealisticTranscript(session.id);
          data.transcripts.push(transcript);
        }

        // Generate summary for session (50% chance)
        if (Math.random() > 0.5) {
          const summary = AdvancedTestDataGenerator.generateRealisticSummary(session.id);
          data.summaries.push(summary);
        }
      }

      // Insert all data using prepared statements
      await this.insertDataWithPreparedStatements(data);

      // Include edge cases if requested
      if (includeEdgeCases) {
        const edgeData = AdvancedTestDataGenerator.generateEdgeCaseData();
        await this.insertEdgeCaseData(edgeData);
      }

      this.commitTransaction(transaction);
      console.log(`✅ Seeded database with comprehensive test data:
        - Users: ${data.users.length}
        - Teams: ${data.teams.length}
        - Sessions: ${data.sessions.length}
        - Messages: ${data.messages.length}
        - Transcripts: ${data.transcripts.length}
        - Summaries: ${data.summaries.length}
        - Team Members: ${data.teamMembers.length}`);

    } catch (error) {
      this.rollbackTransaction(transaction);
      console.error('❌ Failed to seed database:', error);
      throw error;
    }

    return data;
  }

  /**
   * Insert data using prepared statements for performance
   */
  private async insertDataWithPreparedStatements(data: any): Promise<void> {
    // Prepare statements
    const statements = {
      user: this.db.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, auto_update_enabled, 
                          has_migrated_to_firebase, team_id, role, permissions, 
                          last_active_at, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `),
      team: this.db.prepare(`
        INSERT INTO teams (id, name, description, owner_id, settings, created_at, updated_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `),
      session: this.db.prepare(`
        INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `),
      message: this.db.prepare(`
        INSERT INTO ai_messages (id, session_id, sent_at, role, content, tokens, model, created_at, sync_state)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `),
      transcript: this.db.prepare(`
        INSERT INTO transcripts (id, session_id, start_at, end_at, speaker, text, lang, created_at, sync_state)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `),
      summary: this.db.prepare(`
        INSERT INTO summaries (session_id, generated_at, model, text, tldr, bullet_json, 
                              action_json, tokens_used, updated_at, sync_state)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `),
      teamMember: this.db.prepare(`
        INSERT INTO team_members (id, team_id, user_id, role, permissions, invited_by, 
                                 joined_at, last_active_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
    };

    // Insert users
    for (const user of data.users) {
      statements.user.run(
        user.uid, user.email, user.display_name, user.created_at,
        user.auto_update_enabled, user.has_migrated_to_firebase,
        user.team_id, user.role, user.permissions, user.last_active_at, 
        user.status, user.updated_at || Date.now()
      );
    }

    // Insert teams
    for (const team of data.teams) {
      statements.team.run(
        team.id, team.name, team.description, team.owner_id,
        team.settings, team.created_at, team.updated_at, team.status
      );
    }

    // Insert sessions
    for (const session of data.sessions) {
      statements.session.run(
        session.id, session.uid, session.title, session.session_type,
        session.started_at, session.ended_at, session.sync_state, session.updated_at
      );
    }

    // Insert messages
    for (const message of data.messages) {
      statements.message.run(
        message.id, message.session_id, message.sent_at, message.role,
        message.content, message.tokens, message.model, message.created_at, message.sync_state
      );
    }

    // Insert transcripts
    for (const transcript of data.transcripts) {
      statements.transcript.run(
        transcript.id, transcript.session_id, transcript.start_at, transcript.end_at,
        transcript.speaker, transcript.text, transcript.lang, transcript.created_at, transcript.sync_state
      );
    }

    // Insert summaries
    for (const summary of data.summaries) {
      statements.summary.run(
        summary.session_id, summary.generated_at, summary.model, summary.text,
        summary.tldr, summary.bullet_json, summary.action_json, summary.tokens_used,
        summary.updated_at, summary.sync_state
      );
    }

    // Insert team members
    for (const member of data.teamMembers) {
      statements.teamMember.run(
        member.id, member.team_id, member.user_id, member.role,
        member.permissions, member.invited_by, member.joined_at,
        member.last_active_at, member.status
      );
    }
  }

  /**
   * Insert edge case data for testing boundary conditions
   */
  private async insertEdgeCaseData(edgeData: any): Promise<void> {
    const statements = {
      user: this.db.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, auto_update_enabled, 
                          has_migrated_to_firebase, team_id, role, permissions, 
                          last_active_at, status, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `),
      session: this.db.prepare(`
        INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `),
      message: this.db.prepare(`
        INSERT INTO ai_messages (id, session_id, sent_at, role, content, tokens, model, created_at, sync_state)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `),
      transcript: this.db.prepare(`
        INSERT INTO transcripts (id, session_id, start_at, end_at, speaker, text, lang, created_at, sync_state)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
    };

    // Insert edge case users
    for (const user of edgeData.users) {
      statements.user.run(
        user.uid, user.email, user.display_name, user.created_at,
        user.auto_update_enabled, user.has_migrated_to_firebase,
        user.team_id, user.role, user.permissions, user.last_active_at, 
        user.status, user.updated_at || Date.now()
      );
    }

    // Insert edge case sessions
    for (const session of edgeData.sessions) {
      statements.session.run(
        session.id, session.uid, session.title, session.session_type,
        session.started_at, session.ended_at, session.sync_state, session.updated_at
      );
    }

    // Insert edge case messages
    for (const message of edgeData.messages) {
      statements.message.run(
        message.id, message.session_id, message.sent_at, message.role,
        message.content, message.tokens, message.model, message.created_at, message.sync_state
      );
    }

    // Insert edge case transcripts
    for (const transcript of edgeData.transcripts) {
      statements.transcript.run(
        transcript.id, transcript.session_id, transcript.start_at, transcript.end_at,
        transcript.speaker, transcript.text, transcript.lang, transcript.created_at, transcript.sync_state
      );
    }

    console.log('✅ Edge case data inserted successfully');
  }

  /**
   * Generate performance test data and measure insertion performance
   */
  async generatePerformanceData(config: PerformanceTestConfig): Promise<{
    insertionTime: number;
    recordsPerSecond: number;
    memoryUsed: number;
    data: any;
  }> {
    const startTime = Date.now();
    const startMemory = process.memoryUsage().heapUsed;

    console.log(`🚀 Generating performance test data: ${config.recordCount} records...`);
    
    const data = AdvancedTestDataGenerator.generatePerformanceData(config);
    
    const transaction = this.beginTransaction('performance_data');
    
    try {
      await this.insertDataWithPreparedStatements(data);
      this.commitTransaction(transaction);
      
      const endTime = Date.now();
      const endMemory = process.memoryUsage().heapUsed;
      
      const insertionTime = endTime - startTime;
      const recordsPerSecond = Math.round((config.recordCount / insertionTime) * 1000);
      const memoryUsed = Math.round((endMemory - startMemory) / 1024 / 1024 * 100) / 100;
      
      // Record performance metrics
      const perfMetric = {
        id: randomUUID(),
        test_name: 'performance_data_generation',
        operation_type: config.operationType,
        record_count: config.recordCount,
        execution_time_ms: insertionTime,
        memory_used_mb: memoryUsed,
        cpu_usage_percent: 0, // Would need additional monitoring
        timestamp: Date.now(),
        metadata: JSON.stringify({
          concurrent_operations: config.concurrentOperations,
          time_limit: config.timeLimit,
          memory_limit: config.memoryLimit
        })
      };
      
      this.db.prepare(`
        INSERT INTO test_performance_metrics 
        (id, test_name, operation_type, record_count, execution_time_ms, 
         memory_used_mb, cpu_usage_percent, timestamp, metadata)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        perfMetric.id, perfMetric.test_name, perfMetric.operation_type,
        perfMetric.record_count, perfMetric.execution_time_ms,
        perfMetric.memory_used_mb, perfMetric.cpu_usage_percent,
        perfMetric.timestamp, perfMetric.metadata
      );
      
      console.log(`✅ Performance data generated successfully:
        - Records: ${config.recordCount}
        - Time: ${insertionTime}ms
        - Rate: ${recordsPerSecond} records/sec
        - Memory: ${memoryUsed}MB`);
      
      return {
        insertionTime,
        recordsPerSecond,
        memoryUsed,
        data
      };
      
    } catch (error) {
      this.rollbackTransaction(transaction);
      throw error;
    }
  }

  /**
   * Get comprehensive database statistics
   */
  getDetailedStatistics(): {
    tableCounts: Record<string, number>;
    indexUsage: any[];
    queryStats: any[];
    storageInfo: any;
    performanceMetrics: any[];
  } {
    const tables = [
      'users', 'teams', 'sessions', 'ai_messages', 'transcripts', 'summaries',
      'team_members', 'team_activity_logs', 'collaboration_sessions',
      'integrations', 'ai_providers', 'provider_usage_logs',
      'prompt_presets', 'ollama_models', 'whisper_models', 'provider_settings', 
      'shortcuts', 'permissions', 'schema_migrations'
    ];
    
    const tableCounts: Record<string, number> = {};
    tables.forEach(table => {
      const result = this.db.prepare(`SELECT COUNT(*) as count FROM ${table}`).get() as { count: number };
      tableCounts[table] = result.count;
    });
    
    // Get index usage statistics
    const indexUsage = this.db.prepare(`
      SELECT name, tbl_name, sql FROM sqlite_master 
      WHERE type = 'index' AND name NOT LIKE 'sqlite_%'
      ORDER BY tbl_name, name
    `).all();
    
    // Get storage information
    const storageInfo = {
      pageSize: this.db.pragma('page_size', { simple: true }),
      pageCount: this.db.pragma('page_count', { simple: true }),
      freePages: this.db.pragma('freelist_count', { simple: true }),
      walMode: this.db.pragma('journal_mode', { simple: true }),
      foreignKeys: this.db.pragma('foreign_keys', { simple: true }),
      cacheSize: this.db.pragma('cache_size', { simple: true })
    };
    
    storageInfo.totalSize = storageInfo.pageSize * storageInfo.pageCount;
    storageInfo.usedSize = storageInfo.pageSize * (storageInfo.pageCount - storageInfo.freePages);
    
    // Get recent performance metrics
    const performanceMetrics = this.db.prepare(`
      SELECT * FROM test_performance_metrics 
      ORDER BY timestamp DESC LIMIT 10
    `).all();
    
    return {
      tableCounts,
      indexUsage,
      queryStats: [], // Would need query plan analysis
      storageInfo,
      performanceMetrics
    };
  }

  /**
   * Simulate various database corruption scenarios
   */
  async simulateCorruption(type: 'partial' | 'complete' | 'schema' | 'index'): Promise<void> {
    switch (type) {
      case 'partial':
        // Corrupt a small portion of the database file
        const buffer = Buffer.alloc(1024, 0xFF);
        await fs.appendFile(this.dbPath, buffer);
        break;
      
      case 'complete':
        // Overwrite database file with invalid data
        await fs.writeFile(this.dbPath, 'CORRUPTED_DATABASE_FILE');
        break;
      
      case 'schema':
        // Drop critical tables
        try {
          this.db.exec('DROP TABLE users');
        } catch (error) {
          // Expected to fail due to foreign key constraints
        }
        break;
      
      case 'index':
        // Corrupt indexes by dropping them
        this.db.exec('DROP INDEX IF EXISTS idx_users_email');
        this.db.exec('DROP INDEX IF EXISTS idx_sessions_uid');
        break;
    }
    
    console.log(`⚠️ Database corruption simulated: ${type}`);
  }

  /**
   * Clear all data from database tables
   */
  async clearAllData(): Promise<void> {
    const transaction = this.beginTransaction('clear_data');
    
    try {
      // Disable foreign key checks temporarily
      this.db.pragma('foreign_keys = OFF');
      
      // Clear data in reverse dependency order to avoid FK constraints
      const clearOrder = [
        'provider_usage_logs',
        'ai_providers',
        'integrations',
        'collaboration_sessions',
        'team_activity_logs',
        'team_members',
        'summaries',
        'transcripts',
        'ai_messages',
        'sessions',
        'prompt_presets',
        'permissions',
        'teams',
        'users',
        'ollama_models',
        'whisper_models',
        'provider_settings',
        'shortcuts',
        'test_performance_metrics'
      ];
      
      for (const table of clearOrder) {
        this.db.exec(`DELETE FROM ${table}`);
      }
      
      // Re-enable foreign key checks
      this.db.pragma('foreign_keys = ON');
      
      // Reset auto-increment counters if any
      this.db.exec('DELETE FROM sqlite_sequence');
      
      this.commitTransaction(transaction);
      console.log('✅ All data cleared from database');
      
    } catch (error) {
      this.rollbackTransaction(transaction);
      console.error('❌ Failed to clear database:', error);
      throw error;
    }
  }

  /**
   * Analyze query performance
   */
  analyzeQuery(query: string): {
    plan: any[];
    estimatedCost: number;
    usesIndex: boolean;
  } {
    const plan = this.db.prepare(`EXPLAIN QUERY PLAN ${query}`).all();
    
    // Analyze the query plan
    const usesIndex = plan.some((step: any) => 
      step.detail && step.detail.includes('USING INDEX')
    );
    
    // Estimate cost based on plan complexity
    const estimatedCost = plan.length * 10 + (usesIndex ? 0 : 100);
    
    return {
      plan,
      estimatedCost,
      usesIndex
    };
  }

  /**
   * Benchmark a specific query
   */
  benchmarkQuery(query: string, iterations: number = 100): {
    averageTime: number;
    minTime: number;
    maxTime: number;
    totalTime: number;
    iterations: number;
  } {
    const times: number[] = [];
    const statement = this.db.prepare(query);
    
    for (let i = 0; i < iterations; i++) {
      const start = process.hrtime.bigint();
      statement.all();
      const end = process.hrtime.bigint();
      times.push(Number(end - start) / 1000000); // Convert to milliseconds
    }
    
    const totalTime = times.reduce((sum, time) => sum + time, 0);
    const averageTime = totalTime / iterations;
    const minTime = Math.min(...times);
    const maxTime = Math.max(...times);
    
    return {
      averageTime,
      minTime,
      maxTime,
      totalTime,
      iterations
    };
  }

  /**
   * Enhanced teardown with cleanup verification
   */
  async teardown(): Promise<void> {
    try {
      // Rollback any pending transactions
      while (this.transactionStack.length > 0) {
        this.rollbackTransaction();
      }
      
      if (this.db) {
        // Run final optimization
        this.db.pragma('optimize');
        
        // Close database connection
        this.db.close();
      }

      // Clean up temporary files
      await fs.rm(this.tempDir, { recursive: true, force: true });
      
      console.log(`✅ Advanced SQLite test database cleaned up: ${this.dbPath}`);
    } catch (error) {
      console.warn('⚠️ Warning during database teardown:', error);
    }
  }

  /**
   * Export test metadata for reporting
   */
  exportMetadata(): TestEnvironmentMetadata {
    return {
      ...this.metadata,
      features_enabled: [
        ...this.metadata.features_enabled,
        `isolation_${this.isolationLevel}`,
        `transactions_${this.transactionStack.length > 0 ? 'active' : 'none'}`
      ]
    };
  }
}

export default AdvancedSQLiteTestDatabase;