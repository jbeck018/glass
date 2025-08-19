/**
 * Real-time Sync Service
 * Handles real-time data synchronization using Supabase Realtime and WebSockets
 */

import { RealtimeChannel, RealtimeClient, SupabaseClient } from '@supabase/supabase-js';
import { EventEmitter } from 'events';
import Store from 'electron-store';

// Types
interface SyncEvent {
  id: string;
  type: 'insert' | 'update' | 'delete';
  table: string;
  data: any;
  timestamp: number;
  userId: string;
  deviceId: string;
}

interface OfflineQueueItem {
  id: string;
  operation: SyncEvent;
  retryCount: number;
  maxRetries: number;
}

interface ConflictResolution {
  strategy: 'last-write-wins' | 'merge' | 'manual';
  resolver?: (local: any, remote: any) => any;
}

interface SyncStatus {
  connected: boolean;
  syncing: boolean;
  lastSync: Date | null;
  pendingChanges: number;
  errors: string[];
}

/**
 * Real-time synchronization service with offline support
 */
export class RealtimeSyncService extends EventEmitter {
  private supabase: SupabaseClient | null = null;
  private realtimeClient: RealtimeClient | null = null;
  private channels: Map<string, RealtimeChannel> = new Map();
  private offlineQueue: OfflineQueueItem[] = [];
  private syncStatus: SyncStatus;
  private store: Store;
  private deviceId: string;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 10;
  private baseReconnectDelay = 1000;
  private compressionEnabled = true;
  private conflictStrategies: Map<string, ConflictResolution> = new Map();

  constructor() {
    super();
    this.store = new Store({ name: 'realtime-sync' });
    this.deviceId = this.getOrCreateDeviceId();
    
    this.syncStatus = {
      connected: false,
      syncing: false,
      lastSync: null,
      pendingChanges: 0,
      errors: []
    };

    this.setupDefaultConflictStrategies();
    this.loadOfflineQueue();
  }

  /**
   * Initialize the sync service with Supabase client
   */
  async initialize(supabase: SupabaseClient): Promise<void> {
    this.supabase = supabase;
    
    // Create realtime client
    this.realtimeClient = supabase.realtime;
    
    // Setup connection handlers
    this.setupConnectionHandlers();
    
    // Process offline queue
    await this.processOfflineQueue();
    
    console.log('[RealtimeSync] Service initialized');
  }

  /**
   * Subscribe to real-time changes for a table
   */
  subscribeToTable(
    table: string,
    filter?: { column: string; value: any },
    onInsert?: (payload: any) => void,
    onUpdate?: (payload: any) => void,
    onDelete?: (payload: any) => void
  ): string {
    if (!this.supabase) {
      throw new Error('Sync service not initialized');
    }

    const channelName = `${table}-${filter?.column || 'all'}-${filter?.value || 'all'}`;
    
    // Check if already subscribed
    if (this.channels.has(channelName)) {
      console.log(`[RealtimeSync] Already subscribed to ${channelName}`);
      return channelName;
    }

    let channel = this.supabase.channel(channelName);

    // Build the subscription
    let subscription = channel.on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table,
        ...(filter && { filter: `${filter.column}=eq.${filter.value}` })
      },
      (payload) => {
        console.log(`[RealtimeSync] Received ${payload.eventType} for ${table}:`, payload);
        
        // Handle conflict resolution
        if (payload.eventType === 'UPDATE') {
          const resolved = this.resolveConflict(table, payload.old, payload.new);
          payload.new = resolved;
        }

        // Emit events
        switch (payload.eventType) {
          case 'INSERT':
            onInsert?.(payload.new);
            this.emit('insert', { table, data: payload.new });
            break;
          case 'UPDATE':
            onUpdate?.(payload.new);
            this.emit('update', { table, data: payload.new, old: payload.old });
            break;
          case 'DELETE':
            onDelete?.(payload.old);
            this.emit('delete', { table, data: payload.old });
            break;
        }

        // Update sync status
        this.updateSyncStatus({ lastSync: new Date() });
      }
    );

    // Subscribe to the channel
    channel.subscribe((status) => {
      console.log(`[RealtimeSync] Channel ${channelName} status:`, status);
      
      if (status === 'SUBSCRIBED') {
        this.channels.set(channelName, channel);
        this.updateSyncStatus({ connected: true });
      } else if (status === 'CHANNEL_ERROR') {
        this.handleChannelError(channelName);
      }
    });

    return channelName;
  }

  /**
   * Unsubscribe from a channel
   */
  async unsubscribe(channelName: string): Promise<void> {
    const channel = this.channels.get(channelName);
    if (channel) {
      await this.supabase?.removeChannel(channel);
      this.channels.delete(channelName);
      console.log(`[RealtimeSync] Unsubscribed from ${channelName}`);
    }
  }

  /**
   * Sync local changes to remote
   */
  async syncLocalChanges(
    table: string,
    operation: 'insert' | 'update' | 'delete',
    data: any,
    id?: string
  ): Promise<void> {
    if (!this.supabase) {
      throw new Error('Sync service not initialized');
    }

    const syncEvent: SyncEvent = {
      id: this.generateSyncId(),
      type: operation,
      table,
      data: this.compressData(data),
      timestamp: Date.now(),
      userId: (await this.supabase.auth.getUser()).data.user?.id || 'anonymous',
      deviceId: this.deviceId
    };

    try {
      this.updateSyncStatus({ syncing: true });

      let result;
      switch (operation) {
        case 'insert':
          result = await this.supabase.from(table).insert(data);
          break;
        case 'update':
          if (!id) throw new Error('ID required for update operation');
          result = await this.supabase.from(table).update(data).eq('id', id);
          break;
        case 'delete':
          if (!id) throw new Error('ID required for delete operation');
          result = await this.supabase.from(table).delete().eq('id', id);
          break;
      }

      if (result.error) {
        throw result.error;
      }

      console.log(`[RealtimeSync] Synced ${operation} for ${table}`);
      this.emit('sync-success', syncEvent);
      
    } catch (error) {
      console.error(`[RealtimeSync] Sync failed for ${table}:`, error);
      
      // Add to offline queue
      this.addToOfflineQueue(syncEvent);
      this.emit('sync-error', { event: syncEvent, error });
      
    } finally {
      this.updateSyncStatus({ syncing: false });
    }
  }

  /**
   * Resolve conflicts between local and remote data
   */
  private resolveConflict(table: string, local: any, remote: any): any {
    const strategy = this.conflictStrategies.get(table) || {
      strategy: 'last-write-wins'
    };

    switch (strategy.strategy) {
      case 'last-write-wins':
        // Compare timestamps and keep the most recent
        const localTime = new Date(local.updated_at || local.created_at).getTime();
        const remoteTime = new Date(remote.updated_at || remote.created_at).getTime();
        return remoteTime > localTime ? remote : local;

      case 'merge':
        // Merge fields, with remote taking precedence for conflicts
        return { ...local, ...remote };

      case 'manual':
        // Use custom resolver if provided
        if (strategy.resolver) {
          return strategy.resolver(local, remote);
        }
        return remote;

      default:
        return remote;
    }
  }

  /**
   * Add operation to offline queue
   */
  private addToOfflineQueue(operation: SyncEvent): void {
    const queueItem: OfflineQueueItem = {
      id: this.generateSyncId(),
      operation,
      retryCount: 0,
      maxRetries: 5
    };

    this.offlineQueue.push(queueItem);
    this.saveOfflineQueue();
    this.updateSyncStatus({ pendingChanges: this.offlineQueue.length });
    
    console.log(`[RealtimeSync] Added to offline queue:`, queueItem);
  }

  /**
   * Process offline queue when connection is restored
   */
  private async processOfflineQueue(): Promise<void> {
    if (this.offlineQueue.length === 0) return;

    console.log(`[RealtimeSync] Processing ${this.offlineQueue.length} offline operations`);
    
    const processed: string[] = [];
    
    for (const item of this.offlineQueue) {
      try {
        await this.syncLocalChanges(
          item.operation.table,
          item.operation.type,
          this.decompressData(item.operation.data),
          item.operation.data?.id
        );
        
        processed.push(item.id);
        
      } catch (error) {
        item.retryCount++;
        
        if (item.retryCount >= item.maxRetries) {
          console.error(`[RealtimeSync] Max retries exceeded for:`, item);
          this.emit('sync-failed', item);
          processed.push(item.id);
        }
      }
    }

    // Remove processed items
    this.offlineQueue = this.offlineQueue.filter(
      item => !processed.includes(item.id)
    );
    
    this.saveOfflineQueue();
    this.updateSyncStatus({ pendingChanges: this.offlineQueue.length });
  }

  /**
   * Setup connection handlers
   */
  private setupConnectionHandlers(): void {
    if (!this.realtimeClient) return;

    // Note: Supabase RealtimeClient doesn't expose direct connection events
    // Connection state is managed internally by Supabase
    // We'll rely on channel subscription success/failure for connection status
    
    // Log initial setup
    console.log('[RealtimeSync] Connection handlers configured');
    
    // Update initial status as connected since Supabase manages the connection
    this.updateSyncStatus({ connected: true });
    
    // Process offline queue on initialization
    this.processOfflineQueue();
  }

  /**
   * Schedule reconnection with exponential backoff
   */
  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[RealtimeSync] Max reconnect attempts reached');
      this.emit('max-reconnect-attempts');
      return;
    }

    const delay = Math.min(
      this.baseReconnectDelay * Math.pow(2, this.reconnectAttempts),
      30000 // Max 30 seconds
    );

    console.log(`[RealtimeSync] Reconnecting in ${delay}ms (attempt ${this.reconnectAttempts + 1})`);
    
    this.reconnectTimer = setTimeout(() => {
      this.reconnectAttempts++;
      this.reconnect();
    }, delay);
  }

  /**
   * Attempt to reconnect
   */
  private async reconnect(): Promise<void> {
    try {
      if (this.realtimeClient) {
        await this.realtimeClient.connect();
      }
    } catch (error) {
      console.error('[RealtimeSync] Reconnection failed:', error);
      this.scheduleReconnect();
    }
  }

  /**
   * Handle channel errors
   */
  private handleChannelError(channelName: string): void {
    console.error(`[RealtimeSync] Channel error: ${channelName}`);
    
    // Remove failed channel
    this.channels.delete(channelName);
    
    // Update connection status to reflect channel failure
    this.updateSyncStatus({ 
      connected: false,
      errors: [...this.syncStatus.errors, `Channel error: ${channelName}`].slice(-10)
    });
    
    // Try to resubscribe after delay
    setTimeout(() => {
      console.log(`[RealtimeSync] Attempting to resubscribe to ${channelName}`);
      this.scheduleReconnect();
    }, 5000);
  }

  /**
   * Compress data for transmission
   */
  private compressData(data: any): any {
    if (!this.compressionEnabled) return data;
    
    // Simple compression: remove null/undefined values
    const compressed = JSON.parse(JSON.stringify(data, (key, value) => 
      value === null || value === undefined ? undefined : value
    ));
    
    return compressed;
  }

  /**
   * Decompress received data
   */
  private decompressData(data: any): any {
    // In this simple implementation, no decompression needed
    return data;
  }

  /**
   * Update sync status
   */
  private updateSyncStatus(updates: Partial<SyncStatus>): void {
    this.syncStatus = { ...this.syncStatus, ...updates };
    this.emit('status-change', this.syncStatus);
  }

  /**
   * Setup default conflict resolution strategies
   */
  private setupDefaultConflictStrategies(): void {
    // Sessions - last write wins
    this.conflictStrategies.set('sessions', {
      strategy: 'last-write-wins'
    });

    // Messages - merge strategy
    this.conflictStrategies.set('ai_messages', {
      strategy: 'merge'
    });

    // Settings - manual resolution with custom logic
    this.conflictStrategies.set('settings', {
      strategy: 'manual',
      resolver: (local, remote) => {
        // Keep local preferences but remote system settings
        return {
          ...remote,
          preferences: local.preferences
        };
      }
    });
  }

  /**
   * Get or create device ID
   */
  private getOrCreateDeviceId(): string {
    let deviceId = this.store.get('deviceId') as string | undefined;
    
    if (!deviceId) {
      deviceId = `device-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
      this.store.set('deviceId', deviceId);
    }
    
    return deviceId;
  }

  /**
   * Generate unique sync ID
   */
  private generateSyncId(): string {
    return `sync-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Save offline queue to storage
   */
  private saveOfflineQueue(): void {
    this.store.set('offlineQueue', this.offlineQueue);
  }

  /**
   * Load offline queue from storage
   */
  private loadOfflineQueue(): void {
    const saved = this.store.get('offlineQueue') as OfflineQueueItem[] | undefined;
    if (saved) {
      this.offlineQueue = saved;
      this.updateSyncStatus({ pendingChanges: this.offlineQueue.length });
    }
  }

  /**
   * Get current sync status
   */
  getSyncStatus(): SyncStatus {
    return { ...this.syncStatus };
  }

  /**
   * Set conflict resolution strategy for a table
   */
  setConflictStrategy(table: string, strategy: ConflictResolution): void {
    this.conflictStrategies.set(table, strategy);
  }

  /**
   * Clear all offline data
   */
  clearOfflineQueue(): void {
    this.offlineQueue = [];
    this.saveOfflineQueue();
    this.updateSyncStatus({ pendingChanges: 0 });
  }

  /**
   * Disconnect and cleanup
   */
  async disconnect(): Promise<void> {
    // Unsubscribe from all channels
    for (const [name, channel] of this.channels) {
      await this.supabase?.removeChannel(channel);
    }
    this.channels.clear();

    // Clear reconnect timer
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    // Disconnect realtime client
    if (this.realtimeClient) {
      this.realtimeClient.disconnect();
    }

    this.updateSyncStatus({ connected: false });
    console.log('[RealtimeSync] Service disconnected');
  }
}

// Create singleton instance
const realtimeSyncService = new RealtimeSyncService();

export default realtimeSyncService;
module.exports = realtimeSyncService;