/**
 * Database Performance Analyzer
 * Provides query performance monitoring and optimization recommendations
 */

class DatabasePerformanceAnalyzer {
    constructor(database) {
        this.db = database;
        this.queryStats = new Map();
        this.slowQueryThreshold = 100; // ms
        this.enableLogging = true;
    }

    /**
     * Wrap database query to collect performance metrics
     * @param {string} query - SQL query
     * @param {Array} params - Query parameters
     * @returns {Promise<Object>} Query result with performance metrics
     */
    async analyzeQuery(query, params = []) {
        const startTime = Date.now();
        const queryHash = this.hashQuery(query);
        
        try {
            const result = await this.db.all ? 
                this.db.all(query, params) : 
                this.db.query(query, params);
            
            const executionTime = Date.now() - startTime;
            
            // Update query statistics
            this.updateQueryStats(queryHash, query, executionTime, true);
            
            // Log slow queries
            if (executionTime > this.slowQueryThreshold && this.enableLogging) {
                console.warn(`[Performance] Slow query detected (${executionTime}ms):`, {
                    query: query.substring(0, 200) + (query.length > 200 ? '...' : ''),
                    executionTime,
                    params: params.length
                });
            }
            
            return {
                data: result,
                performance: {
                    executionTime,
                    queryHash,
                    recordCount: Array.isArray(result) ? result.length : (result?.rows?.length || 0)
                }
            };
            
        } catch (error) {
            const executionTime = Date.now() - startTime;
            this.updateQueryStats(queryHash, query, executionTime, false);
            
            console.error('[Performance] Query failed:', {
                query: query.substring(0, 200) + (query.length > 200 ? '...' : ''),
                error: error.message,
                executionTime
            });
            
            throw error;
        }
    }

    /**
     * Create a hash for query identification
     * @param {string} query - SQL query
     * @returns {string} Query hash
     */
    hashQuery(query) {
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
     * @param {string} queryHash - Query hash
     * @param {string} query - Original query
     * @param {number} executionTime - Execution time in ms
     * @param {boolean} success - Whether query succeeded
     */
    updateQueryStats(queryHash, query, executionTime, success) {
        const existing = this.queryStats.get(queryHash) || {
            query: query.substring(0, 200) + (query.length > 200 ? '...' : ''),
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
     * @param {Object} options - Filter options
     * @returns {Array} Query statistics
     */
    getQueryStats(options = {}) {
        const { 
            sortBy = 'avgTime',
            limit = 20,
            minExecutions = 1,
            showErrorsOnly = false
        } = options;

        let stats = Array.from(this.queryStats.values())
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
     * @returns {Promise<Object>} Table analysis
     */
    async analyzeTableStats() {
        const analysis = {
            tables: {},
            recommendations: []
        };

        try {
            // Get table information
            const tables = await this.db.all(`
                SELECT name FROM sqlite_master 
                WHERE type='table' AND name NOT LIKE 'sqlite_%'
            `);

            for (const table of tables) {
                const tableName = table.name;
                
                // Get row count
                const countResult = await this.db.get(`SELECT COUNT(*) as count FROM ${tableName}`);
                const rowCount = countResult.count;
                
                // Get table size (approximate)
                const sizeResult = await this.db.get(`
                    SELECT page_count * page_size as size 
                    FROM pragma_page_count('${tableName}'), pragma_page_size()
                `);
                
                // Get index information
                const indexes = await this.db.all(`PRAGMA index_list(${tableName})`);
                const indexCount = indexes.length;
                
                analysis.tables[tableName] = {
                    rowCount,
                    estimatedSize: sizeResult?.size || 0,
                    indexCount,
                    indexes: indexes.map(idx => idx.name)
                };

                // Generate recommendations
                if (rowCount > 10000 && indexCount < 3) {
                    analysis.recommendations.push({
                        type: 'INDEX_NEEDED',
                        table: tableName,
                        message: `Table ${tableName} has ${rowCount} rows but only ${indexCount} indexes. Consider adding indexes for frequently queried columns.`
                    });
                }

                if (sizeResult?.size > 50 * 1024 * 1024) { // 50MB
                    analysis.recommendations.push({
                        type: 'LARGE_TABLE',
                        table: tableName,
                        message: `Table ${tableName} is large (${Math.round(sizeResult.size / 1024 / 1024)}MB). Consider archiving old data or partitioning.`
                    });
                }
            }

        } catch (error) {
            console.error('[Performance] Error analyzing tables:', error);
        }

        return analysis;
    }

    /**
     * Analyze query plans for optimization opportunities
     * @param {Array} queries - Array of queries to analyze
     * @returns {Promise<Array>} Query plan analysis
     */
    async analyzeQueryPlans(queries = []) {
        const analysis = [];

        for (const query of queries) {
            try {
                const plan = await this.db.all(`EXPLAIN QUERY PLAN ${query}`);
                
                const hasFullTableScan = plan.some(step => 
                    step.detail && step.detail.toLowerCase().includes('scan table')
                );
                
                const usesIndex = plan.some(step => 
                    step.detail && step.detail.toLowerCase().includes('using index')
                );

                analysis.push({
                    query: query.substring(0, 100) + (query.length > 100 ? '...' : ''),
                    plan,
                    hasFullTableScan,
                    usesIndex,
                    recommendation: hasFullTableScan && !usesIndex ? 
                        'Consider adding an index to avoid full table scan' : 
                        'Query appears optimized'
                });

            } catch (error) {
                analysis.push({
                    query: query.substring(0, 100) + (query.length > 100 ? '...' : ''),
                    error: error.message
                });
            }
        }

        return analysis;
    }

    /**
     * Get database health metrics
     * @returns {Promise<Object>} Health metrics
     */
    async getDatabaseHealth() {
        const health = {
            performance: 'good',
            issues: [],
            metrics: {}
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
            const dbSize = await this.db.get(`
                SELECT page_count * page_size as size 
                FROM pragma_page_count(), pragma_page_size()
            `);

            health.metrics.databaseSize = dbSize?.size || 0;
            health.metrics.totalQueries = Array.from(this.queryStats.values())
                .reduce((sum, stat) => sum + stat.count, 0);
            health.metrics.averageQueryTime = Array.from(this.queryStats.values())
                .reduce((sum, stat) => sum + stat.avgTime, 0) / this.queryStats.size || 0;

            // Check cache hit ratio (if available)
            try {
                const cacheStats = await this.db.get(`PRAGMA cache_size`);
                health.metrics.cacheSize = cacheStats;
            } catch (error) {
                // Cache stats not available
            }

        } catch (error) {
            health.performance = 'error';
            health.issues.push({
                type: 'ANALYSIS_ERROR',
                message: `Error analyzing database health: ${error.message}`
            });
        }

        return health;
    }

    /**
     * Generate performance report
     * @returns {Promise<Object>} Performance report
     */
    async generateReport() {
        const [queryStats, tableStats, health] = await Promise.all([
            this.getQueryStats({ limit: 10 }),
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
     * @param {Array} queryStats - Query statistics
     * @returns {Array} Recommendations
     */
    generateQueryRecommendations(queryStats) {
        const recommendations = [];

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
    resetStats() {
        this.queryStats.clear();
        console.log('[Performance] Query statistics reset');
    }

    /**
     * Set slow query threshold
     * @param {number} threshold - Threshold in milliseconds
     */
    setSlowQueryThreshold(threshold) {
        this.slowQueryThreshold = threshold;
        console.log(`[Performance] Slow query threshold set to ${threshold}ms`);
    }

    /**
     * Enable or disable performance logging
     * @param {boolean} enabled - Whether to enable logging
     */
    setLogging(enabled) {
        this.enableLogging = enabled;
        console.log(`[Performance] Logging ${enabled ? 'enabled' : 'disabled'}`);
    }
}

module.exports = DatabasePerformanceAnalyzer;