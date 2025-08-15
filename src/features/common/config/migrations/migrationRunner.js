/**
 * Migration Runner
 * Handles database migrations for schema updates
 */

const fs = require('fs');
const path = require('path');

class MigrationRunner {
    constructor(database) {
        this.db = database;
        this.migrationsPath = __dirname;
        this.migrations = [];
        this.loadMigrations();
    }

    /**
     * Load all migration files
     */
    loadMigrations() {
        const files = fs.readdirSync(this.migrationsPath)
            .filter(file => file.match(/^\d{3}_.*\.js$/) && file !== 'migrationRunner.js')
            .sort();

        this.migrations = files.map(file => {
            const migration = require(path.join(this.migrationsPath, file));
            migration.filename = file;
            return migration;
        });

        console.log(`[MigrationRunner] Loaded ${this.migrations.length} migrations`);
    }

    /**
     * Get current database schema version
     */
    async getCurrentVersion() {
        try {
            const result = await this.db.get(`
                SELECT MAX(version) as version FROM schema_migrations
            `);
            return result?.version || 0;
        } catch (error) {
            // schema_migrations table doesn't exist yet
            return 0;
        }
    }

    /**
     * Create schema_migrations table if it doesn't exist
     */
    async ensureMigrationsTable() {
        await this.db.exec(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                version INTEGER PRIMARY KEY,
                applied_at INTEGER NOT NULL,
                description TEXT
            )
        `);
    }

    /**
     * Get applied migrations
     */
    async getAppliedMigrations() {
        try {
            const rows = await this.db.all(`
                SELECT version, applied_at, description 
                FROM schema_migrations 
                ORDER BY version
            `);
            return rows || [];
        } catch (error) {
            return [];
        }
    }

    /**
     * Run pending migrations
     */
    async runMigrations() {
        await this.ensureMigrationsTable();
        
        const currentVersion = await this.getCurrentVersion();
        const pendingMigrations = this.migrations.filter(m => m.version > currentVersion);

        if (pendingMigrations.length === 0) {
            console.log('[MigrationRunner] No pending migrations');
            return true;
        }

        console.log(`[MigrationRunner] Running ${pendingMigrations.length} pending migrations`);

        for (const migration of pendingMigrations) {
            try {
                console.log(`[MigrationRunner] Applying migration ${migration.version}: ${migration.description}`);
                
                // Run the migration
                await migration.up(this.db);
                
                // Record the migration
                const now = Math.floor(Date.now() / 1000);
                await this.db.exec(`
                    INSERT OR REPLACE INTO schema_migrations (version, applied_at, description)
                    VALUES (${migration.version}, ${now}, '${migration.description}')
                `);

                console.log(`[MigrationRunner] Migration ${migration.version} applied successfully`);
            } catch (error) {
                console.error(`[MigrationRunner] Migration ${migration.version} failed:`, error);
                throw error;
            }
        }

        console.log('[MigrationRunner] All migrations completed successfully');
        return true;
    }

    /**
     * Rollback to a specific version
     */
    async rollbackTo(targetVersion) {
        const currentVersion = await this.getCurrentVersion();
        
        if (targetVersion >= currentVersion) {
            console.log(`[MigrationRunner] Already at version ${currentVersion}, no rollback needed`);
            return true;
        }

        const migrationsToRollback = this.migrations
            .filter(m => m.version > targetVersion && m.version <= currentVersion)
            .sort((a, b) => b.version - a.version); // Rollback in reverse order

        console.log(`[MigrationRunner] Rolling back ${migrationsToRollback.length} migrations to version ${targetVersion}`);

        for (const migration of migrationsToRollback) {
            try {
                console.log(`[MigrationRunner] Rolling back migration ${migration.version}: ${migration.description}`);
                
                // Run the rollback
                await migration.down(this.db);
                
                // Remove the migration record
                await this.db.exec(`
                    DELETE FROM schema_migrations WHERE version = ${migration.version}
                `);

                console.log(`[MigrationRunner] Migration ${migration.version} rolled back successfully`);
            } catch (error) {
                console.error(`[MigrationRunner] Rollback of migration ${migration.version} failed:`, error);
                throw error;
            }
        }

        console.log(`[MigrationRunner] Rollback to version ${targetVersion} completed successfully`);
        return true;
    }

    /**
     * Get migration status
     */
    async getStatus() {
        const currentVersion = await this.getCurrentVersion();
        const appliedMigrations = await this.getAppliedMigrations();
        const pendingMigrations = this.migrations.filter(m => m.version > currentVersion);

        return {
            currentVersion,
            totalMigrations: this.migrations.length,
            appliedCount: appliedMigrations.length,
            pendingCount: pendingMigrations.length,
            appliedMigrations,
            pendingMigrations: pendingMigrations.map(m => ({
                version: m.version,
                description: m.description,
                filename: m.filename
            }))
        };
    }

    /**
     * Validate migration integrity
     */
    async validateMigrations() {
        const errors = [];

        // Check for duplicate versions
        const versions = this.migrations.map(m => m.version);
        const duplicates = versions.filter((v, i) => versions.indexOf(v) !== i);
        if (duplicates.length > 0) {
            errors.push(`Duplicate migration versions found: ${duplicates.join(', ')}`);
        }

        // Check for sequential versions
        for (let i = 1; i < versions.length; i++) {
            if (versions[i] !== versions[i-1] + 1) {
                errors.push(`Non-sequential migration versions: ${versions[i-1]} -> ${versions[i]}`);
            }
        }

        // Check that each migration has required methods
        for (const migration of this.migrations) {
            if (typeof migration.up !== 'function') {
                errors.push(`Migration ${migration.version} missing 'up' method`);
            }
            if (typeof migration.down !== 'function') {
                errors.push(`Migration ${migration.version} missing 'down' method`);
            }
            if (!migration.description) {
                errors.push(`Migration ${migration.version} missing description`);
            }
        }

        return {
            valid: errors.length === 0,
            errors
        };
    }

    /**
     * Create new migration file template
     */
    createMigrationTemplate(name) {
        const nextVersion = Math.max(...this.migrations.map(m => m.version), 0) + 1;
        const paddedVersion = nextVersion.toString().padStart(3, '0');
        const filename = `${paddedVersion}_${name.toLowerCase().replace(/\s+/g, '_')}.js`;
        const filepath = path.join(this.migrationsPath, filename);

        const template = `/**
 * Migration ${paddedVersion}: ${name}
 * TODO: Add description of what this migration does
 */

const migration = {
    version: ${nextVersion},
    description: '${name}',
    
    up: async (db) => {
        console.log('[Migration ${paddedVersion}] Applying ${name}...');
        
        // TODO: Add your migration logic here
        // Example:
        // await db.exec(\`
        //     CREATE TABLE IF NOT EXISTS new_table (
        //         id TEXT PRIMARY KEY,
        //         name TEXT NOT NULL,
        //         created_at INTEGER NOT NULL
        //     )
        // \`);
        
        console.log('[Migration ${paddedVersion}] ${name} applied successfully');
    },

    down: async (db) => {
        console.log('[Migration ${paddedVersion}] Rolling back ${name}...');
        
        // TODO: Add your rollback logic here
        // Example:
        // await db.exec(\`DROP TABLE IF EXISTS new_table\`);
        
        console.log('[Migration ${paddedVersion}] ${name} rolled back successfully');
    }
};

module.exports = migration;`;

        fs.writeFileSync(filepath, template);
        console.log(`[MigrationRunner] Created migration template: ${filename}`);
        
        // Reload migrations to include the new one
        this.loadMigrations();
        
        return filepath;
    }
}

module.exports = MigrationRunner;