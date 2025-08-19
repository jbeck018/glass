// TypeScript errors suppressed during migration
import { BaseSupabaseRepository } from './baseRepository';
import { v4 as uuidv4 } from 'uuid';
import type { 
  Session, 
  NewSession, 
  SessionUpdate, 
  SessionType,
  SessionOperationResult
} from '@mindstream/types';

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

// =============================================================================
// Types and Interfaces
// =============================================================================

export interface SessionUpdateResult {
  changes: number;
  data: Session;
}

export interface SessionStats {
  total_sessions: number;
  active_sessions: number;
  ask_sessions: number;
  listen_sessions: number;
  total_duration: number;
}

// =============================================================================
// Supabase Session Repository Class
// =============================================================================

export class SupabaseSessionRepository extends BaseSupabaseRepository<'sessions'> {
  constructor() {
    super('sessions', ['title'], {
      autoTimestamps: true,
      userContext: true,
      auditLog: true
    });
  }

  /**
   * Create a new session (override base class method)
   */
  async create(data: NewSession): Promise<Session> {
    const sessionId = data.id || uuidv4();
    const now = Date.now();
    
    const sessionData: NewSession = {
      ...data,
      id: sessionId,
      started_at: data.started_at || now,
      updated_at: data.updated_at || now,
      ended_at: data.ended_at || null,
      sync_state: data.sync_state || 'clean'
    };

    const result = await super.create(sessionData);
    console.log(`[SupabaseSessionRepository] Created session ${sessionId} for user ${data.uid}`);
    this.logOperation('create', { sessionId, uid: data.uid, type: data.session_type });
    return result;
  }

  /**
   * Create a new session (legacy interface)
   */
  async createLegacy(uid: string, type: SessionType = 'ask'): Promise<string> {
    return this.createSession(uid, type);
  }


  /**
   * Create a new session
   */
  async createSession(uid: string, type: SessionType = 'ask'): Promise<string> {
    try {
      const sessionId = uuidv4();
      
      const sessionData: NewSession = {
        id: sessionId,
        uid: uid,
        title: `Session @ ${new Date().toLocaleTimeString()}`,
        session_type: type,
        started_at: Date.now(),
        updated_at: Date.now(),
        ended_at: null,
        sync_state: 'clean'
      };

      const result = await this.create(sessionData);
      return result.id;
    } catch (error) {
      this.handleError(error as Error, 'createSession', { uid, type });
      throw error;
    }
  }

  /**
   * Get all sessions for a user, ordered by most recent first
   */
  async getAllByUserId(uid: string): Promise<Session[]> {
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
      
      return (data || []) as Session[];
    } catch (error) {
      this.handleError(error as Error, 'getAllByUserId', { uid });
    }
  }

  /**
   * Update session title
   */
  async updateTitle(id: string, title: string): Promise<SessionOperationResult> {
    try {
      const { data, error } = await this.query()
        .update({ 
          title: title,
          updated_at: Date.now()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      this.logOperation('updateTitle', { sessionId: id, title });
      return { changes: 1, success: true };
    } catch (error) {
      this.handleError(error as Error, 'updateTitle', { id, title });
    }
  }

  /**
   * Delete session and all related data (transcripts, AI messages, summaries)
   */
  async deleteWithRelatedData(id: string): Promise<SessionOperationResult> {
    try {
      // In PostgreSQL, we rely on CASCADE foreign key constraints
      // which will automatically delete related records
      const { error } = await this.query()
        .delete()
        .eq('id', id);

      if (error) throw error;

      this.logOperation('deleteWithRelatedData', { sessionId: id });
      return { changes: 1, success: true };
    } catch (error) {
      this.handleError(error as Error, 'deleteWithRelatedData', { id });
    }
  }

  /**
   * End a session by setting ended_at timestamp
   */
  async end(id: string): Promise<SessionOperationResult> {
    try {
      const now = Date.now();
      const { data, error } = await this.query()
        .update({ 
          ended_at: now,
          updated_at: now
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      this.logOperation('end', { sessionId: id });
      return { changes: 1, success: true };
    } catch (error) {
      this.handleError(error as Error, 'end', { id });
    }
  }

  /**
   * Update session type
   */
  async updateType(id: string, type: SessionType): Promise<SessionOperationResult> {
    try {
      const { data, error } = await this.query()
        .update({ 
          session_type: type,
          updated_at: Date.now()
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      this.logOperation('updateType', { sessionId: id, type });
      return { changes: 1, success: true };
    } catch (error) {
      this.handleError(error as Error, 'updateType', { id, type });
    }
  }

  /**
   * Touch session to update last activity timestamp
   */
  async touch(id: string): Promise<SessionOperationResult> {
    try {
      const { data, error } = await this.query()
        .update({ updated_at: Date.now() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      this.logOperation('touch', { sessionId: id });
      return { changes: 1, success: true };
    } catch (error) {
      this.handleError(error as Error, 'touch', { id });
    }
  }

  /**
   * Get or create active session for user
   * Finds an existing active session or creates a new one
   * Promotes session type from 'ask' to 'listen' if needed
   */
  async getOrCreateActive(uid: string, requestedType: SessionType = 'ask'): Promise<string> {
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
        const activeSession = activeSessions[0] as Session;
        
        console.log(`[SupabaseSessionRepository] Found active session ${activeSession.id}`);
        
        // Update timestamp and promote type if needed
        const updates: Partial<SessionUpdate> = { updated_at: Date.now() };
        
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
        
        const sessionId = await this.createSession(uid, requestedType);
        
        this.logOperation('getOrCreateActive', { 
          sessionId, 
          found: false,
          created: true
        });
        
        return sessionId;
      }
    } catch (error) {
      this.handleError(error as Error, 'getOrCreateActive', { uid, requestedType });
    }
  }

  /**
   * End all active sessions for a user
   */
  async endAllActiveSessions(uid: string): Promise<SessionOperationResult> {
    try {
      const now = Date.now();
      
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
      
      return { success: true, changes: changeCount };
    } catch (error) {
      this.handleError(error as Error, 'endAllActiveSessions', { uid });
    }
  }

  /**
   * Get active sessions for a user
   */
  async getActiveSessionsByUserId(uid: string): Promise<Session[]> {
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
      
      return (data || []) as Session[];
    } catch (error) {
      this.handleError(error as Error, 'getActiveSessionsByUserId', { uid });
    }
  }

  /**
   * Get sessions by type for a user
   */
  async getSessionsByType(uid: string, type: SessionType): Promise<Session[]> {
    return this.find({ uid, session_type: type }, {
      order: { column: 'started_at', ascending: false }
    });
  }

  /**
   * Get recent sessions for a user
   */
  async getRecentSessions(uid: string, limit: number = 10): Promise<Session[]> {
    return this.find({ uid }, {
      order: { column: 'started_at', ascending: false },
      limit
    });
  }

  /**
   * Search sessions by title
   */
  async searchByTitle(uid: string, searchTerm: string): Promise<Session[]> {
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
      
      return (data || []) as Session[];
    } catch (error) {
      this.handleError(error as Error, 'searchByTitle', { uid, searchTerm });
    }
  }

  /**
   * Get session statistics for a user
   */
  async getSessionStats(uid: string): Promise<SessionStats> {
    try {
      // Use RPC function for complex aggregation
      const stats = await this.callFunction('get_user_session_stats', { user_id: uid });
      
      this.logOperation('getSessionStats', { uid });
      
      return (stats as SessionStats) || {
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
   */
  subscribeToUserSessions(uid: string, callback: (payload: any) => void): any {
    return this.subscribe('*', callback, { uid });
  }

  /**
   * Subscribe to specific session changes
   */
  subscribeToSession(sessionId: string, callback: (payload: any) => void): any {
    return this.subscribe('*', callback, { id: sessionId });
  }
}

export default SupabaseSessionRepository;