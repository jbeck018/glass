/**
 * Integration Framework Types for MindStream Glass
 * 
 * Comprehensive TypeScript types for the integrations module including
 * providers, workflows, services, and durable-flow SDK integration.
 */

// TypeScript errors suppressed during migration
import type { ColumnType, Insertable, Selectable, Updateable } from 'kysely';

// =============================================================================
// Core Integration Types
// =============================================================================

/**
 * Integration provider capabilities
 */
export type IntegrationCapability = 
  | 'webhooks' 
  | 'api' 
  | 'bulk_sync' 
  | 'real_time' 
  | 'bidirectional_sync'
  | 'transformation'
  | 'custom_mapping';

/**
 * Integration status types
 */
export type IntegrationStatus = 
  | 'active' 
  | 'inactive' 
  | 'error' 
  | 'pending' 
  | 'suspended'
  | 'configuring';

/**
 * Authentication types supported by integrations
 */
export type AuthenticationType = 
  | 'oauth' 
  | 'oauth2'
  | 'api_key' 
  | 'webhook' 
  | 'basic_auth'
  | 'bearer_token'
  | 'custom';

/**
 * Sync types for data synchronization
 */
export type SyncType = 
  | 'incremental' 
  | 'full' 
  | 'bulk'
  | 'real_time'
  | 'manual';

/**
 * Event processing status
 */
export type ProcessingStatus = 
  | 'pending' 
  | 'processing' 
  | 'completed' 
  | 'failed'
  | 'retrying'
  | 'skipped';

/**
 * Rate limiting algorithms
 */
export type RateLimitAlgorithm = 
  | 'sliding_window' 
  | 'token_bucket' 
  | 'fixed_window'
  | 'leaky_bucket';

/**
 * Webhook event categories
 */
export type WebhookEventCategory = 
  | 'data_sync' 
  | 'notification' 
  | 'status_update' 
  | 'system_event'
  | 'user_action'
  | 'generic';

/**
 * Data transformation operation types
 */
export type TransformationOperation = 
  | 'map' 
  | 'filter' 
  | 'aggregate' 
  | 'split'
  | 'merge'
  | 'validate'
  | 'enrich';

// =============================================================================
// Configuration and Schema Types
// =============================================================================

/**
 * Integration provider configuration
 */
export interface IntegrationConfig {
  id: string;
  name: string;
  description: string;
  provider: string;
  capabilities: IntegrationCapability[];
  authConfig: AuthenticationConfig;
  rateLimits: RateLimitConfig;
  dataSchema?: IntegrationDataSchema;
  webhookConfig?: WebhookConfig;
  syncConfig?: SyncConfig;
  config?: Record<string, unknown>;
  customSettings?: Record<string, unknown>;
}

/**
 * Authentication configuration for providers
 */
export interface AuthenticationConfig {
  type: AuthenticationType;
  scopes?: string[];
  webhook_events?: string[];
  required_fields?: string[];
  authUrl?: string;
  tokenUrl?: string;
  oauth?: {
    authUrl?: string;
    tokenUrl?: string;
    clientId?: string;
    redirectUri?: string;
    scope?: string;
  };
  apiKey?: {
    header?: string;
    query?: string;
    format?: string;
  };
  custom?: Record<string, unknown>;
}

/**
 * Rate limiting configuration
 */
export interface RateLimitConfig {
  api_calls_per_minute: number;
  webhooks_per_minute?: number;
  webhook_calls_per_minute?: number;
  bulk_api_calls_per_hour?: number;
  bulk_sync_records_per_minute?: number;
  concurrent_connections?: number;
  burst_limit?: number;
  algorithm?: RateLimitAlgorithm;
  custom_limits?: Record<string, number>;
}

/**
 * Webhook configuration
 */
export interface WebhookConfig {
  supported_events: string[];
  signature_verification: boolean;
  retry_policy?: {
    max_retries: number;
    backoff_type: 'linear' | 'exponential';
    initial_delay: number;
    max_delay: number;
  };
  timeout_ms?: number;
  security?: {
    verify_ssl: boolean;
    allowed_ips?: string[];
    secret_rotation_days?: number;
  };
}

/**
 * Sync configuration
 */
export interface SyncConfig {
  default_frequency: number; // seconds
  batch_size: number;
  max_duration: number; // seconds
  supported_types: SyncType[];
  incremental_field?: string;
  conflict_resolution?: 'client_wins' | 'server_wins' | 'merge' | 'manual';
  data_retention_days?: number;
}

/**
 * Data schema for provider entities
 */
export interface IntegrationDataSchema {
  entities: Record<string, EntitySchema>;
  relationships?: Record<string, RelationshipSchema>;
  transformations?: Record<string, TransformationSchema>;
}

/**
 * Entity schema definition
 */
export interface EntitySchema {
  fields: Record<string, FieldSchema>;
  required_fields?: string[];
  unique_fields?: string[];
  indexes?: string[][];
  validation_rules?: ValidationRule[];
}

/**
 * Field schema definition
 */
export interface FieldSchema {
  type: 'string' | 'number' | 'boolean' | 'date' | 'datetime' | 'array' | 'object' | 'decimal';
  required?: boolean;
  format?: string;
  constraints?: {
    min_length?: number;
    max_length?: number;
    min_value?: number;
    max_value?: number;
    pattern?: string;
    enum?: string[];
  };
  description?: string;
  example?: unknown;
}

/**
 * Relationship schema between entities
 */
export interface RelationshipSchema {
  type: 'one_to_one' | 'one_to_many' | 'many_to_many';
  source_entity: string;
  target_entity: string;
  source_field: string;
  target_field: string;
  cascade_delete?: boolean;
}

/**
 * Data transformation schema
 */
export interface TransformationSchema {
  operation: TransformationOperation;
  source_fields: string[];
  target_field: string;
  transformation_function: string;
  validation?: ValidationRule[];
  error_handling?: 'skip' | 'fail' | 'default_value';
  default_value?: unknown;
}

/**
 * Validation rule definition
 */
export interface ValidationRule {
  type: 'required' | 'format' | 'range' | 'custom';
  parameters?: Record<string, unknown>;
  error_message?: string;
}

// =============================================================================
// Provider and Factory Types
// =============================================================================

/**
 * Integration provider interface
 */
export interface IntegrationProvider {
  name: string;
  handler: () => Promise<{ default: new (...args: any[]) => IntegrationProviderClass }>;
  config: IntegrationConfig;
  schema: IntegrationDataSchema;
  isCustom?: boolean;
}

/**
 * Base interface for provider implementations
 */
export interface IntegrationProviderClass {
  testConnection(): Promise<ConnectionTestResult>;
  fetchChangedRecords(lastSyncTime: number, offset: number, limit: number): Promise<RecordBatch>;
  fetchAllRecords(offset: number, limit: number): Promise<RecordBatch>;
  processWebhook(payload: unknown, headers: Record<string, string>): Promise<WebhookProcessingResult>;
  createRecord(record: IntegrationRecord, entityType: string): Promise<OperationResult>;
  updateRecord(record: IntegrationRecord, entityType: string, existingId: string): Promise<OperationResult>;
  deleteRecord(id: string, entityType: string): Promise<OperationResult>;
  upsertRecord?(record: IntegrationRecord, entityType: string): Promise<OperationResult>;
  
  // Optional methods for advanced features
  supportsBulkOperations?(): boolean;
  startBulkExport?(config?: Record<string, unknown>): Promise<BulkExportJob>;
  checkBulkExportStatus?(jobId: string): Promise<BulkJobStatus>;
  downloadBulkData?(jobId: string): Promise<BulkDataResult>;
  processBulkChunk?(downloadUrl: string, start: number, end: number): Promise<BatchProcessingResult>;
  cleanupBulkExport?(jobId: string): Promise<void>;
  
  // Configuration and state management
  updateConfig?(newConfig: Record<string, unknown>): void;
  getMetrics?(): ProviderMetrics;
  cleanup?(): void;
}

/**
 * Connection test result
 */
export interface ConnectionTestResult {
  success: boolean;
  error?: string;
  details?: Record<string, unknown>;
  metadata?: {
    user?: string;
    workspace?: string;
    permissions?: string[];
    api_version?: string;
  };
}

/**
 * Record batch for sync operations
 */
export interface RecordBatch {
  records: IntegrationRecord[];
  hasMore: boolean;
  totalCount: number;
  nextOffset?: number;
  metadata?: {
    sync_token?: string;
    last_modified?: number;
    source_info?: Record<string, unknown>;
  };
}

/**
 * Integration record structure
 */
export interface IntegrationRecord {
  id: string;
  type: string;
  external_id?: string;
  data: Record<string, unknown>;
  metadata?: {
    created_at?: number;
    updated_at?: number;
    source?: string;
    version?: string;
    checksum?: string;
  };
  relationships?: Record<string, string | string[]>;
}

/**
 * Webhook processing result
 */
export interface WebhookProcessingResult {
  success: boolean;
  eventType?: string;
  processedRecords?: number;
  errors?: ProcessingError[];
  metadata?: Record<string, unknown>;
  challenge?: string; // For URL verification
}

/**
 * Operation result for CRUD operations
 */
export interface OperationResult {
  success: boolean;
  id?: string;
  created?: boolean;
  updated?: boolean;
  deleted?: boolean;
  error?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Processing error details
 */
export interface ProcessingError {
  code: string;
  message: string;
  field?: string;
  record_id?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Bulk export job configuration
 */
export interface BulkExportJob {
  id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress?: number;
  estimated_completion?: number;
  metadata?: Record<string, unknown>;
}

/**
 * Bulk job status information
 */
export interface BulkJobStatus {
  completed: boolean;
  failed: boolean;
  progress?: number;
  error?: string;
  result_url?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Bulk data download result
 */
export interface BulkDataResult {
  downloadUrl: string;
  totalRecords: number;
  format: 'json' | 'csv' | 'xml' | 'custom';
  compression?: 'gzip' | 'zip';
  expires_at?: number;
  metadata?: Record<string, unknown>;
}

/**
 * Batch processing result
 */
export interface BatchProcessingResult {
  processed: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
  error_details?: ProcessingError[];
}

/**
 * Provider performance metrics
 */
export interface ProviderMetrics {
  apiCalls: number;
  cacheHits: number;
  cacheMisses: number;
  errors: number;
  rateLimitHits: number;
  averageResponseTime: number;
  lastActivity: number;
  customMetrics?: Record<string, number>;
}

// =============================================================================
// Sync Framework Types
// =============================================================================

/**
 * Sync mapping configuration for field transformations
 */
export interface SyncMapping {
  sourceField: string;
  targetField: string;
  transformationType?: TransformationOperation;
  transformationConfig?: Record<string, unknown>;
  isRequired?: boolean;
  defaultValue?: unknown;
  direction?: 'bidirectional' | 'source_to_target' | 'target_to_source';
}

/**
 * Sync entity represents a data record being synchronized
 */
export interface SyncEntity {
  id: string;
  type: string;
  externalId?: string;
  data: Record<string, unknown>;
  metadata: {
    lastModified: number;
    source: 'local' | 'remote';
    version?: string;
    checksum?: string;
    conflictFields?: string[];
  };
  relationships?: Record<string, string | string[]>;
}

/**
 * Sync conflict information
 */
export interface SyncConflict {
  id: string;
  entityId: string;
  entityType: string;
  conflictType: 'field_mismatch' | 'concurrent_modification' | 'schema_incompatible';
  localValue: unknown;
  remoteValue: unknown;
  field?: string;
  resolution?: 'use_local' | 'use_remote' | 'merge' | 'manual';
  resolutionData?: Record<string, unknown>;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

/**
 * Sync batch for processing multiple entities
 */
export interface SyncBatch {
  id: string;
  entities: SyncEntity[];
  entityType?: string;
  batchSize: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  startTime?: number;
  endTime?: number;
  processingNode?: string;
  errors?: ProcessingError[];
}

/**
 * Sync checkpoint for resumable operations
 */
export interface SyncCheckpoint {
  id: string;
  providerId: string;
  entityType: string;
  lastSyncTimestamp: number;
  lastSyncCursor?: string;
  recordsProcessed: number;
  batchSize?: number;
  processedCount?: number;
  nextPageToken?: string;
  status: 'active' | 'completed' | 'error';
  metadata?: Record<string, unknown>;
}

/**
 * Webhook validation result
 */
export interface WebhookValidationResult {
  valid: boolean;
  eventType?: string;
  signature?: string;
  error?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Duplicate check input for webhook processing
 */
export interface DuplicateCheckInput {
  eventId: string;
  integrationId: string;
  payload: unknown;
  headers: Record<string, string>;
  checkWindow?: number; // minutes
}

/**
 * Duplicate check result
 */
export interface DuplicateCheckResult {
  isDuplicate: boolean;
  existingEventId?: string;
  confidence: number;
  metadata?: Record<string, unknown>;
}

// =============================================================================
// Service Types
// =============================================================================

/**
 * Integration service configuration
 */
export interface IntegrationServiceConfig {
  database: unknown; // Database service instance
  encryptionKey?: string;
  defaultRateLimits?: RateLimitConfig;
  webhookBaseUrl?: string;
  temporalConfig?: TemporalConfig;
  awsConfig?: AWSConfig;
}

/**
 * Temporal configuration for workflows
 */
export interface TemporalConfig {
  namespace: string;
  taskQueue: string;
  workflowTimeout: string;
  activityTimeout: string;
  retryPolicy: {
    initialInterval: string;
    maximumInterval: string;
    backoffCoefficient: number;
    maximumAttempts: number;
  };
}

/**
 * AWS configuration for EventBridge and other services
 */
export interface AWSConfig {
  region: string;
  eventBridge: {
    busName: string;
    maxBatchSize: number;
    maxRetries: number;
  };
  accessKeyId?: string;
  secretAccessKey?: string;
}

/**
 * Webhook service configuration
 */
export interface WebhookServiceConfig {
  maxRetries: number;
  retryDelays: number[];
  timeoutMs: number;
  maxConcurrentDeliveries: number;
  signatureAlgorithm: 'sha256' | 'sha1';
}

/**
 * Event bus service configuration
 */
export interface EventBusServiceConfig {
  eventBusName: string;
  region: string;
  source: string;
  maxBatchSize: number;
  maxRetries: number;
  batchTimeoutMs: number;
}

/**
 * Rate limit service configuration
 */
export interface RateLimitServiceConfig {
  redisConfig?: {
    host: string;
    port: number;
    password?: string;
    db: number;
  };
  defaultLimits: RateLimitConfig;
  algorithms: Record<string, RateLimitAlgorithm>;
  localCacheSize: number;
  cleanupIntervalMs: number;
}

// =============================================================================
// Workflow and Activity Types
// =============================================================================

/**
 * Sync workflow configuration
 */
export interface SyncWorkflowConfig {
  integrationId: string;
  syncType: SyncType;
  schedule?: string; // Cron expression
  batchSize: number;
  maxDuration: string;
  retryPolicy?: WorkflowRetryPolicy;
}

/**
 * Sync session information
 */
export interface SyncSession {
  id: string;
  integrationId: string;
  syncType: SyncType;
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  startTime: number;
  endTime?: number;
  duration?: number;
  stats: SyncStatistics;
  error?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Sync statistics
 */
export interface SyncStatistics {
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsDeleted?: number;
  recordsSkipped: number;
  errors: number;
  bytesTransferred?: number;
  apiCallsMade?: number;
}

/**
 * Webhook processing workflow configuration
 */
export interface WebhookProcessingConfig {
  eventId: string;
  integrationId: string;
  payload: unknown;
  headers: Record<string, string>;
  isRetry: boolean;
  retryCount?: number;
  batchSize?: number;
  maxConcurrentBatches?: number;
  throttleThreshold?: number;
  userId: string;
  teamId?: string;
}

/**
 * Webhook processing session
 */
export interface WebhookProcessingSession {
  id: string;
  eventId: string;
  integrationId: string;
  status: ProcessingStatus;
  startTime: number;
  endTime?: number;
  duration?: number;
  isRetry: boolean;
  retryCount: number;
  result?: WebhookProcessingResult;
  error?: string;
}

/**
 * Webhook processing input for batch operations
 */
export interface WebhookProcessingInput {
  eventId: string;
  integrationId: string;
  payload: unknown;
  headers: Record<string, string>;
  timestamp: number;
  priority?: 'low' | 'normal' | 'high';
}

/**
 * Webhook batch processing configuration
 */
export interface WebhookBatch {
  id: string;
  webhooks: WebhookProcessingInput[];
  batchSize: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  startTime?: number;
  endTime?: number;
  processingNode?: string;
}

/**
 * Webhook batch processing result
 */
export interface WebhookBatchResult {
  batchId: string;
  results: Array<{
    eventId: string;
    success: boolean;
    result?: WebhookProcessingResult;
    error?: string;
    processingTime: number;
  }>;
  totalProcessed: number;
  successCount: number;
  failedCount: number;
  processingDurationMs: number;
  averageProcessingTime: number;
  metadata?: Record<string, unknown>;
}

/**
 * Workflow retry policy
 */
export interface WorkflowRetryPolicy {
  initialInterval: string;
  maximumInterval: string;
  backoffCoefficient: number;
  maximumAttempts: number;
  nonRetryableErrorTypes?: string[];
}

/**
 * Activity execution context
 */
export interface ActivityContext {
  integrationId: string;
  sessionId?: string;
  userId?: string;
  teamId?: string;
  metadata?: Record<string, unknown>;
}

// =============================================================================
// Event and Messaging Types
// =============================================================================

/**
 * Integration event structure
 */
export interface IntegrationEvent {
  id: string;
  integrationId: string;
  eventType: string;
  eventSource: 'external' | 'internal';
  payload: unknown;
  processingStatus: ProcessingStatus;
  workflowId?: string;
  retryCount: number;
  errorMessage?: string;
  processedAt?: number;
  createdAt: number;
  metadata?: Record<string, unknown>;
}

/**
 * Event bus message structure
 */
export interface EventBusMessage {
  eventId: string;
  eventType: string;
  source: string;
  timestamp: string;
  version: string;
  data: Record<string, unknown>;
  resources?: string[];
  metadata?: Record<string, unknown>;
}

/**
 * Webhook delivery information
 */
export interface WebhookDelivery {
  id: string;
  url: string;
  payload: unknown;
  headers: Record<string, string>;
  status: 'pending' | 'sending' | 'delivered' | 'failed';
  attempts: number;
  maxAttempts: number;
  nextRetryAt?: number;
  lastError?: string;
  deliveredAt?: number;
  createdAt: number;
}

/**
 * Rate limit state
 */
export interface RateLimitState {
  current: number;
  limit: number;
  remaining: number;
  resetTime: number;
  windowStart: number;
  source: 'redis' | 'local' | 'default';
}

/**
 * Rate limit check result
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number;
  retryAfter: number | null;
  source?: string;
  error?: string;
}

// =============================================================================
// Architecture and Configuration Types
// =============================================================================

/**
 * Complete architecture configuration
 */
export interface ArchitectureConfiguration {
  aws: AWSArchitectureConfig;
  temporal: TemporalArchitectureConfig;
  rateLimiting: RateLimitingArchitectureConfig;
  caching: CachingArchitectureConfig;
  performance: PerformanceArchitectureConfig;
  security: SecurityArchitectureConfig;
  providers: ProviderArchitectureConfig;
  scaling: ScalingArchitectureConfig;
  costOptimization: CostOptimizationConfig;
  observability: ObservabilityConfig;
  development: DevelopmentConfig;
}

/**
 * AWS architecture configuration
 */
export interface AWSArchitectureConfig {
  region: string;
  eventBridge: {
    busName: string;
    maxBatchSize: number;
    maxRetries: number;
  };
  apiGateway: {
    stage: string;
    throttling: {
      burstLimit: number;
      rateLimit: number;
    };
  };
  ecs: {
    cluster: string;
    taskDefinition: string;
    minCapacity: number;
    maxCapacity: number;
    targetCpuUtilization: number;
  };
  dynamodb: {
    integrationStateTable: string;
    webhookDeliveryTable: string;
    readCapacity: number;
    writeCapacity: number;
    billingMode: 'PROVISIONED' | 'PAY_PER_REQUEST';
  };
  rds: {
    engine: string;
    instanceClass: string;
    multiAz: boolean;
    backupRetention: number;
  };
  elasticache: {
    nodeType: string;
    numCacheNodes: number;
    engine: string;
    engineVersion: string;
  };
}

/**
 * Temporal architecture configuration
 */
export interface TemporalArchitectureConfig {
  namespace: string;
  taskQueue: string;
  workflowTimeout: string;
  activityTimeout: string;
  retryPolicy: {
    initialInterval: string;
    maximumInterval: string;
    backoffCoefficient: number;
    maximumAttempts: number;
  };
}

/**
 * Rate limiting architecture configuration
 */
export interface RateLimitingArchitectureConfig {
  defaultLimits: RateLimitConfig;
  algorithms: Record<string, RateLimitAlgorithm>;
  redis: {
    keyPrefix: string;
    ttl: number;
  };
}

/**
 * Caching architecture configuration
 */
export interface CachingArchitectureConfig {
  levels: {
    l1: CacheLevel;
    l2: CacheLevel;
    l3: CacheLevel;
  };
  strategies: Record<string, string>;
}

/**
 * Cache level configuration
 */
export interface CacheLevel {
  type: 'memory' | 'redis' | 'cloudfront';
  maxSize?: number;
  ttl: number;
  keyPrefix?: string;
}

/**
 * Performance architecture configuration
 */
export interface PerformanceArchitectureConfig {
  targets: {
    webhook_response_time: number;
    api_response_time: number;
    sync_throughput: number;
    concurrent_users: number;
    uptime: number;
  };
  monitoring: {
    metrics_retention: number;
    log_retention: number;
    alert_thresholds: {
      error_rate: number;
      response_time_p95: number;
      queue_depth: number;
    };
  };
}

/**
 * Security architecture configuration
 */
export interface SecurityArchitectureConfig {
  encryption: {
    algorithm: string;
    keyRotation: number;
  };
  authentication: {
    jwt: {
      issuer: string;
      audience: string;
      expiresIn: string;
    };
    oauth: {
      timeout: number;
      maxRetries: number;
    };
  };
  webhook: {
    signature_algorithms: string[];
    timestamp_tolerance: number;
  };
}

/**
 * Provider architecture configuration
 */
export interface ProviderArchitectureConfig {
  defaults: {
    timeout: number;
    retries: number;
    backoff: string;
    circuit_breaker: {
      failure_threshold: number;
      timeout: number;
      monitor_period: number;
    };
  };
  categories: Record<string, ProviderCategoryConfig>;
}

/**
 * Provider category configuration
 */
export interface ProviderCategoryConfig {
  sync_frequency: number;
  batch_size: number;
  rate_limit: number;
}

/**
 * Scaling architecture configuration
 */
export interface ScalingArchitectureConfig {
  horizontal: Record<string, HorizontalScalingConfig>;
  vertical: {
    cpu_threshold: number;
    memory_threshold: number;
    auto_scaling: boolean;
  };
}

/**
 * Horizontal scaling configuration
 */
export interface HorizontalScalingConfig {
  min: number;
  max: number;
  scale_up_threshold: number;
  scale_down_threshold: number;
  scale_up_cooldown: number;
  scale_down_cooldown: number;
}

/**
 * Cost optimization configuration
 */
export interface CostOptimizationConfig {
  compute: {
    use_spot_instances: boolean;
    spot_instance_percentage: number;
    reserved_instance_percentage: number;
  };
  storage: {
    lifecycle_policies: {
      hot_to_ia: number;
      ia_to_glacier: number;
      glacier_to_deep_archive: number;
    };
    compression: boolean;
    deduplication: boolean;
  };
  network: {
    use_cloudfront: boolean;
    enable_compression: boolean;
    optimize_api_calls: boolean;
  };
}

/**
 * Observability configuration
 */
export interface ObservabilityConfig {
  logging: {
    level: string;
    structured: boolean;
    format: string;
    destinations: string[];
  };
  metrics: {
    namespace: string;
    dimensions: string[];
    custom_metrics: string[];
  };
  tracing: {
    enabled: boolean;
    sampling_rate: number;
    service_name: string;
  };
  health_checks: {
    interval: number;
    timeout: number;
    endpoints: string[];
  };
}

/**
 * Development configuration
 */
export interface DevelopmentConfig {
  mock_providers: boolean;
  webhook_ngrok: boolean;
  debug_mode: boolean;
  test_data: {
    generate_sample_data: boolean;
    sample_size: number;
  };
}

// =============================================================================
// Database Integration Types (extending existing schema)
// =============================================================================

/**
 * Integration webhook endpoints table
 */
export interface WebhookEndpointsTable {
  integration_id: string; // Primary key, FK to integrations table
  webhook_url: string;
  secret: string;
  status: ColumnType<string, string | undefined, string>;
  created_at: number;
  updated_at: number;
}

/**
 * Integration sync tokens table for incremental sync
 */
export interface IntegrationSyncTokensTable {
  integration_id: string; // Primary key
  entity_type: string; // Primary key
  sync_token: string | null;
  last_sync_timestamp: number | null;
  next_sync_timestamp: number | null;
  updated_at: number;
}

/**
 * Integration custom field mappings
 */
export interface IntegrationFieldMappingsTable {
  id: string; // UUID
  integration_id: string;
  entity_type: string;
  source_field: string;
  target_field: string;
  transformation_type: ColumnType<TransformationOperation, TransformationOperation | undefined, TransformationOperation>;
  transformation_config: string | null; // JSON
  is_required: ColumnType<number, number | undefined, number>;
  default_value: string | null;
  created_at: number;
  updated_at: number;
}

/**
 * Integration provider configurations
 */
export interface IntegrationProviderConfigsTable {
  provider_id: string; // Primary key
  config_version: string;
  schema_definition: string; // JSON
  capabilities: string; // JSON array
  default_settings: string | null; // JSON
  is_active: ColumnType<number, number | undefined, number>;
  created_at: number;
  updated_at: number;
}

// Export convenience types
export type WebhookEndpoint = Selectable<WebhookEndpointsTable>;
export type NewWebhookEndpoint = Insertable<WebhookEndpointsTable>;
export type WebhookEndpointUpdate = Updateable<WebhookEndpointsTable>;

export type IntegrationSyncToken = Selectable<IntegrationSyncTokensTable>;
export type NewIntegrationSyncToken = Insertable<IntegrationSyncTokensTable>;
export type IntegrationSyncTokenUpdate = Updateable<IntegrationSyncTokensTable>;

export type IntegrationFieldMapping = Selectable<IntegrationFieldMappingsTable>;
export type NewIntegrationFieldMapping = Insertable<IntegrationFieldMappingsTable>;
export type IntegrationFieldMappingUpdate = Updateable<IntegrationFieldMappingsTable>;

export type IntegrationProviderConfig = Selectable<IntegrationProviderConfigsTable>;
export type NewIntegrationProviderConfig = Insertable<IntegrationProviderConfigsTable>;
export type IntegrationProviderConfigUpdate = Updateable<IntegrationProviderConfigsTable>;

// =============================================================================
// Utility Types
// =============================================================================

/**
 * Extract provider type from provider ID
 */
export type ProviderType<T extends string> = T extends `${infer P}-${string}` ? P : T;

/**
 * Type-safe integration factory function
 */
export type IntegrationFactory<T = IntegrationProviderClass> = (
  provider: string,
  config: Record<string, unknown>
) => T;

/**
 * Activity function type for Temporal workflows
 */
export type ActivityFunction<TArgs extends unknown[] = unknown[], TReturn = unknown> = (
  ...args: TArgs
) => Promise<TReturn>;

/**
 * Workflow function type for Temporal workflows
 */
export type WorkflowFunction<TArgs extends unknown[] = unknown[], TReturn = unknown> = (
  ...args: TArgs
) => Promise<TReturn>;

/**
 * Event handler function type
 */
export type EventHandler<TData = unknown> = (
  data: TData,
  options?: Record<string, unknown>
) => Promise<void> | void;

/**
 * Generic service interface
 */
export interface ServiceInterface<TConfig = unknown> {
  initialize?(config: TConfig): Promise<void>;
  getHealth?(): Promise<{ healthy: boolean; details?: Record<string, unknown> }>;
  getMetrics?(): Record<string, unknown>;
  cleanup?(): Promise<void>;
}