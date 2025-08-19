// TypeScript errors suppressed during migration
import type {
  BaseRepository,
  QueryOptions,
  PaginatedResult
} from '@mindstream/types';
import {
  createRepositoryError,
  createNotFoundError,
  createValidationError,
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';
import type {
  User,
  NewUser,
  UserUpdate
} from '@mindstream/types';

const sqliteClient = require('../../services/sqliteClient').default;

/**
 * User operation result
 */
interface UserOperationResult {
  changes: number;
  success?: boolean;
}

/**
 * User input for findOrCreate operation
 */
interface UserInput {
  uid: string;
  displayName?: string;
  email?: string;
}

/**
 * SQLite User Repository with comprehensive TypeScript typing
 * 
 * Handles all user-related database operations including:
 * - User creation and updates
 * - Migration status tracking
 * - User deletion with cascade cleanup
 */
class SQLiteUserRepository implements BaseRepository<User, NewUser, UserUpdate> {
  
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
   * Find user by ID
   */
  async findById(id: string): Promise<User | null> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const result = db.prepare('SELECT * FROM users WHERE uid = ?').get(id);
      return result as User | null;
    }, 'SQLiteUserRepository.findById');
  }

  /**
   * Find multiple users with optional query options
   */
  async findMany(options: QueryOptions = {}): Promise<PaginatedResult<User>> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const { limit = 20, offset = 0, where = {}, orderBy = 'created_at', orderDirection = 'DESC' } = options;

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

      const query = `SELECT * FROM users ${whereClause} ${orderClause} ${limitClause}`;
      const countQuery = `SELECT COUNT(*) as total FROM users ${whereClause}`;

      const data = db.prepare(query).all(...whereValues, limit, offset) as User[];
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
    }, 'SQLiteUserRepository.findMany');
  }

  /**
   * Create a new user
   */
  async create(data: NewUser): Promise<User> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const now = this.getCurrentTimestamp();
      
      const userData = {
        uid: data.uid,
        display_name: data.display_name || 'User',
        email: data.email || 'no-email@example.com',
        created_at: data.created_at || now,
        auto_update_enabled: data.auto_update_enabled || 1,
        has_migrated_to_firebase: data.has_migrated_to_firebase || 0,
        team_id: data.team_id || null,
        role: data.role || 'member',
        permissions: data.permissions || null,
        last_active_at: data.last_active_at || null,
        status: data.status || 'active'
      };

      const query = `
        INSERT INTO users (
          uid, display_name, email, created_at, auto_update_enabled, 
          has_migrated_to_firebase, team_id, role, permissions, 
          last_active_at, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      db.prepare(query).run(
        userData.uid,
        userData.display_name,
        userData.email,
        userData.created_at,
        userData.auto_update_enabled,
        userData.has_migrated_to_firebase,
        userData.team_id,
        userData.role,
        userData.permissions,
        userData.last_active_at,
        userData.status
      );

      const created = await this.findById(userData.uid);
      if (!created) {
        throw createValidationError('Failed to create user');
      }
      
      return created;
    }, 'SQLiteUserRepository.create');
  }

  /**
   * Update an existing user
   */
  async update(id: string, data: UserUpdate): Promise<User | null> {
    return withErrorHandling(async () => {
      const db = this.getDb();

      // Build SET clause dynamically
      const setFields: string[] = [];
      const values: unknown[] = [];

      Object.entries(data).forEach(([key, value]) => {
        if (key !== 'uid') { // Don't allow UID updates
          setFields.push(`${key} = ?`);
          values.push(value);
        }
      });

      if (setFields.length === 0) {
        return this.findById(id); // No changes, return existing
      }

      values.push(id); // For WHERE clause

      const query = `UPDATE users SET ${setFields.join(', ')} WHERE uid = ?`;
      const result = db.prepare(query).run(...values);

      if (result.changes === 0) {
        return null; // User not found
      }

      return this.findById(id);
    }, 'SQLiteUserRepository.update');
  }

  /**
   * Delete a user by ID
   */
  async delete(id: string): Promise<boolean> {
    return withErrorHandling(async () => {
      const db = this.getDb();
      const result = db.prepare('DELETE FROM users WHERE uid = ?').run(id);
      return result.changes > 0;
    }, 'SQLiteUserRepository.delete');
  }

  /**
   * Check if a user exists
   */
  async exists(id: string): Promise<boolean> {
    const user = await this.findById(id);
    return user !== null;
  }

  /**
   * Get total count of users matching optional criteria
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
      const query = `SELECT COUNT(*) as total FROM users ${whereClause}`;
      
      const result = db.prepare(query).get(...whereValues) as { total: number };
      return result.total;
    }, 'SQLiteUserRepository.count');
  }

  // =====================================
  // Legacy API Methods
  // =====================================

  /**
   * Legacy getById method for backward compatibility
   */
  getById(uid: string): User | null {
    const db = this.getDb();
    return db.prepare('SELECT * FROM users WHERE uid = ?').get(uid) as User | null;
  }

  /**
   * Find or create user (upsert operation)
   */
  findOrCreate(user: UserInput): User {
    if (!user || !user.uid) {
      throw createValidationError('User object and uid are required');
    }
    
    const db = this.getDb();
    const { uid, displayName, email } = user;
    const now = this.getCurrentTimestamp();
    
    // Validate inputs
    const safeDisplayName = displayName || 'User';
    const safeEmail = email || 'no-email@example.com';

    const query = `
      INSERT INTO users (uid, display_name, email, created_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(uid) DO UPDATE SET 
        display_name=excluded.display_name, 
        email=excluded.email
    `;
    
    try {
      console.log('[SQLite] Creating/updating user:', { uid, displayName: safeDisplayName, email: safeEmail });
      db.prepare(query).run(uid, safeDisplayName, safeEmail, now);
      const result = this.getById(uid);
      if (!result) {
        throw createValidationError('Failed to create or find user');
      }
      console.log('[SQLite] User operation successful:', result);
      return result;
    } catch (err) {
      console.error('SQLite: Failed to find or create user:', err);
      console.error('SQLite: User data:', { uid, displayName: safeDisplayName, email: safeEmail });
      throw convertDatabaseError(err as Error, 'SQLiteUserRepository.findOrCreate');
    }
  }

  /**
   * Update user display name
   */
  update_legacy(data: { uid: string; displayName: string }): UserOperationResult {
    const db = this.getDb();
    const result = db.prepare('UPDATE users SET display_name = ? WHERE uid = ?').run(data.displayName, data.uid);
    return { changes: result.changes };
  }

  /**
   * Mark user migration as complete
   */
  setMigrationComplete(uid: string): UserOperationResult {
    const db = this.getDb();
    const stmt = db.prepare('UPDATE users SET has_migrated_to_firebase = 1 WHERE uid = ?');
    const result = stmt.run(uid);
    if (result.changes > 0) {
      console.log(`[Repo] Marked migration as complete for user ${uid}.`);
    }
    return { changes: result.changes };
  }

  /**
   * Delete user with cascade cleanup of related data
   */
  deleteById(uid: string): Promise<UserOperationResult> {
    const db = this.getDb();
    
    return withErrorHandling(async () => {
      const userSessions = db.prepare('SELECT id FROM sessions WHERE uid = ?').all(uid) as { id: string }[];
      const sessionIds = userSessions.map(s => s.id);

      const transaction = db.transaction(() => {
        if (sessionIds.length > 0) {
          const placeholders = sessionIds.map(() => '?').join(',');
          db.prepare(`DELETE FROM transcripts WHERE session_id IN (${placeholders})`).run(...sessionIds);
          db.prepare(`DELETE FROM ai_messages WHERE session_id IN (${placeholders})`).run(...sessionIds);
          db.prepare(`DELETE FROM summaries WHERE session_id IN (${placeholders})`).run(...sessionIds);
          db.prepare(`DELETE FROM sessions WHERE uid = ?`).run(uid);
        }
        db.prepare('DELETE FROM prompt_presets WHERE uid = ? AND is_default = 0').run(uid);
        db.prepare('DELETE FROM users WHERE uid = ?').run(uid);
      });

      transaction();
      return { success: true, changes: 1 };
    }, 'SQLiteUserRepository.deleteById');
  }
}

// Export both the class and legacy functions for backward compatibility
const repository = new SQLiteUserRepository();

export default repository;

// Legacy function exports
export const {
  findOrCreate,
  getById,
  update,
  setMigrationComplete,
  deleteById
} = {
  findOrCreate: (user: UserInput) => repository.findOrCreate(user),
  getById: (uid: string) => repository.getById(uid),
  update: (data: { uid: string; displayName: string }) => repository.update_legacy(data),
  setMigrationComplete: (uid: string) => repository.setMigrationComplete(uid),
  deleteById: (uid: string) => repository.deleteById(uid)
};

export { repository as SQLiteUserRepository };
export type { UserOperationResult, UserInput };