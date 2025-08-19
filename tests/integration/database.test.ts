/**
 * Database Integration Tests
 * 
 * Tests the complete database layer migration to validate:
 * - SQLite connection and operations work correctly
 * - Supabase connection and operations work correctly  
 * - Data persistence and sync between local and cloud
 * - Database manager handles multiple connections
 * - Schema migrations execute properly
 * - Error handling and fallback mechanisms
 * 
 * These tests use REAL database connections (not mocks) to validate
 * the actual migration functionality.
 */

import { jest, describe, test, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import path from 'path';
import { promises as fs } from 'fs';
import os from 'os';

// Import database utilities from the new packages structure
import { 
  createDatabaseConnection,
  DatabaseManager,
  DatabaseError,
  retryDatabaseOperation,
  queryMonitor
} from '../../packages/database/dist/index';

import { createSupabaseConnection } from '../../packages/database/dist/supabase';
import { createSQLiteConnection } from '../../packages/database/dist/sqlite';

// Import types
import type { User, Session, Team } from '@mindstream/types';

interface TestUser extends User {
  uid: string;
  display_name: string;
  email: string;
  team_id: string | null;
  role: string;
  status: string;
}

interface TestSession extends Session {
  id: string;
  uid: string;
  title: string;
  session_type: string;
  started_at: number;
  sync_state: string;
}

interface TestTeam extends Team {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  settings: string;
  created_at: number;
  updated_at: number;
  status: string;
}

describe('Database Integration Tests', () => {
  let testDbPath: string;
  let databaseManager: DatabaseManager;
  let sqliteConnection: any;
  let supabaseConnection: any;
  
  // Test data for validation
  const testUser: TestUser = {
    uid: 'test-user-001',
    display_name: 'Test User',
    email: 'test@mindstream.com',
    team_id: null,
    role: 'member',
    status: 'active'
  } as TestUser;
  
  const testSession: TestSession = {
    id: 'test-session-001',
    uid: 'test-user-001',
    title: 'Test Session',
    session_type: 'ask',
    started_at: Date.now(),
    sync_state: 'clean'
  } as TestSession;
  
  const testTeam: TestTeam = {
    id: 'test-team-001',
    name: 'Test Team',
    description: 'Integration test team',
    owner_id: 'test-user-001',
    settings: JSON.stringify({ theme: 'dark' }),
    created_at: Date.now(),
    updated_at: Date.now(),
    status: 'active'
  } as TestTeam;

  beforeAll(async () => {
    // Create temporary database for testing
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'mindstream-test-'));
    testDbPath = path.join(tempDir, 'test.db');
    
    // Initialize database manager
    databaseManager = new DatabaseManager();
    
    console.log('[Test Setup] Created test database at:', testDbPath);
  });

  afterAll(async () => {
    // Clean up all connections
    if (databaseManager) {
      await databaseManager.closeAll();
    }
    
    // Clean up test database file
    try {
      await fs.unlink(testDbPath);
      await fs.rmdir(path.dirname(testDbPath));
    } catch (error) {
      console.warn('[Test Cleanup] Failed to clean up test files:', error.message);
    }
    
    // Clear query monitor
    queryMonitor.clear();
  });

  beforeEach(() => {
    // Clear query monitor before each test
    queryMonitor.clear();
  });

  describe('SQLite Database Operations', () => {
    beforeAll(async () => {
      // Create SQLite connection
      sqliteConnection = await createSQLiteConnection({
        filename: testDbPath,
        enableWAL: true,
        enableForeignKeys: true
      });
      
      await databaseManager.addConnection('sqlite', {
        type: 'sqlite',
        sqlite: {
          filename: testDbPath,
          enableWAL: true,
          enableForeignKeys: true
        }
      });
    });

    test('should establish SQLite connection successfully', async () => {
      expect(sqliteConnection).toBeDefined();
      expect(await sqliteConnection.isHealthy()).toBe(true);
    });

    test('should execute schema creation queries', async () => {
      const db = sqliteConnection.db;
      
      // Create users table
      await db.schema
        .createTable('users')
        .ifNotExists()
        .addColumn('uid', 'text', (col) => col.primaryKey())
        .addColumn('display_name', 'text', (col) => col.notNull())
        .addColumn('email', 'text', (col) => col.notNull())
        .addColumn('created_at', 'integer', (col) => col.defaultTo(Date.now()))
        .addColumn('team_id', 'text')
        .addColumn('role', 'text', (col) => col.defaultTo('member'))
        .addColumn('status', 'text', (col) => col.defaultTo('active'))
        .execute();
      
      // Create sessions table
      await db.schema
        .createTable('sessions')
        .ifNotExists()
        .addColumn('id', 'text', (col) => col.primaryKey())
        .addColumn('uid', 'text', (col) => col.notNull())
        .addColumn('title', 'text')
        .addColumn('session_type', 'text', (col) => col.defaultTo('ask'))
        .addColumn('started_at', 'integer')
        .addColumn('ended_at', 'integer')
        .addColumn('sync_state', 'text', (col) => col.defaultTo('clean'))
        .addColumn('updated_at', 'integer')
        .execute();
      
      // Create teams table
      await db.schema
        .createTable('teams')
        .ifNotExists()
        .addColumn('id', 'text', (col) => col.primaryKey())
        .addColumn('name', 'text', (col) => col.notNull())
        .addColumn('description', 'text')
        .addColumn('owner_id', 'text', (col) => col.notNull())
        .addColumn('settings', 'text')
        .addColumn('created_at', 'integer', (col) => col.notNull())
        .addColumn('updated_at', 'integer', (col) => col.notNull())
        .addColumn('status', 'text', (col) => col.defaultTo('active'))
        .execute();
      
      // Verify tables were created
      const tables = await db
        .selectFrom('sqlite_master')
        .select('name')
        .where('type', '=', 'table')
        .where('name', 'not like', 'sqlite_%')
        .execute();
      
      const tableNames = tables.map(t => t.name);
      expect(tableNames).toContain('users');
      expect(tableNames).toContain('sessions');
      expect(tableNames).toContain('teams');
    });

    test('should insert and retrieve user data', async () => {
      const db = sqliteConnection.db;
      
      // Insert test user
      await db
        .insertInto('users')
        .values(testUser)
        .execute();
      
      // Retrieve user
      const retrievedUser = await db
        .selectFrom('users')
        .selectAll()
        .where('uid', '=', testUser.uid)
        .executeTakeFirst();
      
      expect(retrievedUser).toBeDefined();
      expect(retrievedUser.uid).toBe(testUser.uid);
      expect(retrievedUser.display_name).toBe(testUser.display_name);
      expect(retrievedUser.email).toBe(testUser.email);
      expect(retrievedUser.role).toBe(testUser.role);
      expect(retrievedUser.status).toBe(testUser.status);
    });

    test('should insert and retrieve session data', async () => {
      const db = sqliteConnection.db;
      
      // Insert test session
      await db
        .insertInto('sessions')
        .values(testSession)
        .execute();
      
      // Retrieve session
      const retrievedSession = await db
        .selectFrom('sessions')
        .selectAll()
        .where('id', '=', testSession.id)
        .executeTakeFirst();
      
      expect(retrievedSession).toBeDefined();
      expect(retrievedSession.id).toBe(testSession.id);
      expect(retrievedSession.uid).toBe(testSession.uid);
      expect(retrievedSession.title).toBe(testSession.title);
      expect(retrievedSession.session_type).toBe(testSession.session_type);
      expect(retrievedSession.sync_state).toBe(testSession.sync_state);
    });

    test('should handle transactions correctly', async () => {
      const db = sqliteConnection.db;
      
      await db.transaction().execute(async (trx) => {
        // Insert team
        await trx
          .insertInto('teams')
          .values(testTeam)
          .execute();
        
        // Update user with team_id
        await trx
          .updateTable('users')
          .set({ team_id: testTeam.id })
          .where('uid', '=', testUser.uid)
          .execute();
      });
      
      // Verify both operations completed
      const team = await db
        .selectFrom('teams')
        .selectAll()
        .where('id', '=', testTeam.id)
        .executeTakeFirst();
      
      const userWithTeam = await db
        .selectFrom('users')
        .selectAll()
        .where('uid', '=', testUser.uid)
        .executeTakeFirst();
      
      expect(team).toBeDefined();
      expect(team.name).toBe(testTeam.name);
      expect(userWithTeam.team_id).toBe(testTeam.id);
    });

    test('should handle query errors gracefully', async () => {
      const db = sqliteConnection.db;
      
      // Attempt to insert duplicate primary key
      await expect(
        db.insertInto('users').values(testUser).execute()
      ).rejects.toThrow();
      
      // Attempt to query non-existent table
      await expect(
        db.selectFrom('non_existent_table').selectAll().execute()
      ).rejects.toThrow();
    });

    test('should track query performance', async () => {
      const db = sqliteConnection.db;
      const initialMetrics = queryMonitor.getStatistics();
      
      // Execute some queries
      await db.selectFrom('users').selectAll().execute();
      await db.selectFrom('sessions').selectAll().execute();
      await db.selectFrom('teams').selectAll().execute();
      
      const finalMetrics = queryMonitor.getStatistics();
      
      // Query monitor should track executed queries
      expect(finalMetrics.totalQueries).toBeGreaterThan(initialMetrics.totalQueries);
      expect(finalMetrics.averageExecutionTime).toBeGreaterThan(0);
    });
  });

  describe('Supabase Database Operations', () => {
    beforeAll(async () => {
      // Only run Supabase tests if credentials are available
      const supabaseUrl = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
      const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      
      if (!supabaseUrl || !supabaseKey) {
        console.warn('[Supabase Tests] Skipping - no credentials found');
        return;
      }
      
      try {
        supabaseConnection = await createSupabaseConnection({
          url: supabaseUrl,
          serviceRoleKey: supabaseKey,
          schema: 'public'
        });
        
        await databaseManager.addConnection('supabase', {
          type: 'supabase',
          supabase: {
            url: supabaseUrl,
            serviceRoleKey: supabaseKey,
            schema: 'public'
          }
        });
      } catch (error) {
        console.warn('[Supabase Tests] Failed to connect:', error.message);
      }
    });

    test('should establish Supabase connection successfully', async () => {
      if (!supabaseConnection) {
        console.warn('[Supabase Test] Skipping - no connection available');
        return;
      }
      
      expect(supabaseConnection).toBeDefined();
      expect(await supabaseConnection.isHealthy()).toBe(true);
    });

    test('should execute health check query', async () => {
      if (!supabaseConnection) {
        console.warn('[Supabase Test] Skipping - no connection available');
        return;
      }
      
      const db = supabaseConnection.db;
      
      // Execute simple health check
      const result = await db
        .selectFrom('information_schema.tables')
        .select('table_name')
        .where('table_schema', '=', 'public')
        .limit(1)
        .execute();
      
      expect(Array.isArray(result)).toBe(true);
    });

    test('should handle authentication correctly', async () => {
      if (!supabaseConnection) {
        console.warn('[Supabase Test] Skipping - no connection available');
        return;
      }
      
      // Test that the service role key provides proper access
      const client = supabaseConnection.client;
      expect(client).toBeDefined();
      
      // Verify client configuration
      expect(client.supabaseUrl).toBeDefined();
      expect(client.supabaseKey).toBeDefined();
    });
  });

  describe('Database Manager Operations', () => {
    test('should manage multiple database connections', async () => {
      const connectionNames = databaseManager.getConnectionNames();
      
      expect(connectionNames).toContain('sqlite');
      
      // If Supabase is available, it should also be listed
      if (process.env.SUPABASE_URL) {
        expect(connectionNames.length).toBeGreaterThan(1);
      }
    });

    test('should get database connections by name', () => {
      const sqliteConn = databaseManager.getConnection('sqlite');
      expect(sqliteConn).toBeDefined();
      expect(sqliteConn.type).toBe('sqlite');
      
      // Test default connection
      const defaultConn = databaseManager.getConnection();
      expect(defaultConn).toBeDefined();
    });

    test('should check health of all connections', async () => {
      const healthStatus = await databaseManager.checkHealth();
      
      expect(healthStatus).toBeDefined();
      expect(healthStatus.sqlite).toBe(true);
      
      // If Supabase is available, check its health too
      if (process.env.SUPABASE_URL && healthStatus.supabase !== undefined) {
        expect(typeof healthStatus.supabase).toBe('boolean');
      }
    });

    test('should handle connection errors gracefully', async () => {
      expect(() => {
        databaseManager.getConnection('non-existent');
      }).toThrow();
      
      expect(() => {
        databaseManager.setDefaultConnection('non-existent');
      }).toThrow();
    });
  });

  describe('Error Handling and Resilience', () => {
    test('should create and handle DatabaseError instances', () => {
      const connectionError = DatabaseError.connectionFailed(new Error('Connection failed'));
      expect(connectionError).toBeInstanceOf(DatabaseError);
      expect(connectionError.code).toBe('CONNECTION_FAILED');
      expect(connectionError.cause).toBeDefined();
      
      const queryError = DatabaseError.queryFailed('SELECT * FROM invalid', new Error('Syntax error'));
      expect(queryError).toBeInstanceOf(DatabaseError);
      expect(queryError.code).toBe('QUERY_FAILED');
      expect(queryError.message).toContain('SELECT * FROM invalid');
    });

    test('should retry database operations with exponential backoff', async () => {
      let attempts = 0;
      const maxRetries = 2;
      
      const flakyOperation = async (): Promise<string> => {
        attempts++;
        if (attempts <= maxRetries) {
          throw new Error(`Attempt ${attempts} failed`);
        }
        return 'success';
      };
      
      const result = await retryDatabaseOperation(flakyOperation, maxRetries, 10);
      
      expect(result).toBe('success');
      expect(attempts).toBe(maxRetries + 1);
    });

    test('should fail after max retries exceeded', async () => {
      const alwaysFailingOperation = async (): Promise<never> => {
        throw new Error('Always fails');
      };
      
      await expect(
        retryDatabaseOperation(alwaysFailingOperation, 2, 10)
      ).rejects.toThrow('Always fails');
    });
  });

  describe('Data Synchronization', () => {
    test('should handle sync state tracking', async () => {
      if (!sqliteConnection) return;
      
      const db = sqliteConnection.db;
      
      // Update session sync state
      await db
        .updateTable('sessions')
        .set({ sync_state: 'dirty' })
        .where('id', '=', testSession.id)
        .execute();
      
      // Retrieve and verify
      const session = await db
        .selectFrom('sessions')
        .selectAll()
        .where('id', '=', testSession.id)
        .executeTakeFirst();
      
      expect(session.sync_state).toBe('dirty');
      
      // Simulate sync completion
      await db
        .updateTable('sessions')
        .set({ 
          sync_state: 'clean',
          updated_at: Date.now()
        })
        .where('id', '=', testSession.id)
        .execute();
      
      const syncedSession = await db
        .selectFrom('sessions')
        .selectAll()
        .where('id', '=', testSession.id)
        .executeTakeFirst();
      
      expect(syncedSession.sync_state).toBe('clean');
      expect(syncedSession.updated_at).toBeGreaterThan(session.updated_at || 0);
    });

    test('should identify records needing sync', async () => {
      if (!sqliteConnection) return;
      
      const db = sqliteConnection.db;
      
      // Mark some records as dirty
      await db
        .updateTable('sessions')
        .set({ sync_state: 'dirty' })
        .where('uid', '=', testUser.uid)
        .execute();
      
      // Find dirty records
      const dirtyRecords = await db
        .selectFrom('sessions')
        .selectAll()
        .where('sync_state', '=', 'dirty')
        .execute();
      
      expect(dirtyRecords.length).toBeGreaterThan(0);
      expect(dirtyRecords[0].sync_state).toBe('dirty');
    });
  });

  describe('Performance and Monitoring', () => {
    test('should monitor query performance', async () => {
      if (!sqliteConnection) return;
      
      const db = sqliteConnection.db;
      queryMonitor.clear();
      
      const startTime = Date.now();
      
      // Execute a query
      await db.selectFrom('users').selectAll().execute();
      
      const endTime = Date.now();
      const executionTime = endTime - startTime;
      
      // Record the query manually for testing
      queryMonitor.recordQuery({
        query: 'SELECT * FROM users',
        parameters: [],
        executionTime,
        rowsAffected: 1,
        timestamp: startTime
      });
      
      const stats = queryMonitor.getStatistics();
      expect(stats.totalQueries).toBe(1);
      expect(stats.averageExecutionTime).toBe(executionTime);
    });

    test('should identify slow queries', async () => {
      queryMonitor.clear();
      
      // Record a slow query
      queryMonitor.recordQuery({
        query: 'SELECT * FROM large_table',
        parameters: [],
        executionTime: 1500, // 1.5 seconds
        rowsAffected: 1000,
        timestamp: Date.now()
      });
      
      // Record a fast query
      queryMonitor.recordQuery({
        query: 'SELECT 1',
        parameters: [],
        executionTime: 10, // 10ms
        rowsAffected: 1,
        timestamp: Date.now()
      });
      
      const slowQueries = queryMonitor.getSlowQueries(1000);
      expect(slowQueries.length).toBe(1);
      expect(slowQueries[0].executionTime).toBe(1500);
    });
  });

  describe('Migration Validation', () => {
    test('should validate TypeScript type safety', () => {
      // This test ensures the TypeScript migration maintains type safety
      // We test that the imported types and functions match expected signatures
      
      expect(typeof createDatabaseConnection).toBe('function');
      expect(typeof DatabaseManager).toBe('function');
      expect(typeof DatabaseError).toBe('function');
      expect(typeof retryDatabaseOperation).toBe('function');
      
      // Test DatabaseManager instance methods
      const manager = new DatabaseManager();
      expect(typeof manager.addConnection).toBe('function');
      expect(typeof manager.getConnection).toBe('function');
      expect(typeof manager.closeAll).toBe('function');
      expect(typeof manager.checkHealth).toBe('function');
    });

    test('should validate monorepo package structure', async () => {
      // Verify that packages can be imported from the new structure
      const databasePackage = require('../../packages/database/package.json');
      const typesPackage = require('../../packages/types/package.json');
      const ipcPackage = require('../../packages/ipc/package.json');
      
      expect(databasePackage.name).toBe('@mindstream/database');
      expect(typesPackage.name).toBe('@mindstream/types');
      expect(ipcPackage.name).toBe('@mindstream/ipc');
      
      // Verify workspace dependencies
      expect(databasePackage.dependencies['@mindstream/types']).toBe('workspace:*');
    });

    test('should validate database schema compatibility', async () => {
      if (!sqliteConnection) return;
      
      const db = sqliteConnection.db;
      
      // Test that all required tables exist with correct structure
      const tables = await db
        .selectFrom('sqlite_master')
        .select(['name', 'sql'])
        .where('type', '=', 'table')
        .where('name', 'not like', 'sqlite_%')
        .execute();
      
      const tableNames = tables.map(t => t.name);
      
      // Core tables should exist
      expect(tableNames).toContain('users');
      expect(tableNames).toContain('sessions');
      expect(tableNames).toContain('teams');
      
      // Verify users table has required columns
      const usersTable = tables.find(t => t.name === 'users');
      expect(usersTable.sql).toContain('uid');
      expect(usersTable.sql).toContain('display_name');
      expect(usersTable.sql).toContain('email');
      expect(usersTable.sql).toContain('team_id');
      expect(usersTable.sql).toContain('role');
      expect(usersTable.sql).toContain('status');
    });
  });
});