/**
 * TrailBase Schema Configuration
 * Optimized schema definitions for TrailBase database engine
 */

const { LATEST_SCHEMA, SCHEMA_VERSION } = require('./schema');

/**
 * TrailBase-specific column type mappings
 */
const TRAILBASE_TYPE_MAPPING = {
    'TEXT': 'STRING',
    'INTEGER': 'INTEGER',
    'REAL': 'FLOAT',
    'BLOB': 'BYTES',
    'BOOLEAN': 'BOOLEAN',
    'JSONB': 'JSON'
};

/**
 * Convert SQLite schema to TrailBase format
 */
function convertToTrailBaseSchema(sqliteSchema) {
    const trailbaseSchema = {};
    
    for (const [tableName, tableConfig] of Object.entries(sqliteSchema)) {
        trailbaseSchema[tableName] = {
            columns: tableConfig.columns.map(col => ({
                ...col,
                type: convertColumnType(col.type),
                constraints: parseConstraints(col.type)
            })),
            indexes: tableConfig.indexes || [],
            constraints: tableConfig.constraints || [],
            // TrailBase-specific optimizations
            partitioning: getPartitioningStrategy(tableName),
            caching: getCachingStrategy(tableName),
            compression: getCompressionStrategy(tableName)
        };
    }
    
    return trailbaseSchema;
}

/**
 * Convert SQLite column type to TrailBase type
 */
function convertColumnType(sqliteType) {
    // Parse complex types like "TEXT PRIMARY KEY" or "INTEGER DEFAULT 1"
    const baseType = sqliteType.split(' ')[0].toUpperCase();
    return TRAILBASE_TYPE_MAPPING[baseType] || 'STRING';
}

/**
 * Parse constraints from SQLite column definition
 */
function parseConstraints(sqliteType) {
    const constraints = [];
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
 * Get partitioning strategy for large tables
 */
function getPartitioningStrategy(tableName) {
    const partitioningStrategies = {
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
    
    return partitioningStrategies[tableName] || null;
}

/**
 * Get caching strategy for frequently accessed tables
 */
function getCachingStrategy(tableName) {
    const cachingStrategies = {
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
    
    return cachingStrategies[tableName] || null;
}

/**
 * Get compression strategy for data-heavy tables
 */
function getCompressionStrategy(tableName) {
    const compressionStrategies = {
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
    
    return compressionStrategies[tableName] || null;
}

/**
 * Generate TrailBase-specific performance indexes
 */
function generatePerformanceIndexes() {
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
 * TrailBase query optimization hints
 */
function getQueryOptimizations() {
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
 * TrailBase-specific migration optimizations
 */
function getMigrationOptimizations() {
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

// Export TrailBase schema and configurations
const TRAILBASE_SCHEMA = convertToTrailBaseSchema(LATEST_SCHEMA);
const PERFORMANCE_INDEXES = generatePerformanceIndexes();
const QUERY_OPTIMIZATIONS = getQueryOptimizations();
const MIGRATION_OPTIMIZATIONS = getMigrationOptimizations();

module.exports = {
    TRAILBASE_SCHEMA,
    PERFORMANCE_INDEXES,
    QUERY_OPTIMIZATIONS,
    MIGRATION_OPTIMIZATIONS,
    SCHEMA_VERSION,
    
    // Utility functions
    convertToTrailBaseSchema,
    generatePerformanceIndexes,
    getQueryOptimizations,
    getMigrationOptimizations
};