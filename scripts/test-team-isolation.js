#!/usr/bin/env node

/**
 * Team Data Isolation Testing Script
 * Tests team isolation, security, and data integrity
 */

const path = require('path');
const sqliteClient = require('../src/features/common/services/sqliteClient');
const crypto = require('crypto');

// UUID v4 generator function
function uuidv4() {
    return crypto.randomUUID();
}

class TeamIsolationTester {
    constructor() {
        this.db = null;
        this.testResults = {
            isolation: { passed: 0, failed: 0, tests: [] },
            security: { passed: 0, failed: 0, tests: [] },
            performance: { passed: 0, failed: 0, tests: [] },
            integrity: { passed: 0, failed: 0, tests: [] }
        };
    }

    async initialize() {
        console.log('🔧 Initializing team isolation tests...');
        
        const dbPath = path.join(__dirname, '../data/pickleglass.db');
        sqliteClient.connect(dbPath);
        this.db = sqliteClient.getDb();
        
        // Clean up any test data
        await this.cleanup();
    }

    async runAllTests() {
        console.log('🧪 Running Team Data Isolation Tests');
        console.log('=' .repeat(50));

        await this.initialize();

        // Test suites
        await this.testDataIsolation();
        await this.testSecurityConstraints();
        await this.testPerformanceQueries();
        await this.testDataIntegrity();

        // Generate report
        this.generateReport();
    }

    /**
     * Test 1: Data Isolation Between Teams
     */
    async testDataIsolation() {
        console.log('\n🔒 Testing data isolation between teams...');

        try {
            // Create test teams and users
            const team1Id = uuidv4();
            const team2Id = uuidv4();
            const user1Id = uuidv4();
            const user2Id = uuidv4();
            const user3Id = uuidv4(); // Cross-team user

            // Insert test users first (without team references to avoid FK constraint)
            this.db.prepare(`
                INSERT INTO users (uid, display_name, email, created_at)
                VALUES (?, ?, ?, ?)
            `).run(user1Id, 'User One', 'user1@test.com', Date.now());

            this.db.prepare(`
                INSERT INTO users (uid, display_name, email, created_at)
                VALUES (?, ?, ?, ?)
            `).run(user2Id, 'User Two', 'user2@test.com', Date.now());

            this.db.prepare(`
                INSERT INTO users (uid, display_name, email, created_at)
                VALUES (?, ?, ?, ?)
            `).run(user3Id, 'User Three', 'user3@test.com', Date.now());

            // Insert test teams
            this.db.prepare(`
                INSERT INTO teams (id, name, description, owner_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
            `).run(team1Id, 'Test Team 1', 'Isolation Test Team 1', user1Id, Date.now(), Date.now());

            this.db.prepare(`
                INSERT INTO teams (id, name, description, owner_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
            `).run(team2Id, 'Test Team 2', 'Isolation Test Team 2', user2Id, Date.now(), Date.now());

            // Update users with team references
            this.db.prepare(`
                UPDATE users SET team_id = ?, role = ? WHERE uid = ?
            `).run(team1Id, 'admin', user1Id);

            this.db.prepare(`
                UPDATE users SET team_id = ?, role = ? WHERE uid = ?
            `).run(team2Id, 'admin', user2Id);

            this.db.prepare(`
                UPDATE users SET team_id = ?, role = ? WHERE uid = ?
            `).run(team1Id, 'member', user3Id);

            // Add team members
            this.db.prepare(`
                INSERT INTO team_members (id, team_id, user_id, role, joined_at)
                VALUES (?, ?, ?, ?, ?)
            `).run(uuidv4(), team1Id, user1Id, 'admin', Date.now());

            this.db.prepare(`
                INSERT INTO team_members (id, team_id, user_id, role, joined_at)
                VALUES (?, ?, ?, ?, ?)
            `).run(uuidv4(), team1Id, user3Id, 'member', Date.now());

            this.db.prepare(`
                INSERT INTO team_members (id, team_id, user_id, role, joined_at)
                VALUES (?, ?, ?, ?, ?)
            `).run(uuidv4(), team2Id, user2Id, 'admin', Date.now());

            // Test 1.1: Team members isolation
            const team1Members = this.db.prepare(`
                SELECT tm.*, u.display_name 
                FROM team_members tm 
                JOIN users u ON tm.user_id = u.uid 
                WHERE tm.team_id = ?
            `).all(team1Id);

            const team2Members = this.db.prepare(`
                SELECT tm.*, u.display_name 
                FROM team_members tm 
                JOIN users u ON tm.user_id = u.uid 
                WHERE tm.team_id = ?
            `).all(team2Id);

            this.assertTest('isolation', 'Team 1 member count', team1Members.length === 2);
            this.assertTest('isolation', 'Team 2 member count', team2Members.length === 1);
            this.assertTest('isolation', 'Team 1 has correct members', 
                team1Members.some(m => m.user_id === user1Id) && 
                team1Members.some(m => m.user_id === user3Id));
            this.assertTest('isolation', 'Team 2 has correct members', 
                team2Members.some(m => m.user_id === user2Id));

            // Test 1.2: Session isolation
            const session1Id = uuidv4();
            const session2Id = uuidv4();

            this.db.prepare(`
                INSERT INTO sessions (id, uid, title, started_at)
                VALUES (?, ?, ?, ?)
            `).run(session1Id, user1Id, 'Team 1 Session', Date.now());

            this.db.prepare(`
                INSERT INTO sessions (id, uid, title, started_at)
                VALUES (?, ?, ?, ?)
            `).run(session2Id, user2Id, 'Team 2 Session', Date.now());

            // Test session access by team
            const user1Sessions = this.db.prepare(`
                SELECT s.* FROM sessions s 
                JOIN users u ON s.uid = u.uid 
                WHERE u.team_id = ?
            `).all(team1Id);

            const user2Sessions = this.db.prepare(`
                SELECT s.* FROM sessions s 
                JOIN users u ON s.uid = u.uid 
                WHERE u.team_id = ?
            `).all(team2Id);

            this.assertTest('isolation', 'Team 1 session isolation', user1Sessions.length === 1);
            this.assertTest('isolation', 'Team 2 session isolation', user2Sessions.length === 1);
            this.assertTest('isolation', 'Cross-team session access denied', 
                !user1Sessions.some(s => s.id === session2Id) && 
                !user2Sessions.some(s => s.id === session1Id));

            console.log('✅ Data isolation tests completed');

        } catch (error) {
            console.error('❌ Data isolation test failed:', error);
            this.assertTest('isolation', 'Data isolation setup', false);
        }
    }

    /**
     * Test 2: Security Constraints and Foreign Keys
     */
    async testSecurityConstraints() {
        console.log('\n🛡️  Testing security constraints...');

        try {
            // Test 2.1: Foreign key constraints
            const testTeamId = uuidv4();
            const testUserId = uuidv4();

            // Try to insert team member without team (should fail in production)
            let constraintViolation = false;
            try {
                this.db.prepare(`
                    INSERT INTO team_members (id, team_id, user_id, role, joined_at)
                    VALUES (?, ?, ?, ?, ?)
                `).run(uuidv4(), 'nonexistent-team', testUserId, 'member', Date.now());
            } catch (error) {
                constraintViolation = true; // Expected in production with FK constraints
            }

            // Test 2.2: Unique constraints
            const existingTeamId = this.db.prepare('SELECT id FROM teams LIMIT 1').get()?.id;
            const existingUserId = this.db.prepare('SELECT uid FROM users LIMIT 1').get()?.uid;

            if (existingTeamId && existingUserId) {
                let uniqueViolation = false;
                try {
                    // Try to insert duplicate team member
                    this.db.prepare(`
                        INSERT INTO team_members (id, team_id, user_id, role, joined_at)
                        VALUES (?, ?, ?, ?, ?)
                    `).run(uuidv4(), existingTeamId, existingUserId, 'member', Date.now());
                } catch (error) {
                    uniqueViolation = true; // Expected due to unique constraint
                }

                this.assertTest('security', 'Unique constraint enforcement', uniqueViolation);
            }

            // Test 2.3: Data validation
            const validationTests = [
                // Test empty required fields
                () => {
                    try {
                        this.db.prepare(`
                            INSERT INTO teams (id, name, description, owner_id, created_at, updated_at)
                            VALUES (?, ?, ?, ?, ?, ?)
                        `).run(uuidv4(), '', '', testUserId, Date.now(), Date.now());
                        return false; // Should not succeed with empty name
                    } catch (error) {
                        return true; // Expected to fail
                    }
                }
            ];

            validationTests.forEach((test, index) => {
                const result = test();
                this.assertTest('security', `Validation test ${index + 1}`, result);
            });

            console.log('✅ Security constraint tests completed');

        } catch (error) {
            console.error('❌ Security constraint test failed:', error);
            this.assertTest('security', 'Security constraints setup', false);
        }
    }

    /**
     * Test 3: Performance of Team Queries
     */
    async testPerformanceQueries() {
        console.log('\n⚡ Testing team query performance...');

        try {
            // Test 3.1: Team member lookup performance
            const startTime = Date.now();
            
            const teamId = this.db.prepare('SELECT id FROM teams LIMIT 1').get()?.id;
            if (teamId) {
                this.db.prepare(`
                    SELECT tm.*, u.display_name, u.email, u.last_active_at
                    FROM team_members tm
                    JOIN users u ON tm.user_id = u.uid
                    WHERE tm.team_id = ? AND tm.status = 'active'
                    ORDER BY tm.last_active_at DESC
                `).all(teamId);
                
                const memberQueryTime = Date.now() - startTime;
                this.assertTest('performance', 'Team member query < 10ms', memberQueryTime < 10);
                
                // Test 3.2: Activity log performance
                const activityStart = Date.now();
                this.db.prepare(`
                    SELECT action, resource_type, resource_id, created_at, metadata
                    FROM team_activity_logs
                    WHERE team_id = ?
                    ORDER BY created_at DESC
                    LIMIT 50
                `).all(teamId);
                
                const activityQueryTime = Date.now() - activityStart;
                this.assertTest('performance', 'Activity log query < 10ms', activityQueryTime < 10);
                
                // Test 3.3: Complex team analytics query
                const analyticsStart = Date.now();
                this.db.prepare(`
                    SELECT 
                        COUNT(DISTINCT tm.user_id) as member_count,
                        COUNT(DISTINCT s.id) as session_count,
                        COUNT(DISTINCT tal.id) as activity_count
                    FROM teams t
                    LEFT JOIN team_members tm ON t.id = tm.team_id AND tm.status = 'active'
                    LEFT JOIN users u ON tm.user_id = u.uid
                    LEFT JOIN sessions s ON u.uid = s.uid
                    LEFT JOIN team_activity_logs tal ON t.id = tal.team_id
                    WHERE t.id = ?
                `).get(teamId);
                
                const analyticsQueryTime = Date.now() - analyticsStart;
                this.assertTest('performance', 'Team analytics query < 20ms', analyticsQueryTime < 20);
                
                console.log(`Performance metrics:`);
                console.log(`  • Member query: ${memberQueryTime}ms`);
                console.log(`  • Activity query: ${activityQueryTime}ms`);
                console.log(`  • Analytics query: ${analyticsQueryTime}ms`);
            }

            console.log('✅ Performance tests completed');

        } catch (error) {
            console.error('❌ Performance test failed:', error);
            this.assertTest('performance', 'Performance tests setup', false);
        }
    }

    /**
     * Test 4: Data Integrity and Consistency
     */
    async testDataIntegrity() {
        console.log('\n🔍 Testing data integrity...');

        try {
            // Test 4.1: Referential integrity
            const orphanedMembers = this.db.prepare(`
                SELECT tm.* FROM team_members tm
                LEFT JOIN teams t ON tm.team_id = t.id
                WHERE t.id IS NULL
            `).all();

            this.assertTest('integrity', 'No orphaned team members', orphanedMembers.length === 0);

            const orphanedSessions = this.db.prepare(`
                SELECT s.* FROM sessions s
                LEFT JOIN users u ON s.uid = u.uid
                WHERE u.uid IS NULL
            `).all();

            this.assertTest('integrity', 'No orphaned sessions', orphanedSessions.length === 0);

            // Test 4.2: Data consistency
            const teamOwnerConsistency = this.db.prepare(`
                SELECT t.* FROM teams t
                LEFT JOIN users u ON t.owner_id = u.uid
                WHERE u.uid IS NULL
            `).all();

            this.assertTest('integrity', 'Team owner consistency', teamOwnerConsistency.length === 0);

            // Test 4.3: Index coverage
            const indexCoverage = this.db.prepare(`
                SELECT name FROM sqlite_master 
                WHERE type='index' AND name LIKE 'idx_%'
            `).all();

            this.assertTest('integrity', 'Minimum index coverage', indexCoverage.length >= 20);

            // Test 4.4: Schema consistency
            const requiredTables = [
                'teams', 'team_members', 'team_activity_logs', 
                'collaboration_sessions', 'team_feature_flags'
            ];

            for (const table of requiredTables) {
                const tableExists = this.db.prepare(`
                    SELECT name FROM sqlite_master 
                    WHERE type='table' AND name=?
                `).get(table);

                this.assertTest('integrity', `Table ${table} exists`, !!tableExists);
            }

            console.log('✅ Data integrity tests completed');

        } catch (error) {
            console.error('❌ Data integrity test failed:', error);
            this.assertTest('integrity', 'Data integrity tests setup', false);
        }
    }

    /**
     * Helper method to assert test results
     */
    assertTest(category, testName, condition) {
        const result = {
            name: testName,
            passed: condition,
            timestamp: new Date().toISOString()
        };

        this.testResults[category].tests.push(result);
        
        if (condition) {
            this.testResults[category].passed++;
            console.log(`  ✅ ${testName}`);
        } else {
            this.testResults[category].failed++;
            console.log(`  ❌ ${testName}`);
        }
    }

    /**
     * Clean up test data
     */
    async cleanup() {
        console.log('🧹 Cleaning up test data...');
        
        try {
            // Delete test data (be careful with real data)
            this.db.prepare(`DELETE FROM team_activity_logs WHERE team_id LIKE '%test%' OR user_id LIKE '%test%'`).run();
            this.db.prepare(`DELETE FROM team_members WHERE team_id LIKE '%test%' OR user_id LIKE '%test%'`).run();
            this.db.prepare(`DELETE FROM sessions WHERE uid LIKE '%test%' OR title LIKE '%test%'`).run();
            this.db.prepare(`DELETE FROM users WHERE email LIKE '%test%'`).run();
            this.db.prepare(`DELETE FROM teams WHERE name LIKE '%test%'`).run();
        } catch (error) {
            console.warn('Warning: Could not clean up all test data:', error.message);
        }
    }

    /**
     * Generate comprehensive test report
     */
    generateReport() {
        console.log('\n📊 Team Isolation Test Report');
        console.log('=' .repeat(50));

        const categories = ['isolation', 'security', 'performance', 'integrity'];
        let totalPassed = 0;
        let totalFailed = 0;

        categories.forEach(category => {
            const results = this.testResults[category];
            totalPassed += results.passed;
            totalFailed += results.failed;
            
            console.log(`\n${category.toUpperCase()}: ${results.passed}/${results.passed + results.failed} passed`);
            
            if (results.failed > 0) {
                const failedTests = results.tests.filter(t => !t.passed);
                failedTests.forEach(test => {
                    console.log(`  ❌ ${test.name}`);
                });
            }
        });

        const successRate = totalPassed / (totalPassed + totalFailed) * 100;
        
        console.log('\n📈 Overall Results:');
        console.log(`  • Total tests: ${totalPassed + totalFailed}`);
        console.log(`  • Passed: ${totalPassed}`);
        console.log(`  • Failed: ${totalFailed}`);
        console.log(`  • Success rate: ${successRate.toFixed(1)}%`);

        // Generate JSON report
        const report = {
            timestamp: new Date().toISOString(),
            summary: {
                total_tests: totalPassed + totalFailed,
                passed: totalPassed,
                failed: totalFailed,
                success_rate: successRate
            },
            categories: this.testResults,
            recommendations: this.generateRecommendations()
        };

        const reportPath = path.join(__dirname, '../TEAM_ISOLATION_TEST_REPORT.json');
        require('fs').writeFileSync(reportPath, JSON.stringify(report, null, 2));
        
        console.log(`\n✅ Detailed report saved to: ${reportPath}`);

        if (successRate >= 90) {
            console.log('🎉 Team isolation and security tests PASSED!');
        } else {
            console.log('⚠️  Some team isolation tests failed. Review and fix issues.');
        }
    }

    /**
     * Generate recommendations based on test results
     */
    generateRecommendations() {
        const recommendations = [];
        
        if (this.testResults.isolation.failed > 0) {
            recommendations.push('Review team data isolation - ensure proper scoping in queries');
        }
        
        if (this.testResults.security.failed > 0) {
            recommendations.push('Implement proper foreign key constraints and validation');
        }
        
        if (this.testResults.performance.failed > 0) {
            recommendations.push('Optimize team queries - consider additional indexes');
        }
        
        if (this.testResults.integrity.failed > 0) {
            recommendations.push('Fix data integrity issues before production deployment');
        }
        
        return recommendations;
    }
}

// Execute if run directly
if (require.main === module) {
    const tester = new TeamIsolationTester();
    tester.runAllTests().catch((error) => {
        console.error('Fatal test error:', error);
        process.exit(1);
    });
}

module.exports = TeamIsolationTester;