const BaseSupabaseRepository = require('./baseRepository');
const { v4: uuidv4 } = require('uuid');

/**
 * Supabase Session Repository
 * 
 * Handles session management using Supabase PostgreSQL backend.
 * Maintains compatibility with the existing Firebase session repository API.
 * 
 * Features:
 * - Session creation and management
 * - Active session handling
 * - Session type promotion (ask -> listen)
 * - Cascading deletes for related data
 * - Real-time session updates
 */

class SupabaseSessionRepository extends BaseSupabaseRepository {
    constructor() {
        super('sessions', ['title'], {
            autoTimestamps: true,
            userContext: true,
            auditLog: true
        });
    }

    /**
     * Create a new session
     * @param {string} uid - User ID
     * @param {string} type - Session type ('ask' or 'listen')
     * @returns {string} Session ID
     */
    async create(uid, type = 'ask') {
        try {
            const sessionId = uuidv4();
            const now = new Date().toISOString();
            
            const sessionData = {
                id: sessionId,
                uid: uid,
                title: `Session @ ${new Date().toLocaleTimeString()}`,
                session_type: type,
                started_at: now,
                updated_at: now,
                ended_at: null,
                sync_state: 'clean',
                metadata: {}
            };

            const { data, error } = await this.query()
                .insert(sessionData)
                .select()
                .single();

            if (error) throw error;

            console.log(`[SupabaseSessionRepository] Created session ${sessionId} for user ${uid}`);
            this.logOperation('create', { sessionId, uid, type });
            
            return sessionId;
        } catch (error) {
            this.handleError(error, 'create', { uid, type });
        }
    }

    /**
     * Get all sessions for a user, ordered by most recent first
     * @param {string} uid - User ID
     * @returns {Array} User's sessions
     */
    async getAllByUserId(uid) {
        try {
            const { data, error } = await this.query()
                .select('*')
                .eq('uid', uid)
                .order('started_at', { ascending: false });

            if (error) throw error;

            this.logOperation('getAllByUserId', { 
                uid, 
                sessionCount: data?.length || 0 
            });
            
            return data || [];
        } catch (error) {
            this.handleError(error, 'getAllByUserId', { uid });
        }
    }

    /**
     * Update session title
     * @param {string} id - Session ID
     * @param {string} title - New title
     * @returns {Object} Update result
     */
    async updateTitle(id, title) {
        try {
            const { data, error } = await this.query()
                .update({ 
                    title: title,
                    updated_at: new Date().toISOString()
                })
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;

            this.logOperation('updateTitle', { sessionId: id, title });
            return { changes: 1, data };
        } catch (error) {
            this.handleError(error, 'updateTitle', { id, title });
        }
    }

    /**
     * Delete session and all related data (transcripts, AI messages, summaries)
     * @param {string} id - Session ID
     * @returns {Object} Success status
     */
    async deleteWithRelatedData(id) {
        try {
            // In PostgreSQL, we rely on CASCADE foreign key constraints
            // which will automatically delete related records
            const { error } = await this.query()
                .delete()
                .eq('id', id);

            if (error) throw error;

            this.logOperation('deleteWithRelatedData', { sessionId: id });
            return { success: true };
        } catch (error) {
            this.handleError(error, 'deleteWithRelatedData', { id });
        }
    }

    /**
     * End a session by setting ended_at timestamp
     * @param {string} id - Session ID
     * @returns {Object} Update result
     */
    async end(id) {
        try {
            const { data, error } = await this.query()
                .update({ 
                    ended_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;

            this.logOperation('end', { sessionId: id });
            return { changes: 1, data };
        } catch (error) {
            this.handleError(error, 'end', { id });
        }
    }

    /**
     * Update session type
     * @param {string} id - Session ID
     * @param {string} type - New session type
     * @returns {Object} Update result
     */
    async updateType(id, type) {
        try {
            const { data, error } = await this.query()
                .update({ 
                    session_type: type,
                    updated_at: new Date().toISOString()
                })
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;

            this.logOperation('updateType', { sessionId: id, type });
            return { changes: 1, data };
        } catch (error) {
            this.handleError(error, 'updateType', { id, type });
        }
    }

    /**
     * Touch session to update last activity timestamp
     * @param {string} id - Session ID
     * @returns {Object} Update result
     */
    async touch(id) {
        try {
            const { data, error } = await this.query()
                .update({ updated_at: new Date().toISOString() })
                .eq('id', id)
                .select()
                .single();

            if (error) throw error;

            this.logOperation('touch', { sessionId: id });
            return { changes: 1, data };
        } catch (error) {
            this.handleError(error, 'touch', { id });
        }
    }

    /**
     * Get or create active session for user
     * Finds an existing active session or creates a new one
     * Promotes session type from 'ask' to 'listen' if needed
     * @param {string} uid - User ID
     * @param {string} requestedType - Requested session type
     * @returns {string} Session ID
     */
    async getOrCreateActive(uid, requestedType = 'ask') {
        try {
            // Find active session (no ended_at timestamp)
            const { data: activeSessions, error: findError } = await this.query()
                .select('*')
                .eq('uid', uid)
                .is('ended_at', null)
                .order('started_at', { ascending: false })
                .limit(1);

            if (findError) throw findError;

            if (activeSessions && activeSessions.length > 0) {
                const activeSession = activeSessions[0];
                
                console.log(`[SupabaseSessionRepository] Found active session ${activeSession.id}`);
                
                // Update timestamp and promote type if needed
                const updates = { updated_at: new Date().toISOString() };
                
                if (activeSession.session_type === 'ask' && requestedType === 'listen') {
                    updates.session_type = 'listen';
                    console.log(`[SupabaseSessionRepository] Promoted session ${activeSession.id} to 'listen' type.`);
                }
                
                const { error: updateError } = await this.query()
                    .update(updates)
                    .eq('id', activeSession.id);

                if (updateError) throw updateError;

                this.logOperation('getOrCreateActive', { 
                    sessionId: activeSession.id, 
                    found: true,
                    promoted: updates.session_type !== undefined
                });
                
                return activeSession.id;
            } else {
                // No active session found, create new one
                console.log(`[SupabaseSessionRepository] No active session for user ${uid}. Creating new.`);
                
                const sessionId = await this.create(uid, requestedType);
                
                this.logOperation('getOrCreateActive', { 
                    sessionId, 
                    found: false,
                    created: true
                });
                
                return sessionId;
            }
        } catch (error) {
            this.handleError(error, 'getOrCreateActive', { uid, requestedType });
        }
    }

    /**
     * End all active sessions for a user
     * @param {string} uid - User ID
     * @returns {Object} Operation result
     */
    async endAllActiveSessions(uid) {
        try {
            const now = new Date().toISOString();
            
            // Update all active sessions for the user
            const { data, error } = await this.query()
                .update({ 
                    ended_at: now,
                    updated_at: now
                })
                .eq('uid', uid)
                .is('ended_at', null)
                .select('id');

            if (error) throw error;

            const changeCount = data?.length || 0;
            
            console.log(`[SupabaseSessionRepository] Ended ${changeCount} active session(s) for user ${uid}.`);
            
            this.logOperation('endAllActiveSessions', { 
                uid, 
                sessionCount: changeCount 
            });
            
            return { changes: changeCount };
        } catch (error) {
            this.handleError(error, 'endAllActiveSessions', { uid });
        }
    }

    /**
     * Get active sessions for a user
     * @param {string} uid - User ID
     * @returns {Array} Active sessions
     */
    async getActiveSessionsByUserId(uid) {
        try {
            const { data, error } = await this.query()
                .select('*')
                .eq('uid', uid)
                .is('ended_at', null)
                .order('started_at', { ascending: false });

            if (error) throw error;

            this.logOperation('getActiveSessionsByUserId', { 
                uid, 
                activeSessionCount: data?.length || 0 
            });
            
            return data || [];
        } catch (error) {
            this.handleError(error, 'getActiveSessionsByUserId', { uid });
        }
    }

    /**
     * Get sessions by type for a user
     * @param {string} uid - User ID
     * @param {string} type - Session type
     * @returns {Array} Sessions of specified type
     */
    async getSessionsByType(uid, type) {
        return this.find({ uid, session_type: type }, {
            order: { column: 'started_at', ascending: false }
        });
    }

    /**
     * Get recent sessions for a user
     * @param {string} uid - User ID
     * @param {number} limit - Number of sessions to return
     * @returns {Array} Recent sessions
     */
    async getRecentSessions(uid, limit = 10) {
        return this.find({ uid }, {
            order: { column: 'started_at', ascending: false },
            limit
        });
    }

    /**
     * Search sessions by title
     * @param {string} uid - User ID
     * @param {string} searchTerm - Search term
     * @returns {Array} Matching sessions
     */
    async searchByTitle(uid, searchTerm) {
        try {
            const { data, error } = await this.query()
                .select('*')
                .eq('uid', uid)
                .ilike('title', `%${searchTerm}%`)
                .order('started_at', { ascending: false });

            if (error) throw error;

            this.logOperation('searchByTitle', { 
                uid, 
                searchTerm,
                resultCount: data?.length || 0 
            });
            
            return data || [];
        } catch (error) {
            this.handleError(error, 'searchByTitle', { uid, searchTerm });
        }
    }

    /**
     * Get session statistics for a user
     * @param {string} uid - User ID
     * @returns {Object} Session statistics
     */
    async getSessionStats(uid) {
        try {
            // Use RPC function for complex aggregation
            const stats = await this.callFunction('get_user_session_stats', { user_id: uid });
            
            this.logOperation('getSessionStats', { uid });
            
            return stats || {
                total_sessions: 0,
                active_sessions: 0,
                ask_sessions: 0,
                listen_sessions: 0,
                total_duration: 0
            };
        } catch (error) {
            // Fallback to basic stats if RPC not available
            console.warn('[SupabaseSessionRepository] RPC function not available, using basic stats');
            
            const [total, active, askSessions, listenSessions] = await Promise.all([
                this.count({ uid }),
                this.count({ uid, ended_at: null }),
                this.count({ uid, session_type: 'ask' }),
                this.count({ uid, session_type: 'listen' })
            ]);

            return {
                total_sessions: total,
                active_sessions: active,
                ask_sessions: askSessions,
                listen_sessions: listenSessions,
                total_duration: 0 // Would need to calculate from timestamps
            };
        }
    }

    /**
     * Subscribe to session changes for a user
     * @param {string} uid - User ID
     * @param {Function} callback - Callback function
     * @returns {Object} Subscription object
     */
    subscribeToUserSessions(uid, callback) {
        return this.subscribe('*', callback, { uid });
    }

    /**
     * Subscribe to specific session changes
     * @param {string} sessionId - Session ID
     * @param {Function} callback - Callback function
     * @returns {Object} Subscription object
     */
    subscribeToSession(sessionId, callback) {
        return this.subscribe('*', callback, { id: sessionId });
    }
}

module.exports = SupabaseSessionRepository;