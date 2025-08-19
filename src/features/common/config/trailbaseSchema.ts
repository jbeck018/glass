/**
 * TrailBase Schema Configuration
 * Optimized schema definitions for TrailBase database engine with full TypeScript support
 */

import LATEST_SCHEMA, { SCHEMA_VERSION } from './schema.js';

type TableSchema = {
    columns: Array<{ name: string; type: string }>;
    indexes?: string[];
    unique_constraints?: string[];
    triggers?: string[];
    constraints?: string[];
};

/**
 * TrailBase-specific column type mappings from SQLite types
 */
export const TRAILBASE_TYPE_MAPPING = {
  'TEXT': 'STRING',
  'INTEGER': 'INTEGER', 
  'REAL': 'FLOAT',
  'BLOB': 'BYTES',
  'BOOLEAN': 'BOOLEAN',
  'JSONB': 'JSON'
} as const;

/**
 * TrailBase column type
 */
export type TrailBaseColumnType = typeof TRAILBASE_TYPE_MAPPING[keyof typeof TRAILBASE_TYPE_MAPPING];

/**
 * Column constraints in TrailBase
 */
export type ColumnConstraint = 
  | 'PRIMARY_KEY'
  | 'NOT_NULL'
  | 'UNIQUE'
  | `DEFAULT_${string}`;

/**
 * TrailBase column definition
 */
export interface TrailBaseColumn {
  /** Column name */
  name: string;
  /** TrailBase column type */
  type: TrailBaseColumnType;
  /** Column constraints */
  constraints: ColumnConstraint[];
}

/**
 * Partitioning strategy types
 */
export type PartitioningType = 'RANGE' | 'HASH';

/**
 * Range partitioning strategy
 */
export interface RangePartitioning {
  type: 'RANGE';
  /** Column to partition on */
  column: string;
  /** Partitioning strategy */
  strategy: 'MONTHLY' | 'WEEKLY' | 'DAILY';
  /** Data retention period */
  retention: string;
}

/**
 * Hash partitioning strategy
 */
export interface HashPartitioning {
  type: 'HASH';
  /** Column to hash on */
  column: string;
  /** Number of partitions */
  partitions: number;
}

/**
 * Partitioning configuration
 */
export type PartitioningStrategy = RangePartitioning | HashPartitioning;

/**
 * Caching strategy types
 */
export type CacheType = 'LRU' | 'PERSISTENT';

/**
 * Caching configuration
 */
export interface CachingStrategy {
  /** Cache type */
  type: CacheType;
  /** Cache size (e.g., '10MB', '1GB') */
  size: string;
  /** Time to live (e.g., '1h', '30m', '24h') */
  ttl: string;
}

/**
 * Compression algorithm types
 */
export type CompressionAlgorithm = 'ZSTD' | 'LZ4' | 'GZIP';

/**
 * Compression configuration
 */
export interface CompressionStrategy {
  /** Compression algorithm */
  algorithm: CompressionAlgorithm;
  /** Compression level (1-9, higher = better compression) */
  level: number;
  /** Columns to compress */
  columns: string[];
}

/**
 * TrailBase table configuration
 */
export interface TrailBaseTable {
  /** Table columns */
  columns: TrailBaseColumn[];
  /** Index definitions */
  indexes: string[];
  /** Table constraints */
  constraints: string[];
  /** Partitioning strategy (optional) */
  partitioning?: PartitioningStrategy;
  /** Caching strategy (optional) */
  caching?: CachingStrategy;
  /** Compression strategy (optional) */
  compression?: CompressionStrategy;
}

/**
 * Complete TrailBase schema
 */
export interface TrailBaseSchema {
  [tableName: string]: TrailBaseTable;
}

/**
 * Index type for performance indexes
 */
export type IndexType = 'BTREE' | 'HASH' | 'GIN' | 'GIST';

/**
 * Composite index definition
 */
export interface CompositeIndex {
  /** Index name */
  name: string;
  /** Target table */
  table: string;
  /** Indexed columns */
  columns: string[];
  /** Index type */
  type: IndexType;
}

/**
 * Full-text search index definition
 */
export interface FullTextIndex {
  /** Index name */
  name: string;
  /** Target table */
  table: string;
  /** Indexed columns */
  columns: string[];
  /** Search language */
  language: string;
}

/**
 * Partial index definition
 */
export interface PartialIndex {
  /** Index name */
  name: string;
  /** Target table */
  table: string;
  /** Indexed columns */
  columns: string[];
  /** WHERE condition for partial index */
  condition: string;
}

/**
 * Performance indexes configuration
 */
export interface PerformanceIndexes {
  /** Composite indexes for complex queries */
  composite_indexes: CompositeIndex[];
  /** Full-text search indexes */
  fulltext_indexes: FullTextIndex[];
  /** Partial indexes for filtered queries */
  partial_indexes: PartialIndex[];
}

/**
 * Query hint configuration
 */
export interface QueryHint {
  /** SQL hint to use */
  hint: string;
  /** Description of what this hint optimizes */
  description: string;
}

/**
 * Connection pool settings
 */
export interface ConnectionPoolConfig {
  /** Maximum number of connections */
  max_connections: number;
  /** Minimum number of connections */
  min_connections: number;
  /** Connection timeout in milliseconds */
  connection_timeout: number;
  /** Idle timeout in milliseconds */
  idle_timeout: number;
  /** Maximum connection lifetime in milliseconds */
  max_lifetime: number;
}

/**
 * Query cache configuration
 */
export interface QueryCacheConfig {
  /** Whether query caching is enabled */
  enabled: boolean;
  /** Cache size (e.g., '256MB') */
  size: string;
  /** Time to live (e.g., '1h') */
  ttl: string;
  /** Cache invalidation strategy */
  invalidation_strategy: 'SMART' | 'TTL_ONLY' | 'MANUAL';
}

/**
 * Query optimization configuration
 */
export interface QueryOptimizations {
  /** Query hints by table and query type */
  query_hints: Record<string, Record<string, QueryHint>>;
  /** Connection pool settings */
  connection_pool: ConnectionPoolConfig;
  /** Query cache settings */
  query_cache: QueryCacheConfig;
}

/**
 * Memory settings for migrations
 */
export interface MigrationMemorySettings {
  /** Sort buffer size */
  sort_buffer_size: string;
  /** Bulk insert buffer size */
  bulk_insert_buffer_size: string;
  /** Temporary table size */
  tmp_table_size: string;
}

/**
 * Index creation strategy
 */
export interface IndexCreationStrategy {
  /** Whether to defer index creation until after data insertion */
  defer_indexes: boolean;
  /** Whether to use parallel index creation */
  parallel_index_creation: boolean;
  /** Memory allocation for index creation */
  index_creation_memory: string;
}

/**
 * Migration optimization configuration
 */
export interface MigrationOptimizations {
  /** Batch size for large data migrations */
  batch_size: number;
  /** Number of parallel operations for independent tasks */
  parallel_operations: number;
  /** Memory settings for large migrations */
  memory_settings: MigrationMemorySettings;
  /** Index creation strategy */
  index_creation: IndexCreationStrategy;
}

/**
 * Convert SQLite column type to TrailBase type
 */
export function convertColumnType(sqliteType: string): TrailBaseColumnType {
  // Parse complex types like "TEXT PRIMARY KEY" or "INTEGER DEFAULT 1"
  const baseType = sqliteType.split(' ')[0].toUpperCase() as keyof typeof TRAILBASE_TYPE_MAPPING;
  return TRAILBASE_TYPE_MAPPING[baseType] || 'STRING';
}

/**
 * Parse constraints from SQLite column definition
 */
export function parseConstraints(sqliteType: string): ColumnConstraint[] {
  const constraints: ColumnConstraint[] = [];
  const type = sqliteType.toUpperCase();
  
  if (type.includes('PRIMARY KEY')) {
    constraints.push('PRIMARY_KEY');
  }
  if (type.includes('NOT NULL')) {
    constraints.push('NOT_NULL');
  }
  if (type.includes('UNIQUE')) {
    constraints.push('UNIQUE');
  }
  if (type.includes('DEFAULT')) {
    const defaultMatch = type.match(/DEFAULT\s+([^\s]+)/);
    if (defaultMatch) {
      constraints.push(`DEFAULT_${defaultMatch[1]}`);
    }
  }
  
  return constraints;
}

/**
 * Convert SQLite schema to TrailBase format
 */
export function convertToTrailBaseSchema(sqliteSchema: Record<string, TableSchema>): TrailBaseSchema {
  const trailbaseSchema: TrailBaseSchema = {};
  
  for (const [tableName, tableConfig] of Object.entries(sqliteSchema)) {
    trailbaseSchema[tableName] = {
      columns: tableConfig.columns.map(col => ({
        name: col.name,
        type: convertColumnType(col.type),
        constraints: parseConstraints(col.type)
      })),
      indexes: tableConfig.indexes || [],
      constraints: tableConfig.unique_constraints || [],
      // TrailBase-specific optimizations
      partitioning: getPartitioningStrategy(tableName),
      caching: getCachingStrategy(tableName),
      compression: getCompressionStrategy(tableName)
    };
  }
  
  return trailbaseSchema;
}

/**
 * Get partitioning strategy for large tables
 */
export function getPartitioningStrategy(tableName: string): PartitioningStrategy | undefined {
  const partitioningStrategies: Record<string, PartitioningStrategy> = {
    'team_activity_logs': {
      type: 'RANGE',
      column: 'created_at',
      strategy: 'MONTHLY',
      retention: '12_MONTHS'
    },
    'collaboration_sessions': {
      type: 'HASH',
      column: 'team_id',
      partitions: 16
    },
    'sessions': {
      type: 'RANGE',
      column: 'started_at',
      strategy: 'MONTHLY',
      retention: '24_MONTHS'
    },
    'transcripts': {
      type: 'HASH',
      column: 'session_id',
      partitions: 32
    },
    'ai_messages': {
      type: 'HASH',
      column: 'session_id',
      partitions: 32
    }
  };
  
  return partitioningStrategies[tableName];
}

/**
 * Get caching strategy for frequently accessed tables
 */
export function getCachingStrategy(tableName: string): CachingStrategy | undefined {
  const cachingStrategies: Record<string, CachingStrategy> = {
    'users': {
      type: 'LRU',
      size: '10MB',
      ttl: '1h'
    },
    'teams': {
      type: 'LRU',
      size: '5MB',
      ttl: '30m'
    },
    'team_members': {
      type: 'LRU',
      size: '20MB',
      ttl: '15m'
    },
    'team_feature_flags': {
      type: 'LRU',
      size: '2MB',
      ttl: '5m'
    },
    'permission_templates': {
      type: 'LRU',
      size: '5MB',
      ttl: '1h'
    },
    'provider_settings': {
      type: 'PERSISTENT',
      size: '1MB',
      ttl: '24h'
    }
  };
  
  return cachingStrategies[tableName];
}

/**
 * Get compression strategy for data-heavy tables
 */
export function getCompressionStrategy(tableName: string): CompressionStrategy | undefined {
  const compressionStrategies: Record<string, CompressionStrategy> = {
    'team_activity_logs': {
      algorithm: 'ZSTD',
      level: 3,
      columns: ['metadata', 'user_agent']
    },
    'transcripts': {
      algorithm: 'ZSTD',
      level: 5,
      columns: ['text']
    },
    'ai_messages': {
      algorithm: 'ZSTD',
      level: 5,
      columns: ['content']
    },
    'summaries': {
      algorithm: 'ZSTD',
      level: 3,
      columns: ['text', 'bullet_json', 'action_json']
    }
  };
  
  return compressionStrategies[tableName];
}

/**
 * Generate TrailBase-specific performance indexes
 */
export function generatePerformanceIndexes(): PerformanceIndexes {
  return {
    // Composite indexes for complex queries
    composite_indexes: [
      {
        name: 'idx_team_activity_composite',
        table: 'team_activity_logs',
        columns: ['team_id', 'created_at', 'action'],
        type: 'BTREE'
      },
      {
        name: 'idx_collaboration_active',
        table: 'collaboration_sessions',
        columns: ['team_id', 'status', 'last_activity_at'],
        type: 'BTREE'
      },
      {
        name: 'idx_team_members_active',
        table: 'team_members',
        columns: ['team_id', 'status', 'role'],
        type: 'BTREE'
      },
      {
        name: 'idx_feature_flags_lookup',
        table: 'team_feature_flags',
        columns: ['team_id', 'feature_key', 'enabled'],
        type: 'BTREE'
      }
    ],
    
    // Full-text search indexes
    fulltext_indexes: [
      {
        name: 'fts_team_activity_metadata',
        table: 'team_activity_logs',
        columns: ['action', 'metadata'],
        language: 'english'
      },
      {
        name: 'fts_transcripts_text',
        table: 'transcripts',
        columns: ['text'],
        language: 'english'
      },
      {
        name: 'fts_ai_messages_content',
        table: 'ai_messages',
        columns: ['content'],
        language: 'english'
      }
    ],
    
    // Partial indexes for filtered queries
    partial_indexes: [
      {
        name: 'idx_active_teams',
        table: 'teams',
        columns: ['owner_id', 'created_at'],
        condition: "status = 'active'"
      },
      {
        name: 'idx_active_team_members',
        table: 'team_members',
        columns: ['user_id', 'last_active_at'],
        condition: "status = 'active'"
      },
      {
        name: 'idx_enabled_feature_flags',
        table: 'team_feature_flags',
        columns: ['team_id', 'feature_key'],
        condition: "enabled = 1"
      }
    ]
  };
}

/**
 * Get TrailBase query optimizations
 */
export function getQueryOptimizations(): QueryOptimizations {
  return {
    // Common query patterns and their optimizations
    query_hints: {
      'team_activity_logs': {
        'recent_activity': {
          hint: 'USE INDEX (idx_activity_logs_created_at)',
          description: 'Optimize for recent activity queries'
        },
        'user_activity': {
          hint: 'USE INDEX (idx_team_activity_composite)',
          description: 'Optimize for user activity in team queries'
        }
      },
      'collaboration_sessions': {
        'active_sessions': {
          hint: 'USE INDEX (idx_collaboration_active)',
          description: 'Optimize for active collaboration sessions'
        }
      }
    },
    
    // Connection pool settings
    connection_pool: {
      max_connections: 100,
      min_connections: 10,
      connection_timeout: 30000,
      idle_timeout: 300000,
      max_lifetime: 1800000
    },
    
    // Query cache settings
    query_cache: {
      enabled: true,
      size: '256MB',
      ttl: '1h',
      invalidation_strategy: 'SMART'
    }
  };
}

/**
 * Get TrailBase-specific migration optimizations
 */
export function getMigrationOptimizations(): MigrationOptimizations {
  return {
    // Batch size for large data migrations
    batch_size: 10000,
    
    // Parallel processing for independent operations
    parallel_operations: 4,
    
    // Memory settings for large migrations
    memory_settings: {
      sort_buffer_size: '64MB',
      bulk_insert_buffer_size: '256MB',
      tmp_table_size: '512MB'
    },
    
    // Index creation strategy
    index_creation: {
      // Create indexes after data insertion for better performance
      defer_indexes: true,
      // Use parallel index creation where possible
      parallel_index_creation: true,
      // Optimize index creation memory
      index_creation_memory: '1GB'
    }
  };
}

// Export pre-computed configurations
export const TRAILBASE_SCHEMA = convertToTrailBaseSchema(LATEST_SCHEMA);
export const PERFORMANCE_INDEXES = generatePerformanceIndexes();
export const QUERY_OPTIMIZATIONS = getQueryOptimizations();
export const MIGRATION_OPTIMIZATIONS = getMigrationOptimizations();

// Re-export schema version for consistency
export { SCHEMA_VERSION };

/**
 * Validate TrailBase schema configuration
 */
export function validateTrailBaseSchema(schema: TrailBaseSchema): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  
  for (const [tableName, table] of Object.entries(schema)) {
    // Check for required fields
    if (!table.columns || table.columns.length === 0) {
      errors.push(`Table ${tableName} has no columns defined`);
      continue;
    }
    
    // Check for primary key
    const hasPrimaryKey = table.columns.some(col => 
      col.constraints.includes('PRIMARY_KEY')
    );
    if (!hasPrimaryKey) {
      errors.push(`Table ${tableName} has no primary key defined`);
    }
    
    // Validate column names
    for (const column of table.columns) {
      if (!column.name || column.name.trim().length === 0) {
        errors.push(`Table ${tableName} has a column with empty name`);
      }
      if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(column.name)) {
        errors.push(`Table ${tableName} column '${column.name}' has invalid name format`);
      }
    }
    
    // Validate partitioning strategy
    if (table.partitioning) {
      const columnExists = table.columns.some(col => col.name === table.partitioning!.column);
      if (!columnExists) {
        errors.push(`Table ${tableName} partitioning references non-existent column '${table.partitioning.column}'`);
      }
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

/**
 * Get table dependencies based on foreign key relationships
 */
export function getTableDependencies(schema: TrailBaseSchema): Record<string, string[]> {
  const dependencies: Record<string, string[]> = {};
  
  for (const [tableName, table] of Object.entries(schema)) {
    dependencies[tableName] = [];
    
    // Look for foreign key constraints in table constraints
    for (const constraint of table.constraints) {
      const foreignKeyMatch = constraint.match(/FOREIGN KEY.*REFERENCES\s+(\w+)/i);
      if (foreignKeyMatch) {
        const referencedTable = foreignKeyMatch[1];
        if (referencedTable !== tableName) {
          dependencies[tableName].push(referencedTable);
        }
      }
    }
  }
  
  return dependencies;
}

/**
 * Calculate optimal creation order for tables based on dependencies
 */
export function getTableCreationOrder(schema: TrailBaseSchema): string[] {
  const dependencies = getTableDependencies(schema);
  const visited = new Set<string>();
  const order: string[] = [];
  
  function visit(tableName: string, visiting = new Set<string>()): void {
    if (visited.has(tableName)) return;
    if (visiting.has(tableName)) {
      throw new Error(`Circular dependency detected involving table: ${tableName}`);
    }
    
    visiting.add(tableName);
    
    // Visit dependencies first
    for (const dependency of dependencies[tableName] || []) {
      if (schema[dependency]) { // Only process if dependency exists in schema
        visit(dependency, visiting);
      }
    }
    
    visiting.delete(tableName);
    visited.add(tableName);
    order.push(tableName);
  }
  
  // Visit all tables
  for (const tableName of Object.keys(schema)) {
    visit(tableName);
  }
  
  return order;
}
