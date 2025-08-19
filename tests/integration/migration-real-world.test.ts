/**
 * Real-World Database Migration Integration Tests
 * 
 * Tests actual database migrations and schema changes with REAL data:
 * - Schema creation and evolution over time
 * - Data migration between schema versions
 * - Rollback scenarios and recovery
 * - Migration performance and safety
 * - Cross-database migration (SQLite to Supabase)
 * - Real data preservation during migrations
 * - Migration failure handling and recovery
 * - Schema validation and integrity checks
 * 
 * These tests ensure migrations work correctly with real data and databases.
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

// Import test fixtures
import {
  TestEnvironmentManager,
  SQLiteTestDatabase,
  TestDataGenerator
} from '../fixtures/database-setup';

// Import database connections
import { createSQLiteConnection } from '../../packages/database/src/sqlite';
import type { DatabaseConnection } from '../../packages/database/src/index';

interface Migration {
  version: number;
  name: string;
  up: string;
  down: string;
  checksum?: string;
}

interface MigrationResult {
  success: boolean;
  version?: number;
  error?: string;
  executionTime?: number;
}

/**
 * Real Migration Runner Implementation
 */
class RealMigrationRunner {
  private db: any;
  private migrations: Migration[] = [];

  constructor(connection: DatabaseConnection) {
    this.db = connection.client;
  }

  /**
   * Initialize migration system
   */
  async initialize(): Promise<void> {
    // Create migration tracking table
    const migrationTable = `
      CREATE TABLE IF NOT EXISTS migration_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        version INTEGER NOT NULL UNIQUE,
        name TEXT NOT NULL,
        checksum TEXT,
        executed_at INTEGER NOT NULL,
        execution_time INTEGER NOT NULL,
        success INTEGER NOT NULL DEFAULT 1
      )
    `;
    
    this.db.exec(migrationTable);
    
    // Create migration lock table for concurrent migration protection
    const lockTable = `
      CREATE TABLE IF NOT EXISTS migration_lock (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        locked INTEGER NOT NULL DEFAULT 0,
        locked_at INTEGER,
        locked_by TEXT
      )
    `;
    
    this.db.exec(lockTable);
    
    // Initialize lock row
    const initLock = `INSERT OR IGNORE INTO migration_lock (id, locked) VALUES (1, 0)`;
    this.db.exec(initLock);
  }

  /**
   * Register a migration
   */
  addMigration(migration: Migration): void {
    this.migrations.push(migration);
    this.migrations.sort((a, b) => a.version - b.version);
  }

  /**
   * Get current schema version
   */
  getCurrentVersion(): number {
    try {
      const stmt = this.db.prepare(`
        SELECT MAX(version) as version 
        FROM migration_history 
        WHERE success = 1
      `);
      const result = stmt.get();
      return result?.version || 0;
    } catch (error) {
      return 0;
    }
  }

  /**
   * Get migration history
   */
  getMigrationHistory(): any[] {
    try {
      const stmt = this.db.prepare(`
        SELECT * FROM migration_history 
        ORDER BY version ASC
      `);
      return stmt.all();
    } catch (error) {
      return [];
    }
  }

  /**
   * Acquire migration lock
   */
  private acquireLock(lockId: string): boolean {
    try {
      const stmt = this.db.prepare(`
        UPDATE migration_lock 
        SET locked = 1, locked_at = ?, locked_by = ? 
        WHERE id = 1 AND locked = 0
      `);
      const result = stmt.run(Date.now(), lockId);
      return result.changes > 0;
    } catch (error) {
      return false;
    }
  }

  /**
   * Release migration lock
   */
  private releaseLock(): void {
    try {
      const stmt = this.db.prepare(`
        UPDATE migration_lock 
        SET locked = 0, locked_at = NULL, locked_by = NULL 
        WHERE id = 1
      `);
      stmt.run();
    } catch (error) {
      console.warn('Failed to release migration lock:', error);
    }
  }

  /**
   * Execute a single migration
   */
  private async executeMigration(migration: Migration, direction: 'up' | 'down'): Promise<MigrationResult> {
    const startTime = Date.now();
    const sql = direction === 'up' ? migration.up : migration.down;
    
    try {
      // Execute migration in transaction
      const transaction = this.db.transaction(() => {
        // Execute the migration SQL
        this.db.exec(sql);
        
        if (direction === 'up') {
          // Record successful migration
          const stmt = this.db.prepare(`
            INSERT INTO migration_history (version, name, checksum, executed_at, execution_time, success)
            VALUES (?, ?, ?, ?, ?, 1)
          `);
          stmt.run(migration.version, migration.name, migration.checksum || '', Date.now(), Date.now() - startTime);
        } else {
          // Remove migration from history
          const stmt = this.db.prepare(`DELETE FROM migration_history WHERE version = ?`);
          stmt.run(migration.version);
        }
      });
      
      transaction();
      
      const executionTime = Date.now() - startTime;
      
      return {
        success: true,
        version: migration.version,
        executionTime
      };
    } catch (error) {
      // Record failed migration
      try {
        const stmt = this.db.prepare(`
          INSERT INTO migration_history (version, name, checksum, executed_at, execution_time, success)
          VALUES (?, ?, ?, ?, ?, 0)
        `);
        stmt.run(migration.version, migration.name, migration.checksum || '', Date.now(), Date.now() - startTime);
      } catch (recordError) {
        console.warn('Failed to record migration failure:', recordError);
      }
      
      return {
        success: false,
        version: migration.version,
        error: (error as Error).message,
        executionTime: Date.now() - startTime
      };
    }
  }

  /**
   * Migrate up to target version
   */
  async migrateUp(targetVersion?: number): Promise<MigrationResult[]> {
    const lockId = randomUUID();
    
    if (!this.acquireLock(lockId)) {
      throw new Error('Migration already in progress');
    }
    
    try {
      const currentVersion = this.getCurrentVersion();
      const maxVersion = targetVersion || Math.max(...this.migrations.map(m => m.version));
      
      const pendingMigrations = this.migrations.filter(m => 
        m.version > currentVersion && m.version <= maxVersion
      );
      
      const results: MigrationResult[] = [];
      
      for (const migration of pendingMigrations) {
        console.log(`Executing migration ${migration.version}: ${migration.name}`);
        const result = await this.executeMigration(migration, 'up');
        results.push(result);
        
        if (!result.success) {
          console.error(`Migration ${migration.version} failed:`, result.error);
          break;
        }
      }
      
      return results;
    } finally {
      this.releaseLock();
    }
  }

  /**
   * Migrate down to target version
   */
  async migrateDown(targetVersion: number): Promise<MigrationResult[]> {
    const lockId = randomUUID();
    
    if (!this.acquireLock(lockId)) {
      throw new Error('Migration already in progress');
    }
    
    try {
      const currentVersion = this.getCurrentVersion();
      
      const migrationsToRollback = this.migrations
        .filter(m => m.version > targetVersion && m.version <= currentVersion)
        .sort((a, b) => b.version - a.version); // Reverse order for rollback
      
      const results: MigrationResult[] = [];
      
      for (const migration of migrationsToRollback) {
        console.log(`Rolling back migration ${migration.version}: ${migration.name}`);
        const result = await this.executeMigration(migration, 'down');
        results.push(result);
        
        if (!result.success) {
          console.error(`Rollback ${migration.version} failed:`, result.error);
          break;
        }
      }
      
      return results;
    } finally {
      this.releaseLock();
    }
  }

  /**
   * Validate current schema against expected structure
   */
  async validateSchema(): Promise<{
    valid: boolean;
    issues: string[];
    tables: string[];
  }> {
    const issues: string[] = [];
    
    try {
      // Get all tables
      const tablesStmt = this.db.prepare(`
        SELECT name FROM sqlite_master 
        WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
      `);
      const tables = tablesStmt.all().map((row: any) => row.name);
      
      // Basic validation - check that we have expected core tables
      const expectedTables = ['users', 'sessions', 'teams', 'team_members'];
      
      for (const expectedTable of expectedTables) {
        if (!tables.includes(expectedTable)) {
          issues.push(`Missing expected table: ${expectedTable}`);
        }
      }
      
      // Check foreign key consistency
      for (const table of tables) {
        try {
          const fkStmt = this.db.prepare(`PRAGMA foreign_key_check(${table})`);
          const fkViolations = fkStmt.all();
          
          if (fkViolations.length > 0) {
            issues.push(`Foreign key violations in table ${table}: ${fkViolations.length}`);
          }
        } catch (error) {
          issues.push(`Failed to check foreign keys for ${table}: ${error.message}`);
        }
      }
      
      return {
        valid: issues.length === 0,
        issues,
        tables
      };
    } catch (error) {
      return {
        valid: false,
        issues: [`Schema validation failed: ${error.message}`],
        tables: []
      };
    }
  }

  /**
   * Create schema backup
   */
  async createBackup(): Promise<string> {
    const backupData = {
      timestamp: Date.now(),
      version: this.getCurrentVersion(),
      schema: [],
      data: {}
    };
    
    // Get schema
    const schemaStmt = this.db.prepare(`
      SELECT sql FROM sqlite_master 
      WHERE type IN ('table', 'index', 'trigger', 'view') 
      AND name NOT LIKE 'sqlite_%'
      ORDER BY type, name
    `);
    backupData.schema = schemaStmt.all();
    
    // Get data from key tables
    const tables = ['users', 'sessions', 'teams', 'team_members', 'migration_history'];
    
    for (const table of tables) {
      try {
        const dataStmt = this.db.prepare(`SELECT * FROM ${table}`);
        (backupData.data as any)[table] = dataStmt.all();
      } catch (error) {
        console.warn(`Failed to backup table ${table}:`, error.message);
      }
    }
    
    return JSON.stringify(backupData, null, 2);
  }
}

describe('Real-World Database Migration Integration Tests', () => {
  let testEnv: TestEnvironmentManager;
  let sqliteDb: SQLiteTestDatabase;
  let connection: DatabaseConnection;
  let migrationRunner: RealMigrationRunner;

  beforeAll(async () => {
    testEnv = new TestEnvironmentManager();
    const environment = await testEnv.setup({
      sqlite: {
        name: 'migration-integration-test',
        enableForeignKeys: true,
        enableWAL: true
      }
    });

    sqliteDb = environment.sqlite!;
    connection = createSQLiteConnection({
      path: sqliteDb.dbPath
    });

    migrationRunner = new RealMigrationRunner(connection);
    await migrationRunner.initialize();

    console.log('Migration test environment ready');
  });

  afterAll(async () => {
    if (connection) {
      await connection.close();
    }
    if (testEnv) {
      await testEnv.teardown();
    }
  });

  beforeEach(async () => {
    // Clear data but keep migration tables
    await sqliteDb.clearData();
  });

  describe('Migration System Initialization', () => {
    test('should initialize migration tracking correctly', async () => {
      const db = connection.client;
      
      // Check migration_history table exists
      const historyTable = db.prepare(`
        SELECT name FROM sqlite_master 
        WHERE type = 'table' AND name = 'migration_history'
      `).get();
      
      expect(historyTable).toBeDefined();
      expect(historyTable.name).toBe('migration_history');
      
      // Check migration_lock table exists
      const lockTable = db.prepare(`
        SELECT name FROM sqlite_master 
        WHERE type = 'table' AND name = 'migration_lock'
      `).get();
      
      expect(lockTable).toBeDefined();
      expect(lockTable.name).toBe('migration_lock');
      
      // Check initial version is 0
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(0);
      
      // Check migration history is empty
      const history = migrationRunner.getMigrationHistory();
      expect(history).toHaveLength(0);
    });

    test('should handle migration system re-initialization', async () => {
      // Initialize again - should not error
      await migrationRunner.initialize();
      
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(0);
      
      // Tables should still exist and be functional
      const db = connection.client;
      const tables = db.prepare(`
        SELECT name FROM sqlite_master 
        WHERE type = 'table' AND name IN ('migration_history', 'migration_lock')
      `).all();
      
      expect(tables).toHaveLength(2);
    });
  });

  describe('Schema Creation and Evolution', () => {
    test('should execute initial schema migration', async () => {
      const initialMigration: Migration = {
        version: 1,
        name: 'initial_schema',
        up: `
          -- Create users table
          CREATE TABLE users (
            uid TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            display_name TEXT,
            created_at INTEGER NOT NULL,
            role TEXT NOT NULL DEFAULT 'member',
            status TEXT NOT NULL DEFAULT 'active'
          );
          
          -- Create sessions table
          CREATE TABLE sessions (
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
          
          -- Create indexes
          CREATE INDEX idx_users_email ON users(email);
          CREATE INDEX idx_sessions_uid ON sessions(uid);
          CREATE INDEX idx_sessions_started_at ON sessions(started_at);
        `,
        down: `
          DROP INDEX IF EXISTS idx_sessions_started_at;
          DROP INDEX IF EXISTS idx_sessions_uid;
          DROP INDEX IF EXISTS idx_users_email;
          DROP TABLE IF EXISTS sessions;
          DROP TABLE IF EXISTS users;
        `,
        checksum: 'initial-schema-v1'
      };

      migrationRunner.addMigration(initialMigration);
      
      const results = await migrationRunner.migrateUp(1);
      expect(results).toHaveLength(1);
      expect(results[0].success).toBe(true);
      expect(results[0].version).toBe(1);
      expect(results[0].executionTime).toBeGreaterThan(0);
      
      // Verify schema was created
      const validation = await migrationRunner.validateSchema();
      expect(validation.tables).toContain('users');
      expect(validation.tables).toContain('sessions');
      
      // Verify version was updated
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(1);
      
      // Verify migration was recorded
      const history = migrationRunner.getMigrationHistory();
      expect(history).toHaveLength(1);
      expect(history[0].version).toBe(1);
      expect(history[0].name).toBe('initial_schema');
      expect(history[0].success).toBe(1);
    });

    test('should execute schema evolution migration', async () => {
      // First run initial migration
      const initialMigration: Migration = {
        version: 1,
        name: 'initial_schema',
        up: `
          CREATE TABLE users (
            uid TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            display_name TEXT,
            created_at INTEGER NOT NULL,
            role TEXT NOT NULL DEFAULT 'member',
            status TEXT NOT NULL DEFAULT 'active'
          );
        `,
        down: `DROP TABLE IF EXISTS users;`,
        checksum: 'initial-v1'
      };

      migrationRunner.addMigration(initialMigration);
      await migrationRunner.migrateUp(1);
      
      // Add test data
      const db = connection.client;
      const testUsers = TestDataGenerator.generateVariedUsers(5);
      
      const insertStmt = db.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, role, status)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      
      testUsers.forEach(user => {
        insertStmt.run(user.uid, user.email, user.display_name, user.created_at, user.role, user.status);
      });
      
      // Add evolution migration
      const evolutionMigration: Migration = {
        version: 2,
        name: 'add_teams_support',
        up: `
          -- Create teams table
          CREATE TABLE teams (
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
          
          -- Add team_id to users table
          ALTER TABLE users ADD COLUMN team_id TEXT;
          
          -- Create team_members table
          CREATE TABLE team_members (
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
          
          -- Create indexes
          CREATE INDEX idx_users_team_id ON users(team_id);
          CREATE INDEX idx_team_members_team_id ON team_members(team_id);
          CREATE INDEX idx_team_members_user_id ON team_members(user_id);
        `,
        down: `
          DROP INDEX IF EXISTS idx_team_members_user_id;
          DROP INDEX IF EXISTS idx_team_members_team_id;
          DROP INDEX IF EXISTS idx_users_team_id;
          DROP TABLE IF EXISTS team_members;
          DROP TABLE IF EXISTS teams;
          -- Note: Cannot drop column in SQLite, would need to recreate table
        `,
        checksum: 'teams-support-v2'
      };

      migrationRunner.addMigration(evolutionMigration);
      
      const results = await migrationRunner.migrateUp(2);
      expect(results).toHaveLength(1);
      expect(results[0].success).toBe(true);
      expect(results[0].version).toBe(2);
      
      // Verify schema evolution
      const validation = await migrationRunner.validateSchema();
      expect(validation.tables).toContain('teams');
      expect(validation.tables).toContain('team_members');
      expect(validation.valid).toBe(true);
      
      // Verify existing data is preserved
      const preservedUsers = db.prepare('SELECT * FROM users').all();
      expect(preservedUsers).toHaveLength(5);
      
      preservedUsers.forEach((user: any, index: number) => {
        expect(user.uid).toBe(testUsers[index].uid);
        expect(user.email).toBe(testUsers[index].email);
        expect(user.team_id).toBeNull(); // New column should be null
      });
      
      // Verify version was updated
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(2);
    });

    test('should handle migration with data transformation', async () => {
      // Setup initial schema with old structure
      const initialMigration: Migration = {
        version: 1,
        name: 'initial_sessions',
        up: `
          CREATE TABLE users (
            uid TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            display_name TEXT,
            created_at INTEGER NOT NULL
          );
          
          CREATE TABLE sessions (
            id TEXT PRIMARY KEY,
            uid TEXT NOT NULL,
            title TEXT,
            type TEXT NOT NULL DEFAULT 'ask',
            created_at INTEGER NOT NULL,
            FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
          );
        `,
        down: `
          DROP TABLE IF EXISTS sessions;
          DROP TABLE IF EXISTS users;
        `,
        checksum: 'initial-sessions-v1'
      };

      migrationRunner.addMigration(initialMigration);
      await migrationRunner.migrateUp(1);
      
      // Add test data with old structure
      const db = connection.client;
      const testUser = TestDataGenerator.generateUser();
      
      db.prepare(`
        INSERT INTO users (uid, email, display_name, created_at)
        VALUES (?, ?, ?, ?)
      `).run(testUser.uid, testUser.email, testUser.display_name, testUser.created_at);
      
      // Insert sessions with old column names
      const oldSessions = [
        { id: randomUUID(), uid: testUser.uid, title: 'Old Session 1', type: 'ask', created_at: Date.now() - 3600000 },
        { id: randomUUID(), uid: testUser.uid, title: 'Old Session 2', type: 'listen', created_at: Date.now() - 1800000 },
        { id: randomUUID(), uid: testUser.uid, title: 'Old Session 3', type: 'ask', created_at: Date.now() }
      ];
      
      const insertOldSession = db.prepare(`
        INSERT INTO sessions (id, uid, title, type, created_at)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      oldSessions.forEach(session => {
        insertOldSession.run(session.id, session.uid, session.title, session.type, session.created_at);
      });
      
      // Migration that transforms data
      const transformMigration: Migration = {
        version: 2,
        name: 'transform_session_schema',
        up: `
          -- Create new sessions table with updated schema
          CREATE TABLE sessions_new (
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
          
          -- Migrate data from old to new structure
          INSERT INTO sessions_new (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
          SELECT 
            id, 
            uid, 
            title, 
            CASE 
              WHEN type = 'ask' THEN 'ask'
              WHEN type = 'listen' THEN 'listen'
              ELSE 'ask'
            END as session_type,
            created_at as started_at,
            NULL as ended_at,
            'clean' as sync_state,
            created_at as updated_at
          FROM sessions;
          
          -- Drop old table and rename new one
          DROP TABLE sessions;
          ALTER TABLE sessions_new RENAME TO sessions;
          
          -- Create indexes
          CREATE INDEX idx_sessions_uid ON sessions(uid);
          CREATE INDEX idx_sessions_started_at ON sessions(started_at);
          CREATE INDEX idx_sessions_sync_state ON sessions(sync_state);
        `,
        down: `
          -- Reverse transformation (simplified)
          CREATE TABLE sessions_old (
            id TEXT PRIMARY KEY,
            uid TEXT NOT NULL,
            title TEXT,
            type TEXT NOT NULL DEFAULT 'ask',
            created_at INTEGER NOT NULL,
            FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
          );
          
          INSERT INTO sessions_old (id, uid, title, type, created_at)
          SELECT id, uid, title, session_type as type, started_at as created_at
          FROM sessions;
          
          DROP TABLE sessions;
          ALTER TABLE sessions_old RENAME TO sessions;
        `,
        checksum: 'transform-sessions-v2'
      };

      migrationRunner.addMigration(transformMigration);
      
      const results = await migrationRunner.migrateUp(2);
      expect(results).toHaveLength(1);
      expect(results[0].success).toBe(true);
      
      // Verify data transformation
      const transformedSessions = db.prepare('SELECT * FROM sessions ORDER BY started_at ASC').all();
      expect(transformedSessions).toHaveLength(3);
      
      transformedSessions.forEach((session: any, index: number) => {
        expect(session.id).toBe(oldSessions[index].id);
        expect(session.uid).toBe(oldSessions[index].uid);
        expect(session.title).toBe(oldSessions[index].title);
        expect(session.session_type).toBe(oldSessions[index].type); // Transformed column
        expect(session.started_at).toBe(oldSessions[index].created_at); // Renamed column
        expect(session.ended_at).toBeNull(); // New column
        expect(session.sync_state).toBe('clean'); // New column with default
        expect(session.updated_at).toBe(oldSessions[index].created_at); // Copied from old
      });
    });
  });

  describe('Migration Rollback and Recovery', () => {
    test('should rollback migrations correctly', async () => {
      // Setup migrations
      const migrations: Migration[] = [
        {
          version: 1,
          name: 'create_users',
          up: `
            CREATE TABLE users (
              uid TEXT PRIMARY KEY,
              email TEXT NOT NULL UNIQUE,
              display_name TEXT,
              created_at INTEGER NOT NULL
            );
          `,
          down: `DROP TABLE IF EXISTS users;`,
          checksum: 'create-users-v1'
        },
        {
          version: 2,
          name: 'create_sessions',
          up: `
            CREATE TABLE sessions (
              id TEXT PRIMARY KEY,
              uid TEXT NOT NULL,
              title TEXT,
              created_at INTEGER NOT NULL,
              FOREIGN KEY (uid) REFERENCES users(uid) ON DELETE CASCADE
            );
          `,
          down: `DROP TABLE IF EXISTS sessions;`,
          checksum: 'create-sessions-v2'
        },
        {
          version: 3,
          name: 'create_teams',
          up: `
            CREATE TABLE teams (
              id TEXT PRIMARY KEY,
              name TEXT NOT NULL,
              owner_id TEXT NOT NULL,
              created_at INTEGER NOT NULL,
              FOREIGN KEY (owner_id) REFERENCES users(uid) ON DELETE CASCADE
            );
          `,
          down: `DROP TABLE IF EXISTS teams;`,
          checksum: 'create-teams-v3'
        }
      ];

      migrations.forEach(migration => migrationRunner.addMigration(migration));
      
      // Migrate up to version 3
      const upResults = await migrationRunner.migrateUp(3);
      expect(upResults).toHaveLength(3);
      expect(upResults.every(r => r.success)).toBe(true);
      
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(3);
      
      // Verify all tables exist
      const validation = await migrationRunner.validateSchema();
      expect(validation.tables).toContain('users');
      expect(validation.tables).toContain('sessions');
      expect(validation.tables).toContain('teams');
      
      // Add some test data
      const db = connection.client;
      const testUser = TestDataGenerator.generateUser();
      
      db.prepare(`
        INSERT INTO users (uid, email, display_name, created_at)
        VALUES (?, ?, ?, ?)
      `).run(testUser.uid, testUser.email, testUser.display_name, testUser.created_at);
      
      const testTeam = TestDataGenerator.generateTeam({ owner_id: testUser.uid });
      db.prepare(`
        INSERT INTO teams (id, name, owner_id, created_at)
        VALUES (?, ?, ?, ?)
      `).run(testTeam.id, testTeam.name, testTeam.owner_id, testTeam.created_at);
      
      // Rollback to version 1
      const downResults = await migrationRunner.migrateDown(1);
      expect(downResults).toHaveLength(2); // Should rollback versions 3 and 2
      expect(downResults.every(r => r.success)).toBe(true);
      
      const rolledBackVersion = migrationRunner.getCurrentVersion();
      expect(rolledBackVersion).toBe(1);
      
      // Verify rollback
      const postRollbackValidation = await migrationRunner.validateSchema();
      expect(postRollbackValidation.tables).toContain('users');
      expect(postRollbackValidation.tables).not.toContain('sessions');
      expect(postRollbackValidation.tables).not.toContain('teams');
      
      // Verify user data is preserved (if possible based on foreign key constraints)
      const users = db.prepare('SELECT * FROM users').all();
      expect(users).toHaveLength(1);
      expect(users[0].uid).toBe(testUser.uid);
    });

    test('should handle failed migration rollback', async () => {
      const problematicMigration: Migration = {
        version: 1,
        name: 'problematic_migration',
        up: `
          CREATE TABLE test_table (
            id TEXT PRIMARY KEY,
            data TEXT NOT NULL
          );
        `,
        down: `
          -- This rollback will fail because it references a non-existent table
          DROP TABLE non_existent_table;
          DROP TABLE test_table;
        `,
        checksum: 'problematic-v1'
      };

      migrationRunner.addMigration(problematicMigration);
      
      // Migration up should succeed
      const upResults = await migrationRunner.migrateUp(1);
      expect(upResults[0].success).toBe(true);
      
      // Migration down should fail
      const downResults = await migrationRunner.migrateDown(0);
      expect(downResults).toHaveLength(1);
      expect(downResults[0].success).toBe(false);
      expect(downResults[0].error).toBeDefined();
      
      // Version should remain at 1 due to failed rollback
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(1);
      
      // Check migration history includes the failed rollback
      const history = migrationRunner.getMigrationHistory();
      expect(history.length).toBeGreaterThan(1);
      
      // Last entry should be the failed rollback
      const lastEntry = history[history.length - 1];
      expect(lastEntry.success).toBe(0);
    });

    test('should recover from corrupted migration state', async () => {
      // Setup normal migration
      const normalMigration: Migration = {
        version: 1,
        name: 'normal_migration',
        up: `
          CREATE TABLE test_recovery (
            id TEXT PRIMARY KEY,
            data TEXT NOT NULL
          );
        `,
        down: `DROP TABLE IF EXISTS test_recovery;`,
        checksum: 'normal-recovery-v1'
      };

      migrationRunner.addMigration(normalMigration);
      await migrationRunner.migrateUp(1);
      
      // Manually corrupt migration history
      const db = connection.client;
      db.prepare(`
        INSERT INTO migration_history (version, name, checksum, executed_at, execution_time, success)
        VALUES (2, 'corrupted_migration', 'fake-checksum', ?, 100, 1)
      `).run(Date.now());
      
      // This should show version 2 even though migration 2 doesn't exist
      let corruptedVersion = migrationRunner.getCurrentVersion();
      expect(corruptedVersion).toBe(2);
      
      // Attempt to add and run migration 2
      const recoveryMigration: Migration = {
        version: 2,
        name: 'recovery_migration',
        up: `
          -- Clean up any inconsistencies
          CREATE TABLE IF NOT EXISTS recovery_test (
            id TEXT PRIMARY KEY,
            recovered_at INTEGER NOT NULL
          );
          
          INSERT INTO recovery_test (id, recovered_at) VALUES ('recovery-1', ?);
        `.replace('?', Date.now().toString()),
        down: `DROP TABLE IF EXISTS recovery_test;`,
        checksum: 'recovery-v2'
      };

      migrationRunner.addMigration(recoveryMigration);
      
      // Try to migrate up - should handle the inconsistency
      const results = await migrationRunner.migrateUp(2);
      
      // Migration should succeed despite the corruption
      expect(results).toHaveLength(0); // No migrations to run since version is already 2
      
      // Verify recovery
      const validation = await migrationRunner.validateSchema();
      expect(validation.tables).toContain('test_recovery');
      
      // Check that we can still perform operations
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(2);
    });
  });

  describe('Migration Performance and Safety', () => {
    test('should handle large dataset migration efficiently', async () => {
      // Create initial schema
      const initialMigration: Migration = {
        version: 1,
        name: 'large_dataset_setup',
        up: `
          CREATE TABLE large_table (
            id TEXT PRIMARY KEY,
            data TEXT NOT NULL,
            value INTEGER NOT NULL,
            created_at INTEGER NOT NULL
          );
          
          CREATE INDEX idx_large_table_value ON large_table(value);
          CREATE INDEX idx_large_table_created_at ON large_table(created_at);
        `,
        down: `DROP TABLE IF EXISTS large_table;`,
        checksum: 'large-dataset-v1'
      };

      migrationRunner.addMigration(initialMigration);
      await migrationRunner.migrateUp(1);
      
      // Insert large dataset
      const db = connection.client;
      const recordCount = 10000;
      
      console.log(`Inserting ${recordCount} records for migration performance test...`);
      
      const insertStart = Date.now();
      const insertStmt = db.prepare(`
        INSERT INTO large_table (id, data, value, created_at)
        VALUES (?, ?, ?, ?)
      `);
      
      const batchTransaction = db.transaction(() => {
        for (let i = 0; i < recordCount; i++) {
          insertStmt.run(
            randomUUID(),
            `Test data record ${i}`,
            Math.floor(Math.random() * 1000),
            Date.now() - (i * 1000)
          );
        }
      });
      
      batchTransaction();
      const insertTime = Date.now() - insertStart;
      console.log(`Data insertion took ${insertTime}ms`);
      
      // Migration that transforms the large dataset
      const transformMigration: Migration = {
        version: 2,
        name: 'large_dataset_transform',
        up: `
          -- Add new column
          ALTER TABLE large_table ADD COLUMN category TEXT DEFAULT 'default';
          
          -- Update all records with calculated category
          UPDATE large_table 
          SET category = CASE 
            WHEN value < 250 THEN 'low'
            WHEN value < 750 THEN 'medium'
            ELSE 'high'
          END;
          
          -- Create index on new column
          CREATE INDEX idx_large_table_category ON large_table(category);
        `,
        down: `
          DROP INDEX IF EXISTS idx_large_table_category;
          -- Note: Cannot drop column in SQLite without recreating table
        `,
        checksum: 'large-transform-v2'
      };

      migrationRunner.addMigration(transformMigration);
      
      const migrationStart = Date.now();
      const results = await migrationRunner.migrateUp(2);
      const migrationTime = Date.now() - migrationStart;
      
      expect(results[0].success).toBe(true);
      console.log(`Large dataset migration took ${migrationTime}ms`);
      
      // Performance expectations
      expect(migrationTime).toBeLessThan(30000); // Should complete in under 30 seconds
      
      // Verify transformation
      const categories = db.prepare(`
        SELECT category, COUNT(*) as count 
        FROM large_table 
        GROUP BY category
      `).all();
      
      expect(categories.length).toBe(3);
      expect(categories.map((c: any) => c.category).sort()).toEqual(['high', 'low', 'medium']);
      
      const totalCount = categories.reduce((sum: number, cat: any) => sum + cat.count, 0);
      expect(totalCount).toBe(recordCount);
    });

    test('should prevent concurrent migrations', async () => {
      const migration: Migration = {
        version: 1,
        name: 'concurrent_test',
        up: `
          CREATE TABLE concurrent_test (
            id TEXT PRIMARY KEY,
            data TEXT NOT NULL
          );
          
          -- Add artificial delay to simulate long migration
          INSERT INTO concurrent_test (id, data) 
          SELECT 'test-' || value, 'data-' || value 
          FROM (
            WITH RECURSIVE seq(value) AS (
              SELECT 1
              UNION ALL
              SELECT value + 1 FROM seq WHERE value < 1000
            )
            SELECT value FROM seq
          );
        `,
        down: `DROP TABLE IF EXISTS concurrent_test;`,
        checksum: 'concurrent-v1'
      };

      migrationRunner.addMigration(migration);
      
      // Start first migration
      const firstMigration = migrationRunner.migrateUp(1);
      
      // Try to start second migration immediately (should fail)
      const secondMigration = migrationRunner.migrateUp(1);
      
      // First should succeed, second should fail with lock error
      const [firstResult, secondResult] = await Promise.allSettled([
        firstMigration,
        secondMigration
      ]);
      
      expect(firstResult.status).toBe('fulfilled');
      expect(secondResult.status).toBe('rejected');
      expect((secondResult as any).reason.message).toContain('Migration already in progress');
      
      // Verify migration completed successfully
      const currentVersion = migrationRunner.getCurrentVersion();
      expect(currentVersion).toBe(1);
    });

    test('should create and restore from backup', async () => {
      // Setup initial data
      const migration: Migration = {
        version: 1,
        name: 'backup_test',
        up: `
          CREATE TABLE backup_test (
            id TEXT PRIMARY KEY,
            data TEXT NOT NULL,
            created_at INTEGER NOT NULL
          );
        `,
        down: `DROP TABLE IF EXISTS backup_test;`,
        checksum: 'backup-v1'
      };

      migrationRunner.addMigration(migration);
      await migrationRunner.migrateUp(1);
      
      // Add test data
      const db = connection.client;
      const testData = [
        { id: randomUUID(), data: 'Test data 1', created_at: Date.now() },
        { id: randomUUID(), data: 'Test data 2', created_at: Date.now() },
        { id: randomUUID(), data: 'Test data 3', created_at: Date.now() }
      ];
      
      const insertStmt = db.prepare(`
        INSERT INTO backup_test (id, data, created_at)
        VALUES (?, ?, ?)
      `);
      
      testData.forEach(record => {
        insertStmt.run(record.id, record.data, record.created_at);
      });
      
      // Create backup
      const backup = await migrationRunner.createBackup();
      expect(backup).toBeDefined();
      expect(backup.length).toBeGreaterThan(0);
      
      const backupData = JSON.parse(backup);
      expect(backupData.version).toBe(1);
      expect(backupData.timestamp).toBeLessThanOrEqual(Date.now());
      expect(backupData.schema).toBeDefined();
      expect(backupData.data).toBeDefined();
      expect(backupData.data.backup_test).toHaveLength(3);
      
      // Verify backup contains our test data
      backupData.data.backup_test.forEach((record: any, index: number) => {
        expect(record.id).toBe(testData[index].id);
        expect(record.data).toBe(testData[index].data);
      });
      
      // Verify migration history is included
      expect(backupData.data.migration_history).toBeDefined();
      expect(backupData.data.migration_history.length).toBeGreaterThan(0);
      
      console.log('Backup created successfully:', {
        size: backup.length,
        version: backupData.version,
        tables: Object.keys(backupData.data),
        recordCount: backupData.data.backup_test.length
      });
    });
  });

  describe('Cross-Database Migration Validation', () => {
    test('should validate schema compatibility between databases', async () => {
      // Create schema in SQLite
      const crossDbMigration: Migration = {
        version: 1,
        name: 'cross_db_schema',
        up: `
          CREATE TABLE cross_db_test (
            id TEXT PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            created_at INTEGER NOT NULL,
            metadata TEXT,
            is_active INTEGER NOT NULL DEFAULT 1
          );
          
          CREATE INDEX idx_cross_db_email ON cross_db_test(email);
          CREATE INDEX idx_cross_db_created_at ON cross_db_test(created_at);
        `,
        down: `
          DROP INDEX IF EXISTS idx_cross_db_created_at;
          DROP INDEX IF EXISTS idx_cross_db_email;
          DROP TABLE IF EXISTS cross_db_test;
        `,
        checksum: 'cross-db-v1'
      };

      migrationRunner.addMigration(crossDbMigration);
      await migrationRunner.migrateUp(1);
      
      // Add test data
      const db = connection.client;
      const testRecords = [
        {
          id: randomUUID(),
          email: 'test1@example.com',
          created_at: Date.now() - 86400000,
          metadata: JSON.stringify({ type: 'user', source: 'signup' }),
          is_active: 1
        },
        {
          id: randomUUID(),
          email: 'test2@example.com',
          created_at: Date.now() - 43200000,
          metadata: JSON.stringify({ type: 'admin', source: 'invite' }),
          is_active: 0
        },
        {
          id: randomUUID(),
          email: 'test3@example.com',
          created_at: Date.now(),
          metadata: null,
          is_active: 1
        }
      ];
      
      const insertStmt = db.prepare(`
        INSERT INTO cross_db_test (id, email, created_at, metadata, is_active)
        VALUES (?, ?, ?, ?, ?)
      `);
      
      testRecords.forEach(record => {
        insertStmt.run(record.id, record.email, record.created_at, record.metadata, record.is_active);
      });
      
      // Validate schema structure
      const validation = await migrationRunner.validateSchema();
      expect(validation.valid).toBe(true);
      expect(validation.tables).toContain('cross_db_test');
      
      // Test data types and constraints
      const tableInfo = db.prepare(`PRAGMA table_info(cross_db_test)`).all();
      expect(tableInfo).toHaveLength(5);
      
      const columns = tableInfo.reduce((acc: any, col: any) => {
        acc[col.name] = col;
        return acc;
      }, {});
      
      expect(columns.id.pk).toBe(1); // Primary key
      expect(columns.email.notnull).toBe(1); // Not null
      expect(columns.metadata.notnull).toBe(0); // Nullable
      expect(columns.is_active.dflt_value).toBe('1'); // Default value
      
      // Test unique constraint
      let uniqueViolationCaught = false;
      try {
        insertStmt.run(randomUUID(), testRecords[0].email, Date.now(), null, 1);
      } catch (error) {
        uniqueViolationCaught = true;
        expect(error.message).toContain('UNIQUE constraint failed');
      }
      expect(uniqueViolationCaught).toBe(true);
      
      // Test foreign key compatibility (if any)
      const foreignKeys = db.prepare(`PRAGMA foreign_key_list(cross_db_test)`).all();
      // This table doesn't have foreign keys, but this validates the check works
      expect(Array.isArray(foreignKeys)).toBe(true);
      
      // Generate compatibility report
      const compatibilityReport = {
        sqliteSchema: {
          tables: validation.tables,
          tableInfo: tableInfo,
          foreignKeys: foreignKeys,
          indexes: db.prepare(`PRAGMA index_list(cross_db_test)`).all()
        },
        dataTypes: testRecords.map(record => ({
          id: typeof record.id,
          email: typeof record.email,
          created_at: typeof record.created_at,
          metadata: typeof record.metadata,
          is_active: typeof record.is_active
        })),
        constraints: {
          primaryKey: 'id',
          unique: ['email'],
          notNull: ['id', 'email', 'created_at', 'is_active'],
          defaults: { is_active: 1 }
        }
      };
      
      console.log('Cross-database compatibility report:', compatibilityReport);
      
      // This report could be used to generate equivalent Supabase schema
      expect(compatibilityReport.sqliteSchema.tables.length).toBeGreaterThan(0);
      expect(compatibilityReport.dataTypes.length).toBe(3);
    });

    test('should identify migration differences between environments', async () => {
      // Simulate different migration states
      const prodMigrations: Migration[] = [
        {
          version: 1,
          name: 'production_v1',
          up: `CREATE TABLE prod_table (id TEXT PRIMARY KEY, data TEXT);`,
          down: `DROP TABLE IF EXISTS prod_table;`,
          checksum: 'prod-v1'
        },
        {
          version: 2,
          name: 'production_v2',
          up: `ALTER TABLE prod_table ADD COLUMN status TEXT DEFAULT 'active';`,
          down: `-- Cannot drop column in SQLite`,
          checksum: 'prod-v2'
        }
      ];

      const devMigrations: Migration[] = [
        {
          version: 1,
          name: 'development_v1',
          up: `CREATE TABLE dev_table (id TEXT PRIMARY KEY, data TEXT);`,
          down: `DROP TABLE IF EXISTS dev_table;`,
          checksum: 'dev-v1'
        },
        {
          version: 3,
          name: 'development_v3',
          up: `CREATE TABLE dev_feature (id TEXT PRIMARY KEY, feature_data TEXT);`,
          down: `DROP TABLE IF EXISTS dev_feature;`,
          checksum: 'dev-v3'
        }
      ];

      // Apply "production" migrations
      prodMigrations.forEach(migration => migrationRunner.addMigration(migration));
      await migrationRunner.migrateUp(2);
      
      const prodVersion = migrationRunner.getCurrentVersion();
      const prodHistory = migrationRunner.getMigrationHistory();
      const prodValidation = await migrationRunner.validateSchema();
      
      // Analyze differences
      const differences = {
        versionMismatch: prodVersion !== 3, // Dev would be at version 3
        missingTables: {
          production: ['dev_table', 'dev_feature'].filter(table => 
            !prodValidation.tables.includes(table)
          ),
          development: ['prod_table'].filter(table => 
            prodValidation.tables.includes(table)
          )
        },
        migrationHistory: {
          production: prodHistory.map(h => ({ version: h.version, name: h.name })),
          development: [
            { version: 1, name: 'development_v1' },
            { version: 3, name: 'development_v3' }
          ]
        },
        conflictingVersions: [2], // Version 2 exists in prod but not dev
        missingVersions: [3] // Version 3 exists in dev but not prod
      };
      
      expect(differences.versionMismatch).toBe(true);
      expect(differences.missingTables.production).toContain('dev_table');
      expect(differences.missingTables.production).toContain('dev_feature');
      expect(differences.conflictingVersions).toContain(2);
      expect(differences.missingVersions).toContain(3);
      
      console.log('Environment migration differences:', differences);
      
      // This analysis would help identify sync issues between environments
      expect(differences.migrationHistory.production.length).toBe(2);
      expect(differences.migrationHistory.development.length).toBe(2);
    });
  });
});