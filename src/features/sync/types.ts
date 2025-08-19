/**
 * Real-time Sync Types for MindStream Glass
 * 
 * Comprehensive type definitions for the real-time synchronization system
 * supporting both Supabase Realtime and WebSocket connections with conflict resolution.
 */

import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import type { Database, SyncState } from '@mindstream/types';

// =============================================================================
// Core Sync Types
// =============================================================================

/**
 * Sync operation types for tracking changes
 */
export type SyncOperation = 'insert' | 'update' | 'delete' | 'bulk_insert' | 'bulk_update' | 'bulk_delete';

/**
 * Sync status for tracking overall sync health
 */
export type SyncStatus = 'connected' | 'disconnected' | 'reconnecting' | 'syncing' | 'error' | 'paused';

/**
 * Conflict resolution strategies
 */
export type ConflictResolution = 'last_write_wins' | 'vector_clock' | 'manual' | 'merge';

/**
 * Data source types
 */
export type DataSource = 'local' | 'remote' | 'cache';

/**
 * Sync priority levels for operations
 */
export type SyncPriority = 'immediate' | 'high' | 'normal' | 'low' | 'background';

// =============================================================================
// Vector Clock for Conflict Resolution
// =============================================================================

/**
 * Vector clock entry for tracking causality
 */
export interface VectorClockEntry {
  node_id: string;
  timestamp: number;
  sequence: number;
}

/**
 * Vector clock for distributed conflict resolution
 */
export interface VectorClock {
  entries: Record<string, VectorClockEntry>;
  last_modified: number;
}

/**
 * Conflict detection result
 */
export interface ConflictDetection {
  has_conflict: boolean;
  conflict_type: 'concurrent' | 'dependency' | 'none';
  resolution_strategy: ConflictResolution;
  winner_clock?: VectorClock;
  loser_clock?: VectorClock;
}

// =============================================================================
// Sync Events and Payloads
// =============================================================================

/**
 * Base sync event structure
 */
export interface SyncEvent<T = any> {
  id: string;
  operation: SyncOperation;
  table: keyof Database;
  record_id: string;
  data: T;
  vector_clock: VectorClock;
  user_id: string;
  team_id?: string;
  timestamp: number;
  source: DataSource;
  priority: SyncPriority;
  retry_count: number;
  max_retries: number;
  expires_at?: number;
  metadata?: Record<string, any>;
}

/**
 * Sync event with conflict resolution metadata
 */
export interface SyncEventWithConflict<T = any> extends SyncEvent<T> {
  conflict_detection: ConflictDetection;
  resolved_data?: T;
  resolution_applied: boolean;
}

/**
 * Batch sync operation
 */
export interface BatchSyncEvent {
  batch_id: string;
  events: SyncEvent[];
  total_events: number;
  completed_events: number;
  failed_events: number;
  started_at: number;
  completed_at?: number;
  errors?: SyncError[];
}

// =============================================================================
// Connection Management
// =============================================================================

/**
 * Connection configuration
 */
export interface SyncConnectionConfig {
  supabase_enabled: boolean;
  websocket_enabled: boolean;
  fallback_to_polling: boolean;
  polling_interval: number;
  max_reconnect_attempts: number;
  reconnect_backoff_ms: number;
  heartbeat_interval: number;
  compression_enabled: boolean;
  batch_size: number;
  batch_timeout: number;
}

/**
 * Connection status information
 */
export interface ConnectionStatus {
  type: 'supabase' | 'websocket' | 'polling' | 'offline';
  status: SyncStatus;
  last_connected: number;
  last_heartbeat: number;
  latency_ms: number;
  reconnect_attempts: number;
  error_count: number;
  last_error?: string;
  bytes_sent: number;
  bytes_received: number;
  messages_sent: number;
  messages_received: number;
}

// =============================================================================
// Offline Queue Management
// =============================================================================

/**
 * Offline queue item
 */
export interface OfflineQueueItem {
  id: string;
  event: SyncEvent;
  created_at: number;
  retry_after: number;
  priority: SyncPriority;
  dependencies?: string[]; // IDs of other queue items this depends on
}

/**
 * Offline queue statistics
 */
export interface OfflineQueueStats {
  total_items: number;
  pending_items: number;
  failed_items: number;
  size_bytes: number;
  oldest_item_age: number;
  newest_item_age: number;
  items_by_priority: Record<SyncPriority, number>;
  items_by_table: Record<string, number>;
}

// =============================================================================
// Sync Statistics and Monitoring
// =============================================================================

/**
 * Sync performance metrics
 */
export interface SyncMetrics {
  // Connection metrics
  uptime_seconds: number;
  connection_drops: number;
  average_latency_ms: number;
  
  // Throughput metrics
  events_per_second: number;
  bytes_per_second: number;
  compression_ratio: number;
  
  // Queue metrics
  queue_length: number;
  queue_processing_rate: number;
  queue_error_rate: number;
  
  // Conflict resolution metrics
  conflicts_detected: number;
  conflicts_resolved: number;
  manual_resolutions_required: number;
  
  // Error metrics
  total_errors: number;
  error_rate: number;
  last_error_timestamp: number;
}

/**
 * Table-specific sync statistics
 */
export interface TableSyncStats {
  table_name: keyof Database;
  local_count: number;
  remote_count: number;
  pending_sync_count: number;
  last_sync_timestamp: number;
  sync_lag_seconds: number;
  error_count: number;
  conflict_count: number;
}

// =============================================================================
// Error Handling
// =============================================================================

/**
 * Sync error types
 */
export type SyncErrorType = 
  | 'connection_error'
  | 'authentication_error'
  | 'permission_error'
  | 'data_validation_error'
  | 'conflict_resolution_error'
  | 'serialization_error'
  | 'compression_error'
  | 'timeout_error'
  | 'rate_limit_error'
  | 'storage_error'
  | 'network_error'
  | 'unknown_error';

/**
 * Detailed sync error information
 */
export interface SyncError {
  id: string;
  type: SyncErrorType;
  message: string;
  event_id?: string;
  table?: keyof Database;
  record_id?: string;
  timestamp: number;
  retry_count: number;
  is_recoverable: boolean;
  context?: Record<string, any>;
  stack_trace?: string;
}

// =============================================================================
// Real-time Subscriptions
// =============================================================================

/**
 * Subscription configuration for tables
 */
export interface TableSubscription {
  table: keyof Database;
  events: ('INSERT' | 'UPDATE' | 'DELETE')[];
  filters?: Record<string, any>;
  priority: SyncPriority;
  batch_changes: boolean;
  batch_timeout: number;
}

/**
 * Subscription manager state
 */
export interface SubscriptionState {
  active_subscriptions: Map<string, TableSubscription>;
  subscription_health: Map<string, {
    status: SyncStatus;
    last_event: number;
    event_count: number;
    error_count: number;
  }>;
}

// =============================================================================
// Data Compression
// =============================================================================

/**
 * Compression configuration
 */
export interface CompressionConfig {
  enabled: boolean;
  algorithm: 'gzip' | 'lz4' | 'snappy';
  level: number; // 1-9 for gzip
  min_size_bytes: number; // Don't compress smaller payloads
}

/**
 * Compressed data wrapper
 */
export interface CompressedData {
  algorithm: string;
  compressed_size: number;
  original_size: number;
  data: string; // Base64 encoded compressed data
  checksum: string;
}

// =============================================================================
// UI Status Components
// =============================================================================

/**
 * Sync status for UI display
 */
export interface UISyncStatus {
  overall_status: SyncStatus;
  connection_type: 'supabase' | 'websocket' | 'polling' | 'offline';
  last_sync: number;
  pending_changes: number;
  sync_progress?: {
    current: number;
    total: number;
    table?: keyof Database;
  };
  errors: SyncError[];
  metrics: SyncMetrics;
}

/**
 * Sync notification for user feedback
 */
export interface SyncNotification {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message: string;
  timestamp: number;
  auto_dismiss: boolean;
  dismiss_timeout?: number;
  actions?: Array<{
    label: string;
    action: () => void;
  }>;
}

// =============================================================================
// Service Interfaces
// =============================================================================

/**
 * Real-time sync service interface
 */
export interface IRealtimeSyncService {
  // Connection management
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  reconnect(): Promise<void>;
  getConnectionStatus(): ConnectionStatus;
  
  // Event handling
  queueEvent(event: SyncEvent): Promise<void>;
  processQueue(): Promise<void>;
  clearQueue(): Promise<void>;
  
  // Subscriptions
  subscribe(config: TableSubscription): Promise<string>;
  unsubscribe(subscriptionId: string): Promise<void>;
  
  // Conflict resolution
  resolveConflict(event: SyncEventWithConflict): Promise<any>;
  
  // Statistics
  getMetrics(): SyncMetrics;
  getTableStats(): TableSyncStats[];
  getQueueStats(): Promise<OfflineQueueStats>;
  
  // Events
  on(event: 'status_change', listener: (status: UISyncStatus) => void): void;
  on(event: 'error', listener: (error: SyncError) => void): void;
  on(event: 'sync_complete', listener: (table: keyof Database) => void): void;
  on(event: 'conflict', listener: (conflict: SyncEventWithConflict) => void): void;
  off(event: string, listener: Function): void;
}

/**
 * WebSocket manager interface
 */
export interface IWebSocketManager {
  connect(url: string, protocols?: string[]): Promise<void>;
  disconnect(): Promise<void>;
  send(data: any): Promise<void>;
  getStatus(): ConnectionStatus;
  on(event: string, listener: Function): void;
  off(event: string, listener: Function): void;
}

/**
 * Offline queue manager interface
 */
export interface IOfflineQueueManager {
  enqueue(item: OfflineQueueItem): Promise<void>;
  dequeue(): Promise<OfflineQueueItem | null>;
  peek(): Promise<OfflineQueueItem | null>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
  size(): Promise<number>;
  getStats(): Promise<OfflineQueueStats>;
  process(): Promise<void>;
}

/**
 * Conflict resolver interface
 */
export interface IConflictResolver {
  detectConflict(local: SyncEvent, remote: SyncEvent): ConflictDetection;
  resolve(conflict: SyncEventWithConflict): Promise<any>;
  createVectorClock(nodeId: string): VectorClock;
  updateVectorClock(clock: VectorClock, nodeId: string): VectorClock;
  compareVectorClocks(clock1: VectorClock, clock2: VectorClock): 'before' | 'after' | 'concurrent';
}

// =============================================================================
// Repository Extensions for Sync
// =============================================================================

/**
 * Sync-aware repository interface
 */
export interface ISyncRepository<T> {
  // Standard CRUD with sync awareness
  create(data: T): Promise<T>;
  read(id: string): Promise<T | null>;
  update(id: string, data: Partial<T>): Promise<T>;
  delete(id: string): Promise<boolean>;
  
  // Sync-specific methods
  markForSync(id: string, operation: SyncOperation): Promise<void>;
  getPendingSync(): Promise<SyncEvent[]>;
  applySyncEvent(event: SyncEvent): Promise<void>;
  getSyncState(id: string): Promise<SyncState>;
  setSyncState(id: string, state: SyncState): Promise<void>;
  
  // Conflict resolution
  getVectorClock(id: string): Promise<VectorClock | null>;
  setVectorClock(id: string, clock: VectorClock): Promise<void>;
}

/**
 * Extended database record with sync metadata
 */
export interface SyncRecord {
  id: string;
  sync_state: SyncState;
  vector_clock: VectorClock;
  last_modified: number;
  created_by: string;
  team_id?: string;
}

// =============================================================================
// Configuration
// =============================================================================

/**
 * Complete sync system configuration
 */
export interface SyncConfig {
  connection: SyncConnectionConfig;
  compression: CompressionConfig;
  conflict_resolution: {
    default_strategy: ConflictResolution;
    table_strategies: Partial<Record<keyof Database, ConflictResolution>>;
    max_conflict_age_hours: number;
  };
  queue: {
    max_size: number;
    max_age_hours: number;
    batch_size: number;
    batch_timeout: number;
    priority_weights: Record<SyncPriority, number>;
  };
  monitoring: {
    metrics_retention_hours: number;
    error_retention_hours: number;
    alert_thresholds: {
      error_rate: number;
      queue_size: number;
      latency_ms: number;
    };
  };
  tables: TableSubscription[];
}