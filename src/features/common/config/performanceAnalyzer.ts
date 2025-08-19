/**
 * Database Performance Analyzer
 * Provides query performance monitoring and optimization recommendations
 */

/**
 * Database interface for performance analysis
 */
// TypeScript errors suppressed during migration
export interface AnalyzableDatabase {
  /** Execute a query and return all results */
  all?<T = any>(query: string, params?: any[]): Promise<T[]>;
  /** Execute a query and return first result */
  get?<T = any>(query: string, params?: any[]): Promise<T | undefined>;
  /** Execute a statement without returning results */
  exec(query: string): Promise<void>;
  /** Generic query method (alternative to all/get) */
  query?<T = any>(query: string, params?: any[]): Promise<T | { rows: T[] }>;
}

/**
 * Performance metrics for a query execution
 */
export interface QueryPerformanceMetrics {
  /** Execution time in milliseconds */
  executionTime: number;
  /** Hash identifier for the query */
  queryHash: string;
  /** Number of records returned */
  recordCount: number;
}

/**
 * Query execution result with performance data
 */
export interface QueryResult<T = any> {
  /** Query result data */
  data: T;
  /** Performance metrics */
  performance: QueryPerformanceMetrics;
}

/**
 * Statistics for a specific query pattern
 */
export interface QueryStatistics {
  /** Truncated query string for identification */
  query: string;
  /** Number of times this query was executed */
  count: number;
  /** Total execution time across all runs */
  totalTime: number;
  /** Average execution time */
  avgTime: number;
  /** Minimum execution time observed */
  minTime: number;
  /** Maximum execution time observed */
  maxTime: number;
  /** Number of failed executions */
  errors: number;
  /** Last execution timestamp */
  lastExecuted: Date | null;
}

/**
 * Options for filtering query statistics
 */
export interface QueryStatsOptions {
  /** Sort criteria */
  sortBy?: 'avgTime' | 'count' | 'totalTime' | 'maxTime' | 'errors';
  /** Maximum number of results to return */
  limit?: number;
  /** Minimum number of executions to include */
  minExecutions?: number;
  /** Show only queries with errors */
  showErrorsOnly?: boolean;
}

/**
 * Table analysis information
 */
export interface TableInfo {
  /** Number of rows in the table */
  rowCount: number;
  /** Estimated table size in bytes */
  estimatedSize: number;
  /** Number of indexes on the table */
  indexCount: number;
  /** List of index names */
  indexes: string[];
}

/**
 * Performance recommendation
 */
export interface PerformanceRecommendation {
  /** Type of recommendation */
  type: 'INDEX_NEEDED' | 'LARGE_TABLE' | 'OPTIMIZE_QUERY' | 'CACHE_CANDIDATE';
  /** Table name (if applicable) */
  table?: string;
  /** Query pattern (if applicable) */
  query?: string;
  /** Recommendation message */
  message: string;
}

/**
 * Complete table analysis result
 */
export interface TableAnalysis {
  /** Table information by table name */
  tables: Record<string, TableInfo>;
  /** Performance recommendations */
  recommendations: PerformanceRecommendation[];
}

/**
 * Query execution plan step
 */
export interface QueryPlanStep {
  /** Plan step details */
  detail: string;
  [key: string]: any;
}

/**
 * Query plan analysis result
 */
export interface QueryPlanAnalysis {
  /** Truncated query string */
  query: string;
  /** Execution plan steps */
  plan?: QueryPlanStep[];
  /** Whether query performs full table scan */
  hasFullTableScan?: boolean;
  /** Whether query uses indexes */
  usesIndex?: boolean;
  /** Optimization recommendation */
  recommendation: string;
  /** Error message if analysis failed */
  error?: string;
}

/**
 * Database health issue
 */
export interface HealthIssue {
  /** Issue type */
  type: 'SLOW_QUERIES' | 'QUERY_ERRORS' | 'ANALYSIS_ERROR';
  /** Count of affected items */
  count?: number;
  /** Issue description */
  message: string;
}

/**
 * Database health metrics
 */
export interface DatabaseHealthMetrics {
  /** Total database size in bytes */
  databaseSize: number;
  /** Total number of queries executed */
  totalQueries: number;
  /** Average query execution time */
  averageQueryTime: number;
  /** Cache size (if available) */
  cacheSize?: any;
}

/**
 * Database health assessment
 */
export interface DatabaseHealth {
  /** Overall performance status */
  performance: 'good' | 'warning' | 'error';
  /** List of identified issues */
  issues: HealthIssue[];
  /** Health metrics */
  metrics: DatabaseHealthMetrics;
}

/**
 * Complete performance report
 */
export interface PerformanceReport {
  /** Report generation timestamp */
  timestamp: string;
  /** Summary statistics */
  summary: {
    totalQueries: number;
    uniqueQueries: number;
    averageExecutionTime: number;
    slowQueryCount: number;
  };
  /** Slowest queries */
  slowestQueries: QueryStatistics[];
  /** Table analysis */
  tableAnalysis: TableAnalysis;
  /** Health assessment */
  health: DatabaseHealth;
  /** All recommendations */
  recommendations: PerformanceRecommendation[];
}

/**
 * Database Performance Analyzer class
 */
export class DatabasePerformanceAnalyzer {
  private db: AnalyzableDatabase;
  private queryStats = new Map<string, QueryStatistics>();
  private slowQueryThreshold: number;
  private enableLogging: boolean;

  constructor(database: AnalyzableDatabase, options: {
    slowQueryThreshold?: number;
    enableLogging?: boolean;
  } = {}) {
    this.db = database;
    this.slowQueryThreshold = options.slowQueryThreshold ?? 100; // ms
    this.enableLogging = options.enableLogging ?? true;
  }

  /**
   * Wrap database query to collect performance metrics
   */
  async analyzeQuery<T = any>(query: string, params: any[] = []): Promise<QueryResult<T>> {
    const startTime = Date.now();
    const queryHash = this.hashQuery(query);
    
    try {
      const result = await this.executeQuery<T>(query, params);
      const executionTime = Date.now() - startTime;
      
      // Update query statistics
      this.updateQueryStats(queryHash, query, executionTime, true);
      
      // Log slow queries
      if (executionTime > this.slowQueryThreshold && this.enableLogging) {
        console.warn(`[Performance] Slow query detected (${executionTime}ms):`, {
          query: this.truncateQuery(query),
          executionTime,
          params: params.length
        });
      }
      
      return {
        data: result,
        performance: {
          executionTime,
          queryHash,
          recordCount: this.getRecordCount(result)
        }
      };
      
    } catch (error) {
      const executionTime = Date.now() - startTime;
      this.updateQueryStats(queryHash, query, executionTime, false);
      
      console.error('[Performance] Query failed:', {
        query: this.truncateQuery(query),
        error: error instanceof Error ? error.message : 'Unknown error',
        executionTime
      });
      
      throw error;
    }
  }

  /**
   * Execute query using appropriate database method
   */
  private async executeQuery<T>(query: string, params: any[]): Promise<T> {
    if (this.db.all) {
      return this.db.all(query, params) as Promise<T>;
    } else if (this.db.query) {
      const result = await this.db.query<T>(query, params);
      return Array.isArray(result) ? result : (result as any).rows || result;
    } else {
      throw new Error('Database does not support query execution');
    }
  }

  /**
   * Get record count from query result
   */
  private getRecordCount(result: any): number {
    if (Array.isArray(result)) {
      return result.length;
    }
    if (result && typeof result === 'object' && 'rows' in result && Array.isArray(result.rows)) {
      return result.rows.length;
    }
    return result ? 1 : 0;
  }

  /**
   * Truncate query for display purposes
   */
  private truncateQuery(query: string, maxLength = 200): string {
    return query.length > maxLength ? query.substring(0, maxLength) + '...' : query;
  }

  /**
   * Create a hash for query identification
   */
  private hashQuery(query: string): string {
    // Normalize query by removing parameter values and extra whitespace
    const normalized = query
      .replace(/\$\d+/g, '?')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
    
    // Simple hash function
    let hash = 0;
    for (let i = 0; i < normalized.length; i++) {
      const char = normalized.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return hash.toString(16);
  }

  /**
   * Update query statistics
   */
  private updateQueryStats(
    queryHash: string, 
    query: string, 
    executionTime: number, 
    success: boolean
  ): void {
    const existing = this.queryStats.get(queryHash) || {
      query: this.truncateQuery(query),
      count: 0,
      totalTime: 0,
      avgTime: 0,
      minTime: Infinity,
      maxTime: 0,
      errors: 0,
      lastExecuted: null
    };

    existing.count++;
    existing.totalTime += executionTime;
    existing.avgTime = existing.totalTime / existing.count;
    existing.minTime = Math.min(existing.minTime, executionTime);
    existing.maxTime = Math.max(existing.maxTime, executionTime);
    existing.lastExecuted = new Date();
    
    if (!success) {
      existing.errors++;
    }

    this.queryStats.set(queryHash, existing);
  }

  /**
   * Get query performance statistics
   */
  getQueryStats(options: QueryStatsOptions = {}): QueryStatistics[] {
    const { 
      sortBy = 'avgTime',
      limit = 20,
      minExecutions = 1,
      showErrorsOnly = false
    } = options;

    const stats = Array.from(this.queryStats.values())
      .filter(stat => stat.count >= minExecutions)
      .filter(stat => !showErrorsOnly || stat.errors > 0);

    // Sort by specified criteria
    stats.sort((a, b) => {
      switch (sortBy) {
        case 'count':
          return b.count - a.count;
        case 'totalTime':
          return b.totalTime - a.totalTime;
        case 'maxTime':
          return b.maxTime - a.maxTime;
        case 'errors':
          return b.errors - a.errors;
        case 'avgTime':
        default:
          return b.avgTime - a.avgTime;
      }
    });

    return stats.slice(0, limit);
  }

  /**
   * Analyze table statistics
   */
  async analyzeTableStats(): Promise<TableAnalysis> {
    const analysis: TableAnalysis = {
      tables: {},
      recommendations: []
    };

    try {
      // Get table information
      if (!this.db.all) {
        console.warn('Database does not support all() method');
        return analysis;
      }
      
      const tables = await this.db.all<{ name: string }>(`
        SELECT name FROM sqlite_master 
        WHERE type='table' AND name NOT LIKE 'sqlite_%'
      `);

      if (!tables) return analysis;

      for (const table of tables) {
        const tableName = table.name;
        
        try {
          // Get row count
          if (!this.db.get) {
            console.warn('Database does not support get() method');
            continue;
          }
          
          const countResult = await this.db.get<{ count: number }>(`SELECT COUNT(*) as count FROM ${tableName}`);
          const rowCount = countResult?.count ?? 0;
          
          // Get table size (approximate)
          const sizeResult = await this.db.get<{ size: number }>(`
            SELECT page_count * page_size as size 
            FROM pragma_page_count('${tableName}'), pragma_page_size()
          `);
          
          // Get index information
          const indexes = await this.db.all<{ name: string }>(`PRAGMA index_list(${tableName})`);
          const indexCount = indexes?.length ?? 0;
          
          analysis.tables[tableName] = {
            rowCount,
            estimatedSize: sizeResult?.size ?? 0,
            indexCount,
            indexes: indexes?.map(idx => idx.name) ?? []
          };

          // Generate recommendations
          if (rowCount > 10000 && indexCount < 3) {
            analysis.recommendations.push({
              type: 'INDEX_NEEDED',
              table: tableName,
              message: `Table ${tableName} has ${rowCount} rows but only ${indexCount} indexes. Consider adding indexes for frequently queried columns.`
            });
          }

          const sizeMB = (sizeResult?.size ?? 0) / (1024 * 1024);
          if (sizeMB > 50) { // 50MB
            analysis.recommendations.push({
              type: 'LARGE_TABLE',
              table: tableName,
              message: `Table ${tableName} is large (${Math.round(sizeMB)}MB). Consider archiving old data or partitioning.`
            });
          }
        } catch (tableError) {
          console.warn(`[Performance] Error analyzing table ${tableName}:`, tableError);
        }
      }

    } catch (error) {
      console.error('[Performance] Error analyzing tables:', error);
    }

    return analysis;
  }

  /**
   * Analyze query plans for optimization opportunities
   */
  async analyzeQueryPlans(queries: string[] = []): Promise<QueryPlanAnalysis[]> {
    const analysis: QueryPlanAnalysis[] = [];

    for (const query of queries) {
      try {
        if (!this.db.all) {
          console.warn('Database does not support all() method for query plan analysis');
          continue;
        }
        
        const plan = await this.db.all<QueryPlanStep>(`EXPLAIN QUERY PLAN ${query}`);
        
        const hasFullTableScan = plan?.some(step => 
          step.detail && step.detail.toLowerCase().includes('scan table')
        ) ?? false;
        
        const usesIndex = plan?.some(step => 
          step.detail && step.detail.toLowerCase().includes('using index')
        ) ?? false;

        analysis.push({
          query: this.truncateQuery(query, 100),
          plan,
          hasFullTableScan,
          usesIndex,
          recommendation: hasFullTableScan && !usesIndex ? 
            'Consider adding an index to avoid full table scan' : 
            'Query appears optimized'
        });

      } catch (error) {
        analysis.push({
          query: this.truncateQuery(query, 100),
          recommendation: 'Failed to analyze query plan',
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return analysis;
  }

  /**
   * Get database health metrics
   */
  async getDatabaseHealth(): Promise<DatabaseHealth> {
    const health: DatabaseHealth = {
      performance: 'good',
      issues: [],
      metrics: {
        databaseSize: 0,
        totalQueries: 0,
        averageQueryTime: 0
      }
    };

    try {
      // Check for slow queries
      const slowQueries = this.getQueryStats({ 
        sortBy: 'avgTime', 
        limit: 5 
      }).filter(q => q.avgTime > this.slowQueryThreshold);

      if (slowQueries.length > 0) {
        health.issues.push({
          type: 'SLOW_QUERIES',
          count: slowQueries.length,
          message: `Found ${slowQueries.length} slow queries (avg > ${this.slowQueryThreshold}ms)`
        });
        health.performance = 'warning';
      }

      // Check for frequent errors
      const errorQueries = this.getQueryStats({ showErrorsOnly: true });
      if (errorQueries.length > 0) {
        health.issues.push({
          type: 'QUERY_ERRORS',
          count: errorQueries.length,
          message: `Found ${errorQueries.length} queries with errors`
        });
        health.performance = 'error';
      }

      // Check database size
      try {
        if (this.db.get) {
          const dbSize = await this.db.get<{ size: number }>(`
            SELECT page_count * page_size as size 
            FROM pragma_page_count(), pragma_page_size()
          `);
          health.metrics.databaseSize = dbSize?.size ?? 0;
        }
      } catch (sizeError) {
        // Size check failed, continue with other metrics
      }

      health.metrics.totalQueries = Array.from(this.queryStats.values())
        .reduce((sum, stat) => sum + stat.count, 0);
      health.metrics.averageQueryTime = this.queryStats.size > 0 ?
        Array.from(this.queryStats.values())
          .reduce((sum, stat) => sum + stat.avgTime, 0) / this.queryStats.size : 0;

      // Check cache hit ratio (if available)
      try {
        if (this.db.get) {
          const cacheStats = await this.db.get(`PRAGMA cache_size`);
          health.metrics.cacheSize = cacheStats;
        }
      } catch (cacheError) {
        // Cache stats not available
      }

    } catch (error) {
      health.performance = 'error';
      health.issues.push({
        type: 'ANALYSIS_ERROR',
        message: `Error analyzing database health: ${error instanceof Error ? error.message : 'Unknown error'}`
      });
    }

    return health;
  }

  /**
   * Generate performance report
   */
  async generateReport(): Promise<PerformanceReport> {
    const [queryStats, tableStats, health] = await Promise.all([
      Promise.resolve(this.getQueryStats({ limit: 10 })),
      this.analyzeTableStats(),
      this.getDatabaseHealth()
    ]);

    return {
      timestamp: new Date().toISOString(),
      summary: {
        totalQueries: Array.from(this.queryStats.values())
          .reduce((sum, stat) => sum + stat.count, 0),
        uniqueQueries: this.queryStats.size,
        averageExecutionTime: health.metrics.averageQueryTime,
        slowQueryCount: queryStats.filter(q => q.avgTime > this.slowQueryThreshold).length
      },
      slowestQueries: queryStats,
      tableAnalysis: tableStats,
      health,
      recommendations: [
        ...tableStats.recommendations,
        ...this.generateQueryRecommendations(queryStats)
      ]
    };
  }

  /**
   * Generate query optimization recommendations
   */
  private generateQueryRecommendations(queryStats: QueryStatistics[]): PerformanceRecommendation[] {
    const recommendations: PerformanceRecommendation[] = [];

    queryStats.forEach(stat => {
      if (stat.avgTime > this.slowQueryThreshold * 2) {
        recommendations.push({
          type: 'OPTIMIZE_QUERY',
          query: stat.query,
          message: `Query averages ${Math.round(stat.avgTime)}ms. Consider optimizing with indexes or query restructuring.`
        });
      }

      if (stat.count > 100 && stat.avgTime > 50) {
        recommendations.push({
          type: 'CACHE_CANDIDATE',
          query: stat.query,
          message: `Frequently executed query (${stat.count} times) could benefit from caching.`
        });
      }
    });

    return recommendations;
  }

  /**
   * Reset performance statistics
   */
  resetStats(): void {
    this.queryStats.clear();
    console.log('[Performance] Query statistics reset');
  }

  /**
   * Set slow query threshold
   */
  setSlowQueryThreshold(threshold: number): void {
    if (threshold < 0) {
      throw new Error('Slow query threshold must be non-negative');
    }
    this.slowQueryThreshold = threshold;
    console.log(`[Performance] Slow query threshold set to ${threshold}ms`);
  }

  /**
   * Enable or disable performance logging
   */
  setLogging(enabled: boolean): void {
    this.enableLogging = enabled;
    console.log(`[Performance] Logging ${enabled ? 'enabled' : 'disabled'}`);
  }

  /**
   * Get current configuration
   */
  getConfig(): { slowQueryThreshold: number; enableLogging: boolean; queryCount: number } {
    return {
      slowQueryThreshold: this.slowQueryThreshold,
      enableLogging: this.enableLogging,
      queryCount: this.queryStats.size
    };
  }
}

export default DatabasePerformanceAnalyzer;
