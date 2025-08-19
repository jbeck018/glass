/**
 * Test Database Isolation and Cleanup Utilities for MindStream Glass
 * 
 * Comprehensive utilities for test isolation, cleanup, and database state management
 * across SQLite, Supabase, TrailBase, and PGLite databases.
 */

import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import Database from 'better-sqlite3';
import { createClient } from '@supabase/supabase-js';
import { AdvancedSQLiteTestDatabase } from './advanced-test-database';
import type { TestDatabaseConfig, TestEnvironmentMetadata } from './database-fixtures';

/**
 * Test isolation strategies
 */
export type IsolationStrategy = 
  | 'database_per_test'     // Each test gets its own database
  | 'schema_per_test'       // Each test gets its own schema/namespace
  | 'transaction_rollback'  // Each test runs in a transaction that's rolled back
  | 'truncate_tables'       // Tables are truncated between tests
  | 'delete_data'           // Data is deleted but schema remains
  | 'snapshot_restore';     // Database is restored from snapshot

/**
 * Cleanup scope configuration
 */
export interface CleanupScope {
  tables?: string[];          // Specific tables to clean
  schemas?: string[];         // Specific schemas to clean
  retainSystemData?: boolean; // Keep system/metadata tables
  retainTestMetadata?: boolean; // Keep test execution metadata
  cascadeDeletes?: boolean;   // Use CASCADE when deleting
}

/**
 * Test isolation configuration
 */
export interface TestIsolationConfig {
  strategy: IsolationStrategy;
  scope: CleanupScope;
  timeoutMs?: number;
  retryAttempts?: number;
  verifyCleanup?: boolean;
  enableMetrics?: boolean;
  backupBeforeCleanup?: boolean;
}

/**
 * Test execution context
 */
export interface TestContext {
  testId: string;
  testName: string;
  suiteName: string;
  isolationId: string;
  startTime: number;
  databaseConnections: Map<string, any>;
  cleanupCallbacks: Array<() => Promise<void>>;
  metadata: Record<string, any>;
}

/**
 * Cleanup metrics and reporting
 */
export interface CleanupMetrics {
  testId: string;
  strategy: IsolationStrategy;
  executionTime: number;
  tablesProcessed: number;
  recordsRemoved: number;
  errorsEncountered: string[];
  verificationPassed: boolean;
  memoryFreed: number;
}

/**
 * Database snapshot for rollback scenarios
 */
export interface DatabaseSnapshot {
  id: string;
  timestamp: number;
  strategy: 'file_copy' | 'sql_dump' | 'memory_buffer';
  path?: string;
  data?: Buffer;
  metadata: {
    tables: string[];
    recordCounts: Record<string, number>;
    schemaVersion: string;
  };
}

/**
 * Advanced test isolation manager
 */
export class TestIsolationManager {
  private config: TestIsolationConfig;
  private activeContexts: Map<string, TestContext> = new Map();
  private snapshots: Map<string, DatabaseSnapshot> = new Map();
  private metricsHistory: CleanupMetrics[] = [];
  private tempDirectories: Set<string> = new Set();

  constructor(config: TestIsolationConfig) {
    this.config = {
      timeoutMs: 30000,
      retryAttempts: 3,
      verifyCleanup: true,
      enableMetrics: true,
      backupBeforeCleanup: false,
      ...config
    };
  }

  /**
   * Initialize test context with proper isolation
   */
  async initializeTestContext(testName: string, suiteName: string = 'default'): Promise<TestContext> {
    const testId = `${suiteName}_${testName}_${randomUUID()}`;
    const isolationId = this.generateIsolationId();

    console.log(`🔒 Initializing test isolation: ${testName} (${this.config.strategy})`);

    const context: TestContext = {
      testId,
      testName,
      suiteName,
      isolationId,
      startTime: Date.now(),
      databaseConnections: new Map(),
      cleanupCallbacks: [],
      metadata: {
        strategy: this.config.strategy,
        pid: process.pid,
        nodeVersion: process.version,
        platform: process.platform
      }
    };

    // Apply isolation strategy
    await this.applyIsolationStrategy(context);

    this.activeContexts.set(testId, context);
    return context;
  }

  /**
   * Apply the configured isolation strategy
   */
  private async applyIsolationStrategy(context: TestContext): Promise<void> {
    switch (this.config.strategy) {
      case 'database_per_test':
        await this.setupDatabasePerTest(context);
        break;
      case 'schema_per_test':
        await this.setupSchemaPerTest(context);
        break;
      case 'transaction_rollback':
        await this.setupTransactionRollback(context);
        break;
      case 'truncate_tables':
        await this.setupTruncateTables(context);
        break;
      case 'delete_data':
        await this.setupDeleteData(context);
        break;
      case 'snapshot_restore':
        await this.setupSnapshotRestore(context);
        break;
    }
  }

  /**
   * Setup database-per-test isolation
   */
  private async setupDatabasePerTest(context: TestContext): Promise<void> {
    const dbConfig: TestDatabaseConfig = {
      name: `test_${context.isolationId}`,
      tempDir: path.join(os.tmpdir(), `mindstream_test_${context.isolationId}`),
      enableForeignKeys: true,
      enableWAL: true
    };

    const testDb = new AdvancedSQLiteTestDatabase(dbConfig, 'database');
    await testDb.setup();

    context.databaseConnections.set('sqlite', testDb);
    
    // Register cleanup callback
    context.cleanupCallbacks.push(async () => {
      await testDb.teardown();
      await this.cleanupTempDirectory(dbConfig.tempDir!);
    });

    console.log(`✅ Created isolated database: ${dbConfig.name}`);
  }

  /**
   * Setup schema-per-test isolation
   */
  private async setupSchemaPerTest(context: TestContext): Promise<void> {
    const schemaName = `test_schema_${context.isolationId}`;
    
    // For SQLite, we'll use table prefixes instead of schemas
    const sqliteDb = new AdvancedSQLiteTestDatabase({
      name: `shared_${schemaName}`,
      tempDir: path.join(os.tmpdir(), 'mindstream_shared_test')
    }, 'schema');
    
    await sqliteDb.setup();
    context.databaseConnections.set('sqlite', sqliteDb);
    context.metadata.schemaName = schemaName;

    // Register cleanup callback to drop schema-specific tables
    context.cleanupCallbacks.push(async () => {
      await this.cleanupSchemaSpecificTables(sqliteDb, schemaName);
    });

    console.log(`✅ Created isolated schema: ${schemaName}`);
  }

  /**
   * Setup transaction rollback isolation
   */
  private async setupTransactionRollback(context: TestContext): Promise<void> {
    const sqliteDb = new AdvancedSQLiteTestDatabase({
      name: 'shared_transaction_db',
      tempDir: path.join(os.tmpdir(), 'mindstream_transaction_test')
    }, 'transaction');
    
    await sqliteDb.setup();
    
    // Begin transaction that will be rolled back
    const transactionName = sqliteDb.beginTransaction(`test_${context.isolationId}`);
    context.metadata.transactionName = transactionName;
    
    context.databaseConnections.set('sqlite', sqliteDb);

    // Register rollback callback
    context.cleanupCallbacks.push(async () => {
      try {
        sqliteDb.rollbackTransaction(transactionName);
        console.log(`🔄 Rolled back transaction: ${transactionName}`);
      } catch (error) {
        console.warn(`⚠️ Transaction rollback warning:`, error);
      }
    });

    console.log(`✅ Started transaction for isolation: ${transactionName}`);
  }

  /**
   * Setup table truncation isolation
   */
  private async setupTruncateTables(context: TestContext): Promise<void> {
    const sqliteDb = new AdvancedSQLiteTestDatabase({
      name: 'shared_truncate_db',
      tempDir: path.join(os.tmpdir(), 'mindstream_truncate_test')
    }, 'none');
    
    await sqliteDb.setup();
    context.databaseConnections.set('sqlite', sqliteDb);

    // Store initial table counts for verification
    const initialCounts = sqliteDb.getDetailedStatistics().tableCounts;
    context.metadata.initialTableCounts = initialCounts;

    // Register truncation callback
    context.cleanupCallbacks.push(async () => {
      await this.truncateAllTables(sqliteDb);
    });

    console.log(`✅ Prepared table truncation isolation`);
  }

  /**
   * Setup data deletion isolation
   */
  private async setupDeleteData(context: TestContext): Promise<void> {
    const sqliteDb = new AdvancedSQLiteTestDatabase({
      name: 'shared_delete_db',
      tempDir: path.join(os.tmpdir(), 'mindstream_delete_test')
    }, 'none');
    
    await sqliteDb.setup();
    context.databaseConnections.set('sqlite', sqliteDb);

    // Register deletion callback
    context.cleanupCallbacks.push(async () => {
      await this.deleteAllData(sqliteDb);
    });

    console.log(`✅ Prepared data deletion isolation`);
  }

  /**
   * Setup snapshot restore isolation
   */
  private async setupSnapshotRestore(context: TestContext): Promise<void> {
    const sqliteDb = new AdvancedSQLiteTestDatabase({
      name: 'shared_snapshot_db',
      tempDir: path.join(os.tmpdir(), 'mindstream_snapshot_test')
    }, 'none');
    
    await sqliteDb.setup();
    
    // Create snapshot before test
    const snapshot = await this.createDatabaseSnapshot(sqliteDb, context.testId);
    context.metadata.snapshotId = snapshot.id;
    
    context.databaseConnections.set('sqlite', sqliteDb);

    // Register restore callback
    context.cleanupCallbacks.push(async () => {
      await this.restoreDatabaseSnapshot(sqliteDb, snapshot);
    });

    console.log(`✅ Created database snapshot: ${snapshot.id}`);
  }

  /**
   * Create database snapshot
   */
  private async createDatabaseSnapshot(db: AdvancedSQLiteTestDatabase, testId: string): Promise<DatabaseSnapshot> {
    const snapshotId = `snapshot_${testId}_${Date.now()}`;
    const stats = db.getDetailedStatistics();
    
    // Create file copy snapshot
    const snapshotPath = path.join(os.tmpdir(), `${snapshotId}.db`);
    await fs.copyFile(db.dbPath, snapshotPath);
    
    const snapshot: DatabaseSnapshot = {
      id: snapshotId,
      timestamp: Date.now(),
      strategy: 'file_copy',
      path: snapshotPath,
      metadata: {
        tables: Object.keys(stats.tableCounts),
        recordCounts: stats.tableCounts,
        schemaVersion: '1.0.0'
      }
    };

    this.snapshots.set(snapshotId, snapshot);
    return snapshot;
  }

  /**
   * Restore database from snapshot
   */
  private async restoreDatabaseSnapshot(db: AdvancedSQLiteTestDatabase, snapshot: DatabaseSnapshot): Promise<void> {
    if (!snapshot.path) {
      throw new Error(`Snapshot ${snapshot.id} has no file path`);
    }

    // Close current database
    if (db.db) {
      db.db.close();
    }

    // Restore from snapshot
    await fs.copyFile(snapshot.path, db.dbPath);
    
    // Reopen database
    db.db = new Database(db.dbPath);
    db.db.pragma('foreign_keys = ON');
    db.db.pragma('journal_mode = WAL');

    console.log(`🔄 Restored database from snapshot: ${snapshot.id}`);
  }

  /**
   * Clean up test context and apply isolation cleanup
   */
  async cleanupTestContext(context: TestContext): Promise<CleanupMetrics> {
    const startTime = Date.now();
    const metrics: CleanupMetrics = {
      testId: context.testId,
      strategy: this.config.strategy,
      executionTime: 0,
      tablesProcessed: 0,
      recordsRemoved: 0,
      errorsEncountered: [],
      verificationPassed: false,
      memoryFreed: 0
    };

    console.log(`🧹 Cleaning up test context: ${context.testName}`);

    const initialMemory = process.memoryUsage().heapUsed;

    try {
      // Create backup if requested
      if (this.config.backupBeforeCleanup) {
        await this.createCleanupBackup(context);
      }

      // Execute cleanup callbacks in reverse order
      for (let i = context.cleanupCallbacks.length - 1; i >= 0; i--) {
        try {
          await this.executeWithRetry(
            context.cleanupCallbacks[i],
            this.config.retryAttempts!,
            `Cleanup callback ${i}`
          );
        } catch (error) {
          metrics.errorsEncountered.push(`Callback ${i}: ${error.message}`);
          console.error(`❌ Cleanup callback ${i} failed:`, error);
        }
      }

      // Verify cleanup if enabled
      if (this.config.verifyCleanup) {
        metrics.verificationPassed = await this.verifyCleanupSuccess(context);
      }

      // Close database connections
      for (const [name, connection] of context.databaseConnections) {
        try {
          if (connection && typeof connection.teardown === 'function') {
            await connection.teardown();
          } else if (connection && typeof connection.close === 'function') {
            await connection.close();
          }
        } catch (error) {
          metrics.errorsEncountered.push(`Connection ${name}: ${error.message}`);
        }
      }

    } catch (error) {
      metrics.errorsEncountered.push(`General cleanup: ${error.message}`);
      console.error(`❌ Test cleanup failed:`, error);
    } finally {
      metrics.executionTime = Date.now() - startTime;
      metrics.memoryFreed = initialMemory - process.memoryUsage().heapUsed;
      
      // Remove context from active contexts
      this.activeContexts.delete(context.testId);
      
      // Store metrics if enabled
      if (this.config.enableMetrics) {
        this.metricsHistory.push(metrics);
      }

      console.log(`✅ Test cleanup completed: ${context.testName} (${metrics.executionTime}ms)`);
    }

    return metrics;
  }

  /**
   * Execute function with retry logic
   */
  private async executeWithRetry<T>(
    fn: () => Promise<T>,
    retries: number,
    operation: string
  ): Promise<T> {
    let lastError: Error | null = null;
    
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await Promise.race([
          fn(),
          new Promise<never>((_, reject) => 
            setTimeout(() => reject(new Error(`${operation} timeout`)), this.config.timeoutMs)
          )
        ]);
      } catch (error) {
        lastError = error;
        if (attempt < retries) {
          console.warn(`⚠️ ${operation} attempt ${attempt + 1} failed, retrying...`);
          await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1))); // Exponential backoff
        }
      }
    }
    
    throw lastError || new Error(`${operation} failed after ${retries} retries`);
  }

  /**
   * Truncate all tables in database
   */
  private async truncateAllTables(db: AdvancedSQLiteTestDatabase): Promise<void> {
    const stats = db.getDetailedStatistics();
    const tables = Object.keys(stats.tableCounts);
    
    const transaction = db.beginTransaction('truncate_all');
    
    try {
      // Disable foreign key checks
      db.db.pragma('foreign_keys = OFF');
      
      // Truncate tables in reverse dependency order
      const truncateOrder = this.getTableTruncationOrder(tables);
      
      for (const table of truncateOrder) {
        try {
          db.db.exec(`DELETE FROM ${table}`);
          console.log(`🗑️ Truncated table: ${table}`);
        } catch (error) {
          console.warn(`⚠️ Failed to truncate ${table}:`, error);
        }
      }
      
      // Re-enable foreign key checks
      db.db.pragma('foreign_keys = ON');
      
      db.commitTransaction(transaction);
      console.log(`✅ Successfully truncated ${truncateOrder.length} tables`);
      
    } catch (error) {
      db.rollbackTransaction(transaction);
      throw error;
    }
  }

  /**
   * Delete all data from database
   */
  private async deleteAllData(db: AdvancedSQLiteTestDatabase): Promise<void> {
    if (!this.config.scope.retainSystemData) {
      await this.truncateAllTables(db);
      return;
    }

    // Delete only user data, retain system tables
    const systemTables = ['sqlite_master', 'sqlite_sequence', 'schema_migrations'];
    const stats = db.getDetailedStatistics();
    const userTables = Object.keys(stats.tableCounts)
      .filter(table => !systemTables.includes(table));

    const transaction = db.beginTransaction('delete_user_data');
    
    try {
      db.db.pragma('foreign_keys = OFF');
      
      for (const table of userTables) {
        if (!this.config.scope.tables || this.config.scope.tables.includes(table)) {
          db.db.exec(`DELETE FROM ${table}`);
          console.log(`🗑️ Deleted data from: ${table}`);
        }
      }
      
      db.db.pragma('foreign_keys = ON');
      db.commitTransaction(transaction);
      
    } catch (error) {
      db.rollbackTransaction(transaction);
      throw error;
    }
  }

  /**
   * Clean up schema-specific tables
   */
  private async cleanupSchemaSpecificTables(db: AdvancedSQLiteTestDatabase, schemaName: string): Promise<void> {
    const stats = db.getDetailedStatistics();
    const schemaTables = Object.keys(stats.tableCounts)
      .filter(table => table.includes(schemaName));

    if (schemaTables.length === 0) {
      console.log(`ℹ️ No schema-specific tables found for: ${schemaName}`);
      return;
    }

    const transaction = db.beginTransaction('cleanup_schema');
    
    try {
      for (const table of schemaTables) {
        db.db.exec(`DROP TABLE IF EXISTS ${table}`);
        console.log(`🗑️ Dropped schema table: ${table}`);
      }
      
      db.commitTransaction(transaction);
      console.log(`✅ Cleaned up ${schemaTables.length} schema tables`);
      
    } catch (error) {
      db.rollbackTransaction(transaction);
      throw error;
    }
  }

  /**
   * Get table truncation order (reverse dependency)
   */
  private getTableTruncationOrder(tables: string[]): string[] {
    // Define table dependencies (child -> parent)
    const dependencies = {
      provider_usage_logs: ['ai_providers'],
      ai_providers: ['teams'],
      integration_events: ['integrations'],
      integration_data_mappings: ['integrations'],
      integration_audit_logs: ['integrations'],
      integration_rate_limits: ['integrations'],
      integrations: ['teams'],
      collaboration_sessions: ['teams', 'sessions'],
      team_activity_logs: ['teams'],
      team_members: ['teams', 'users'],
      summaries: ['sessions'],
      transcripts: ['sessions'],
      ai_messages: ['sessions'],
      sessions: ['users'],
      teams: ['users'],
      // users has no dependencies
    };

    // Sort tables by dependency depth (deepest first for truncation)
    return tables.sort((a, b) => {
      const depthA = this.getTableDepth(a, dependencies);
      const depthB = this.getTableDepth(b, dependencies);
      return depthB - depthA; // Reverse order
    });
  }

  /**
   * Get table dependency depth
   */
  private getTableDepth(table: string, dependencies: Record<string, string[]>, visited: Set<string> = new Set()): number {
    if (visited.has(table)) return 0; // Circular dependency guard
    visited.add(table);

    const deps = dependencies[table] || [];
    if (deps.length === 0) return 0;

    return 1 + Math.max(...deps.map(dep => this.getTableDepth(dep, dependencies, visited)));
  }

  /**
   * Verify cleanup was successful
   */
  private async verifyCleanupSuccess(context: TestContext): Promise<boolean> {
    try {
      for (const [name, connection] of context.databaseConnections) {
        if (connection && typeof connection.getDetailedStatistics === 'function') {
          const stats = connection.getDetailedStatistics();
          
          // Check if tables are empty (for truncate/delete strategies)
          if (['truncate_tables', 'delete_data'].includes(this.config.strategy)) {
            const nonEmptyTables = Object.entries(stats.tableCounts)
              .filter(([table, count]) => count > 0 && !table.startsWith('sqlite_'));
            
            if (nonEmptyTables.length > 0) {
              console.warn(`⚠️ Non-empty tables after cleanup: ${nonEmptyTables.map(([table]) => table).join(', ')}`);
              return false;
            }
          }
        }
      }
      
      console.log(`✅ Cleanup verification passed`);
      return true;
      
    } catch (error) {
      console.error(`❌ Cleanup verification failed:`, error);
      return false;
    }
  }

  /**
   * Create backup before cleanup
   */
  private async createCleanupBackup(context: TestContext): Promise<void> {
    const backupDir = path.join(os.tmpdir(), `mindstream_backup_${context.testId}`);
    await fs.mkdir(backupDir, { recursive: true });
    
    for (const [name, connection] of context.databaseConnections) {
      if (connection && connection.dbPath) {
        const backupPath = path.join(backupDir, `${name}_backup.db`);
        await fs.copyFile(connection.dbPath, backupPath);
        console.log(`💾 Created backup: ${backupPath}`);
      }
    }
    
    this.tempDirectories.add(backupDir);
  }

  /**
   * Clean up temporary directory
   */
  private async cleanupTempDirectory(dirPath: string): Promise<void> {
    try {
      await fs.rm(dirPath, { recursive: true, force: true });
      this.tempDirectories.delete(dirPath);
      console.log(`🗑️ Cleaned up temp directory: ${dirPath}`);
    } catch (error) {
      console.warn(`⚠️ Failed to cleanup temp directory ${dirPath}:`, error);
    }
  }

  /**
   * Generate unique isolation ID
   */
  private generateIsolationId(): string {
    return `${Date.now()}_${randomUUID().substr(0, 8)}`;
  }

  /**
   * Clean up all active test contexts (emergency cleanup)
   */
  async emergencyCleanup(): Promise<void> {
    console.log(`🚨 Emergency cleanup: ${this.activeContexts.size} active contexts`);
    
    const cleanupPromises = Array.from(this.activeContexts.values()).map(context =>
      this.cleanupTestContext(context).catch(error => {
        console.error(`❌ Emergency cleanup failed for ${context.testId}:`, error);
      })
    );
    
    await Promise.allSettled(cleanupPromises);
    
    // Clean up all temp directories
    const tempCleanupPromises = Array.from(this.tempDirectories).map(dir =>
      this.cleanupTempDirectory(dir)
    );
    
    await Promise.allSettled(tempCleanupPromises);
    
    // Clean up snapshots
    for (const snapshot of this.snapshots.values()) {
      if (snapshot.path) {
        try {
          await fs.unlink(snapshot.path);
        } catch (error) {
          console.warn(`⚠️ Failed to cleanup snapshot ${snapshot.id}:`, error);
        }
      }
    }
    
    this.snapshots.clear();
    this.activeContexts.clear();
    this.tempDirectories.clear();
    
    console.log(`✅ Emergency cleanup completed`);
  }

  /**
   * Get cleanup metrics summary
   */
  getMetricsSummary(): {
    totalTests: number;
    averageCleanupTime: number;
    successRate: number;
    strategyBreakdown: Record<IsolationStrategy, number>;
    commonErrors: string[];
  } {
    if (this.metricsHistory.length === 0) {
      return {
        totalTests: 0,
        averageCleanupTime: 0,
        successRate: 0,
        strategyBreakdown: {} as Record<IsolationStrategy, number>,
        commonErrors: []
      };
    }

    const totalTests = this.metricsHistory.length;
    const averageCleanupTime = this.metricsHistory
      .reduce((sum, m) => sum + m.executionTime, 0) / totalTests;
    
    const successfulTests = this.metricsHistory
      .filter(m => m.errorsEncountered.length === 0 && m.verificationPassed).length;
    const successRate = (successfulTests / totalTests) * 100;

    const strategyBreakdown = this.metricsHistory
      .reduce((acc, m) => {
        acc[m.strategy] = (acc[m.strategy] || 0) + 1;
        return acc;
      }, {} as Record<IsolationStrategy, number>);

    const allErrors = this.metricsHistory
      .flatMap(m => m.errorsEncountered);
    const errorCounts = allErrors.reduce((acc, error) => {
      acc[error] = (acc[error] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);
    
    const commonErrors = Object.entries(errorCounts)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 5)
      .map(([error]) => error);

    return {
      totalTests,
      averageCleanupTime: Math.round(averageCleanupTime),
      successRate: Math.round(successRate * 100) / 100,
      strategyBreakdown,
      commonErrors
    };
  }

  /**
   * Export metrics for analysis
   */
  exportMetrics(): string {
    return JSON.stringify({
      summary: this.getMetricsSummary(),
      detailedMetrics: this.metricsHistory,
      activeContexts: Array.from(this.activeContexts.values()).map(ctx => ({
        testId: ctx.testId,
        testName: ctx.testName,
        isolationId: ctx.isolationId,
        startTime: ctx.startTime,
        runningTime: Date.now() - ctx.startTime
      }))
    }, null, 2);
  }
}

/**
 * Utility for coordinating cleanup across multiple test runners
 */
export class MultiProcessCleanupCoordinator {
  private lockDir: string;
  private processId: string;

  constructor() {
    this.lockDir = path.join(os.tmpdir(), 'mindstream_test_locks');
    this.processId = `pid_${process.pid}_${randomUUID().substr(0, 8)}`;
  }

  /**
   * Initialize coordinator
   */
  async initialize(): Promise<void> {
    await fs.mkdir(this.lockDir, { recursive: true });
    
    // Register this process
    const processFile = path.join(this.lockDir, this.processId);
    await fs.writeFile(processFile, JSON.stringify({
      pid: process.pid,
      startTime: Date.now(),
      testRunId: process.env.JEST_WORKER_ID || 'main'
    }));

    // Cleanup on process exit
    process.on('exit', () => {
      this.cleanup().catch(console.error);
    });
    
    process.on('SIGINT', async () => {
      await this.cleanup();
      process.exit(0);
    });
  }

  /**
   * Acquire exclusive lock for resource
   */
  async acquireLock(resource: string, timeoutMs: number = 30000): Promise<string> {
    const lockFile = path.join(this.lockDir, `${resource}.lock`);
    const lockId = `${this.processId}_${Date.now()}`;
    const startTime = Date.now();

    while (Date.now() - startTime < timeoutMs) {
      try {
        // Try to create lock file exclusively
        await fs.writeFile(lockFile, lockId, { flag: 'wx' });
        return lockId;
      } catch (error) {
        if (error.code === 'EEXIST') {
          // Lock exists, check if it's stale
          try {
            const existingLock = await fs.readFile(lockFile, 'utf8');
            const lockAge = Date.now() - parseInt(existingLock.split('_').pop() || '0');
            
            if (lockAge > 60000) { // 1 minute stale lock
              await fs.unlink(lockFile);
              console.log(`🔓 Removed stale lock: ${resource}`);
              continue;
            }
          } catch (readError) {
            // Lock file might have been removed, try again
            continue;
          }
          
          // Wait and retry
          await new Promise(resolve => setTimeout(resolve, 100));
        } else {
          throw error;
        }
      }
    }

    throw new Error(`Failed to acquire lock for ${resource} within ${timeoutMs}ms`);
  }

  /**
   * Release lock
   */
  async releaseLock(resource: string, lockId: string): Promise<void> {
    const lockFile = path.join(this.lockDir, `${resource}.lock`);
    
    try {
      const currentLock = await fs.readFile(lockFile, 'utf8');
      if (currentLock === lockId) {
        await fs.unlink(lockFile);
        console.log(`🔓 Released lock: ${resource}`);
      }
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.warn(`⚠️ Failed to release lock ${resource}:`, error);
      }
    }
  }

  /**
   * Cleanup process locks
   */
  async cleanup(): Promise<void> {
    try {
      const processFile = path.join(this.lockDir, this.processId);
      await fs.unlink(processFile);
    } catch (error) {
      // Process file might not exist
    }
  }
}

export { TestIsolationManager, MultiProcessCleanupCoordinator, TestContext, CleanupMetrics, IsolationStrategy };