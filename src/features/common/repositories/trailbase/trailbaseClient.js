/**
 * TrailBase HTTP Client
 * Provides REST API connection to TrailBase server
 */

const fetch = require('node-fetch');

class TrailBaseClient {
    constructor(config = {}) {
        this.config = {
            baseUrl: process.env.TRAILBASE_URL || 'http://localhost:8080',
            apiKey: process.env.TRAILBASE_API_KEY,
            timeout: 5000,
            retries: 3,
            ...config
        };

        this.isConnected = false;
        this.requestCount = 0;
        this.authToken = null;
    }

    /**
     * Initialize connection to TrailBase server
     */
    async connect() {
        if (this.isConnected) {
            return;
        }

        try {
            // Test connection with health check
            const response = await this.request('GET', '/health');
            
            if (response.status === 'ok' || response.status === 'healthy') {
                this.isConnected = true;
                console.log('TrailBase connection established successfully');
            } else {
                throw new Error('TrailBase health check failed');
            }
        } catch (error) {
            console.error('Failed to connect to TrailBase:', error);
            throw new Error(`TrailBase connection failed: ${error.message}`);
        }
    }

    /**
     * Make HTTP request to TrailBase API
     * @param {string} method - HTTP method
     * @param {string} endpoint - API endpoint
     * @param {Object} data - Request data
     * @param {Object} options - Request options
     * @returns {Promise<Object>} Response data
     */
    async request(method, endpoint, data = null, options = {}) {
        if (!this.isConnected && endpoint !== '/health') {
            await this.connect();
        }

        const url = `${this.config.baseUrl}${endpoint}`;
        const headers = {
            'Content-Type': 'application/json',
            ...options.headers
        };

        if (this.authToken) {
            headers['Authorization'] = `Bearer ${this.authToken}`;
        }

        if (this.config.apiKey) {
            headers['X-API-Key'] = this.config.apiKey;
        }

        const requestOptions = {
            method,
            headers,
            timeout: this.config.timeout,
            ...options
        };

        if (data && ['POST', 'PUT', 'PATCH'].includes(method)) {
            requestOptions.body = JSON.stringify(data);
        }

        const start = Date.now();
        this.requestCount++;

        try {
            const response = await fetch(url, requestOptions);
            const duration = Date.now() - start;

            // Log slow requests
            if (duration > 100) {
                console.warn(`Slow TrailBase request (${duration}ms):`, {
                    method,
                    endpoint,
                    status: response.status
                });
            }

            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`TrailBase API error: ${response.status} ${errorText}`);
            }

            return await response.json();
        } catch (error) {
            console.error('TrailBase request failed:', {
                method,
                endpoint,
                error: error.message
            });
            throw error;
        }
    }

    /**
     * Authenticate with TrailBase
     * @param {string} email - User email
     * @param {string} password - User password
     * @returns {Promise<Object>} Auth response
     */
    async authenticate(email, password) {
        const response = await this.request('POST', '/auth/login', {
            email,
            password
        });

        if (response.token) {
            this.authToken = response.token;
        }

        return response;
    }

    /**
     * Get current user info
     * @returns {Promise<Object>} User data
     */
    async getCurrentUser() {
        return await this.request('GET', '/auth/me');
    }

    /**
     * Find records from a table
     * @param {string} table - Table name
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Records
     */
    async find(table, options = {}) {
        const {
            where = {},
            teamId,
            orderBy,
            limit = 50,
            offset = 0,
            select
        } = options;

        const params = new URLSearchParams();
        
        // Add filters
        Object.entries(where).forEach(([key, value]) => {
            params.append(`filter[${key}]`, value);
        });

        if (teamId) {
            params.append('filter[team_id]', teamId);
        }

        if (orderBy) {
            params.append('sort', orderBy);
        }

        if (limit) {
            params.append('limit', limit);
        }

        if (offset) {
            params.append('offset', offset);
        }

        if (select) {
            params.append('select', Array.isArray(select) ? select.join(',') : select);
        }

        const endpoint = `/api/records/${table}?${params.toString()}`;
        return await this.request('GET', endpoint);
    }

    /**
     * Find a single record by ID
     * @param {string} table - Table name
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for scoping
     * @returns {Promise<Object|null>} Record or null
     */
    async findById(table, id, teamId = null) {
        try {
            let endpoint = `/api/records/${table}/${id}`;
            
            if (teamId) {
                endpoint += `?filter[team_id]=${teamId}`;
            }

            return await this.request('GET', endpoint);
        } catch (error) {
            if (error.message.includes('404')) {
                return null;
            }
            throw error;
        }
    }

    /**
     * Insert a new record
     * @param {string} table - Table name
     * @param {Object} data - Record data
     * @returns {Promise<Object>} Created record
     */
    async insert(table, data) {
        return await this.request('POST', `/api/records/${table}`, data);
    }

    /**
     * Update a record
     * @param {string} table - Table name
     * @param {string} id - Record ID
     * @param {Object} data - Update data
     * @param {string} teamId - Team ID for scoping
     * @returns {Promise<Object>} Updated record
     */
    async update(table, id, data, teamId = null) {
        let endpoint = `/api/records/${table}/${id}`;
        
        if (teamId) {
            data.team_id = teamId; // Ensure team scoping
        }

        return await this.request('PUT', endpoint, data);
    }

    /**
     * Delete a record
     * @param {string} table - Table name
     * @param {string} id - Record ID
     * @param {string} teamId - Team ID for scoping
     * @returns {Promise<boolean>} Success status
     */
    async delete(table, id, teamId = null) {
        try {
            let endpoint = `/api/records/${table}/${id}`;
            
            if (teamId) {
                endpoint += `?filter[team_id]=${teamId}`;
            }

            await this.request('DELETE', endpoint);
            return true;
        } catch (error) {
            console.error('Delete failed:', error);
            return false;
        }
    }

    /**
     * Count records in a table
     * @param {string} table - Table name
     * @param {Object} where - Filter conditions
     * @param {string} teamId - Team ID for scoping
     * @returns {Promise<number>} Record count
     */
    async count(table, where = {}, teamId = null) {
        const params = new URLSearchParams();
        params.append('count', 'true');

        Object.entries(where).forEach(([key, value]) => {
            params.append(`filter[${key}]`, value);
        });

        if (teamId) {
            params.append('filter[team_id]', teamId);
        }

        const endpoint = `/api/records/${table}?${params.toString()}`;
        const response = await this.request('GET', endpoint);
        
        return response.count || 0;
    }

    /**
     * Execute full-text search
     * @param {string} table - Table name
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @returns {Promise<Array>} Search results
     */
    async search(table, query, options = {}) {
        const { teamId, limit = 20, offset = 0 } = options;
        
        const params = new URLSearchParams();
        params.append('q', query);
        params.append('limit', limit);
        params.append('offset', offset);

        if (teamId) {
            params.append('filter[team_id]', teamId);
        }

        const endpoint = `/api/search/${table}?${params.toString()}`;
        return await this.request('GET', endpoint);
    }

    /**
     * Execute custom SQL query (if supported by TrailBase)
     * @param {string} sql - SQL query
     * @param {Array} params - Query parameters
     * @returns {Promise<Object>} Query result
     */
    async query(sql, params = []) {
        return await this.request('POST', '/api/query', {
            sql,
            params
        });
    }

    /**
     * Start a transaction (if supported)
     * @param {Function} callback - Transaction callback
     * @returns {Promise<*>} Transaction result
     */
    async transaction(callback) {
        // TrailBase transactions would need to be implemented on the server side
        // For now, just execute the callback
        return await callback(this);
    }

    /**
     * Get client statistics
     * @returns {Object} Statistics
     */
    getStats() {
        return {
            requestCount: this.requestCount,
            isConnected: this.isConnected,
            baseUrl: this.config.baseUrl
        };
    }

    /**
     * Health check
     * @returns {Promise<Object>} Health status
     */
    async healthCheck() {
        try {
            const start = Date.now();
            const response = await this.request('GET', '/health');
            const responseTime = Date.now() - start;

            return {
                status: 'healthy',
                responseTime,
                ...response,
                stats: this.getStats()
            };
        } catch (error) {
            return {
                status: 'unhealthy',
                error: error.message,
                stats: this.getStats()
            };
        }
    }

    /**
     * Close connection (cleanup)
     */
    async close() {
        this.isConnected = false;
        this.authToken = null;
        console.log('TrailBase client closed');
    }
}

module.exports = TrailBaseClient;