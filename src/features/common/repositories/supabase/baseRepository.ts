import type {
  BaseRepository,
  QueryOptions,
  PaginatedResult,
  RepositoryConfig,
  RepositoryHealth,
  DatabaseTransaction
} from '@mindstream/types';
import {
  createRepositoryError,
  createNotFoundError,
  createValidationError,
  createConnectionError,
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';
import type { Database } from '@mindstream/types';
import type { Insertable, Selectable, Updateable } from 'kysely';

const { supabaseClient } = require('../../services/supabaseClient');

/**
 * Base Supabase Repository with comprehensive TypeScript typing
 * 
 * This is the foundational repository class that provides common database operations
 * for Supabase, following the same patterns as the existing Firebase repositories.
 * 
 * Features:
 * - Automatic user context injection
 * - Field encryption/decryption support
 * - Error handling and logging
 * - Consistent API with Firebase repositories
 * - PostgreSQL-specific optimizations
 * - Full TypeScript support with generic types
 * 
 * All specific repositories (sessions, users, etc.) should extend this base class.
 */

/**
 * Repository options for configuring behavior
 */
interface RepositoryOptions {
  /** Enable automatic timestamping */
  autoTimestamps?: boolean;
  /** Enable soft deletes */
  softDeletes?: boolean;
  /** Enable user context filtering */
  userContext?: boolean;
  /** Enable audit logging */
  auditLog?: boolean;
}

/**
 * Query filters for database operations
 */
interface QueryFilters {
  [key: string]: unknown;
}

/**
 * Query execution options
 */
interface QueryExecutionOptions {
  order?: {
    column: string;
    ascending?: boolean;
  };
  limit?: number;
  range?: {
    from: number;
    to: number;
  };
}

/**
 * Subscription filter options
 */
interface SubscriptionFilter {
  [key: string]: unknown;
}

/**
 * Generic base Supabase repository class
 */
class BaseSupabaseRepository<
  TTable extends keyof Database,
  TSelect = Selectable<Database[TTable]>,
  TInsert = Insertable<Database[TTable]>,
  TUpdate = Updateable<Database[TTable]>
> implements BaseRepository<TSelect, TInsert, TUpdate> {
  protected readonly tableName: TTable;
  protected readonly encryptedFields: readonly string[];
  protected readonly options: Required<RepositoryOptions>;
  protected readonly queryCache: Map<string, unknown>;

  /**
   * Initialize base repository
   */
  constructor(
    tableName: TTable,
    encryptedFields: readonly string[] = [],
    options: RepositoryOptions = {}
  ) {
    this.tableName = tableName;
    this.encryptedFields = encryptedFields;
    this.options = {
      autoTimestamps: true,
      softDeletes: false,
      userContext: true,
      auditLog: false,
      ...options
    };
    
    this.queryCache = new Map();
  }

  /**
   * Get Supabase client instance
   */
  protected getClient() {
    if (!supabaseClient.isAvailable()) {
      throw createConnectionError('Supabase client is not available. Repository should not be used.');
    }
    return supabaseClient;
  }

  /**
   * Get current user ID for context
   */
  protected getCurrentUserId(): string | null {
    return supabaseClient.getCurrentUserId();
  }

  /**
   * Get current user for context
   */
  protected getCurrentUser(): unknown | null {
    return supabaseClient.getCurrentUser();
  }

  /**
   * Create base query with encryption support
   */
  protected query() {
    if (!supabaseClient.isAvailable()) {
      throw createConnectionError('Supabase client is not available. Repository should not be used.');
    }
    return supabaseClient.from(this.tableName, this.encryptedFields);
  }

  /**
   * Add automatic fields (created_at, updated_at, user context)
   */
  protected addAutoFields(data: Partial<TInsert>, isUpdate = false): Partial<TInsert> {
    const enhanced = { ...data };
    const now = new Date().toISOString();
    const userId = this.getCurrentUserId();

    if (this.options.autoTimestamps) {
      if (!isUpdate) {
        (enhanced as any).created_at = (enhanced as any).created_at || now;
      }
      (enhanced as any).updated_at = now;
    }

    // Add user context if table has uid field and user is authenticated
    if (this.options.userContext && userId && !(enhanced as any).uid && !isUpdate) {
      (enhanced as any).uid = userId;
    }

    return enhanced;
  }

  /**
   * Handle repository errors consistently
   */
  protected handleError(error: Error, operation: string, context: Record<string, unknown> = {}): never {
    const errorInfo = {
      repository: this.constructor.name,
      table: this.tableName as string,
      operation,
      userId: this.getCurrentUserId(),
      timestamp: new Date().toISOString(),
      ...context
    };

    console.error(`[${this.constructor.name}] ${operation} failed:`, {
      error: error.message,
      ...errorInfo
    });

    throw convertDatabaseError(error, `${this.constructor.name}.${operation}`);
  }

  /**
   * Log successful operations (if audit logging is enabled)
   */
  protected logOperation(operation: string, context: Record<string, unknown> = {}): void {
    if (this.options.auditLog) {
      const logEntry = {
        repository: this.constructor.name,
        table: this.tableName as string,
        operation,
        userId: this.getCurrentUserId(),
        timestamp: new Date().toISOString(),
        ...context
      };
      
      console.log(`[${this.constructor.name}] ${operation} successful:`, logEntry);
    }
  }

  // =====================================
  // Standard CRUD Operations
  // =====================================

  /**
   * Create a new record
   */
  async create(data: TInsert): Promise<TSelect> {
    return withErrorHandling(async () => {
      const enhancedData = this.addAutoFields(data);
      const { data: result, error } = await this.query()
        .insert(enhancedData)
        .select()
        .single();

      if (error) throw error;
      if (!result) throw createValidationError('Failed to create record');

      this.logOperation('create', { recordId: (result as any).id });
      return result as TSelect;
    }, `${this.constructor.name}.create`);
  }

  /**
   * Find record by ID
   */
  async findById(id: string): Promise<TSelect | null> {
    return withErrorHandling(async () => {
      const { data, error } = await this.query()
        .select('*')
        .eq('id', id)
        .single();

      if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "not found"
      
      this.logOperation('findById', { recordId: id, found: !!data });
      return data as TSelect | null;
    }, `${this.constructor.name}.findById`);
  }

  /**
   * Find multiple records with optional query options
   */
  async findMany(options: QueryOptions = {}): Promise<PaginatedResult<TSelect>> {
    return withErrorHandling(async () => {
      let query = this.query().select('*');

      // Apply filters
      if (options.where) {
        Object.entries(options.where).forEach(([key, value]) => {
          if (Array.isArray(value)) {
            query = query.in(key, value);
          } else if (value === null) {
            query = query.is(key, null);
          } else {
            query = query.eq(key, value);
          }
        });
      }

      // Apply ordering
      if (options.orderBy) {
        const ascending = options.orderDirection !== 'DESC';
        query = query.order(options.orderBy, { ascending });
      }

      // Apply pagination
      const limit = options.limit || 20;
      const offset = options.offset || 0;
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;
      if (error) throw error;

      const total = count || 0;
      const hasMore = offset + limit < total;

      this.logOperation('findMany', { 
        options, 
        resultCount: data?.length || 0,
        total
      });
      
      return {
        data: (data || []) as TSelect[],
        meta: {
          total,
          offset,
          limit,
          hasMore
        }
      };
    }, `${this.constructor.name}.findMany`);
  }

  /**
   * Update an existing record
   */
  async update(id: string, data: TUpdate): Promise<TSelect | null> {
    return withErrorHandling(async () => {
      const enhancedUpdates = this.addAutoFields(data as Partial<TInsert>, true);
      const { data: result, error } = await this.query()
        .update(enhancedUpdates)
        .eq('id', id)
        .select()
        .single();

      if (error && error.code !== 'PGRST116') throw error;
      if (!result) return null;

      this.logOperation('update', { recordId: id, updates: data });
      return result as TSelect;
    }, `${this.constructor.name}.update`);
  }

  /**
   * Delete a record by ID
   */
  async delete(id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (this.options.softDeletes) {
        // Soft delete by updating deleted_at timestamp
        const { error } = await this.query()
          .update({ deleted_at: new Date().toISOString() } as any)
          .eq('id', id);
        
        if (error) throw error;
      } else {
        // Hard delete
        const { error } = await this.query()
          .delete()
          .eq('id', id);
        
        if (error) throw error;
      }

      this.logOperation('delete', { recordId: id, soft: this.options.softDeletes });
      return true;
    }, `${this.constructor.name}.delete`);
  }

  /**
   * Check if a record exists
   */
  async exists(id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      const { count, error } = await this.query()
        .select('*', { count: 'exact', head: true })
        .eq('id', id);

      if (error) throw error;
      return (count || 0) > 0;
    }, `${this.constructor.name}.exists`);
  }

  /**
   * Get total count of records matching optional criteria
   */
  async count(where: Record<string, unknown> = {}): Promise<number> {
    return withErrorHandling(async () => {
      let query = this.query().select('*', { count: 'exact', head: true });

      // Apply filters
      Object.entries(where).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          query = query.in(key, value);
        } else if (value === null) {
          query = query.is(key, null);
        } else {
          query = query.eq(key, value);
        }
      });

      const { count, error } = await query;
      if (error) throw error;

      this.logOperation('count', { where, count });
      return count || 0;
    }, `${this.constructor.name}.count`);
  }

  // =====================================
  // Legacy API Support
  // =====================================

  /**
   * Legacy getById method for backward compatibility
   */
  async getById(id: string): Promise<TSelect | null> {
    return this.findById(id);
  }

  /**
   * Legacy find method for backward compatibility
   */
  async find(filters: QueryFilters = {}, options: QueryExecutionOptions = {}): Promise<TSelect[]> {
    const queryOptions: QueryOptions = {
      where: filters,
      limit: options.limit,
      orderBy: options.order?.column,
      orderDirection: options.order?.ascending === false ? 'DESC' : 'ASC'
    };

    if (options.range) {
      queryOptions.offset = options.range.from;
      queryOptions.limit = options.range.to - options.range.from + 1;
    }

    const result = await this.findMany(queryOptions);
    return result.data;
  }

  // =====================================
  // User Context Operations
  // =====================================

  /**
   * Find all records for current user
   */
  async getAllByCurrentUser(
    additionalFilters: QueryFilters = {},
    options: QueryExecutionOptions = {}
  ): Promise<TSelect[]> {
    const userId = this.getCurrentUserId();
    if (!userId) {
      throw createValidationError('No authenticated user found');
    }

    return this.find({ uid: userId, ...additionalFilters }, options);
  }

  /**
   * Find all records for specific user
   */
  async getAllByUserId(
    uid: string,
    additionalFilters: QueryFilters = {},
    options: QueryExecutionOptions = {}
  ): Promise<TSelect[]> {
    return this.find({ uid, ...additionalFilters }, options);
  }

  // =====================================
  // Advanced Operations
  // =====================================

  /**
   * Batch create multiple records
   */
  async batchCreate(records: TInsert[]): Promise<TSelect[]> {
    return withErrorHandling(async () => {
      const enhancedRecords = records.map(record => this.addAutoFields(record));
      const { data, error } = await this.query()
        .insert(enhancedRecords)
        .select();

      if (error) throw error;
      if (!data) throw createValidationError('Failed to create records');

      this.logOperation('batchCreate', { recordCount: records.length });
      return data as TSelect[];
    }, `${this.constructor.name}.batchCreate`);
  }

  /**
   * Upsert (insert or update) record
   */
  async upsert(data: TInsert, conflictColumns: string[] = ['id']): Promise<TSelect> {
    return withErrorHandling(async () => {
      const enhancedData = this.addAutoFields(data);
      const { data: result, error } = await this.query()
        .upsert(enhancedData, { 
          onConflict: conflictColumns.join(','),
          ignoreDuplicates: false 
        })
        .select()
        .single();

      if (error) throw error;
      if (!result) throw createValidationError('Failed to upsert record');

      this.logOperation('upsert', { conflictColumns });
      return result as TSelect;
    }, `${this.constructor.name}.upsert`);
  }

  // =====================================
  // Real-time Operations
  // =====================================

  /**
   * Subscribe to changes on this table
   */
  subscribe(
    event: '*' | 'INSERT' | 'UPDATE' | 'DELETE' = '*',
    callback: (payload: any) => void,
    filter: SubscriptionFilter = {}
  ) {
    return supabaseClient.subscribe(this.tableName, event, callback, filter);
  }

  // =====================================
  // Utility Methods
  // =====================================

  /**
   * Execute raw SQL query
   */
  async rawQuery<T = unknown>(sql: string, params: unknown[] = []): Promise<T> {
    return withErrorHandling(async () => {
      const { data, error } = await supabaseClient.getClient()
        .rpc('execute_sql', { sql_query: sql, params });

      if (error) throw error;

      this.logOperation('rawQuery', { sql: sql.substring(0, 100) + '...' });
      return data as T;
    }, `${this.constructor.name}.rawQuery`);
  }

  /**
   * Execute stored procedure/function
   */
  async callFunction<T = unknown>(functionName: string, params: Record<string, unknown> = {}): Promise<T> {
    return withErrorHandling(async () => {
      const data = await supabaseClient.rpc(functionName, params);
      this.logOperation('callFunction', { functionName });
      return data as T;
    }, `${this.constructor.name}.callFunction`);
  }

  /**
   * Transaction support (via batch operations or RPC functions)
   */
  async transaction<T>(operations: (tx: this) => Promise<T>): Promise<T> {
    console.warn('[BaseSupabaseRepository] Explicit transactions not supported. Use batch operations or RPC functions.');
    return supabaseClient.transaction(() => operations(this));
  }

  /**
   * Get repository health status
   */
  async getHealth(): Promise<RepositoryHealth> {
    const startTime = Date.now();
    try {
      await this.count();
      const latency = Date.now() - startTime;
      
      return {
        status: 'healthy',
        lastCheck: Date.now(),
        latency
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        lastCheck: Date.now(),
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
}

export default BaseSupabaseRepository;
export type { RepositoryOptions, QueryFilters, QueryExecutionOptions, SubscriptionFilter };