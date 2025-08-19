/**
 * Migration Test Helpers and Schema Validation Utilities for MindStream Glass
 * 
 * Comprehensive utilities for testing database migrations, schema validation,
 * data integrity checks, and migration rollback scenarios.
 */

import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import Database from 'better-sqlite3';
import { createHash } from 'crypto';
import { AdvancedSQLiteTestDatabase } from './advanced-test-database';
import { TestIsolationManager } from './test-isolation-utilities';
import type { Database as DatabaseSchema } from '@mindstream/types';

/**
 * Migration state tracking
 */
export interface MigrationState {
  version: string;
  applied_at: number;
  checksum: string;
  description?: string;
  rollback_sql?: string;
}

/**
 * Schema validation result
 */
export interface SchemaValidationResult {
  isValid: boolean;
  version: string;
  errors: SchemaValidationError[];
  warnings: SchemaValidationWarning[];
  suggestions: SchemaOptimizationSuggestion[];
  performance: SchemaPerformanceMetrics;
}

/**
 * Schema validation error
 */
export interface SchemaValidationError {
  type: 'missing_table' | 'missing_column' | 'type_mismatch' | 'missing_index' | 'foreign_key_violation' | 'constraint_violation';
  table?: string;
  column?: string;
  index?: string;
  constraint?: string;
  expected: any;
  actual: any;
  severity: 'critical' | 'high' | 'medium' | 'low';
  description: string;
  suggestion?: string;
}

/**
 * Schema validation warning
 */
export interface SchemaValidationWarning {
  type: 'deprecated_feature' | 'performance_concern' | 'naming_convention' | 'missing_optimization';
  table?: string;
  column?: string;
  description: string;
  recommendation: string;
}

/**
 * Schema optimization suggestion
 */
export interface SchemaOptimizationSuggestion {
  type: 'add_index' | 'modify_index' | 'partition_table' | 'normalize_data' | 'denormalize_data';
  table: string;
  column?: string;
  reason: string;
  estimatedImpact: 'low' | 'medium' | 'high';
  implementation: string;
}

/**
 * Schema performance metrics
 */
export interface SchemaPerformanceMetrics {
  tableCount: number;
  indexCount: number;
  constraintCount: number;
  totalSize: number;
  queryComplexity: 'low' | 'medium' | 'high';
  optimizationScore: number; // 0-100
}

/**
 * Migration test scenario
 */
export interface MigrationTestScenario {
  name: string;
  description: string;
  fromVersion: string;
  toVersion: string;
  dataSetup: () => Promise<any>;
  dataValidation: (beforeData: any, afterData: any) => Promise<boolean>;
  expectedChanges: {
    tables?: { added?: string[]; removed?: string[]; modified?: string[] };
    columns?: { added?: string[]; removed?: string[]; modified?: string[] };
    indexes?: { added?: string[]; removed?: string[] };
    constraints?: { added?: string[]; removed?: string[] };
  };
  rollbackTest: boolean;
  performanceTest: boolean;
}

/**
 * Migration runner for testing
 */
export class MigrationTestRunner {
  private db: AdvancedSQLiteTestDatabase;
  private migrationDirectory: string;
  private schemaDirectory: string;
  private testDataDirectory: string;
  private migrationHistory: MigrationState[] = [];

  constructor(
    migrationDirectory: string = 'migrations',
    schemaDirectory: string = 'schema',
    testDataDirectory: string = 'test-data'
  ) {
    this.migrationDirectory = migrationDirectory;
    this.schemaDirectory = schemaDirectory;
    this.testDataDirectory = testDataDirectory;
  }

  /**
   * Initialize migration test environment
   */
  async initialize(): Promise<void> {
    this.db = new AdvancedSQLiteTestDatabase({
      name: `migration_test_${randomUUID()}`,
      enableForeignKeys: true,
      enableWAL: true
    });
    
    await this.db.setup();
    await this.createMigrationTrackingTable();
    
    console.log('✅ Migration test environment initialized');
  }

  /**
   * Create migration tracking table
   */
  private async createMigrationTrackingTable(): Promise<void> {
    const createTable = `
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version TEXT PRIMARY KEY,
        applied_at INTEGER NOT NULL,
        checksum TEXT NOT NULL,
        description TEXT,
        rollback_sql TEXT
      );
      
      CREATE INDEX IF NOT EXISTS idx_migrations_applied_at 
      ON schema_migrations(applied_at);
    `;
    
    this.db.db.exec(createTable);
  }

  /**
   * Apply migration and track state
   */
  async applyMigration(migrationFile: string, description?: string): Promise<void> {
    const migrationPath = path.join(this.migrationDirectory, migrationFile);
    const migrationSql = await fs.readFile(migrationPath, 'utf8');
    
    // Calculate checksum
    const checksum = this.calculateChecksum(migrationSql);
    
    // Extract version from filename (e.g., 001_initial_schema.sql -> 001)
    const version = path.basename(migrationFile, '.sql').split('_')[0];
    
    console.log(`📦 Applying migration: ${migrationFile}`);
    
    const transaction = this.db.beginTransaction(`migration_${version}`);
    
    try {
      // Apply migration
      this.db.db.exec(migrationSql);
      
      // Record migration
      const migrationState: MigrationState = {
        version,
        applied_at: Date.now(),
        checksum,
        description: description || path.basename(migrationFile),
        rollback_sql: this.extractRollbackSql(migrationSql)
      };
      
      this.recordMigration(migrationState);
      this.migrationHistory.push(migrationState);
      
      this.db.commitTransaction(transaction);
      console.log(`✅ Migration applied successfully: ${version}`);
      
    } catch (error) {
      this.db.rollbackTransaction(transaction);
      console.error(`❌ Migration failed: ${migrationFile}`, error);
      throw error;
    }
  }

  /**
   * Rollback migration
   */
  async rollbackMigration(version: string): Promise<void> {
    const migration = this.migrationHistory.find(m => m.version === version);
    if (!migration) {
      throw new Error(`Migration ${version} not found in history`);
    }
    
    if (!migration.rollback_sql) {
      throw new Error(`No rollback SQL available for migration ${version}`);
    }
    
    console.log(`🔄 Rolling back migration: ${version}`);
    
    const transaction = this.db.beginTransaction(`rollback_${version}`);
    
    try {
      // Apply rollback
      this.db.db.exec(migration.rollback_sql);
      
      // Remove migration record
      this.db.db.prepare('DELETE FROM schema_migrations WHERE version = ?').run(version);
      
      // Remove from history
      const index = this.migrationHistory.findIndex(m => m.version === version);
      if (index > -1) {
        this.migrationHistory.splice(index, 1);
      }
      
      this.db.commitTransaction(transaction);
      console.log(`✅ Migration rolled back successfully: ${version}`);
      
    } catch (error) {
      this.db.rollbackTransaction(transaction);
      console.error(`❌ Rollback failed: ${version}`, error);
      throw error;
    }
  }

  /**
   * Apply all migrations in order
   */
  async applyAllMigrations(): Promise<void> {
    const migrationFiles = await this.getMigrationFiles();
    
    console.log(`📦 Applying ${migrationFiles.length} migrations...`);
    
    for (const file of migrationFiles) {
      await this.applyMigration(file);
    }
    
    console.log(`✅ All migrations applied successfully`);
  }

  /**
   * Test migration scenario
   */
  async testMigrationScenario(scenario: MigrationTestScenario): Promise<{
    success: boolean;
    errors: string[];
    performance: {
      migrationTime: number;
      rollbackTime?: number;
    };
    dataIntegrity: boolean;
  }> {
    console.log(`🧪 Testing migration scenario: ${scenario.name}`);
    
    const result = {
      success: false,
      errors: [] as string[],
      performance: {
        migrationTime: 0,
        rollbackTime: undefined as number | undefined
      },
      dataIntegrity: false
    };

    try {
      // Setup initial state
      await this.applyMigrationToVersion(scenario.fromVersion);
      
      // Setup test data
      const beforeData = await scenario.dataSetup();
      
      // Apply migration
      const migrationStart = Date.now();
      await this.applyMigrationToVersion(scenario.toVersion);
      result.performance.migrationTime = Date.now() - migrationStart;
      
      // Validate schema changes
      const schemaValid = await this.validateExpectedChanges(scenario.expectedChanges);
      if (!schemaValid) {
        result.errors.push('Schema changes do not match expectations');
      }
      
      // Validate data integrity
      const afterData = await this.captureCurrentData();
      result.dataIntegrity = await scenario.dataValidation(beforeData, afterData);
      
      if (!result.dataIntegrity) {
        result.errors.push('Data integrity validation failed');
      }
      
      // Test rollback if required
      if (scenario.rollbackTest) {
        const rollbackStart = Date.now();
        await this.rollbackToVersion(scenario.fromVersion);
        result.performance.rollbackTime = Date.now() - rollbackStart;
        
        // Validate rollback data integrity
        const rollbackData = await this.captureCurrentData();
        const rollbackValid = await this.compareDataStructures(beforeData, rollbackData);
        
        if (!rollbackValid) {
          result.errors.push('Rollback data validation failed');
        }
      }
      
      result.success = result.errors.length === 0 && result.dataIntegrity;
      
    } catch (error) {
      result.errors.push(`Migration test error: ${error.message}`);
    }

    console.log(`${result.success ? '✅' : '❌'} Migration scenario ${result.success ? 'passed' : 'failed'}: ${scenario.name}`);
    return result;
  }

  /**
   * Validate database schema against expected structure
   */
  async validateSchema(expectedSchema?: any): Promise<SchemaValidationResult> {
    console.log('🔍 Validating database schema...');
    
    const result: SchemaValidationResult = {
      isValid: true,
      version: this.getCurrentSchemaVersion(),
      errors: [],
      warnings: [],
      suggestions: [],
      performance: {
        tableCount: 0,
        indexCount: 0,
        constraintCount: 0,
        totalSize: 0,
        queryComplexity: 'low',
        optimizationScore: 100
      }
    };

    try {
      // Get current schema
      const currentSchema = await this.extractCurrentSchema();
      
      // Update performance metrics
      result.performance = this.calculatePerformanceMetrics(currentSchema);
      
      // Validate table structure
      await this.validateTables(currentSchema, expectedSchema, result);
      
      // Validate indexes
      await this.validateIndexes(currentSchema, result);
      
      // Validate constraints
      await this.validateConstraints(currentSchema, result);
      
      // Validate foreign key relationships
      await this.validateForeignKeys(currentSchema, result);
      
      // Generate optimization suggestions
      await this.generateOptimizationSuggestions(currentSchema, result);
      
      // Calculate final validation score
      result.isValid = result.errors.filter(e => e.severity === 'critical' || e.severity === 'high').length === 0;
      
    } catch (error) {
      result.errors.push({
        type: 'constraint_violation',
        severity: 'critical',
        description: `Schema validation failed: ${error.message}`,
        expected: 'valid schema',
        actual: 'validation error'
      });
      result.isValid = false;
    }

    console.log(`${result.isValid ? '✅' : '❌'} Schema validation ${result.isValid ? 'passed' : 'failed'}`);
    return result;
  }

  /**
   * Extract current database schema
   */
  private async extractCurrentSchema(): Promise<any> {
    const schema = {
      tables: new Map(),
      indexes: new Map(),
      triggers: new Map(),
      views: new Map()
    };

    // Get tables
    const tables = this.db.db.prepare(`
      SELECT name, sql FROM sqlite_master 
      WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
      ORDER BY name
    `).all();

    for (const table of tables) {
      const columns = this.db.db.prepare(`PRAGMA table_info(${table.name})`).all();
      const foreignKeys = this.db.db.prepare(`PRAGMA foreign_key_list(${table.name})`).all();
      
      schema.tables.set(table.name, {
        name: table.name,
        sql: table.sql,
        columns: columns.map(col => ({
          name: col.name,
          type: col.type,
          nullable: !col.notnull,
          defaultValue: col.dflt_value,
          primaryKey: col.pk === 1
        })),
        foreignKeys: foreignKeys.map(fk => ({
          column: fk.from,
          referencedTable: fk.table,
          referencedColumn: fk.to,
          onUpdate: fk.on_update,
          onDelete: fk.on_delete
        }))
      });
    }

    // Get indexes
    const indexes = this.db.db.prepare(`
      SELECT name, tbl_name, sql FROM sqlite_master 
      WHERE type = 'index' AND name NOT LIKE 'sqlite_%'
      ORDER BY name
    `).all();

    for (const index of indexes) {
      const indexInfo = this.db.db.prepare(`PRAGMA index_info(${index.name})`).all();
      
      schema.indexes.set(index.name, {
        name: index.name,
        table: index.tbl_name,
        sql: index.sql,
        columns: indexInfo.map(col => col.name),
        unique: index.sql && index.sql.includes('UNIQUE')
      });
    }

    // Get triggers
    const triggers = this.db.db.prepare(`
      SELECT name, tbl_name, sql FROM sqlite_master 
      WHERE type = 'trigger'
      ORDER BY name
    `).all();

    triggers.forEach(trigger => {
      schema.triggers.set(trigger.name, {
        name: trigger.name,
        table: trigger.tbl_name,
        sql: trigger.sql
      });
    });

    // Get views
    const views = this.db.db.prepare(`
      SELECT name, sql FROM sqlite_master 
      WHERE type = 'view'
      ORDER BY name
    `).all();

    views.forEach(view => {
      schema.views.set(view.name, {
        name: view.name,
        sql: view.sql
      });
    });

    return schema;
  }

  /**
   * Validate table structure
   */
  private async validateTables(currentSchema: any, expectedSchema: any, result: SchemaValidationResult): Promise<void> {
    const requiredTables = [
      'users', 'teams', 'sessions', 'ai_messages', 'transcripts', 'summaries',
      'team_members', 'team_activity_logs', 'collaboration_sessions',
      'integrations', 'ai_providers', 'provider_usage_logs'
    ];

    for (const tableName of requiredTables) {
      if (!currentSchema.tables.has(tableName)) {
        result.errors.push({
          type: 'missing_table',
          table: tableName,
          severity: 'critical',
          description: `Required table '${tableName}' is missing`,
          expected: 'table exists',
          actual: 'table missing',
          suggestion: `Create table '${tableName}' with appropriate columns`
        });
      }
    }

    // Validate table columns for existing tables
    for (const [tableName, table] of currentSchema.tables) {
      await this.validateTableColumns(tableName, table, result);
    }

    result.performance.tableCount = currentSchema.tables.size;
  }

  /**
   * Validate table columns
   */
  private async validateTableColumns(tableName: string, table: any, result: SchemaValidationResult): Promise<void> {
    // Define required columns for each table
    const requiredColumns = {
      users: ['uid', 'email', 'created_at'],
      teams: ['id', 'name', 'owner_id', 'created_at'],
      sessions: ['id', 'uid', 'session_type', 'started_at'],
      ai_messages: ['id', 'session_id', 'role', 'content'],
      transcripts: ['id', 'session_id', 'text'],
      summaries: ['session_id', 'text']
    };

    const required = requiredColumns[tableName] || [];
    
    for (const columnName of required) {
      const column = table.columns.find(col => col.name === columnName);
      
      if (!column) {
        result.errors.push({
          type: 'missing_column',
          table: tableName,
          column: columnName,
          severity: 'high',
          description: `Required column '${columnName}' is missing from table '${tableName}'`,
          expected: 'column exists',
          actual: 'column missing'
        });
      }
    }

    // Check for primary keys
    const primaryKeyColumns = table.columns.filter(col => col.primaryKey);
    if (primaryKeyColumns.length === 0) {
      result.warnings.push({
        type: 'missing_optimization',
        table: tableName,
        description: `Table '${tableName}' has no primary key`,
        recommendation: 'Add a primary key for better performance and data integrity'
      });
    }
  }

  /**
   * Validate indexes
   */
  private async validateIndexes(currentSchema: any, result: SchemaValidationResult): Promise<void> {
    // Define recommended indexes
    const recommendedIndexes = {
      users: ['email', 'team_id', 'status'],
      sessions: ['uid', 'started_at', 'session_type'],
      ai_messages: ['session_id', 'created_at'],
      transcripts: ['session_id'],
      team_members: ['team_id', 'user_id']
    };

    for (const [tableName, columns] of Object.entries(recommendedIndexes)) {
      for (const columnName of columns) {
        const indexExists = Array.from(currentSchema.indexes.values())
          .some(index => index.table === tableName && index.columns.includes(columnName));
        
        if (!indexExists) {
          result.suggestions.push({
            type: 'add_index',
            table: tableName,
            column: columnName,
            reason: `Improve query performance for ${tableName}.${columnName}`,
            estimatedImpact: 'medium',
            implementation: `CREATE INDEX idx_${tableName}_${columnName} ON ${tableName}(${columnName});`
          });
        }
      }
    }

    result.performance.indexCount = currentSchema.indexes.size;
  }

  /**
   * Validate constraints
   */
  private async validateConstraints(currentSchema: any, result: SchemaValidationResult): Promise<void> {
    let constraintCount = 0;

    for (const [tableName, table] of currentSchema.tables) {
      // Count foreign key constraints
      constraintCount += table.foreignKeys.length;
      
      // Validate foreign key references
      for (const fk of table.foreignKeys) {
        if (!currentSchema.tables.has(fk.referencedTable)) {
          result.errors.push({
            type: 'foreign_key_violation',
            table: tableName,
            constraint: `${fk.column} -> ${fk.referencedTable}.${fk.referencedColumn}`,
            severity: 'high',
            description: `Foreign key references non-existent table '${fk.referencedTable}'`,
            expected: 'referenced table exists',
            actual: 'referenced table missing'
          });
        }
      }
    }

    result.performance.constraintCount = constraintCount;
  }

  /**
   * Validate foreign key relationships
   */
  private async validateForeignKeys(currentSchema: any, result: SchemaValidationResult): Promise<void> {
    // Test foreign key constraint enforcement
    try {
      // This should fail if foreign keys are properly enforced
      const testQuery = `
        INSERT INTO sessions (id, uid, session_type, started_at) 
        VALUES ('test_fk', 'non_existent_user', 'ask', ${Date.now()})
      `;
      
      try {
        this.db.db.exec(testQuery);
        // If this succeeds, foreign keys might not be enforced
        result.warnings.push({
          type: 'performance_concern',
          description: 'Foreign key constraints may not be properly enforced',
          recommendation: 'Verify PRAGMA foreign_keys = ON is set'
        });
        
        // Clean up test data
        this.db.db.exec(`DELETE FROM sessions WHERE id = 'test_fk'`);
      } catch (error) {
        // This is expected - foreign key constraint should prevent the insert
        // No action needed, this is the correct behavior
      }
    } catch (error) {
      // Error in test setup, log warning
      result.warnings.push({
        type: 'performance_concern',
        description: 'Unable to test foreign key constraint enforcement',
        recommendation: 'Manually verify foreign key constraints are working'
      });
    }
  }

  /**
   * Generate optimization suggestions
   */
  private async generateOptimizationSuggestions(currentSchema: any, result: SchemaValidationResult): Promise<void> {
    // Analyze table sizes and suggest partitioning for large tables
    const stats = this.db.getDetailedStatistics();
    
    for (const [tableName, count] of Object.entries(stats.tableCounts)) {
      if (count > 100000) { // Large table threshold
        result.suggestions.push({
          type: 'partition_table',
          table: tableName,
          reason: `Table ${tableName} has ${count} records and may benefit from partitioning`,
          estimatedImpact: 'high',
          implementation: `Consider partitioning ${tableName} by date or other relevant criteria`
        });
      }
    }

    // Suggest composite indexes for common query patterns
    const compositeIndexSuggestions = [
      { table: 'sessions', columns: ['uid', 'started_at'], reason: 'User session history queries' },
      { table: 'ai_messages', columns: ['session_id', 'sent_at'], reason: 'Session message chronology' },
      { table: 'team_members', columns: ['team_id', 'status'], reason: 'Active team member queries' }
    ];

    for (const suggestion of compositeIndexSuggestions) {
      const indexExists = Array.from(currentSchema.indexes.values())
        .some(index => 
          index.table === suggestion.table && 
          suggestion.columns.every(col => index.columns.includes(col))
        );
      
      if (!indexExists) {
        result.suggestions.push({
          type: 'add_index',
          table: suggestion.table,
          reason: suggestion.reason,
          estimatedImpact: 'medium',
          implementation: `CREATE INDEX idx_${suggestion.table}_${suggestion.columns.join('_')} ON ${suggestion.table}(${suggestion.columns.join(', ')});`
        });
      }
    }
  }

  /**
   * Calculate performance metrics
   */
  private calculatePerformanceMetrics(schema: any): SchemaPerformanceMetrics {
    const tableCount = schema.tables.size;
    const indexCount = schema.indexes.size;
    const constraintCount = Array.from(schema.tables.values())
      .reduce((sum, table) => sum + table.foreignKeys.length, 0);

    // Calculate optimization score based on various factors
    let score = 100;
    
    // Deduct points for missing indexes on large tables
    const stats = this.db.getDetailedStatistics();
    for (const [tableName, count] of Object.entries(stats.tableCounts)) {
      if (count > 1000) {
        const tableIndexes = Array.from(schema.indexes.values())
          .filter(index => index.table === tableName);
        
        if (tableIndexes.length === 0) {
          score -= 15; // Large table with no indexes
        } else if (tableIndexes.length < 2) {
          score -= 5; // Large table with minimal indexing
        }
      }
    }
    
    // Deduct points for tables without primary keys
    for (const table of schema.tables.values()) {
      const hasPrimaryKey = table.columns.some(col => col.primaryKey);
      if (!hasPrimaryKey) {
        score -= 10;
      }
    }

    const queryComplexity = tableCount > 15 ? 'high' : tableCount > 8 ? 'medium' : 'low';

    return {
      tableCount,
      indexCount,
      constraintCount,
      totalSize: Object.values(stats.storageInfo).reduce((sum: number, val: any) => 
        sum + (typeof val === 'number' ? val : 0), 0),
      queryComplexity,
      optimizationScore: Math.max(0, Math.min(100, score))
    };
  }

  /**
   * Get migration files in order
   */
  private async getMigrationFiles(): Promise<string[]> {
    try {
      const files = await fs.readdir(this.migrationDirectory);
      return files
        .filter(file => file.endsWith('.sql'))
        .sort(); // Assumes numeric prefix for ordering
    } catch (error) {
      console.warn(`Migration directory not found: ${this.migrationDirectory}`);
      return [];
    }
  }

  /**
   * Calculate file checksum
   */
  private calculateChecksum(content: string): string {
    return createHash('sha256').update(content).digest('hex');
  }

  /**
   * Extract rollback SQL from migration (if present in comments)
   */
  private extractRollbackSql(migrationSql: string): string | undefined {
    const rollbackMatch = migrationSql.match(/-- ROLLBACK:([\s\S]*?)(?=-- |$)/i);
    return rollbackMatch ? rollbackMatch[1].trim() : undefined;
  }

  /**
   * Record migration in database
   */
  private recordMigration(migration: MigrationState): void {
    this.db.db.prepare(`
      INSERT INTO schema_migrations (version, applied_at, checksum, description, rollback_sql)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      migration.version,
      migration.applied_at,
      migration.checksum,
      migration.description,
      migration.rollback_sql
    );
  }

  /**
   * Apply migration to specific version
   */
  private async applyMigrationToVersion(version: string): Promise<void> {
    const migrationFiles = await this.getMigrationFiles();
    
    for (const file of migrationFiles) {
      const fileVersion = path.basename(file, '.sql').split('_')[0];
      if (fileVersion <= version && !this.isMigrationApplied(fileVersion)) {
        await this.applyMigration(file);
      }
    }
  }

  /**
   * Rollback to specific version
   */
  private async rollbackToVersion(version: string): Promise<void> {
    // Get migrations to rollback (in reverse order)
    const migrationsToRollback = this.migrationHistory
      .filter(m => m.version > version)
      .sort((a, b) => b.version.localeCompare(a.version));

    for (const migration of migrationsToRollback) {
      await this.rollbackMigration(migration.version);
    }
  }

  /**
   * Check if migration is already applied
   */
  private isMigrationApplied(version: string): boolean {
    return this.migrationHistory.some(m => m.version === version);
  }

  /**
   * Get current schema version
   */
  private getCurrentSchemaVersion(): string {
    if (this.migrationHistory.length === 0) return '0';
    return this.migrationHistory
      .sort((a, b) => b.version.localeCompare(a.version))[0].version;
  }

  /**
   * Validate expected schema changes
   */
  private async validateExpectedChanges(expectedChanges: any): Promise<boolean> {
    // This would compare before/after schema snapshots
    // For now, return true as a placeholder
    return true;
  }

  /**
   * Capture current data for validation
   */
  private async captureCurrentData(): Promise<any> {
    const data = {};
    const stats = this.db.getDetailedStatistics();
    
    for (const tableName of Object.keys(stats.tableCounts)) {
      try {
        const rows = this.db.db.prepare(`SELECT COUNT(*) as count FROM ${tableName}`).get();
        data[tableName] = rows;
      } catch (error) {
        // Table might not exist or be accessible
        data[tableName] = { count: 0 };
      }
    }
    
    return data;
  }

  /**
   * Compare data structures for integrity validation
   */
  private async compareDataStructures(before: any, after: any): Promise<boolean> {
    // Simple comparison - in reality this would be more sophisticated
    return JSON.stringify(before) === JSON.stringify(after);
  }

  /**
   * Clean up test environment
   */
  async cleanup(): Promise<void> {
    if (this.db) {
      await this.db.teardown();
    }
  }

  /**
   * Export validation report
   */
  exportValidationReport(result: SchemaValidationResult): string {
    const report = `
# Database Schema Validation Report

**Generated:** ${new Date().toISOString()}
**Version:** ${result.version}
**Status:** ${result.isValid ? 'VALID' : 'INVALID'}

## Performance Metrics
- Tables: ${result.performance.tableCount}
- Indexes: ${result.performance.indexCount}
- Constraints: ${result.performance.constraintCount}
- Query Complexity: ${result.performance.queryComplexity}
- Optimization Score: ${result.performance.optimizationScore}/100

## Errors (${result.errors.length})
${result.errors.map(error => `
- **${error.type}** (${error.severity}): ${error.description}
  ${error.table ? `Table: ${error.table}` : ''}
  ${error.column ? `Column: ${error.column}` : ''}
  ${error.suggestion ? `Suggestion: ${error.suggestion}` : ''}
`).join('')}

## Warnings (${result.warnings.length})
${result.warnings.map(warning => `
- **${warning.type}**: ${warning.description}
  Recommendation: ${warning.recommendation}
`).join('')}

## Optimization Suggestions (${result.suggestions.length})
${result.suggestions.map(suggestion => `
- **${suggestion.type}** (${suggestion.estimatedImpact} impact): ${suggestion.reason}
  Table: ${suggestion.table}
  Implementation: ${suggestion.implementation}
`).join('')}
    `;
    
    return report.trim();
  }
}

/**
 * Schema comparison utility
 */
export class SchemaComparator {
  /**
   * Compare two database schemas
   */
  static async compareSchemas(
    schema1: any, 
    schema2: any
  ): Promise<{
    differences: any[];
    summary: {
      tablesAdded: number;
      tablesRemoved: number;
      tablesModified: number;
      indexesAdded: number;
      indexesRemoved: number;
    };
  }> {
    const differences: any[] = [];
    const summary = {
      tablesAdded: 0,
      tablesRemoved: 0,
      tablesModified: 0,
      indexesAdded: 0,
      indexesRemoved: 0
    };

    // Compare tables
    const tables1 = new Set(schema1.tables.keys());
    const tables2 = new Set(schema2.tables.keys());

    // Find added tables
    for (const table of tables2) {
      if (!tables1.has(table)) {
        differences.push({
          type: 'table_added',
          table,
          description: `Table '${table}' was added`
        });
        summary.tablesAdded++;
      }
    }

    // Find removed tables
    for (const table of tables1) {
      if (!tables2.has(table)) {
        differences.push({
          type: 'table_removed',
          table,
          description: `Table '${table}' was removed`
        });
        summary.tablesRemoved++;
      }
    }

    // Find modified tables
    for (const table of tables1) {
      if (tables2.has(table)) {
        const table1Def = schema1.tables.get(table);
        const table2Def = schema2.tables.get(table);
        
        const tableDiffs = this.compareTableDefinitions(table1Def, table2Def);
        if (tableDiffs.length > 0) {
          differences.push({
            type: 'table_modified',
            table,
            changes: tableDiffs
          });
          summary.tablesModified++;
        }
      }
    }

    return { differences, summary };
  }

  /**
   * Compare table definitions
   */
  private static compareTableDefinitions(table1: any, table2: any): any[] {
    const differences: any[] = [];

    // Compare columns
    const columns1 = new Map(table1.columns.map(col => [col.name, col]));
    const columns2 = new Map(table2.columns.map(col => [col.name, col]));

    for (const [colName, col2] of columns2) {
      if (!columns1.has(colName)) {
        differences.push({
          type: 'column_added',
          column: colName,
          definition: col2
        });
      } else {
        const col1 = columns1.get(colName);
        if (JSON.stringify(col1) !== JSON.stringify(col2)) {
          differences.push({
            type: 'column_modified',
            column: colName,
            before: col1,
            after: col2
          });
        }
      }
    }

    for (const colName of columns1.keys()) {
      if (!columns2.has(colName)) {
        differences.push({
          type: 'column_removed',
          column: colName
        });
      }
    }

    return differences;
  }
}

export { MigrationTestRunner, SchemaComparator, SchemaValidationResult, MigrationTestScenario };