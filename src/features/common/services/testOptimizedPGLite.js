/**
 * Comprehensive Test Suite for Optimized PGLite Integration
 * Tests performance, functionality, and consistency of the optimized PGLite setup
 */

const OptimizedPGLiteClient = require('./pgliteClientOptimized');
const OptimizedMigrationService = require('./optimizedMigrationService');
const databaseConfigManager = require('./databaseConfigManager');
const { randomUUID } = require('crypto');

class OptimizedPGLiteTestSuite {
    constructor() {
        this.testResults = {
            passed: 0,
            failed: 0,
            errors: [],
            performance: {},
            details: []
        };
    }

    /**
     * Log test result
     * @param {string} testName - Test name
     * @param {boolean} passed - Whether test passed
     * @param {string} message - Test message
     * @param {Object} metrics - Performance metrics
     */
    logResult(testName, passed, message, metrics = null) {
        const result = {
            test: testName,
            passed,
            message,
            timestamp: new Date().toISOString()
        };
        
        if (metrics) {
            result.metrics = metrics;
            this.testResults.performance[testName] = metrics;
        }
        
        this.testResults.details.push(result);
        
        if (passed) {
            this.testResults.passed++;
            console.log(`✅ ${testName}: ${message}`);
        } else {
            this.testResults.failed++;
            this.testResults.errors.push(`${testName}: ${message}`);
            console.log(`❌ ${testName}: ${message}`);
        }
    }

    /**
     * Test optimized PGLite client initialization
     */
    async testOptimizedClientInitialization() {
        const testName = 'Optimized Client Initialization';
        const startTime = Date.now();
        
        try {
            const client = new OptimizedPGLiteClient();
            const pglite = await client.getDb('test_optimization');
            
            // Test basic connectivity
            const result = await pglite.query('SELECT 1 as test');
            const initTime = Date.now() - startTime;
            
            if (result.rows && result.rows[0].test === 1) {
                this.logResult(testName, true, 'Optimized client initialized successfully', { initTime });
                return client;
            } else {
                this.logResult(testName, false, 'Client initialized but connectivity test failed');
                return null;
            }
        } catch (error) {
            this.logResult(testName, false, `Initialization failed: ${error.message}`);
            return null;
        }
    }

    /**
     * Test database configuration manager
     */
    async testDatabaseConfigManager() {
        const testName = 'Database Config Manager';
        const startTime = Date.now();
        
        try {
            // Test configuration loading
            const config = databaseConfigManager.getConfig('provider');
            
            // Test client retrieval
            const client = databaseConfigManager.getClient('optimized');
            
            // Test connection
            const connection = await databaseConfigManager.getConnection('test_config');
            const result = await connection.query('SELECT 1 as config_test');
            
            const testTime = Date.now() - startTime;
            
            if (result.rows && result.rows[0].config_test === 1) {
                this.logResult(testName, true, 'Config manager working correctly', { testTime, config });
                return true;
            } else {
                this.logResult(testName, false, 'Config manager connection test failed');
                return false;
            }
        } catch (error) {
            this.logResult(testName, false, `Config manager test failed: ${error.message}`);
            return false;
        }
    }

    /**
     * Test schema optimization
     */
    async testSchemaOptimization() {
        const testName = 'Schema Optimization';
        const startTime = Date.now();
        
        try {
            const client = new OptimizedPGLiteClient();
            const pglite = await client.getDb('test_schema_opt');
            
            // Check if optimized indexes exist
            const indexQuery = `
                SELECT indexname 
                FROM pg_indexes 
                WHERE tablename IN ('sessions', 'transcripts', 'ai_messages', 'users')
                AND indexname LIKE 'idx_%'
                ORDER BY indexname
            `;
            
            const indexes = await pglite.query(indexQuery);
            const indexCount = indexes.rows.length;
            
            // Test query performance with indexes
            const perfTestStart = Date.now();
            await pglite.query('SELECT * FROM sessions WHERE uid = $1 ORDER BY started_at DESC LIMIT 10', ['test_user']);
            const queryTime = Date.now() - perfTestStart;
            
            const totalTime = Date.now() - startTime;
            
            if (indexCount >= 15) { // Should have many optimized indexes
                this.logResult(
                    testName, 
                    true, 
                    `Schema optimized with ${indexCount} indexes`, 
                    { totalTime, queryTime, indexCount }
                );
                return true;
            } else {
                this.logResult(testName, false, `Insufficient indexes found: ${indexCount}`);
                return false;
            }
        } catch (error) {
            this.logResult(testName, false, `Schema optimization test failed: ${error.message}`);
            return false;
        }
    }

    /**
     * Test performance optimizations
     */
    async testPerformanceOptimizations() {
        const testName = 'Performance Optimizations';
        const startTime = Date.now();
        
        try {
            const client = new OptimizedPGLiteClient();
            const pglite = await client.getDb('test_performance');
            
            // Test bulk insert performance
            const bulkInsertStart = Date.now();
            const testData = [];
            for (let i = 0; i < 1000; i++) {
                testData.push({
                    id: randomUUID(),
                    uid: 'perf_test_user',
                    title: `Performance Test Session ${i}`,
                    session_type: 'ask',
                    started_at: Date.now(),
                    updated_at: Date.now()
                });
            }
            
            await client.batchInsertRecords(pglite, 'sessions', testData);
            const bulkInsertTime = Date.now() - bulkInsertStart;
            
            // Test query performance
            const queryStart = Date.now();
            const result = await pglite.query('SELECT COUNT(*) as count FROM sessions WHERE uid = $1', ['perf_test_user']);
            const queryTime = Date.now() - queryStart;
            
            // Test complex join performance
            const joinStart = Date.now();
            await pglite.query(`
                SELECT s.id, s.title, COUNT(t.id) as transcript_count
                FROM sessions s
                LEFT JOIN transcripts t ON s.id = t.session_id
                WHERE s.uid = $1
                GROUP BY s.id, s.title
                LIMIT 100
            `, ['perf_test_user']);
            const joinTime = Date.now() - joinStart;
            
            // Cleanup
            await pglite.query('DELETE FROM sessions WHERE uid = $1', ['perf_test_user']);
            
            const totalTime = Date.now() - startTime;
            const recordCount = parseInt(result.rows[0].count);
            
            // Performance thresholds
            const bulkInsertOk = bulkInsertTime < 5000; // Should be under 5 seconds for 1000 records
            const queryOk = queryTime < 100; // Should be under 100ms for simple query
            const joinOk = joinTime < 500; // Should be under 500ms for complex join
            
            if (bulkInsertOk && queryOk && joinOk) {
                this.logResult(
                    testName, 
                    true, 
                    `Performance targets met: ${recordCount} records processed`, 
                    { 
                        totalTime, 
                        bulkInsertTime, 
                        queryTime, 
                        joinTime, 
                        recordCount,
                        recordsPerSecond: Math.round(recordCount / (bulkInsertTime / 1000))
                    }
                );
                return true;
            } else {
                this.logResult(
                    testName, 
                    false, 
                    `Performance targets not met: bulk=${bulkInsertTime}ms, query=${queryTime}ms, join=${joinTime}ms`
                );
                return false;
            }
        } catch (error) {
            this.logResult(testName, false, `Performance test failed: ${error.message}`);
            return false;
        }
    }

    /**
     * Test optimized migration service
     */
    async testOptimizedMigration() {
        const testName = 'Optimized Migration Service';
        const startTime = Date.now();
        
        try {
            const migrationService = new OptimizedMigrationService();
            
            // Create test SQLite-like data
            const testData = {
                users: [
                    {
                        uid: 'migration_test_user',
                        display_name: 'Migration Test User',
                        email: 'test@migration.com',
                        created_at: Date.now()
                    }
                ],
                sessions: [
                    {
                        id: randomUUID(),
                        uid: 'migration_test_user',
                        title: 'Migration Test Session',
                        session_type: 'ask',
                        started_at: Date.now(),
                        updated_at: Date.now()
                    }
                ]
            };
            
            // Transform data
            const transformedData = migrationService.transformDataForPostgreSQL(testData);
            
            // Test migration
            const migrationResult = await migrationService.migrateSingleOrganization(
                'test_migration_opt',
                null // No actual SQLite file for this test
            );
            
            const totalTime = Date.now() - startTime;
            
            if (migrationResult && migrationResult.success) {
                this.logResult(
                    testName, 
                    true, 
                    'Optimized migration service working correctly', 
                    { totalTime, recordCount: Object.values(testData).flat().length }
                );
                return true;
            } else {
                this.logResult(testName, false, 'Migration service test failed');
                return false;
            }
        } catch (error) {
            // Expected to fail without actual SQLite file, but should handle gracefully
            if (error.message.includes('Failed to extract data')) {
                this.logResult(testName, true, 'Migration service properly handles missing files');
                return true;
            } else {
                this.logResult(testName, false, `Migration test failed: ${error.message}`);
                return false;
            }
        }
    }

    /**
     * Test transaction performance and reliability
     */
    async testTransactionOptimizations() {
        const testName = 'Transaction Optimizations';
        const startTime = Date.now();
        
        try {
            const client = new OptimizedPGLiteClient();
            
            // Test optimized transaction with retry logic
            const transactionStart = Date.now();
            const result = await client.transaction('test_transactions', async (pglite) => {
                // Insert test data
                await pglite.query(
                    'INSERT INTO users (uid, display_name, email, created_at) VALUES ($1, $2, $3, $4)',
                    ['tx_test_user', 'Transaction Test', 'tx@test.com', Date.now()]
                );
                
                const sessionId = randomUUID();
                await pglite.query(
                    'INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)',
                    [sessionId, 'tx_test_user', 'Transaction Test Session', 'ask', Date.now(), Date.now()]
                );
                
                // Return data for verification
                const verifyResult = await pglite.query('SELECT COUNT(*) as count FROM sessions WHERE uid = $1', ['tx_test_user']);
                return verifyResult.rows[0].count;
            });
            
            const transactionTime = Date.now() - transactionStart;
            
            // Cleanup
            const pglite = await client.getDb('test_transactions');
            await pglite.query('DELETE FROM sessions WHERE uid = $1', ['tx_test_user']);
            await pglite.query('DELETE FROM users WHERE uid = $1', ['tx_test_user']);
            
            const totalTime = Date.now() - startTime;
            
            if (result === '1') {
                this.logResult(
                    testName, 
                    true, 
                    'Transaction optimizations working correctly', 
                    { totalTime, transactionTime }
                );
                return true;
            } else {
                this.logResult(testName, false, `Transaction test failed: expected 1, got ${result}`);
                return false;
            }
        } catch (error) {
            this.logResult(testName, false, `Transaction test failed: ${error.message}`);
            return false;
        }
    }

    /**
     * Test data consistency across operations
     */
    async testDataConsistency() {
        const testName = 'Data Consistency';
        const startTime = Date.now();
        
        try {
            const client = new OptimizedPGLiteClient();
            const pglite = await client.getDb('test_consistency');
            
            // Insert test user
            const userId = 'consistency_test_user';
            await pglite.query(
                'INSERT INTO users (uid, display_name, email, created_at) VALUES ($1, $2, $3, $4) ON CONFLICT (uid) DO NOTHING',
                [userId, 'Consistency Test', 'consistency@test.com', Date.now()]
            );
            
            // Insert multiple related records
            const sessionIds = [];
            for (let i = 0; i < 5; i++) {
                const sessionId = randomUUID();
                sessionIds.push(sessionId);
                
                await pglite.query(
                    'INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)',
                    [sessionId, userId, `Consistency Test Session ${i}`, 'ask', Date.now(), Date.now()]
                );
                
                // Add transcripts for each session
                for (let j = 0; j < 3; j++) {
                    await pglite.query(
                        'INSERT INTO transcripts (id, session_id, start_at, end_at, speaker, text, created_at) VALUES ($1, $2, $3, $4, $5, $6, $7)',
                        [randomUUID(), sessionId, Date.now(), Date.now(), 'test_speaker', `Test transcript ${j}`, Date.now()]
                    );
                }
            }
            
            // Verify data consistency
            const userCount = await pglite.query('SELECT COUNT(*) as count FROM users WHERE uid = $1', [userId]);
            const sessionCount = await pglite.query('SELECT COUNT(*) as count FROM sessions WHERE uid = $1', [userId]);
            const transcriptCount = await pglite.query(
                'SELECT COUNT(*) as count FROM transcripts WHERE session_id IN (SELECT id FROM sessions WHERE uid = $1)',
                [userId]
            );
            
            // Test foreign key relationships
            const joinResult = await pglite.query(`
                SELECT s.id, s.title, COUNT(t.id) as transcript_count
                FROM sessions s
                LEFT JOIN transcripts t ON s.id = t.session_id
                WHERE s.uid = $1
                GROUP BY s.id, s.title
                ORDER BY s.title
            `, [userId]);
            
            // Cleanup
            await pglite.query('DELETE FROM transcripts WHERE session_id IN (SELECT id FROM sessions WHERE uid = $1)', [userId]);
            await pglite.query('DELETE FROM sessions WHERE uid = $1', [userId]);
            await pglite.query('DELETE FROM users WHERE uid = $1', [userId]);
            
            const totalTime = Date.now() - startTime;
            
            const expectedUsers = 1;
            const expectedSessions = 5;
            const expectedTranscripts = 15; // 5 sessions * 3 transcripts each
            
            const usersOk = parseInt(userCount.rows[0].count) === expectedUsers;
            const sessionsOk = parseInt(sessionCount.rows[0].count) === expectedSessions;
            const transcriptsOk = parseInt(transcriptCount.rows[0].count) === expectedTranscripts;
            const joinsOk = joinResult.rows.length === expectedSessions;
            
            if (usersOk && sessionsOk && transcriptsOk && joinsOk) {
                this.logResult(
                    testName, 
                    true, 
                    'Data consistency maintained across all operations', 
                    { 
                        totalTime, 
                        users: parseInt(userCount.rows[0].count),
                        sessions: parseInt(sessionCount.rows[0].count),
                        transcripts: parseInt(transcriptCount.rows[0].count)
                    }
                );
                return true;
            } else {
                this.logResult(
                    testName, 
                    false, 
                    `Data consistency issues: users=${userCount.rows[0].count}/${expectedUsers}, sessions=${sessionCount.rows[0].count}/${expectedSessions}, transcripts=${transcriptCount.rows[0].count}/${expectedTranscripts}`
                );
                return false;
            }
        } catch (error) {
            this.logResult(testName, false, `Data consistency test failed: ${error.message}`);
            return false;
        }
    }

    /**
     * Test system status and monitoring
     */
    async testSystemStatus() {
        const testName = 'System Status & Monitoring';
        const startTime = Date.now();
        
        try {
            // Test database status
            const status = await databaseConfigManager.getDatabaseStatus();
            
            // Test performance optimization
            const optimizationResult = await databaseConfigManager.optimizePerformance();
            
            // Test migration status check
            const migrationStatus = await databaseConfigManager.checkMigrationStatus();
            
            const totalTime = Date.now() - startTime;
            
            const statusOk = status && status.clients && status.clients.available.length > 0;
            const optimizationOk = optimizationResult && Array.isArray(optimizationResult.analyzed);
            const migrationOk = migrationStatus && migrationStatus.status;
            
            if (statusOk && optimizationOk && migrationOk) {
                this.logResult(
                    testName, 
                    true, 
                    'System status and monitoring working correctly', 
                    { 
                        totalTime, 
                        clients: status.clients.available.length,
                        tenants: status.tenants.length,
                        migrationStatus: migrationStatus.status
                    }
                );
                return true;
            } else {
                this.logResult(testName, false, 'System status checks failed');
                return false;
            }
        } catch (error) {
            this.logResult(testName, false, `System status test failed: ${error.message}`);
            return false;
        }
    }

    /**
     * Run comprehensive test suite
     */
    async runAllTests() {
        console.log('🧪 Starting Comprehensive Optimized PGLite Test Suite...');
        console.log('');
        
        const suiteStartTime = Date.now();
        
        // Run all tests
        await this.testOptimizedClientInitialization();
        await this.testDatabaseConfigManager();
        await this.testSchemaOptimization();
        await this.testPerformanceOptimizations();
        await this.testOptimizedMigration();
        await this.testTransactionOptimizations();
        await this.testDataConsistency();
        await this.testSystemStatus();
        
        const totalSuiteTime = Date.now() - suiteStartTime;
        
        // Generate summary
        console.log('');
        console.log('📊 Test Suite Summary:');
        console.log(`Total Tests: ${this.testResults.passed + this.testResults.failed}`);
        console.log(`Passed: ${this.testResults.passed}`);
        console.log(`Failed: ${this.testResults.failed}`);
        console.log(`Success Rate: ${Math.round((this.testResults.passed / (this.testResults.passed + this.testResults.failed)) * 100)}%`);
        console.log(`Total Time: ${totalSuiteTime}ms`);
        
        if (this.testResults.failed > 0) {
            console.log('');
            console.log('❌ Failed Tests:');
            this.testResults.errors.forEach(error => console.log(`  - ${error}`));
        }
        
        if (Object.keys(this.testResults.performance).length > 0) {
            console.log('');
            console.log('⚡ Performance Metrics:');
            Object.entries(this.testResults.performance).forEach(([test, metrics]) => {
                console.log(`  ${test}:`, metrics);
            });
        }
        
        console.log('');
        if (this.testResults.failed === 0) {
            console.log('🎉 All optimized PGLite tests passed successfully!');
        } else {
            console.log('⚠️  Some tests failed. Please review the errors above.');
        }
        
        return this.testResults;
    }

    /**
     * Cleanup test resources
     */
    async cleanup() {
        try {
            console.log('🧹 Cleaning up test resources...');
            
            // Close all database connections
            await databaseConfigManager.shutdown();
            
            console.log('✅ Cleanup completed');
        } catch (error) {
            console.error('❌ Cleanup failed:', error.message);
        }
    }
}

// Run tests if this file is executed directly
if (require.main === module) {
    const testSuite = new OptimizedPGLiteTestSuite();
    
    testSuite.runAllTests()
        .then(() => testSuite.cleanup())
        .catch(error => {
            console.error('Test suite failed:', error);
            process.exit(1);
        });
}

module.exports = OptimizedPGLiteTestSuite;
