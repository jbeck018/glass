/**
 * Repository Types Export Index
 * 
 * Central export point for all repository-related types and interfaces.
 */

// Base types and interfaces
export type {
  RepositoryError,
  RepositoryErrorType,
  RepositoryResult,
  DatabaseTransaction,
  QueryOptions,
  PaginationMeta,
  PaginatedResult,
  BaseRepository,
  UserContextRepository,
  TeamContextRepository,
  RepositoryFactory,
  SyncableRepository,
  TableName,
  TableType,
  RepositoryType,
  RepositoryConfig,
  RepositoryHealth,
  RepositoryMetrics,
} from './base.js';

// Error utilities
export {
  createRepositoryError,
  createNotFoundError,
  createValidationError,
  createConstraintError,
  createConnectionError,
  createPermissionError,
  createConcurrentModificationError,
  isRepositoryError,
  isErrorOfType,
  isNotFoundError,
  isValidationError,
  isConstraintError,
  isConnectionError,
  isPermissionError,
  withErrorHandling,
  convertDatabaseError,
  withRetry,
} from './errors.js';