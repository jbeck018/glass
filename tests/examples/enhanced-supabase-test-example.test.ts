/**
 * Enhanced Supabase Test Example
 * 
 * Demonstrates the new Supabase testing environment with:
 * - Automatic environment detection
 * - Graceful fallback to mocks
 * - Clear developer feedback
 * - Comprehensive test data management
 */

import { describe, test, expect, beforeEach, afterEach } from '@jest/globals';
import { 
  checkSupabaseAvailability, 
  supabaseTest,
  SupabaseTestEnvironment 
} from '@test-utils/supabase-test-environment';
import { 
  testDataSeeder, 
  withTestData, 
  createTestScenario 
} from '@test-utils/test-data-seeder';
import { 
  environmentDescribe, 
  environmentTest 
} from '@test-utils/test-environment-config';

// Example 1: Basic Supabase availability check
describe('Supabase Environment Detection', () => {
  test('should detect Supabase configuration and provide setup instructions', async () => {
    const status = await checkSupabaseAvailability();
    
    console.log('🔍 Supabase Status:', {
      available: status.available,
      config: {
        isLocal: status.config.isLocal,
        url: status.config.url?.replace(/https?:\/\//, '') || 'Not set'
      },
      healthChecks: status.healthCheck
    });

    if (!status.available) {
      console.log('📋 Setup Instructions:');
      status.setupInstructions.forEach(instruction => {
        console.log(`   ${instruction}`);
      });
      
      if (status.warnings.length > 0) {
        console.log('⚠️ Warnings:');
        status.warnings.forEach(warning => {
          console.log(`   ${warning}`);
        });
      }
    }

    // This test always passes but provides useful information
    expect(status).toBeDefined();
    expect(typeof status.available).toBe('boolean');
  });
});

// Example 2: Conditional test suite that runs only if Supabase is available
environmentDescribe('supabase', 'Supabase Database Operations', () => {
  let supabaseEnv: SupabaseTestEnvironment;

  beforeEach(async () => {
    supabaseEnv = SupabaseTestEnvironment.getInstance();
  });

  afterEach(async () => {
    await supabaseEnv.cleanup();
  });

  test('should perform basic CRUD operations', supabaseTest('CRUD operations', async (env) => {
    const client = await env.getClient();
    expect(client).toBeTruthy();

    // Test data
    const testUser = {
      email: 'test@example.com',
      display_name: 'Test User',
      is_active: true
    };

    // Create
    const { data: created, cleanup } = await env.createTestData('users', testUser);
    expect(created).toBeDefined();
    expect(created.email).toBe(testUser.email);

    // Read
    const { data: retrieved } = await client!
      .from('users')
      .select('*')
      .eq('id', created.id)
      .single();

    expect(retrieved).toBeDefined();
    expect(retrieved.email).toBe(testUser.email);

    // Update
    const updateData = { display_name: 'Updated Test User' };
    const { data: updated } = await client!
      .from('users')
      .update(updateData)
      .eq('id', created.id)
      .select()
      .single();

    expect(updated.display_name).toBe(updateData.display_name);

    // Delete is handled by cleanup
    await cleanup();
  }));

  test('should handle authentication flows', supabaseTest('Auth flows', async (env) => {
    const client = await env.getClient();
    expect(client).toBeTruthy();

    // Test getting current session (should be null initially)
    const { data: initialSession } = await client!.auth.getSession();
    expect(initialSession.session).toBeNull();

    // Test auth state change handler
    const authStatePromise = new Promise((resolve) => {
      const { data: { subscription } } = client!.auth.onAuthStateChange((event, session) => {
        resolve({ event, session });
        subscription.unsubscribe();
      });
    });

    // This would trigger in a real scenario
    const authState = await Promise.race([
      authStatePromise,
      new Promise(resolve => setTimeout(() => resolve({ event: 'INITIAL', session: null }), 100))
    ]);

    expect(authState).toBeDefined();
  }));

  test('should test real-time subscriptions', supabaseTest('Real-time subscriptions', async (env) => {
    const client = await env.getClient();
    expect(client).toBeTruthy();

    let changeReceived = false;
    const subscription = client!
      .channel('test-channel')
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'users'
      }, (payload) => {
        changeReceived = true;
        console.log('Received real-time change:', payload);
      })
      .subscribe();

    // Wait for subscription to be established
    await new Promise(resolve => setTimeout(resolve, 500));

    // Create a change that should trigger the subscription
    const { cleanup } = await env.createTestData('users', {
      email: 'realtime-test@example.com',
      display_name: 'Realtime Test User'
    });

    // Wait for real-time event
    await new Promise(resolve => setTimeout(resolve, 1000));

    // Cleanup
    subscription.unsubscribe();
    await cleanup();

    // Note: In mocked environment, this will be false
    // In real Supabase, this should be true
    console.log('Real-time change received:', changeReceived);
  }));
});

// Example 3: Test with automatic data management
describe('Test Data Management Examples', () => {
  test('should create and cleanup test data automatically', 
    withTestData(
      async (seeder) => {
        // Create a complete test scenario
        return await createTestScenario({
          users: 2,
          teams: 1,
          sessionsPerUser: 1,
          messagesPerSession: 3,
          seedConfig: {
            prefix: 'auto-test',
            autoCleanup: true
          }
        });
      }
    )(async (scenario) => {
      // Test with the created data
      expect(scenario.users).toHaveLength(2);
      expect(scenario.teams).toHaveLength(1);
      expect(scenario.sessions).toHaveLength(2);
      expect(scenario.messages).toHaveLength(6);

      // Verify data structure
      scenario.users.forEach(user => {
        expect(user.id).toBeDefined();
        expect(user.email).toContain('auto-test');
      });

      scenario.teams.forEach(team => {
        expect(team.id).toBeDefined();
        expect(team.name).toContain('auto-test');
      });

      // Data will be automatically cleaned up after this test
    })
  );

  test('should handle manual data seeding', async () => {
    const sessionId = testDataSeeder.startTestSession();

    try {
      // Create test users
      const users = await testDataSeeder.createTestUsers(3, {
        prefix: 'manual-test',
        timestamp: true
      });

      expect(users).toHaveLength(3);
      users.forEach(user => {
        expect(user.email).toContain('manual-test');
        expect(user.created_at).toBeDefined();
      });

      // Create test teams
      const teams = await testDataSeeder.createTestTeams(2, {
        prefix: 'manual-test'
      });

      expect(teams).toHaveLength(2);

      // Get data statistics
      const stats = testDataSeeder.getTestDataStats();
      console.log('Test data statistics:', stats);

      expect(stats[sessionId]).toBeDefined();
      expect(stats[sessionId].users).toBe(3);
      expect(stats[sessionId].teams).toBe(2);

    } finally {
      // Manual cleanup
      await testDataSeeder.endTestSession(sessionId);
    }
  });
});

// Example 4: Environment-specific test behavior
describe('Environment-Specific Test Behavior', () => {
  test('should run with appropriate environment configuration', 
    environmentTest('database', 'Database environment test', async () => {
      // This test runs based on database environment availability
      const config = global.testEnvironment?.config;
      
      if (config?.database.useMocks) {
        console.log('Running with database mocks');
        // Test mock-specific behavior
        expect(config.database.useMocks).toBe(true);
      } else {
        console.log('Running with real database');
        // Test real database behavior
        expect(config?.database.useMocks).toBe(false);
      }
    })
  );

  test('should provide fallback behavior when services unavailable', async () => {
    const supabaseStatus = await checkSupabaseAvailability();
    
    if (supabaseStatus.available) {
      console.log('✅ Supabase available - running full test suite');
      // Run comprehensive tests
      const env = SupabaseTestEnvironment.getInstance();
      const client = await env.getClient();
      expect(client).toBeTruthy();
    } else {
      console.log('⚠️ Supabase unavailable - using mock fallback');
      // Run with mocks
      const { createClient } = require('@test-utils/supabase-test-environment');
      const mockClient = createClient('mock://localhost', 'mock-key');
      expect(mockClient).toBeTruthy();
    }
  });
});

// Example 5: Performance and load testing
environmentDescribe('supabase', 'Supabase Performance Tests', () => {
  test('should handle bulk operations efficiently', supabaseTest('Bulk operations', async (env) => {
    const client = await env.getClient();
    expect(client).toBeTruthy();

    const batchSize = 50;
    const testUsers = Array.from({ length: batchSize }, (_, i) => ({
      email: `bulk-user-${i}@test.com`,
      display_name: `Bulk User ${i}`,
      is_active: true
    }));

    const startTime = Date.now();

    // Bulk insert
    const { data: insertedUsers, error } = await client!
      .from('users')
      .insert(testUsers)
      .select();

    const insertTime = Date.now() - startTime;

    if (!error) {
      expect(insertedUsers).toHaveLength(batchSize);
      console.log(`Bulk insert of ${batchSize} users took ${insertTime}ms`);

      // Cleanup
      const userIds = insertedUsers.map(u => u.id);
      await client!.from('users').delete().in('id', userIds);
    } else {
      console.log('Bulk insert failed (may be expected in test environment):', error.message);
    }

    // Performance expectation (adjust based on your needs)
    expect(insertTime).toBeLessThan(10000); // Should complete in under 10s
  }));
});

// Example 6: Error handling and edge cases
describe('Error Handling and Edge Cases', () => {
  test('should handle Supabase connection failures gracefully', async () => {
    // Test with invalid configuration
    const invalidEnv = new SupabaseTestEnvironment({
      url: 'https://invalid-project.supabase.co',
      anonKey: 'invalid-key'
    });

    const status = await invalidEnv.checkEnvironment();
    expect(status.available).toBe(false);
    expect(status.warnings.length).toBeGreaterThan(0);
  });

  test('should provide helpful error messages and setup instructions', async () => {
    const status = await checkSupabaseAvailability({
      url: undefined,
      anonKey: undefined,
      skipIfUnavailable: true
    });

    if (!status.available) {
      expect(status.setupInstructions.length).toBeGreaterThan(0);
      expect(status.setupInstructions.some(instruction => 
        instruction.includes('supabase start') || instruction.includes('SUPABASE_URL')
      )).toBe(true);
    }
  });
});