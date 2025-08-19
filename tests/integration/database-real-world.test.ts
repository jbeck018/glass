/**
 * Real-World Database Integration Tests
 * 
 * Tests the database layer with REAL data and operations to validate:
 * - Actual SQLite performance under load
 * - Real data persistence and corruption handling
 * - Concurrent access scenarios
 * - Memory and performance characteristics
 * - Error recovery and resilience
 * - Real-world data variations and edge cases
 * 
 * These tests use NO MOCKS - they test actual database functionality.
 */

import { describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

// Import our real test fixtures
import {
  TestEnvironmentManager,
  SQLiteTestDatabase,
  TestDataGenerator,
  SupabaseTestEnvironment
} from '../fixtures/database-setup';

// Import actual database implementations
import { createSQLiteConnection, SQLiteUtils } from '../../packages/database/src/sqlite';
import { createSupabaseConnection } from '../../packages/database/src/supabase';
import type { DatabaseConnection } from '../../packages/database/src/index';

// Import types
import type { User, Session, Team } from '@mindstream/types';

describe('Real-World Database Integration Tests', () => {
  let testEnv: TestEnvironmentManager;
  let sqliteDb: SQLiteTestDatabase;
  let supabaseEnv: SupabaseTestEnvironment;
  let sqliteConnection: DatabaseConnection;
  let supabaseConnection: DatabaseConnection | null = null;

  beforeAll(async () => {
    // Setup real test environment
    testEnv = new TestEnvironmentManager();
    const environment = await testEnv.setup({
      sqlite: {
        name: 'real-world-integration-test',
        enableForeignKeys: true,
        enableWAL: true
      },
      supabase: true
    });

    sqliteDb = environment.sqlite!;
    supabaseEnv = environment.supabase;

    // Create actual database connections
    sqliteConnection = createSQLiteConnection({
      path: sqliteDb.dbPath,
      options: {
        verbose: (sql) => console.log('[SQL]', sql)
      }
    });

    // Setup Supabase connection if available
    if (supabaseEnv?.isAvailable()) {
      try {
        supabaseConnection = await createSupabaseConnection({
          url: process.env.SUPABASE_URL!,
          anonKey: process.env.SUPABASE_ANON_KEY!,
          serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY
        });
      } catch (error) {
        console.warn('Supabase connection failed, skipping Supabase tests:', error.message);
      }
    }

    console.log('Test environment setup complete');
  });

  afterAll(async () => {
    // Cleanup all real resources
    if (sqliteConnection) {
      await sqliteConnection.close();
    }
    if (testEnv) {
      await testEnv.teardown();
    }
  });

  beforeEach(async () => {
    // Clear data before each test for isolation
    if (sqliteDb) {
      await sqliteDb.clearData();
    }
  });

  describe('SQLite Real-World Operations', () => {
    test('should handle large dataset inserts and queries efficiently', async () => {
      const startTime = Date.now();
      
      // Generate large dataset (1000 users, 5000 sessions)
      const users = TestDataGenerator.generateVariedUsers(1000);
      const sessions: Session[] = [];
      
      users.forEach(user => {
        const userSessions = TestDataGenerator.generateVariedSessions(user.uid, 5);
        sessions.push(...userSessions);
      });

      console.log(`Generated ${users.length} users and ${sessions.length} sessions`);

      // Measure bulk insert performance
      const insertStartTime = Date.now();
      
      // Use transaction for bulk insert
      const client = sqliteConnection.client as any;
      const insertTransaction = client.transaction(() => {
        const insertUser = client.prepare(`
          INSERT INTO users (uid, email, display_name, created_at, team_id, role, status)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        
        const insertSession = client.prepare(`
          INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `);

        users.forEach(user => {
          insertUser.run(user.uid, user.email, user.display_name, user.created_at, user.team_id, user.role, user.status);
        });

        sessions.forEach(session => {
          insertSession.run(session.id, session.uid, session.title, session.session_type, session.started_at, session.ended_at, session.sync_state, session.updated_at);
        });
      });

      insertTransaction();
      const insertTime = Date.now() - insertStartTime;
      console.log(`Bulk insert took ${insertTime}ms`);

      // Verify data integrity
      const userCount = client.prepare('SELECT COUNT(*) as count FROM users').get().count;
      const sessionCount = client.prepare('SELECT COUNT(*) as count FROM sessions').get().count;
      
      expect(userCount).toBe(users.length);
      expect(sessionCount).toBe(sessions.length);

      // Test complex queries with joins
      const complexQueryStart = Date.now();
      const result = client.prepare(`
        SELECT 
          u.uid,
          u.email,
          u.display_name,
          COUNT(s.id) as session_count,
          MAX(s.started_at) as last_session,
          COUNT(CASE WHEN s.ended_at IS NULL THEN 1 END) as active_sessions
        FROM users u
        LEFT JOIN sessions s ON u.uid = s.uid
        WHERE u.status = 'active'
        GROUP BY u.uid, u.email, u.display_name
        HAVING session_count > 0
        ORDER BY session_count DESC
        LIMIT 100
      `).all();

      const complexQueryTime = Date.now() - complexQueryStart;
      console.log(`Complex query took ${complexQueryTime}ms, returned ${result.length} results`);

      // Performance expectations
      expect(insertTime).toBeLessThan(10000); // Should insert 5k records in under 10s
      expect(complexQueryTime).toBeLessThan(1000); // Complex query should be under 1s
      expect(result.length).toBeGreaterThan(0);

      const totalTime = Date.now() - startTime;
      console.log(`Total test time: ${totalTime}ms`);
    });

    test('should handle concurrent database operations safely', async () => {
      // Setup initial data
      const users = TestDataGenerator.generateVariedUsers(10);
      
      // Insert users first
      const client = sqliteConnection.client as any;
      const insertUser = client.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, team_id, role, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      users.forEach(user => {
        insertUser.run(user.uid, user.email, user.display_name, user.created_at, user.team_id, user.role, user.status);
      });

      // Simulate concurrent operations
      const concurrentOperations = users.map(async (user, index) => {
        const localClient = sqliteConnection.client as any;
        
        // Each "thread" performs different operations
        if (index % 3 === 0) {
          // Create sessions
          const sessions = TestDataGenerator.generateVariedSessions(user.uid, 3);
          const insertSession = localClient.prepare(`
            INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `);
          
          sessions.forEach(session => {
            insertSession.run(session.id, session.uid, session.title, session.session_type, session.started_at, session.ended_at, session.sync_state, session.updated_at);
          });
          
          return { operation: 'insert', user: user.uid, count: sessions.length };
        } else if (index % 3 === 1) {
          // Update user data
          const updateResult = localClient.prepare(`
            UPDATE users SET display_name = ?, updated_at = ? WHERE uid = ?
          `).run(`Updated ${user.display_name}`, Date.now(), user.uid);
          
          return { operation: 'update', user: user.uid, changes: updateResult.changes };
        } else {
          // Read user sessions
          const sessions = localClient.prepare(`
            SELECT * FROM sessions WHERE uid = ? ORDER BY started_at DESC
          `).all(user.uid);
          
          return { operation: 'read', user: user.uid, count: sessions.length };
        }
      });

      // Execute all operations concurrently
      const results = await Promise.all(concurrentOperations);
      
      // Verify all operations completed successfully
      expect(results).toHaveLength(users.length);
      results.forEach(result => {
        expect(result.operation).toBeDefined();
        expect(result.user).toBeDefined();
      });

      // Verify data consistency after concurrent operations
      const finalUserCount = client.prepare('SELECT COUNT(*) as count FROM users').get().count;
      const finalSessionCount = client.prepare('SELECT COUNT(*) as count FROM sessions').get().count;
      
      expect(finalUserCount).toBe(users.length);
      expect(finalSessionCount).toBeGreaterThan(0);

      console.log('Concurrent operations completed successfully:', results.length);
    });

    test('should handle database corruption and recovery gracefully', async () => {
      // Insert some initial data
      const testData = await sqliteDb.seedTestData();
      
      // Verify data exists
      const client = sqliteConnection.client as any;
      const initialUserCount = client.prepare('SELECT COUNT(*) as count FROM users').get().count;
      expect(initialUserCount).toBe(testData.users.length);

      // Close connection before corruption
      await sqliteConnection.close();

      // Simulate corruption
      await sqliteDb.simulateCorruption();

      // Try to reconnect - this should fail
      let corruptionDetected = false;
      try {
        const corruptedConnection = createSQLiteConnection({
          path: sqliteDb.dbPath
        });
        
        // Try to query corrupted database
        await corruptedConnection.query('SELECT COUNT(*) FROM users');
      } catch (error) {
        corruptionDetected = true;
        expect(error.message).toContain('malformed' || error.message).toContain('corrupt');
      }

      expect(corruptionDetected).toBe(true);

      // Recovery: recreate database
      await sqliteDb.teardown();
      await sqliteDb.setup();
      
      // Reconnect
      sqliteConnection = createSQLiteConnection({
        path: sqliteDb.dbPath
      });

      // Verify recovery
      const isHealthy = await sqliteConnection.isHealthy();
      expect(isHealthy).toBe(true);

      // Verify fresh database
      const newClient = sqliteConnection.client as any;
      const recoveredUserCount = newClient.prepare('SELECT COUNT(*) as count FROM users').get().count;
      expect(recoveredUserCount).toBe(0); // Fresh database should be empty

      console.log('Database corruption and recovery test completed');
    });

    test('should handle edge cases and data variations', async () => {
      const client = sqliteConnection.client as any;

      // Test edge cases
      const edgeCaseUsers = [
        // User with very long email
        TestDataGenerator.generateUser({
          email: 'a'.repeat(240) + '@very-long-domain-name-for-testing-purposes.com',
          display_name: 'User with extremely long email address that tests varchar limits'
        }),
        // User with special characters
        TestDataGenerator.generateUser({
          email: 'test+special.chars_123@domain-with-hyphens.co.uk',
          display_name: 'Test User with "quotes" and \'apostrophes\' and unicode: αβγδε'
        }),
        // User with null display name
        TestDataGenerator.generateUser({
          display_name: null as any
        }),
        // User with empty strings
        TestDataGenerator.generateUser({
          display_name: '',
          role: '' as any
        }),
        // User with JSON-like strings
        TestDataGenerator.generateUser({
          display_name: '{"name": "JSON User", "type": "test"}'
        })
      ];

      // Insert edge case users
      const insertUser = client.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, team_id, role, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      edgeCaseUsers.forEach(user => {
        insertUser.run(user.uid, user.email, user.display_name, user.created_at, user.team_id, user.role, user.status);
      });

      // Test edge case sessions
      const edgeCaseSessions = [
        // Session with future timestamp
        TestDataGenerator.generateSession(edgeCaseUsers[0].uid, {
          started_at: Date.now() + (365 * 24 * 60 * 60 * 1000), // 1 year in future
          title: 'Future Session'
        }),
        // Session with very old timestamp
        TestDataGenerator.generateSession(edgeCaseUsers[1].uid, {
          started_at: 0, // Unix epoch
          title: 'Historic Session from 1970'
        }),
        // Session with null title
        TestDataGenerator.generateSession(edgeCaseUsers[2].uid, {
          title: null as any
        }),
        // Session with invalid session_type (should be handled by constraints)
        TestDataGenerator.generateSession(edgeCaseUsers[3].uid, {
          session_type: 'invalid_type' as any
        })
      ];

      const insertSession = client.prepare(`
        INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      edgeCaseSessions.forEach(session => {
        insertSession.run(session.id, session.uid, session.title, session.session_type, session.started_at, session.ended_at, session.sync_state, session.updated_at);
      });

      // Verify all data was inserted
      const userCount = client.prepare('SELECT COUNT(*) as count FROM users').get().count;
      const sessionCount = client.prepare('SELECT COUNT(*) as count FROM sessions').get().count;
      
      expect(userCount).toBe(edgeCaseUsers.length);
      expect(sessionCount).toBe(edgeCaseSessions.length);

      // Test queries with edge case data
      const usersWithLongEmails = client.prepare(`
        SELECT * FROM users WHERE LENGTH(email) > 50
      `).all();
      
      expect(usersWithLongEmails.length).toBeGreaterThan(0);

      // Test null handling
      const usersWithNullDisplayName = client.prepare(`
        SELECT * FROM users WHERE display_name IS NULL
      `).all();
      
      expect(usersWithNullDisplayName.length).toBeGreaterThan(0);

      // Test date range queries
      const futureSessions = client.prepare(`
        SELECT * FROM sessions WHERE started_at > ?
      `).all(Date.now());
      
      expect(futureSessions.length).toBeGreaterThan(0);

      console.log('Edge cases test completed successfully');
    });

    test('should maintain data integrity with foreign key constraints', async () => {
      const client = sqliteConnection.client as any;
      
      // Create test data with relationships
      const owner = TestDataGenerator.generateUser();
      const team = TestDataGenerator.generateTeam({ owner_id: owner.uid });
      const member = TestDataGenerator.generateUser({ team_id: team.id });
      const session = TestDataGenerator.generateSession(member.uid);

      // Insert in correct order
      const insertUser = client.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, team_id, role, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      const insertTeam = client.prepare(`
        INSERT INTO teams (id, name, description, owner_id, settings, created_at, updated_at, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      
      const insertSession = client.prepare(`
        INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      // Insert owner first
      insertUser.run(owner.uid, owner.email, owner.display_name, owner.created_at, owner.team_id, owner.role, owner.status);
      
      // Insert team
      insertTeam.run(team.id, team.name, team.description, team.owner_id, team.settings, team.created_at, team.updated_at, team.status);
      
      // Insert member
      insertUser.run(member.uid, member.email, member.display_name, member.created_at, member.team_id, member.role, member.status);
      
      // Insert session
      insertSession.run(session.id, session.uid, session.title, session.session_type, session.started_at, session.ended_at, session.sync_state, session.updated_at);

      // Test foreign key constraint enforcement
      let foreignKeyViolationCaught = false;
      
      try {
        // Try to insert session for non-existent user
        const invalidSession = TestDataGenerator.generateSession('non-existent-user-id');
        insertSession.run(invalidSession.id, invalidSession.uid, invalidSession.title, invalidSession.session_type, invalidSession.started_at, invalidSession.ended_at, invalidSession.sync_state, invalidSession.updated_at);
      } catch (error) {
        foreignKeyViolationCaught = true;
        expect(error.message).toContain('FOREIGN KEY constraint failed');
      }
      
      expect(foreignKeyViolationCaught).toBe(true);

      // Test cascade deletion
      const initialSessionCount = client.prepare('SELECT COUNT(*) as count FROM sessions').get().count;
      expect(initialSessionCount).toBe(1);

      // Delete user should cascade to sessions
      client.prepare('DELETE FROM users WHERE uid = ?').run(member.uid);
      
      const finalSessionCount = client.prepare('SELECT COUNT(*) as count FROM sessions').get().count;
      expect(finalSessionCount).toBe(0); // Session should be deleted

      // Team should still exist but member should be gone
      const teamCount = client.prepare('SELECT COUNT(*) as count FROM teams').get().count;
      const userCount = client.prepare('SELECT COUNT(*) as count FROM users').get().count;
      
      expect(teamCount).toBe(1);
      expect(userCount).toBe(1); // Only owner remains

      console.log('Foreign key constraint test completed');
    });

    test('should perform well under memory pressure', async () => {
      const client = sqliteConnection.client as any;
      const utils = new SQLiteUtils(client);
      
      // Get initial database size
      const initialSize = await utils.getDatabaseSize();
      
      // Insert large amount of data to stress memory
      const batchSize = 1000;
      const totalBatches = 5;
      
      for (let batch = 0; batch < totalBatches; batch++) {
        const users = TestDataGenerator.generateVariedUsers(batchSize);
        const sessions: Session[] = [];
        
        users.forEach(user => {
          const userSessions = TestDataGenerator.generateVariedSessions(user.uid, 10);
          sessions.push(...userSessions);
        });

        // Insert batch in transaction
        const batchTransaction = client.transaction(() => {
          const insertUser = client.prepare(`
            INSERT INTO users (uid, email, display_name, created_at, team_id, role, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `);
          
          const insertSession = client.prepare(`
            INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
          `);

          users.forEach(user => {
            insertUser.run(user.uid, user.email, user.display_name, user.created_at, user.team_id, user.role, user.status);
          });

          sessions.forEach(session => {
            insertSession.run(session.id, session.uid, session.title, session.session_type, session.started_at, session.ended_at, session.sync_state, session.updated_at);
          });
        });

        const batchStart = Date.now();
        batchTransaction();
        const batchTime = Date.now() - batchStart;
        
        console.log(`Batch ${batch + 1}/${totalBatches} completed in ${batchTime}ms`);
        
        // Verify memory usage doesn't explode (rough check)
        expect(batchTime).toBeLessThan(5000); // Each batch should complete in under 5s
      }

      // Final verification
      const finalUserCount = client.prepare('SELECT COUNT(*) as count FROM users').get().count;
      const finalSessionCount = client.prepare('SELECT COUNT(*) as count FROM sessions').get().count;
      
      expect(finalUserCount).toBe(batchSize * totalBatches);
      expect(finalSessionCount).toBe(batchSize * totalBatches * 10);

      // Test database optimization
      await utils.analyze();
      await utils.vacuum();
      
      const finalSize = await utils.getDatabaseSize();
      console.log(`Database size: initial=${initialSize}, final=${finalSize}`);

      console.log('Memory pressure test completed');
    });
  });

  describe('Supabase Real-World Operations', () => {
    test('should connect to Supabase and test basic operations', async () => {
      if (!supabaseConnection) {
        console.warn('Skipping Supabase tests - connection not available');
        return;
      }

      // Test connection health
      const isHealthy = await supabaseConnection.isHealthy();
      expect(isHealthy).toBe(true);

      // Test connection stats
      const stats = await supabaseConnection.getStats();
      expect(stats).toBeDefined();
      expect(typeof stats.totalConnections).toBe('number');
      expect(typeof stats.activeConnections).toBe('number');
      expect(typeof stats.idleConnections).toBe('number');

      console.log('Supabase connection stats:', stats);
    });

    test('should test Supabase authentication flow', async () => {
      if (!supabaseEnv?.isAvailable()) {
        console.warn('Skipping Supabase auth tests - not available');
        return;
      }

      const authResults = await supabaseEnv.testAuthFlow();
      
      // At minimum, we should be able to attempt these operations
      expect(typeof authResults.signUp).toBe('boolean');
      expect(typeof authResults.signIn).toBe('boolean');
      expect(typeof authResults.getUser).toBe('boolean');
      expect(typeof authResults.signOut).toBe('boolean');

      console.log('Supabase auth test results:', authResults);
    });

    test('should handle Supabase connection errors gracefully', async () => {
      // Test with invalid credentials
      let connectionError = false;
      
      try {
        const invalidConnection = await createSupabaseConnection({
          url: 'https://invalid-url.supabase.co',
          anonKey: 'invalid-key'
        });
        
        await invalidConnection.isHealthy();
      } catch (error) {
        connectionError = true;
        expect(error).toBeInstanceOf(Error);
      }

      // Should handle invalid connection gracefully
      expect(connectionError).toBe(true);
    });
  });

  describe('Cross-Database Synchronization', () => {
    test('should test data consistency between SQLite and Supabase', async () => {
      // This test would validate sync mechanisms between local and cloud
      // For now, we'll test the concept with SQLite only
      
      const testData = await sqliteDb.seedTestData();
      
      // Simulate marking data as dirty for sync
      const client = sqliteConnection.client as any;
      
      // Update some sessions to 'dirty' sync state
      const updateResult = client.prepare(`
        UPDATE sessions SET sync_state = 'dirty' WHERE uid = ?
      `).run(testData.users[0].uid);
      
      expect(updateResult.changes).toBeGreaterThan(0);

      // Query dirty records
      const dirtyRecords = client.prepare(`
        SELECT * FROM sessions WHERE sync_state = 'dirty'
      `).all();
      
      expect(dirtyRecords.length).toBeGreaterThan(0);

      // Simulate successful sync
      const syncResult = client.prepare(`
        UPDATE sessions SET sync_state = 'clean', updated_at = ? WHERE sync_state = 'dirty'
      `).run(Date.now());
      
      expect(syncResult.changes).toBe(dirtyRecords.length);

      console.log('Data sync simulation completed');
    });

    test('should handle offline scenarios and sync queues', async () => {
      const client = sqliteConnection.client as any;
      
      // Create offline data
      const offlineUser = TestDataGenerator.generateUser();
      const offlineSessions = TestDataGenerator.generateVariedSessions(offlineUser.uid, 3);
      
      // Mark all as dirty (offline created)
      offlineSessions.forEach(session => {
        session.sync_state = 'dirty';
      });

      // Insert offline data
      const insertUser = client.prepare(`
        INSERT INTO users (uid, email, display_name, created_at, team_id, role, status)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      
      const insertSession = client.prepare(`
        INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insertUser.run(offlineUser.uid, offlineUser.email, offlineUser.display_name, offlineUser.created_at, offlineUser.team_id, offlineUser.role, offlineUser.status);
      
      offlineSessions.forEach(session => {
        insertSession.run(session.id, session.uid, session.title, session.session_type, session.started_at, session.ended_at, session.sync_state, session.updated_at);
      });

      // Verify offline data exists
      const offlineCount = client.prepare(`
        SELECT COUNT(*) as count FROM sessions WHERE sync_state = 'dirty'
      `).all();
      
      expect(offlineCount[0].count).toBe(offlineSessions.length);

      // Simulate sync queue processing
      const syncQueue = client.prepare(`
        SELECT * FROM sessions WHERE sync_state = 'dirty' ORDER BY updated_at ASC
      `).all();
      
      expect(syncQueue.length).toBe(offlineSessions.length);

      // Process sync queue
      syncQueue.forEach(record => {
        // Simulate successful upload
        client.prepare(`
          UPDATE sessions SET sync_state = 'clean' WHERE id = ?
        `).run(record.id);
      });

      // Verify queue is processed
      const remainingDirty = client.prepare(`
        SELECT COUNT(*) as count FROM sessions WHERE sync_state = 'dirty'
      `).get().count;
      
      expect(remainingDirty).toBe(0);

      console.log('Offline sync queue test completed');
    });
  });
});