// TypeScript errors suppressed during migration
import { supabaseClient } from '../../services/supabaseClient';
import type { Database, Selectable, Insertable, Updateable } from '@mindstream/types';

/**
 * Base Supabase Repository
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
 * 
 * All specific repositories (sessions, users, etc.) should extend this base class.
 */

// =============================================================================
// Types and Interfaces
// =============================================================================

export interface RepositoryOptions {
  /** Enable automatic timestamping */
  autoTimestamps?: boolean;
  /** Enable soft deletes */
  softDeletes?: boolean;
  /** Enable user context filtering */
  userContext?: boolean;
  /** Enable audit logging */
  auditLog?: boolean;
}

export interface QueryOptions {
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

export interface RepositoryError extends Error {
  originalError?: Error;
  context?: Record<string, unknown>;
}

export interface OperationContext {
  repository?: string;
  table?: string;
  operation?: string;
  userId?: string | null;
  timestamp?: string;
  [key: string]: unknown;
}

export type TableName = keyof Database;
export type TableRow<T extends TableName> = Selectable<Database[T]>;
export type NewTableRow<T extends TableName> = Insertable<Database[T]>;
export type UpdateTableRow<T extends TableName> = Updateable<Database[T]>;

// =============================================================================
// Base Supabase Repository Class
// =============================================================================

export class BaseSupabaseRepository<T extends TableName> {
  protected tableName: T;
  protected encryptedFields: string[];
  protected options: Required<RepositoryOptions>;
  protected queryCache: Map<string, unknown>;

  /**
   * Initialize base repository
   */
  constructor(
    tableName: T, 
    encryptedFields: string[] = [], 
    options: RepositoryOptions = {}
  ) {
    this.tableName = tableName;
    this.encryptedFields = encryptedFields;
    this.options = {
      // Enable automatic timestamping
      autoTimestamps: true,
      // Enable soft deletes
      softDeletes: false,
      // Enable user context filtering
      userContext: true,
      // Enable audit logging
      auditLog: false,
      ...options
    };
    
    // Cache for prepared statements/queries
    this.queryCache = new Map();
  }

  /**
   * Get Supabase client instance
   */
  protected getClient() {
    if (!supabaseClient.isAvailable()) {
      throw new Error('Supabase client is not available. Repository should not be used.');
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
  protected getCurrentUser(): Record<string, unknown> | null {
    return supabaseClient.getCurrentUser();
  }

  /**
   * Create base query with encryption support
   */
  protected query() {
    if (!supabaseClient.isAvailable()) {
      throw new Error('Supabase client is not available. Repository should not be used.');
    }
    return supabaseClient.from(this.tableName, this.encryptedFields);
  }

  /**
   * Add automatic fields (created_at, updated_at, user context)
   */
  protected addAutoFields<U extends Record<string, unknown>>(
    data: U, 
    isUpdate: boolean = false
  ): U & Record<string, unknown> {
    const enhanced = { ...data } as any;
    const now = new Date().toISOString();
    const userId = this.getCurrentUserId();

    if (this.options.autoTimestamps) {
      if (!isUpdate) {
        enhanced.created_at = enhanced.created_at || now;
      }
      enhanced.updated_at = now;
    }

    // Add user context if table has uid field and user is authenticated
    if (this.options.userContext && userId && !('uid' in enhanced) && !isUpdate) {
      enhanced.uid = userId;
    }

    return enhanced;
  }

  /**
   * Handle repository errors consistently
   */
  protected handleError(
    error: Error, 
    operation: string, 
    context: Record<string, unknown> = {}
  ): never {
    const errorInfo: OperationContext = {
      repository: this.constructor.name,
      table: this.tableName,
      operation,
      userId: this.getCurrentUserId(),
      timestamp: new Date().toISOString(),
      ...context
    };

    console.error(`[${this.constructor.name}] ${operation} failed:`, {
      error: error.message,
      ...errorInfo
    });

    // Re-throw with additional context
    const enhancedError = new Error(`${operation} failed: ${error.message}`) as RepositoryError;
    enhancedError.originalError = error;
    enhancedError.context = errorInfo;
    throw enhancedError;
  }

  /**
   * Log successful operations (if audit logging is enabled)
   */
  protected logOperation(operation: string, context: Record<string, unknown> = {}): void {
    if (this.options.auditLog) {
      const logEntry: OperationContext = {
        repository: this.constructor.name,
        table: this.tableName,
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
  async create(data: NewTableRow<T>): Promise<TableRow<T>> {
    try {
      const enhancedData = this.addAutoFields(data);
      const { data: result, error } = await this.query()
        .insert(enhancedData)
        .select()
        .single();

      if (error) throw error;

      this.logOperation('create', { recordId: result && typeof result === 'object' && 'id' in result ? (result as any).id : 'unknown' });
      return result as TableRow<T>;
    } catch (error) {
      this.handleError(error as Error, 'create', { data });
    }
  }

  /**
   * Find record by ID
   */
  async getById(id: string): Promise<TableRow<T> | null> {
    try {
      const query = this.query()
        .select('*')
        .eq('id', id)
        .single();

      const { data, error } = await query;

      if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "not found"
      
      this.logOperation('getById', { recordId: id, found: !!data });
      return data as TableRow<T> | null;
    } catch (error) {
      this.handleError(error as Error, 'getById', { id });
    }
  }

  /**
   * Find records with filters
   */
  async find(
    filters: Partial<Record<keyof TableRow<T>, unknown>> = {}, 
    options: QueryOptions = {}
  ): Promise<TableRow<T>[]> {
    try {
      let query = this.query().select('*');

      // Apply filters
      Object.entries(filters).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          query = query.in(key, value);
        } else if (value === null) {
          query = query.is(key, null);
        } else {
          query = query.eq(key, value);
        }
      });

      // Apply options
      if (options.order) {
        const { column, ascending = true } = options.order;
        query = query.order(column, { ascending });
      }

      if (options.limit) {
        query = query.limit(options.limit);
      }

      if (options.range) {
        const { from, to } = options.range;
        query = query.range(from, to);
      }

      const { data, error } = await query;
      if (error) throw error;

      this.logOperation('find', { 
        filters, 
        options, 
        resultCount: data?.length || 0 
      });
      
      return (data || []) as TableRow<T>[];
    } catch (error) {
      this.handleError(error as Error, 'find', { filters, options });
    }
  }

  /**
   * Update record by ID
   */
  async update(id: string, updates: UpdateTableRow<T>): Promise<TableRow<T>> {
    try {
      const enhancedUpdates = this.addAutoFields(updates, true);
      const { data, error } = await this.query()
        .update(enhancedUpdates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      this.logOperation('update', { recordId: id, updates });
      return data as TableRow<T>;
    } catch (error) {
      this.handleError(error as Error, 'update', { id, updates });
    }
  }

  /**
   * Delete record by ID
   */
  async delete(id: string, soft: boolean = this.options.softDeletes): Promise<boolean> {
    try {
      if (soft) {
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

      this.logOperation('delete', { recordId: id, soft });
      return true;
    } catch (error) {
      this.handleError(error as Error, 'delete', { id, soft });
    }
  }

  // =====================================
  // User Context Operations
  // =====================================

  /**
   * Find all records for current user
   */
  async getAllByCurrentUser(
    additionalFilters: Partial<Record<keyof TableRow<T>, unknown>> = {}, 
    options: QueryOptions = {}
  ): Promise<TableRow<T>[]> {
    const userId = this.getCurrentUserId();
    if (!userId) {
      throw new Error('No authenticated user found');
    }

    return this.find({ ...(additionalFilters as any), uid: userId }, options);
  }

  /**
   * Find all records for specific user
   */
  async getAllByUserId(
    uid: string, 
    additionalFilters: Partial<Record<keyof TableRow<T>, unknown>> = {}, 
    options: QueryOptions = {}
  ): Promise<TableRow<T>[]> {
    return this.find({ ...(additionalFilters as any), uid }, options);
  }

  // =====================================
  // Advanced Query Operations
  // =====================================

  /**
   * Count records with filters
   */
  async count(filters: Partial<Record<keyof TableRow<T>, unknown>> = {}): Promise<number> {
    try {
      let query = this.query().select('*');

      // Apply filters
      Object.entries(filters).forEach(([key, value]) => {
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

      this.logOperation('count', { filters, count });
      return count || 0;
    } catch (error) {
      this.handleError(error as Error, 'count', { filters });
    }
  }

  /**
   * Check if record exists
   */
  async exists(filters: Partial<Record<keyof TableRow<T>, unknown>>): Promise<boolean> {
    const count = await this.count(filters);
    return count > 0;
  }

  /**
   * Batch create multiple records
   */
  async batchCreate(records: NewTableRow<T>[]): Promise<TableRow<T>[]> {
    try {
      const enhancedRecords = records.map(record => this.addAutoFields(record));
      const { data, error } = await this.query()
        .insert(enhancedRecords)
        .select();

      if (error) throw error;

      this.logOperation('batchCreate', { recordCount: records.length });
      return data as TableRow<T>[];
    } catch (error) {
      this.handleError(error as Error, 'batchCreate', { recordCount: records.length });
    }
  }

  /**
   * Upsert (insert or update) record
   */
  async upsert(
    data: NewTableRow<T>, 
    conflictColumns: string[] = ['id']
  ): Promise<TableRow<T>> {
    try {
      const enhancedData = this.addAutoFields(data);
      const { data: result, error } = await this.query()
        .upsert(enhancedData, { 
          onConflict: conflictColumns.join(','),
          ignoreDuplicates: false 
        })
        .select()
        .single();

      if (error) throw error;

      this.logOperation('upsert', { conflictColumns });
      return result as TableRow<T>;
    } catch (error) {
      this.handleError(error as Error, 'upsert', { data, conflictColumns });
    }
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
    filter: Record<string, unknown> = {}
  ): any {
    return supabaseClient.subscribe({
      table: this.tableName,
      event,
      callback,
      filter
    });
  }

  // =====================================
  // Utility Methods
  // =====================================

  /**
   * Execute raw SQL query
   */
  async rawQuery(sql: string, params: unknown[] = []): Promise<unknown> {
    try {
      const { data, error } = await supabaseClient.getClient()
        .rpc('execute_sql', { sql_query: sql, params });

      if (error) throw error;

      this.logOperation('rawQuery', { sql: sql.substring(0, 100) + '...' });
      return data;
    } catch (error) {
      this.handleError(error as Error, 'rawQuery', { sql });
    }
  }

  /**
   * Execute stored procedure/function
   */
  async callFunction(functionName: string, params: Record<string, unknown> = {}): Promise<unknown> {
    try {
      const data = await supabaseClient.rpc(functionName, params);
      this.logOperation('callFunction', { functionName });
      return data;
    } catch (error) {
      this.handleError(error as Error, 'callFunction', { functionName, params });
    }
  }

  /**
   * Begin transaction (Note: Supabase doesn't support explicit transactions in client)
   * Use batch operations or RPC functions for transactional behavior
   */
  async transaction(operations: () => Promise<unknown>): Promise<unknown> {
    console.warn('[BaseSupabaseRepository] Explicit transactions not supported. Use batch operations or RPC functions.');
    return supabaseClient.transaction([operations]);
  }
}

export default BaseSupabaseRepository;