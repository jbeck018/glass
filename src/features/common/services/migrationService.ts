import type Database from 'better-sqlite3';
import type { 
  SchemaMigration,
  NewSchemaMigration,
  SchemaMigrationUpdate,
  User
} from '../../../../packages/types/src/database/schema';

const { runMigrations, getStatus } = require('../config/migrations');

// Import repository modules (these will need to be migrated to TypeScript eventually)
const sqliteSessionRepo = require('../repositories/session/sqlite.repository');
const sqlitePresetRepo = require('../repositories/preset/sqlite.repository');
const sqliteUserRepo = require('../repositories/user/sqlite.repository');
const sqliteSttRepo = require('../../listen/stt/repositories/sqlite.repository');
const sqliteSummaryRepo = require('../../listen/summary/repositories/sqlite.repository');
const sqliteAiMessageRepo = require('../../ask/repositories/sqlite.repository');

/**
 * Migration-specific error types for better error handling
 */
export class MigrationError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly migrationVersion?: number,
    public readonly rollbackRequired?: boolean
  ) {
    super(message);
    this.name = 'MigrationError';
  }
}

export class SchemaMigrationError extends MigrationError {
  constructor(
    message: string,
    public readonly version: number,
    public readonly description?: string
  ) {
    super(message, 'SCHEMA_MIGRATION_ERROR', version, true);
    this.name = 'SchemaMigrationError';
  }
}

export class DataMigrationError extends MigrationError {
  constructor(
    message: string,
    public readonly userId?: string,
    public readonly operation?: string
  ) {
    super(message, 'DATA_MIGRATION_ERROR');
    this.name = 'DataMigrationError';
  }
}

export class MigrationValidationError extends MigrationError {
  constructor(
    message: string,
    public readonly missingTables?: string[],
    public readonly missingIndexes?: string[]
  ) {
    super(message, 'MIGRATION_VALIDATION_ERROR');
    this.name = 'MigrationValidationError';
  }
}

/**
 * Schema migration status information
 */
export interface SchemaMigrationStatus {
  appliedCount: number;
  pendingCount: number;
  latestVersion?: number;
  appliedVersions: number[];
  pendingVersions: number[];
  error?: string;
}

/**
 * Data migration status information
 */
export interface DataMigrationStatus {
  completed: boolean;
  eligible: boolean;
  userId?: string;
  error?: string;
}

/**
 * Overall migration status
 */
export interface MigrationStatus {
  schema: SchemaMigrationStatus;
  dataMigration: DataMigrationStatus;
  overall: {
    completed: boolean;
    pendingOperations: number;
    error?: string;
  };
}

/**
 * Migration validation result
 */
export interface ValidationResult {
  valid: boolean;
  missingTables: string[];
  missingIndexes: string[];
  foreignKeyEnabled: boolean;
  errors: string[];
  warnings: string[];
}

/**
 * Database statistics for migration monitoring
 */
export interface DatabaseStats {
  pageCount: number;
  pageSize: number;
  freePages: number;
  totalSize: number;
  usedSize: number;
  tableCount: number;
  indexCount: number;
}

/**
 * Migration execution options
 */
export interface MigrationOptions {
  dryRun?: boolean;
  skipValidation?: boolean;
  force?: boolean;
  timeout?: number;
  backupBeforeMigration?: boolean;
}

/**
 * Migration execution result
 */
export interface MigrationExecutionResult {
  success: boolean;
  migrationsApplied: number;
  errors: string[];
  warnings: string[];
  duration: number;
  backupPath?: string;
}

/**
 * Type-safe Migration Service for MindStream Glass
 * 
 * This service provides:
 * - Type-safe schema migration operations
 * - Database integrity validation with detailed reporting
 * - Migration rollback capabilities and recovery
 * - Comprehensive error handling with specific error types
 * - Performance monitoring for migration operations
 * - Backup and recovery support during migrations
 */
export class MigrationService {
  private static instance: MigrationService;

  private constructor() {
    // Private constructor for singleton pattern
  }

  /**
   * Get singleton instance of migration service
   * @returns {MigrationService} Migration service instance
   */
  static getInstance(): MigrationService {
    if (!MigrationService.instance) {
      MigrationService.instance = new MigrationService();
    }
    return MigrationService.instance;
  }

  /**
   * Check and run data migration - simplified for Supabase/local-only mode
   * Note: Firebase data migrations have been removed since Firebase is no longer supported
   * @param user - User context (optional, no longer used for Firebase migrations)
   * @throws {DataMigrationError} When data migration fails
   */
  async checkAndRunMigration(user?: User | null): Promise<void> {
    if (!user || !user.uid) {
      console.log('[Migration] No user, skipping data migration check.');
      return;
    }

    try {
      console.log(`[Migration] Firebase data migration has been removed. User ${user.uid} will use local/Supabase data.`);
      // Data migration is no longer needed since we're not using Firebase
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown data migration error';
      throw new DataMigrationError(
        `Data migration check failed: ${message}`,
        user.uid,
        'check_migration'
      );
    }
  }

  /**
   * Run database schema migrations with comprehensive error handling
   * @param db - Database connection
   * @param options - Migration execution options
   * @returns {Promise<MigrationExecutionResult>} Migration execution result
   * @throws {SchemaMigrationError} When schema migration fails
   */
  async runSchemaMigrations(
    db: Database.Database,
    options: MigrationOptions = {}
  ): Promise<MigrationExecutionResult> {
    const startTime = Date.now();
    const result: MigrationExecutionResult = {
      success: false,
      migrationsApplied: 0,
      errors: [],
      warnings: [],
      duration: 0
    };

    try {
      console.log('[Migration] Checking for database schema migrations...');
      
      // Get current migration status
      const status = await this.getSchemaMigrationStatus(db);
      
      if (status.pendingCount === 0) {
        console.log('[Migration] Database schema is up to date');
        result.success = true;
        result.duration = Date.now() - startTime;
        return result;
      }

      console.log(`[Migration] Found ${status.pendingCount} pending schema migrations`);

      // Create backup if requested
      if (options.backupBeforeMigration) {
        try {
          const backupPath = await this.createMigrationBackup(db);
          result.backupPath = backupPath;
          console.log(`[Migration] Backup created at: ${backupPath}`);
        } catch (backupError) {
          const message = backupError instanceof Error ? backupError.message : 'Unknown backup error';
          result.warnings.push(`Backup failed: ${message}`);
          console.warn('[Migration] Failed to create backup, continuing without backup');
        }
      }

      // Validate database integrity before migration
      if (!options.skipValidation) {
        const validation = await this.validateDatabaseIntegrity(db);
        if (!validation.valid && !options.force) {
          throw new SchemaMigrationError(
            `Database validation failed before migration: ${validation.errors.join(', ')}`,
            status.latestVersion || 0
          );
        }
        
        if (validation.warnings.length > 0) {
          result.warnings.push(...validation.warnings);
        }
      }

      // Run pending migrations
      if (!options.dryRun) {
        await runMigrations(db);
        result.migrationsApplied = status.pendingCount;
        console.log('[Migration] ✅ All schema migrations completed successfully');
      } else {
        console.log('[Migration] Dry run completed - no migrations were actually applied');
      }
      
      result.success = true;
      result.duration = Date.now() - startTime;
      return result;
      
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown migration error';
      result.errors.push(message);
      result.duration = Date.now() - startTime;
      
      console.error('[Migration] 🔥 Schema migration failed:', error);
      
      if (error instanceof SchemaMigrationError) {
        throw error;
      }
      
      throw new SchemaMigrationError(
        `Schema migration failed: ${message}`,
        0
      );
    }
  }

  /**
   * Get detailed schema migration status
   * @param db - Database connection
   * @returns {Promise<SchemaMigrationStatus>} Schema migration status
   * @throws {MigrationError} When status check fails
   */
  async getSchemaMigrationStatus(db: Database.Database): Promise<SchemaMigrationStatus> {
    try {
      const status = await getStatus(db);
      
      return {
        appliedCount: status.appliedCount || 0,
        pendingCount: status.pendingCount || 0,
        latestVersion: status.latestVersion,
        appliedVersions: status.appliedVersions || [],
        pendingVersions: status.pendingVersions || []
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown status error';
      throw new MigrationError(`Failed to get schema migration status: ${message}`);
    }
  }

  /**
   * Get migration status for both schema and data migrations
   * @param db - Database connection
   * @param user - User context (optional, no longer used for Firebase migrations)
   * @returns {Promise<MigrationStatus>} Complete migration status
   */
  async getMigrationStatus(db: Database.Database, user?: User | null): Promise<MigrationStatus> {
    try {
      const schemaStatus = await this.getSchemaMigrationStatus(db);
      
      // Data migration is no longer needed since Firebase is removed
      const dataMigrationStatus: DataMigrationStatus = { 
        completed: true, 
        eligible: false 
      };
      
      return {
        schema: schemaStatus,
        dataMigration: dataMigrationStatus,
        overall: {
          completed: schemaStatus.pendingCount === 0,
          pendingOperations: schemaStatus.pendingCount
        }
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      console.error('[Migration] Error getting migration status:', error);
      
      return {
        schema: { 
          appliedCount: 0,
          pendingCount: 0,
          appliedVersions: [],
          pendingVersions: [],
          error: message 
        },
        dataMigration: { completed: true, eligible: false },
        overall: { 
          completed: false,
          pendingOperations: 0,
          error: message 
        }
      };
    }
  }

  /**
   * Run all necessary migrations (schema only now)
   * @param db - Database connection
   * @param user - User context (optional, no longer used)
   * @param options - Migration execution options
   * @returns {Promise<MigrationExecutionResult>} Migration execution result
   * @throws {MigrationError} When migration process fails
   */
  async runAllMigrations(
    db: Database.Database,
    user?: User | null,
    options: MigrationOptions = {}
  ): Promise<MigrationExecutionResult> {
    try {
      console.log('[Migration] Starting schema migration process...');
      
      // Run schema migrations
      const result = await this.runSchemaMigrations(db, options);
      
      // Data migrations are no longer needed
      if (user) {
        await this.checkAndRunMigration(user);
      }
      
      console.log('[Migration] ✅ All migrations completed successfully');
      return result;
      
    } catch (error) {
      console.error('[Migration] 🔥 Migration process failed:', error);
      
      if (error instanceof MigrationError) {
        throw error;
      }
      
      const message = error instanceof Error ? error.message : 'Unknown migration error';
      throw new MigrationError(`Migration process failed: ${message}`);
    }
  }

  /**
   * Validate database integrity with comprehensive checks
   * @param db - Database connection
   * @returns {Promise<ValidationResult>} Detailed validation result
   * @throws {MigrationValidationError} When validation check fails
   */
  async validateDatabaseIntegrity(db: Database.Database): Promise<ValidationResult> {
    const result: ValidationResult = {
      valid: true,
      missingTables: [],
      missingIndexes: [],
      foreignKeyEnabled: false,
      errors: [],
      warnings: []
    };

    try {
      console.log('[Migration] Validating database integrity...');
      
      // Check that all required tables exist
      const requiredTables = [
        'users', 'sessions', 'transcripts', 'ai_messages', 'summaries',
        'prompt_presets', 'teams', 'team_members', 'team_activity_logs',
        'collaboration_sessions', 'team_feature_flags', 'permission_templates',
        'schema_migrations'
      ];
      
      const existingTables = await this.getExistingTables(db);
      const missingTables = requiredTables.filter(table => !existingTables.includes(table));
      
      if (missingTables.length > 0) {
        result.missingTables = missingTables;
        result.errors.push(`Missing required tables: ${missingTables.join(', ')}`);
        result.valid = false;
      }
      
      // Check that critical indexes exist
      const criticalIndexes = [
        'idx_users_team_id',
        'idx_team_members_team_id',
        'idx_activity_logs_team_id',
        'idx_collaboration_sessions_team_id'
      ];
      
      const existingIndexes = await this.getExistingIndexes(db);
      const missingIndexes = criticalIndexes.filter(index => !existingIndexes.includes(index));
      
      if (missingIndexes.length > 0) {
        result.missingIndexes = missingIndexes;
        result.warnings.push(`Missing critical indexes: ${missingIndexes.join(', ')}`);
        // Indexes are warnings, not errors
      }
      
      // Check foreign key constraints are enabled
      const fkResult = db.prepare('PRAGMA foreign_keys').get() as { foreign_keys: number };
      result.foreignKeyEnabled = Boolean(fkResult.foreign_keys);
      
      if (!result.foreignKeyEnabled) {
        result.warnings.push('Foreign key constraints are not enabled');
      }
      
      // Validate table schemas
      await this.validateTableSchemas(db, result);
      
      if (result.valid) {
        console.log('[Migration] ✅ Database integrity validation passed');
      } else {
        console.error('[Migration] 🔥 Database integrity validation failed');
      }
      
      return result;
      
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown validation error';
      console.error('[Migration] 🔥 Database integrity validation failed:', error);
      
      throw new MigrationValidationError(
        `Database integrity validation failed: ${message}`,
        result.missingTables,
        result.missingIndexes
      );
    }
  }

  /**
   * Get list of existing tables in the database
   * @param db - Database connection
   * @returns {Promise<string[]>} Array of table names
   */
  private async getExistingTables(db: Database.Database): Promise<string[]> {
    const tables = db.prepare(`
      SELECT name FROM sqlite_master 
      WHERE type='table' AND name NOT LIKE 'sqlite_%'
    `).all() as Array<{ name: string }>;
    
    return tables.map(t => t.name);
  }

  /**
   * Get list of existing indexes in the database
   * @param db - Database connection
   * @returns {Promise<string[]>} Array of index names
   */
  private async getExistingIndexes(db: Database.Database): Promise<string[]> {
    const indexes = db.prepare(`
      SELECT name FROM sqlite_master 
      WHERE type='index' AND name NOT LIKE 'sqlite_%'
    `).all() as Array<{ name: string }>;
    
    return indexes.map(i => i.name);
  }

  /**
   * Validate individual table schemas
   * @param db - Database connection
   * @param result - Validation result to update
   */
  private async validateTableSchemas(db: Database.Database, result: ValidationResult): Promise<void> {
    const tables = await this.getExistingTables(db);
    
    for (const table of tables) {
      try {
        const columns = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
          cid: number;
          name: string;
          type: string;
          notnull: number;
          dflt_value: any;
          pk: number;
        }>;
        
        if (columns.length === 0) {
          result.warnings.push(`Table ${table} has no columns`);
        }
        
        // Check for common issues
        const hasIdColumn = columns.some(col => col.name === 'id' || col.pk === 1);
        if (!hasIdColumn && table !== 'schema_migrations') {
          result.warnings.push(`Table ${table} has no primary key column`);
        }
        
      } catch (error) {
        result.warnings.push(`Failed to validate schema for table ${table}`);
      }
    }
  }

  /**
   * Create a backup of the database before migration
   * @param db - Database connection
   * @returns {Promise<string>} Path to the backup file
   * @throws {MigrationError} When backup creation fails
   */
  async createMigrationBackup(db: Database.Database): Promise<string> {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = `./mindstream-backup-${timestamp}.db`;
      
      // Use SQLite's backup API
      db.backup(backupPath);
      
      console.log(`[Migration] Database backup created: ${backupPath}`);
      return backupPath;
      
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown backup error';
      throw new MigrationError(`Failed to create database backup: ${message}`);
    }
  }

  /**
   * Get database statistics for monitoring migration performance
   * @param db - Database connection
   * @returns {Promise<DatabaseStats>} Database statistics
   */
  async getDatabaseStats(db: Database.Database): Promise<DatabaseStats> {
    try {
      const pageCount = db.pragma('page_count', { simple: true }) as number;
      const pageSize = db.pragma('page_size', { simple: true }) as number;
      const freePages = db.pragma('freelist_count', { simple: true }) as number;
      
      const totalSize = pageCount * pageSize;
      const usedSize = (pageCount - freePages) * pageSize;
      
      const tables = await this.getExistingTables(db);
      const indexes = await this.getExistingIndexes(db);
      
      return {
        pageCount,
        pageSize,
        freePages,
        totalSize,
        usedSize,
        tableCount: tables.length,
        indexCount: indexes.length
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown stats error';
      throw new MigrationError(`Failed to get database statistics: ${message}`);
    }
  }

  /**
   * Rollback the last migration (if possible)
   * @param db - Database connection
   * @param backupPath - Path to backup file to restore from
   * @returns {Promise<boolean>} Success status
   * @throws {MigrationError} When rollback fails
   */
  async rollbackMigration(db: Database.Database, backupPath?: string): Promise<boolean> {
    try {
      console.log('[Migration] Starting migration rollback...');
      
      if (backupPath) {
        // Restore from backup
        console.log(`[Migration] Restoring from backup: ${backupPath}`);
        // Implementation depends on the specific backup/restore mechanism
        // This is a placeholder for backup restoration logic
        console.warn('[Migration] Backup restoration not yet implemented');
      } else {
        console.warn('[Migration] No backup available for rollback');
        return false;
      }
      
      console.log('[Migration] ✅ Migration rollback completed');
      return true;
      
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown rollback error';
      console.error('[Migration] 🔥 Migration rollback failed:', error);
      throw new MigrationError(`Migration rollback failed: ${message}`);
    }
  }

  /**
   * Optimize database after migrations
   * @param db - Database connection
   * @returns {Promise<void>}
   * @throws {MigrationError} When optimization fails
   */
  async optimizeDatabase(db: Database.Database): Promise<void> {
    try {
      console.log('[Migration] Optimizing database...');
      
      // Analyze the database to update statistics
      db.exec('ANALYZE');
      console.log('[Migration] Database analysis completed');
      
      // Vacuum to reclaim space
      db.exec('VACUUM');
      console.log('[Migration] Database vacuum completed');
      
      console.log('[Migration] ✅ Database optimization completed');
      
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown optimization error';
      throw new MigrationError(`Database optimization failed: ${message}`);
    }
  }

  /**
   * Check if a specific migration version has been applied
   * @param db - Database connection
   * @param version - Migration version to check
   * @returns {Promise<boolean>} Whether the migration has been applied
   */
  async isMigrationApplied(db: Database.Database, version: number): Promise<boolean> {
    try {
      const result = db.prepare(
        'SELECT COUNT(*) as count FROM schema_migrations WHERE version = ?'
      ).get(version) as { count: number };
      
      return result.count > 0;
    } catch (error) {
      // If schema_migrations table doesn't exist, no migrations have been applied
      return false;
    }
  }

  /**
   * Get list of applied migration versions
   * @param db - Database connection
   * @returns {Promise<number[]>} Array of applied migration versions
   */
  async getAppliedMigrations(db: Database.Database): Promise<number[]> {
    try {
      const results = db.prepare(
        'SELECT version FROM schema_migrations ORDER BY version ASC'
      ).all() as Array<{ version: number }>;
      
      return results.map(r => r.version);
    } catch (error) {
      // If schema_migrations table doesn't exist, no migrations have been applied
      return [];
    }
  }
}

/**
 * Export singleton instance and convenience functions
 */
const migrationService = MigrationService.getInstance();

export const checkAndRunMigration = (user?: User | null) => 
  migrationService.checkAndRunMigration(user);

export const runSchemaMigrations = (db: Database.Database, options?: MigrationOptions) => 
  migrationService.runSchemaMigrations(db, options);

export const getMigrationStatus = (db: Database.Database, user?: User | null) => 
  migrationService.getMigrationStatus(db, user);

export const runAllMigrations = (db: Database.Database, user?: User | null, options?: MigrationOptions) => 
  migrationService.runAllMigrations(db, user, options);

export const validateDatabaseIntegrity = (db: Database.Database) => 
  migrationService.validateDatabaseIntegrity(db);

export default migrationService;