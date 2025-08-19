/**
 * Real-time Sync Service for MindStream Glass
 * 
 * Orchestrates real-time synchronization using Supabase Realtime with WebSocket fallback.
 * Handles conflict resolution, offline queuing, and provides a unified sync interface.
 */

import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import type {
  IRealtimeSyncService,
  SyncEvent,
  SyncEventWithConflict,
  SyncStatus,
  SyncConfig,
  TableSubscription,
  ConnectionStatus,
  UISyncStatus,
  SyncMetrics,
  TableSyncStats,
  OfflineQueueStats,
  SyncError,
  SyncErrorType,
  VectorClock,
  OfflineQueueItem,
  SyncPriority
} from '../types';
import type { Database } from '@mindstream/types';

import { ConflictResolver } from './conflictResolver';
import { WebSocketManager } from './webSocketManager';
import { OfflineQueueManager } from './offlineQueueManager';
import { supabaseClient } from '../../common/services/supabaseClient';

/**
 * Subscription tracking
 */
interface ActiveSubscription {
  id: string;
  config: TableSubscription;
  supabase_subscription?: any;
  websocket_subscription?: string;
  last_event: number;
  event_count: number;
  error_count: number;
}

/**
 * Sync session tracking
 */
interface SyncSession {
  id: string;
  started_at: number;
  user_id: string;
  device_id: string;
  events_processed: number;
  conflicts_resolved: number;
  errors_encountered: number;
}

/**
 * Main real-time synchronization service
 */
export class RealtimeSyncService extends EventEmitter implements IRealtimeSyncService {
  private config: SyncConfig;
  private status: SyncStatus = 'disconnected';
  private currentSession: SyncSession | null = null;
  
  // Core components
  private conflictResolver: ConflictResolver;
  private webSocketManager: WebSocketManager;
  private offlineQueueManager: OfflineQueueManager;
  
  // Subscription management
  private subscriptions = new Map<string, ActiveSubscription>();
  private tableStats = new Map<keyof Database, TableSyncStats>();
  
  // Metrics tracking
  private metrics: SyncMetrics = {
    uptime_seconds: 0,
    connection_drops: 0,
    average_latency_ms: 0,
    events_per_second: 0,
    bytes_per_second: 0,
    compression_ratio: 1,
    queue_length: 0,
    queue_processing_rate: 0,
    queue_error_rate: 0,
    conflicts_detected: 0,
    conflicts_resolved: 0,
    manual_resolutions_required: 0,
    total_errors: 0,
    error_rate: 0,
    last_error_timestamp: 0
  };
  
  private metricsStartTime = Date.now();
  private lastMetricsUpdate = Date.now();

  constructor(config: SyncConfig) {
    super();
    
    this.config = config;
    
    // Initialize conflict resolver
    this.conflictResolver = new ConflictResolver({
      node_id: this.getDeviceId(),
      default_strategy: config.conflict_resolution.default_strategy,
      table_strategies: config.conflict_resolution.table_strategies,
      max_clock_skew_ms: 5000,
      merge_strategies: {} // Initialize empty, can be configured later
    });
    
    // Initialize WebSocket manager
    this.webSocketManager = new WebSocketManager({
      url: this.getWebSocketUrl(),
      auto_reconnect: true,
      max_reconnect_attempts: config.connection.max_reconnect_attempts,
      reconnect_backoff_base: config.connection.reconnect_backoff_ms,
      reconnect_backoff_max: 30000,
      heartbeat_interval: config.connection.heartbeat_interval,
      connection_timeout: 10000,
      message_timeout: 5000,
      compression: config.compression,
      rate_limit: {
        messages_per_second: 50,
        burst_size: 100
      }
    });
    
    // Initialize offline queue manager
    this.offlineQueueManager = new OfflineQueueManager({
      max_size: config.queue.max_size,
      max_age_hours: config.queue.max_age_hours,
      batch_size: config.queue.batch_size,
      batch_timeout: config.queue.batch_timeout,
      priority_weights: config.queue.priority_weights,
      retry_delays: [1000, 5000, 15000, 30000, 60000],
      max_retries: 5,
      persistence_enabled: true
    });
    
    this.setupEventHandlers();
    this.startMetricsCollection();
  }

  /**
   * Connect and start synchronization
   */
  async connect(): Promise<void> {
    if (this.status === 'connected' || this.status === 'reconnecting') {
      console.log('[RealtimeSyncService] Already connected or connecting');
      return;
    }

    try {
      this.status = 'reconnecting';
      this.emit('status_change', this.getUIStatus());
      
      // Start sync session
      this.currentSession = {
        id: randomUUID(),
        started_at: Date.now(),
        user_id: supabaseClient.getCurrentUserId() || 'unknown',
        device_id: this.getDeviceId(),
        events_processed: 0,
        conflicts_resolved: 0,
        errors_encountered: 0
      };

      console.log(`[RealtimeSyncService] Starting sync session ${this.currentSession.id}`);

      // Try Supabase Realtime first
      if (this.config.connection.supabase_enabled && supabaseClient.isAvailable()) {
        try {
          await this.connectSupabaseRealtime();
          this.status = 'connected';
          console.log('[RealtimeSyncService] Connected via Supabase Realtime');
        } catch (error) {
          console.warn('[RealtimeSyncService] Supabase Realtime failed, trying WebSocket:', error);
          await this.connectWebSocket();
        }
      } else if (this.config.connection.websocket_enabled) {
        await this.connectWebSocket();
      } else {
        throw new Error('No connection methods enabled');
      }

      // Subscribe to configured tables
      await this.setupTableSubscriptions();
      
      // Process any queued offline changes
      await this.offlineQueueManager.process();

      this.emit('connected');
      this.emit('status_change', this.getUIStatus());
      
      console.log('[RealtimeSyncService] Real-time sync connected and ready');

    } catch (error) {
      this.status = 'error';
      console.error('[RealtimeSyncService] Failed to connect:', error);
      
      const syncError = this.createSyncError('connection_error', error);
      this.handleError(syncError);
      
      throw error;
    }
  }

  /**
   * Disconnect and stop synchronization
   */
  async disconnect(): Promise<void> {
    console.log('[RealtimeSyncService] Disconnecting');
    
    this.status = 'disconnected';
    
    // Clear all subscriptions
    await this.clearSubscriptions();
    
    // Disconnect WebSocket if connected
    if (this.webSocketManager) {
      await this.webSocketManager.disconnect();
    }
    
    // End current session
    if (this.currentSession) {
      console.log(`[RealtimeSyncService] Ending sync session ${this.currentSession.id}`);
      this.currentSession = null;
    }

    this.emit('disconnected');
    this.emit('status_change', this.getUIStatus());
  }

  /**
   * Reconnect to sync services
   */
  async reconnect(): Promise<void> {
    await this.disconnect();
    await this.connect();
  }

  /**
   * Get connection status
   */
  getConnectionStatus(): ConnectionStatus {
    if (this.webSocketManager) {
      return this.webSocketManager.getStatus();
    }
    
    return {
      type: 'offline',
      status: this.status,
      last_connected: 0,
      last_heartbeat: 0,
      latency_ms: 0,
      reconnect_attempts: 0,
      error_count: 0,
      bytes_sent: 0,
      bytes_received: 0,
      messages_sent: 0,
      messages_received: 0
    };
  }

  /**
   * Queue sync event for processing
   */
  async queueEvent(event: SyncEvent): Promise<void> {
    try {
      // Add vector clock if not present
      if (!event.vector_clock) {
        event.vector_clock = this.conflictResolver.createVectorClock(this.getDeviceId());
      } else {
        event.vector_clock = this.conflictResolver.updateVectorClock(
          event.vector_clock,
          this.getDeviceId()
        );
      }

      const queueItem: OfflineQueueItem = {
        id: randomUUID(),
        event,
        created_at: Date.now(),
        retry_after: Date.now(),
        priority: event.priority
      };

      await this.offlineQueueManager.enqueue(queueItem);
      
      console.log(`[RealtimeSyncService] Queued ${event.operation} event for ${event.table}.${event.record_id}`);

    } catch (error) {
      console.error('[RealtimeSyncService] Failed to queue event:', error);
      throw error;
    }
  }

  /**
   * Process offline queue
   */
  async processQueue(): Promise<void> {
    try {
      await this.offlineQueueManager.process();
    } catch (error) {
      console.error('[RealtimeSyncService] Failed to process queue:', error);
      throw error;
    }
  }

  /**
   * Clear offline queue
   */
  async clearQueue(): Promise<void> {
    try {
      await this.offlineQueueManager.clear();
    } catch (error) {
      console.error('[RealtimeSyncService] Failed to clear queue:', error);
      throw error;
    }
  }

  /**
   * Subscribe to table changes
   */
  async subscribe(config: TableSubscription): Promise<string> {
    const subscriptionId = randomUUID();
    
    try {
      const subscription: ActiveSubscription = {
        id: subscriptionId,
        config,
        last_event: Date.now(),
        event_count: 0,
        error_count: 0
      };

      // Try Supabase Realtime subscription first
      if (this.config.connection.supabase_enabled && supabaseClient.isAvailable()) {
        subscription.supabase_subscription = supabaseClient.subscribe({
          table: config.table as string,
          event: '*',
          filter: config.filters,
          callback: (payload) => this.handleSupabaseEvent(subscriptionId, payload)
        });
      }

      // Add WebSocket subscription as fallback/supplement
      if (this.config.connection.websocket_enabled) {
        // WebSocket subscriptions would be handled through the WebSocket manager
        subscription.websocket_subscription = subscriptionId;
      }

      this.subscriptions.set(subscriptionId, subscription);
      
      console.log(`[RealtimeSyncService] Subscribed to ${config.table} changes with ID ${subscriptionId}`);
      
      return subscriptionId;

    } catch (error) {
      console.error(`[RealtimeSyncService] Failed to subscribe to ${config.table}:`, error);
      throw error;
    }
  }

  /**
   * Unsubscribe from table changes
   */
  async unsubscribe(subscriptionId: string): Promise<void> {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) {
      console.warn(`[RealtimeSyncService] Subscription ${subscriptionId} not found`);
      return;
    }

    try {
      // Unsubscribe from Supabase Realtime
      if (subscription.supabase_subscription) {
        subscription.supabase_subscription.unsubscribe();
      }

      this.subscriptions.delete(subscriptionId);
      
      console.log(`[RealtimeSyncService] Unsubscribed from ${subscription.config.table} (${subscriptionId})`);

    } catch (error) {
      console.error(`[RealtimeSyncService] Failed to unsubscribe ${subscriptionId}:`, error);
      throw error;
    }
  }

  /**
   * Resolve conflict manually or automatically
   */
  async resolveConflict(event: SyncEventWithConflict): Promise<any> {
    try {
      const resolved = await this.conflictResolver.resolve(event);
      
      this.metrics.conflicts_resolved++;
      if (this.currentSession) {
        this.currentSession.conflicts_resolved++;
      }

      console.log(`[RealtimeSyncService] Resolved conflict for ${event.table}.${event.record_id}`);
      
      return resolved;

    } catch (error) {
      console.error('[RealtimeSyncService] Failed to resolve conflict:', error);
      
      if (event.conflict_detection.resolution_strategy === 'manual') {
        this.metrics.manual_resolutions_required++;
        this.emit('conflict', event);
      }
      
      throw error;
    }
  }

  /**
   * Get current metrics
   */
  getMetrics(): SyncMetrics {
    this.updateMetrics();
    return { ...this.metrics };
  }

  /**
   * Get table-specific statistics
   */
  getTableStats(): TableSyncStats[] {
    return Array.from(this.tableStats.values());
  }

  /**
   * Get offline queue statistics
   */
  async getQueueStats(): Promise<OfflineQueueStats> {
    return await this.offlineQueueManager.getStats();
  }

  /**
   * Connect via Supabase Realtime
   */
  private async connectSupabaseRealtime(): Promise<void> {
    if (!supabaseClient.isAvailable()) {
      throw new Error('Supabase client not available');
    }

    // Supabase Realtime connection is handled automatically by the client
    console.log('[RealtimeSyncService] Supabase Realtime connection ready');
  }

  /**
   * Connect via WebSocket
   */
  private async connectWebSocket(): Promise<void> {
    if (!this.config.connection.websocket_enabled) {
      throw new Error('WebSocket connection disabled');
    }

    await this.webSocketManager.connect();
    this.status = 'connected';
    
    console.log('[RealtimeSyncService] Connected via WebSocket');
  }

  /**
   * Setup table subscriptions
   */
  private async setupTableSubscriptions(): Promise<void> {
    for (const tableConfig of this.config.tables) {
      try {
        await this.subscribe(tableConfig);
      } catch (error) {
        console.error(`[RealtimeSyncService] Failed to subscribe to ${tableConfig.table}:`, error);
      }
    }
  }

  /**
   * Clear all subscriptions
   */
  private async clearSubscriptions(): Promise<void> {
    const subscriptionIds = Array.from(this.subscriptions.keys());
    
    for (const id of subscriptionIds) {
      try {
        await this.unsubscribe(id);
      } catch (error) {
        console.error(`[RealtimeSyncService] Failed to unsubscribe ${id}:`, error);
      }
    }
  }

  /**
   * Handle Supabase real-time events
   */
  private async handleSupabaseEvent(
    subscriptionId: string, 
    payload: RealtimePostgresChangesPayload<any>
  ): Promise<void> {
    const subscription = this.subscriptions.get(subscriptionId);
    if (!subscription) {
      console.warn(`[RealtimeSyncService] Received event for unknown subscription: ${subscriptionId}`);
      return;
    }

    try {
      subscription.event_count++;
      subscription.last_event = Date.now();

      // Convert Supabase payload to SyncEvent
      const syncEvent: SyncEvent = {
        id: randomUUID(),
        operation: payload.eventType.toLowerCase() as any,
        table: subscription.config.table,
        record_id: (payload.new as any)?.id || (payload.old as any)?.id || '',
        data: payload.new || payload.old,
        vector_clock: this.conflictResolver.createVectorClock(this.getDeviceId()),
        user_id: supabaseClient.getCurrentUserId() || 'unknown',
        team_id: (payload.new as any)?.team_id || (payload.old as any)?.team_id,
        timestamp: Date.now(),
        source: 'remote',
        priority: subscription.config.priority,
        retry_count: 0,
        max_retries: 3
      };

      await this.processIncomingEvent(syncEvent);

    } catch (error) {
      console.error('[RealtimeSyncService] Error handling Supabase event:', error);
      subscription.error_count++;
      
      const syncError = this.createSyncError('unknown_error', error);
      this.handleError(syncError);
    }
  }

  /**
   * Process incoming sync events
   */
  private async processIncomingEvent(event: SyncEvent): Promise<void> {
    try {
      if (this.currentSession) {
        this.currentSession.events_processed++;
      }

      // Check for conflicts with local data
      // This would involve checking local database state
      // For now, we'll emit the event for external handling
      
      this.emit('sync_event', event);
      this.emit('sync_complete', event.table);
      
      console.log(`[RealtimeSyncService] Processed ${event.operation} event for ${event.table}.${event.record_id}`);

    } catch (error) {
      console.error('[RealtimeSyncService] Failed to process incoming event:', error);
      throw error;
    }
  }

  /**
   * Setup event handlers for components
   */
  private setupEventHandlers(): void {
    // WebSocket manager events
    this.webSocketManager.on('connected', () => {
      console.log('[RealtimeSyncService] WebSocket connected');
    });

    this.webSocketManager.on('disconnected', () => {
      console.log('[RealtimeSyncService] WebSocket disconnected');
      this.metrics.connection_drops++;
    });

    this.webSocketManager.on('error', (error: any) => {
      console.error('[RealtimeSyncService] WebSocket error:', error);
      this.handleError(error);
    });

    this.webSocketManager.on('message', (message: any) => {
      this.handleWebSocketMessage(message);
    });

    // Offline queue events
    this.offlineQueueManager.on('item_processed', (item: OfflineQueueItem) => {
      console.log(`[RealtimeSyncService] Queue item processed: ${item.id}`);
    });

    this.offlineQueueManager.on('item_failed_permanently', (item: OfflineQueueItem, error: SyncError) => {
      console.error(`[RealtimeSyncService] Queue item failed permanently: ${item.id}`);
      this.handleError(error);
    });

    this.offlineQueueManager.on('process_item', (item: OfflineQueueItem, callback: Function) => {
      this.processQueueItem(item, callback);
    });
  }

  /**
   * Handle WebSocket messages
   */
  private handleWebSocketMessage(message: any): void {
    try {
      if (message.type === 'sync_event') {
        this.processIncomingEvent(message.payload);
      } else if (message.type === 'conflict_notification') {
        this.emit('conflict', message.payload);
      }
    } catch (error) {
      console.error('[RealtimeSyncService] Error handling WebSocket message:', error);
    }
  }

  /**
   * Process queue item
   */
  private async processQueueItem(item: OfflineQueueItem, callback: Function): Promise<void> {
    try {
      // Emit for external processing (repository layer)
      this.emit('process_sync_event', item.event, callback);
    } catch (error) {
      callback(error);
    }
  }

  /**
   * Create standardized sync error
   */
  private createSyncError(type: SyncErrorType, error: any): SyncError {
    return {
      id: randomUUID(),
      type,
      message: error instanceof Error ? error.message : String(error),
      timestamp: Date.now(),
      retry_count: 0,
      is_recoverable: true,
      context: {
        session_id: this.currentSession?.id,
        connection_status: this.status
      }
    };
  }

  /**
   * Handle sync errors
   */
  private handleError(error: SyncError): void {
    this.metrics.total_errors++;
    this.metrics.last_error_timestamp = Date.now();
    
    if (this.currentSession) {
      this.currentSession.errors_encountered++;
    }

    console.error('[RealtimeSyncService] Sync error:', error);
    this.emit('error', error);
  }

  /**
   * Get device identifier
   */
  private getDeviceId(): string {
    // Generate or retrieve persistent device ID
    return 'device_' + (process.env.NODE_ENV === 'development' ? 'dev' : 'prod') + '_' + Date.now();
  }

  /**
   * Get WebSocket URL
   */
  private getWebSocketUrl(): string {
    return process.env.WEBSOCKET_URL || 'ws://localhost:8080/sync';
  }

  /**
   * Get UI-friendly status
   */
  private getUIStatus(): UISyncStatus {
    return {
      overall_status: this.status,
      connection_type: this.webSocketManager ? 'websocket' : 
                     (supabaseClient.isAvailable() ? 'supabase' : 'offline'),
      last_sync: this.currentSession?.started_at || 0,
      pending_changes: 0, // Would be fetched from queue
      errors: [],
      metrics: this.getMetrics()
    };
  }

  /**
   * Start metrics collection
   */
  private startMetricsCollection(): void {
    setInterval(() => {
      this.updateMetrics();
    }, 10000); // Update every 10 seconds
  }

  /**
   * Update performance metrics
   */
  private updateMetrics(): void {
    const now = Date.now();
    const uptime = (now - this.metricsStartTime) / 1000;
    const timeDelta = (now - this.lastMetricsUpdate) / 1000;
    
    this.metrics.uptime_seconds = uptime;
    
    // Update rates
    if (timeDelta > 0) {
      // These would be calculated from actual event processing
      this.metrics.events_per_second = 0; // TODO: Calculate from actual events
      this.metrics.bytes_per_second = 0;  // TODO: Calculate from WebSocket manager
    }
    
    // Update error rate
    if (this.currentSession && this.currentSession.events_processed > 0) {
      this.metrics.error_rate = this.currentSession.errors_encountered / this.currentSession.events_processed;
    }
    
    this.lastMetricsUpdate = now;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<SyncConfig>): void {
    this.config = { ...this.config, ...config };
    
    // Update component configurations
    if (config.compression) {
      this.webSocketManager.updateConfig({ compression: config.compression });
    }
    
    if (config.queue) {
      this.offlineQueueManager.updateConfig(config.queue);
    }
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    await this.disconnect();
    
    this.webSocketManager.cleanup();
    this.offlineQueueManager.cleanup();
    this.conflictResolver.cleanupHistory();
    
    this.removeAllListeners();
    this.subscriptions.clear();
    this.tableStats.clear();
  }
}

export default RealtimeSyncService;