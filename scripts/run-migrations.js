#!/usr/bin/env node

/**
 * Migration Execution Script for MindStream Glass
 * Handles both SQLite and TrailBase migrations with comprehensive validation
 */

const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

// Import migration system
const { MigrationRunner } = require('../src/features/common/config/migrations');
const sqliteClient = require('../src/features/common/services/sqliteClient');

class MigrationExecutor {
    constructor() {
        this.results = {
            sqlite: { success: false, migrations: [], errors: [] },
            trailbase: { success: false, migrations: [], errors: [] },
            performance: { indexes: [], constraints: [], timing: {} }
        };
        this.startTime = Date.now();
    }

    /**
     * Main execution function
     */
    async execute() {
        console.log('🚀 Starting MindStream Glass Database Migrations');
        console.log('=' .repeat(60));

        try {
            // Step 1: Validate migration integrity
            await this.validateMigrations();
            
            // Step 2: Execute SQLite migrations
            await this.executeSQLiteMigrations();
            
            // Step 3: Execute TrailBase migrations (if available)
            await this.executeTrailBaseMigrations();
            
            // Step 4: Validate results
            await this.validateResults();
            
            // Step 5: Run performance tests
            await this.runPerformanceTests();
            
            // Step 6: Test rollback functionality
            await this.testRollbackFunctionality();
            
            // Step 7: Generate report
            await this.generateReport();
            
            console.log('✅ Migration execution completed successfully!');
            
        } catch (error) {
            console.error('❌ Migration execution failed:', error);
            throw error;
        }
    }

    /**
     * Validate migration file integrity
     */
    async validateMigrations() {
        console.log('\n📋 Validating migration files...');
        
        const migrationPath = path.join(__dirname, '../src/features/common/config/migrations');
        const files = fs.readdirSync(migrationPath)
            .filter(file => file.match(/^\d{3}_.*\.js$/) && file !== 'migrationRunner.js')
            .sort();

        console.log(`Found ${files.length} migration files:`);
        
        const versions = [];
        for (const file of files) {
            try {
                const migration = require(path.join(migrationPath, file));
                
                // Validate structure
                if (!migration.version || !migration.description || !migration.up || !migration.down) {
                    throw new Error(`Invalid migration structure in ${file}`);
                }
                
                // Check version sequence
                versions.push(migration.version);
                console.log(`  ✓ ${file} (v${migration.version}): ${migration.description}`);
                
            } catch (error) {
                console.error(`  ❌ ${file}: ${error.message}`);
                throw error;
            }
        }

        // Validate version sequence
        for (let i = 1; i < versions.length; i++) {
            if (versions[i] !== versions[i-1] + 1) {
                throw new Error(`Non-sequential versions: ${versions[i-1]} -> ${versions[i]}`);
            }
        }
        
        console.log('✅ All migration files validated successfully');
    }

    /**
     * Execute SQLite migrations
     */
    async executeSQLiteMigrations() {
        console.log('\n🗄️  Executing SQLite migrations...');
        
        try {
            // Initialize database connection
            const dbPath = path.join(__dirname, '../data/pickleglass.db');
            sqliteClient.connect(dbPath);
            const db = sqliteClient.getDb();
            const runner = new MigrationRunner(db);
            
            // Get current status
            const preStatus = await runner.getStatus();
            console.log(`Current database version: ${preStatus.currentVersion}`);
            console.log(`Pending migrations: ${preStatus.pendingCount}`);
            
            if (preStatus.pendingCount === 0) {
                console.log('✅ No pending SQLite migrations');
                this.results.sqlite.success = true;
                return;
            }
            
            // Run migrations
            const success = await runner.runMigrations();
            
            if (success) {
                const postStatus = await runner.getStatus();
                console.log(`✅ SQLite migrations completed. New version: ${postStatus.currentVersion}`);
                
                this.results.sqlite.success = true;
                this.results.sqlite.migrations = postStatus.appliedMigrations;
            } else {
                throw new Error('SQLite migrations failed');
            }
            
        } catch (error) {
            console.error('❌ SQLite migration error:', error);
            this.results.sqlite.errors.push(error.message);
            throw error;
        }
    }

    /**
     * Execute TrailBase migrations
     */
    async executeTrailBaseMigrations() {
        console.log('\n🐘 Executing TrailBase migrations...');
        
        try {
            const trailbasePath = path.join(__dirname, '../migrations/trailbase');
            
            if (!fs.existsSync(trailbasePath)) {
                console.log('⚠️  No TrailBase migrations found, skipping...');
                return;
            }
            
            const sqlFiles = fs.readdirSync(trailbasePath)
                .filter(file => file.endsWith('.sql'))
                .sort();
            
            console.log(`Found ${sqlFiles.length} TrailBase migration files:`);
            
            for (const file of sqlFiles) {
                console.log(`  • ${file}`);
            }
            
            // Check if TrailBase is accessible
            try {
                execSync('curl -f http://localhost:8080/api/health', { timeout: 5000 });
                console.log('✅ TrailBase is accessible, executing migrations...');
                
                // Execute SQL migrations via TrailBase API or direct connection
                // This would require TrailBase SDK or direct PostgreSQL connection
                console.log('⚠️  TrailBase migrations require TrailBase SDK - marking as pending');
                
            } catch (error) {
                console.log('⚠️  TrailBase not accessible, skipping migrations');
                this.results.trailbase.errors.push('TrailBase service not accessible');
            }
            
        } catch (error) {
            console.error('❌ TrailBase migration error:', error);
            this.results.trailbase.errors.push(error.message);
        }
    }

    /**
     * Validate migration results
     */
    async validateResults() {
        console.log('\n✅ Validating migration results...');
        
        try {
            const db = sqliteClient.getDb();
            
            // Check critical tables exist
            const tables = [
                'users', 'teams', 'team_members', 'sessions',
                'transcripts', 'ai_messages', 'team_activity_logs',
                'collaboration_sessions', 'team_feature_flags'
            ];
            
            for (const table of tables) {
                const result = db.prepare(`
                    SELECT name FROM sqlite_master 
                    WHERE type='table' AND name=?
                `).get(table);
                
                if (result) {
                    console.log(`  ✓ Table '${table}' exists`);
                } else {
                    throw new Error(`Table '${table}' not found`);
                }
            }
            
            // Check indexes
            const indexes = db.prepare(`
                SELECT name FROM sqlite_master 
                WHERE type='index' AND name LIKE 'idx_%'
            `).all();
            
            console.log(`✅ Found ${indexes.length} performance indexes`);
            this.results.performance.indexes = indexes.map(idx => idx.name);
            
            // Check foreign key constraints
            db.exec('PRAGMA foreign_keys = ON');
            const fkCheck = db.prepare('PRAGMA foreign_key_check').all();
            
            if (fkCheck.length === 0) {
                console.log('✅ All foreign key constraints are valid');
            } else {
                console.warn('⚠️  Foreign key constraint violations found:', fkCheck);
            }
            
        } catch (error) {
            console.error('❌ Validation error:', error);
            throw error;
        }
    }

    /**
     * Run performance tests on team operations
     */
    async runPerformanceTests() {
        console.log('\n⚡ Running performance tests...');
        
        try {
            const db = sqliteClient.getDb();
            const startTime = Date.now();
            
            // Test team member query performance
            db.prepare(`
                SELECT tm.*, u.display_name, u.email 
                FROM team_members tm 
                JOIN users u ON tm.user_id = u.uid 
                WHERE tm.team_id = ? AND tm.status = 'active'
                LIMIT 1
            `).get('test-team-id');
            
            const memberQueryTime = Date.now() - startTime;
            
            // Test activity log query performance
            const activityStart = Date.now();
            db.prepare(`
                SELECT action, resource_type, created_at 
                FROM team_activity_logs 
                WHERE team_id = ? 
                ORDER BY created_at DESC 
                LIMIT 10
            `).all('test-team-id');
            
            const activityQueryTime = Date.now() - activityStart;
            
            this.results.performance.timing = {
                memberQuery: memberQueryTime,
                activityQuery: activityQueryTime
            };
            
            console.log(`✅ Performance tests completed:`);
            console.log(`  • Team member query: ${memberQueryTime}ms`);
            console.log(`  • Activity log query: ${activityQueryTime}ms`);
            
        } catch (error) {
            console.error('❌ Performance test error:', error);
        }
    }

    /**
     * Test rollback functionality
     */
    async testRollbackFunctionality() {
        console.log('\n🔄 Testing rollback functionality...');
        
        try {
            const db = sqliteClient.getDb();
            const runner = new MigrationRunner(db);
            
            const currentStatus = await runner.getStatus();
            console.log(`Current version: ${currentStatus.currentVersion}`);
            
            if (currentStatus.currentVersion > 1) {
                console.log('Testing rollback to version 1...');
                
                // Perform rollback test
                const success = await runner.rollbackTo(1);
                
                if (success) {
                    console.log('✅ Rollback test successful');
                    
                    // Restore to current version
                    await runner.runMigrations();
                    console.log('✅ Restored to latest version');
                    
                } else {
                    throw new Error('Rollback test failed');
                }
            } else {
                console.log('⚠️  Only one migration applied, skipping rollback test');
            }
            
        } catch (error) {
            console.error('❌ Rollback test error:', error);
            this.results.sqlite.errors.push(`Rollback test failed: ${error.message}`);
        }
    }

    /**
     * Generate comprehensive report
     */
    async generateReport() {
        console.log('\n📊 Generating migration report...');
        
        const totalTime = Date.now() - this.startTime;
        const report = {
            execution_summary: {
                timestamp: new Date().toISOString(),
                total_execution_time_ms: totalTime,
                sqlite_success: this.results.sqlite.success,
                trailbase_success: this.results.trailbase.success,
                performance_indexes_created: this.results.performance.indexes.length
            },
            sqlite_migrations: {
                applied: this.results.sqlite.migrations,
                errors: this.results.sqlite.errors
            },
            trailbase_migrations: {
                status: this.results.trailbase.errors.length === 0 ? 'pending' : 'failed',
                errors: this.results.trailbase.errors
            },
            performance_metrics: this.results.performance,
            recommendations: this.generateRecommendations()
        };
        
        const reportPath = path.join(__dirname, '../MIGRATION_EXECUTION_REPORT.json');
        fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
        
        console.log(`✅ Report saved to: ${reportPath}`);
        console.log('\n📋 Migration Summary:');
        console.log(`  • SQLite migrations: ${this.results.sqlite.success ? '✅ Success' : '❌ Failed'}`);
        console.log(`  • TrailBase migrations: ${this.results.trailbase.errors.length === 0 ? '⏳ Pending' : '❌ Failed'}`);
        console.log(`  • Performance indexes: ${this.results.performance.indexes.length} created`);
        console.log(`  • Total execution time: ${totalTime}ms`);
    }

    /**
     * Generate recommendations based on results
     */
    generateRecommendations() {
        const recommendations = [];
        
        if (!this.results.sqlite.success) {
            recommendations.push('Fix SQLite migration errors before proceeding to production');
        }
        
        if (this.results.trailbase.errors.length > 0) {
            recommendations.push('Set up TrailBase service to complete PostgreSQL migrations');
        }
        
        if (this.results.performance.indexes.length < 20) {
            recommendations.push('Review index strategy for optimal team query performance');
        }
        
        if (this.results.performance.timing.memberQuery > 100) {
            recommendations.push('Optimize team member queries - consider additional indexes');
        }
        
        if (this.results.performance.timing.activityQuery > 50) {
            recommendations.push('Optimize activity log queries - consider partitioning');
        }
        
        return recommendations;
    }
}

// Execute if run directly
if (require.main === module) {
    const executor = new MigrationExecutor();
    executor.execute().catch((error) => {
        console.error('Fatal migration error:', error);
        process.exit(1);
    });
}

module.exports = MigrationExecutor;