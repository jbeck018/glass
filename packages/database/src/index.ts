/**
 * @mindstream/database - Database layer for MindStream Glass
 * 
 * Provides direct Supabase and SQLite database operations.
 * Uses Supabase's native client for type-safe queries and real-time subscriptions.
 */

// Export database implementations
export * from './sqlite';
export * from './supabase';

// Re-export types for convenience
export type {
  Database,
  User, NewUser, UserUpdate,
  Session, NewSession, SessionUpdate,
  Team, NewTeam, TeamUpdate,
  TeamMember, NewTeamMember, TeamMemberUpdate,
  SyncState, TeamRole, SessionType, UserStatus, TeamStatus,
} from '@mindstream/types';

// =============================================================================
// Database Types (Simplified without Kysely)
// =============================================================================

export interface DatabaseConfig {
  type: 'sqlite' | 'supabase';
  sqlite?: {
    path: string;
    options?: any;
  };
  supabase?: {
    url: string;
    anonKey: string;
    options?: any;
  };
}

export interface DatabaseConnection {
  type: 'sqlite' | 'supabase';
  client: any;
  
  // Basic operations that both SQLite and Supabase support
  query(sql: string, params?: any[]): Promise<any>;
  close(): Promise<void>;
  isHealthy(): Promise<boolean>;
  getStats(): Promise<{
    totalConnections: number;
    activeConnections: number;
    idleConnections: number;
  }>;
}

// =============================================================================
// Database Factory
// =============================================================================
import { createSQLiteConnection } from './sqlite';
import { createSupabaseConnection } from './supabase';

/**
 * Create a database connection based on configuration
 */
export async function createDatabaseConnection(config: DatabaseConfig): Promise<DatabaseConnection> {
  switch (config.type) {
    case 'sqlite':
      if (!config.sqlite) {
        throw new Error('SQLite configuration required when type is sqlite');
      }
      return createSQLiteConnection(config.sqlite);
    
    case 'supabase':
      if (!config.supabase) {
        throw new Error('Supabase configuration required when type is supabase');
      }
      return createSupabaseConnection(config.supabase);
    
    default:
      throw new Error(`Unsupported database type: ${(config as any).type}`);
  }
}

// =============================================================================
// Database Manager
// =============================================================================

export class DatabaseManager {
  private connections = new Map<string, DatabaseConnection>();
  private defaultConnection?: string;
  
  /**
   * Add a database connection
   */
  async addConnection(name: string, config: DatabaseConfig): Promise<void> {
    const connection = await createDatabaseConnection(config);
    this.connections.set(name, connection);
    
    if (!this.defaultConnection) {
      this.defaultConnection = name;
    }
  }
  
  /**
   * Get a database connection
   */
  getConnection(name?: string): DatabaseConnection {
    const connectionName = name || this.defaultConnection;
    if (!connectionName) {
      throw new Error('No database connections available');
    }
    
    const connection = this.connections.get(connectionName);
    if (!connection) {
      throw new Error(`Database connection '${connectionName}' not found`);
    }
    
    return connection;
  }
  
  /**
   * Set default connection
   */
  setDefaultConnection(name: string): void {
    if (!this.connections.has(name)) {
      throw new Error(`Database connection '${name}' not found`);
    }
    this.defaultConnection = name;
  }
  
  /**
   * Remove a database connection
   */
  async removeConnection(name: string): Promise<void> {
    const connection = this.connections.get(name);
    if (connection) {
      await connection.close();
      this.connections.delete(name);
      
      if (this.defaultConnection === name) {
        this.defaultConnection = this.connections.keys().next().value;
      }
    }
  }
  
  /**
   * Close all connections
   */
  async closeAll(): Promise<void> {
    await Promise.all(
      Array.from(this.connections.values()).map(conn => conn.close())
    );
    this.connections.clear();
    this.defaultConnection = undefined;
  }
  
  /**
   * Get all connection names
   */
  getConnectionNames(): string[] {
    return Array.from(this.connections.keys());
  }
  
  /**
   * Check health of all connections
   */
  async checkHealth(): Promise<Record<string, boolean>> {
    const results: Record<string, boolean> = {};
    
    await Promise.all(
      Array.from(this.connections.entries()).map(async ([name, connection]) => {
        try {
          results[name] = await connection.isHealthy();
        } catch (error) {
          results[name] = false;
        }
      })
    );
    
    return results;
  }
}

/**
 * Global database manager instance
 */
export const databaseManager = new DatabaseManager();

// =============================================================================
// Repository Factory
// =============================================================================

import type {
  UserRepository,
  SessionRepository,
  TeamRepository,
  TeamMemberRepository,
  CollaborationSessionRepository,
} from './kysely/types';

export interface RepositoryContainer {
  users: UserRepository;
  sessions: SessionRepository;
  teams: TeamRepository;
  teamMembers: TeamMemberRepository;
  collaborationSessions: CollaborationSessionRepository;
}

/**
 * Create repository container with database connection
 */
export function createRepositories(connection: DatabaseConnection): RepositoryContainer {
  // Implementation would create specific repository instances
  // This is a placeholder that would be implemented with actual repository classes
  throw new Error('Repository creation not yet implemented');
}

// =============================================================================
// Query Builder Helpers
// =============================================================================

import { sql } from 'kysely';
import type { DB, SelectQuery } from './kysely/types';

/**
 * Create a raw SQL query
 */
export function raw<T = unknown>(template: TemplateStringsArray, ...values: unknown[]) {
  return sql<T>`${template.join('?')}`;
}

/**
 * Create a conditional query helper
 */
export function when<T extends keyof import('./kysely/types').KyselyDatabase>(
  condition: boolean,
  then: (query: SelectQuery<T>) => SelectQuery<T>,
  otherwise?: (query: SelectQuery<T>) => SelectQuery<T>
) {
  return (query: SelectQuery<T>): SelectQuery<T> => {
    if (condition) {
      return then(query);
    } else if (otherwise) {
      return otherwise(query);
    }
    return query;
  };
}

/**
 * Create a search helper for full-text search
 */
export function search<T extends keyof import('./kysely/types').KyselyDatabase>(
  columns: (keyof import('./kysely/types').KyselyDatabase[T])[],
  term: string
) {
  return (query: SelectQuery<T>): SelectQuery<T> => {
    if (!term.trim()) return query;
    
    const searchTerm = `%${term.toLowerCase()}%`;
    let whereClause = query.where(columns[0] as any, 'like', searchTerm);
    
    for (let i = 1; i < columns.length; i++) {
      whereClause = whereClause.where((eb) => 
        eb.or([
          eb(columns[0] as any, 'like', searchTerm),
          eb(columns[i] as any, 'like', searchTerm)
        ])
      );
    }
    
    return whereClause;
  };
}

/**
 * Create a date range filter
 */
export function dateRange<T extends keyof import('./kysely/types').KyselyDatabase>(
  column: keyof import('./kysely/types').KyselyDatabase[T],
  start?: Date | number,
  end?: Date | number
) {
  return (query: SelectQuery<T>): SelectQuery<T> => {
    let result = query;
    
    if (start) {
      const timestamp = start instanceof Date ? start.getTime() : start;
      result = result.where(column as any, '>=', timestamp);
    }
    
    if (end) {
      const timestamp = end instanceof Date ? end.getTime() : end;
      result = result.where(column as any, '<=', timestamp);
    }
    
    return result;
  };
}

/**
 * Create an in-list filter
 */
export function inList<T extends keyof import('./kysely/types').KyselyDatabase>(
  column: keyof import('./kysely/types').KyselyDatabase[T],
  values: unknown[]
) {
  return (query: SelectQuery<T>): SelectQuery<T> => {
    if (values.length === 0) return query;
    return query.where(column as any, 'in', values);
  };
}

// =============================================================================
// Migration Utilities
// =============================================================================

import type { Migration, MigrationRunner } from './kysely/types';

/**
 * Create a simple migration
 */
export function createMigration(
  name: string,
  up: (db: DB) => Promise<void>,
  down?: (db: DB) => Promise<void>
): Migration {
  return { name, up, down };
}

/**
 * Create a table creation migration
 */
export function createTableMigration<T extends keyof import('./kysely/types').KyselyDatabase>(
  tableName: T,
  defineTable: (table: any) => void
): Migration {
  return createMigration(
    `create_${String(tableName)}_table`,
    async (db) => {
      await db.schema.createTable(tableName as string).execute();
    },
    async (db) => {
      await db.schema.dropTable(tableName as string).execute();
    }
  );
}

// =============================================================================
// Performance Monitoring
// =============================================================================

export interface QueryPerformanceMetrics {
  query: string;
  parameters: unknown[];
  executionTime: number;
  rowsAffected: number;
  timestamp: number;
}

export class QueryPerformanceMonitor {
  private metrics: QueryPerformanceMetrics[] = [];
  private maxMetrics = 1000;
  
  /**
   * Record query execution
   */
  recordQuery(metrics: QueryPerformanceMetrics): void {
    this.metrics.push(metrics);
    
    if (this.metrics.length > this.maxMetrics) {
      this.metrics.shift();
    }
  }
  
  /**
   * Get slow queries
   */
  getSlowQueries(thresholdMs: number = 1000): QueryPerformanceMetrics[] {
    return this.metrics.filter(m => m.executionTime > thresholdMs);
  }
  
  /**
   * Get average execution time
   */
  getAverageExecutionTime(): number {
    if (this.metrics.length === 0) return 0;
    
    const total = this.metrics.reduce((sum, m) => sum + m.executionTime, 0);
    return total / this.metrics.length;
  }
  
  /**
   * Get query statistics
   */
  getStatistics(): {
    totalQueries: number;
    averageExecutionTime: number;
    slowQueries: number;
    fastestQuery: number;
    slowestQuery: number;
  } {
    if (this.metrics.length === 0) {
      return {
        totalQueries: 0,
        averageExecutionTime: 0,
        slowQueries: 0,
        fastestQuery: 0,
        slowestQuery: 0,
      };
    }
    
    const executionTimes = this.metrics.map(m => m.executionTime);
    const slowQueries = this.getSlowQueries();
    
    return {
      totalQueries: this.metrics.length,
      averageExecutionTime: this.getAverageExecutionTime(),
      slowQueries: slowQueries.length,
      fastestQuery: Math.min(...executionTimes),
      slowestQuery: Math.max(...executionTimes),
    };
  }
  
  /**
   * Clear metrics
   */
  clear(): void {
    this.metrics = [];
  }
}

/**
 * Global query performance monitor
 */
export const queryMonitor = new QueryPerformanceMonitor();

// =============================================================================
// Error Handling
// =============================================================================

export class DatabaseError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly cause?: Error
  ) {
    super(message);
    this.name = 'DatabaseError';
  }
  
  static connectionFailed(cause: Error): DatabaseError {
    return new DatabaseError('Failed to connect to database', 'CONNECTION_FAILED', cause);
  }
  
  static queryFailed(query: string, cause: Error): DatabaseError {
    return new DatabaseError(`Query failed: ${query}`, 'QUERY_FAILED', cause);
  }
  
  static migrationFailed(migration: string, cause: Error): DatabaseError {
    return new DatabaseError(`Migration failed: ${migration}`, 'MIGRATION_FAILED', cause);
  }
  
  static transactionFailed(cause: Error): DatabaseError {
    return new DatabaseError('Transaction failed', 'TRANSACTION_FAILED', cause);
  }
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Check if an error is a database error
 */
export function isDatabaseError(error: unknown): error is DatabaseError {
  return error instanceof DatabaseError;
}

/**
 * Retry database operation with exponential backoff
 */
export async function retryDatabaseOperation<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;
      
      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError!;
}

/**
 * Create a connection health checker
 */
export function createHealthChecker(connection: DatabaseConnection) {
  return async (): Promise<{
    healthy: boolean;
    latency?: number;
    error?: string;
  }> => {
    const start = Date.now();
    
    try {
      const healthy = await connection.isHealthy();
      const latency = Date.now() - start;
      
      return { healthy, latency };
    } catch (error) {
      const latency = Date.now() - start;
      return {
        healthy: false,
        latency,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  };
}