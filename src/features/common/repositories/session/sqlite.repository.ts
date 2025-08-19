// TypeScript errors suppressed during migration
import type {
  UserContextRepository,
  QueryOptions,
  PaginatedResult,
  SessionOperationResult
} from '@mindstream/types';
import {
  createRepositoryError,
  createNotFoundError,
  createValidationError,
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';
import type {
  Session,
  NewSession,
  SessionUpdate,
  SessionType
} from '@mindstream/types';
import { randomUUID } from 'crypto';

const sqliteClient = require('../../services/sqliteClient').default;

/**
 * Active session result
 */
interface ActiveSessionResult {
  id: string;
  session_type: SessionType;
}

/**
 * SQLite Session Repository with comprehensive TypeScript typing
 * 
 * Handles all session-related database operations including:
 * - Basic CRUD operations
 * - Session lifecycle management (start, end, touch)
 * - Session type promotion (ask -> listen)
 * - Related data cleanup
 */
class SQLiteSessionRepository implements UserContextRepository<Session, NewSession, SessionUpdate> {
  
  /**
   * Get database instance
   */
  private getDb() {
    return sqliteClient.getDb();
  }

  /**
   * Get current timestamp as Unix epoch
   */
  private getCurrentTimestamp(): number {
    return Math.floor(Date.now() / 1000);
  }

  // =====================================
  // Standard CRUD Operations
  // =====================================

  /**
   * Find session by ID
   */
  async findById(id: string): Promise<Session | null> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const result = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id);
      return result as Session | null;
    }, 'SQLiteSessionRepository.findById');
  }

  /**
   * Find multiple sessions with optional query options
   */
  async findMany(options: QueryOptions = {}): Promise<PaginatedResult<Session>> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const { limit = 20, offset = 0, where = {}, orderBy = 'started_at', orderDirection = 'DESC' } = options;

      // Build WHERE clause
      const whereConditions: string[] = [];
      const whereValues: unknown[] = [];
      
      Object.entries(where).forEach(([key, value]) => {
        whereConditions.push(`${key} = ?`);
        whereValues.push(value);
      });

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
      const orderClause = `ORDER BY ${orderBy} ${orderDirection}`;
      const limitClause = `LIMIT ? OFFSET ?`;

      const query = `
        SELECT id, uid, title, session_type, started_at, ended_at, sync_state, updated_at 
        FROM sessions 
        ${whereClause} 
        ${orderClause} 
        ${limitClause}
      `;

      const countQuery = `SELECT COUNT(*) as total FROM sessions ${whereClause}`;

      const data = db.prepare(query).all(...whereValues, limit, offset) as Session[];
      const totalResult = db.prepare(countQuery).get(...whereValues) as { total: number };
      const total = totalResult.total;

      return {
        data,
        meta: {
          total,
          offset,
          limit,
          hasMore: offset + limit < total
        }
      };
    }, 'SQLiteSessionRepository.findMany');
  }

  /**
   * Create a new session
   */
  async create(data: NewSession): Promise<Session> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const sessionId = data.id || randomUUID();
      const now = this.getCurrentTimestamp();
      
      const sessionData = {
        id: sessionId,
        uid: data.uid,
        title: data.title || `Session @ ${new Date().toLocaleTimeString()}`,
        session_type: data.session_type || 'ask',
        started_at: data.started_at || now,
        ended_at: data.ended_at || null,
        sync_state: data.sync_state || 'clean',
        updated_at: now
      };

      const query = `
        INSERT INTO sessions (id, uid, title, session_type, started_at, ended_at, sync_state, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.prepare(query).run(
        sessionData.id,
        sessionData.uid,
        sessionData.title,
        sessionData.session_type,
        sessionData.started_at,
        sessionData.ended_at,
        sessionData.sync_state,
        sessionData.updated_at
      );

      console.log(`SQLite: Created session ${sessionId} for user ${data.uid} (type: ${sessionData.session_type})`);
      
      const created = await this.findById(sessionId);
      if (!created) {
        throw createValidationError('Failed to create session');
      }
      
      return created;
    }, 'SQLiteSessionRepository.create');
  }

  /**
   * Update an existing session
   */
  async update(id: string, data: SessionUpdate): Promise<Session | null> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const now = this.getCurrentTimestamp();

      // Build SET clause dynamically
      const setFields: string[] = [];
      const values: unknown[] = [];

      Object.entries(data).forEach(([key, value]) => {
        if (key !== 'id') { // Don't allow ID updates
          setFields.push(`${key} = ?`);
          values.push(value);
        }
      });

      if (setFields.length === 0) {
        return this.findById(id); // No changes, return existing
      }

      // Always update the updated_at timestamp
      setFields.push('updated_at = ?');
      values.push(now);
      values.push(id); // For WHERE clause

      const query = `UPDATE sessions SET ${setFields.join(', ')} WHERE id = ?`;
      const result = db.prepare(query).run(...values);

      if (result.changes === 0) {
        return null; // Session not found
      }

      return this.findById(id);
    }, 'SQLiteSessionRepository.update');
  }

  /**
   * Delete a session by ID
   */
  async delete(id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const result = db.prepare('DELETE FROM sessions WHERE id = ?').run(id);
      return result.changes > 0;
    }, 'SQLiteSessionRepository.delete');
  }

  /**
   * Check if a session exists
   */
  async exists(id: string): Promise<boolean> {
    const session = await this.findById(id);
    return session !== null;
  }

  /**
   * Get total count of sessions matching optional criteria
   */
  async count(where: Record<string, unknown> = {}): Promise<number> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      
      const whereConditions: string[] = [];
      const whereValues: unknown[] = [];
      
      Object.entries(where).forEach(([key, value]) => {
        whereConditions.push(`${key} = ?`);
        whereValues.push(value);
      });

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
      const query = `SELECT COUNT(*) as total FROM sessions ${whereClause}`;
      
      const result = db.prepare(query).get(...whereValues) as { total: number };
      return result.total;
    }, 'SQLiteSessionRepository.count');
  }

  // =====================================
  // User Context Operations
  // =====================================

  /**
   * Find sessions for a specific user
   */
  async findByUserId(userId: string, options: QueryOptions = {}): Promise<PaginatedResult<Session>> {
    const where = { uid: userId, ...(options.where || {}) };
    return this.findMany({ ...options, where });
  }

  /**
   * Create a session for a specific user
   */
  async createForUser(userId: string, data: Omit<NewSession, 'uid'>): Promise<Session> {
    const sessionData = { ...data, uid: userId } as NewSession;
    return this.create(sessionData);
  }

  /**
   * Update a user's session
   */
  async updateForUser(userId: string, id: string, data: SessionUpdate): Promise<Session | null> {
    const session = await this.findById(id);
    if (!session || session.uid !== userId) {
      throw createNotFoundError('Session', id);
    }
    return this.update(id, data);
  }

  /**
   * Delete a user's session
   */
  async deleteForUser(userId: string, id: string): Promise<boolean> {
    const session = await this.findById(id);
    if (!session || session.uid !== userId) {
      throw createNotFoundError('Session', id);
    }
    return this.delete(id);
  }

  // =====================================
  // Legacy API Methods
  // =====================================

  /**
   * Legacy getById method for backward compatibility
   */
  async getById(id: string): Promise<Session | null> {
    const db = this.getDb();
    return db.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Session | null;
  }

  /**
   * Create a session with legacy API
   */
  create_legacy(uid: string, type: SessionType = 'ask'): string {
    const db = this.getDb();
    const sessionId = randomUUID();
    const now = this.getCurrentTimestamp();
    const query = `INSERT INTO sessions (id, uid, title, session_type, started_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`;
    
    try {
      db.prepare(query).run(sessionId, uid, `Session @ ${new Date().toLocaleTimeString()}`, type, now, now);
      console.log(`SQLite: Created session ${sessionId} for user ${uid} (type: ${type})`);
      return sessionId;
    } catch (err) {
      console.error('SQLite: Failed to create session:', err);
      throw convertDatabaseError(err as Error, 'SQLiteSessionRepository.create_legacy');
    }
  }

  /**
   * Get all sessions for a user (legacy)
   */
  getAllByUserId(uid: string): Session[] {
    const db = this.getDb();
    const query = "SELECT id, uid, title, session_type, started_at, ended_at, sync_state, updated_at FROM sessions WHERE uid = ? ORDER BY started_at DESC";
    return db.prepare(query).all(uid) as Session[];
  }

  /**
   * Update session title
   */
  updateTitle(id: string, title: string): SessionOperationResult {
    const db = this.getDb();
    const result = db.prepare('UPDATE sessions SET title = ? WHERE id = ?').run(title, id);
    return { success: result.changes > 0, changes: result.changes };
  }

  /**
   * Delete session with all related data
   */
  deleteWithRelatedData(id: string): SessionOperationResult {
    const db = this.getDb();
    const transaction = db.transaction(() => {
      db.prepare("DELETE FROM transcripts WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM ai_messages WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM summaries WHERE session_id = ?").run(id);
      db.prepare("DELETE FROM sessions WHERE id = ?").run(id);
    });
    
    try {
      transaction();
      return { success: true, changes: 1 };
    } catch (err) {
      throw convertDatabaseError(err as Error, 'SQLiteSessionRepository.deleteWithRelatedData');
    }
  }

  /**
   * End a session
   */
  end(id: string): SessionOperationResult {
    const db = this.getDb();
    const now = this.getCurrentTimestamp();
    const query = `UPDATE sessions SET ended_at = ?, updated_at = ? WHERE id = ?`;
    const result = db.prepare(query).run(now, now, id);
    return { success: result.changes > 0, changes: result.changes };
  }

  /**
   * Update session type
   */
  updateType(id: string, type: SessionType): SessionOperationResult {
    const db = this.getDb();
    const now = this.getCurrentTimestamp();
    const query = 'UPDATE sessions SET session_type = ?, updated_at = ? WHERE id = ?';
    const result = db.prepare(query).run(type, now, id);
    return { success: result.changes > 0, changes: result.changes };
  }

  /**
   * Touch session (update timestamp)
   */
  touch(id: string): SessionOperationResult {
    const db = this.getDb();
    const now = this.getCurrentTimestamp();
    const query = 'UPDATE sessions SET updated_at = ? WHERE id = ?';
    const result = db.prepare(query).run(now, id);
    return { success: result.changes > 0, changes: result.changes };
  }

  /**
   * Get or create active session with type promotion logic
   */
  getOrCreateActive(uid: string, requestedType: SessionType = 'ask'): string {
    const db = this.getDb();
    
    // 1. Look for ANY active session for the user (ended_at IS NULL).
    //    Prefer 'listen' sessions over 'ask' sessions to ensure continuity.
    const findQuery = `
      SELECT id, session_type FROM sessions 
      WHERE uid = ? AND ended_at IS NULL
      ORDER BY CASE session_type WHEN 'listen' THEN 1 WHEN 'ask' THEN 2 ELSE 3 END
      LIMIT 1
    `;

    const activeSession = db.prepare(findQuery).get(uid) as ActiveSessionResult | undefined;

    if (activeSession) {
      // An active session exists.
      console.log(`[Repo] Found active session ${activeSession.id} of type ${activeSession.session_type}`);
      
      // 2. Promotion Logic: If it's an 'ask' session and we need 'listen', promote it.
      if (activeSession.session_type === 'ask' && requestedType === 'listen') {
        this.updateType(activeSession.id, 'listen');
        console.log(`[Repo] Promoted session ${activeSession.id} to 'listen' type.`);
      }

      // 3. Touch the session and return its ID.
      this.touch(activeSession.id);
      return activeSession.id;
    } else {
      // 4. No active session found, create a new one.
      console.log(`[Repo] No active session for user ${uid}. Creating new '${requestedType}' session.`);
      return this.create_legacy(uid, requestedType);
    }
  }

  /**
   * End all active sessions for a user
   */
  endAllActiveSessions(uid: string): SessionOperationResult {
    const db = this.getDb();
    const now = this.getCurrentTimestamp();
    // Filter by uid to match the Firebase repository's behavior.
    const query = `UPDATE sessions SET ended_at = ?, updated_at = ? WHERE ended_at IS NULL AND uid = ?`;
    
    try {
      const result = db.prepare(query).run(now, now, uid);
      console.log(`[Repo] Ended ${result.changes} active SQLite session(s) for user ${uid}.`);
      return { success: result.changes > 0, changes: result.changes };
    } catch (err) {
      console.error('SQLite: Failed to end all active sessions:', err);
      throw convertDatabaseError(err as Error, 'SQLiteSessionRepository.endAllActiveSessions');
    }
  }
}

// Export both the class and legacy functions for backward compatibility
const repository = new SQLiteSessionRepository();

export default repository;

// Legacy function exports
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
} = {
  getById: (id: string) => repository.getById(id),
  create: (uid: string, type: SessionType = 'ask') => repository.create_legacy(uid, type),
  getAllByUserId: (uid: string) => repository.getAllByUserId(uid),
  updateTitle: (id: string, title: string) => repository.updateTitle(id, title),
  deleteWithRelatedData: (id: string) => repository.deleteWithRelatedData(id),
  end: (id: string) => repository.end(id),
  updateType: (id: string, type: SessionType) => repository.updateType(id, type),
  touch: (id: string) => repository.touch(id),
  getOrCreateActive: (uid: string, requestedType: SessionType = 'ask') => repository.getOrCreateActive(uid, requestedType),
  endAllActiveSessions: (uid: string) => repository.endAllActiveSessions(uid)
};

export { repository as SQLiteSessionRepository };
export type { SessionOperationResult, ActiveSessionResult };