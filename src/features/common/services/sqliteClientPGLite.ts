// TypeScript errors suppressed during migration
/**
 * SQLite Client with PGLite Integration
 * Maintains SQLite client interface while using PostgreSQL WASM (PGLite) underneath
 * Provides backward compatibility during migration period
 */

import Database from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import { PGliteDialect } from '@jadejr/kysely-pglite';
import { PGlite } from '@electric-sql/pglite';
import * as path from 'path';
import * as fs from 'fs';
import type { 
  Database as DatabaseSchema,
  User,
  NewUser,
  UserUpdate,
  Session,
  NewSession,
  SessionUpdate,
  Transcript,
  NewTranscript,
  TranscriptUpdate,
  AIMessage,
  NewAIMessage,
  AIMessageUpdate,
  Summary,
  NewSummary,
  SummaryUpdate,
  PromptPreset,
  NewPromptPreset,
  PromptPresetUpdate,
  SchemaMigration,
  NewSchemaMigration
} from '@mindstream/types';

const schemaModule = require('../config/schema');
const LATEST_SCHEMA = schemaModule.LATEST_SCHEMA;

// Import PGLite client and migration service
const PGLiteClient = require('./pgliteClient');
const DatabaseMigrationService = require('./databaseMigrationService').default;

/**
 * SQLite-specific error types for better error handling
 */
export class SQLiteError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly errno?: number,
    public readonly sql?: string
  ) {
    super(message);
    this.name = 'SQLiteError';
  }
}

export class SQLiteConnectionError extends SQLiteError {
  constructor(message: string, public readonly dbPath?: string) {
    super(message, 'SQLITE_CONNECTION_ERROR');
    this.name = 'SQLiteConnectionError';
  }
}

export class SQLiteConstraintError extends SQLiteError {
  constructor(message: string, public readonly constraint?: string) {
    super(message, 'SQLITE_CONSTRAINT');
    this.name = 'SQLiteConstraintError';
  }
}

export class SQLiteSchemaError extends SQLiteError {
  constructor(message: string, public readonly table?: string) {
    super(message, 'SQLITE_SCHEMA_ERROR');
    this.name = 'SQLiteSchemaError';
  }
}

/**
 * Query result types for different operations
 */
export interface QueryResult {
  changes: number;
  lastID: number;
}

export interface QueryOptions {
  timeout?: number;
  readonly?: boolean;
}

export interface TransactionOptions {
  mode?: 'deferred' | 'immediate' | 'exclusive';
  timeout?: number;
}

/**
 * Schema table definition for migrations
 */
export interface TableSchema {
  columns: Array<{
    name: string;
    type: string;
  }>;
  constraints?: string[];
}

/**
 * Migration status information
 */
export interface MigrationStatus {
  hasUidColumn: boolean;
  needsMigration: boolean;
  columnNames: string[];
}

/**
 * Type-safe SQLite client with PGLite integration for MindStream Glass
 * 
 * This client provides:
 * - Type-safe database operations using Kysely
 * - PGLite (PostgreSQL WASM) backend for better SQL compatibility
 * - Automatic migration from existing SQLite databases
 * - Backward compatibility with existing SQLite interface
 * - Connection management with proper error handling
 * - Schema synchronization and migration support
 * - Transaction management with rollback capabilities
 */
export class SQLiteClient {
  private db: Database.Database | null = null;
  private pglite: PGlite | null = null;
  private kysely: Kysely<DatabaseSchema> | null = null;
  private dbPath: string | null = null;
  private organizationId: string = 'default';
  private isConnected: boolean = false;
  private usePGLite: boolean = true; // Flag to use PGLite instead of SQLite
  private pgliteClient: any = null;
  private migrationService: any = null;
  public readonly defaultUserId: string = 'default_user';

  constructor(organizationId?: string) {
    this.db = null;
    this.pglite = null;
    this.kysely = null;
    this.dbPath = null;
    this.organizationId = organizationId || 'default';
    this.isConnected = false;
    this.usePGLite = process.env.USE_SQLITE !== 'true'; // Default to PGLite unless explicitly using SQLite
    
    if (this.usePGLite) {
      this.pgliteClient = new PGLiteClient();
      this.migrationService = new DatabaseMigrationService();
    }
  }

  /**
   * Connect to database with proper error handling
   * @param dbPath - Path to the SQLite database file (for migration reference)
   * @throws {SQLiteConnectionError} When connection fails
   */
  async connect(dbPath: string): Promise<void> {
    if (this.isConnected) {
      console.log('[SQLiteClient] Already connected.');
      return;
    }

    this.dbPath = dbPath;
    
    if (this.usePGLite) {
      await this.connectPGLite();
    } else {
      this.connectSQLite(dbPath);
    }
  }

  private connectSQLite(dbPath: string): void {
    try {
      this.db = new Database(dbPath);
      
      // Configure SQLite for optimal performance
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('synchronous = NORMAL');
      this.db.pragma('cache_size = 1000');
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('temp_store = MEMORY');

      // Initialize Kysely with the SQLite connection
      this.kysely = new Kysely<DatabaseSchema>({
        dialect: new SqliteDialect({
          database: this.db
        }),
        log: (event) => {
          if (event.level === 'error') {
            console.error('[SQLite Query Error]', event);
          }
        }
      });

      this.isConnected = true;
      console.log('[SQLiteClient] Connected successfully to SQLite:', this.dbPath);
    } catch (err) {
      const error = err as Error;
      console.error('[SQLiteClient] Could not connect to SQLite database', error);
      throw new SQLiteConnectionError(
        `Failed to connect to SQLite database: ${error.message}`,
        dbPath
      );
    }
  }

  private async connectPGLite(): Promise<void> {
    try {
      // Check if we need to migrate from SQLite first
      if (this.dbPath && fs.existsSync(this.dbPath) && !this.hasMigratedToPGLite()) {
        console.log('[SQLiteClient] Migrating from SQLite to PGLite...');
        await this.migrationService.migrateSingleOrganization(this.organizationId, this.dbPath);
        this.markMigrationCompleted();
      }
      
      // Connect to PGLite
      const { pglite, kysely } = await this.pgliteClient.getDb(this.organizationId);
      this.pglite = pglite;
      this.kysely = kysely;
      
      this.isConnected = true;
      console.log('[SQLiteClient] Connected successfully to PGLite for organization:', this.organizationId);
    } catch (err) {
      const error = err as Error;
      console.error('[SQLiteClient] Could not connect to PGLite database', error);
      throw new SQLiteConnectionError(
        `Failed to connect to PGLite database: ${error.message}`,
        this.dbPath || 'unknown'
      );
    }
  }

  private hasMigratedToPGLite(): boolean {
    const migrationMarker = path.join(process.cwd(), 'data', 'pglite', `.migrated_${this.organizationId}`);
    return fs.existsSync(migrationMarker);
  }

  private markMigrationCompleted(): void {
    try {
      const migrationDir = path.join(process.cwd(), 'data', 'pglite');
      if (!fs.existsSync(migrationDir)) {
        fs.mkdirSync(migrationDir, { recursive: true });
      }
      const migrationMarker = path.join(migrationDir, `.migrated_${this.organizationId}`);
      fs.writeFileSync(migrationMarker, new Date().toISOString());
    } catch (error) {
      console.warn('[SQLiteClient] Failed to mark migration as completed:', error);
    }
  }

  /**
   * Get the raw database instance
   * @returns {Database.Database | PGlite} Database instance
   * @throws {SQLiteConnectionError} When not connected
   */
  getDb(): Database.Database | PGlite {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected. Call connect() first.");
    }
    
    if (this.usePGLite) {
      if (!this.pglite) {
        throw new SQLiteConnectionError("PGLite database not connected.");
      }
      return this.pglite as any; // Return PGLite instance
    } else {
      if (!this.db) {
        throw new SQLiteConnectionError("SQLite database not connected.");
      }
      return this.db;
    }
  }

  /**
   * Get the Kysely query builder instance
   * @returns {Kysely<DatabaseSchema>} Type-safe query builder
   * @throws {SQLiteConnectionError} When not connected
   */
  getKysely(): Kysely<DatabaseSchema> {
    if (!this.kysely || !this.isConnected) {
      throw new SQLiteConnectionError("Database not connected. Call connect() first.");
    }
    return this.kysely;
  }

  /**
   * Validate and quote database identifiers to prevent SQL injection
   * @param identifier - Database identifier (table/column name)
   * @returns {string} Safely quoted identifier
   * @throws {SQLiteError} When identifier is invalid
   */
  private _validateAndQuoteIdentifier(identifier: string): string {
    if (!/^[a-zA-Z0-9_]+$/.test(identifier)) {
      throw new SQLiteError(
        `Invalid database identifier: ${identifier}. Only alphanumeric characters and underscores are allowed.`
      );
    }
    return `"${identifier}"`;
  }

  /**
   * Convert SQLite query syntax to PostgreSQL
   * @param query - SQLite query string
   * @returns {string} PostgreSQL compatible query
   */
  private convertSQLiteQueryToPostgreSQL(query: string): string {
    // Convert SQLite ? placeholders to PostgreSQL $1, $2, etc.
    let pgQuery = query;
    let paramIndex = 1;
    
    pgQuery = pgQuery.replace(/\?/g, () => `$${paramIndex++}`);
    
    // Convert SQLite-specific functions to PostgreSQL equivalents
    pgQuery = pgQuery.replace(/\bRANDOM\(\)/gi, 'RANDOM()');
    pgQuery = pgQuery.replace(/\bDATETIME\(/gi, 'TO_TIMESTAMP(');
    pgQuery = pgQuery.replace(/\bSTRFTIME\(/gi, 'TO_CHAR(');
    
    // Convert AUTOINCREMENT to SERIAL (though this should be handled in schema)
    pgQuery = pgQuery.replace(/\bAUTOINCREMENT\b/gi, 'SERIAL');
    
    // Convert SQLite's PRAGMA queries for PGLite
    if (pgQuery.toUpperCase().includes('PRAGMA')) {
      // Most PRAGMA statements don't apply to PostgreSQL, return a no-op
      return 'SELECT 1 as pragma_result';
    }
    
    return pgQuery;
  }

  /**
   * Synchronize database schema with latest definitions
   * @throws {SQLiteSchemaError} When schema synchronization fails
   */
  async synchronizeSchema(): Promise<void> {
    console.log('[DB Sync] Starting schema synchronization...');

    try {
      if (this.usePGLite) {
        // PGLite schema is already initialized during connection
        console.log('[DB Sync] PGLite schema already synchronized.');
        return;
      }
      
      // Run special migration for provider_settings before the generic sync logic
      this._migrateProviderSettings();

      const tablesInDb = this.getTablesFromDb();

      for (const tableName of Object.keys(LATEST_SCHEMA)) {
        const tableSchema = LATEST_SCHEMA[tableName];

        if (!tablesInDb.includes(tableName)) {
          // Table doesn't exist, create it
          this.createTable(tableName, tableSchema);
        } else {
          // Table exists, check for missing columns
          this.updateTable(tableName, tableSchema);
        }
      }
      
      console.log('[DB Sync] Schema synchronization finished.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteSchemaError(`Schema synchronization failed: ${message}`);
    }
  }

  /**
   * Get list of tables in the database
   * @returns {string[]} Array of table names
   */
  getTablesFromDb(): string[] {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected");
    }

    if (this.usePGLite) {
      // For PGLite, we can assume all tables exist since schema is pre-created
      return Object.keys(LATEST_SCHEMA);
    } else {
      if (!this.db) {
        throw new SQLiteConnectionError("SQLite database not connected");
      }
      const tables = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>;
      return tables.map(t => t.name);
    }
  }

  /**
   * Execute a raw SQL query with parameters
   * @param query - SQL query string
   * @param params - Query parameters
   * @returns {QueryResult | any[]} Query result
   * @throws {SQLiteError} When query execution fails
   */
  async runQuery(query: string, params: any[] = []): Promise<QueryResult | any[]> {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      if (this.usePGLite) {
        if (!this.pglite) {
          throw new SQLiteConnectionError("PGLite database not connected");
        }
        
        // Convert SQLite-style query to PostgreSQL-style
        const pgQuery = this.convertSQLiteQueryToPostgreSQL(query);
        const result = await this.pglite.query(pgQuery, params);
        
        if (query.toUpperCase().trim().startsWith('SELECT') || 
            query.toUpperCase().trim().startsWith('WITH')) {
          return result.rows;
        } else {
          return { changes: result.affectedRows || 0, lastID: 0 };
        }
      } else {
        if (!this.db) {
          throw new SQLiteConnectionError("SQLite database not connected");
        }
        
        if (query.toUpperCase().trim().startsWith('SELECT')) {
          return this.db.prepare(query).all(params);
        } else {
          const result = this.db.prepare(query).run(params);
          return { changes: result.changes, lastID: result.lastInsertRowid as number };
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Query execution failed: ${message}`, undefined, undefined, query);
    }
  }

  /**
   * Type-safe query method using the generic query parameter
   * @param sql - SQL query string
   * @param params - Query parameters
   * @returns {T[]} Array of typed results for SELECT queries
   * @throws {SQLiteError} When query execution fails
   */
  async query<T = any>(sql: string, params: any[] = []): Promise<T[] | QueryResult> {
    return await this.runQuery(sql, params) as T[] | QueryResult;
  }

  /**
   * Execute a database transaction with proper rollback handling
   * @param callback - Function to execute within the transaction
   * @param options - Transaction options
   * @returns {T} Result of the transaction callback
   * @throws {SQLiteError} When transaction fails
   */
  async transaction<T>(
    callback: () => Promise<T> | T,
    options: TransactionOptions = {}
  ): Promise<T> {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected");
    }

    if (this.usePGLite) {
      if (!this.pglite) {
        throw new SQLiteConnectionError("PGLite database not connected");
      }
      
      try {
        await this.pglite.query('BEGIN');
        const result = await callback();
        await this.pglite.query('COMMIT');
        return result;
      } catch (error) {
        await this.pglite.query('ROLLBACK');
        const message = error instanceof Error ? error.message : 'Unknown error';
        throw new SQLiteError(`Transaction failed: ${message}`);
      }
    } else {
      if (!this.db) {
        throw new SQLiteConnectionError("SQLite database not connected");
      }
      
      const transaction = this.db.transaction(callback as () => T);
      
      try {
        if (options.mode) {
          (transaction as any)[options.mode]();
        }
        return transaction();
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Unknown error';
        throw new SQLiteError(`Transaction failed: ${message}`);
      }
    }
  }

  /**
   * Check provider_settings table migration status (SQLite only)
   */
  private _checkProviderSettingsMigration(): MigrationStatus {
    if (this.usePGLite) {
      return { hasUidColumn: false, needsMigration: false, columnNames: [] };
    }
    
    const tablesInDb = this.getTablesFromDb();
    if (!tablesInDb.includes('provider_settings')) {
      return { hasUidColumn: false, needsMigration: false, columnNames: [] };
    }

    const providerSettingsInfo = this.db!.prepare(`PRAGMA table_info(provider_settings)`).all() as Array<{
      name: string;
      type: string;
      notnull: number;
      dflt_value: any;
      pk: number;
    }>;
    
    const columnNames = providerSettingsInfo.map(col => col.name);
    const hasUidColumn = columnNames.includes('uid');

    return {
      hasUidColumn,
      needsMigration: hasUidColumn,
      columnNames
    };
  }

  /**
   * Migrate provider_settings table from old schema to new schema (SQLite only)
   */
  private _migrateProviderSettings(): void {
    if (this.usePGLite) {
      return; // No migration needed for PGLite
    }
    
    const migrationStatus = this._checkProviderSettingsMigration();
    
    if (!migrationStatus.needsMigration) {
      return;
    }

    console.log('[DB Migration] Old provider_settings schema detected. Starting robust migration...');

    try {
      this.db!.transaction(() => {
        // Rename old table
        this.db!.exec('ALTER TABLE provider_settings RENAME TO provider_settings_old');
        console.log('[DB Migration] Renamed provider_settings to provider_settings_old');

        // Create new table with current schema
        this.createTable('provider_settings', LATEST_SCHEMA.provider_settings);
        console.log('[DB Migration] Created new provider_settings table');

        // Migrate data from old table to new table
        const oldColumnNames = this.db!.prepare(`PRAGMA table_info(provider_settings_old)`).all()
          .map((c: any) => c.name);
        const newColumnNames = LATEST_SCHEMA.provider_settings.columns.map((c: any) => c.name);
        const commonColumns = newColumnNames.filter(name => oldColumnNames.includes(name));

        if (!commonColumns.includes('provider')) {
          console.warn('[DB Migration] Old table is missing the "provider" column. Aborting migration for this table.');
          this.db!.exec('DROP TABLE provider_settings_old');
          return;
        }

        const orderParts: string[] = [];
        if (oldColumnNames.includes('updated_at')) orderParts.push('updated_at DESC');
        if (oldColumnNames.includes('created_at')) orderParts.push('created_at DESC');
        const orderByClause = orderParts.length > 0 ? `ORDER BY ${orderParts.join(', ')}` : '';

        const columnsForInsert = commonColumns.map(c => this._validateAndQuoteIdentifier(c)).join(', ');

        const migrationQuery = `
          INSERT INTO provider_settings (${columnsForInsert})
          SELECT ${columnsForInsert}
          FROM (
            SELECT *, ROW_NUMBER() OVER(PARTITION BY provider ${orderByClause}) as rn
            FROM provider_settings_old
          )
          WHERE rn = 1
        `;

        console.log(`[DB Migration] Executing migration query for columns: ${commonColumns.join(', ')}`);
        const result = this.db!.prepare(migrationQuery).run();
        console.log(`[DB Migration] Migrated ${result.changes} rows to the new provider_settings table.`);

        // Clean up old table
        this.db!.exec('DROP TABLE provider_settings_old');
        console.log('[DB Migration] Dropped provider_settings_old table.');
      })();
      
      console.log('[DB Migration] provider_settings migration completed successfully.');
    } catch (error) {
      console.error('[DB Migration] Failed to migrate provider_settings table.', error);

      // Try to recover by dropping the temp table if it exists
      const oldTableExists = this.getTablesFromDb().includes('provider_settings_old');
      if (oldTableExists) {
        this.db!.exec('DROP TABLE provider_settings_old');
        console.warn('[DB Migration] Cleaned up temporary old table after failure.');
      }
      
      throw new SQLiteSchemaError(
        `provider_settings migration failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        'provider_settings'
      );
    }
  }

  /**
   * Create a new table with the specified schema (SQLite only)
   */
  createTable(tableName: string, tableSchema: TableSchema): void {
    if (this.usePGLite) {
      return; // Tables already created in PGLite schema
    }
    
    try {
      const safeTableName = this._validateAndQuoteIdentifier(tableName);

      if (!tableSchema || !tableSchema.columns) {
        throw new SQLiteSchemaError(
          `Invalid schema for table ${tableName}: missing columns property`,
          tableName
        );
      }

      const columnDefs = tableSchema.columns
        .map(col => `${this._validateAndQuoteIdentifier(col.name)} ${col.type}`)
        .join(', ');

      const constraints = tableSchema.constraints || [];
      const constraintsDef = constraints.length > 0 ? ', ' + constraints.join(', ') : '';

      const query = `CREATE TABLE IF NOT EXISTS ${safeTableName} (${columnDefs}${constraintsDef})`;
      console.log(`[DB Sync] Creating table: ${tableName}`);
      this.db!.exec(query);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteSchemaError(`Failed to create table ${tableName}: ${message}`, tableName);
    }
  }

  /**
   * Update existing table by adding missing columns (SQLite only)
   */
  updateTable(tableName: string, tableSchema: TableSchema): void {
    if (this.usePGLite) {
      return; // Schema already up to date in PGLite
    }
    
    try {
      const safeTableName = this._validateAndQuoteIdentifier(tableName);

      // Get current columns
      const currentColumns = this.db!.prepare(`PRAGMA table_info(${safeTableName})`).all() as Array<{
        name: string;
        type: string;
        notnull: number;
        dflt_value: any;
        pk: number;
      }>;
      const currentColumnNames = currentColumns.map(col => col.name);

      // Check for new columns to add
      const newColumns = tableSchema.columns.filter(col => !currentColumnNames.includes(col.name));

      if (newColumns.length > 0) {
        console.log(`[DB Sync] Adding ${newColumns.length} new column(s) to ${tableName}`);
        for (const col of newColumns) {
          const safeColName = this._validateAndQuoteIdentifier(col.name);
          const addColumnQuery = `ALTER TABLE ${safeTableName} ADD COLUMN ${safeColName} ${col.type}`;
          this.db!.exec(addColumnQuery);
          console.log(`[DB Sync] Added column ${col.name} to ${tableName}`);
        }
      }

      if (tableSchema.constraints && tableSchema.constraints.length > 0) {
        console.log(`[DB Sync] Note: Constraints for ${tableName} can only be set during table creation`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteSchemaError(`Failed to update table ${tableName}: ${message}`, tableName);
    }
  }

  /**
   * Initialize database tables and default data
   */
  async initTables(): Promise<void> {
    await this.synchronizeSchema();
    await this.initDefaultData();
  }

  /**
   * Initialize default data (users and prompt presets)
   */
  async initDefaultData(): Promise<void> {
    try {
      const now = Math.floor(Date.now() / 1000);
      
      // Initialize default user
      const initUserQuery = `
        INSERT OR IGNORE INTO users (uid, display_name, email, created_at)
        VALUES (?, ?, ?, ?)
      `;

      if (this.usePGLite) {
        const pgQuery = this.convertSQLiteQueryToPostgreSQL(initUserQuery);
        await this.pglite!.query(pgQuery, [
          this.defaultUserId,
          'Default User',
          'contact@mindstream.ai',
          now
        ]);
      } else {
        this.db!.prepare(initUserQuery).run(
          this.defaultUserId,
          'Default User',
          'contact@mindstream.ai',
          now
        );
      }

      // Initialize default prompt presets
      const defaultPresets: Array<[string, string, string, number]> = [
        ['school', 'School', 'You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.\n\nWhenever a question appears on the user\'s screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.\n\nIf the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.', 1],
        ['meetings', 'Meetings', 'You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.\n\nYou help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.', 1],
        ['sales', 'Sales', 'You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.\n\nYou provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.', 1],
        ['recruiting', 'Recruiting', 'You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.\n\nYou help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.', 1],
        ['customer-support', 'Customer Support', 'You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.\n\nYou help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.', 1],
      ];

      const presetQuery = `
        INSERT OR IGNORE INTO prompt_presets (id, uid, title, prompt, is_default, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `;

      for (const preset of defaultPresets) {
        if (this.usePGLite) {
          const pgQuery = this.convertSQLiteQueryToPostgreSQL(presetQuery);
          await this.pglite!.query(pgQuery, [preset[0], this.defaultUserId, preset[1], preset[2], preset[3], now]);
        } else {
          this.db!.prepare(presetQuery).run(preset[0], this.defaultUserId, preset[1], preset[2], preset[3], now);
        }
      }

      console.log('Default data initialized.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Failed to initialize default data: ${message}`);
    }
  }

  /**
   * Clean up empty sessions that have no associated data
   * @returns {number} Number of sessions deleted
   */
  async cleanupEmptySessions(): Promise<number> {
    console.log('[DB Cleanup] Checking for empty sessions...');
    
    try {
      const query = `
        SELECT s.id FROM sessions s
        LEFT JOIN transcripts t ON s.id = t.session_id
        LEFT JOIN ai_messages a ON s.id = a.session_id
        LEFT JOIN summaries su ON s.id = su.session_id
        WHERE t.id IS NULL AND a.id IS NULL AND su.session_id IS NULL
      `;

      const rows = await this.runQuery(query) as Array<{ id: string }>;

      if (rows.length === 0) {
        console.log('[DB Cleanup] No empty sessions found.');
        return 0;
      }

      const idsToDelete = rows.map(r => r.id);
      
      let deleteQuery: string;
      let result: any;
      
      if (this.usePGLite) {
        // PostgreSQL-style query with ANY array syntax
        deleteQuery = `DELETE FROM sessions WHERE id = ANY($1)`;
        result = await this.pglite!.query(deleteQuery, [idsToDelete]);
      } else {
        // SQLite-style query with IN clause
        const placeholders = idsToDelete.map(() => '?').join(',');
        deleteQuery = `DELETE FROM sessions WHERE id IN (${placeholders})`;
        result = this.db!.prepare(deleteQuery).run(idsToDelete);
      }

      const deletedCount = this.usePGLite ? result.affectedRows || 0 : result.changes;
      console.log(`[DB Cleanup] Successfully deleted ${deletedCount} empty sessions.`);
      
      return deletedCount;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Failed to cleanup empty sessions: ${message}`);
    }
  }

  /**
   * Close the database connection and cleanup resources
   */
  async close(): Promise<void> {
    if (this.kysely) {
      await this.kysely.destroy();
      this.kysely = null;
    }

    if (this.usePGLite) {
      if (this.pgliteClient) {
        await this.pgliteClient.closeTenantConnection(this.organizationId);
      }
      this.pglite = null;
      console.log('PGLite connection closed.');
    } else {
      if (this.db) {
        try {
          this.db.close();
          console.log('SQLite connection closed.');
        } catch (err) {
          console.error('SQLite connection close failed:', err);
        }
        this.db = null;
      }
    }

    this.isConnected = false;
    this.dbPath = null;
  }

  /**
   * Check if the client is connected
   * @returns {boolean} Connection status
   */
  isConnectionOpen(): boolean {
    if (this.usePGLite) {
      return this.isConnected && this.pglite !== null;
    } else {
      return this.isConnected && this.db !== null;
    }
  }

  /**
   * Get database connection information
   * @returns {object} Connection info
   */
  getConnectionInfo(): {
    isConnected: boolean;
    dbPath: string | null;
    defaultUserId: string;
    organizationId: string;
    usePGLite: boolean;
  } {
    return {
      isConnected: this.isConnected,
      dbPath: this.dbPath,
      defaultUserId: this.defaultUserId,
      organizationId: this.organizationId,
      usePGLite: this.usePGLite
    };
  }

  /**
   * Backup the database to a specified path
   * @param backupPath - Path where to save the backup
   * @throws {SQLiteError} When backup fails
   */
  async backup(backupPath: string): Promise<void> {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      if (this.usePGLite) {
        // For PGLite, we can export data and save it
        console.log(`[SQLiteClient] PGLite backup not yet implemented for: ${backupPath}`);
        // TODO: Implement PGLite backup functionality
      } else {
        if (!this.db) {
          throw new SQLiteConnectionError("SQLite database not connected");
        }
        this.db.backup(backupPath);
        console.log(`[SQLiteClient] Database backed up to: ${backupPath}`);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Database backup failed: ${message}`);
    }
  }

  /**
   * Get database size and statistics
   * @returns {object} Database statistics
   */
  async getStats(): Promise<{
    pageCount?: number;
    pageSize?: number;
    freePages?: number;
    totalSize: number;
    usedSize: number;
  }> {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      if (this.usePGLite) {
        // For PGLite, get approximate size statistics
        const stats = await this.pgliteClient.getTenantStats(this.organizationId);
        return {
          totalSize: stats?.size || 0,
          usedSize: stats?.size || 0
        };
      } else {
        if (!this.db) {
          throw new SQLiteConnectionError("SQLite database not connected");
        }
        
        const pageCount = this.db.pragma('page_count', { simple: true }) as number;
        const pageSize = this.db.pragma('page_size', { simple: true }) as number;
        const freePages = this.db.pragma('freelist_count', { simple: true }) as number;
        
        const totalSize = pageCount * pageSize;
        const usedSize = (pageCount - freePages) * pageSize;

        return {
          pageCount,
          pageSize,
          freePages,
          totalSize,
          usedSize
        };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Failed to get database stats: ${message}`);
    }
  }

  /**
   * Vacuum the database to reclaim space
   * @throws {SQLiteError} When vacuum fails
   */
  async vacuum(): Promise<void> {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      console.log('[SQLiteClient] Starting database vacuum...');
      
      if (this.usePGLite) {
        await this.pglite!.query('VACUUM');
      } else {
        this.db!.exec('VACUUM');
      }
      
      console.log('[SQLiteClient] Database vacuum completed');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Database vacuum failed: ${message}`);
    }
  }

  /**
   * Analyze the database to update statistics
   * @throws {SQLiteError} When analyze fails
   */
  async analyze(): Promise<void> {
    if (!this.isConnected) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      console.log('[SQLiteClient] Starting database analysis...');
      
      if (this.usePGLite) {
        await this.pglite!.query('ANALYZE');
      } else {
        this.db!.exec('ANALYZE');
      }
      
      console.log('[SQLiteClient] Database analysis completed');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Database analysis failed: ${message}`);
    }
  }
}

/**
 * Singleton instance of the SQLite client
 */
const sqliteClient = new SQLiteClient();

export default sqliteClient;