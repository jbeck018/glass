/**
 * @mindstream/types - Shared TypeScript types for MindStream Glass
 * 
 * This package provides comprehensive type definitions for the entire
 * MindStream Glass application, including database schemas, IPC channels,
 * AI providers, and team collaboration features.
 */

// Database types
// TypeScript errors suppressed during migration
export * from './database/schema';

// Repository types
export * from './repository/index';
export * from './repository/errors';

// Integration types - selective exports to avoid conflicts
export type {
  IntegrationCapability,
  IntegrationStatus,
  AuthenticationType,
  SyncType,
  ProcessingStatus,
  RateLimitAlgorithm,
  WebhookEventCategory,
  TransformationOperation,
  IntegrationConfig,
  AuthenticationConfig,
  RateLimitConfig,
  WebhookConfig,
  SyncConfig,
  IntegrationDataSchema,
  EntitySchema,
  FieldSchema,
  RelationshipSchema,
  TransformationSchema,
  ValidationRule,
  IntegrationProvider,
  IntegrationProviderClass,
  ConnectionTestResult,
  RecordBatch,
  IntegrationRecord,
  WebhookProcessingResult,
  OperationResult,
  ProcessingError,
  BulkExportJob,
  BulkJobStatus,
  BulkDataResult,
  BatchProcessingResult,
  ProviderMetrics,
  IntegrationServiceConfig,
  TemporalConfig,
  AWSConfig,
  WebhookServiceConfig,
  EventBusServiceConfig,
  RateLimitServiceConfig,
  SyncWorkflowConfig,
  SyncSession,
  SyncStatistics,
  WebhookProcessingConfig,
  WebhookProcessingSession,
  WebhookProcessingInput,
  WebhookBatch,
  WebhookBatchResult,
  WorkflowRetryPolicy,
  ActivityContext,
  EventBusMessage,
  WebhookDelivery,
  RateLimitState,
  RateLimitResult,
  ArchitectureConfiguration,
  AWSArchitectureConfig,
  TemporalArchitectureConfig,
  RateLimitingArchitectureConfig,
  CachingArchitectureConfig,
  CacheLevel,
  PerformanceArchitectureConfig,
  SecurityArchitectureConfig,
  ProviderArchitectureConfig,
  ProviderCategoryConfig,
  ScalingArchitectureConfig,
  HorizontalScalingConfig,
  CostOptimizationConfig,
  ObservabilityConfig,
  DevelopmentConfig,
  WebhookEndpointsTable,
  IntegrationSyncTokensTable,
  IntegrationFieldMappingsTable,
  IntegrationProviderConfigsTable,
  WebhookEndpoint,
  NewWebhookEndpoint,
  WebhookEndpointUpdate,
  IntegrationSyncToken,
  NewIntegrationSyncToken,
  IntegrationSyncTokenUpdate,
  IntegrationFieldMapping,
  NewIntegrationFieldMapping,
  IntegrationFieldMappingUpdate,
  IntegrationProviderConfig,
  NewIntegrationProviderConfig,
  IntegrationProviderConfigUpdate,
  IntegrationFactory,
  ActivityFunction,
  WorkflowFunction,
  EventHandler,
  ServiceInterface,
  SyncMapping,
  SyncEntity,
  SyncConflict,
  SyncBatch,
  SyncCheckpoint,
  WebhookValidationResult,
  DuplicateCheckInput,
  DuplicateCheckResult
} from './integrations/index';

// Export integration event with alias to avoid conflict
export type { IntegrationEvent as IntegrationEventType } from './integrations/index';

// IPC communication types
export * from './ipc/channels';

// AI provider types - selective exports to avoid conflicts  
export type {
  BaseProviderConfig,
  ProviderStatus,
  ModelInfo,
  ProviderHealthCheck,
  LLMMessage,
  LLMRequest,
  LLMResponse,
  LLMStreamChunk,
  LLMProvider,
  OpenAIConfig,
  OpenAIFunction,
  OpenAIRequest,
  AnthropicConfig,
  AnthropicRequest,
  GeminiConfig,
  GeminiSafetySettings,
  GeminiRequest,
  OllamaConfig,
  OllamaModelInfo,
  OllamaRequest,
  OllamaProvider,
  AudioFormat,
  STTRequest,
  TranscriptionSegment,
  STTResponse,
  STTStreamChunk,
  STTProvider,
  DeepgramConfig,
  DeepgramRequest,
  DeepgramResponse,
  WhisperConfig,
  WhisperModelInfo,
  WhisperRequest,
  WhisperProvider,
  CustomProviderConfig,
  ProviderFactory,
  ProviderState,
  ProviderConfigUpdate,
  ModelSelection,
  ProviderEventMap,
  ProviderManager,
  FactoryModelOption,
  FactoryProviderConfig,
  FactoryProviderRegistry,
  ProviderClass,
  ProviderValidationResult,
  FactoryContentPart,
  FactoryChatMessage,
  FactorySTTOptions,
  FactorySTTCallbacks,
  FactorySTTMessage,
  FactorySTTSession,
  FactoryLLMOptions,
  FactoryLLMResponse,
  FactoryChatResponse,
  FactoryLLMProvider,
  FactoryStreamingLLMProvider,
  AvailableProviders,
  AIProviderFactory,
  HealthMonitoringConfig,
  HealthSummary,
  ProviderHealthStatus,
  InstallationProgress,
  LocalServiceStatus,
  ProviderEvents,
  TypedProviderEventEmitter,
  ProviderResult,
  AsyncProviderOperation
} from './ai/providers';

// Export ProviderType with alias to avoid conflict
export type { ProviderType as AIProviderType } from './ai/providers';

// Team collaboration types
export {
  type Team,
  type TeamMember,
  type TeamInvitation,
  type TeamSettings,
  type TeamStatus,
  type TeamStats,
  type TeamActivityLog,
  type TeamNotification,
  type CollaborationEvent,
  type TeamPermissions,
  type TeamAnalytics,
  type TeamInfo,
  type TeamMemberInfo,
  type TeamCreationPayload,
  type AnalyticsTimeRange,
  type PermissionResource,
  type PermissionAction,
  type PermissionCheckRequest,
  type PermissionCheckResult,
  // Missing analytics types
  type TeamActivityMetrics,
  type UsageAnalytics,
  type CollaborationAnalytics,
  // Missing collaboration types
  type CollaborationParticipant,
  type PresenceStatus,
  type CollaborationMessage,
  type SharedSessionAccess,
  // Export with aliases to avoid conflicts
  type TeamRole as TeamMemberRole,
  type Permission as TeamPermission
} from './team/index';

// =============================================================================
// Common Utility Types
// =============================================================================

/**
 * Make all properties of a type optional recursively
 */
export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

/**
 * Make specific properties required in a type
 */
export type RequireFields<T, K extends keyof T> = T & Required<Pick<T, K>>;

/**
 * Make specific properties optional in a type
 */
export type OptionalFields<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

/**
 * Extract the value type from a Promise
 */
export type Awaited<T> = T extends Promise<infer U> ? U : T;

/**
 * Create a type with only the specified keys from T
 */
export type PickByValue<T, V> = Pick<T, {
  [K in keyof T]: T[K] extends V ? K : never;
}[keyof T]>;

/**
 * Create a type without the specified keys from T
 */
export type OmitByValue<T, V> = Omit<T, {
  [K in keyof T]: T[K] extends V ? K : never;
}[keyof T]>;

/**
 * Flatten a type to show all properties at the top level
 */
export type Flatten<T> = T extends infer U ? { [K in keyof U]: U[K] } : never;

/**
 * Create a union of all values in an object type
 */
export type ValueOf<T> = T[keyof T];

/**
 * Create a union of all keys in an object type as strings
 */
export type KeysOf<T> = keyof T extends string ? keyof T : never;

/**
 * Check if a type is exactly 'never'
 */
export type IsNever<T> = [T] extends [never] ? true : false;

/**
 * Check if a type is exactly 'any'
 */
export type IsAny<T> = 0 extends (1 & T) ? true : false;

/**
 * Get the length of a tuple type
 */
export type Length<T extends readonly unknown[]> = T['length'];

/**
 * Create a tuple of length N filled with type T
 */
export type Tuple<T, N extends number> = N extends N 
  ? number extends N 
    ? T[] 
    : _TupleOf<T, N, []> 
  : never;

type _TupleOf<T, N extends number, R extends unknown[]> = R['length'] extends N 
  ? R 
  : _TupleOf<T, N, [...R, T]>;

// =============================================================================
// Application-Specific Types
// =============================================================================

/**
 * Database provider status for multi-provider support
 */
export interface DatabaseProviderStatus {
  configured: 'auto' | 'local' | 'firebase' | 'supabase';
  active: 'local' | 'firebase' | 'supabase';
  supabaseInitialized: boolean;
  supabaseAvailable: boolean;
  supportsSupabase: boolean;
}

/**
 * Common timestamp fields used across the application
 */
export interface TimestampFields {
  created_at: number;
  updated_at: number;
}

/**
 * Common identification fields
 */
export interface EntityFields {
  id: string;
  created_at: number;
  updated_at: number;
}

/**
 * API response wrapper
 */
export interface APIResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
  };
  metadata?: {
    timestamp: number;
    requestId: string;
    version: string;
  };
}

/**
 * Pagination parameters
 */
export interface PaginationParams {
  page?: number;
  limit?: number;
  offset?: number;
  sort?: string;
  order?: 'asc' | 'desc';
}

/**
 * Paginated response wrapper
 */
export interface PaginatedResponse<T> extends APIResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

/**
 * Search parameters
 */
export interface SearchParams extends PaginationParams {
  query: string;
  filters?: Record<string, unknown>;
  facets?: string[];
}

/**
 * Search result with highlighting
 */
export interface SearchResult<T> {
  item: T;
  score: number;
  highlights?: Record<string, string[]>;
  explanation?: string;
}

/**
 * Search response
 */
export interface SearchResponse<T> extends PaginatedResponse<SearchResult<T>> {
  facets?: Record<string, Array<{
    value: string;
    count: number;
  }>>;
  suggestions?: string[];
  queryTime: number;
}

/**
 * File upload metadata
 */
export interface FileUpload {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
  thumbnailUrl?: string;
  uploadedAt: number;
  uploadedBy: string;
  metadata?: Record<string, unknown>;
}

/**
 * Error types used throughout the application
 */
export type ErrorCode = 
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_ERROR'
  | 'RATE_LIMIT_EXCEEDED'
  | 'QUOTA_EXCEEDED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR'
  | 'PROVIDER_ERROR'
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR';

/**
 * Application error structure
 */
export interface AppError {
  code: ErrorCode;
  message: string;
  details?: Record<string, unknown>;
  timestamp: number;
  requestId?: string;
  userId?: string;
  teamId?: string;
  stack?: string;
}

/**
 * Configuration object structure
 */
export interface Config {
  app: {
    name: string;
    version: string;
    environment: 'development' | 'staging' | 'production';
    debug: boolean;
  };
  database: {
    sqlite: {
      path: string;
      timeout: number;
      maxConnections: number;
    };
    supabase?: {
      url: string;
      anonKey: string;
      serviceKey: string;
    };
  };
  ai: {
    providers: Record<string, Record<string, unknown>>;
    defaultLLM: string;
    defaultSTT: string;
  };
  collaboration: {
    websocket: {
      url: string;
      reconnectAttempts: number;
      heartbeatInterval: number;
    };
    maxParticipants: number;
    sessionTimeout: number;
  };
  security: {
    encryptionKey: string;
    jwtSecret: string;
    sessionTimeout: number;
    maxLoginAttempts: number;
  };
  limits: {
    maxFileSize: number;
    maxSessionDuration: number;
    rateLimitPerMinute: number;
    maxTeamMembers: number;
  };
}

// =============================================================================
// Event System Types
// =============================================================================

/**
 * Generic event structure
 */
export interface BaseEvent<T = unknown> {
  type: string;
  data: T;
  timestamp: number;
  source: string;
  userId?: string;
  teamId?: string;
  sessionId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Event listener function type
 */
export type EventListener<T = unknown> = (event: BaseEvent<T>) => void | Promise<void>;

/**
 * Event emitter interface
 */
export interface EventEmitter {
  on<T = unknown>(event: string, listener: EventListener<T>): void;
  off<T = unknown>(event: string, listener: EventListener<T>): void;
  emit<T = unknown>(event: string, data: T): void;
  once<T = unknown>(event: string, listener: EventListener<T>): void;
  removeAllListeners(event?: string): void;
  listenerCount(event: string): number;
}

// =============================================================================
// Integration Types
// =============================================================================

/**
 * External integration configuration
 */
export interface ExternalIntegrationConfig {
  provider: string;
  name: string;
  enabled: boolean;
  credentials: Record<string, string>;
  settings: Record<string, unknown>;
  webhookUrl?: string;
  syncFrequency?: number;
  rateLimits?: {
    requestsPerMinute: number;
    requestsPerHour: number;
    requestsPerDay: number;
  };
}

/**
 * Integration health status
 */
export interface IntegrationHealth {
  provider: string;
  status: 'healthy' | 'degraded' | 'down';
  lastCheck: number;
  latency?: number;
  errorRate?: number;
  lastError?: string;
  metrics?: Record<string, number>;
}

/**
 * Webhook payload structure
 */
export interface WebhookPayload {
  event: string;
  data: Record<string, unknown>;
  timestamp: number;
  signature: string;
  deliveryId: string;
  attempts: number;
}

// =============================================================================
// Analytics and Metrics Types
// =============================================================================

/**
 * Metric data point
 */
export interface MetricDataPoint {
  timestamp: number;
  value: number;
  tags?: Record<string, string>;
}

/**
 * Time series metric
 */
export interface TimeSeries {
  metric: string;
  unit: string;
  dataPoints: MetricDataPoint[];
  aggregation: 'sum' | 'avg' | 'min' | 'max' | 'count';
}

/**
 * Dashboard widget configuration
 */
export interface Widget {
  id: string;
  type: 'chart' | 'metric' | 'table' | 'text';
  title: string;
  config: Record<string, unknown>;
  position: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  dataSource: string;
  refreshInterval?: number;
}

/**
 * Analytics dashboard
 */
export interface Dashboard {
  id: string;
  name: string;
  description?: string;
  teamId: string;
  widgets: Widget[];
  layout: 'grid' | 'flow';
  permissions: {
    canEdit: string[];
    canView: string[];
  };
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

// =============================================================================
// Notification Types
// =============================================================================

/**
 * Notification priority levels
 */
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';

/**
 * Notification delivery channels
 */
export type NotificationChannel = 'app' | 'email' | 'slack' | 'webhook';

/**
 * Notification structure
 */
export interface Notification {
  id: string;
  type: string;
  title: string;
  message: string;
  priority: NotificationPriority;
  channels: NotificationChannel[];
  recipient: {
    userId?: string;
    teamId?: string;
    email?: string;
  };
  data?: Record<string, unknown>;
  scheduledFor?: number;
  expiresAt?: number;
  createdAt: number;
  deliveredAt?: number;
  readAt?: number;
  status: 'pending' | 'delivered' | 'read' | 'failed' | 'expired';
}

/**
 * Notification preferences for users
 */
export interface NotificationPreferences {
  userId: string;
  channels: Record<NotificationChannel, boolean>;
  types: Record<string, {
    enabled: boolean;
    channels: NotificationChannel[];
    priority: NotificationPriority;
  }>;
  quietHours?: {
    enabled: boolean;
    start: string; // HH:mm format
    end: string; // HH:mm format
    timezone: string;
  };
  frequency: {
    immediate: string[];
    hourly: string[];
    daily: string[];
    weekly: string[];
  };
}

// =============================================================================
// Export Common Constants
// =============================================================================

/**
 * Current schema version for migrations
 */
export const SCHEMA_VERSION = 2;

/**
 * Supported file types for uploads
 */
export const SUPPORTED_FILE_TYPES = {
  audio: ['mp3', 'wav', 'flac', 'ogg', 'm4a'],
  video: ['mp4', 'webm', 'mov', 'avi'],
  document: ['pdf', 'doc', 'docx', 'txt', 'md'],
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg'],
} as const;

/**
 * Default pagination limits
 */
export const PAGINATION_DEFAULTS = {
  limit: 20,
  maxLimit: 100,
  page: 1,
} as const;

/**
 * Rate limiting defaults
 */
export const RATE_LIMITS = {
  api: 100, // requests per minute
  uploads: 10, // uploads per minute
  ai: 50, // AI requests per minute
  websocket: 200, // messages per minute
} as const;