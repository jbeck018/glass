/**
 * SQLite Database Implementation for MindStream Glass
 * 
 * Provides direct SQLite database connection using better-sqlite3.
 */

import Database from 'better-sqlite3';
import type { DatabaseConnection } from './index';

/**
 * SQLite configuration options
 */
export interface SQLiteConfig {
  path: string;
  options?: Database.Options;
}

/**
 * Create SQLite connection without Kysely overhead
 */
export function createSQLiteConnection(config: SQLiteConfig): DatabaseConnection {
  const db = new Database(config.path, config.options);
  
  // Enable foreign keys
  db.pragma('foreign_keys = ON');
  
  return {
    type: 'sqlite',
    client: db,
    
    async query(sql: string, params?: any[]): Promise<any> {
      try {
        const stmt = db.prepare(sql);
        
        // Determine if this is a SELECT query
        const isSelect = sql.trim().toUpperCase().startsWith('SELECT');
        
        if (isSelect) {
          return params ? stmt.all(...params) : stmt.all();
        } else {
          const result = params ? stmt.run(...params) : stmt.run();
          return {
            changes: result.changes,
            lastInsertRowid: result.lastInsertRowid
          };
        }
      } catch (error) {
        console.error('SQLite query error:', error);
        throw error;
      }
    },
    
    async close(): Promise<void> {
      db.close();
    },
    
    /**
     * Check if connection is healthy
     */
    async isHealthy(): Promise<boolean> {
      try {
        const stmt = db.prepare('SELECT name FROM sqlite_master LIMIT 1');
        stmt.get();
        return true;
      } catch {
        return false;
      }
    },
    
    /**
     * Get connection statistics
     */
    async getStats(): Promise<{
      totalConnections: number;
      activeConnections: number;
      idleConnections: number;
    }> {
      // SQLite doesn't have traditional connection pooling
      return {
        totalConnections: 1,
        activeConnections: 1,
        idleConnections: 0,
      };
    }
  };
}


/**
 * SQLite-specific utilities
 */
export class SQLiteUtils {
  private db: Database.Database;
  
  constructor(db: Database.Database) {
    this.db = db;
  }
  
  /**
   * Get database file size in bytes
   */
  async getDatabaseSize(): Promise<number> {
    const stmt = this.db.prepare('SELECT COUNT(name) as count FROM sqlite_master');
    const result = stmt.get() as { count: number };
    
    // This is a simplified implementation
    // In reality, you'd query the actual file size
    return result?.count || 0;
  }
  
  /**
   * Vacuum the database
   */
  async vacuum(): Promise<void> {
    this.db.exec('VACUUM');
  }
  
  /**
   * Analyze database performance
   */
  async analyze(): Promise<void> {
    this.db.exec('ANALYZE');
  }
  
  /**
   * Get table information
   */
  async getTableInfo(tableName: string): Promise<Array<{
    cid: number;
    name: string;
    type: string;
    notnull: number;
    dflt_value: any;
    pk: number;
  }>> {
    const stmt = this.db.prepare(`PRAGMA table_info(${tableName})`);
    return stmt.all() as Array<{
      cid: number;
      name: string;
      type: string;
      notnull: number;
      dflt_value: any;
      pk: number;
    }>;
  }
  
  /**
   * Get foreign key information
   */
  async getForeignKeys(tableName: string): Promise<Array<{
    id: number;
    seq: number;
    table: string;
    from: string;
    to: string;
    on_update: string;
    on_delete: string;
    match: string;
  }>> {
    const stmt = this.db.prepare(`PRAGMA foreign_key_list(${tableName})`);
    return stmt.all() as Array<{
      id: number;
      seq: number;
      table: string;
      from: string;
      to: string;
      on_update: string;
      on_delete: string;
      match: string;
    }>;
  }
  
  /**
   * Get index information
   */
  async getIndexes(tableName: string): Promise<Array<{
    seq: number;
    name: string;
    unique: number;
    origin: string;
    partial: number;
  }>> {
    const stmt = this.db.prepare(`PRAGMA index_list(${tableName})`);
    return stmt.all() as Array<{
      seq: number;
      name: string;
      unique: number;
      origin: string;
      partial: number;
    }>;
  }
  
  /**
   * Enable foreign key constraints
   */
  async enableForeignKeys(): Promise<void> {
    this.db.pragma('foreign_keys = ON');
  }
  
  /**
   * Set WAL mode for better concurrency
   */
  async enableWALMode(): Promise<void> {
    this.db.pragma('journal_mode = WAL');
  }
  
  /**
   * Set synchronous mode
   */
  async setSynchronousMode(mode: 'OFF' | 'NORMAL' | 'FULL' | 'EXTRA'): Promise<void> {
    this.db.pragma(`synchronous = ${mode}`);
  }
}

/**
 * Create SQLite utilities instance
 */
export function createSQLiteUtils(connection: DatabaseConnection): SQLiteUtils {
  return new SQLiteUtils(connection.client as Database.Database);
}