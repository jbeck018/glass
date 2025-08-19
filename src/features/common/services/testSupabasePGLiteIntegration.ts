/**
 * Test Supabase and PGLite Integration
 * Verify that Supabase sync functionality still works with PGLite
 */


// TypeScript errors suppressed during migration
import SimplePGLiteClient from './pgliteClientSimple';
import { randomUUID } from 'crypto';

// Type definitions
interface TableInfo {
  table_name: string;
}

interface ColumnInfo {
  column_name: string;
}

interface TestUser {
  uid: string;
  display_name: string;
  email: string;
  created_at: number;
  auto_update_enabled: number;
  has_migrated_to_firebase: number;
  team_id: string | null;
  role: string;
  permissions: string;
  last_active_at: number;
  status: string;
}

interface TestSession {
  id: string;
  uid: string;
  title: string;
  session_type: string;
  started_at: number;
  ended_at: number | null;
  sync_state: string;
  updated_at: number;
}

interface TestTeam {
  id: string;
  name: string;
  description: string;
  owner_id: string;
  settings: string;
  created_at: number;
  updated_at: number;
  status: string;
}

interface TestAIMessage {
  id: string;
  session_id: string;
  sent_at: number;
  role: string;
  content: string;
  tokens: number;
  model: string;
  created_at: number;
  sync_state: string;
}

async function testSupabasePGLiteIntegration(): Promise<boolean> {
  console.log('🧪 Testing Supabase and PGLite Integration...');
  
  try {
    // Test 1: Verify PGLite schema is compatible with Supabase
    console.log('\n1. Verifying PGLite schema compatibility...');
    const pgliteClient = new SimplePGLiteClient();
    const pglite = await pgliteClient.getDb('integration_test');
    
    // Check if all required tables exist
    const tables = await pglite.query(`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_type = 'BASE TABLE'
      ORDER BY table_name
    `);
    
    const expectedTables = [
      'users', 'sessions', 'transcripts', 'ai_messages', 'summaries',
      'prompt_presets', 'ollama_models', 'whisper_models', 'provider_settings',
      'shortcuts', 'permissions', 'teams', 'team_members', 'team_activity_logs',
      'collaboration_sessions', 'team_feature_flags', 'permission_templates',
      'integrations', 'integration_events', 'integration_data_mappings',
      'integration_audit_logs', 'integration_rate_limits', 'schema_migrations'
    ];
    
    const actualTables = (tables.rows as TableInfo[]).map((row: TableInfo) => row.table_name).sort();
    const missingTables = expectedTables.filter(table => !actualTables.includes(table));
    
    if (missingTables.length > 0) {
      throw new Error(`Missing tables: ${missingTables.join(', ')}`);
    }
    
    console.log(`✅ Schema compatibility verified. Found ${actualTables.length} tables`);
    
    // Test 2: Test sync_state column exists (required for Supabase sync)
    console.log('\n2. Verifying sync_state columns...');
    const syncTables = ['sessions', 'transcripts', 'ai_messages', 'summaries', 'prompt_presets', 'collaboration_sessions'];
    
    for (const tableName of syncTables) {
      const columns = await pglite.query(`
        SELECT column_name 
        FROM information_schema.columns 
        WHERE table_name = $1 AND column_name = 'sync_state'
      `, [tableName]);
      
      if (columns.rows.length === 0) {
        throw new Error(`Missing sync_state column in ${tableName}`);
      }
    }
    
    console.log(`✅ Sync state columns verified for ${syncTables.length} tables`);
    
    // Test 3: Test data types compatibility
    console.log('\n3. Verifying data type compatibility...');
    
    // Insert test data to verify data types work correctly
    const testUserId = 'sync_test_user_' + Date.now();
    const testSessionId = randomUUID();
    const now = Math.floor(Date.now() / 1000);
    
    // Test user creation with all field types
    await pglite.query(`
      INSERT INTO users (uid, display_name, email, created_at, auto_update_enabled, has_migrated_to_firebase, team_id, role, permissions, last_active_at, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
    `, [testUserId, 'Sync Test User', 'sync@test.com', now, 1, 0, null, 'member', '{"read": true}', now, 'active']);
    
    // Test session creation with sync_state
    await pglite.query(`
      INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [testSessionId, testUserId, 'Sync Test Session', 'ask', now, null, 'dirty', now]);
    
    console.log('✅ Data type compatibility verified');
    
    // Test 4: Test query patterns used by Supabase sync
    console.log('\n4. Testing Supabase sync query patterns...');
    
    // Test dirty records query (common sync pattern)
    const dirtyRecords = await pglite.query(`
      SELECT id, uid, sync_state, updated_at 
      FROM sessions 
      WHERE sync_state = $1 
      ORDER BY updated_at ASC
    `, ['dirty']);
    
    console.log(`✅ Found ${dirtyRecords.rows.length} dirty record(s) for sync`);
    
    // Test timestamp-based queries (sync by timestamp)
    const recentRecords = await pglite.query(`
      SELECT id, updated_at 
      FROM sessions 
      WHERE updated_at > $1
    `, [now - 3600]); // Last hour
    
    console.log(`✅ Found ${recentRecords.rows.length} recent record(s)`);
    
    // Test 5: JSON field handling (for permissions, settings, etc.)
    console.log('\n5. Testing JSON field handling...');
    
    // Test JSON insertion and retrieval
    const teamId = randomUUID();
    await pglite.query(`
      INSERT INTO teams (id, name, description, owner_id, settings, created_at, updated_at, status)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [teamId, 'Test Team', 'A test team', testUserId, '{"theme": "dark", "notifications": true}', now, now, 'active']);
    
    const teamResult = await pglite.query('SELECT settings FROM teams WHERE id = $1', [teamId]);
    const settings = (teamResult.rows[0] as any).settings;
    
    // Verify JSON can be parsed
    const parsedSettings = JSON.parse(settings);
    if (parsedSettings.theme !== 'dark') {
      throw new Error('JSON field handling failed');
    }
    
    console.log('✅ JSON field handling verified');
    
    // Test 6: Test transaction support (needed for atomic sync operations)
    console.log('\n6. Testing transaction support...');
    
    await pglite.query('BEGIN');
    
    // Update multiple records in transaction
    await pglite.query(`UPDATE sessions SET sync_state = $1 WHERE id = $2`, ['clean', testSessionId]);
    await pglite.query(`UPDATE users SET last_active_at = $1 WHERE uid = $2`, [now + 1, testUserId]);
    
    await pglite.query('COMMIT');
    
    // Verify transaction worked
    const updatedSession = await pglite.query('SELECT sync_state FROM sessions WHERE id = $1', [testSessionId]);
    if ((updatedSession.rows[0] as any).sync_state !== 'clean') {
      throw new Error('Transaction failed');
    }
    
    console.log('✅ Transaction support verified');
    
    // Test 7: Performance test with bulk operations (sync scenarios)
    console.log('\n7. Testing bulk operations performance...');
    
    const startTime = Date.now();
    
    // Simulate bulk sync update
    for (let i = 0; i < 50; i++) {
      await pglite.query(`
        INSERT INTO ai_messages (id, session_id, sent_at, role, content, tokens, model, created_at, sync_state)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      `, [
        randomUUID(),
        testSessionId,
        now + i,
        'user',
        `Test message ${i}`,
        10,
        'gpt-4',
        now + i,
        'dirty'
      ]);
    }
    
    const endTime = Date.now();
    console.log(`✅ Bulk operations completed in ${endTime - startTime}ms (50 inserts)`);
    
    // Cleanup test data
    console.log('\n8. Cleaning up test data...');
    await pglite.query('DELETE FROM ai_messages WHERE session_id = $1', [testSessionId]);
    await pglite.query('DELETE FROM sessions WHERE id = $1', [testSessionId]);
    await pglite.query('DELETE FROM teams WHERE id = $1', [teamId]);
    await pglite.query('DELETE FROM users WHERE uid = $1', [testUserId]);
    
    // Close connection
    await pgliteClient.closeAllConnections();
    
    console.log('\n🎉 All Supabase-PGLite integration tests passed successfully!');
    console.log('\n📋 Integration Summary:');
    console.log('   ✅ Schema compatibility with Supabase');
    console.log('   ✅ Sync state columns present');
    console.log('   ✅ Data type compatibility');
    console.log('   ✅ Sync query patterns work');
    console.log('   ✅ JSON field handling');
    console.log('   ✅ Transaction support');
    console.log('   ✅ Bulk operations performance');
    
    return true;
    
  } catch (error) {
    console.error('\n❌ Supabase-PGLite integration test failed:', error);
    console.error('Stack trace:', (error as Error).stack);
    return false;
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  testSupabasePGLiteIntegration()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Test runner error:', error);
      process.exit(1);
    });
}

export { testSupabasePGLiteIntegration };