/**
 * Service Types and Exports
 * 
 * Centralized exports for all service interfaces and types
 * to ensure type safety across the application.
 */

// Auth Service Types
export type {
  DatabaseProvider,
  UserMode,
  CurrentUser,
  AuthResponse,
  AuthServiceInterface
} from './authService';

// Encryption Service Types
export type {
  UserId,
  EncryptableData,
  EncryptionServiceInterface
} from './encryptionService';

// Cloud Sync Service Types
export type {
  SyncConfig,
  SyncState,
  SyncOperation,
  ConflictResolution,
  SyncStats
} from './cloudSyncService';

// Database Config Manager Types
export type {
  DatabaseConfig,
  DatabaseClient,
  QueryResult,
  ExtendedQueryResult,
  QueryField,
  TransactionCallback,
  PerformanceStats,
  DatabaseStatus,
  MigrationStatus,
  OptimizationResult,
  QueryOptions,
  TransactionOptions
} from './databaseConfigManager';

// Model State Service Types
export type {
  ModelType,
  ProviderId,
  ModelId,
  ValidationResult,
  SelectedModels,
  ApiKeysMap,
  CurrentModelInfo,
  AvailableModel,
  LiveState,
  ProviderConfig
} from './modelStateService';

// Service Instances
export { default as authService } from './authService';
export { default as encryptionService } from './encryptionService';
export { cloudSyncService } from './cloudSyncService';
export { databaseConfigManager } from './databaseConfigManager';
export { default as modelStateService } from './modelStateService';

// Named exports for specific functions
export {
  initializeKey,
  resetSessionKey,
  encrypt,
  decrypt,
  looksEncrypted
} from './encryptionService';