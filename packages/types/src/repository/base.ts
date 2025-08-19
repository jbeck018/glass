/**
 * Base Repository Types and Interfaces
 * 
 * This file defines the fundamental interfaces and types that all repositories
 * must implement to ensure consistent behavior across SQLite and Supabase implementations.
 */

// TypeScript errors suppressed during migration
import type { Database } from '../database/schema.js';

// =============================================================================
// Error Types
// =============================================================================

/**
 * Repository error types for standardized error handling
 */
export type RepositoryErrorType = 
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'CONSTRAINT_VIOLATION'
  | 'CONNECTION_ERROR'
  | 'PERMISSION_DENIED'
  | 'CONCURRENT_MODIFICATION'
  | 'UNKNOWN_ERROR';

/**
 * Repository error interface with consistent structure
 */
export interface RepositoryError extends Error {
  readonly type: RepositoryErrorType;
  readonly code?: string;
  readonly details?: Record<string, unknown>;
  readonly cause?: Error;
}

/**
 * Result type for operations that may fail
 */
export type RepositoryResult<T> = {
  success: true;
  data: T;
} | {
  success: false;
  error: RepositoryError;
};

/**
 * Repository operation result with change tracking
 */
export interface RepositoryOperationResult {
  success: boolean;
  data?: any;
  error?: any;
}

/**
 * Session-specific operation result with changes tracking
 */
export interface SessionOperationResult extends RepositoryOperationResult {
  changes: number;
}

// =============================================================================
// Base Interfaces
// =============================================================================

/**
 * Database transaction interface for type-safe transactions
 */
export interface DatabaseTransaction {
  readonly id: string;
  readonly isActive: boolean;
  commit(): Promise<void>;
  rollback(): Promise<void>;
}

/**
 * Query options for list operations
 */
export interface QueryOptions {
  readonly limit?: number;
  readonly offset?: number;
  readonly orderBy?: string;
  readonly orderDirection?: 'ASC' | 'DESC';
  readonly where?: Record<string, unknown>;
}

/**
 * Pagination metadata
 */
export interface PaginationMeta {
  readonly total: number;
  readonly offset: number;
  readonly limit: number;
  readonly hasMore: boolean;
}

/**
 * Paginated result type
 */
export interface PaginatedResult<T> {
  readonly data: ReadonlyArray<T>;
  readonly meta: PaginationMeta;
}

/**
 * Base repository interface that all repositories must implement
 */
export interface BaseRepository<T, TInsert, TUpdate> {
  /**
   * Find a single record by ID
   */
  findById(id: string): Promise<T | null>;
  
  /**
   * Find multiple records with optional query options
   */
  findMany(options?: QueryOptions): Promise<PaginatedResult<T>>;
  
  /**
   * Create a new record
   */
  create(data: TInsert): Promise<T>;
  
  /**
   * Update an existing record
   */
  update(id: string, data: TUpdate): Promise<T | null>;
  
  /**
   * Delete a record by ID
   */
  delete(id: string): Promise<boolean>;
  
  /**
   * Check if a record exists
   */
  exists(id: string): Promise<boolean>;
  
  /**
   * Get total count of records matching optional criteria
   */
  count(where?: Record<string, unknown>): Promise<number>;
}

/**
 * Repository with user context for multi-tenant operations
 */
export interface UserContextRepository<T, TInsert, TUpdate> extends BaseRepository<T, TInsert, TUpdate> {
  /**
   * Find records for a specific user
   */
  findByUserId(userId: string, options?: QueryOptions): Promise<PaginatedResult<T>>;
  
  /**
   * Create a record for a specific user
   */
  createForUser(userId: string, data: Omit<TInsert, 'uid'>): Promise<T>;
  
  /**
   * Update a user's record
   */
  updateForUser(userId: string, id: string, data: TUpdate): Promise<T | null>;
  
  /**
   * Delete a user's record
   */
  deleteForUser(userId: string, id: string): Promise<boolean>;
}

/**
 * Repository with team context for team-based operations
 */
export interface TeamContextRepository<T, TInsert, TUpdate> extends BaseRepository<T, TInsert, TUpdate> {
  /**
   * Find records for a specific team
   */
  findByTeamId(teamId: string, options?: QueryOptions): Promise<PaginatedResult<T>>;
  
  /**
   * Create a record for a specific team
   */
  createForTeam(teamId: string, data: Omit<TInsert, 'team_id'>): Promise<T>;
  
  /**
   * Update a team's record
   */
  updateForTeam(teamId: string, id: string, data: TUpdate): Promise<T | null>;
  
  /**
   * Delete a team's record
   */
  deleteForTeam(teamId: string, id: string): Promise<boolean>;
}

/**
 * Repository factory interface for switching between SQLite and Supabase
 */
export interface RepositoryFactory {
  /**
   * Get the current authentication state
   */
  isAuthenticated(): boolean;
  
  /**
   * Get the current user ID
   */
  getCurrentUserId(): string | null;
  
  /**
   * Get the current team context
   */
  getCurrentTeamId(): string | null;
}

// =============================================================================
// Sync State Management
// =============================================================================

/**
 * Sync operations for cloud synchronization
 */
export interface SyncableRepository<T> {
  /**
   * Mark records as dirty for sync
   */
  markDirty(ids: string[]): Promise<void>;
  
  /**
   * Get records that need syncing
   */
  getDirtyRecords(): Promise<T[]>;
  
  /**
   * Mark records as synced
   */
  markSynced(ids: string[]): Promise<void>;
  
  /**
   * Mark records as sync failed
   */
  markSyncFailed(ids: string[], error: string): Promise<void>;
}

// =============================================================================
// Utility Types
// =============================================================================

/**
 * Extract table name from database schema
 */
export type TableName = keyof Database;

/**
 * Extract table type from database schema
 */
export type TableType<T extends TableName> = Database[T];

/**
 * Helper type for creating repository types from database tables
 */
export type RepositoryType<T extends TableName> = {
  Table: TableType<T>;
  Select: import('kysely').Selectable<TableType<T>>;
  Insert: import('kysely').Insertable<TableType<T>>;
  Update: import('kysely').Updateable<TableType<T>>;
};

/**
 * Configuration for repository implementations
 */
export interface RepositoryConfig {
  readonly connectionString?: string;
  readonly timeout?: number;
  readonly retryAttempts?: number;
  readonly enableSync?: boolean;
  readonly enableCache?: boolean;
}

/**
 * Repository health status
 */
export interface RepositoryHealth {
  readonly status: 'healthy' | 'degraded' | 'unhealthy';
  readonly lastCheck: number;
  readonly latency?: number;
  readonly error?: string;
}

/**
 * Repository metrics for monitoring
 */
export interface RepositoryMetrics {
  readonly queriesExecuted: number;
  readonly averageQueryTime: number;
  readonly errorCount: number;
  readonly lastError?: RepositoryError;
}

/**
 * TrailBase client configuration
 */
export interface TrailBaseConfig {
  baseUrl?: string;
  apiKey?: string;
  timeout?: number;
  retries?: number;
}