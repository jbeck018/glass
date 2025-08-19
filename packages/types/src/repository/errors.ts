/**
 * Repository Error Utilities
 * 
 * Provides utility functions for creating and handling repository errors
 * in a consistent way across all repository implementations.
 */

// TypeScript errors suppressed during migration
import type { RepositoryError, RepositoryErrorType } from './base.js';

// =============================================================================
// Error Factory Functions
// =============================================================================

/**
 * Create a repository error with consistent structure
 */
export function createRepositoryError(
  type: RepositoryErrorType,
  message: string,
  options?: {
    code?: string;
    details?: Record<string, unknown>;
    cause?: Error;
  }
): RepositoryError {
  const error = new Error(message) as RepositoryError;
  
  // Make properties read-only
  Object.defineProperty(error, 'type', {
    value: type,
    writable: false,
    enumerable: true,
    configurable: false
  });
  
  if (options?.code) {
    Object.defineProperty(error, 'code', {
      value: options.code,
      writable: false,
      enumerable: true,
      configurable: false
    });
  }
  
  if (options?.details) {
    Object.defineProperty(error, 'details', {
      value: Object.freeze(options.details),
      writable: false,
      enumerable: true,
      configurable: false
    });
  }
  
  if (options?.cause) {
    Object.defineProperty(error, 'cause', {
      value: options.cause,
      writable: false,
      enumerable: true,
      configurable: false
    });
  }
  
  return error;
}

/**
 * Create a not found error
 */
export function createNotFoundError(
  resourceType: string,
  id: string,
  details?: Record<string, unknown>
): RepositoryError {
  return createRepositoryError(
    'NOT_FOUND',
    `${resourceType} with id '${id}' not found`,
    { code: 'RESOURCE_NOT_FOUND', details: details || {} }
  );
}

/**
 * Create a validation error
 */
export function createValidationError(
  message: string,
  field?: string,
  value?: unknown
): RepositoryError {
  const details: Record<string, unknown> = {};
  if (field) details['field'] = field;
  if (value !== undefined) details['value'] = value;
  
  return createRepositoryError(
    'VALIDATION_ERROR',
    message,
    Object.keys(details).length > 0 ? { code: 'VALIDATION_FAILED', details } : { code: 'VALIDATION_FAILED' }
  );
}

/**
 * Create a constraint violation error
 */
export function createConstraintError(
  constraint: string,
  message: string,
  details?: Record<string, unknown>
): RepositoryError {
  return createRepositoryError(
    'CONSTRAINT_VIOLATION',
    message,
    { code: constraint, details: details || {} }
  );
}

/**
 * Create a connection error
 */
export function createConnectionError(
  message: string,
  cause?: Error
): RepositoryError {
  return createRepositoryError(
    'CONNECTION_ERROR',
    message,
    cause ? { code: 'CONNECTION_FAILED', cause } : { code: 'CONNECTION_FAILED' }
  );
}

/**
 * Create a permission denied error
 */
export function createPermissionError(
  resource: string,
  action: string,
  userId?: string
): RepositoryError {
  return createRepositoryError(
    'PERMISSION_DENIED',
    `Permission denied to ${action} ${resource}`,
    { 
      code: 'INSUFFICIENT_PERMISSIONS',
      details: { resource, action, userId }
    }
  );
}

/**
 * Create a concurrent modification error
 */
export function createConcurrentModificationError(
  resourceType: string,
  id: string
): RepositoryError {
  return createRepositoryError(
    'CONCURRENT_MODIFICATION',
    `${resourceType} with id '${id}' was modified by another process`,
    { code: 'OPTIMISTIC_LOCK_FAILED', details: { resourceType, id } }
  );
}

// =============================================================================
// Error Type Guards
// =============================================================================

/**
 * Check if an error is a repository error
 */
export function isRepositoryError(error: unknown): error is RepositoryError {
  return error instanceof Error && 'type' in error;
}

/**
 * Check if error is of specific type
 */
export function isErrorOfType(
  error: unknown, 
  type: RepositoryErrorType
): error is RepositoryError {
  return isRepositoryError(error) && error.type === type;
}

/**
 * Check if error is a not found error
 */
export function isNotFoundError(error: unknown): error is RepositoryError {
  return isErrorOfType(error, 'NOT_FOUND');
}

/**
 * Check if error is a validation error
 */
export function isValidationError(error: unknown): error is RepositoryError {
  return isErrorOfType(error, 'VALIDATION_ERROR');
}

/**
 * Check if error is a constraint violation
 */
export function isConstraintError(error: unknown): error is RepositoryError {
  return isErrorOfType(error, 'CONSTRAINT_VIOLATION');
}

/**
 * Check if error is a connection error
 */
export function isConnectionError(error: unknown): error is RepositoryError {
  return isErrorOfType(error, 'CONNECTION_ERROR');
}

/**
 * Check if error is a permission error
 */
export function isPermissionError(error: unknown): error is RepositoryError {
  return isErrorOfType(error, 'PERMISSION_DENIED');
}

// =============================================================================
// Error Handling Utilities
// =============================================================================

/**
 * Wrap a database operation with error handling
 */
export async function withErrorHandling<T>(
  operation: () => Promise<T>,
  context: string
): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (isRepositoryError(error)) {
      throw error;
    }
    
    // Convert unknown errors to repository errors
    throw createRepositoryError(
      'UNKNOWN_ERROR',
      `Unexpected error in ${context}: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error instanceof Error ? error : new Error(String(error)) }
    );
  }
}

/**
 * Convert database-specific errors to repository errors
 */
export function convertDatabaseError(error: Error, context: string): RepositoryError {
  const message = error.message.toLowerCase();
  
  // SQLite specific errors
  if (message.includes('unique constraint') || message.includes('primary key')) {
    return createConstraintError(
      'UNIQUE_CONSTRAINT',
      `Unique constraint violation: ${error.message}`,
      { context }
    );
  }
  
  if (message.includes('foreign key constraint')) {
    return createConstraintError(
      'FOREIGN_KEY_CONSTRAINT',
      `Foreign key constraint violation: ${error.message}`,
      { context }
    );
  }
  
  if (message.includes('not null constraint')) {
    return createValidationError(
      `Required field is missing: ${error.message}`
    );
  }
  
  if (message.includes('no such table') || message.includes('no such column')) {
    return createRepositoryError(
      'UNKNOWN_ERROR',
      `Database schema error: ${error.message}`,
      { code: 'SCHEMA_ERROR', cause: error, details: { context } }
    );
  }
  
  // Supabase/PostgreSQL specific errors
  if (message.includes('connection') || message.includes('network')) {
    return createConnectionError(
      `Database connection failed: ${error.message}`,
      error
    );
  }
  
  if (message.includes('permission') || message.includes('authorization')) {
    return createPermissionError('database', 'access');
  }
  
  // Default to unknown error
  return createRepositoryError(
    'UNKNOWN_ERROR',
    `Database operation failed: ${error.message}`,
    { cause: error, details: { context } }
  );
}

/**
 * Retry function for operations that may fail temporarily
 */
export async function withRetry<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3,
  delay: number = 1000
): Promise<T> {
  let lastError: Error = new Error('No attempts made');
  
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      
      // Don't retry validation errors or permission errors
      if (isRepositoryError(error)) {
        if (error.type === 'VALIDATION_ERROR' || error.type === 'PERMISSION_DENIED') {
          throw error;
        }
      }
      
      if (attempt === maxRetries) {
        break;
      }
      
      // Wait before retrying
      await new Promise(resolve => setTimeout(resolve, delay * attempt));
    }
  }
  
  throw createRepositoryError(
    'UNKNOWN_ERROR',
    `Operation failed after ${maxRetries} attempts: ${lastError.message}`,
    { cause: lastError, details: { maxRetries } }
  );
}