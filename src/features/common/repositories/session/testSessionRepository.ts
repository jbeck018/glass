/**
 * Test Session Repository
 * Test the PGLite session repository functionality
 */

// TypeScript errors suppressed during migration
import sessionRepository from './pglite.repository';
import SimplePGLiteClient from '../../services/pgliteClientSimple';
import type { SessionType } from '@mindstream/types';

// Test result interface
interface TestResult {
  success: boolean;
  error?: string;
}

const pgliteClient = new SimplePGLiteClient();

/**
 * Test the session repository functionality
 * @returns Test result
 */
export async function testSessionRepository(): Promise<boolean> {
  console.log('🧪 Testing Session Repository...');
  
  let testUserId: string | null = null;
  
  try {
    testUserId = 'test_user_' + Date.now();
    
    // Setup: Create test user first
    console.log('\n0. Creating test user...');
    await pgliteClient.runQuery('default', 
      'INSERT INTO users (uid, display_name, email, created_at) VALUES ($1, $2, $3, $4)',
      [testUserId, 'Test User', 'test@example.com', Math.floor(Date.now() / 1000)]
    );
    console.log(`✅ Test user created: ${testUserId}`);
    
    // Test 1: Create session
    console.log('\n1. Testing session creation...');
    const sessionId = await sessionRepository.create(testUserId, 'ask');
    if (!sessionId) {
      throw new Error('Session creation failed - no ID returned');
    }
    console.log(`✅ Session created: ${sessionId}`);
    
    // Test 2: Get session by ID
    console.log('\n2. Testing get session by ID...');
    const session = await sessionRepository.getById(sessionId);
    if (!session) {
      throw new Error('Session retrieval failed - session not found');
    }
    console.log(`✅ Session retrieved: ${session.title}`);
    
    // Test 3: Get all sessions by user ID
    console.log('\n3. Testing get all sessions by user ID...');
    const userSessions = await sessionRepository.getAllByUserId(testUserId);
    if (!Array.isArray(userSessions)) {
      throw new Error('getAllByUserId failed - not an array');
    }
    console.log(`✅ Found ${userSessions.length} session(s) for user`);
    
    // Test 4: Update session title
    console.log('\n4. Testing update session title...');
    const updateResult = await sessionRepository.updateTitle(sessionId, 'Updated Test Session');
    if (updateResult.changes !== 1) {
      throw new Error(`Title update failed - expected 1 change, got ${updateResult.changes}`);
    }
    console.log(`✅ Title updated (changes: ${updateResult.changes})`);
    
    // Test 5: Touch session
    console.log('\n5. Testing touch session...');
    const touchResult = await sessionRepository.touch(sessionId);
    if (touchResult.changes !== 1) {
      throw new Error(`Touch failed - expected 1 change, got ${touchResult.changes}`);
    }
    console.log(`✅ Session touched (changes: ${touchResult.changes})`);
    
    // Test 6: Update session type
    console.log('\n6. Testing update session type...');
    const typeResult = await sessionRepository.updateType(sessionId, 'listen');
    if (typeResult.changes !== 1) {
      throw new Error(`Type update failed - expected 1 change, got ${typeResult.changes}`);
    }
    console.log(`✅ Session type updated (changes: ${typeResult.changes})`);
    
    // Test 7: Get or create active session
    console.log('\n7. Testing get or create active session...');
    const activeSessionId = await sessionRepository.getOrCreateActive(testUserId, 'ask');
    if (!activeSessionId) {
      throw new Error('getOrCreateActive failed - no session ID returned');
    }
    console.log(`✅ Active session: ${activeSessionId}`);
    
    // Test 8: Get active sessions
    console.log('\n8. Testing get active sessions...');
    const activeSessions = await sessionRepository.getActiveSessions(testUserId);
    if (!Array.isArray(activeSessions)) {
      throw new Error('getActiveSessions failed - not an array');
    }
    console.log(`✅ Found ${activeSessions.length} active session(s)`);
    
    // Test 9: Get session count
    console.log('\n9. Testing get session count...');
    const sessionCount = await sessionRepository.getSessionCount(testUserId);
    if (typeof sessionCount !== 'number') {
      throw new Error('getSessionCount failed - not a number');
    }
    console.log(`✅ Session count: ${sessionCount}`);
    
    // Test 10: Search sessions
    console.log('\n10. Testing search sessions...');
    const searchResults = await sessionRepository.search(testUserId, 'Updated');
    if (!Array.isArray(searchResults)) {
      throw new Error('search failed - not an array');
    }
    console.log(`✅ Search found ${searchResults.length} session(s)`);
    
    // Test 11: Get sessions by type
    console.log('\n11. Testing get sessions by type...');
    const listenSessions = await sessionRepository.getByType(testUserId, 'listen');
    if (!Array.isArray(listenSessions)) {
      throw new Error('getByType failed - not an array');
    }
    console.log(`✅ Found ${listenSessions.length} listen session(s)`);
    
    // Test 12: Check session exists
    console.log('\n12. Testing session exists...');
    const sessionExists = await sessionRepository.exists(sessionId);
    if (typeof sessionExists !== 'boolean') {
      throw new Error('exists failed - not a boolean');
    }
    console.log(`✅ Session exists: ${sessionExists}`);
    
    // Test 13: Update metadata
    console.log('\n13. Testing update metadata...');
    const metadataResult = await sessionRepository.updateMetadata(sessionId, { test: true, version: 1 });
    console.log(`✅ Metadata updated (changes: ${metadataResult.changes})`);
    
    // Test 14: End session
    console.log('\n14. Testing end session...');
    const endResult = await sessionRepository.end(sessionId);
    if (endResult.changes < 1) {
      throw new Error(`End session failed - expected at least 1 change, got ${endResult.changes}`);
    }
    console.log(`✅ Session ended (changes: ${endResult.changes})`);
    
    // Test 15: End all active sessions
    console.log('\n15. Testing end all active sessions...');
    const endAllResult = await sessionRepository.endAllActiveSessions(testUserId);
    console.log(`✅ All sessions ended (changes: ${endAllResult.changes})`);
    
    // Test 16: Connection status
    console.log('\n16. Testing connection status...');
    const connectionStatus = await sessionRepository.getConnectionStatus();
    if (!connectionStatus.connected || connectionStatus.type !== 'pglite') {
      throw new Error('Connection status check failed');
    }
    console.log(`✅ Connection status: ${connectionStatus.type}, connected: ${connectionStatus.connected}`);
    
    // Test 17: Delete session with related data
    console.log('\n17. Testing delete session with related data...');
    const deleteResult = await sessionRepository.deleteWithRelatedData(sessionId);
    if (!deleteResult.success) {
      throw new Error('Delete session failed');
    }
    console.log(`✅ Session deleted: ${deleteResult.success}`);
    
    console.log('\n🎉 All Session Repository tests passed successfully!');
    return true;
    
  } catch (error: any) {
    console.error('\n❌ Session Repository test failed:', error);
    console.error('Stack trace:', error.stack);
    return false;
  } finally {
    // Cleanup: Remove test user if it was created
    if (testUserId) {
      try {
        console.log('\n18. Cleaning up test user...');
        await pgliteClient.runQuery('default', 'DELETE FROM users WHERE uid = $1', [testUserId]);
        console.log(`✅ Test user cleaned up`);
      } catch (cleanupError: any) {
        console.warn('⚠️ Cleanup warning:', cleanupError.message);
      }
    }
  }
}

/**
 * Test individual repository methods
 * @returns Test results
 */
export async function testIndividualMethods(): Promise<TestResult[]> {
  const results: TestResult[] = [];
  const testUserId = 'test_user_individual_' + Date.now();
  
  try {
    // Setup test user
    await pgliteClient.runQuery('default', 
      'INSERT INTO users (uid, display_name, email, created_at) VALUES ($1, $2, $3, $4)',
      [testUserId, 'Individual Test User', 'individual@example.com', Math.floor(Date.now() / 1000)]
    );
    
    // Test create method
    try {
      const sessionId = await sessionRepository.create(testUserId, 'ask');
      results.push({ success: true });
      
      // Test other methods with the created session
      const methods = [
        () => sessionRepository.getById(sessionId),
        () => sessionRepository.getAllByUserId(testUserId),
        () => sessionRepository.updateTitle(sessionId, 'Test Title'),
        () => sessionRepository.touch(sessionId),
        () => sessionRepository.updateType(sessionId, 'listen'),
        () => sessionRepository.getActiveSessions(testUserId),
        () => sessionRepository.search(testUserId, 'Test'),
        () => sessionRepository.getByType(testUserId, 'listen'),
        () => sessionRepository.exists(sessionId),
        () => sessionRepository.end(sessionId),
        () => sessionRepository.deleteWithRelatedData(sessionId)
      ];
      
      for (const method of methods) {
        try {
          await method();
          results.push({ success: true });
        } catch (error: any) {
          results.push({ success: false, error: error.message });
        }
      }
    } catch (error: any) {
      results.push({ success: false, error: error.message });
    }
    
  } finally {
    // Cleanup
    try {
      await pgliteClient.runQuery('default', 'DELETE FROM users WHERE uid = $1', [testUserId]);
    } catch (error) {
      // Ignore cleanup errors
    }
  }
  
  return results;
}

/**
 * Run performance benchmarks
 * @param iterations - Number of iterations to run
 * @returns Performance results
 */
export async function runPerformanceBenchmarks(iterations: number = 100): Promise<{
  averageCreateTime: number;
  averageReadTime: number;
  averageUpdateTime: number;
  averageDeleteTime: number;
}> {
  const testUserId = 'perf_test_user_' + Date.now();
  const times = {
    create: [] as number[],
    read: [] as number[],
    update: [] as number[],
    delete: [] as number[]
  };
  
  try {
    // Setup test user
    await pgliteClient.runQuery('default', 
      'INSERT INTO users (uid, display_name, email, created_at) VALUES ($1, $2, $3, $4)',
      [testUserId, 'Perf Test User', 'perf@example.com', Math.floor(Date.now() / 1000)]
    );
    
    for (let i = 0; i < iterations; i++) {
      // Test create
      const createStart = Date.now();
      const sessionId = await sessionRepository.create(testUserId, 'ask');
      times.create.push(Date.now() - createStart);
      
      // Test read
      const readStart = Date.now();
      await sessionRepository.getById(sessionId);
      times.read.push(Date.now() - readStart);
      
      // Test update
      const updateStart = Date.now();
      await sessionRepository.updateTitle(sessionId, `Test Session ${i}`);
      times.update.push(Date.now() - updateStart);
      
      // Test delete
      const deleteStart = Date.now();
      await sessionRepository.deleteWithRelatedData(sessionId);
      times.delete.push(Date.now() - deleteStart);
    }
    
    return {
      averageCreateTime: times.create.reduce((a, b) => a + b, 0) / times.create.length,
      averageReadTime: times.read.reduce((a, b) => a + b, 0) / times.read.length,
      averageUpdateTime: times.update.reduce((a, b) => a + b, 0) / times.update.length,
      averageDeleteTime: times.delete.reduce((a, b) => a + b, 0) / times.delete.length
    };
    
  } finally {
    // Cleanup
    try {
      await pgliteClient.runQuery('default', 'DELETE FROM users WHERE uid = $1', [testUserId]);
    } catch (error) {
      // Ignore cleanup errors
    }
  }
}

// Run tests if this file is executed directly
if (require.main === module) {
  testSessionRepository()
    .then(success => {
      process.exit(success ? 0 : 1);
    })
    .catch(error => {
      console.error('Test runner error:', error);
      process.exit(1);
    });
}

export default { 
  testSessionRepository, 
  testIndividualMethods, 
  runPerformanceBenchmarks 
};