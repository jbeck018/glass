"use strict";
/**
 * Repository Error Utilities
 *
 * Provides utility functions for creating and handling repository errors
 * in a consistent way across all repository implementations.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createRepositoryError = createRepositoryError;
exports.createNotFoundError = createNotFoundError;
exports.createValidationError = createValidationError;
exports.createConstraintError = createConstraintError;
exports.createConnectionError = createConnectionError;
exports.createPermissionError = createPermissionError;
exports.createConcurrentModificationError = createConcurrentModificationError;
exports.isRepositoryError = isRepositoryError;
exports.isErrorOfType = isErrorOfType;
exports.isNotFoundError = isNotFoundError;
exports.isValidationError = isValidationError;
exports.isConstraintError = isConstraintError;
exports.isConnectionError = isConnectionError;
exports.isPermissionError = isPermissionError;
exports.withErrorHandling = withErrorHandling;
exports.convertDatabaseError = convertDatabaseError;
exports.withRetry = withRetry;
// =============================================================================
// Error Factory Functions
// =============================================================================
/**
 * Create a repository error with consistent structure
 */
function createRepositoryError(type, message, options) {
    const error = new Error(message);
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
function createNotFoundError(resourceType, id, details) {
    return createRepositoryError('NOT_FOUND', `${resourceType} with id '${id}' not found`, { code: 'RESOURCE_NOT_FOUND', details: details || {} });
}
/**
 * Create a validation error
 */
function createValidationError(message, field, value) {
    const details = {};
    if (field)
        details['field'] = field;
    if (value !== undefined)
        details['value'] = value;
    return createRepositoryError('VALIDATION_ERROR', message, Object.keys(details).length > 0 ? { code: 'VALIDATION_FAILED', details } : { code: 'VALIDATION_FAILED' });
}
/**
 * Create a constraint violation error
 */
function createConstraintError(constraint, message, details) {
    return createRepositoryError('CONSTRAINT_VIOLATION', message, { code: constraint, details: details || {} });
}
/**
 * Create a connection error
 */
function createConnectionError(message, cause) {
    return createRepositoryError('CONNECTION_ERROR', message, cause ? { code: 'CONNECTION_FAILED', cause } : { code: 'CONNECTION_FAILED' });
}
/**
 * Create a permission denied error
 */
function createPermissionError(resource, action, userId) {
    return createRepositoryError('PERMISSION_DENIED', `Permission denied to ${action} ${resource}`, {
        code: 'INSUFFICIENT_PERMISSIONS',
        details: { resource, action, userId }
    });
}
/**
 * Create a concurrent modification error
 */
function createConcurrentModificationError(resourceType, id) {
    return createRepositoryError('CONCURRENT_MODIFICATION', `${resourceType} with id '${id}' was modified by another process`, { code: 'OPTIMISTIC_LOCK_FAILED', details: { resourceType, id } });
}
// =============================================================================
// Error Type Guards
// =============================================================================
/**
 * Check if an error is a repository error
 */
function isRepositoryError(error) {
    return error instanceof Error && 'type' in error;
}
/**
 * Check if error is of specific type
 */
function isErrorOfType(error, type) {
    return isRepositoryError(error) && error.type === type;
}
/**
 * Check if error is a not found error
 */
function isNotFoundError(error) {
    return isErrorOfType(error, 'NOT_FOUND');
}
/**
 * Check if error is a validation error
 */
function isValidationError(error) {
    return isErrorOfType(error, 'VALIDATION_ERROR');
}
/**
 * Check if error is a constraint violation
 */
function isConstraintError(error) {
    return isErrorOfType(error, 'CONSTRAINT_VIOLATION');
}
/**
 * Check if error is a connection error
 */
function isConnectionError(error) {
    return isErrorOfType(error, 'CONNECTION_ERROR');
}
/**
 * Check if error is a permission error
 */
function isPermissionError(error) {
    return isErrorOfType(error, 'PERMISSION_DENIED');
}
// =============================================================================
// Error Handling Utilities
// =============================================================================
/**
 * Wrap a database operation with error handling
 */
async function withErrorHandling(operation, context) {
    try {
        return await operation();
    }
    catch (error) {
        if (isRepositoryError(error)) {
            throw error;
        }
        // Convert unknown errors to repository errors
        throw createRepositoryError('UNKNOWN_ERROR', `Unexpected error in ${context}: ${error instanceof Error ? error.message : String(error)}`, { cause: error instanceof Error ? error : new Error(String(error)) });
    }
}
/**
 * Convert database-specific errors to repository errors
 */
function convertDatabaseError(error, context) {
    const message = error.message.toLowerCase();
    // SQLite specific errors
    if (message.includes('unique constraint') || message.includes('primary key')) {
        return createConstraintError('UNIQUE_CONSTRAINT', `Unique constraint violation: ${error.message}`, { context });
    }
    if (message.includes('foreign key constraint')) {
        return createConstraintError('FOREIGN_KEY_CONSTRAINT', `Foreign key constraint violation: ${error.message}`, { context });
    }
    if (message.includes('not null constraint')) {
        return createValidationError(`Required field is missing: ${error.message}`);
    }
    if (message.includes('no such table') || message.includes('no such column')) {
        return createRepositoryError('UNKNOWN_ERROR', `Database schema error: ${error.message}`, { code: 'SCHEMA_ERROR', cause: error, details: { context } });
    }
    // Supabase/PostgreSQL specific errors
    if (message.includes('connection') || message.includes('network')) {
        return createConnectionError(`Database connection failed: ${error.message}`, error);
    }
    if (message.includes('permission') || message.includes('authorization')) {
        return createPermissionError('database', 'access');
    }
    // Default to unknown error
    return createRepositoryError('UNKNOWN_ERROR', `Database operation failed: ${error.message}`, { cause: error, details: { context } });
}
/**
 * Retry function for operations that may fail temporarily
 */
async function withRetry(operation, maxRetries = 3, delay = 1000) {
    let lastError = new Error('No attempts made');
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            return await operation();
        }
        catch (error) {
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
    throw createRepositoryError('UNKNOWN_ERROR', `Operation failed after ${maxRetries} attempts: ${lastError.message}`, { cause: lastError, details: { maxRetries } });
}
//# sourceMappingURL=errors.js.map