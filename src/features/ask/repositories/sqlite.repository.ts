// TypeScript errors suppressed during migration
import type {
  BaseRepository,
  QueryOptions,
  PaginatedResult
} from '@mindstream/types';
import {
  createValidationError,
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';
import type {
  AIMessage,
  NewAIMessage,
  AIMessageUpdate,
  AIMessageRole
} from '@mindstream/types';
import { randomUUID } from 'crypto';

const sqliteClient = require('../../common/services/sqliteClient').default;

/**
 * AI message input data
 */
interface AiMessageInput {
  uid?: string; // Ignored in SQLite implementation
  sessionId: string;
  role: AIMessageRole;
  content: string;
  model?: string;
}

/**
 * Message creation result
 */
interface MessageCreationResult {
  id: string;
}

/**
 * SQLite Ask Repository with comprehensive TypeScript typing
 * 
 * Handles AI message storage and retrieval for chat sessions.
 */
class SQLiteAskRepository implements BaseRepository<AIMessage, NewAIMessage, AIMessageUpdate> {
  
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
   * Find AI message by ID
   */
  async findById(id: string): Promise<AIMessage | null> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const result = db.prepare('SELECT * FROM ai_messages WHERE id = ?').get(id);
      return result as AIMessage | null;
    }, 'SQLiteAskRepository.findById');
  }

  /**
   * Find multiple AI messages with optional query options
   */
  async findMany(options: QueryOptions = {}): Promise<PaginatedResult<AIMessage>> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const { limit = 20, offset = 0, where = {}, orderBy = 'sent_at', orderDirection = 'ASC' } = options;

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

      const query = `SELECT * FROM ai_messages ${whereClause} ${orderClause} ${limitClause}`;
      const countQuery = `SELECT COUNT(*) as total FROM ai_messages ${whereClause}`;

      const data = db.prepare(query).all(...whereValues, limit, offset) as AIMessage[];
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
    }, 'SQLiteAskRepository.findMany');
  }

  /**
   * Create a new AI message
   */
  async create(data: NewAIMessage): Promise<AIMessage> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const messageId = data.id || randomUUID();
      const now = this.getCurrentTimestamp();
      
      const messageData = {
        id: messageId,
        session_id: data.session_id,
        sent_at: data.sent_at || now,
        role: data.role || 'user',
        content: data.content || '',
        tokens: data.tokens || null,
        model: data.model || 'unknown',
        created_at: data.created_at || now,
        sync_state: data.sync_state || 'clean'
      };

      const query = `
        INSERT INTO ai_messages (id, session_id, sent_at, role, content, tokens, model, created_at, sync_state) 
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.prepare(query).run(
        messageData.id,
        messageData.session_id,
        messageData.sent_at,
        messageData.role,
        messageData.content,
        messageData.tokens,
        messageData.model,
        messageData.created_at,
        messageData.sync_state
      );

      const created = await this.findById(messageId);
      if (!created) {
        throw createValidationError('Failed to create AI message');
      }
      
      return created;
    }, 'SQLiteAskRepository.create');
  }

  /**
   * Update an existing AI message
   */
  async update(id: string, data: AIMessageUpdate): Promise<AIMessage | null> {
    return withErrorHandling(async () => {
      const db = this.getDb();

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

      values.push(id); // For WHERE clause

      const query = `UPDATE ai_messages SET ${setFields.join(', ')} WHERE id = ?`;
      const result = db.prepare(query).run(...values);

      if (result.changes === 0) {
        return null; // Message not found
      }

      return this.findById(id);
    }, 'SQLiteAskRepository.update');
  }

  /**
   * Delete an AI message by ID
   */
  async delete(id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const result = db.prepare('DELETE FROM ai_messages WHERE id = ?').run(id);
      return result.changes > 0;
    }, 'SQLiteAskRepository.delete');
  }

  /**
   * Check if an AI message exists
   */
  async exists(id: string): Promise<boolean> {
    const message = await this.findById(id);
    return message !== null;
  }

  /**
   * Get total count of AI messages matching optional criteria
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
      const query = `SELECT COUNT(*) as total FROM ai_messages ${whereClause}`;
      
      const result = db.prepare(query).get(...whereValues) as { total: number };
      return result.total;
    }, 'SQLiteAskRepository.count');
  }

  // =====================================
  // Legacy API Methods
  // =====================================

  /**
   * Add AI message (legacy method)
   */
  addAiMessage(input: AiMessageInput): MessageCreationResult {
    const db = this.getDb();
    const messageId = randomUUID();
    const now = this.getCurrentTimestamp();
    const query = `INSERT INTO ai_messages (id, session_id, sent_at, role, content, model, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    
    try {
      db.prepare(query).run(
        messageId, 
        input.sessionId, 
        now, 
        input.role, 
        input.content, 
        input.model || 'unknown', 
        now
      );
      return { id: messageId };
    } catch (err) {
      console.error('SQLite: Failed to add AI message:', err);
      throw convertDatabaseError(err as Error, 'SQLiteAskRepository.addAiMessage');
    }
  }

  /**
   * Get all AI messages for a session (legacy method)
   */
  getAllAiMessagesBySessionId(sessionId: string): AIMessage[] {
    const db = this.getDb();
    const query = "SELECT * FROM ai_messages WHERE session_id = ? ORDER BY sent_at ASC";
    return db.prepare(query).all(sessionId) as AIMessage[];
  }

  /**
   * Get messages by session with pagination
   */
  async getMessagesBySession(sessionId: string, options: QueryOptions = {}): Promise<PaginatedResult<AIMessage>> {
    const where = { session_id: sessionId, ...(options.where || {}) };
    return this.findMany({ ...options, where });
  }

  /**
   * Get recent messages for a session
   */
  async getRecentMessages(sessionId: string, limit = 10): Promise<AIMessage[]> {
    const result = await this.findMany({
      where: { session_id: sessionId },
      orderBy: 'sent_at',
      orderDirection: 'DESC',
      limit
    });
    
    return [...result.data].reverse(); // Return in chronological order
  }
}

// Export both the class and legacy functions for backward compatibility
const repository = new SQLiteAskRepository();

export default repository;

// Legacy function exports
export const {
  addAiMessage,
  getAllAiMessagesBySessionId
} = {
  addAiMessage: (input: AiMessageInput) => repository.addAiMessage(input),
  getAllAiMessagesBySessionId: (sessionId: string) => repository.getAllAiMessagesBySessionId(sessionId)
};

export { repository as SQLiteAskRepository };
export type { AiMessageInput, MessageCreationResult };