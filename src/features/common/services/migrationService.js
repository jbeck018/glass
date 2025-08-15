const { runMigrations, getStatus } = require('../config/migrations');

const sqliteSessionRepo = require('../repositories/session/sqlite.repository');
const sqlitePresetRepo = require('../repositories/preset/sqlite.repository');
const sqliteUserRepo = require('../repositories/user/sqlite.repository');
const sqliteSttRepo = require('../../listen/stt/repositories/sqlite.repository');
const sqliteSummaryRepo = require('../../listen/summary/repositories/sqlite.repository');
const sqliteAiMessageRepo = require('../../ask/repositories/sqlite.repository');

/**
 * Check and run migration - simplified for Supabase/local-only mode
 * Firebase data migrations have been removed since Firebase is no longer supported
 */
async function checkAndRunMigration(user) {
    if (!user || !user.uid) {
        console.log('[Migration] No user, skipping data migration check.');
        return;
    }

    console.log(`[Migration] Firebase data migration has been removed. User ${user.uid} will use local/Supabase data.`);
    // Data migration is no longer needed since we're not using Firebase
}

/**
 * Run database schema migrations
 * @param {Object} db - Database connection
 * @returns {Promise<boolean>} Success status
 */
async function runSchemaMigrations(db) {
    try {
        console.log('[Migration] Checking for database schema migrations...');
        
        const status = await getStatus(db);
        
        if (status.pendingCount > 0) {
            console.log(`[Migration] Found ${status.pendingCount} pending schema migrations`);
            
            // Run pending migrations
            await runMigrations(db);
            
            console.log('[Migration] ✅ All schema migrations completed successfully');
        } else {
            console.log('[Migration] Database schema is up to date');
        }
        
        return true;
    } catch (error) {
        console.error('[Migration] 🔥 Schema migration failed:', error);
        throw error;
    }
}

/**
 * Get migration status for schema migrations only
 * @param {Object} db - Database connection
 * @param {Object} user - User (optional, no longer used for Firebase migrations)
 * @returns {Promise<Object>} Migration status
 */
async function getMigrationStatus(db, user = null) {
    try {
        const schemaStatus = await getStatus(db);
        
        // Data migration is no longer needed since Firebase is removed
        const dataMigrationStatus = { completed: true, eligible: false };
        
        return {
            schema: schemaStatus,
            dataMigration: dataMigrationStatus,
            overall: {
                completed: schemaStatus.pendingCount === 0,
                pendingOperations: schemaStatus.pendingCount
            }
        };
    } catch (error) {
        console.error('[Migration] Error getting migration status:', error);
        return {
            schema: { error: error.message },
            dataMigration: { completed: true, eligible: false },
            overall: { error: error.message }
        };
    }
}

/**
 * Run all necessary migrations (schema only now)
 * @param {Object} db - Database connection
 * @param {Object} user - User (optional, no longer used)
 * @returns {Promise<boolean>} Success status
 */
async function runAllMigrations(db, user = null) {
    try {
        console.log('[Migration] Starting schema migration process...');
        
        // Run schema migrations
        await runSchemaMigrations(db);
        
        console.log('[Migration] ✅ All migrations completed successfully');
        return true;
    } catch (error) {
        console.error('[Migration] 🔥 Migration process failed:', error);
        throw error;
    }
}

/**
 * Validate database integrity after migrations
 * @param {Object} db - Database connection
 * @returns {Promise<boolean>} Validation status
 */
async function validateDatabaseIntegrity(db) {
    try {
        console.log('[Migration] Validating database integrity...');
        
        // Check that all required tables exist
        const requiredTables = [
            'users', 'sessions', 'transcripts', 'ai_messages', 'summaries',
            'prompt_presets', 'teams', 'team_members', 'team_activity_logs',
            'collaboration_sessions', 'team_feature_flags', 'permission_templates',
            'schema_migrations'
        ];
        
        const existingTables = await db.all(`
            SELECT name FROM sqlite_master 
            WHERE type='table' AND name NOT LIKE 'sqlite_%'
        `);
        
        const existingTableNames = existingTables.map(t => t.name);
        const missingTables = requiredTables.filter(table => !existingTableNames.includes(table));
        
        if (missingTables.length > 0) {
            throw new Error(`Missing required tables: ${missingTables.join(', ')}`);
        }
        
        // Check that indexes exist
        const criticalIndexes = [
            'idx_users_team_id',
            'idx_team_members_team_id',
            'idx_activity_logs_team_id',
            'idx_collaboration_sessions_team_id'
        ];
        
        for (const indexName of criticalIndexes) {
            const indexExists = await db.get(`
                SELECT name FROM sqlite_master 
                WHERE type='index' AND name='${indexName}'
            `);
            
            if (!indexExists) {
                console.warn(`[Migration] Warning: Critical index ${indexName} not found`);
            }
        }
        
        // Check foreign key constraints are enabled
        const fkEnabled = await db.get('PRAGMA foreign_keys');
        if (!fkEnabled.foreign_keys) {
            console.warn('[Migration] Warning: Foreign key constraints are not enabled');
        }
        
        console.log('[Migration] ✅ Database integrity validation passed');
        return true;
    } catch (error) {
        console.error('[Migration] 🔥 Database integrity validation failed:', error);
        throw error;
    }
}

module.exports = {
    checkAndRunMigration,
    runSchemaMigrations,
    getMigrationStatus,
    runAllMigrations,
    validateDatabaseIntegrity
};