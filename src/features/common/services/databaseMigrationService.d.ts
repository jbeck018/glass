/**
 * Database Migration Service Type Definitions
 * Handles migration from SQLite to PGLite (PostgreSQL WASM)
 */

import Database from 'better-sqlite3';

/**
 * Migration status for tracking progress
 */
export type MigrationStatus = 
  | 'pending'
  | 'in_progress'
  | 'completed'
  | 'failed'
  | 'skipped';

/**
 * Database information structure
 */
export interface DatabaseInfo {
  orgId: string;
  path: string;
  size: number;
  tableCount: number;
  recordCount: number;
}

/**
 * Migration result for a single database
 */
export interface MigrationResult {
  orgId: string;
  status: MigrationStatus;
  tablesProcessed: number;
  recordsMigrated: number;
  duration: number;
  errors: string[];
  warnings: string[];
}

/**
 * Overall migration summary
 */
export interface MigrationSummary {
  totalDatabases: number;
  successful: number;
  failed: number;
  skipped: number;
  totalRecords: number;
  totalDuration: number;
  results: MigrationResult[];
}

/**
 * Migration options
 */
export interface MigrationOptions {
  batchSize?: number;
  maxRetries?: number;
  dryRun?: boolean;
  skipTables?: string[];
  onlyTables?: string[];
  backupBeforeMigration?: boolean;
  validateAfterMigration?: boolean;
}

/**
 * Table schema information
 */
export interface TableSchema {
  name: string;
  columns: Array<{
    name: string;
    type: string;
    nullable: boolean;
    primaryKey: boolean;
    defaultValue?: any;
  }>;
  indexes: Array<{
    name: string;
    columns: string[];
    unique: boolean;
  }>;
}

/**
 * Migration progress callback
 */
export type MigrationProgressCallback = (progress: {
  database: string;
  table: string;
  recordsProcessed: number;
  totalRecords: number;
  percentage: number;
}) => void;

/**
 * Database Migration Service
 * Orchestrates the migration from SQLite to PGLite
 */
export declare class DatabaseMigrationService {
  private pgliteClient: any;
  private sqliteDataDir: string;
  private migrationLogPath: string;
  private migrationCompleted: Set<string>;

  constructor();

  /**
   * Log migration activity
   * @param message Log message
   * @param level Log level
   */
  log(message: string, level?: 'info' | 'warn' | 'error'): void;

  /**
   * Find all SQLite databases
   * @returns SQLite database files
   */
  findSQLiteDatabases(): DatabaseInfo[];

  /**
   * Get SQLite database schema
   * @param dbPath Path to SQLite database
   * @returns Database schema information
   */
  getSQLiteSchema(dbPath: string): Promise<{
    tables: TableSchema[];
    views: string[];
    triggers: string[];
  }>;

  /**
   * Migrate single SQLite database to PGLite
   * @param sqliteDbPath Path to SQLite database
   * @param orgId Organization identifier
   * @param options Migration options
   * @param progressCallback Progress callback
   * @returns Migration result
   */
  migrateSingleDatabase(
    sqliteDbPath: string,
    orgId: string,
    options?: MigrationOptions,
    progressCallback?: MigrationProgressCallback
  ): Promise<MigrationResult>;

  /**
   * Migrate all SQLite databases to PGLite
   * @param options Migration options
   * @param progressCallback Progress callback
   * @returns Migration summary
   */
  migrateAllDatabases(
    options?: MigrationOptions,
    progressCallback?: MigrationProgressCallback
  ): Promise<MigrationSummary>;

  /**
   * Validate migrated data integrity
   * @param sqliteDbPath Original SQLite database path
   * @param orgId Organization identifier
   * @returns Validation result
   */
  validateMigration(sqliteDbPath: string, orgId: string): Promise<{
    valid: boolean;
    differences: Array<{
      table: string;
      sqliteCount: number;
      pgliteCount: number;
      missingRecords: number;
    }>;
  }>;

  /**
   * Rollback migration for organization
   * @param orgId Organization identifier
   * @returns Rollback success
   */
  rollbackMigration(orgId: string): Promise<boolean>;

  /**
   * Get migration status for organization
   * @param orgId Organization identifier
   * @returns Migration status
   */
  getMigrationStatus(orgId: string): MigrationStatus;

  /**
   * Check if migration is needed
   * @param orgId Organization identifier
   * @returns Whether migration is needed
   */
  isMigrationNeeded(orgId: string): boolean;

  /**
   * Create backup of SQLite database
   * @param sqliteDbPath SQLite database path
   * @param backupDir Backup directory
   * @returns Backup file path
   */
  createBackup(sqliteDbPath: string, backupDir: string): Promise<string>;

  /**
   * Get migration statistics
   * @returns Migration statistics
   */
  getMigrationStatistics(): Promise<{
    totalSQLiteDatabases: number;
    migratedDatabases: number;
    pendingMigrations: number;
    failedMigrations: number;
    totalDataSize: number;
  }>;

  /**
   * Clean up migration resources
   */
  cleanup(): Promise<void>;
}

export default DatabaseMigrationService;