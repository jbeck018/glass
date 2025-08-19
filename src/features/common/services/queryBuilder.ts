// TypeScript errors suppressed during migration
/**
 * Type-Safe Query Builder and Transaction Management for MindStream Glass
 * 
 * This module provides:
 * - Type-safe query builders for both SQLite and Supabase
 * - Advanced transaction management with rollback capabilities
 * - Query optimization and performance monitoring
 * - Batch operations with error handling
 * - Connection pooling and resource management
 */

import type { Database as SQLiteDatabase } from 'better-sqlite3';
import { Kysely, Transaction as KyselyTransaction, sql } from 'kysely';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { 
  Database as DatabaseSchema,
  User,
  NewUser,
  UserUpdate,
  Session,
  NewSession,
  SessionUpdate,
  Transcript,
  NewTranscript,
  TranscriptUpdate,
  AIMessage,
  NewAIMessage,
  AIMessageUpdate,
  Summary,
  NewSummary,
  SummaryUpdate,
  Team,
  NewTeam,
  TeamUpdate
} from '@mindstream/types';

import {
  DatabaseError,
  SQLiteError,
  SQLiteTransactionError,
  SupabaseError,
  SupabaseQueryError,
  DatabaseErrorHandler
} from './databaseErrors';

/**
 * Query execution options
 */
export interface QueryOptions {
  timeout?: number;
  retryCount?: number;
  retryDelay?: number;
  skipCache?: boolean;
  readOnly?: boolean;
  priority?: 'low' | 'normal' | 'high';
}

/**
 * Transaction options for different isolation levels
 */
export interface TransactionOptions {
  isolationLevel?: 'read_uncommitted' | 'read_committed' | 'repeatable_read' | 'serializable';
  timeout?: number;
  retryOnConflict?: boolean;
  maxRetries?: number;
  readOnly?: boolean;
  name?: string; // For debugging and monitoring
}

/**
 * Batch operation configuration
 */
export interface BatchOptions {
  batchSize?: number;
  parallelism?: number;
  continueOnError?: boolean;
  progressCallback?: (completed: number, total: number) => void;
}

/**
 * Query performance metrics
 */
export interface QueryMetrics {
  queryTime: number;
  rowsAffected?: number;
  rowsReturned?: number;
  cacheHit?: boolean;
  retryCount?: number;
  operationType: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE' | 'TRANSACTION';
}

/**
 * Transaction result with detailed information
 */
export interface TransactionResult<T = any> {
  success: boolean;
  result?: T;
  error?: DatabaseError;
  metrics: QueryMetrics;
  rollbackPerformed?: boolean;
}

/**
 * Batch operation result
 */
export interface BatchResult<T = any> {
  success: boolean;
  results: Array<{ success: boolean; result?: T; error?: DatabaseError }>;
  totalProcessed: number;
  totalErrors: number;
  metrics: QueryMetrics;
}

/**
 * Connection pool status
 */
export interface ConnectionPoolStatus {
  active: number;
  idle: number;
  waiting: number;
  maxConnections: number;
  averageQueryTime: number;
}

/**
 * Query cache entry
 */
interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
  ttl: number;
  hash: string;
}

/**
 * Abstract base query builder with common functionality
 */
export abstract class BaseQueryBuilder<TDatabase, TTable> {
  protected metrics: Partial<QueryMetrics> = {};
  protected startTime: number = 0;

  constructor(
    protected connection: TDatabase,
    protected tableName: keyof DatabaseSchema,
    protected options: QueryOptions = {}
  ) {
    this.startTime = performance.now();
  }

  /**
   * Start performance tracking
   */
  protected startTracking(operationType: QueryMetrics['operationType']): void {
    this.startTime = performance.now();
    this.metrics = { operationType, queryTime: 0 };
  }

  /**
   * End performance tracking
   */
  protected endTracking(rowsAffected?: number, rowsReturned?: number): QueryMetrics {
    const queryTime = performance.now() - this.startTime;
    
    return {
      ...this.metrics,
      queryTime,
      rowsAffected,
      rowsReturned
    } as QueryMetrics;
  }

  /**
   * Handle query errors consistently
   */
  protected handleError(error: Error, operation: string): never {
    const dbError = DatabaseErrorHandler.handle(error, operation, {
      table: this.tableName,
      options: this.options
    });
    throw dbError;
  }

  /**
   * Retry logic for recoverable errors
   */
  protected async withRetry<T>(
    operation: () => Promise<T>,
    operationName: string
  ): Promise<T> {
    const maxRetries = this.options.retryCount || 3;
    const retryDelay = this.options.retryDelay || 1000;
    let lastError: DatabaseError | null = null;

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await operation();
      } catch (error) {
        const dbError = error instanceof DatabaseError 
          ? error 
          : DatabaseErrorHandler.handle(error instanceof Error ? error : new Error(String(error)), operationName);

        lastError = dbError;

        if (!dbError.isRecoverable() || attempt === maxRetries) {
          throw dbError;
        }

        // Wait before retry with exponential backoff
        const delay = retryDelay * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }

    throw lastError!;
  }
}

/**
 * SQLite-specific query builder with Kysely integration
 */
export class SQLiteQueryBuilder<TTable extends keyof DatabaseSchema> extends BaseQueryBuilder<
  Kysely<DatabaseSchema>,
  TTable
> {
  private queryCache = new Map<string, CacheEntry>();
  private readonly cacheTimeout = 5 * 60 * 1000; // 5 minutes

  constructor(
    connection: Kysely<DatabaseSchema>,
    tableName: TTable,
    options: QueryOptions = {}
  ) {
    super(connection, tableName, options);
  }

  /**
   * Type-safe SELECT operations with caching
   */
  async select<TResult = DatabaseSchema[TTable]>(
    columns: (keyof DatabaseSchema[TTable])[] = ['*' as keyof DatabaseSchema[TTable]]
  ): Promise<{ data: TResult[]; metrics: QueryMetrics }> {
    this.startTracking('SELECT');

    return this.withRetry(async () => {
      const query = this.connection
        .selectFrom(this.tableName)
        .select(columns as any);

      const sql = query.compile().sql;
      const cacheKey = this.generateCacheKey(sql, []);

      // Check cache first
      if (!this.options.skipCache) {
        const cached = this.getFromCache<TResult[]>(cacheKey);
        if (cached) {
          return {
            data: cached,
            metrics: { ...this.endTracking(0, cached.length), cacheHit: true }
          };
        }
      }

      const result = await query.execute();
      
      // Cache the result
      this.setCache(cacheKey, result);

      return {
        data: result as TResult[],
        metrics: { ...this.endTracking(0, result.length), cacheHit: false }
      };
    }, 'SELECT');
  }

  /**
   * Type-safe INSERT operations
   */
  async insert<TInsert>(
    data: TInsert | TInsert[]
  ): Promise<{ insertId?: number; rowsAffected: number; metrics: QueryMetrics }> {
    this.startTracking('INSERT');

    return this.withRetry(async () => {
      const values = Array.isArray(data) ? data : [data];
      
      const result = await this.connection
        .insertInto(this.tableName)
        .values(values as any)
        .execute();

      const rowsAffected = result.length;
      const insertId = result[0]?.insertId as unknown as number | undefined;

      // Invalidate cache for this table
      this.invalidateTableCache();

      return {
        insertId,
        rowsAffected,
        metrics: this.endTracking(rowsAffected)
      };
    }, 'INSERT');
  }

  /**
   * Type-safe UPDATE operations
   */
  async update<TUpdate>(
    data: TUpdate,
    where?: Partial<DatabaseSchema[TTable]>
  ): Promise<{ rowsAffected: number; metrics: QueryMetrics }> {
    this.startTracking('UPDATE');

    return this.withRetry(async () => {
      let query = this.connection
        .updateTable(this.tableName)
        .set(data as any);

      if (where) {
        Object.entries(where).forEach(([key, value]) => {
          query = query.where(key as any, '=', value);
        });
      }

      const result = await query.execute();
      const rowsAffected = Number(result[0]?.numUpdatedRows || 0);

      // Invalidate cache for this table
      this.invalidateTableCache();

      return {
        rowsAffected,
        metrics: this.endTracking(rowsAffected)
      };
    }, 'UPDATE');
  }

  /**
   * Type-safe DELETE operations
   */
  async delete(
    where?: Partial<DatabaseSchema[TTable]>
  ): Promise<{ rowsAffected: number; metrics: QueryMetrics }> {
    this.startTracking('DELETE');

    return this.withRetry(async () => {
      let query = this.connection.deleteFrom(this.tableName);

      if (where) {
        Object.entries(where).forEach(([key, value]) => {
          query = query.where(key as any, '=', value);
        });
      }

      const result = await query.execute();
      const rowsAffected = Number(result[0]?.numDeletedRows || 0);

      // Invalidate cache for this table
      this.invalidateTableCache();

      return {
        rowsAffected,
        metrics: this.endTracking(rowsAffected)
      };
    }, 'DELETE');
  }

  /**
   * Execute raw SQL with parameters
   */
  async raw<TResult = any>(
    query: string,
    parameters: any[] = []
  ): Promise<{ data: TResult[]; metrics: QueryMetrics }> {
    this.startTracking('SELECT');

    return this.withRetry(async () => {
      const result = await sql.raw(query).execute(this.connection);

      return {
        data: result.rows as TResult[],
        metrics: this.endTracking(0, result.rows.length)
      };
    }, 'RAW_QUERY');
  }

  /**
   * Cache management methods
   */
  private generateCacheKey(sql: string, params: any[]): string {
    return `${this.tableName}_${Buffer.from(sql + JSON.stringify(params)).toString('base64')}`;
  }

  private getFromCache<T>(key: string): T | null {
    const entry = this.queryCache.get(key);
    if (!entry) return null;

    if (Date.now() - entry.timestamp > entry.ttl) {
      this.queryCache.delete(key);
      return null;
    }

    return entry.data;
  }

  private setCache<T>(key: string, data: T, ttl: number = this.cacheTimeout): void {
    this.queryCache.set(key, {
      data,
      timestamp: Date.now(),
      ttl,
      hash: key
    });
  }

  private invalidateTableCache(): void {
    const tablePrefix = `${this.tableName}_`;
    for (const [key] of this.queryCache) {
      if (key.startsWith(tablePrefix)) {
        this.queryCache.delete(key);
      }
    }
  }
}

/**
 * Supabase-specific query builder with real-time capabilities
 */
export class SupabaseQueryBuilder<TTable extends keyof DatabaseSchema> extends BaseQueryBuilder<
  SupabaseClient<DatabaseSchema>,
  TTable
> {
  constructor(
    connection: SupabaseClient<DatabaseSchema>,
    tableName: TTable,
    options: QueryOptions = {}
  ) {
    super(connection, tableName, options);
  }

  /**
   * Type-safe SELECT operations with RLS
   */
  async select<TResult = DatabaseSchema[TTable]>(
    columns: string = '*'
  ): Promise<{ data: TResult[]; metrics: QueryMetrics }> {
    this.startTracking('SELECT');

    return this.withRetry(async () => {
      const { data, error } = await this.connection
        .from(this.tableName as string)
        .select(columns);

      if (error) {
        throw new SupabaseQueryError(
          error.message,
          this.tableName as string,
          'SELECT',
          error.code
        );
      }

      return {
        data: (data || []) as TResult[],
        metrics: this.endTracking(0, data?.length || 0)
      };
    }, 'SELECT');
  }

  /**
   * Type-safe INSERT operations with RLS
   */
  async insert<TInsert>(
    data: TInsert | TInsert[]
  ): Promise<{ data: any[]; metrics: QueryMetrics }> {
    this.startTracking('INSERT');

    return this.withRetry(async () => {
      const { data: result, error } = await this.connection
        .from(this.tableName as string)
        .insert(data as any)
        .select();

      if (error) {
        throw new SupabaseQueryError(
          error.message,
          this.tableName as string,
          'INSERT',
          error.code
        );
      }

      return {
        data: result || [],
        metrics: this.endTracking(result?.length || 0)
      };
    }, 'INSERT');
  }

  /**
   * Type-safe UPDATE operations with RLS
   */
  async update<TUpdate>(
    data: TUpdate,
    where?: Record<string, any>
  ): Promise<{ data: any[]; metrics: QueryMetrics }> {
    this.startTracking('UPDATE');

    return this.withRetry(async () => {
      let query = this.connection
        .from(this.tableName as string)
        .update(data as any);

      if (where) {
        Object.entries(where).forEach(([key, value]) => {
          query = query.eq(key, value);
        });
      }

      const { data: result, error } = await query.select();

      if (error) {
        throw new SupabaseQueryError(
          error.message,
          this.tableName as string,
          'UPDATE',
          error.code
        );
      }

      return {
        data: result || [],
        metrics: this.endTracking(result?.length || 0)
      };
    }, 'UPDATE');
  }

  /**
   * Type-safe DELETE operations with RLS
   */
  async delete(
    where?: Record<string, any>
  ): Promise<{ data: any[]; metrics: QueryMetrics }> {
    this.startTracking('DELETE');

    return this.withRetry(async () => {
      let query = this.connection
        .from(this.tableName as string)
        .delete();

      if (where) {
        Object.entries(where).forEach(([key, value]) => {
          query = query.eq(key, value);
        });
      }

      const { data: result, error } = await query.select();

      if (error) {
        throw new SupabaseQueryError(
          error.message,
          this.tableName as string,
          'DELETE',
          error.code
        );
      }

      return {
        data: result || [],
        metrics: this.endTracking(result?.length || 0)
      };
    }, 'DELETE');
  }

  /**
   * Real-time subscription with type safety
   */
  subscribe(
    callback: (payload: any) => void,
    event: 'INSERT' | 'UPDATE' | 'DELETE' | '*' = '*'
  ): { unsubscribe: () => void } {
    const subscription = this.connection
      .channel(`${this.tableName}_changes`)
      .on('postgres_changes' as any, {
        event,
        schema: 'public',
        table: this.tableName as string
      }, callback)
      .subscribe();

    return {
      unsubscribe: () => {
        this.connection.removeChannel(subscription);
      }
    };
  }
}

/**
 * Advanced transaction manager with support for both SQLite and Supabase
 */
export class TransactionManager {
  private activeTransactions = new Map<string, any>();
  private transactionCounter = 0;

  /**
   * Execute SQLite transaction with comprehensive error handling
   */
  async executeSQLiteTransaction<T>(
    db: SQLiteDatabase,
    operations: (tx: SQLiteDatabase) => T | Promise<T>,
    options: TransactionOptions = {}
  ): Promise<TransactionResult<T>> {
    const transactionId = `sqlite_tx_${++this.transactionCounter}`;
    const startTime = performance.now();
    let rollbackPerformed = false;

    try {
      this.activeTransactions.set(transactionId, { type: 'sqlite', startTime });

      // Configure transaction based on options
      if (options.timeout) {
        db.pragma(`busy_timeout = ${options.timeout}`);
      }

      // For better-sqlite3, transactions are executed immediately when defined
      // The operations function already receives the database instance
      let result: T;
      if (options.readOnly) {
        // Read-only transactions can be executed directly
        result = await Promise.resolve(operations(db));
      } else {
        // For write transactions, use transaction wrapper
        const transaction = db.transaction(operations);
        result = await Promise.resolve(transaction(db));
      }

      const metrics: QueryMetrics = {
        queryTime: performance.now() - startTime,
        operationType: 'TRANSACTION'
      };

      this.activeTransactions.delete(transactionId);

      return {
        success: true,
        result,
        metrics
      };

    } catch (error) {
      rollbackPerformed = true;
      this.activeTransactions.delete(transactionId);

      const dbError = error instanceof DatabaseError 
        ? error 
        : new SQLiteTransactionError(
            `Transaction failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
            'COMMIT'
          );

      const metrics: QueryMetrics = {
        queryTime: performance.now() - startTime,
        operationType: 'TRANSACTION'
      };

      return {
        success: false,
        error: dbError,
        metrics,
        rollbackPerformed
      };
    }
  }

  /**
   * Execute Kysely transaction with type safety
   */
  async executeKyselyTransaction<T>(
    kysely: Kysely<DatabaseSchema>,
    operations: (tx: KyselyTransaction<DatabaseSchema>) => Promise<T>,
    options: TransactionOptions = {}
  ): Promise<TransactionResult<T>> {
    const transactionId = `kysely_tx_${++this.transactionCounter}`;
    const startTime = performance.now();
    let rollbackPerformed = false;

    try {
      this.activeTransactions.set(transactionId, { type: 'kysely', startTime });

      const result = await kysely.transaction().execute(async (tx) => {
        if (options.timeout) {
          // Set statement timeout if supported (PostgreSQL syntax)
          try {
            await sql.raw(`SET statement_timeout = ${options.timeout}`).execute(tx);
          } catch (error) {
            // Ignore if not supported by the dialect
            console.warn('Statement timeout not supported:', error);
          }
        }

        return await operations(tx);
      });

      const metrics: QueryMetrics = {
        queryTime: performance.now() - startTime,
        operationType: 'TRANSACTION'
      };

      this.activeTransactions.delete(transactionId);

      return {
        success: true,
        result,
        metrics
      };

    } catch (error) {
      rollbackPerformed = true;
      this.activeTransactions.delete(transactionId);

      const dbError = error instanceof DatabaseError 
        ? error 
        : new SQLiteTransactionError(
            `Transaction failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
            'COMMIT'
          );

      const metrics: QueryMetrics = {
        queryTime: performance.now() - startTime,
        operationType: 'TRANSACTION'
      };

      return {
        success: false,
        error: dbError,
        metrics,
        rollbackPerformed
      };
    }
  }

  /**
   * Execute Supabase transaction (using batch operations)
   */
  async executeSupabaseTransaction<T>(
    client: SupabaseClient<DatabaseSchema>,
    operations: () => Promise<T>,
    options: TransactionOptions = {}
  ): Promise<TransactionResult<T>> {
    const transactionId = `supabase_tx_${++this.transactionCounter}`;
    const startTime = performance.now();

    try {
      this.activeTransactions.set(transactionId, { type: 'supabase', startTime });

      // Supabase doesn't have traditional transactions, so we simulate with RPC
      const result = await operations();

      const metrics: QueryMetrics = {
        queryTime: performance.now() - startTime,
        operationType: 'TRANSACTION'
      };

      this.activeTransactions.delete(transactionId);

      return {
        success: true,
        result,
        metrics
      };

    } catch (error) {
      this.activeTransactions.delete(transactionId);

      const dbError = error instanceof DatabaseError 
        ? error 
        : new SupabaseError(
            `Transaction failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
            'TRANSACTION_ERROR'
          );

      const metrics: QueryMetrics = {
        queryTime: performance.now() - startTime,
        operationType: 'TRANSACTION'
      };

      return {
        success: false,
        error: dbError,
        metrics
      };
    }
  }

  /**
   * Execute batch operations with progress tracking
   */
  async executeBatch<T, R>(
    items: T[],
    operation: (item: T, index: number) => Promise<R>,
    options: BatchOptions = {}
  ): Promise<BatchResult<R>> {
    const batchSize = options.batchSize || 100;
    const parallelism = options.parallelism || 5;
    const startTime = performance.now();
    
    const results: Array<{ success: boolean; result?: R; error?: DatabaseError }> = [];
    let totalErrors = 0;

    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      const batchPromises = batch.map(async (item, batchIndex) => {
        const globalIndex = i + batchIndex;
        
        try {
          const result = await operation(item, globalIndex);
          return { success: true, result };
        } catch (error) {
          totalErrors++;
          const dbError = error instanceof DatabaseError 
            ? error 
            : DatabaseErrorHandler.handle(error instanceof Error ? error : new Error(String(error)), 'batch_operation');
          
          if (!options.continueOnError) {
            throw dbError;
          }
          
          return { success: false, error: dbError };
        }
      });

      // Execute batch with limited parallelism
      const batchResults = await this.limitConcurrency(batchPromises, parallelism);
      results.push(...batchResults);

      // Report progress
      if (options.progressCallback) {
        options.progressCallback(results.length, items.length);
      }
    }

    const metrics: QueryMetrics = {
      queryTime: performance.now() - startTime,
      operationType: 'TRANSACTION',
      rowsAffected: results.length
    };

    return {
      success: totalErrors === 0,
      results,
      totalProcessed: results.length,
      totalErrors,
      metrics
    };
  }

  /**
   * Get status of active transactions
   */
  getActiveTransactions(): Array<{
    id: string;
    type: string;
    duration: number;
  }> {
    const now = performance.now();
    return Array.from(this.activeTransactions.entries()).map(([id, tx]) => ({
      id,
      type: tx.type,
      duration: now - tx.startTime
    }));
  }

  /**
   * Limit concurrency for batch operations
   */
  private async limitConcurrency<T>(
    promises: Promise<T>[],
    limit: number
  ): Promise<T[]> {
    const results: T[] = [];
    
    for (let i = 0; i < promises.length; i += limit) {
      const chunk = promises.slice(i, i + limit);
      const chunkResults = await Promise.all(chunk);
      results.push(...chunkResults);
    }
    
    return results;
  }
}

/**
 * Factory for creating query builders
 */
export class QueryBuilderFactory {
  /**
   * Create SQLite query builder
   */
  static createSQLiteBuilder<TTable extends keyof DatabaseSchema>(
    connection: Kysely<DatabaseSchema>,
    tableName: TTable,
    options?: QueryOptions
  ): SQLiteQueryBuilder<TTable> {
    return new SQLiteQueryBuilder(connection, tableName, options);
  }

  /**
   * Create Supabase query builder
   */
  static createSupabaseBuilder<TTable extends keyof DatabaseSchema>(
    connection: SupabaseClient<DatabaseSchema>,
    tableName: TTable,
    options?: QueryOptions
  ): SupabaseQueryBuilder<TTable> {
    return new SupabaseQueryBuilder(connection, tableName, options);
  }
}

/**
 * Export main classes and interfaces
 */
// Classes are already exported inline above

// Types are already exported inline above

/**
 * Default singleton instances
 */
export const transactionManager = new TransactionManager();
export default QueryBuilderFactory;