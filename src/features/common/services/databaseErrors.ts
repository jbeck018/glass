/**
 * Comprehensive Database Error Types for MindStream Glass
 * 
 * This module provides a complete hierarchy of database-specific error types
 * for improved error handling, debugging, and user experience across
 * SQLite, Supabase, and migration operations.
 */

/**
 * Base database error class with common properties
 */
export abstract class DatabaseError extends Error {
  public readonly timestamp: number;
  public readonly context?: Record<string, any>;

  constructor(
    message: string,
    public readonly code?: string,
    public readonly operation?: string,
    context?: Record<string, any>
  ) {
    super(message);
    this.name = 'DatabaseError';
    this.timestamp = Date.now();
    this.context = context;
  }

  /**
   * Convert error to JSON for logging and debugging
   */
  toJSON(): Record<string, any> {
    return {
      name: this.name,
      message: this.message,
      code: this.code,
      operation: this.operation,
      timestamp: this.timestamp,
      context: this.context,
      stack: this.stack
    };
  }

  /**
   * Get a user-friendly error message
   */
  getUserMessage(): string {
    return this.message;
  }

  /**
   * Check if error is recoverable
   */
  isRecoverable(): boolean {
    return false;
  }

  /**
   * Get suggested recovery actions
   */
  getRecoveryActions(): string[] {
    return [];
  }
}

// =============================================================================
// SQLite-Specific Errors
// =============================================================================

/**
 * Base SQLite error class
 */
export class SQLiteError extends DatabaseError {
  constructor(
    message: string,
    public readonly sqliteCode?: string,
    public readonly errno?: number,
    public readonly sql?: string,
    operation?: string,
    context?: Record<string, any>
  ) {
    super(message, `SQLITE_${sqliteCode || 'ERROR'}`, operation, context);
    this.name = 'SQLiteError';
  }

  getUserMessage(): string {
    switch (this.sqliteCode) {
      case 'BUSY':
        return 'Database is temporarily busy. Please try again.';
      case 'LOCKED':
        return 'Database is locked by another operation. Please wait and try again.';
      case 'READONLY':
        return 'Cannot modify read-only database.';
      case 'CORRUPT':
        return 'Database appears to be corrupted. Please contact support.';
      case 'FULL':
        return 'Database storage is full. Please free up space.';
      case 'CONSTRAINT':
        return 'Data validation failed. Please check your input.';
      default:
        return 'A database error occurred. Please try again.';
    }
  }

  isRecoverable(): boolean {
    const recoverableCodes = ['BUSY', 'LOCKED'];
    return recoverableCodes.includes(this.sqliteCode || '');
  }

  getRecoveryActions(): string[] {
    switch (this.sqliteCode) {
      case 'BUSY':
      case 'LOCKED':
        return ['Wait a moment and retry', 'Close other database connections'];
      case 'FULL':
        return ['Free up disk space', 'Clean up old data'];
      case 'CORRUPT':
        return ['Restore from backup', 'Contact technical support'];
      default:
        return ['Retry the operation', 'Check your data inputs'];
    }
  }
}

/**
 * SQLite connection errors
 */
export class SQLiteConnectionError extends SQLiteError {
  constructor(
    message: string,
    public readonly dbPath?: string,
    context?: Record<string, any>
  ) {
    super(message, 'CONNECTION_ERROR', undefined, undefined, 'connect', {
      ...context,
      dbPath
    });
    this.name = 'SQLiteConnectionError';
  }

  getUserMessage(): string {
    return 'Failed to connect to the local database. Please check if the application has proper file permissions.';
  }

  getRecoveryActions(): string[] {
    return [
      'Check file permissions',
      'Ensure database directory exists',
      'Restart the application',
      'Check available disk space'
    ];
  }
}

/**
 * SQLite constraint violation errors
 */
export class SQLiteConstraintError extends SQLiteError {
  constructor(
    message: string,
    public readonly constraint?: string,
    public readonly violationType?: 'UNIQUE' | 'FOREIGN_KEY' | 'CHECK' | 'NOT_NULL',
    sql?: string,
    context?: Record<string, any>
  ) {
    super(message, 'CONSTRAINT', undefined, sql, 'constraint_check', {
      ...context,
      constraint,
      violationType
    });
    this.name = 'SQLiteConstraintError';
  }

  getUserMessage(): string {
    switch (this.violationType) {
      case 'UNIQUE':
        return 'This record already exists. Please use different values.';
      case 'FOREIGN_KEY':
        return 'Cannot perform this operation due to related data constraints.';
      case 'CHECK':
        return 'Data validation failed. Please check your input values.';
      case 'NOT_NULL':
        return 'Required fields cannot be empty.';
      default:
        return 'Data validation failed. Please check your input.';
    }
  }

  getRecoveryActions(): string[] {
    switch (this.violationType) {
      case 'UNIQUE':
        return ['Use different values', 'Check for existing records'];
      case 'FOREIGN_KEY':
        return ['Ensure related records exist', 'Remove dependencies first'];
      case 'NOT_NULL':
        return ['Fill in all required fields'];
      default:
        return ['Validate your input data', 'Check data requirements'];
    }
  }
}

/**
 * SQLite schema-related errors
 */
export class SQLiteSchemaError extends SQLiteError {
  constructor(
    message: string,
    public readonly table?: string,
    public readonly column?: string,
    operation?: string,
    context?: Record<string, any>
  ) {
    super(message, 'SCHEMA_ERROR', undefined, undefined, operation, {
      ...context,
      table,
      column
    });
    this.name = 'SQLiteSchemaError';
  }

  getUserMessage(): string {
    return 'Database structure error. The application may need to be updated.';
  }

  getRecoveryActions(): string[] {
    return [
      'Update the application',
      'Run database migrations',
      'Contact technical support'
    ];
  }
}

/**
 * SQLite transaction errors
 */
export class SQLiteTransactionError extends SQLiteError {
  constructor(
    message: string,
    public readonly transactionType?: 'BEGIN' | 'COMMIT' | 'ROLLBACK',
    context?: Record<string, any>
  ) {
    super(message, 'TRANSACTION_ERROR', undefined, undefined, 'transaction', {
      ...context,
      transactionType
    });
    this.name = 'SQLiteTransactionError';
  }

  getUserMessage(): string {
    return 'Transaction failed. Your changes may not have been saved.';
  }

  isRecoverable(): boolean {
    return true;
  }

  getRecoveryActions(): string[] {
    return [
      'Retry the operation',
      'Check database connection',
      'Ensure no conflicting operations'
    ];
  }
}

// =============================================================================
// Supabase-Specific Errors
// =============================================================================

/**
 * Base Supabase error class
 */
export class SupabaseError extends DatabaseError {
  constructor(
    message: string,
    public readonly supabaseCode?: string,
    public readonly details?: any,
    public readonly hint?: string,
    operation?: string,
    context?: Record<string, any>
  ) {
    super(message, `SUPABASE_${supabaseCode || 'ERROR'}`, operation, {
      ...context,
      details,
      hint
    });
    this.name = 'SupabaseError';
  }

  getUserMessage(): string {
    switch (this.supabaseCode) {
      case 'PGRST116':
        return 'No data found matching your request.';
      case 'PGRST301':
        return 'You do not have permission to access this data.';
      case 'PGRST204':
        return 'Invalid request. Please check your input.';
      case '23505':
        return 'This record already exists.';
      case '23503':
        return 'Cannot delete this record due to dependencies.';
      case '42P01':
        return 'Database structure error. Please contact support.';
      default:
        return 'A server error occurred. Please try again.';
    }
  }

  isRecoverable(): boolean {
    const recoverableCodes = ['PGRST116', 'PGRST204', '23505'];
    return recoverableCodes.includes(this.supabaseCode || '');
  }

  getRecoveryActions(): string[] {
    switch (this.supabaseCode) {
      case 'PGRST301':
        return ['Check your permissions', 'Sign in again', 'Contact administrator'];
      case 'PGRST116':
        return ['Check your search criteria', 'Verify data exists'];
      case '23505':
        return ['Use different values', 'Update existing record instead'];
      case '23503':
        return ['Remove dependencies first', 'Check related data'];
      default:
        return ['Try again later', 'Check your internet connection'];
    }
  }
}

/**
 * Supabase connection errors
 */
export class SupabaseConnectionError extends SupabaseError {
  constructor(
    message: string,
    public readonly url?: string,
    context?: Record<string, any>
  ) {
    super(message, 'CONNECTION_ERROR', undefined, undefined, 'connect', {
      ...context,
      url
    });
    this.name = 'SupabaseConnectionError';
  }

  getUserMessage(): string {
    return 'Cannot connect to the server. Please check your internet connection.';
  }

  isRecoverable(): boolean {
    return true;
  }

  getRecoveryActions(): string[] {
    return [
      'Check your internet connection',
      'Try again in a few moments',
      'Switch to offline mode if available'
    ];
  }
}

/**
 * Supabase authentication errors
 */
export class SupabaseAuthError extends SupabaseError {
  constructor(
    message: string,
    code?: string,
    public readonly authAction?: 'signin' | 'signup' | 'signout' | 'refresh',
    context?: Record<string, any>
  ) {
    super(message, code || 'AUTH_ERROR', undefined, undefined, 'auth', {
      ...context,
      authAction
    });
    this.name = 'SupabaseAuthError';
  }

  getUserMessage(): string {
    switch (this.authAction) {
      case 'signin':
        return 'Sign in failed. Please check your email and password.';
      case 'signup':
        return 'Account creation failed. Please try again.';
      case 'signout':
        return 'Sign out failed. Please try again.';
      case 'refresh':
        return 'Session expired. Please sign in again.';
      default:
        return 'Authentication error. Please sign in again.';
    }
  }

  isRecoverable(): boolean {
    return this.authAction !== 'refresh';
  }

  getRecoveryActions(): string[] {
    switch (this.authAction) {
      case 'signin':
        return ['Check your credentials', 'Reset your password', 'Try again'];
      case 'signup':
        return ['Check your email format', 'Use a stronger password', 'Try again'];
      case 'refresh':
        return ['Sign in again'];
      default:
        return ['Sign in again', 'Check your internet connection'];
    }
  }
}

/**
 * Supabase query errors
 */
export class SupabaseQueryError extends SupabaseError {
  constructor(
    message: string,
    public readonly table?: string,
    public readonly queryOperation?: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE',
    code?: string,
    context?: Record<string, any>
  ) {
    super(message, code || 'QUERY_ERROR', undefined, undefined, 'query', {
      ...context,
      table,
      queryOperation
    });
    this.name = 'SupabaseQueryError';
  }

  getUserMessage(): string {
    switch (this.queryOperation) {
      case 'INSERT':
        return 'Failed to create record. Please check your input.';
      case 'UPDATE':
        return 'Failed to update record. Please try again.';
      case 'DELETE':
        return 'Failed to delete record. Please try again.';
      case 'SELECT':
        return 'Failed to load data. Please try again.';
      default:
        return 'Database operation failed. Please try again.';
    }
  }

  isRecoverable(): boolean {
    return true;
  }
}

/**
 * Supabase real-time subscription errors
 */
export class SupabaseRealtimeError extends SupabaseError {
  constructor(
    message: string,
    public readonly subscriptionId?: string,
    public readonly channel?: string,
    context?: Record<string, any>
  ) {
    super(message, 'REALTIME_ERROR', undefined, undefined, 'realtime', {
      ...context,
      subscriptionId,
      channel
    });
    this.name = 'SupabaseRealtimeError';
  }

  getUserMessage(): string {
    return 'Real-time updates are not working. Data may not be current.';
  }

  isRecoverable(): boolean {
    return true;
  }

  getRecoveryActions(): string[] {
    return [
      'Refresh the page',
      'Check your internet connection',
      'Try reconnecting'
    ];
  }
}

// =============================================================================
// Migration-Specific Errors
// =============================================================================

/**
 * Base migration error class
 */
export class MigrationError extends DatabaseError {
  constructor(
    message: string,
    code?: string,
    public readonly migrationVersion?: number,
    public readonly rollbackRequired?: boolean,
    operation?: string,
    context?: Record<string, any>
  ) {
    super(message, code || 'MIGRATION_ERROR', operation, {
      ...context,
      migrationVersion,
      rollbackRequired
    });
    this.name = 'MigrationError';
  }

  getUserMessage(): string {
    return 'Database migration failed. The application may not work correctly.';
  }

  getRecoveryActions(): string[] {
    const actions = ['Restart the application', 'Contact technical support'];
    if (this.rollbackRequired) {
      actions.unshift('Restore from backup');
    }
    return actions;
  }
}

/**
 * Schema migration errors
 */
export class SchemaMigrationError extends MigrationError {
  constructor(
    message: string,
    public readonly version: number,
    public readonly description?: string,
    context?: Record<string, any>
  ) {
    super(message, 'SCHEMA_MIGRATION_ERROR', version, true, 'schema_migration', {
      ...context,
      description
    });
    this.name = 'SchemaMigrationError';
  }

  getUserMessage(): string {
    return `Database schema migration v${this.version} failed. The application structure may be inconsistent.`;
  }
}

/**
 * Data migration errors
 */
export class DataMigrationError extends MigrationError {
  constructor(
    message: string,
    public readonly userId?: string,
    public readonly dataOperation?: string,
    context?: Record<string, any>
  ) {
    super(message, 'DATA_MIGRATION_ERROR', undefined, false, 'data_migration', {
      ...context,
      userId,
      dataOperation
    });
    this.name = 'DataMigrationError';
  }

  getUserMessage(): string {
    return 'Data migration failed. Some of your data may not be available.';
  }

  getRecoveryActions(): string[] {
    return [
      'Try syncing your data again',
      'Check your internet connection',
      'Contact support if data is missing'
    ];
  }
}

/**
 * Migration validation errors
 */
export class MigrationValidationError extends MigrationError {
  constructor(
    message: string,
    public readonly missingTables?: string[],
    public readonly missingIndexes?: string[],
    context?: Record<string, any>
  ) {
    super(message, 'MIGRATION_VALIDATION_ERROR', undefined, false, 'validation', {
      ...context,
      missingTables,
      missingIndexes
    });
    this.name = 'MigrationValidationError';
  }

  getUserMessage(): string {
    return 'Database validation failed. The application may not work correctly.';
  }

  getRecoveryActions(): string[] {
    return [
      'Run database repair',
      'Reinstall the application',
      'Contact technical support'
    ];
  }
}

// =============================================================================
// Encryption-Specific Errors
// =============================================================================

/**
 * Database encryption errors
 */
export class DatabaseEncryptionError extends DatabaseError {
  constructor(
    message: string,
    public readonly field?: string,
    public readonly encryptionOperation?: 'encrypt' | 'decrypt',
    context?: Record<string, any>
  ) {
    super(message, 'ENCRYPTION_ERROR', 'encryption', {
      ...context,
      field,
      encryptionOperation
    });
    this.name = 'DatabaseEncryptionError';
  }

  getUserMessage(): string {
    switch (this.encryptionOperation) {
      case 'encrypt':
        return 'Failed to secure your data. Please try again.';
      case 'decrypt':
        return 'Cannot access encrypted data. Your data may be corrupted.';
      default:
        return 'Data security error occurred.';
    }
  }

  getRecoveryActions(): string[] {
    switch (this.encryptionOperation) {
      case 'decrypt':
        return [
          'Check your encryption keys',
          'Restore from backup',
          'Contact technical support'
        ];
      default:
        return ['Try again', 'Contact technical support'];
    }
  }
}

// =============================================================================
// Utility Functions
// =============================================================================

/**
 * Error factory for creating appropriate error types from generic errors
 */
export class DatabaseErrorFactory {
  /**
   * Create appropriate error type from a generic error
   */
  static createFromError(
    error: Error,
    operation?: string,
    context?: Record<string, any>
  ): DatabaseError {
    const message = error.message;

    // SQLite error detection
    if (message.includes('SQLITE_')) {
      const sqliteCode = this.extractSQLiteCode(message);
      const errno = this.extractSQLiteErrno(error);
      
      if (sqliteCode === 'CONSTRAINT') {
        return new SQLiteConstraintError(message, undefined, undefined, undefined, context);
      }
      
      return new SQLiteError(message, sqliteCode, errno, undefined, operation, context);
    }

    // Supabase error detection
    if (message.includes('supabase') || message.includes('PGRST')) {
      const supabaseCode = this.extractSupabaseCode(message);
      return new SupabaseError(message, supabaseCode, undefined, undefined, operation, context);
    }

    // Migration error detection
    if (operation?.includes('migration')) {
      return new MigrationError(message, undefined, undefined, false, operation, context);
    }

    // Generic database error
    return new class extends DatabaseError {
      constructor() {
        super(message, 'UNKNOWN_ERROR', operation, context);
        this.name = 'UnknownDatabaseError';
      }
    }();
  }

  /**
   * Extract SQLite error code from error message
   */
  private static extractSQLiteCode(message: string): string | undefined {
    const match = message.match(/SQLITE_(\w+)/);
    return match ? match[1] : undefined;
  }

  /**
   * Extract SQLite errno from error object
   */
  private static extractSQLiteErrno(error: any): number | undefined {
    return error.errno || error.code;
  }

  /**
   * Extract Supabase error code from error message
   */
  private static extractSupabaseCode(message: string): string | undefined {
    const match = message.match(/PGRST(\d+)|(\d{5})/);
    return match ? (match[1] || match[2]) : undefined;
  }
}

/**
 * Error handler utility for consistent error processing
 */
export class DatabaseErrorHandler {
  private static logError(error: DatabaseError): void {
    console.error('[DatabaseError]', {
      name: error.name,
      message: error.message,
      code: error.code,
      operation: error.operation,
      context: error.context,
      timestamp: new Date(error.timestamp).toISOString()
    });
  }

  /**
   * Handle database error with logging and optional user notification
   */
  static handle(
    error: Error | DatabaseError,
    operation?: string,
    context?: Record<string, any>,
    notifyUser: boolean = false
  ): DatabaseError {
    let dbError: DatabaseError;

    if (error instanceof DatabaseError) {
      dbError = error;
    } else {
      dbError = DatabaseErrorFactory.createFromError(error, operation, context);
    }

    this.logError(dbError);

    if (notifyUser) {
      // In a real application, this would trigger user notification
      console.warn('[User Notification]', dbError.getUserMessage());
    }

    return dbError;
  }

  /**
   * Determine if an error should trigger a retry
   */
  static shouldRetry(error: DatabaseError, maxRetries: number = 3): boolean {
    return error.isRecoverable() && maxRetries > 0;
  }

  /**
   * Get user-friendly error message with recovery suggestions
   */
  static getUserFriendlyMessage(error: DatabaseError): {
    message: string;
    actions: string[];
  } {
    return {
      message: error.getUserMessage(),
      actions: error.getRecoveryActions()
    };
  }
}

/**
 * Export all error types and utilities
 */
export {
  // Base classes
  DatabaseError,
  
  // SQLite errors
  SQLiteError,
  SQLiteConnectionError,
  SQLiteConstraintError,
  SQLiteSchemaError,
  SQLiteTransactionError,
  
  // Supabase errors
  SupabaseError,
  SupabaseConnectionError,
  SupabaseAuthError,
  SupabaseQueryError,
  SupabaseRealtimeError,
  
  // Migration errors
  MigrationError,
  SchemaMigrationError,
  DataMigrationError,
  MigrationValidationError,
  
  // Encryption errors
  DatabaseEncryptionError,
  
  // Utilities
  DatabaseErrorFactory,
  DatabaseErrorHandler
};

export default DatabaseErrorHandler;