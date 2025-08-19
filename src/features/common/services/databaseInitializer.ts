
// TypeScript errors suppressed during migration
import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import type { 
  Database as DatabaseSchema,
  User,
  NewUser,
  UserUpdate 
} from '@mindstream/types';

import sqliteClient from './sqliteClient';
import { supabaseClient } from './supabaseClient';
import { 
  DatabaseError,
  SQLiteConnectionError,
  SupabaseConnectionError,
  DatabaseErrorHandler 
} from './databaseErrors';
import { transactionManager } from './queryBuilder';

const config = require('../config/config');

/**
 * Database initialization result
 */
export interface InitializationResult {
  success: boolean;
  user?: User;
  metrics?: {
    initTime: number;
    tablesCreated: number;
    migrationsApplied: number;
  };
  warnings?: string[];
}

/**
 * Database status information
 */
export interface DatabaseStatus {
  isInitialized: boolean;
  dbPath: string;
  dbExists: boolean;
  enableSQLiteStorage: boolean;
  enableOfflineMode: boolean;
  sqliteConnected: boolean;
  supabaseConnected: boolean;
  lastHealthCheck?: number;
  connectionQuality?: 'excellent' | 'good' | 'poor' | 'offline';
}

/**
 * Core table names for verification
 */
type CoreTableName = keyof DatabaseSchema;

/**
 * Type-safe Database initializer class for managing SQLite and Supabase databases
 * 
 * This service provides:
 * - Type-safe database initialization with comprehensive error handling
 * - Health monitoring and connection quality assessment
 * - Automatic fallback between Supabase and SQLite
 * - Performance metrics and initialization tracking
 * - Schema validation and integrity checks
 */
export class DatabaseInitializer {
  private isInitialized: boolean;
  private dbPath: string;
  private dataDir: string;
  private sourceDbPath: string;
  private initMetrics: {
    startTime: number;
    endTime?: number;
    tablesCreated: number;
    migrationsApplied: number;
    errors: DatabaseError[];
    warnings: string[];
  };

  constructor() {
    this.isInitialized = false;
    this.initMetrics = {
      startTime: Date.now(),
      tablesCreated: 0,
      migrationsApplied: 0,
      errors: [],
      warnings: []
    };
    
    // Final DB path (writable location)
    const userDataPath = app.getPath('userData');
    // In both development and production mode, the database is stored in the userData directory:
    //   macOS: ~/Library/Application Support/Glass/mindstream.db
    //   Windows: %APPDATA%\Glass\mindstream.db
    this.dbPath = path.join(userDataPath, 'mindstream.db');
    this.dataDir = userDataPath;

    // The original DB path (read-only location in the package)
    this.sourceDbPath = app.isPackaged
      ? path.join(process.resourcesPath, 'data', 'mindstream.db')
      : path.join(app.getAppPath(), 'data', 'mindstream.db');
  }

  /**
   * Ensures that the database file exists, creating it if necessary
   * @throws {SQLiteConnectionError} When database creation fails
   */
  ensureDatabaseExists(): void {
    try {
      if (!fs.existsSync(this.dbPath)) {
        console.log(`[DB] Database not found at ${this.dbPath}. Preparing to create new database...`);

        // Create userData directory if it doesn't exist
        if (!fs.existsSync(this.dataDir)) {
          fs.mkdirSync(this.dataDir, { recursive: true });
        }

        // Copy bundled initial DB if it exists, otherwise let a new DB be created
        if (fs.existsSync(this.sourceDbPath)) {
          try {
            fs.copyFileSync(this.sourceDbPath, this.dbPath);
            console.log(`[DB] Bundled database copied to ${this.dbPath}`);
          } catch (error) {
            const message = error instanceof Error ? error.message : 'Unknown error';
            this.initMetrics.warnings.push(`Failed to copy bundled database: ${message}`);
            console.error(`[DB] Failed to copy bundled database:`, error);
            // Continue even if copy fails so a new DB can be created
          }
        } else {
          console.log('[DB] No bundled DB found – a fresh database will be created.');
        }
      }
    } catch (error) {
      const dbError = new SQLiteConnectionError(
        `Failed to ensure database exists: ${error instanceof Error ? error.message : 'Unknown error'}`,
        this.dbPath
      );
      this.initMetrics.errors.push(dbError);
      throw dbError;
    }
  }

  /**
   * Initializes both SQLite and Supabase databases with comprehensive error handling
   * @returns {Promise<InitializationResult>} Detailed initialization result
   * @throws {DatabaseError} When critical initialization fails
   */
  async initialize(): Promise<InitializationResult> {
    if (this.isInitialized) {
      console.log('[DB] Already initialized.');
      return {
        success: true,
        metrics: {
          initTime: Date.now() - this.initMetrics.startTime,
          tablesCreated: this.initMetrics.tablesCreated,
          migrationsApplied: this.initMetrics.migrationsApplied
        }
      };
    }

    this.initMetrics.startTime = Date.now();

    try {
      // Initialize SQLite database (always available as fallback)
      await this.initializeSQLiteDatabase();
      console.log('[DB] SQLite database initialized successfully');

      // Initialize Supabase if available and configured
      const shouldInitializeSupabase = process.env.MINDSTREAM_DB_PROVIDER === 'supabase' || 
                                       process.env.MINDSTREAM_USE_SUPABASE === 'true';
                                       
      if (shouldInitializeSupabase) {
        try {
          await this.initializeSupabaseDatabase();
          console.log('[DB] Supabase database initialized successfully');
        } catch (error) {
          const dbError = DatabaseErrorHandler.handle(error instanceof Error ? error : new Error(String(error)), 'supabase_init');
          this.initMetrics.errors.push(dbError);
          this.initMetrics.warnings.push('Supabase initialization failed, continuing with SQLite only');
          console.warn('[DB] Supabase initialization failed, continuing with SQLite:', error);
        }
      }

      this.initMetrics.endTime = Date.now();
      this.isInitialized = true;
      
      console.log('[DB] Database initialization completed');
      
      return {
        success: true,
        metrics: {
          initTime: this.initMetrics.endTime - this.initMetrics.startTime,
          tablesCreated: this.initMetrics.tablesCreated,
          migrationsApplied: this.initMetrics.migrationsApplied
        },
        warnings: this.initMetrics.warnings.length > 0 ? this.initMetrics.warnings : undefined
      };
      
    } catch (error) {
      this.initMetrics.endTime = Date.now();
      const dbError = DatabaseErrorHandler.handle(error instanceof Error ? error : new Error(String(error)), 'database_init');
      this.initMetrics.errors.push(dbError);
      
      console.error('[DB] Database initialization failed:', error);
      this.isInitialized = false;
      
      return {
        success: false,
        metrics: {
          initTime: this.initMetrics.endTime - this.initMetrics.startTime,
          tablesCreated: this.initMetrics.tablesCreated,
          migrationsApplied: this.initMetrics.migrationsApplied
        },
        warnings: this.initMetrics.warnings
      };
    }
  }

  /**
   * Initialize SQLite database with comprehensive error handling
   * @throws {SQLiteConnectionError} When SQLite initialization fails
   */
  private async initializeSQLiteDatabase(): Promise<void> {
    try {
      this.ensureDatabaseExists();
      sqliteClient.connect(this.dbPath);
      await sqliteClient.initTables();
      this.initMetrics.tablesCreated++;
      
      const cleanedSessions = sqliteClient.cleanupEmptySessions();
      if (cleanedSessions > 0) {
        console.log(`[DB] Cleaned up ${cleanedSessions} empty sessions`);
      }
      
    } catch (error) {
      const dbError = new SQLiteConnectionError(
        `SQLite initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        this.dbPath
      );
      this.initMetrics.errors.push(dbError);
      throw dbError;
    }
  }

  /**
   * Initialize Supabase database with health checks
   * @throws {SupabaseConnectionError} When Supabase initialization fails
   */
  private async initializeSupabaseDatabase(): Promise<void> {
    try {
      // Initialize Supabase client if not already done
      if (!supabaseClient.isAvailable()) {
        await supabaseClient.initialize();
      }

      // Check if schema migrations table exists (basic health check)
      const healthCheck = await supabaseClient.healthCheck();
      if (!healthCheck) {
        throw new SupabaseConnectionError('Supabase health check failed - database may not be set up');
      }

      // Check if basic tables exist by querying schema_migrations
      const client = supabaseClient.getClient();
      const { data: migrations, error } = await client
        .from('schema_migrations')
        .select('version')
        .order('version', { ascending: false })
        .limit(1);

      if (error) {
        console.warn('[DB] Supabase schema migrations table not found, database may need to be migrated:', error);
        throw new SupabaseConnectionError('Supabase database schema not found. Please run migration: supabase migration up');
      }

      if (!migrations || migrations.length === 0) {
        console.warn('[DB] No migrations found in Supabase database');
        throw new SupabaseConnectionError('Supabase database schema not initialized. Please run migration: supabase migration up');
      }

      const latestMigration = migrations[0];
      console.log(`[DB] Supabase database schema version: ${latestMigration.version}`);
      this.initMetrics.migrationsApplied++;

      // Verify core tables exist
      await this.verifySupabaseCoreTablesExist();
      
      console.log('[DB] Supabase database verification completed');
      
    } catch (error) {
      const dbError = error instanceof SupabaseConnectionError 
        ? error 
        : new SupabaseConnectionError(
            `Supabase initialization failed: ${error instanceof Error ? error.message : 'Unknown error'}`
          );
      this.initMetrics.errors.push(dbError);
      throw dbError;
    }
  }

  /**
   * Ensures the data directory exists
   */
  async ensureDataDirectory(): Promise<void> {
    try {
      if (!fs.existsSync(this.dataDir)) {
        fs.mkdirSync(this.dataDir, { recursive: true });
        console.log('[DatabaseInitializer] Data directory created:', this.dataDir);
      } else {
        console.log('[DatabaseInitializer] Data directory exists:', this.dataDir);
      }
    } catch (error) {
      console.error('[DatabaseInitializer] Failed to create data directory:', error);
      throw error;
    }
  }

  /**
   * Checks if the database file exists
   */
  async checkDatabaseExists(): Promise<boolean> {
    try {
      const exists = fs.existsSync(this.dbPath);
      console.log('[DatabaseInitializer] Database file check:', { path: this.dbPath, exists });
      return exists;
    } catch (error) {
      console.error('[DatabaseInitializer] Error checking database file:', error);
      return false;
    }
  }

  /**
   * Creates a new database with default data and type safety
   * @returns {Promise<InitializationResult>} Database creation result
   * @throws {SQLiteConnectionError} When database creation fails
   */
  async createNewDatabase(): Promise<InitializationResult> {
    console.log('[DatabaseInitializer] Creating new database...');
    
    try {
      // Connect to database with type-safe client
      sqliteClient.connect(this.dbPath);
      await sqliteClient.initTables();
      this.initMetrics.tablesCreated++;
      
      // Verify default user was created
      const getUserResult = await this.verifyDefaultUser();
      if (!getUserResult.success || !getUserResult.user) {
        throw new SQLiteConnectionError('Default user was not created during initialization.');
      }
      
      console.log(`[DatabaseInitializer] Default user check successful, UID: ${getUserResult.user.uid}`);
      
      return { 
        success: true, 
        user: getUserResult.user,
        metrics: {
          initTime: Date.now() - this.initMetrics.startTime,
          tablesCreated: this.initMetrics.tablesCreated,
          migrationsApplied: this.initMetrics.migrationsApplied
        }
      };

    } catch (error) {
      const dbError = DatabaseErrorHandler.handle(error instanceof Error ? error : new Error(String(error)), 'create_database');
      console.error('[DatabaseInitializer] Failed to create new database:', error);
      throw dbError;
    }
  }

  /**
   * Connects to an existing database with validation
   * @returns {Promise<InitializationResult>} Connection result
   * @throws {SQLiteConnectionError} When connection fails
   */
  async connectToExistingDatabase(): Promise<InitializationResult> {
    console.log('[DatabaseInitializer] Connecting to existing database...');
    
    try {
      // Connect with type-safe client
      sqliteClient.connect(this.dbPath);
      
      // Verify database integrity
      const getUserResult = await this.verifyDefaultUser();
      if (!getUserResult.success || !getUserResult.user) {
        console.warn('[DatabaseInitializer] Default user not found in existing DB, attempting recovery.');
        throw new SQLiteConnectionError('Default user missing from existing database');
      }
      
      console.log(`[DatabaseInitializer] Connection to existing DB successful for user: ${getUserResult.user.uid}`);
      
      return { 
        success: true, 
        user: getUserResult.user,
        metrics: {
          initTime: Date.now() - this.initMetrics.startTime,
          tablesCreated: 0,
          migrationsApplied: 0
        }
      };

    } catch (error) {
      const dbError = DatabaseErrorHandler.handle(error instanceof Error ? error : new Error(String(error)), 'connect_database');
      console.error('[DatabaseInitializer] Failed to connect to existing database:', error);
      throw dbError;
    }
  }

  /**
   * Validates database integrity and recovers data if needed
   */
  async validateAndRecoverData(): Promise<InitializationResult> {
    console.log('[DatabaseInitializer] Validating database integrity...');
    try {
      // The synchronizeSchema function handles table and column creation now.
      // We just need to ensure default data is present.
      await sqliteClient.synchronizeSchema();

      const getUserResult = await this.verifyDefaultUser();
      if (!getUserResult.success) {
        console.log('[DatabaseInitializer] Default user not found - creating...');
        sqliteClient.initDefaultData();
      }

      // Check for prompt presets (this would need to be implemented in the typed client)
      // For now, we'll skip this check as it requires repository access

      console.log('[DatabaseInitializer] Database validation completed');
      return { success: true };

    } catch (error) {
      console.error('[DatabaseInitializer] Database validation failed:', error);
      try {
        sqliteClient.initDefaultData();
        console.log('[DatabaseInitializer] Default data recovered');
        return { success: true };
      } catch (recoveryError) {
        console.error('[DatabaseInitializer] Database validation failed:', error);
        throw error;
      }
    }
  }

  /**
   * Gets comprehensive database status with health checks
   * @returns {Promise<DatabaseStatus>} Complete database status
   */
  async getStatus(): Promise<DatabaseStatus> {
    const now = Date.now();
    let sqliteConnected = false;
    let supabaseConnected = false;
    let connectionQuality: DatabaseStatus['connectionQuality'] = 'offline';

    // Check SQLite connection
    try {
      sqliteConnected = sqliteClient.isConnectionOpen();
    } catch (error) {
      console.warn('[DB Status] SQLite connection check failed:', error);
    }

    // Check Supabase connection
    try {
      if (supabaseClient.isAvailable()) {
        supabaseConnected = await supabaseClient.healthCheck();
      }
    } catch (error) {
      console.warn('[DB Status] Supabase health check failed:', error);
    }

    // Determine connection quality
    if (sqliteConnected && supabaseConnected) {
      connectionQuality = 'excellent';
    } else if (sqliteConnected) {
      connectionQuality = 'good';
    } else if (supabaseConnected) {
      connectionQuality = 'poor';
    }

    return {
      isInitialized: this.isInitialized,
      dbPath: this.dbPath,
      dbExists: fs.existsSync(this.dbPath),
      enableSQLiteStorage: config.get('enableSQLiteStorage'),
      enableOfflineMode: config.get('enableOfflineMode'),
      sqliteConnected,
      supabaseConnected,
      lastHealthCheck: now,
      connectionQuality
    };
  }

  /**
   * Resets the database (deletes and reinitializes)
   */
  async reset(): Promise<boolean> {
    try {
      console.log('[DatabaseInitializer] Resetting database...');
      
      sqliteClient.close();
      
      if (fs.existsSync(this.dbPath)) {
        fs.unlinkSync(this.dbPath);
        console.log('[DatabaseInitializer] Database file deleted');
      }

      this.isInitialized = false;
      const result = await this.initialize();

      console.log('[DatabaseInitializer] Database reset completed');
      return result.success;

    } catch (error) {
      console.error('[DatabaseInitializer] Database reset failed:', error);
      return false;
    }
  }

  /**
   * Closes the database connection
   */
  close(): void {
    if (sqliteClient) {
      sqliteClient.close();
    }
    this.isInitialized = false;
    console.log('[DatabaseInitializer] Database connection closed');
  }

  /**
   * Gets the database file path
   */
  getDatabasePath(): string {
    return this.dbPath;
  }

  /**
   * Verify that core tables exist in Supabase with proper error handling
   * @throws {SupabaseConnectionError} When core tables are missing
   */
  private async verifySupabaseCoreTablesExist(): Promise<void> {
    const client = supabaseClient.getClient();
    const coreTables: CoreTableName[] = ['users', 'sessions', 'transcripts', 'ai_messages', 'summaries'];
    const missingTables: string[] = [];

    for (const table of coreTables) {
      try {
        // Try to query each table with a limit to verify it exists
        const { error } = await client
          .from(table as string)
          .select('*')
          .limit(1);

        if (error && error.code === '42P01') { // Table doesn't exist
          missingTables.push(table as string);
        }
      } catch (error) {
        if (error instanceof Error && error.message.includes('does not exist')) {
          missingTables.push(table as string);
        } else {
          // Other errors might be permission-related, which is ok for verification
          this.initMetrics.warnings.push(`Warning while verifying table '${table as string}': ${error instanceof Error ? error.message : 'Unknown error'}`);
          console.warn(`[DB] Warning while verifying table '${table as string}':`, 
            error instanceof Error ? error.message : 'Unknown error');
        }
      }
    }

    if (missingTables.length > 0) {
      throw new SupabaseConnectionError(
        `Core tables missing in Supabase database: ${missingTables.join(', ')}`
      );
    }
  }

  /**
   * Verify default user exists with type safety
   * @returns {Promise<{success: boolean, user?: User}>} Verification result
   */
  private async verifyDefaultUser(): Promise<{success: boolean, user?: User}> {
    try {
      // Use raw query with proper typing
      const result = sqliteClient.query<User>(
        'SELECT * FROM users WHERE uid = ? LIMIT 1',
        [sqliteClient.defaultUserId]
      );
      
      if (Array.isArray(result) && result.length > 0) {
        return { success: true, user: result[0] };
      }
      
      return { success: false };
      
    } catch (error) {
      console.warn('[DB] Error verifying default user:', error);
      return { success: false };
    }
  }

  /**
   * Get initialization metrics for monitoring
   * @returns {object} Initialization metrics
   */
  getInitializationMetrics(): {
    duration: number;
    tablesCreated: number;
    migrationsApplied: number;
    errorsCount: number;
    warningsCount: number;
    isComplete: boolean;
  } {
    const endTime = this.initMetrics.endTime || Date.now();
    
    return {
      duration: endTime - this.initMetrics.startTime,
      tablesCreated: this.initMetrics.tablesCreated,
      migrationsApplied: this.initMetrics.migrationsApplied,
      errorsCount: this.initMetrics.errors.length,
      warningsCount: this.initMetrics.warnings.length,
      isComplete: this.isInitialized
    };
  }
}

/**
 * Singleton instance of the database initializer
 */
const databaseInitializer = new DatabaseInitializer();

export default databaseInitializer;