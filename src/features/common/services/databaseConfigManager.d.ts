/**
 * Database Configuration Manager Type Definitions
 * Centralized configuration and client management for PGLite optimization
 */

/**
 * Database provider types
 */
export type DatabaseProvider = 'pglite' | 'sqlite' | 'supabase';

/**
 * Database client types
 */
export type DatabaseClientType = 'optimized' | 'simple' | 'default';

/**
 * Database configuration structure
 */
export interface DatabaseConfig {
  // Primary database provider
  provider: DatabaseProvider;
  
  // Use optimized client by default
  useOptimizedClient: boolean;
  
  // Fallback to SQLite if needed
  useSQLiteFallback: boolean;
  
  // Organization configuration
  defaultOrganizationId: string;
  
  // Performance settings
  enablePerformanceMonitoring: boolean;
  enableQueryLogging: boolean;
  
  // Migration settings
  autoMigration: boolean;
  migrationBatchSize: number;
  
  // Cache settings
  enableConnectionPooling: boolean;
  maxConnections: number;
  connectionTimeout: number;
  
  // Data directory settings
  dataDirectory: string;
  backupDirectory: string;
  
  // Feature flags
  enableWAL: boolean;
  enableForeignKeys: boolean;
  enableTriggers: boolean;
  
  // Sync settings
  enableCloudSync: boolean;
  syncInterval: number;
  
  // Debug settings
  enableDebugMode: boolean;
  verboseLogging: boolean;
}

/**
 * Client configuration options
 */
export interface ClientConfig {
  type: DatabaseClientType;
  config: Record<string, any>;
  priority: number;
  enabled: boolean;
}

/**
 * Performance metrics
 */
export interface PerformanceMetrics {
  queryCount: number;
  averageQueryTime: number;
  slowQueryCount: number;
  errorCount: number;
  connectionCount: number;
  cacheHitRate: number;
}

/**
 * Health check result
 */
export interface HealthStatus {
  healthy: boolean;
  provider: DatabaseProvider;
  clientType: DatabaseClientType;
  activeConnections: number;
  errors: string[];
  warnings: string[];
  uptime: number;
}

/**
 * Migration status
 */
export interface MigrationInfo {
  needed: boolean;
  pending: number;
  completed: number;
  failed: number;
  lastRun: number;
}

/**
 * Database Configuration Manager
 * Manages database client selection and configuration for optimal performance
 */
export declare class DatabaseConfigManager {
  private clients: Map<string, any>;
  private defaultClient: any;
  private config: DatabaseConfig;

  constructor();

  /**
   * Load database configuration from environment and defaults
   * @returns Database configuration
   */
  loadConfiguration(): DatabaseConfig;

  /**
   * Initialize database clients based on configuration
   */
  initializeClients(): void;

  /**
   * Get optimal database client for organization
   * @param organizationId Organization identifier
   * @param options Client selection options
   * @returns Database client instance
   */
  getClient(organizationId?: string, options?: {
    preferredType?: DatabaseClientType;
    fallbackAllowed?: boolean;
  }): any;

  /**
   * Get default database client
   * @returns Default client instance
   */
  getDefaultClient(): any;

  /**
   * Register custom database client
   * @param name Client name
   * @param clientClass Client class or instance
   * @param config Client configuration
   */
  registerClient(name: string, clientClass: any, config: ClientConfig): void;

  /**
   * Check database health across all clients
   * @returns Health status for all providers
   */
  checkHealth(): Promise<Record<string, HealthStatus>>;

  /**
   * Get performance metrics for all clients
   * @returns Performance metrics
   */
  getMetrics(): Promise<Record<string, PerformanceMetrics>>;

  /**
   * Update configuration at runtime
   * @param newConfig Partial configuration updates
   */
  updateConfiguration(newConfig: Partial<DatabaseConfig>): void;

  /**
   * Get current configuration
   * @returns Current database configuration
   */
  getConfiguration(): DatabaseConfig;

  /**
   * Test database connection
   * @param organizationId Organization identifier
   * @param clientType Specific client type to test
   * @returns Connection test result
   */
  testConnection(organizationId?: string, clientType?: DatabaseClientType): Promise<{
    success: boolean;
    provider: DatabaseProvider;
    latency: number;
    error?: string;
  }>;

  /**
   * Get migration status across all organizations
   * @returns Migration information
   */
  getMigrationStatus(): Promise<Record<string, MigrationInfo>>;

  /**
   * Perform automatic migration if enabled
   * @param organizationId Organization identifier
   * @returns Migration result
   */
  autoMigrate(organizationId?: string): Promise<{
    performed: boolean;
    results: any[];
    errors: string[];
  }>;

  /**
   * Create database backup
   * @param organizationId Organization identifier
   * @param backupPath Optional custom backup path
   * @returns Backup result
   */
  backup(organizationId: string, backupPath?: string): Promise<{
    success: boolean;
    path: string;
    size: number;
  }>;

  /**
   * Restore database from backup
   * @param organizationId Organization identifier
   * @param backupPath Backup file path
   * @returns Restore result
   */
  restore(organizationId: string, backupPath: string): Promise<{
    success: boolean;
    recordsRestored: number;
    duration: number;
  }>;

  /**
   * Switch database provider
   * @param newProvider New database provider
   * @param migrateData Whether to migrate existing data
   * @returns Switch result
   */
  switchProvider(newProvider: DatabaseProvider, migrateData?: boolean): Promise<{
    success: boolean;
    oldProvider: DatabaseProvider;
    migrationResults?: any[];
  }>;

  /**
   * Get available providers and their status
   * @returns Provider availability
   */
  getProviderStatus(): Record<DatabaseProvider, {
    available: boolean;
    configured: boolean;
    healthy: boolean;
    version?: string;
  }>;

  /**
   * Cleanup resources and close connections
   */
  cleanup(): Promise<void>;

  /**
   * Reset configuration to defaults
   */
  resetToDefaults(): void;

  /**
   * Validate configuration
   * @param config Configuration to validate
   * @returns Validation result
   */
  validateConfiguration(config: Partial<DatabaseConfig>): {
    valid: boolean;
    errors: string[];
    warnings: string[];
  };
}

export default DatabaseConfigManager;