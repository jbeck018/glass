/**
 * Test Session Repository
 * Test the PGLite session repository functionality
 */

const sessionRepository = require('./pglite.repository');
const SimplePGLiteClient = require('../../services/pgliteClientSimple');

const pgliteClient = new SimplePGLiteClient();

async function testSessionRepository() {
    console.log('🧪 Testing Session Repository...');
    
    try {
        const testUserId = 'test_user_' + Date.now();
        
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
        console.log(`✅ Session created: ${sessionId}`);
        
        // Test 2: Get session by ID
        console.log('\n2. Testing get session by ID...');
        const session = await sessionRepository.getById(sessionId);
        console.log(`✅ Session retrieved: ${session ? session.title : 'null'}`);
        
        // Test 3: Get all sessions by user ID
        console.log('\n3. Testing get all sessions by user ID...');
        const userSessions = await sessionRepository.getAllByUserId(testUserId);
        console.log(`✅ Found ${userSessions.length} session(s) for user`);
        
        // Test 4: Update session title
        console.log('\n4. Testing update session title...');
        const updateResult = await sessionRepository.updateTitle(sessionId, 'Updated Test Session');
        console.log(`✅ Title updated (changes: ${updateResult.changes})`);
        
        // Test 5: Touch session
        console.log('\n5. Testing touch session...');
        const touchResult = await sessionRepository.touch(sessionId);
        console.log(`✅ Session touched (changes: ${touchResult.changes})`);
        
        // Test 6: Update session type
        console.log('\n6. Testing update session type...');
        const typeResult = await sessionRepository.updateType(sessionId, 'listen');
        console.log(`✅ Session type updated (changes: ${typeResult.changes})`);
        
        // Test 7: Get or create active session
        console.log('\n7. Testing get or create active session...');
        const activeSessionId = await sessionRepository.getOrCreateActive(testUserId, 'ask');
        console.log(`✅ Active session: ${activeSessionId}`);
        
        // Test 8: End session
        console.log('\n8. Testing end session...');
        const endResult = await sessionRepository.end(sessionId);
        console.log(`✅ Session ended (changes: ${endResult.changes})`);
        
        // Test 9: End all active sessions
        console.log('\n9. Testing end all active sessions...');
        const endAllResult = await sessionRepository.endAllActiveSessions(testUserId);
        console.log(`✅ All sessions ended (changes: ${endAllResult.changes})`);
        
        // Test 10: Delete session with related data
        console.log('\n10. Testing delete session with related data...');
        const deleteResult = await sessionRepository.deleteWithRelatedData(sessionId);
        console.log(`✅ Session deleted: ${deleteResult.success}`);
        
        // Cleanup: Remove test user
        console.log('\n11. Cleaning up test user...');
        await pgliteClient.runQuery('default', 'DELETE FROM users WHERE uid = $1', [testUserId]);
        console.log(`✅ Test user cleaned up`);
        
        console.log('\n🎉 All Session Repository tests passed successfully!');
        return true;
        
    } catch (error) {
        console.error('\n❌ Session Repository test failed:', error);
        console.error('Stack trace:', error.stack);
        return false;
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

module.exports = { testSessionRepository };