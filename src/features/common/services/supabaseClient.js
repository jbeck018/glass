const { createClient } = require('@supabase/supabase-js');
const Store = require('electron-store');
const encryptionService = require('./encryptionService');

/**
 * Supabase Client Service for MindStream Glass
 * 
 * This service replaces Firebase functionality with Supabase, providing:
 * - Authentication management
 * - Database operations
 * - Real-time subscriptions
 * - Encrypted data handling
 * 
 * Maintains compatibility with existing Firebase patterns while leveraging
 * Supabase's PostgreSQL backend and real-time capabilities.
 */

class SupabaseClient {
    constructor() {
        this.client = null;
        this.currentUser = null;
        this.authStore = new Store({ name: 'supabase-auth-session' });
        this.initialized = false;
        this.authChangeCallbacks = new Set();
        this.realtimeSubscriptions = new Map();
    }

    /**
     * Initialize Supabase client with configuration
     * @param {Object} config - Supabase configuration
     * @param {string} config.url - Supabase project URL
     * @param {string} config.anonKey - Supabase anonymous key
     * @param {Object} config.options - Additional client options
     */
    async initialize(config = {}) {
        if (this.initialized) {
            console.log('[SupabaseClient] Already initialized.');
            return;
        }

        try {
            // Get configuration from environment or config
            const supabaseUrl = config.url || process.env.SUPABASE_URL;
            const supabaseAnonKey = config.anonKey || process.env.SUPABASE_ANON_KEY;

            // Check if we have valid configuration for production Supabase
            const hasValidConfig = supabaseUrl && 
                                  supabaseAnonKey && 
                                  supabaseUrl !== 'https://your-project-ref.supabase.co' &&
                                  supabaseAnonKey !== 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.your-anon-key';

            if (!hasValidConfig) {
                // Use local development defaults for Supabase local development
                const localUrl = 'http://127.0.0.1:54321';
                const localKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
                
                console.log('[SupabaseClient] No production Supabase config found, using local development settings');
                console.log('[SupabaseClient] Local Supabase should be running on http://127.0.0.1:54321');
                
                // Use local development values
                const finalUrl = supabaseUrl || localUrl;
                const finalKey = supabaseAnonKey || localKey;
                
                return this.initializeClient(finalUrl, finalKey, config.options);
            }

            return this.initializeClient(supabaseUrl, supabaseAnonKey, config.options);
            
        } catch (error) {
            console.error('[SupabaseClient] Initialization failed:', error);
            console.warn('[SupabaseClient] Supabase unavailable - app will use SQLite only');
            this.initialized = false;
            // Don't throw error here - allow app to continue with SQLite
            return;
        }
    }

    /**
     * Internal method to initialize the client
     */
    async initializeClient(supabaseUrl, supabaseAnonKey, additionalOptions = {}) {
        try {
            console.log(`[SupabaseClient] Initializing client with URL: ${supabaseUrl}`);
            
            // Create Supabase client with optimized settings for Electron
            this.client = createClient(supabaseUrl, supabaseAnonKey, {
                auth: {
                    // Use custom storage for auth tokens in Electron
                    storage: {
                        getItem: (key) => this.authStore.get(key),
                        setItem: (key, value) => this.authStore.set(key, value),
                        removeItem: (key) => this.authStore.delete(key)
                    },
                    autoRefreshToken: true,
                    persistSession: true,
                    detectSessionInUrl: false, // Electron doesn't need URL detection
                },
                realtime: {
                    // Configure for desktop environment
                    params: {
                        eventsPerSecond: 10
                    }
                },
                // Custom fetch for Electron environment
                ...(additionalOptions || {})
            });

            // Set up authentication state listener
            this.client.auth.onAuthStateChange((event, session) => {
                console.log('[SupabaseClient] Auth state change:', event);
                
                if (event === 'SIGNED_IN' && session) {
                    this.currentUser = {
                        uid: session.user.id,
                        email: session.user.email,
                        displayName: session.user.user_metadata?.display_name || session.user.email,
                        isLoggedIn: true,
                        accessToken: session.access_token,
                        refreshToken: session.refresh_token,
                        metadata: session.user.user_metadata || {}
                    };
                } else if (event === 'SIGNED_OUT') {
                    this.currentUser = null;
                    this.clearRealtimeSubscriptions();
                }

                // Notify all registered callbacks
                this.authChangeCallbacks.forEach(callback => {
                    try {
                        callback(this.currentUser);
                    } catch (error) {
                        console.error('[SupabaseClient] Error in auth change callback:', error);
                    }
                });
            });

            // Test connection with a health check
            try {
                const { data, error } = await this.client.auth.getSession();
                if (error) {
                    console.warn('[SupabaseClient] Error restoring session:', error);
                } else if (data.session) {
                    console.log('[SupabaseClient] Session restored for user:', data.session.user.email);
                }
            } catch (connectionError) {
                // Connection failed - likely local Supabase not running
                console.warn('[SupabaseClient] Connection test failed:', connectionError.message);
                console.warn('[SupabaseClient] Supabase appears to be unavailable - continuing without');
                this.initialized = false;
                return;
            }

            this.initialized = true;
            console.log('[SupabaseClient] Initialized successfully');
            
        } catch (error) {
            console.error('[SupabaseClient] Client initialization failed:', error);
            this.initialized = false;
            // Don't throw - allow app to continue with SQLite
        }
    }

    /**
     * Check if Supabase is available and initialized
     * @returns {boolean} Availability status
     */
    isAvailable() {
        return this.initialized && this.client !== null;
    }

    /**
     * Get the Supabase client instance
     * @returns {Object} Supabase client
     */
    getClient() {
        if (!this.isAvailable()) {
            throw new Error("Supabase client is not available. Use SQLite fallback instead.");
        }
        return this.client;
    }

    /**
     * Authentication Methods
     */

    /**
     * Sign in with email and password
     * @param {string} email - User email
     * @param {string} password - User password
     * @returns {Object} Authentication result
     */
    async signInWithEmail(email, password) {
        const { data, error } = await this.client.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;
        return data;
    }

    /**
     * Sign up with email and password
     * @param {string} email - User email
     * @param {string} password - User password
     * @param {Object} metadata - Additional user metadata
     * @returns {Object} Authentication result
     */
    async signUpWithEmail(email, password, metadata = {}) {
        const { data, error } = await this.client.auth.signUp({
            email,
            password,
            options: {
                data: metadata
            }
        });

        if (error) throw error;
        return data;
    }

    /**
     * Sign in with OAuth provider (Google, GitHub, etc.)
     * @param {string} provider - OAuth provider name
     * @param {Object} options - Provider-specific options
     * @returns {Object} Authentication result
     */
    async signInWithOAuth(provider, options = {}) {
        const { data, error } = await this.client.auth.signInWithOAuth({
            provider,
            options: {
                redirectTo: 'pickleglass://auth/callback',
                ...options
            }
        });

        if (error) throw error;
        return data;
    }

    /**
     * Sign out current user
     */
    async signOut() {
        const { error } = await this.client.auth.signOut();
        if (error) throw error;
    }

    /**
     * Get current user
     * @returns {Object|null} Current user object or null
     */
    getCurrentUser() {
        return this.currentUser;
    }

    /**
     * Get current user ID
     * @returns {string|null} Current user ID or null
     */
    getCurrentUserId() {
        return this.currentUser?.uid || null;
    }

    /**
     * Register callback for authentication state changes
     * @param {Function} callback - Callback function
     */
    onAuthStateChange(callback) {
        this.authChangeCallbacks.add(callback);
        
        // Return unsubscribe function
        return () => {
            this.authChangeCallbacks.delete(callback);
        };
    }

    /**
     * Database Methods with Encryption Support
     */

    /**
     * Create encrypted converter for sensitive fields
     * @param {Array} encryptFields - Fields to encrypt
     * @returns {Object} Converter object with encryption/decryption
     */
    createEncryptedConverter(encryptFields = []) {
        return {
            encrypt: (data) => {
                if (!data || typeof data !== 'object') return data;
                
                const encrypted = { ...data };
                encryptFields.forEach(field => {
                    if (encrypted[field] !== undefined && encrypted[field] !== null) {
                        encrypted[field] = encryptionService.encrypt(encrypted[field]);
                    }
                });
                return encrypted;
            },
            
            decrypt: (data) => {
                if (!data || typeof data !== 'object') return data;
                
                const decrypted = { ...data };
                encryptFields.forEach(field => {
                    if (decrypted[field] && typeof decrypted[field] === 'string') {
                        try {
                            decrypted[field] = encryptionService.decrypt(decrypted[field]);
                        } catch (error) {
                            console.warn(`[SupabaseClient] Failed to decrypt field ${field}:`, error);
                        }
                    }
                });
                return decrypted;
            }
        };
    }

    /**
     * Database query with automatic user context and encryption
     * @param {string} table - Table name
     * @param {Array} encryptFields - Fields to encrypt/decrypt
     * @returns {Object} Query builder with encryption support
     */
    from(table, encryptFields = []) {
        const converter = this.createEncryptedConverter(encryptFields);
        const query = this.client.from(table);
        
        return {
            // SELECT operations
            select: (columns = '*') => {
                return {
                    ...query.select(columns),
                    then: async (resolve, reject) => {
                        try {
                            const { data, error } = await query.select(columns);
                            if (error) throw error;
                            
                            const decryptedData = Array.isArray(data) 
                                ? data.map(row => converter.decrypt(row))
                                : converter.decrypt(data);
                            
                            resolve({ data: decryptedData, error: null });
                        } catch (error) {
                            reject(error);
                        }
                    }
                };
            },

            // INSERT operations
            insert: (data) => {
                const encryptedData = Array.isArray(data)
                    ? data.map(row => converter.encrypt(row))
                    : converter.encrypt(data);
                
                return query.insert(encryptedData);
            },

            // UPDATE operations
            update: (data) => {
                const encryptedData = converter.encrypt(data);
                return query.update(encryptedData);
            },

            // DELETE operations
            delete: () => query.delete(),

            // Query filters
            eq: (column, value) => query.eq(column, value),
            neq: (column, value) => query.neq(column, value),
            gt: (column, value) => query.gt(column, value),
            gte: (column, value) => query.gte(column, value),
            lt: (column, value) => query.lt(column, value),
            lte: (column, value) => query.lte(column, value),
            like: (column, pattern) => query.like(column, pattern),
            ilike: (column, pattern) => query.ilike(column, pattern),
            is: (column, value) => query.is(column, value),
            in: (column, values) => query.in(column, values),
            contains: (column, value) => query.contains(column, value),
            containedBy: (column, value) => query.containedBy(column, value),
            rangeGt: (column, range) => query.rangeGt(column, range),
            rangeGte: (column, range) => query.rangeGte(column, range),
            rangeLt: (column, range) => query.rangeLt(column, range),
            rangeLte: (column, range) => query.rangeLte(column, range),
            rangeAdjacent: (column, range) => query.rangeAdjacent(column, range),
            overlaps: (column, value) => query.overlaps(column, value),
            textSearch: (column, query_text, config) => query.textSearch(column, query_text, config),
            match: (query_obj) => query.match(query_obj),
            not: (column, operator, value) => query.not(column, operator, value),
            or: (filters) => query.or(filters),
            filter: (column, operator, value) => query.filter(column, operator, value),

            // Ordering and limiting
            order: (column, options) => query.order(column, options),
            limit: (count) => query.limit(count),
            range: (from, to) => query.range(from, to),
            single: () => query.single(),
            maybeSingle: () => query.maybeSingle(),

            // Execute query
            then: (resolve, reject) => query.then(resolve, reject),
            catch: (onrejected) => query.catch(onrejected)
        };
    }

    /**
     * Real-time subscriptions
     */

    /**
     * Subscribe to real-time changes on a table
     * @param {string} table - Table name
     * @param {string} event - Event type ('*', 'INSERT', 'UPDATE', 'DELETE')
     * @param {Function} callback - Callback function
     * @param {Object} filter - Optional filter
     * @returns {Object} Subscription object
     */
    subscribe(table, event = '*', callback, filter = {}) {
        const subscriptionId = `${table}_${event}_${Date.now()}`;
        
        let channel = this.client.channel(subscriptionId);
        
        if (Object.keys(filter).length > 0) {
            channel = channel.on('postgres_changes', {
                event,
                schema: 'public',
                table,
                filter: Object.entries(filter).map(([key, value]) => `${key}=eq.${value}`).join(',')
            }, callback);
        } else {
            channel = channel.on('postgres_changes', {
                event,
                schema: 'public',
                table
            }, callback);
        }

        channel.subscribe();
        
        this.realtimeSubscriptions.set(subscriptionId, channel);
        
        return {
            subscriptionId,
            unsubscribe: () => {
                channel.unsubscribe();
                this.realtimeSubscriptions.delete(subscriptionId);
            }
        };
    }

    /**
     * Clear all real-time subscriptions
     */
    clearRealtimeSubscriptions() {
        this.realtimeSubscriptions.forEach((channel) => {
            channel.unsubscribe();
        });
        this.realtimeSubscriptions.clear();
    }

    /**
     * Utility Methods
     */

    /**
     * Execute RPC (Remote Procedure Call) function
     * @param {string} functionName - Function name
     * @param {Object} params - Function parameters
     * @returns {Object} Function result
     */
    async rpc(functionName, params = {}) {
        const { data, error } = await this.client.rpc(functionName, params);
        if (error) throw error;
        return data;
    }

    /**
     * Health check for Supabase connection
     * @returns {boolean} Connection status
     */
    async healthCheck() {
        if (!this.isAvailable()) {
            return false;
        }
        
        try {
            // Try a simple query that should always work
            const { error } = await this.client.from('schema_migrations').select('version').limit(1);
            return !error;
        } catch (error) {
            console.error('[SupabaseClient] Health check failed:', error);
            return false;
        }
    }

    /**
     * Get connection status
     * @returns {Object} Status information
     */
    getStatus() {
        return {
            initialized: this.initialized,
            authenticated: !!this.currentUser,
            user: this.currentUser,
            subscriptions: this.realtimeSubscriptions.size
        };
    }

    /**
     * Batch operations for efficient database operations
     */
    async transaction(operations) {
        const results = [];
        for (const operation of operations) {
            try {
                const result = await operation();
                results.push({ success: true, data: result });
            } catch (error) {
                results.push({ success: false, error });
            }
        }
        return results;
    }

    /**
     * Clean up resources
     */
    async cleanup() {
        this.clearRealtimeSubscriptions();
        this.authChangeCallbacks.clear();
        
        if (this.client) {
            // Supabase client cleanup if needed
            this.client = null;
        }
        
        this.initialized = false;
        console.log('[SupabaseClient] Cleanup completed');
    }
}

// Create singleton instance
const supabaseClient = new SupabaseClient();

module.exports = {
    supabaseClient,
    SupabaseClient,
    
    // Convenience methods for backward compatibility
    initializeSupabase: (config) => supabaseClient.initialize(config),
    getSupabaseClient: () => supabaseClient.getClient(),
    getSupabaseAuth: () => supabaseClient,
    getSupabaseInstance: () => supabaseClient
};