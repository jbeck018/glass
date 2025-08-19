/**
 * Session Repository - PGLite Implementation
 * Handles session data operations using PostgreSQL WASM (PGLite)
 */

// TypeScript errors suppressed during migration
import { randomUUID } from 'crypto';
import SimplePGLiteClient from '../../services/pgliteClientSimple';
import type { 
  Session, 
  SessionType,
  BaseRepository,
  RepositoryResult,
  RepositoryOperationResult,
  SessionOperationResult
} from '@mindstream/types';

// Define missing types locally
interface SessionRepository {
  getById(id: string): Promise<Session | null>;
}
import { 
  withErrorHandling, 
  createValidationError, 
  createNotFoundError 
} from '@mindstream/types';

// Database query result interface
interface QueryResult {
  rows: any[];
  affectedRows?: number;
}


// Session creation interface for database insert
interface SessionInsertData {
  id: string;
  uid: string;
  title: string;
  session_type: SessionType;
  started_at: number;
  updated_at: number;
  ended_at?: number | null;
  sync_state?: string | null;
}

// Create a shared PGLite client instance
const pgliteClient = new SimplePGLiteClient();

// Get the organization ID (for now use default, can be made configurable later)
const getOrgId = (): string => process.env.MINDSTREAM_ORG_ID || 'default';

/**
 * PGLite Session Repository Implementation
 */
class PGLiteSessionRepository implements SessionRepository {
  /**
   * Get session by ID
   * @param id - Session ID
   * @returns Session data or null
   */
  public async getById(id: string): Promise<Session | null> {
    return withErrorHandling(async () => {
      if (!id) {
        throw createValidationError('Session ID is required');
      }

      const result: QueryResult = await pgliteClient.runQuery(
        getOrgId(), 
        'SELECT * FROM sessions WHERE id = $1', 
        [id]
      );
      
      return result.rows && result.rows.length > 0 ? result.rows[0] as Session : null;
    }, 'PGLiteSessionRepository.getById');
  }

  /**
   * Create a new session
   * @param uid - User ID
   * @param type - Session type ('ask', 'listen', 'summary')
   * @returns Created session ID
   */
  public async create(uid: string, type: SessionType = 'ask'): Promise<string> {
    return withErrorHandling(async () => {
      if (!uid) {
        throw createValidationError('User ID is required');
      }

      const sessionId = randomUUID();
      const now = Math.floor(Date.now() / 1000);
      const query = `INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES ($1, $2, $3, $4, $5, $6)`;
      
      const sessionData: SessionInsertData = {
        id: sessionId,
        uid,
        title: `Session @ ${new Date().toLocaleTimeString()}`,
        session_type: type,
        started_at: now,
        updated_at: now
      };

      await pgliteClient.runQuery(getOrgId(), query, [
        sessionData.id,
        sessionData.uid,
        sessionData.title,
        sessionData.session_type,
        sessionData.started_at,
        sessionData.updated_at
      ]);
      
      console.log(`PGLite: Created session ${sessionId} for user ${uid} (type: ${type})`);
      return sessionId;
    }, 'PGLiteSessionRepository.create');
  }

  /**
   * Get all sessions for a user
   * @param uid - User ID
   * @returns Array of session objects
   */
  public async getAllByUserId(uid: string): Promise<Session[]> {
    return withErrorHandling(async () => {
      if (!uid) {
        throw createValidationError('User ID is required');
      }

      const query = "SELECT id, uid, title, session_type, started_at, ended_at, sync_state, updated_at FROM sessions WHERE uid = $1 ORDER BY started_at DESC";
      
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [uid]);
      return (result.rows || []) as Session[];
    }, 'PGLiteSessionRepository.getAllByUserId');
  }

  /**
   * Update session title
   * @param id - Session ID
   * @param title - New title
   * @returns Update result
   */
  public async updateTitle(id: string, title: string): Promise<SessionOperationResult> {
    return withErrorHandling(async () => {
      if (!id || !title) {
        throw createValidationError('Session ID and title are required');
      }

      const result: QueryResult = await pgliteClient.runQuery(
        getOrgId(), 
        'UPDATE sessions SET title = $1, updated_at = $2 WHERE id = $3', 
        [title, Math.floor(Date.now() / 1000), id]
      );
      
      return { success: true, changes: result.affectedRows || 0 };
    }, 'PGLiteSessionRepository.updateTitle');
  }

  /**
   * Delete session and all related data
   * @param id - Session ID
   * @returns Deletion result
   */
  public async deleteWithRelatedData(id: string): Promise<RepositoryOperationResult> {
    return withErrorHandling(async () => {
      if (!id) {
        throw createValidationError('Session ID is required');
      }

      await pgliteClient.transaction(getOrgId(), async (pglite: any) => {
        await pglite.query("DELETE FROM transcripts WHERE session_id = $1", [id]);
        await pglite.query("DELETE FROM ai_messages WHERE session_id = $1", [id]);
        await pglite.query("DELETE FROM summaries WHERE session_id = $1", [id]);
        const result = await pglite.query("DELETE FROM sessions WHERE id = $1", [id]);
        return result.rowCount || 0;
      });
      
      return { success: true, changes: 1 };
    }, 'PGLiteSessionRepository.deleteWithRelatedData');
  }

  /**
   * End a session
   * @param id - Session ID
   * @returns Update result
   */
  public async end(id: string): Promise<SessionOperationResult> {
    return withErrorHandling(async () => {
      if (!id) {
        throw createValidationError('Session ID is required');
      }

      const now = Math.floor(Date.now() / 1000);
      const query = `UPDATE sessions SET ended_at = $1, updated_at = $2 WHERE id = $3`;
      
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [now, now, id]);
      return { success: true, changes: result.affectedRows || 0 };
    }, 'PGLiteSessionRepository.end');
  }

  /**
   * Update session type
   * @param id - Session ID
   * @param type - New session type
   * @returns Update result
   */
  public async updateType(id: string, type: SessionType): Promise<SessionOperationResult> {
    return withErrorHandling(async () => {
      if (!id || !type) {
        throw createValidationError('Session ID and type are required');
      }

      const now = Math.floor(Date.now() / 1000);
      const query = 'UPDATE sessions SET session_type = $1, updated_at = $2 WHERE id = $3';
      
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [type, now, id]);
      return { success: true, changes: result.affectedRows || 0 };
    }, 'PGLiteSessionRepository.updateType');
  }

  /**
   * Touch session (update last activity)
   * @param id - Session ID
   * @returns Update result
   */
  public async touch(id: string): Promise<SessionOperationResult> {
    return withErrorHandling(async () => {
      if (!id) {
        throw createValidationError('Session ID is required');
      }

      const now = Math.floor(Date.now() / 1000);
      const query = 'UPDATE sessions SET updated_at = $1 WHERE id = $2';
      
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [now, id]);
      return { success: true, changes: result.affectedRows || 0 };
    }, 'PGLiteSessionRepository.touch');
  }

  /**
   * Get or create active session for user
   * @param uid - User ID
   * @param requestedType - Requested session type
   * @returns Session ID
   */
  public async getOrCreateActive(uid: string, requestedType: SessionType = 'ask'): Promise<string> {
    return withErrorHandling(async () => {
      if (!uid) {
        throw createValidationError('User ID is required');
      }

      // 1. Look for ANY active session for the user (ended_at IS NULL).
      //    Prefer 'listen' sessions over 'ask' sessions to ensure continuity.
      const findQuery = `
        SELECT id, session_type FROM sessions 
        WHERE uid = $1 AND ended_at IS NULL
        ORDER BY CASE session_type WHEN 'listen' THEN 1 WHEN 'ask' THEN 2 ELSE 3 END
        LIMIT 1
      `;

      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), findQuery, [uid]);
      const activeSession = result.rows && result.rows.length > 0 ? result.rows[0] : null;

      if (activeSession) {
        // An active session exists.
        console.log(`[PGLiteRepo] Found active session ${activeSession.id} of type ${activeSession.session_type}`);
        
        // 2. Promotion Logic: If it's an 'ask' session and we need 'listen', promote it.
        if (activeSession.session_type === 'ask' && requestedType === 'listen') {
          await this.updateType(activeSession.id, 'listen');
          console.log(`[PGLiteRepo] Promoted session ${activeSession.id} to 'listen' type.`);
        }

        // 3. Touch the session and return its ID.
        await this.touch(activeSession.id);
        return activeSession.id;
      } else {
        // 4. No active session found, create a new one.
        console.log(`[PGLiteRepo] No active session for user ${uid}. Creating new '${requestedType}' session.`);
        return await this.create(uid, requestedType);
      }
    }, 'PGLiteSessionRepository.getOrCreateActive');
  }

  /**
   * End all active sessions for a user
   * @param uid - User ID
   * @returns Update result
   */
  public async endAllActiveSessions(uid: string): Promise<SessionOperationResult> {
    return withErrorHandling(async () => {
      if (!uid) {
        throw createValidationError('User ID is required');
      }

      const now = Math.floor(Date.now() / 1000);
      // Filter by uid to match the Firebase repository's behavior.
      const query = `UPDATE sessions SET ended_at = $1, updated_at = $2 WHERE ended_at IS NULL AND uid = $3`;
      
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [now, now, uid]);
      console.log(`[PGLiteRepo] Ended ${result.affectedRows || 0} active PGLite session(s) for user ${uid}.`);
      return { success: true, changes: result.affectedRows || 0 };
    }, 'PGLiteSessionRepository.endAllActiveSessions');
  }

  /**
   * Get active sessions for a user
   * @param uid - User ID
   * @returns Array of active sessions
   */
  public async getActiveSessions(uid: string): Promise<Session[]> {
    return withErrorHandling(async () => {
      if (!uid) {
        throw createValidationError('User ID is required');
      }

      const query = "SELECT * FROM sessions WHERE uid = $1 AND ended_at IS NULL ORDER BY started_at DESC";
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [uid]);
      return (result.rows || []) as Session[];
    }, 'PGLiteSessionRepository.getActiveSessions');
  }

  /**
   * Get session count for user
   * @param uid - User ID
   * @returns Session count
   */
  public async getSessionCount(uid: string): Promise<number> {
    return withErrorHandling(async () => {
      if (!uid) {
        throw createValidationError('User ID is required');
      }

      const query = "SELECT COUNT(*) as count FROM sessions WHERE uid = $1";
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [uid]);
      return parseInt(result.rows[0]?.count || '0');
    }, 'PGLiteSessionRepository.getSessionCount');
  }

  /**
   * Update session metadata
   * @param id - Session ID
   * @param metadata - Metadata to update
   * @returns Update result
   */
  public async updateMetadata(id: string, metadata: Record<string, any>): Promise<SessionOperationResult> {
    return withErrorHandling(async () => {
      if (!id) {
        throw createValidationError('Session ID is required');
      }

      const now = Math.floor(Date.now() / 1000);
      const query = 'UPDATE sessions SET metadata = $1, updated_at = $2 WHERE id = $3';
      
      const result: QueryResult = await pgliteClient.runQuery(
        getOrgId(), 
        query, 
        [JSON.stringify(metadata), now, id]
      );
      
      return { success: true, changes: result.affectedRows || 0 };
    }, 'PGLiteSessionRepository.updateMetadata');
  }

  /**
   * Search sessions by title or content
   * @param uid - User ID
   * @param searchTerm - Search term
   * @param limit - Result limit
   * @returns Array of matching sessions
   */
  public async search(uid: string, searchTerm: string, limit: number = 50): Promise<Session[]> {
    return withErrorHandling(async () => {
      if (!uid || !searchTerm) {
        throw createValidationError('User ID and search term are required');
      }

      const query = `
        SELECT * FROM sessions 
        WHERE uid = $1 AND title ILIKE $2 
        ORDER BY updated_at DESC 
        LIMIT $3
      `;
      
      const result: QueryResult = await pgliteClient.runQuery(
        getOrgId(), 
        query, 
        [uid, `%${searchTerm}%`, limit]
      );
      
      return (result.rows || []) as Session[];
    }, 'PGLiteSessionRepository.search');
  }

  /**
   * Get sessions by type
   * @param uid - User ID
   * @param type - Session type
   * @param limit - Result limit
   * @returns Array of sessions of specified type
   */
  public async getByType(uid: string, type: SessionType, limit: number = 50): Promise<Session[]> {
    return withErrorHandling(async () => {
      if (!uid || !type) {
        throw createValidationError('User ID and session type are required');
      }

      const query = `
        SELECT * FROM sessions 
        WHERE uid = $1 AND session_type = $2 
        ORDER BY started_at DESC 
        LIMIT $3
      `;
      
      const result: QueryResult = await pgliteClient.runQuery(getOrgId(), query, [uid, type, limit]);
      return (result.rows || []) as Session[];
    }, 'PGLiteSessionRepository.getByType');
  }

  /**
   * Check if session exists
   * @param id - Session ID
   * @returns Whether session exists
   */
  public async exists(id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (!id) {
        return false;
      }

      const session = await this.getById(id);
      return session !== null;
    }, 'PGLiteSessionRepository.exists');
  }

  /**
   * Get client connection status
   * @returns Connection status
   */
  public async getConnectionStatus(): Promise<{ connected: boolean; type: string }> {
    return {
      connected: true, // PGLite is always "connected" as it's in-memory
      type: 'pglite'
    };
  }
}

// Create and export singleton instance
const pgliteSessionRepository = new PGLiteSessionRepository();

export default pgliteSessionRepository;
export { PGLiteSessionRepository };

// Export individual functions for backward compatibility
export const {
  getById,
  create,
  getAllByUserId,
  updateTitle,
  deleteWithRelatedData,
  end,
  updateType,
  touch,
  getOrCreateActive,
  endAllActiveSessions
} = pgliteSessionRepository;