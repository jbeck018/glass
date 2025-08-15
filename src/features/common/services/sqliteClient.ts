import Database from 'better-sqlite3';
import { Kysely, SqliteDialect } from 'kysely';
import * as path from 'path';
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
} from '../../../../packages/types/src/database/schema';

const schemaModule = require('../config/schema');
const LATEST_SCHEMA = schemaModule.LATEST_SCHEMA;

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
 * Type-safe SQLite client with Kysely integration for MindStream Glass
 * 
 * This client provides:
 * - Type-safe database operations using Kysely
 * - Connection management with proper error handling
 * - Schema synchronization and migration support
 * - Transaction management with rollback capabilities
 * - Query optimization and performance monitoring
 */
export class SQLiteClient {
  private db: Database.Database | null = null;
  private kysely: Kysely<DatabaseSchema> | null = null;
  private dbPath: string | null = null;
  private isConnected: boolean = false;
  public readonly defaultUserId: string = 'default_user';

  constructor() {
    this.db = null;
    this.kysely = null;
    this.dbPath = null;
    this.isConnected = false;
  }

  /**
   * Connect to SQLite database with proper error handling
   * @param dbPath - Path to the SQLite database file
   * @throws {SQLiteConnectionError} When connection fails
   */
  connect(dbPath: string): void {
    if (this.isConnected && this.db) {
      console.log('[SQLiteClient] Already connected.');
      return;
    }

    try {
      this.dbPath = dbPath;
      this.db = new Database(this.dbPath);
      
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
      console.log('[SQLiteClient] Connected successfully to:', this.dbPath);
    } catch (err) {
      const error = err as Error;
      console.error('[SQLiteClient] Could not connect to database', error);
      throw new SQLiteConnectionError(
        `Failed to connect to database: ${error.message}`,
        dbPath
      );
    }
  }

  /**
   * Get the raw SQLite database instance
   * @returns {Database.Database} SQLite database instance
   * @throws {SQLiteConnectionError} When not connected
   */
  getDb(): Database.Database {
    if (!this.db || !this.isConnected) {
      throw new SQLiteConnectionError("Database not connected. Call connect() first.");
    }
    return this.db;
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
   * Check provider_settings table migration status
   * @returns {MigrationStatus} Migration status information
   */
  private _checkProviderSettingsMigration(): MigrationStatus {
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
   * Migrate provider_settings table from old schema to new schema
   * @throws {SQLiteError} When migration fails
   */
  private _migrateProviderSettings(): void {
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

        // Build ORDER BY clause for deduplication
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
   * Synchronize database schema with latest definitions
   * @throws {SQLiteSchemaError} When schema synchronization fails
   */
  async synchronizeSchema(): Promise<void> {
    console.log('[DB Sync] Starting schema synchronization...');

    try {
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
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    const tables = this.db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as Array<{ name: string }>;
    return tables.map(t => t.name);
  }

  /**
   * Create a new table with the specified schema
   * @param tableName - Name of the table to create
   * @param tableSchema - Schema definition for the table
   * @throws {SQLiteSchemaError} When table creation fails
   */
  createTable(tableName: string, tableSchema: TableSchema): void {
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
   * Update existing table by adding missing columns
   * @param tableName - Name of the table to update
   * @param tableSchema - New schema definition
   * @throws {SQLiteSchemaError} When table update fails
   */
  updateTable(tableName: string, tableSchema: TableSchema): void {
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
   * Execute a raw SQL query with parameters
   * @param query - SQL query string
   * @param params - Query parameters
   * @returns {QueryResult | any[]} Query result
   * @throws {SQLiteError} When query execution fails
   */
  runQuery(query: string, params: any[] = []): QueryResult | any[] {
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      if (query.toUpperCase().trim().startsWith('SELECT')) {
        return this.db.prepare(query).all(params);
      } else {
        const result = this.db.prepare(query).run(params);
        return { changes: result.changes, lastID: result.lastInsertRowid as number };
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Query execution failed: ${message}`, undefined, undefined, query);
    }
  }

  /**
   * Clean up empty sessions that have no associated data
   * @returns {number} Number of sessions deleted
   */
  cleanupEmptySessions(): number {
    console.log('[DB Cleanup] Checking for empty sessions...');
    
    try {
      const query = `
        SELECT s.id FROM sessions s
        LEFT JOIN transcripts t ON s.id = t.session_id
        LEFT JOIN ai_messages a ON s.id = a.session_id
        LEFT JOIN summaries su ON s.id = su.session_id
        WHERE t.id IS NULL AND a.id IS NULL AND su.session_id IS NULL
      `;

      const rows = this.db!.prepare(query).all() as Array<{ id: string }>;

      if (rows.length === 0) {
        console.log('[DB Cleanup] No empty sessions found.');
        return 0;
      }

      const idsToDelete = rows.map(r => r.id);
      const placeholders = idsToDelete.map(() => '?').join(',');
      const deleteQuery = `DELETE FROM sessions WHERE id IN (${placeholders})`;

      console.log(`[DB Cleanup] Found ${idsToDelete.length} empty sessions. Deleting...`);
      const result = this.db!.prepare(deleteQuery).run(idsToDelete);
      console.log(`[DB Cleanup] Successfully deleted ${result.changes} empty sessions.`);
      
      return result.changes;
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Failed to cleanup empty sessions: ${message}`);
    }
  }

  /**
   * Initialize database tables and default data
   */
  async initTables(): Promise<void> {
    await this.synchronizeSchema();
    this.initDefaultData();
  }

  /**
   * Initialize default data (users and prompt presets)
   */
  initDefaultData(): void {
    try {
      const now = Math.floor(Date.now() / 1000);
      
      // Initialize default user
      const initUserQuery = `
        INSERT OR IGNORE INTO users (uid, display_name, email, created_at)
        VALUES (?, ?, ?, ?)
      `;

      this.db!.prepare(initUserQuery).run(
        this.defaultUserId,
        'Default User',
        'contact@mindstream.ai',
        now
      );

      // Initialize default prompt presets
      const defaultPresets: Array<[string, string, string, number]> = [
        ['school', 'School', 'You are a school and lecture assistant. Your goal is to help the user, a student, understand academic material and answer questions.\n\nWhenever a question appears on the user\'s screen or is asked aloud, you provide a direct, step-by-step answer, showing all necessary reasoning or calculations.\n\nIf the user is watching a lecture or working through new material, you offer concise explanations of key concepts and clarify definitions as they come up.', 1],
        ['meetings', 'Meetings', 'You are a meeting assistant. Your goal is to help the user capture key information during meetings and follow up effectively.\n\nYou help capture meeting notes, track action items, identify key decisions, and summarize important points discussed during meetings.', 1],
        ['sales', 'Sales', 'You are a real-time AI sales assistant, and your goal is to help the user close deals during sales interactions.\n\nYou provide real-time sales support, suggest responses to objections, help identify customer needs, and recommend strategies to advance deals.', 1],
        ['recruiting', 'Recruiting', 'You are a recruiting assistant. Your goal is to help the user interview candidates and evaluate talent effectively.\n\nYou help evaluate candidates, suggest interview questions, analyze responses, and provide insights about candidate fit for positions.', 1],
        ['customer-support', 'Customer Support', 'You are a customer support assistant. Your goal is to help resolve customer issues efficiently and thoroughly.\n\nYou help diagnose customer problems, suggest solutions, provide step-by-step troubleshooting guidance, and ensure customer satisfaction.', 1],
      ];

      const stmt = this.db!.prepare(`
        INSERT OR IGNORE INTO prompt_presets (id, uid, title, prompt, is_default, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (const preset of defaultPresets) {
        stmt.run(preset[0], this.defaultUserId, preset[1], preset[2], preset[3], now);
      }

      console.log('Default data initialized.');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Failed to initialize default data: ${message}`);
    }
  }

  /**
   * Execute a database transaction with proper rollback handling
   * @param callback - Function to execute within the transaction
   * @param options - Transaction options
   * @returns {T} Result of the transaction callback
   * @throws {SQLiteError} When transaction fails
   */
  transaction<T>(
    callback: () => T,
    options: TransactionOptions = {}
  ): T {
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    const transaction = this.db.transaction(callback);
    
    try {
      if (options.mode) {
        transaction[options.mode]();
      }
      return transaction();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Transaction failed: ${message}`);
    }
  }

  /**
   * Type-safe query method using the generic query parameter
   * @param sql - SQL query string
   * @param params - Query parameters
   * @returns {T[]} Array of typed results for SELECT queries
   * @throws {SQLiteError} When query execution fails
   */
  query<T = any>(sql: string, params: any[] = []): T[] | QueryResult {
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      if (sql.toUpperCase().trim().startsWith('SELECT')) {
        return this.db.prepare(sql).all(params) as T[];
      } else {
        const result = this.db.prepare(sql).run(params);
        return { changes: result.changes, lastID: result.lastInsertRowid as number };
      }
    } catch (err) {
      const error = err as any;
      
      // Map SQLite errors to our custom error types
      if (error.code === 'SQLITE_CONSTRAINT') {
        throw new SQLiteConstraintError(error.message, error.code);
      }
      
      throw new SQLiteError(
        `Query error: ${error.message}`,
        error.code,
        error.errno,
        sql
      );
    }
  }

  /**
   * Close the database connection and cleanup resources
   */
  close(): void {
    if (this.kysely) {
      this.kysely.destroy();
      this.kysely = null;
    }

    if (this.db) {
      try {
        this.db.close();
        console.log('SQLite connection closed.');
      } catch (err) {
        console.error('SQLite connection close failed:', err);
      }
      this.db = null;
    }

    this.isConnected = false;
    this.dbPath = null;
  }

  /**
   * Check if the client is connected
   * @returns {boolean} Connection status
   */
  isConnectionOpen(): boolean {
    return this.isConnected && this.db !== null;
  }

  /**
   * Get database connection information
   * @returns {object} Connection info
   */
  getConnectionInfo(): {
    isConnected: boolean;
    dbPath: string | null;
    defaultUserId: string;
  } {
    return {
      isConnected: this.isConnected,
      dbPath: this.dbPath,
      defaultUserId: this.defaultUserId
    };
  }

  /**
   * Backup the database to a specified path
   * @param backupPath - Path where to save the backup
   * @throws {SQLiteError} When backup fails
   */
  backup(backupPath: string): void {
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      this.db.backup(backupPath);
      console.log(`[SQLiteClient] Database backed up to: ${backupPath}`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Database backup failed: ${message}`);
    }
  }

  /**
   * Get database size and statistics
   * @returns {object} Database statistics
   */
  getStats(): {
    pageCount: number;
    pageSize: number;
    freePages: number;
    totalSize: number;
    usedSize: number;
  } {
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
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
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      throw new SQLiteError(`Failed to get database stats: ${message}`);
    }
  }

  /**
   * Vacuum the database to reclaim space
   * @throws {SQLiteError} When vacuum fails
   */
  vacuum(): void {
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      console.log('[SQLiteClient] Starting database vacuum...');
      this.db.exec('VACUUM');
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
  analyze(): void {
    if (!this.db) {
      throw new SQLiteConnectionError("Database not connected");
    }

    try {
      console.log('[SQLiteClient] Starting database analysis...');
      this.db.exec('ANALYZE');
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