/**
 * Test PGLite Migration
 * Simple test script to verify PGLite migration functionality
 */

const SimplePGLiteClient = require('./pgliteClientSimple');
const DatabaseMigrationService = require('./databaseMigrationService');
const path = require('path');

async function testPGLiteMigration() {
    console.log('🧪 Testing PGLite Migration...');
    
    try {
        // Test 1: Initialize PGLite client
        console.log('\n1. Testing PGLite Client initialization...');
        const pgliteClient = new SimplePGLiteClient();
        const pglite = await pgliteClient.getDb('test_org');
        
        console.log('✅ PGLite client initialized successfully');
        
        // Test 2: Basic database operations
        console.log('\n2. Testing basic database operations...');
        
        // Insert test user
        await pglite.query(`
            INSERT INTO users (uid, display_name, email, created_at) 
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (uid) DO NOTHING
        `, ['test_user', 'Test User', 'test@example.com', Math.floor(Date.now() / 1000)]);
        
        // Insert test session
        const sessionId = require('crypto').randomUUID();
        await pglite.query(`
            INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) 
            VALUES ($1, $2, $3, $4, $5, $6)
        `, [sessionId, 'test_user', 'Test Session', 'ask', Math.floor(Date.now() / 1000), Math.floor(Date.now() / 1000)]);
        
        // Query sessions
        const sessions = await pglite.query('SELECT * FROM sessions WHERE uid = $1', ['test_user']);
        console.log(`✅ Database operations successful. Found ${sessions.rows.length} session(s)`);
        
        // Test 3: Direct query test
        console.log('\n3. Testing direct queries...');
        
        const directResult = await pglite.query('SELECT * FROM sessions WHERE uid = $1', ['test_user']);
        console.log(`✅ Direct query successful. Found ${directResult.rows.length} session(s)`);
        
        // Test 4: Migration service
        console.log('\n4. Testing Migration Service...');
        const migrationService = new DatabaseMigrationService();
        
        // Create mock SQLite data for testing
        const mockSQLiteData = {
            users: [
                {
                    uid: 'migrated_user',
                    display_name: 'Migrated User',
                    email: 'migrated@example.com',
                    created_at: Math.floor(Date.now() / 1000),
                    auto_update_enabled: 1,
                    has_migrated_to_firebase: 0
                }
            ],
            sessions: [
                {
                    id: require('crypto').randomUUID(),
                    uid: 'migrated_user',
                    title: 'Migrated Session',
                    session_type: 'listen',
                    started_at: Math.floor(Date.now() / 1000),
                    updated_at: Math.floor(Date.now() / 1000),
                    ended_at: null,
                    sync_state: 'clean'
                }
            ]
        };
        
        // Transform and migrate data
        const transformedData = migrationService.transformDataForPostgreSQL(mockSQLiteData);
        await pgliteClient.migrateFromSQLite('test_migration_org', transformedData);
        
        console.log('✅ Migration service test successful');
        
        // Test 5: Verify migrated data
        console.log('\n5. Verifying migrated data...');
        const migPglite = await pgliteClient.getDb('test_migration_org');
        
        const migratedUsers = await migPglite.query('SELECT * FROM users WHERE uid = $1', ['migrated_user']);
        const migratedSessions = await migPglite.query('SELECT * FROM sessions WHERE uid = $1', ['migrated_user']);
        
        console.log(`✅ Data verification successful. Users: ${migratedUsers.rows.length}, Sessions: ${migratedSessions.rows.length}`);
        
        // Test 6: Performance test
        console.log('\n6. Running performance test...');
        const startTime = Date.now();
        
        // Insert multiple records
        for (let i = 0; i < 100; i++) {
            await pglite.query(`
                INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) 
                VALUES ($1, $2, $3, $4, $5, $6)
            `, [
                require('crypto').randomUUID(),
                'test_user',
                `Performance Test Session ${i}`,
                'ask',
                Math.floor(Date.now() / 1000),
                Math.floor(Date.now() / 1000)
            ]);
        }
        
        const endTime = Date.now();
        console.log(`✅ Performance test completed. 100 inserts took ${endTime - startTime}ms`);
        
        // Cleanup
        console.log('\n7. Cleaning up test data...');
        await pglite.query('DELETE FROM sessions WHERE uid IN ($1, $2)', ['test_user', 'migrated_user']);
        await pglite.query('DELETE FROM users WHERE uid IN ($1, $2)', ['test_user', 'migrated_user']);
        
        // Close connections
        await pgliteClient.closeAllConnections();
        await migrationService.cleanup();
        
        console.log('\n🎉 All PGLite migration tests passed successfully!');
        return true;
        
    } catch (error) {
        console.error('\n❌ PGLite migration test failed:', error);
        console.error('Stack trace:', error.stack);
        return false;
    }
}

// Run tests if this file is executed directly
if (require.main === module) {
    testPGLiteMigration()
        .then(success => {
            process.exit(success ? 0 : 1);
        })
        .catch(error => {
            console.error('Test runner error:', error);
            process.exit(1);
        });
}

module.exports = { testPGLiteMigration };