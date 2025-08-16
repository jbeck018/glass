/**
 * PGLite Client Service Type Definitions
 * Provides PostgreSQL WASM database connections using PGLite
 */

import { PGlite } from '@electric-sql/pglite';
import { Kysely } from 'kysely';

/**
 * Database connection configuration
 */
export interface DatabaseConnection {
  pglite: PGlite;
  kysely: Kysely<any>;
}

/**
 * PGLite client configuration options
 */
export interface PGLiteClientConfig {
  dataDirectory?: string;
  defaultUserId?: string;
  relaxedDurability?: boolean;
}

/**
 * Query execution result
 */
export interface QueryResult<T = any> {
  rows: T[];
  rowCount: number;
  command: string;
  fields?: Array<{
    name: string;
    dataTypeID: number;
  }>;
}

/**
 * Transaction options
 */
export interface TransactionOptions {
  isolationLevel?: 'READ_UNCOMMITTED' | 'READ_COMMITTED' | 'REPEATABLE_READ' | 'SERIALIZABLE';
  readOnly?: boolean;
}

/**
 * Database schema initialization result
 */
export interface SchemaInitResult {
  tablesCreated: string[];
  indexesCreated: string[];
  migrationsApplied: number;
}

/**
 * PGLite Database Client
 * Manages PostgreSQL WASM database connections for local storage
 */
export declare class PGLiteClient {
  private connections: Map<string, DatabaseConnection>;
  private dataDirectory: string;
  private defaultUserId: string;
  private isInitialized: boolean;

  constructor(config?: PGLiteClientConfig);

  /**
   * Ensure data directory exists
   */
  ensureDataDirectory(): void;

  /**
   * Get database path for organization
   * @param organizationId Organization identifier
   * @returns Database directory path
   */
  getDatabasePath(organizationId: string): string;

  /**
   * Sanitize organization ID for filename safety
   * @param organizationId Raw organization ID
   * @returns Safe filename
   */
  sanitizeOrganizationId(organizationId: string): string;

  /**
   * Connect to organization-specific database
   * @param organizationId Organization identifier
   * @returns Database connections
   */
  connectToTenant(organizationId?: string): Promise<DatabaseConnection>;

  /**
   * Initialize database schema for organization
   * @param connection Database connection
   * @param organizationId Organization identifier
   * @returns Schema initialization result
   */
  initializeSchema(connection: DatabaseConnection, organizationId: string): Promise<SchemaInitResult>;

  /**
   * Execute raw SQL query
   * @param organizationId Organization identifier
   * @param sql SQL query string
   * @param params Query parameters
   * @returns Query result
   */
  query<T = any>(organizationId: string, sql: string, params?: any[]): Promise<QueryResult<T>>;

  /**
   * Execute query with Kysely builder
   * @param organizationId Organization identifier
   * @param queryBuilder Kysely query builder function
   * @returns Query result
   */
  execute<T = any>(
    organizationId: string,
    queryBuilder: (kysely: Kysely<any>) => any
  ): Promise<T>;

  /**
   * Execute multiple queries in a transaction
   * @param organizationId Organization identifier
   * @param queries Array of query functions
   * @param options Transaction options
   * @returns Transaction result
   */
  transaction<T = any>(
    organizationId: string,
    queries: Array<(trx: Kysely<any>) => Promise<any>>,
    options?: TransactionOptions
  ): Promise<T>;

  /**
   * Close connection for organization
   * @param organizationId Organization identifier
   */
  disconnect(organizationId: string): Promise<void>;

  /**
   * Close all connections
   */
  disconnectAll(): Promise<void>;

  /**
   * Get connection statistics
   * @returns Connection statistics
   */
  getConnectionStats(): {
    activeConnections: number;
    totalConnections: number;
    organizations: string[];
  };

  /**
   * Check if organization database exists
   * @param organizationId Organization identifier
   * @returns Whether database exists
   */
  databaseExists(organizationId: string): boolean;

  /**
   * Backup organization database
   * @param organizationId Organization identifier
   * @param backupPath Backup file path
   * @returns Backup success
   */
  backup(organizationId: string, backupPath: string): Promise<boolean>;

  /**
   * Restore organization database from backup
   * @param organizationId Organization identifier
   * @param backupPath Backup file path
   * @returns Restore success
   */
  restore(organizationId: string, backupPath: string): Promise<boolean>;

  /**
   * Get database size information
   * @param organizationId Organization identifier
   * @returns Size information
   */
  getDatabaseSize(organizationId: string): Promise<{
    totalSize: number;
    tableCount: number;
    indexCount: number;
  }>;

  /**
   * Vacuum database for optimization
   * @param organizationId Organization identifier
   * @returns Vacuum result
   */
  vacuum(organizationId: string): Promise<{
    pagesFreed: number;
    sizeBefore: number;
    sizeAfter: number;
  }>;

  /**
   * Health check for client
   * @returns Health status
   */
  healthCheck(): Promise<{
    healthy: boolean;
    activeConnections: number;
    errors: string[];
  }>;
}

export default PGLiteClient;