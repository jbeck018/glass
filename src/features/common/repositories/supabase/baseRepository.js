const { supabaseClient } = require('../../services/supabaseClient');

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

class BaseSupabaseRepository {
    /**
     * Initialize base repository
     * @param {string} tableName - Primary table name
     * @param {Array} encryptedFields - Fields that should be encrypted
     * @param {Object} options - Repository options
     */
    constructor(tableName, encryptedFields = [], options = {}) {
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
     * @returns {Object} Supabase client
     */
    getClient() {
        if (!supabaseClient.isAvailable()) {
            throw new Error('Supabase client is not available. Repository should not be used.');
        }
        return supabaseClient;
    }

    /**
     * Get current user ID for context
     * @returns {string|null} User ID
     */
    getCurrentUserId() {
        return supabaseClient.getCurrentUserId();
    }

    /**
     * Get current user for context
     * @returns {Object|null} User object
     */
    getCurrentUser() {
        return supabaseClient.getCurrentUser();
    }

    /**
     * Create base query with encryption support
     * @returns {Object} Query builder
     */
    query() {
        if (!supabaseClient.isAvailable()) {
            throw new Error('Supabase client is not available. Repository should not be used.');
        }
        return supabaseClient.from(this.tableName, this.encryptedFields);
    }

    /**
     * Add automatic fields (created_at, updated_at, user context)
     * @param {Object} data - Data to enhance
     * @param {boolean} isUpdate - Whether this is an update operation
     * @returns {Object} Enhanced data
     */
    addAutoFields(data, isUpdate = false) {
        const enhanced = { ...data };
        const now = new Date().toISOString();
        const userId = this.getCurrentUserId();

        if (this.options.autoTimestamps) {
            if (!isUpdate) {
                enhanced.created_at = enhanced.created_at || now;
            }
            enhanced.updated_at = now;
        }

        // Add user context if table has uid field and user is authenticated
        if (this.options.userContext && userId && !enhanced.uid && !isUpdate) {
            enhanced.uid = userId;
        }

        return enhanced;
    }

    /**
     * Handle repository errors consistently
     * @param {Error} error - Original error
     * @param {string} operation - Operation being performed
     * @param {Object} context - Additional context
     * @throws {Error} Formatted error
     */
    handleError(error, operation, context = {}) {
        const errorInfo = {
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
        const enhancedError = new Error(`${operation} failed: ${error.message}`);
        enhancedError.originalError = error;
        enhancedError.context = errorInfo;
        throw enhancedError;
    }

    /**
     * Log successful operations (if audit logging is enabled)
     * @param {string} operation - Operation performed
     * @param {Object} context - Operation context
     */
    logOperation(operation, context = {}) {
        if (this.options.auditLog) {
            const logEntry = {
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
     * @param {Object} data - Record data
     * @returns {Object} Created record
     */
    async create(data) {
        try {
            const enhancedData = this.addAutoFields(data);
            const { data: result, error } = await this.query()
                .insert(enhancedData)
                .select()
                .single();

            if (error) throw error;

            this.logOperation('create', { recordId: result.id });
            return result;
        } catch (error) {
            this.handleError(error, 'create', { data });
        }
    }

    /**
     * Find record by ID
     * @param {string} id - Record ID
     * @returns {Object|null} Found record or null
     */
    async getById(id) {
        try {
            const { data, error } = await this.query()
                .select('*')
                .eq('id', id)
                .single();

            if (error && error.code !== 'PGRST116') throw error; // PGRST116 is "not found"
            
            this.logOperation('getById', { recordId: id, found: !!data });
            return data;
        } catch (error) {
            this.handleError(error, 'getById', { id });
        }
    }

    /**
     * Find records with filters
     * @param {Object} filters - Query filters
     * @param {Object} options - Query options (limit, order, etc.)
     * @returns {Array} Found records
     */
    async find(filters = {}, options = {}) {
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
            
            return data || [];
        } catch (error) {
            this.handleError(error, 'find', { filters, options });
        }
    }

    /**
     * Update record by ID
     * @param {string} id - Record ID
     * @param {Object} updates - Fields to update
     * @returns {Object} Updated record
     */
    async update(id, updates) {
        try {
            const enhancedUpdates = this.addAutoFields(updates, true);
            const { data, error } = await this.query()
                .update(enhancedUpdates)
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;

            this.logOperation('update', { recordId: id, updates });
            return data;
        } catch (error) {
            this.handleError(error, 'update', { id, updates });
        }
    }

    /**
     * Delete record by ID
     * @param {string} id - Record ID
     * @param {boolean} soft - Whether to perform soft delete
     * @returns {boolean} Success status
     */
    async delete(id, soft = this.options.softDeletes) {
        try {
            if (soft) {
                // Soft delete by updating deleted_at timestamp
                const { error } = await this.query()
                    .update({ deleted_at: new Date().toISOString() })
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
            this.handleError(error, 'delete', { id, soft });
        }
    }

    // =====================================
    // User Context Operations
    // =====================================

    /**
     * Find all records for current user
     * @param {Object} additionalFilters - Additional filters
     * @param {Object} options - Query options
     * @returns {Array} User's records
     */
    async getAllByCurrentUser(additionalFilters = {}, options = {}) {
        const userId = this.getCurrentUserId();
        if (!userId) {
            throw new Error('No authenticated user found');
        }

        return this.find({ uid: userId, ...additionalFilters }, options);
    }

    /**
     * Find all records for specific user
     * @param {string} uid - User ID
     * @param {Object} additionalFilters - Additional filters
     * @param {Object} options - Query options
     * @returns {Array} User's records
     */
    async getAllByUserId(uid, additionalFilters = {}, options = {}) {
        return this.find({ uid, ...additionalFilters }, options);
    }

    // =====================================
    // Advanced Query Operations
    // =====================================

    /**
     * Count records with filters
     * @param {Object} filters - Query filters
     * @returns {number} Record count
     */
    async count(filters = {}) {
        try {
            let query = this.query().select('*', { count: 'exact', head: true });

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
            this.handleError(error, 'count', { filters });
        }
    }

    /**
     * Check if record exists
     * @param {Object} filters - Query filters
     * @returns {boolean} Existence status
     */
    async exists(filters) {
        const count = await this.count(filters);
        return count > 0;
    }

    /**
     * Batch create multiple records
     * @param {Array} records - Records to create
     * @returns {Array} Created records
     */
    async batchCreate(records) {
        try {
            const enhancedRecords = records.map(record => this.addAutoFields(record));
            const { data, error } = await this.query()
                .insert(enhancedRecords)
                .select();

            if (error) throw error;

            this.logOperation('batchCreate', { recordCount: records.length });
            return data;
        } catch (error) {
            this.handleError(error, 'batchCreate', { recordCount: records.length });
        }
    }

    /**
     * Upsert (insert or update) record
     * @param {Object} data - Record data
     * @param {Array} conflictColumns - Columns to check for conflicts
     * @returns {Object} Upserted record
     */
    async upsert(data, conflictColumns = ['id']) {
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
            return result;
        } catch (error) {
            this.handleError(error, 'upsert', { data, conflictColumns });
        }
    }

    // =====================================
    // Real-time Operations
    // =====================================

    /**
     * Subscribe to changes on this table
     * @param {string} event - Event type ('*', 'INSERT', 'UPDATE', 'DELETE')
     * @param {Function} callback - Callback function
     * @param {Object} filter - Optional filter
     * @returns {Object} Subscription object
     */
    subscribe(event = '*', callback, filter = {}) {
        return supabaseClient.subscribe(this.tableName, event, callback, filter);
    }

    // =====================================
    // Utility Methods
    // =====================================

    /**
     * Execute raw SQL query
     * @param {string} sql - SQL query
     * @param {Array} params - Query parameters
     * @returns {Object} Query result
     */
    async rawQuery(sql, params = []) {
        try {
            const { data, error } = await supabaseClient.getClient()
                .rpc('execute_sql', { sql_query: sql, params });

            if (error) throw error;

            this.logOperation('rawQuery', { sql: sql.substring(0, 100) + '...' });
            return data;
        } catch (error) {
            this.handleError(error, 'rawQuery', { sql });
        }
    }

    /**
     * Execute stored procedure/function
     * @param {string} functionName - Function name
     * @param {Object} params - Function parameters
     * @returns {Object} Function result
     */
    async callFunction(functionName, params = {}) {
        try {
            const data = await supabaseClient.rpc(functionName, params);
            this.logOperation('callFunction', { functionName });
            return data;
        } catch (error) {
            this.handleError(error, 'callFunction', { functionName, params });
        }
    }

    /**
     * Begin transaction (Note: Supabase doesn't support explicit transactions in client)
     * Use batch operations or RPC functions for transactional behavior
     */
    async transaction(operations) {
        console.warn('[BaseSupabaseRepository] Explicit transactions not supported. Use batch operations or RPC functions.');
        return supabaseClient.transaction(operations);
    }
}

module.exports = BaseSupabaseRepository;