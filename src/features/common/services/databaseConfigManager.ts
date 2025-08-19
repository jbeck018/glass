/**
 * Database Configuration Manager
 * Centralized configuration and client management for PGLite optimization
 */


import { Database } from '@mindstream/types';
import type { PGlite } from '@electric-sql/pglite';
import { OptimizedPGLiteClient } from './pgliteClientOptimized';
import { SimplePGLiteClient } from './pgliteClientSimple';
import * as path from 'path';
import * as fs from 'fs';

/**
 * Database configuration interface
 */
export interface DatabaseConfig {
  /** Primary database provider */
  provider: 'pglite' | 'sqlite' | 'supabase';
  
  /** Use optimized client by default */
  useOptimizedClient: boolean;
  
  /** Fallback to SQLite if needed */
  useSQLiteFallback: boolean;
  
  /** Organization configuration */
  defaultOrganizationId: string;
  
  /** Performance settings */
  enablePerformanceMonitoring: boolean;
  enableQueryLogging: boolean;
  
  /** Migration settings */
  autoMigration: boolean;
  migrationBatchSize: number;
  
  /** Cache settings */
  enableConnectionPooling: boolean;
  maxConnections: number;
  
  /** Directory settings */
  dataDirectory: string;
}

/**
 * Database client interface
 */
export interface DatabaseClient {
  getDb(organizationId: string): Promise<PGlite>;
  runQuery?(organizationId: string, sql: string, params?: unknown[]): Promise<QueryResult>;
  transaction?(organizationId: string, callback: TransactionCallback, maxRetries?: number): Promise<unknown>;
  listTenants(): string[];
  getPerformanceStats?(organizationId: string): Promise<PerformanceStats | null>;
  closeAllConnections(): Promise<void>;
}

/**
 * Query result interface
 */
export interface QueryResult {
  rows: Record<string, unknown>[];
  rowCount?: number;
  command?: string;
  fields?: QueryField[];
}

/**
 * Extended query result with additional properties
 */
export interface ExtendedQueryResult extends QueryResult {
  rowCount: number;
  command: string;
}

/**
 * Query field interface
 */
export interface QueryField {
  name: string;
  dataTypeID: number;
  dataTypeSize: number;
  dataTypeModifier: number;
  format: string;
}

/**
 * Transaction callback type
 */
export type TransactionCallback = (db: PGlite) => Promise<unknown>;

/**
 * Performance statistics interface
 */
export interface PerformanceStats {
  organizationId: string;
  tables: Record<string, number | string>;
  indexes?: Array<{
    schemaname: string;
    tablename: string;
    indexname: string;
    idx_scan: number;
    idx_tup_read: number;
    idx_tup_fetch: number;
  }>;
  topQueries?: Array<{
    query: string;
    calls: number;
    total_time: number;
    mean_time: number;
    rows: number;
  }>;
  timestamp: string;
}

/**
 * Database status interface
 */
export interface DatabaseStatus {
  configuration: DatabaseConfig;
  clients: {
    available: string[];
    default: string;
  };
  tenants: string[];
  performance: Record<string, PerformanceStats>;
  errors: string[];
}

/**
 * Migration status interface
 */
export interface MigrationStatus {
  autoMigration: boolean;
  sqliteDatabases?: number;
  pgliteTenants?: number;
  migrationNeeded?: boolean;
  status: 'disabled' | 'ready' | 'error';
  error?: string;
}

/**
 * Optimization result interface
 */
export interface OptimizationResult {
  analyzed: string[];
  optimized: string[];
  errors: string[];
}

/**
 * Query execution options
 */
export interface QueryOptions {
  clientType?: 'auto' | 'optimized' | 'simple';
  timeout?: number;
  retries?: number;
}

/**
 * Transaction execution options
 */
export interface TransactionOptions extends QueryOptions {
  maxRetries?: number;
  isolationLevel?: 'READ_UNCOMMITTED' | 'READ_COMMITTED' | 'REPEATABLE_READ' | 'SERIALIZABLE';
}

/**
 * Database Configuration Manager
 * Manages database client selection and configuration for optimal performance
 */
export class DatabaseConfigManager {
  private clients: Map<string, DatabaseClient> = new Map();
  private defaultClient: DatabaseClient | null = null;
  private config: DatabaseConfig;

  constructor() {
    this.config = this.loadConfiguration();
    this.initializeClients();
  }

  /**
   * Load database configuration from environment and defaults
   */
  private loadConfiguration(): DatabaseConfig {
    return {
      // Primary database provider
      provider: (process.env.MINDSTREAM_DB_PROVIDER as DatabaseConfig['provider']) || 'pglite',
      
      // Use optimized client by default
      useOptimizedClient: process.env.MINDSTREAM_USE_OPTIMIZED_PGLITE !== 'false',
      
      // Fallback to SQLite if needed
      useSQLiteFallback: process.env.USE_SQLITE === 'true',
      
      // Organization configuration
      defaultOrganizationId: process.env.MINDSTREAM_ORG_ID || 'default',
      
      // Performance settings
      enablePerformanceMonitoring: process.env.MINDSTREAM_PERF_MONITORING !== 'false',
      enableQueryLogging: process.env.MINDSTREAM_QUERY_LOGGING === 'true',
      
      // Migration settings
      autoMigration: process.env.MINDSTREAM_AUTO_MIGRATION !== 'false',
      migrationBatchSize: parseInt(process.env.MINDSTREAM_MIGRATION_BATCH_SIZE || '100', 10),
      
      // Cache settings
      enableConnectionPooling: process.env.MINDSTREAM_CONNECTION_POOLING !== 'false',
      maxConnections: parseInt(process.env.MINDSTREAM_MAX_CONNECTIONS || '5', 10),
      
      // Directory settings
      dataDirectory: process.env.MINDSTREAM_DATA_DIR || path.join(process.cwd(), 'data', 'pglite')
    };
  }

  /**
   * Initialize database clients based on configuration
   */
  private initializeClients(): void {
    try {
      // Initialize optimized PGLite client (primary)
      if (this.config.useOptimizedClient) {
        const optimizedClient = new OptimizedPGLiteClient();
        this.clients.set('optimized', optimizedClient);
        this.defaultClient = optimizedClient;
        console.log('[DatabaseConfigManager] Initialized optimized PGLite client');
      }
      
      // Initialize simple PGLite client (fallback)
      const simpleClient = new SimplePGLiteClient();
      this.clients.set('simple', simpleClient);
      
      if (!this.defaultClient) {
        this.defaultClient = simpleClient;
        console.log('[DatabaseConfigManager] Using simple PGLite client as default');
      }
      
      console.log('[DatabaseConfigManager] Database clients initialized successfully');
      
    } catch (error) {
      console.error('[DatabaseConfigManager] Failed to initialize clients:', error);
      throw error;
    }
  }

  /**
   * Get the optimal database client based on configuration
   */
  public getClient(clientType: 'auto' | 'optimized' | 'simple' = 'auto'): DatabaseClient {
    if (clientType === 'auto') {
      if (!this.defaultClient) {
        throw new Error('No default client available');
      }
      return this.defaultClient;
    }
    
    const client = this.clients.get(clientType);
    if (client) {
      return client;
    }
    
    console.warn(`[DatabaseConfigManager] Client type '${clientType}' not found, using default`);
    if (!this.defaultClient) {
      throw new Error('No default client available');
    }
    return this.defaultClient;
  }

  /**
   * Get database connection for organization with optimal client
   */
  public async getConnection(
    organizationId: string | null = null, 
    clientType: 'auto' | 'optimized' | 'simple' = 'auto'
  ): Promise<PGlite> {
    const orgId = organizationId || this.config.defaultOrganizationId;
    const client = this.getClient(clientType);
    
    try {
      return await client.getDb(orgId);
    } catch (error) {
      console.error(`[DatabaseConfigManager] Failed to get connection for ${orgId}:`, error);
      
      // Fallback to simple client if optimized fails
      if (clientType === 'auto' && this.clients.has('simple')) {
        console.log('[DatabaseConfigManager] Falling back to simple client');
        const simpleClient = this.clients.get('simple')!;
        return await simpleClient.getDb(orgId);
      }
      
      throw error;
    }
  }

  /**
   * Execute query with optimal client and error handling
   */
  public async executeQuery(
    sql: string, 
    params: unknown[] = [], 
    organizationId: string | null = null, 
    options: QueryOptions = {}
  ): Promise<QueryResult> {
    const startTime = Date.now();
    const orgId = organizationId || this.config.defaultOrganizationId;
    const client = this.getClient(options.clientType || 'auto');
    
    try {
      let result: QueryResult;
      
      if (client.runQuery) {
        const queryResult = await client.runQuery(orgId, sql, params);
        result = {
          rows: queryResult.rows,
          rowCount: queryResult.rowCount ?? 0,
          command: queryResult.command ?? 'UNKNOWN',
          fields: queryResult.fields
        };
      } else {
        // Fallback to direct connection
        const connection = await client.getDb(orgId);
        const pgResult = await connection.query(sql, params) as any;
        result = {
          rows: pgResult.rows as Record<string, unknown>[],
          rowCount: pgResult.rowCount ?? 0,
          command: pgResult.command ?? 'UNKNOWN',
          fields: pgResult.fields as QueryField[] ?? []
        };
      }
      
      const duration = Date.now() - startTime;
      
      if (this.config.enableQueryLogging) {
        console.log(`[DatabaseConfigManager] Query executed in ${duration}ms: ${sql.substring(0, 100)}...`);
      }
      
      if (this.config.enablePerformanceMonitoring && duration > 1000) {
        console.warn(`[DatabaseConfigManager] Slow query detected (${duration}ms): ${sql.substring(0, 100)}...`);
      }
      
      return result;
      
    } catch (error) {
      const duration = Date.now() - startTime;
      console.error(`[DatabaseConfigManager] Query failed after ${duration}ms:`, (error as Error).message);
      throw error;
    }
  }

  /**
   * Execute transaction with optimal client
   */
  public async executeTransaction<T>(
    callback: TransactionCallback, 
    organizationId: string | null = null, 
    options: TransactionOptions = {}
  ): Promise<T> {
    const orgId = organizationId || this.config.defaultOrganizationId;
    const client = this.getClient(options.clientType || 'auto');
    
    // Use optimized transaction if available
    if (client.transaction) {
      return await client.transaction(orgId, callback, options.maxRetries || 3) as T;
    }
    
    // Fallback to basic transaction
    const connection = await this.getConnection(orgId, options.clientType);
    
    try {
      await connection.query('BEGIN');
      const result = await callback(connection);
      await connection.query('COMMIT');
      return result as T;
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    }
  }

  /**
   * Get comprehensive database status and performance metrics
   */
  public async getDatabaseStatus(): Promise<DatabaseStatus> {
    const status: DatabaseStatus = {
      configuration: this.config,
      clients: {
        available: Array.from(this.clients.keys()),
        default: this.defaultClient ? 'optimized' : 'simple'
      },
      tenants: [],
      performance: {},
      errors: []
    };
    
    try {
      // Get tenant information
      for (const [clientType, client] of this.clients) {
        try {
          const tenants = client.listTenants();
          status.tenants = [...new Set([...status.tenants, ...tenants])];
          
          // Get performance stats if available
          if (client.getPerformanceStats) {
            for (const tenant of tenants) {
              try {
                const perfStats = await client.getPerformanceStats(tenant);
                if (perfStats) {
                  status.performance[`${clientType}_${tenant}`] = perfStats;
                }
              } catch (error) {
                status.errors.push(`Performance stats failed for ${clientType}/${tenant}: ${(error as Error).message}`);
              }
            }
          }
        } catch (error) {
          status.errors.push(`Client ${clientType} status check failed: ${(error as Error).message}`);
        }
      }
      
    } catch (error) {
      status.errors.push(`Status check failed: ${(error as Error).message}`);
    }
    
    return status;
  }

  /**
   * Optimize database performance across all tenants
   */
  public async optimizePerformance(): Promise<OptimizationResult> {
    const results: OptimizationResult = {
      analyzed: [],
      optimized: [],
      errors: []
    };
    
    try {
      if (!this.defaultClient) {
        throw new Error('No default client available');
      }
      
      const tenants = this.defaultClient.listTenants();
      
      for (const tenant of tenants) {
        try {
          const connection = await this.getConnection(tenant);
          
          // Run ANALYZE for better query planning
          await connection.query('ANALYZE');
          results.analyzed.push(tenant);
          
          // Run VACUUM if supported
          try {
            await connection.query('VACUUM');
            results.optimized.push(tenant);
          } catch (vacuumError) {
            // VACUUM might not be supported in all configurations
            console.log(`VACUUM not supported for ${tenant}:`, (vacuumError as Error).message);
          }
          
        } catch (error) {
          results.errors.push(`Optimization failed for ${tenant}: ${(error as Error).message}`);
        }
      }
      
    } catch (error) {
      results.errors.push(`Performance optimization failed: ${(error as Error).message}`);
    }
    
    return results;
  }

  /**
   * Check migration status and trigger if needed
   */
  public async checkMigrationStatus(): Promise<MigrationStatus> {
    if (!this.config.autoMigration) {
      return { autoMigration: false, status: 'disabled' };
    }
    
    try {
      // Check if SQLite databases exist that need migration
      const sqliteDataDir = path.join(process.cwd(), 'data');
      const sqliteDatabases: string[] = [];
      
      if (fs.existsSync(sqliteDataDir)) {
        const files = fs.readdirSync(sqliteDataDir);
        for (const file of files) {
          if (file.endsWith('.db') && !file.includes('backup')) {
            sqliteDatabases.push(file);
          }
        }
      }
      
      // Check PGLite tenants
      const pgliteTenants = this.defaultClient?.listTenants() || [];
      
      return {
        autoMigration: true,
        sqliteDatabases: sqliteDatabases.length,
        pgliteTenants: pgliteTenants.length,
        migrationNeeded: sqliteDatabases.length > 0 && pgliteTenants.length === 0,
        status: 'ready'
      };
      
    } catch (error) {
      return {
        autoMigration: true,
        status: 'error',
        error: (error as Error).message
      };
    }
  }

  /**
   * Get configuration value with fallback
   */
  public getConfig<K extends keyof DatabaseConfig>(key: K, fallback?: DatabaseConfig[K]): DatabaseConfig[K] {
    const value = this.config[key];
    return value !== undefined ? value : (fallback as DatabaseConfig[K]);
  }

  /**
   * Update configuration at runtime
   */
  public updateConfig(updates: Partial<DatabaseConfig>): void {
    this.config = { ...this.config, ...updates };
    console.log('[DatabaseConfigManager] Configuration updated:', Object.keys(updates));
  }

  /**
   * Close all database connections and cleanup
   */
  public async shutdown(): Promise<void> {
    console.log('[DatabaseConfigManager] Shutting down database connections...');
    
    const shutdownPromises: Promise<void>[] = [];
    
    for (const [clientType, client] of this.clients) {
      try {
        shutdownPromises.push(client.closeAllConnections());
      } catch (error) {
        console.error(`Failed to shutdown ${clientType} client:`, error);
      }
    }
    
    await Promise.all(shutdownPromises);
    this.clients.clear();
    this.defaultClient = null;
    
    console.log('[DatabaseConfigManager] Shutdown completed');
  }
}

// Create singleton instance
export const databaseConfigManager = new DatabaseConfigManager();

// Export both the singleton and the class
export default databaseConfigManager;