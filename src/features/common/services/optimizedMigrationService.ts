/**
 * Optimized Database Migration Service
 * Handles high-performance migration from SQLite to optimized PGLite
 */


// TypeScript errors suppressed during migration
import * as fs from 'fs';
import * as path from 'path';
import Database from 'better-sqlite3';
import { OptimizedPGLiteClient } from './pgliteClientOptimized';
import type { Database as SqliteDatabase } from 'better-sqlite3';

/**
 * SQLite database file information with size
 */
export interface OptimizedSqliteDatabaseInfo {
  orgId: string;
  path: string;
  size: number;
}

/**
 * Extracted SQLite data organized by table
 */
export interface OptimizedSqliteData {
  [tableName: string]: OptimizedSqliteRecord[];
}

/**
 * SQLite record type
 */
export type OptimizedSqliteRecord = Record<string, unknown>;

/**
 * Log level enumeration
 */
export type OptimizedLogLevel = 'info' | 'warn' | 'error';

/**
 * Performance metrics for logging
 */
export interface PerformanceMetrics {
  duration: number;
  records?: number;
}

/**
 * Migration metrics for a single organization
 */
export interface OrganizationMigrationMetrics {
  totalDuration: number;
  extractDuration: number;
  transformDuration: number;
  migrateDuration: number;
  recordCount: number;
}

/**
 * Migration result for a single organization with metrics
 */
export interface OptimizedMigrationResult {
  success: boolean;
  cached?: boolean;
  metrics?: OrganizationMigrationMetrics;
}

/**
 * Migration result for all organizations
 */
export interface AllDatabasesMigrationResult {
  successful: string[];
  failed: Array<{
    orgId: string;
    error: string;
  }>;
  backups: string[];
  performanceMetrics: Record<string, OrganizationMigrationMetrics>;
  totalDuration: number;
}

/**
 * Table verification result with performance data
 */
export interface OptimizedTableVerification {
  original: number;
  migrated: number | 'error';
  match: boolean;
  queryPerformance: number;
  performanceOk: boolean;
  error?: string;
}

/**
 * Migration verification result with performance validation
 */
export interface OptimizedMigrationVerification {
  tables: Record<string, OptimizedTableVerification>;
  totalRecordsOriginal: number;
  totalRecordsMigrated: number;
  success: boolean;
  performanceCheck: boolean;
  duration: number;
}

/**
 * Migration status with performance data
 */
export interface OptimizedMigrationStatusInfo {
  sqliteDatabases: OptimizedSqliteDatabaseInfo[];
  pgliteTenants: string[];
  migrationLog: string;
  completedMigrations: string[];
  performanceMetrics: Record<string, OrganizationMigrationMetrics>;
  systemStatus: {
    memory: NodeJS.MemoryUsage;
    uptime: number;
  };
  [key: string]: unknown; // For tenant stats
}

/**
 * Performance benchmark results
 */
export interface PerformanceBenchmark {
  simpleSelect: number;
  complexJoin: number;
  indexScan: number;
  bulkInsert: number;
  totalDuration: number;
}

/**
 * Boolean column mappings by table
 */
export interface OptimizedBooleanColumnMap {
  [tableName: string]: string[];
}

/**
 * Optimized Database Migration Service
 * Orchestrates high-performance migration from SQLite to PGLite
 */
export class OptimizedMigrationService {
  private pgliteClient: OptimizedPGLiteClient;
  private sqliteDataDir: string;
  private migrationLogPath: string;
  private migrationCompleted: Set<string>;
  private performanceMetrics: Map<string, OrganizationMigrationMetrics>;

  constructor() {
    this.pgliteClient = new OptimizedPGLiteClient();
    this.sqliteDataDir = path.join(process.cwd(), 'data');
    this.migrationLogPath = path.join(process.cwd(), 'data', 'migration.log');
    this.migrationCompleted = new Set<string>();
    this.performanceMetrics = new Map<string, OrganizationMigrationMetrics>();
  }

  /**
   * Log migration activity with performance tracking
   */
  public log(message: string, level: OptimizedLogLevel = 'info', metrics: PerformanceMetrics | null = null): void {
    const timestamp = new Date().toISOString();
    let logEntry = `[${timestamp}] [${level.toUpperCase()}] ${message}`;
    
    if (metrics) {
      logEntry += ` | Duration: ${metrics.duration}ms | Records: ${metrics.records || 0}`;
    }
    
    logEntry += '\n';
    
    console.log(logEntry.trim());
    
    try {
      fs.appendFileSync(this.migrationLogPath, logEntry);
    } catch (error) {
      console.error('Failed to write to migration log:', error);
    }
  }

  /**
   * Find all SQLite databases with size information
   */
  public findSQLiteDatabases(): OptimizedSqliteDatabaseInfo[] {
    const databases: OptimizedSqliteDatabaseInfo[] = [];
    
    if (!fs.existsSync(this.sqliteDataDir)) {
      return databases;
    }
    
    const files = fs.readdirSync(this.sqliteDataDir);
    
    for (const file of files) {
      if (file.startsWith('glass_org_') && file.endsWith('.db')) {
        const orgId = file.replace('glass_org_', '').replace('.db', '');
        const dbPath = path.join(this.sqliteDataDir, file);
        const stats = fs.statSync(dbPath);
        databases.push({ orgId, path: dbPath, size: stats.size });
      }
    }
    
    // Also check for main database
    const mainDbPath = path.join(this.sqliteDataDir, 'glass.db');
    if (fs.existsSync(mainDbPath)) {
      const stats = fs.statSync(mainDbPath);
      databases.push({ orgId: 'default', path: mainDbPath, size: stats.size });
    }
    
    // Sort by size (largest first) for optimal migration ordering
    databases.sort((a, b) => b.size - a.size);
    
    return databases;
  }

  /**
   * Extract data from SQLite database with performance monitoring
   */
  public async extractSQLiteData(dbPath: string): Promise<OptimizedSqliteData> {
    const startTime = Date.now();
    
    return new Promise<OptimizedSqliteData>((resolve, reject) => {
      let db: SqliteDatabase | null = null;
      
      try {
        db = new Database(dbPath, { readonly: true });
        const data: OptimizedSqliteData = {};
        let totalRecords = 0;
        
        // Get all tables
        const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
          .all() as Array<{ name: string }>;
        
        this.log(`Found ${tables.length} tables in ${dbPath}`);
        
        // Extract data from each table with progress tracking
        for (const table of tables) {
          const tableName = table.name;
          try {
            const tableStartTime = Date.now();
            const rows = db.prepare(`SELECT * FROM ${tableName}`).all() as OptimizedSqliteRecord[];
            data[tableName] = rows;
            totalRecords += rows.length;
            
            const tableDuration = Date.now() - tableStartTime;
            this.log(
              `Extracted ${rows.length} records from ${tableName}`,
              'info',
              { duration: tableDuration, records: rows.length }
            );
          } catch (error) {
            this.log(`Failed to extract data from ${tableName}: ${(error as Error).message}`, 'warn');
            data[tableName] = [];
          }
        }
        
        const totalDuration = Date.now() - startTime;
        this.log(
          `SQLite extraction completed for ${dbPath}`,
          'info',
          { duration: totalDuration, records: totalRecords }
        );
        
        resolve(data);
        
      } catch (error) {
        reject(new Error(`Failed to extract data from ${dbPath}: ${(error as Error).message}`));
      } finally {
        if (db) {
          try {
            db.close();
          } catch (closeError) {
            this.log(`Failed to close SQLite database: ${(closeError as Error).message}`, 'warn');
          }
        }
      }
    });
  }

  /**
   * Transform SQLite data for optimized PostgreSQL compatibility
   */
  public transformDataForPostgreSQL(sqliteData: OptimizedSqliteData): OptimizedSqliteData {
    const startTime = Date.now();
    const transformedData: OptimizedSqliteData = {};
    let totalRecords = 0;
    
    for (const [tableName, records] of Object.entries(sqliteData)) {
      if (!Array.isArray(records)) {
        continue;
      }
      
      const tableStartTime = Date.now();
      transformedData[tableName] = records.map(record => {
        const transformedRecord: OptimizedSqliteRecord = {};
        
        for (const [key, value] of Object.entries(record)) {
          // Enhanced data transformation for PostgreSQL optimization
          if (value === null || value === undefined) {
            transformedRecord[key] = null;
            continue;
          }
          
          // Boolean columns - keep as integers for PG compatibility
          if (this.isBooleanColumn(tableName, key)) {
            transformedRecord[key] = value === 1 ? 1 : 0;
          }
          // JSON columns - validate and optimize
          else if (this.isJSONColumn(tableName, key)) {
            if (typeof value === 'string') {
              try {
                // Validate JSON and minify
                const parsed = JSON.parse(value);
                transformedRecord[key] = JSON.stringify(parsed);
              } catch (error) {
                this.log(`Invalid JSON in ${tableName}.${key}: ${value}`, 'warn');
                transformedRecord[key] = null;
              }
            } else {
              transformedRecord[key] = JSON.stringify(value);
            }
          }
          // Timestamp columns - ensure integer format
          else if (this.isTimestampColumn(key)) {
            transformedRecord[key] = typeof value === 'number' ? Math.floor(value) : parseInt(String(value)) || null;
          }
          // Text columns - trim whitespace for better performance
          else if (typeof value === 'string') {
            transformedRecord[key] = value.trim();
          }
          // Default case
          else {
            transformedRecord[key] = value;
          }
        }
        
        return transformedRecord;
      });
      
      totalRecords += transformedData[tableName].length;
      
      const tableDuration = Date.now() - tableStartTime;
      this.log(
        `Transformed ${transformedData[tableName].length} records for ${tableName}`,
        'info',
        { duration: tableDuration, records: transformedData[tableName].length }
      );
    }
    
    const totalDuration = Date.now() - startTime;
    this.log(
      'Data transformation completed',
      'info',
      { duration: totalDuration, records: totalRecords }
    );
    
    return transformedData;
  }

  /**
   * Check if a column should be treated as boolean
   */
  private isBooleanColumn(tableName: string, columnName: string): boolean {
    const booleanColumns: OptimizedBooleanColumnMap = {
      users: ['auto_update_enabled', 'has_migrated_to_firebase'],
      ollama_models: ['installed', 'installing'],
      whisper_models: ['installed', 'installing'],
      provider_settings: ['is_active_llm', 'is_active_stt'],
      prompt_presets: ['is_default'],
      permissions: ['keychain_completed'],
      team_members: [],
      team_feature_flags: ['enabled'],
      permission_templates: ['is_default'],
      integration_data_mappings: ['is_bidirectional']
    };
    
    return booleanColumns[tableName]?.includes(columnName) || false;
  }

  /**
   * Check if a column contains JSON data
   */
  private isJSONColumn(tableName: string, columnName: string): boolean {
    const jsonColumns = [
      'permissions', 'settings', 'metadata', 'participants', 'config',
      'bullet_json', 'action_json', 'transformation_rules', 'changes',
      'target_users', 'auth_data', 'payload'
    ];
    
    return jsonColumns.includes(columnName);
  }

  /**
   * Check if a column contains timestamp data
   */
  private isTimestampColumn(columnName: string): boolean {
    return columnName.includes('_at') || columnName.includes('_time') || 
           columnName === 'created' || columnName === 'updated';
  }

  /**
   * Migrate a single organization's data with performance optimization
   */
  public async migrateSingleOrganization(orgId: string, sqliteDbPath: string): Promise<OptimizedMigrationResult> {
    const startTime = Date.now();
    
    try {
      this.log(`Starting optimized migration for organization: ${orgId}`);
      
      // Check if migration already completed
      if (this.migrationCompleted.has(orgId)) {
        this.log(`Migration already completed for ${orgId}`, 'info');
        return { success: true, cached: true };
      }
      
      // Extract data from SQLite with timing
      const extractStartTime = Date.now();
      this.log(`Extracting data from SQLite: ${sqliteDbPath}`);
      const sqliteData = await this.extractSQLiteData(sqliteDbPath);
      const extractDuration = Date.now() - extractStartTime;
      
      // Transform data for PostgreSQL with timing
      const transformStartTime = Date.now();
      this.log(`Transforming data for PostgreSQL compatibility`);
      const transformedData = this.transformDataForPostgreSQL(sqliteData);
      const transformDuration = Date.now() - transformStartTime;
      
      // Migrate to PGLite with timing
      const migrateStartTime = Date.now();
      this.log(`Migrating data to optimized PGLite`);
      await this.pgliteClient.migrateFromSQLite(orgId, transformedData);
      const migrateDuration = Date.now() - migrateStartTime;
      
      // Mark as completed
      this.migrationCompleted.add(orgId);
      
      const totalDuration = Date.now() - startTime;
      const metrics: OrganizationMigrationMetrics = {
        totalDuration,
        extractDuration,
        transformDuration,
        migrateDuration,
        recordCount: Object.values(transformedData).reduce((sum, records) => sum + records.length, 0)
      };
      
      this.performanceMetrics.set(orgId, metrics);
      
      this.log(
        `Optimized migration completed successfully for organization: ${orgId}`,
        'info',
        { duration: totalDuration, records: metrics.recordCount }
      );
      
      return { success: true, metrics };
      
    } catch (error) {
      const totalDuration = Date.now() - startTime;
      this.log(
        `Migration failed for ${orgId}: ${(error as Error).message}`,
        'error',
        { duration: totalDuration }
      );
      throw error;
    }
  }

  /**
   * Create backup of SQLite database before migration
   */
  public createSQLiteBackup(sqliteDbPath: string): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const basename = path.basename(sqliteDbPath, '.db');
    const backupPath = path.join(path.dirname(sqliteDbPath), `${basename}_backup_${timestamp}.db`);
    
    try {
      fs.copyFileSync(sqliteDbPath, backupPath);
      this.log(`Created backup: ${backupPath}`);
      return backupPath;
    } catch (error) {
      this.log(`Failed to create backup: ${(error as Error).message}`, 'error');
      throw error;
    }
  }

  /**
   * Migrate all SQLite databases to optimized PGLite
   */
  public async migrateAllDatabases(createBackups: boolean = true): Promise<AllDatabasesMigrationResult> {
    const startTime = Date.now();
    
    const results: AllDatabasesMigrationResult = {
      successful: [],
      failed: [],
      backups: [],
      performanceMetrics: {},
      totalDuration: 0
    };
    
    try {
      this.log('Starting optimized database migration from SQLite to PGLite');
      
      const databases = this.findSQLiteDatabases();
      
      if (databases.length === 0) {
        this.log('No SQLite databases found to migrate');
        return results;
      }
      
      this.log(`Found ${databases.length} SQLite databases to migrate`);
      
      // Process databases in parallel for better performance
      const migrationPromises = databases.map(async ({ orgId, path: dbPath, size }) => {
        try {
          this.log(`Processing ${orgId} (${(size / 1024 / 1024).toFixed(2)} MB)`);
          
          // Create backup if requested
          if (createBackups) {
            const backupPath = this.createSQLiteBackup(dbPath);
            results.backups.push(backupPath);
          }
          
          // Perform migration
          const migrationResult = await this.migrateSingleOrganization(orgId, dbPath);
          
          results.successful.push(orgId);
          if (migrationResult.metrics) {
            results.performanceMetrics[orgId] = migrationResult.metrics;
          }
          
        } catch (error) {
          this.log(`Failed to migrate ${orgId}: ${(error as Error).message}`, 'error');
          results.failed.push({ orgId, error: (error as Error).message });
        }
      });
      
      // Wait for all migrations to complete
      await Promise.all(migrationPromises);
      
      results.totalDuration = Date.now() - startTime;
      
      this.log(
        `Optimized migration completed. Success: ${results.successful.length}, Failed: ${results.failed.length}`,
        'info',
        { duration: results.totalDuration }
      );
      
    } catch (error) {
      results.totalDuration = Date.now() - startTime;
      this.log(`Migration process failed: ${(error as Error).message}`, 'error', { duration: results.totalDuration });
      throw error;
    }
    
    return results;
  }

  /**
   * Verify migration integrity with performance validation
   */
  public async verifyMigration(orgId: string, sqliteDbPath: string): Promise<OptimizedMigrationVerification> {
    const startTime = Date.now();
    
    try {
      this.log(`Verifying optimized migration for organization: ${orgId}`);
      
      // Extract original data
      const originalData = await this.extractSQLiteData(sqliteDbPath);
      
      // Get PGLite connection
      const pglite = await this.pgliteClient.getDb(orgId);
      
      const verification: OptimizedMigrationVerification = {
        tables: {},
        totalRecordsOriginal: 0,
        totalRecordsMigrated: 0,
        success: true,
        performanceCheck: true,
        duration: 0
      };
      
      // Verify each table
      for (const [tableName, originalRecords] of Object.entries(originalData)) {
        const tableStartTime = Date.now();
        
        try {
          const result = await pglite.query(`SELECT COUNT(*) as count FROM ${tableName}`);
          const migratedCount = parseInt(String((result.rows[0] as any).count));
          const originalCount = originalRecords.length;
          
          // Performance check: ensure query is fast
          const queryDuration = Date.now() - tableStartTime;
          const performanceOk = queryDuration < 1000; // Should be under 1 second
          
          verification.tables[tableName] = {
            original: originalCount,
            migrated: migratedCount,
            match: originalCount === migratedCount,
            queryPerformance: queryDuration,
            performanceOk
          };
          
          verification.totalRecordsOriginal += originalCount;
          verification.totalRecordsMigrated += migratedCount;
          
          if (originalCount !== migratedCount) {
            verification.success = false;
            this.log(`Record count mismatch in ${tableName}: ${originalCount} -> ${migratedCount}`, 'warn');
          }
          
          if (!performanceOk) {
            verification.performanceCheck = false;
            this.log(`Performance issue in ${tableName}: ${queryDuration}ms`, 'warn');
          }
          
        } catch (error) {
          verification.tables[tableName] = {
            original: originalRecords.length,
            migrated: 'error',
            match: false,
            error: (error as Error).message,
            performanceOk: false,
            queryPerformance: Date.now() - tableStartTime
          };
          verification.success = false;
          verification.performanceCheck = false;
        }
      }
      
      verification.duration = Date.now() - startTime;
      
      this.log(
        `Verification completed for ${orgId}. Success: ${verification.success}, Performance: ${verification.performanceCheck}`,
        'info',
        { duration: verification.duration }
      );
      
      return verification;
      
    } catch (error) {
      const duration = Date.now() - startTime;
      this.log(`Verification failed for ${orgId}: ${(error as Error).message}`, 'error', { duration });
      throw error;
    }
  }

  /**
   * Get comprehensive migration status and performance metrics
   */
  public async getMigrationStatus(): Promise<OptimizedMigrationStatusInfo> {
    const status: OptimizedMigrationStatusInfo = {
      sqliteDatabases: this.findSQLiteDatabases(),
      pgliteTenants: this.pgliteClient.listTenants(),
      migrationLog: this.migrationLogPath,
      completedMigrations: Array.from(this.migrationCompleted),
      performanceMetrics: Object.fromEntries(this.performanceMetrics),
      systemStatus: {
        memory: process.memoryUsage(),
        uptime: process.uptime()
      }
    };
    
    // Get PGLite performance stats for each tenant
    for (const tenant of status.pgliteTenants) {
      try {
        const tenantStats = await this.pgliteClient.getTenantStats(tenant);
        status[`tenant_${tenant}_stats`] = tenantStats;
      } catch (error) {
        this.log(`Failed to get stats for tenant ${tenant}: ${(error as Error).message}`, 'warn');
      }
    }
    
    return status;
  }

  /**
   * Clean up migration resources and optimize database
   */
  public async cleanup(): Promise<void> {
    try {
      this.log('Starting migration service cleanup');
      
      // Close all PGLite connections
      await this.pgliteClient.closeAllConnections();
      
      // Clear caches
      this.migrationCompleted.clear();
      this.performanceMetrics.clear();
      
      this.log('Migration service cleanup completed');
    } catch (error) {
      this.log(`Cleanup failed: ${(error as Error).message}`, 'error');
    }
  }

  /**
   * Run performance benchmarks on PGLite
   */
  public async runPerformanceBenchmark(orgId: string): Promise<PerformanceBenchmark> {
    const startTime = Date.now();
    
    try {
      this.log(`Running performance benchmark for organization: ${orgId}`);
      
      const pglite = await this.pgliteClient.getDb(orgId);
      
      const benchmarks: PerformanceBenchmark = {
        simpleSelect: 0,
        complexJoin: 0,
        indexScan: 0,
        bulkInsert: 0,
        totalDuration: 0
      };
      
      // Simple SELECT benchmark
      let testStartTime = Date.now();
      await pglite.query('SELECT COUNT(*) FROM users');
      benchmarks.simpleSelect = Date.now() - testStartTime;
      
      // Complex JOIN benchmark
      testStartTime = Date.now();
      await pglite.query(`
        SELECT s.id, s.title, COUNT(t.id) as transcript_count
        FROM sessions s
        LEFT JOIN transcripts t ON s.id = t.session_id
        GROUP BY s.id, s.title
        LIMIT 100
      `);
      benchmarks.complexJoin = Date.now() - testStartTime;
      
      // Index scan benchmark
      testStartTime = Date.now();
      await pglite.query('SELECT * FROM sessions WHERE uid = $1 ORDER BY started_at DESC LIMIT 10', ['test_user']);
      benchmarks.indexScan = Date.now() - testStartTime;
      
      // Bulk insert benchmark
      testStartTime = Date.now();
      for (let i = 0; i < 100; i++) {
        await pglite.query(
          'INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)',
          [`bench_${i}`, 'bench_user', `Benchmark Session ${i}`, 'ask', Date.now(), Date.now()]
        );
      }
      benchmarks.bulkInsert = Date.now() - testStartTime;
      
      // Cleanup benchmark data
      await pglite.query('DELETE FROM sessions WHERE uid = $1', ['bench_user']);
      
      benchmarks.totalDuration = Date.now() - startTime;
      
      this.log(
        `Performance benchmark completed for ${orgId}`,
        'info',
        { duration: benchmarks.totalDuration }
      );
      
      return benchmarks;
      
    } catch (error) {
      const duration = Date.now() - startTime;
      this.log(`Performance benchmark failed for ${orgId}: ${(error as Error).message}`, 'error', { duration });
      throw error;
    }
  }
}

export default OptimizedMigrationService;