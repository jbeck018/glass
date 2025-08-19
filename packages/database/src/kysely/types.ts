/**
 * Kysely Database Types for MindStream Glass
 * 
 * Provides Kysely-specific type definitions and query builder utilities
 * for type-safe database operations.
 */

import type { 
  Database as DatabaseSchema,
  User, NewUser, UserUpdate,
  Session, NewSession, SessionUpdate,
  Transcript, NewTranscript, TranscriptUpdate,
  AIMessage, NewAIMessage, AIMessageUpdate,
  Summary, NewSummary, SummaryUpdate,
  PromptPreset, NewPromptPreset, PromptPresetUpdate,
  OllamaModel, NewOllamaModel, OllamaModelUpdate,
  WhisperModel, NewWhisperModel, WhisperModelUpdate,
  ProviderSettings, NewProviderSettings, ProviderSettingsUpdate,
  Shortcut, NewShortcut, ShortcutUpdate,
  Permission, NewPermission, PermissionUpdate,
  Team, NewTeam, TeamUpdate,
  TeamMember, NewTeamMember, TeamMemberUpdate,
  TeamActivityLog, NewTeamActivityLog,
  CollaborationSession, NewCollaborationSession, CollaborationSessionUpdate,
  TeamFeatureFlag, NewTeamFeatureFlag, TeamFeatureFlagUpdate,
  PermissionTemplate, NewPermissionTemplate, PermissionTemplateUpdate,
  Integration, NewIntegration, IntegrationUpdate,
  IntegrationEvent, NewIntegrationEvent, IntegrationEventUpdate,
  IntegrationDataMapping, NewIntegrationDataMapping, IntegrationDataMappingUpdate,
  IntegrationAuditLog, NewIntegrationAuditLog,
  IntegrationRateLimit, NewIntegrationRateLimit, IntegrationRateLimitUpdate,
  AIProvider, NewAIProvider, AIProviderUpdate,
  ProviderUsageLog, NewProviderUsageLog, ProviderUsageLogUpdate,
  SchemaMigration, NewSchemaMigration,
  SyncState, TeamRole, SessionType, UserStatus, TeamStatus
} from '@mindstream/types';

import type {
  Kysely,
  Generated,
  Insertable,
  Selectable,
  Updateable,
  ColumnType,
  CompiledQuery,
  SelectQueryBuilder,
  InsertQueryBuilder,
  UpdateQueryBuilder,
  DeleteQueryBuilder,
  Transaction,
  KyselyConfig,
  Dialect,
  QueryResult,
  RawBuilder,
  ExpressionBuilder,
  OrderByExpression,
  SelectExpression,
  Compilable,
} from 'kysely';

// Re-export Kysely types for convenience
export type {
  Kysely,
  Generated,
  Insertable,
  Selectable,
  Updateable,
  ColumnType,
  CompiledQuery,
  SelectQueryBuilder,
  InsertQueryBuilder,
  UpdateQueryBuilder,
  DeleteQueryBuilder,
  Transaction,
  KyselyConfig,
  Dialect,
  QueryResult,
  RawBuilder,
  ExpressionBuilder,
  OrderByExpression,
  SelectExpression,
  Compilable,
};

// =============================================================================
// Database Interface for Kysely
// =============================================================================

/**
 * Main database interface for Kysely
 */
export interface KyselyDatabase extends DatabaseSchema {}

/**
 * Database instance type
 */
export type DB = Kysely<KyselyDatabase>;

/**
 * Transaction type
 */
export type DBTransaction = Transaction<KyselyDatabase>;

// =============================================================================
// Query Builder Type Helpers
// =============================================================================

/**
 * Select query builder for a specific table
 */
export type SelectQuery<T extends keyof KyselyDatabase> = SelectQueryBuilder<
  KyselyDatabase,
  T,
  KyselyDatabase[T]
>;

/**
 * Insert query builder for a specific table
 */
export type InsertQuery<T extends keyof KyselyDatabase> = InsertQueryBuilder<
  KyselyDatabase,
  T,
  KyselyDatabase[T]
>;

/**
 * Update query builder for a specific table
 */
export type UpdateQuery<T extends keyof KyselyDatabase> = UpdateQueryBuilder<
  KyselyDatabase,
  T,
  T,
  KyselyDatabase[T]
>;

/**
 * Delete query builder for a specific table
 */
export type DeleteQuery<T extends keyof KyselyDatabase> = DeleteQueryBuilder<
  KyselyDatabase,
  T,
  KyselyDatabase[T]
>;

// =============================================================================
// Pagination Types
// =============================================================================

/**
 * Pagination parameters
 */
export interface PaginationOptions {
  page?: number;
  limit?: number;
  offset?: number;
}

/**
 * Paginated result
 */
export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Sorting options
 */
export interface SortOptions<T extends keyof KyselyDatabase> {
  column: keyof KyselyDatabase[T];
  direction?: 'asc' | 'desc';
}

// =============================================================================
// Query Filter Types
// =============================================================================

/**
 * Base filter interface
 */
export interface BaseFilter {
  [key: string]: unknown;
}

/**
 * User filters
 */
export interface UserFilter extends BaseFilter {
  uid?: string;
  email?: string;
  team_id?: string;
  role?: TeamRole;
  status?: UserStatus;
  display_name?: string;
}

/**
 * Session filters
 */
export interface SessionFilter extends BaseFilter {
  id?: string;
  uid?: string;
  session_type?: SessionType;
  title?: string;
  started_after?: number;
  started_before?: number;
  sync_state?: SyncState;
}

/**
 * Team filters
 */
export interface TeamFilter extends BaseFilter {
  id?: string;
  name?: string;
  owner_id?: string;
  status?: TeamStatus;
  created_after?: number;
  created_before?: number;
}

/**
 * Team member filters
 */
export interface TeamMemberFilter extends BaseFilter {
  team_id?: string;
  user_id?: string;
  role?: TeamRole;
  status?: UserStatus;
  joined_after?: number;
  joined_before?: number;
}

/**
 * Collaboration session filters
 */
export interface CollaborationSessionFilter extends BaseFilter {
  id?: string;
  team_id?: string;
  session_id?: string;
  creator_id?: string;
  status?: string;
  started_after?: number;
  started_before?: number;
}

// =============================================================================
// Repository Pattern Types
// =============================================================================

/**
 * Base repository interface
 */
export interface BaseRepository<
  TEntity,
  TNew extends Partial<TEntity>,
  TUpdate extends Partial<TEntity>,
  TFilter extends BaseFilter = BaseFilter
> {
  /**
   * Find entity by primary key
   */
  findById(id: string): Promise<TEntity | null>;
  
  /**
   * Find entities by filter
   */
  find(filter?: TFilter, options?: PaginationOptions & { sort?: SortOptions<any> }): Promise<TEntity[]>;
  
  /**
   * Find entities with pagination
   */
  findPaginated(
    filter?: TFilter,
    options?: PaginationOptions & { sort?: SortOptions<any> }
  ): Promise<PaginatedResult<TEntity>>;
  
  /**
   * Find one entity by filter
   */
  findOne(filter: TFilter): Promise<TEntity | null>;
  
  /**
   * Create new entity
   */
  create(data: TNew): Promise<TEntity>;
  
  /**
   * Create multiple entities
   */
  createMany(data: TNew[]): Promise<TEntity[]>;
  
  /**
   * Update entity
   */
  update(id: string, data: TUpdate): Promise<TEntity>;
  
  /**
   * Update entities by filter
   */
  updateWhere(filter: TFilter, data: TUpdate): Promise<number>;
  
  /**
   * Delete entity
   */
  delete(id: string): Promise<void>;
  
  /**
   * Delete entities by filter
   */
  deleteWhere(filter: TFilter): Promise<number>;
  
  /**
   * Count entities
   */
  count(filter?: TFilter): Promise<number>;
  
  /**
   * Check if entity exists
   */
  exists(filter: TFilter): Promise<boolean>;
}

/**
 * Repository with transaction support
 */
export interface TransactionalRepository<
  TEntity,
  TNew extends Partial<TEntity>,
  TUpdate extends Partial<TEntity>,
  TFilter extends BaseFilter = BaseFilter
> extends BaseRepository<TEntity, TNew, TUpdate, TFilter> {
  /**
   * Execute operations in a transaction
   */
  transaction<T>(fn: (trx: DBTransaction) => Promise<T>): Promise<T>;
  
  /**
   * Create repository instance with transaction
   */
  withTransaction(trx: DBTransaction): BaseRepository<TEntity, TNew, TUpdate, TFilter>;
}

// =============================================================================
// Specific Repository Types
// =============================================================================

/**
 * User repository interface
 */
export interface UserRepository extends TransactionalRepository<User, NewUser, UserUpdate, UserFilter> {
  findByEmail(email: string): Promise<User | null>;
  findByTeamId(teamId: string): Promise<User[]>;
  updateLastActive(uid: string): Promise<void>;
  markAsMigrated(uid: string): Promise<void>;
}

/**
 * Session repository interface
 */
export interface SessionRepository extends TransactionalRepository<Session, NewSession, SessionUpdate, SessionFilter> {
  findByUserId(uid: string, options?: PaginationOptions): Promise<Session[]>;
  findActiveByUserId(uid: string): Promise<Session[]>;
  markAsEnded(id: string, endedAt?: number): Promise<void>;
  updateSyncState(id: string, syncState: SyncState): Promise<void>;
}

/**
 * Team repository interface
 */
export interface TeamRepository extends TransactionalRepository<Team, NewTeam, TeamUpdate, TeamFilter> {
  findByOwnerId(ownerId: string): Promise<Team[]>;
  findByMemberId(userId: string): Promise<Team[]>;
  updateSettings(id: string, settings: Record<string, unknown>): Promise<void>;
}

/**
 * Team member repository interface
 */
export interface TeamMemberRepository extends TransactionalRepository<TeamMember, NewTeamMember, TeamMemberUpdate, TeamMemberFilter> {
  findByTeamId(teamId: string): Promise<TeamMember[]>;
  findByUserId(userId: string): Promise<TeamMember[]>;
  findByTeamAndUser(teamId: string, userId: string): Promise<TeamMember | null>;
  updateRole(id: string, role: TeamRole): Promise<void>;
  updateLastActive(id: string, lastActiveAt?: number): Promise<void>;
}

/**
 * Collaboration session repository interface
 */
export interface CollaborationSessionRepository extends TransactionalRepository<
  CollaborationSession,
  NewCollaborationSession,
  CollaborationSessionUpdate,
  CollaborationSessionFilter
> {
  findActiveByTeamId(teamId: string): Promise<CollaborationSession[]>;
  findBySessionId(sessionId: string): Promise<CollaborationSession[]>;
  findByCreatorId(creatorId: string): Promise<CollaborationSession[]>;
  endSession(id: string, endedAt?: number): Promise<void>;
  updateLastActivity(id: string, lastActivityAt?: number): Promise<void>;
}

// =============================================================================
// Query Builder Utilities
// =============================================================================

/**
 * Apply filters to a query builder
 */
export type FilterApplier<T extends keyof KyselyDatabase, F extends BaseFilter> = (
  query: SelectQuery<T>,
  filter: F
) => SelectQuery<T>;

/**
 * Apply pagination to a query builder
 */
export function applyPagination<T extends keyof KyselyDatabase>(
  query: SelectQuery<T>,
  options?: PaginationOptions
): SelectQuery<T> {
  if (!options) return query;
  
  const { page = 1, limit = 20, offset } = options;
  
  if (offset !== undefined) {
    return query.offset(offset).limit(limit);
  }
  
  const calculatedOffset = (page - 1) * limit;
  return query.offset(calculatedOffset).limit(limit);
}

/**
 * Apply sorting to a query builder
 */
export function applySorting<T extends keyof KyselyDatabase>(
  query: SelectQuery<T>,
  sort?: SortOptions<T>
): SelectQuery<T> {
  if (!sort) return query;
  
  const { column, direction = 'asc' } = sort;
  return query.orderBy(column as any, direction);
}

/**
 * Create a paginated result
 */
export async function createPaginatedResult<T>(
  query: SelectQuery<any>,
  countQuery: SelectQuery<any>,
  options?: PaginationOptions
): Promise<PaginatedResult<T>> {
  const { page = 1, limit = 20 } = options || {};
  
  const [data, countResult] = await Promise.all([
    query.execute(),
    countQuery.execute()
  ]);
  
  const total = Number(countResult[0]?.count || 0);
  const totalPages = Math.ceil(total / limit);
  
  return {
    data: data as T[],
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    },
  };
}

// =============================================================================
// Database Connection Types
// =============================================================================

/**
 * Database connection configuration
 */
export interface DatabaseConfig {
  type: 'sqlite' | 'supabase';
  sqlite?: {
    filename: string;
    readonly?: boolean;
    timeout?: number;
    verbose?: boolean;
  };
  supabase?: {
    url: string;
    anonKey: string;
    serviceKey?: string;
  };
  pool?: {
    min?: number;
    max?: number;
    acquireTimeoutMillis?: number;
    createTimeoutMillis?: number;
    destroyTimeoutMillis?: number;
    idleTimeoutMillis?: number;
    reapIntervalMillis?: number;
    createRetryIntervalMillis?: number;
  };
}

/**
 * Database connection interface
 */
export interface DatabaseConnection {
  /**
   * Get the Kysely database instance
   */
  getDB(): DB;
  
  /**
   * Execute in transaction
   */
  transaction<T>(fn: (trx: DBTransaction) => Promise<T>): Promise<T>;
  
  /**
   * Close the connection
   */
  close(): Promise<void>;
  
  /**
   * Check if connection is healthy
   */
  isHealthy(): Promise<boolean>;
  
  /**
   * Get connection statistics
   */
  getStats(): Promise<{
    totalConnections: number;
    activeConnections: number;
    idleConnections: number;
  }>;
}

// =============================================================================
// Migration Types
// =============================================================================

/**
 * Migration interface
 */
export interface Migration {
  /**
   * Migration version/name
   */
  readonly name: string;
  
  /**
   * Apply the migration
   */
  up(db: DB): Promise<void>;
  
  /**
   * Rollback the migration
   */
  down?(db: DB): Promise<void>;
}

/**
 * Migration runner interface
 */
export interface MigrationRunner {
  /**
   * Run pending migrations
   */
  migrateToLatest(): Promise<void>;
  
  /**
   * Rollback last migration
   */
  rollbackLast(): Promise<void>;
  
  /**
   * Get migration status
   */
  getStatus(): Promise<{
    applied: string[];
    pending: string[];
  }>;
}

// =============================================================================
// Query Analysis Types
// =============================================================================

/**
 * Query execution plan
 */
export interface QueryPlan {
  query: string;
  parameters: unknown[];
  estimatedRows?: number;
  estimatedCost?: number;
  plan?: string;
}

/**
 * Query performance metrics
 */
export interface QueryMetrics {
  query: string;
  executionTime: number;
  rowsAffected: number;
  memoryUsage?: number;
  cacheHit?: boolean;
}

/**
 * Database performance analyzer
 */
export interface DatabaseAnalyzer {
  /**
   * Analyze query performance
   */
  analyzeQuery(query: CompiledQuery): Promise<QueryPlan>;
  
  /**
   * Get query metrics
   */
  getMetrics(): Promise<QueryMetrics[]>;
  
  /**
   * Clear metrics
   */
  clearMetrics(): Promise<void>;
  
  /**
   * Get slow queries
   */
  getSlowQueries(thresholdMs?: number): Promise<QueryMetrics[]>;
}

// =============================================================================
// Event System Types
// =============================================================================

/**
 * Database events
 */
export interface DatabaseEvents {
  'query:start': { query: string; parameters: unknown[] };
  'query:end': { query: string; parameters: unknown[]; duration: number };
  'query:error': { query: string; parameters: unknown[]; error: Error };
  'transaction:start': { id: string };
  'transaction:commit': { id: string; duration: number };
  'transaction:rollback': { id: string; error?: Error };
  'connection:created': { id: string };
  'connection:destroyed': { id: string };
  'migration:start': { name: string };
  'migration:end': { name: string; duration: number };
  'migration:error': { name: string; error: Error };
}

/**
 * Database event emitter
 */
export interface DatabaseEventEmitter {
  on<K extends keyof DatabaseEvents>(event: K, listener: (data: DatabaseEvents[K]) => void): void;
  off<K extends keyof DatabaseEvents>(event: K, listener: (data: DatabaseEvents[K]) => void): void;
  emit<K extends keyof DatabaseEvents>(event: K, data: DatabaseEvents[K]): void;
}

// =============================================================================
// Advanced Query Types
// =============================================================================

/**
 * Conditional query builder
 */
export type ConditionalQuery<T extends keyof KyselyDatabase> = (
  condition: boolean,
  query: SelectQuery<T>
) => SelectQuery<T>;

/**
 * Query fragment for reusable query parts
 */
export interface QueryFragment<T extends keyof KyselyDatabase> {
  apply(query: SelectQuery<T>): SelectQuery<T>;
}

/**
 * Aggregate query result
 */
export interface AggregateResult {
  count: number;
  sum?: number;
  avg?: number;
  min?: number | string | Date;
  max?: number | string | Date;
}

/**
 * Batch operation result
 */
export interface BatchResult {
  inserted: number;
  updated: number;
  deleted: number;
  errors: Array<{
    operation: 'insert' | 'update' | 'delete';
    data: unknown;
    error: Error;
  }>;
}