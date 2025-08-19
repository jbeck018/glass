/**
 * Migration Runner
 * Handles database migrations for schema updates
 */

import fs from 'fs';
import path from 'path';
import type { Migration, MigrationDatabase } from './001_initial_schema.js';

/**
 * Migration validation result
 */
export interface MigrationValidation {
  /** Whether all migrations are valid */
  valid: boolean;
  /** List of validation errors */
  errors: string[];
}

/**
 * Migration status information
 */
export interface MigrationStatus {
  /** Current database schema version */
  currentVersion: number;
  /** Total number of available migrations */
  totalMigrations: number;
  /** Number of applied migrations */
  appliedCount: number;
  /** Number of pending migrations */
  pendingCount: number;
  /** List of applied migrations */
  appliedMigrations: AppliedMigration[];
  /** List of pending migrations */
  pendingMigrations: PendingMigration[];
}

/**
 * Applied migration record
 */
export interface AppliedMigration {
  /** Migration version */
  version: number;
  /** When the migration was applied (Unix timestamp) */
  applied_at: number;
  /** Migration description */
  description: string;
}

/**
 * Pending migration information
 */
export interface PendingMigration {
  /** Migration version */
  version: number;
  /** Migration description */
  description: string;
  /** Migration filename */
  filename: string;
}

/**
 * Database interface specific for migration operations
 */
export interface MigrationRunnerDatabase extends MigrationDatabase {
  get<T = any>(sql: string, params?: any[]): Promise<T | undefined>;
  all<T = any>(sql: string, params?: any[]): Promise<T[]>;
}

/**
 * Migration file pattern matching
 */
const MIGRATION_FILE_PATTERN = /^\d{3}_.*\.(js|ts)$/;
const EXCLUDED_FILES = ['migrationRunner.js', 'migrationRunner.ts', 'index.js', 'index.ts'];

/**
 * Migration Runner class for managing database schema migrations
 */
export class MigrationRunner {
  private db: MigrationRunnerDatabase | null;
  private migrationsPath: string;
  private migrations: Migration[] = [];

  constructor(database: MigrationRunnerDatabase | null) {
    this.db = database;
    this.migrationsPath = __dirname;
    this.loadMigrations();
  }

  /**
   * Load all migration files from the migrations directory
   */
  private loadMigrations(): void {
    try {
      const files = fs.readdirSync(this.migrationsPath)
        .filter(file => 
          MIGRATION_FILE_PATTERN.test(file) && 
          !EXCLUDED_FILES.includes(file)
        )
        .sort();

      this.migrations = [];
      
      for (const file of files) {
        try {
          const filePath = path.join(this.migrationsPath, file);
          // Support both CommonJS and ES modules
          const migrationModule = require(filePath);
          const migration = migrationModule.default || migrationModule;
          
          if (this.isValidMigration(migration)) {
            migration.filename = file;
            this.migrations.push(migration);
          } else {
            console.warn(`[MigrationRunner] Invalid migration format in ${file}`);
          }
        } catch (error) {
          console.error(`[MigrationRunner] Failed to load migration ${file}:`, error);
        }
      }

      console.log(`[MigrationRunner] Loaded ${this.migrations.length} migrations`);
    } catch (error) {
      console.error('[MigrationRunner] Failed to load migrations:', error);
      this.migrations = [];
    }
  }

  /**
   * Validate that an object is a proper migration
   */
  private isValidMigration(migration: any): migration is Migration {
    return (
      migration &&
      typeof migration === 'object' &&
      typeof migration.version === 'number' &&
      typeof migration.description === 'string' &&
      typeof migration.up === 'function' &&
      typeof migration.down === 'function'
    );
  }

  /**
   * Get current database schema version
   */
  async getCurrentVersion(): Promise<number> {
    if (!this.db) {
      throw new Error('Database connection required');
    }

    try {
      const result = await this.db.get<{ version: number }>(
        'SELECT MAX(version) as version FROM schema_migrations'
      );
      return result?.version ?? 0;
    } catch (error) {
      // schema_migrations table doesn't exist yet
      return 0;
    }
  }

  /**
   * Create schema_migrations table if it doesn't exist
   */
  async ensureMigrationsTable(): Promise<void> {
    if (!this.db) {
      throw new Error('Database connection required');
    }

    await this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at INTEGER NOT NULL,
        description TEXT
      )
    `);
  }

  /**
   * Get list of applied migrations
   */
  async getAppliedMigrations(): Promise<AppliedMigration[]> {
    if (!this.db) {
      return [];
    }

    try {
      const rows = await this.db.all<AppliedMigration>(
        'SELECT version, applied_at, description FROM schema_migrations ORDER BY version'
      );
      return rows || [];
    } catch (error) {
      return [];
    }
  }

  /**
   * Run all pending migrations
   */
  async runMigrations(): Promise<boolean> {
    if (!this.db) {
      throw new Error('Database connection required');
    }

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
          VALUES (${migration.version}, ${now}, '${migration.description.replace(/'/g, "''")}') 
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
  async rollbackTo(targetVersion: number): Promise<boolean> {
    if (!this.db) {
      throw new Error('Database connection required');
    }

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
        await this.db.exec(
          `DELETE FROM schema_migrations WHERE version = ${migration.version}`
        );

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
   * Get comprehensive migration status
   */
  async getStatus(): Promise<MigrationStatus> {
    const currentVersion = await this.getCurrentVersion();
    const appliedMigrations = await this.getAppliedMigrations();
    const pendingMigrations = this.migrations
      .filter(m => m.version > currentVersion)
      .map(m => ({
        version: m.version,
        description: m.description,
        filename: m.filename || 'unknown'
      }));

    return {
      currentVersion,
      totalMigrations: this.migrations.length,
      appliedCount: appliedMigrations.length,
      pendingCount: pendingMigrations.length,
      appliedMigrations,
      pendingMigrations
    };
  }

  /**
   * Validate migration integrity and sequence
   */
  async validateMigrations(): Promise<MigrationValidation> {
    const errors: string[] = [];

    // Check for duplicate versions
    const versions = this.migrations.map(m => m.version);
    const duplicates = versions.filter((v, i) => versions.indexOf(v) !== i);
    if (duplicates.length > 0) {
      errors.push(`Duplicate migration versions found: ${duplicates.join(', ')}`);
    }

    // Check for sequential versions
    const sortedVersions = [...versions].sort((a, b) => a - b);
    for (let i = 1; i < sortedVersions.length; i++) {
      if (sortedVersions[i] !== sortedVersions[i-1] + 1) {
        errors.push(`Non-sequential migration versions: ${sortedVersions[i-1]} -> ${sortedVersions[i]}`);
      }
    }

    // Check that each migration has required methods and properties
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
   * Create a new migration file template
   */
  createMigrationTemplate(name: string): string {
    const nextVersion = Math.max(...this.migrations.map(m => m.version), 0) + 1;
    const paddedVersion = nextVersion.toString().padStart(3, '0');
    const filename = `${paddedVersion}_${name.toLowerCase().replace(/\s+/g, '_')}.ts`;
    const filepath = path.join(this.migrationsPath, filename);

    const template = `/**
 * Migration ${paddedVersion}: ${name}
 * TODO: Add description of what this migration does
 */

import type { Migration, MigrationDatabase } from './001_initial_schema.js';

/**
 * SQL template literal for better syntax highlighting and type safety
 */
function sql(strings: TemplateStringsArray, ...values: any[]): string {
  return strings.reduce((result, string, i) => {
    return result + string + (values[i] || '');
  }, '');
}

const migration: Migration = {
  version: ${nextVersion},
  description: '${name}',
  
  async up(db: MigrationDatabase): Promise<void> {
    console.log('[Migration ${paddedVersion}] Applying ${name}...');
    
    // TODO: Add your migration logic here
    // Example:
    // await db.exec(sql\`
    //   CREATE TABLE IF NOT EXISTS new_table (
    //     id TEXT PRIMARY KEY,
    //     name TEXT NOT NULL,
    //     created_at INTEGER NOT NULL
    //   )
    // \`);
    
    console.log('[Migration ${paddedVersion}] ${name} applied successfully');
  },

  async down(db: MigrationDatabase): Promise<void> {
    console.log('[Migration ${paddedVersion}] Rolling back ${name}...');
    
    // TODO: Add your rollback logic here
    // Example:
    // await db.exec(sql\`DROP TABLE IF EXISTS new_table\`);
    
    console.log('[Migration ${paddedVersion}] ${name} rolled back successfully');
  }
};

export default migration;`;

    fs.writeFileSync(filepath, template);
    console.log(`[MigrationRunner] Created migration template: ${filename}`);
    
    // Reload migrations to include the new one
    this.loadMigrations();
    
    return filepath;
  }

  /**
   * Get list of available migrations
   */
  getMigrations(): readonly Migration[] {
    return [...this.migrations];
  }

  /**
   * Check if a specific migration exists
   */
  hasMigration(version: number): boolean {
    return this.migrations.some(m => m.version === version);
  }

  /**
   * Get a specific migration by version
   */
  getMigration(version: number): Migration | undefined {
    return this.migrations.find(m => m.version === version);
  }
}

export default MigrationRunner;
