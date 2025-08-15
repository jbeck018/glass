/**
 * Migrations Index
 * Exports migration runner and utilities
 */

const MigrationRunner = require('./migrationRunner');

module.exports = {
    MigrationRunner,
    
    /**
     * Run migrations on a database connection
     * @param {Object} db - Database connection
     * @returns {Promise<boolean>} Success status
     */
    async runMigrations(db) {
        const runner = new MigrationRunner(db);
        const validation = await runner.validateMigrations();
        
        if (!validation.valid) {
            console.error('[Migrations] Validation failed:', validation.errors);
            throw new Error(`Migration validation failed: ${validation.errors.join(', ')}`);
        }
        
        return await runner.runMigrations();
    },

    /**
     * Get migration status
     * @param {Object} db - Database connection
     * @returns {Promise<Object>} Migration status
     */
    async getStatus(db) {
        const runner = new MigrationRunner(db);
        return await runner.getStatus();
    },

    /**
     * Rollback to specific version
     * @param {Object} db - Database connection
     * @param {number} targetVersion - Target version to rollback to
     * @returns {Promise<boolean>} Success status
     */
    async rollbackTo(db, targetVersion) {
        const runner = new MigrationRunner(db);
        return await runner.rollbackTo(targetVersion);
    },

    /**
     * Create new migration template
     * @param {string} name - Migration name
     * @returns {string} File path of created migration
     */
    createMigration(name) {
        const runner = new MigrationRunner(null); // No DB needed for template creation
        return runner.createMigrationTemplate(name);
    }
};