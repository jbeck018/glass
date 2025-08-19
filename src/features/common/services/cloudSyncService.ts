/**
 * Cloud Sync Service - Real-time bidirectional sync between PGLite and Supabase
 * 
 * Provides seamless synchronization between local PGLite database and Supabase cloud,
 * with conflict resolution, offline support, and real-time updates.
 */

// Global declarations for Electron main process

// Global declarations for Electron main process
declare global {
  interface Global {
    window?: typeof globalThis;
  }
}

import { EventEmitter } from 'events';
import { supabaseClient } from './supabaseClient';
import SimplePGLiteClient from './pgliteClientSimple';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';
import type {
  Session,
  User,
  Transcript,
  AIMessage,
  Summary,
  Team,
  TeamMember,
  CollaborationSession,
  Database,
} from '@mindstream/types';

// Sync configuration interface
export interface SyncConfig {
  enabledTables: (keyof Database)[];
  batchSize: number;
  syncInterval: number;
  conflictResolution: 'local-wins' | 'remote-wins' | 'last-modified-wins' | 'merge';
  maxRetries: number;
  retryDelay: number;
  offlineQueueSize: number;
}

// Sync state interface
export interface SyncState {
  lastSyncTime: number;
  isOnline: boolean;
  isSyncing: boolean;
  pendingOperations: number;
  lastError?: string;
  syncedTables: Record<string, number>;
}

// Sync operation interface
export interface SyncOperation {
  id: string;
  table: keyof Database;
  operation: 'INSERT' | 'UPDATE' | 'DELETE';
  data: any;
  timestamp: number;
  userId: string;
  retryCount: number;
  priority: 'high' | 'normal' | 'low';
}

// Conflict resolution result interface
export interface ConflictResolution {
  action: 'use-local' | 'use-remote' | 'merge' | 'skip';
  data?: any;
  reason: string;
}

// Sync stats interface
export interface SyncStats {
  totalOperations: number;
  successfulOperations: number;
  failedOperations: number;
  conflictsResolved: number;
  lastSyncDuration: number;
  averageSyncTime: number;
}

/**
 * Cloud Sync Service
 * 
 * Manages bidirectional synchronization between PGLite (local) and Supabase (cloud)
 * with automatic conflict resolution and offline support.
 */
export class CloudSyncService extends EventEmitter {
  private pgliteClient: SimplePGLiteClient;
  private orgId: string;
  private syncQueue: SyncOperation[] = [];
  private realtimeSubscriptions: Map<string, any> = new Map();
  private isInitialized = false;
  private syncInterval?: NodeJS.Timeout;
  private onlineStatus = true;
  private syncStats: SyncStats = {
    totalOperations: 0,
    successfulOperations: 0,
    failedOperations: 0,
    conflictsResolved: 0,
    lastSyncDuration: 0,
    averageSyncTime: 0,
  };

  private config: SyncConfig = {
    enabledTables: [
      'sessions',
      'transcripts',
      'ai_messages',
      'summaries',
      'users',
      'teams',
      'team_members',
      'collaboration_sessions',
    ],
    batchSize: 50,
    syncInterval: 30000, // 30 seconds
    conflictResolution: 'last-modified-wins',
    maxRetries: 3,
    retryDelay: 5000,
    offlineQueueSize: 1000,
  };

  constructor(orgId: string = 'default', customConfig?: Partial<SyncConfig>) {
    super();
    this.pgliteClient = new SimplePGLiteClient();
    this.orgId = orgId;
    
    if (customConfig) {
      this.config = { ...this.config, ...customConfig };
    }

    // Listen for online/offline status changes
    // Note: In Electron main process, we handle this differently via net module
    if (typeof window !== 'undefined' && (window as any).addEventListener) {
      (window as any).addEventListener('online', () => this.handleOnlineStatusChange(true));
      (window as any).addEventListener('offline', () => this.handleOnlineStatusChange(false));
    }
  }

  /**
   * Initialize the sync service
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) {
      console.log('[CloudSyncService] Already initialized');
      return;
    }

    try {
      // Initialize Supabase client
      await supabaseClient.initialize();
      
      if (!supabaseClient.isAvailable()) {
        console.warn('[CloudSyncService] Supabase not available - running in offline mode');
        this.onlineStatus = false;
        this.emit('status-change', { isOnline: false, reason: 'supabase-unavailable' });
        return;
      }

      // Set up real-time subscriptions for each enabled table
      await this.setupRealtimeSubscriptions();

      // Start periodic sync
      this.startPeriodicSync();

      // Process any queued operations
      await this.processOfflineQueue();

      this.isInitialized = true;
      this.emit('initialized');
      
      console.log('[CloudSyncService] Initialized successfully');
    } catch (error) {
      console.error('[CloudSyncService] Initialization failed:', error);
      this.emit('error', { type: 'initialization', error });
      throw error;
    }
  }

  /**
   * Sync all data from PGLite to Supabase
   */
  async syncToCloud(userId: string): Promise<void> {
    if (!this.onlineStatus || !supabaseClient.isAvailable()) {
      console.warn('[CloudSyncService] Cannot sync to cloud - offline or Supabase unavailable');
      return;
    }

    const startTime = Date.now();
    this.emit('sync-start', { direction: 'to-cloud', userId });

    try {
      for (const table of this.config.enabledTables) {
        await this.syncTableToCloud(table, userId);
      }

      const duration = Date.now() - startTime;
      this.updateSyncStats(duration, true);
      this.emit('sync-complete', { direction: 'to-cloud', duration, userId });
      
    } catch (error) {
      const duration = Date.now() - startTime;
      this.updateSyncStats(duration, false);
      this.emit('sync-error', { direction: 'to-cloud', error, userId });
      throw error;
    }
  }

  /**
   * Sync all data from Supabase to PGLite
   */
  async syncFromCloud(userId: string): Promise<void> {
    if (!this.onlineStatus || !supabaseClient.isAvailable()) {
      console.warn('[CloudSyncService] Cannot sync from cloud - offline or Supabase unavailable');
      return;
    }

    const startTime = Date.now();
    this.emit('sync-start', { direction: 'from-cloud', userId });

    try {
      for (const table of this.config.enabledTables) {
        await this.syncTableFromCloud(table, userId);
      }

      const duration = Date.now() - startTime;
      this.updateSyncStats(duration, true);
      this.emit('sync-complete', { direction: 'from-cloud', duration, userId });
      
    } catch (error) {
      const duration = Date.now() - startTime;
      this.updateSyncStats(duration, false);
      this.emit('sync-error', { direction: 'from-cloud', error, userId });
      throw error;
    }
  }

  /**
   * Perform bidirectional sync
   */
  async bidirectionalSync(userId: string): Promise<void> {
    if (!this.onlineStatus || !supabaseClient.isAvailable()) {
      console.warn('[CloudSyncService] Cannot perform bidirectional sync - offline');
      return;
    }

    const startTime = Date.now();
    this.emit('sync-start', { direction: 'bidirectional', userId });

    try {
      // First, sync changes from cloud to local
      await this.syncFromCloud(userId);
      
      // Then, sync local changes to cloud
      await this.syncToCloud(userId);

      const duration = Date.now() - startTime;
      this.updateSyncStats(duration, true);
      this.emit('sync-complete', { direction: 'bidirectional', duration, userId });
      
    } catch (error) {
      const duration = Date.now() - startTime;
      this.updateSyncStats(duration, false);
      this.emit('sync-error', { direction: 'bidirectional', error, userId });
      throw error;
    }
  }

  /**
   * Queue an operation for offline sync
   */
  async queueOperation(
    table: keyof Database,
    operation: 'INSERT' | 'UPDATE' | 'DELETE',
    data: any,
    userId: string,
    priority: 'high' | 'normal' | 'low' = 'normal'
  ): Promise<void> {
    const syncOp: SyncOperation = {
      id: `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      table,
      operation,
      data,
      timestamp: Date.now(),
      userId,
      retryCount: 0,
      priority,
    };

    // Add to queue based on priority
    if (priority === 'high') {
      this.syncQueue.unshift(syncOp);
    } else {
      this.syncQueue.push(syncOp);
    }

    // Limit queue size
    if (this.syncQueue.length > this.config.offlineQueueSize) {
      this.syncQueue = this.syncQueue.slice(-this.config.offlineQueueSize);
    }

    this.emit('operation-queued', syncOp);

    // Try to process immediately if online
    if (this.onlineStatus) {
      await this.processOfflineQueue();
    }
  }

  /**
   * Get current sync state
   */
  getSyncState(): SyncState {
    return {
      lastSyncTime: this.getLastSyncTime(),
      isOnline: this.onlineStatus,
      isSyncing: this.isSyncing(),
      pendingOperations: this.syncQueue.length,
      lastError: this.getLastError(),
      syncedTables: this.getSyncedTableCounts(),
    };
  }

  /**
   * Get sync statistics
   */
  getSyncStats(): SyncStats {
    return { ...this.syncStats };
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    // Unsubscribe from all real-time subscriptions
    for (const [table, subscription] of this.realtimeSubscriptions) {
      try {
        subscription.unsubscribe();
      } catch (error) {
        console.warn(`[CloudSyncService] Error unsubscribing from ${table}:`, error);
      }
    }
    this.realtimeSubscriptions.clear();

    this.isInitialized = false;
    this.emit('cleanup');
  }

  // Private methods

  /**
   * Set up real-time subscriptions for enabled tables
   */
  private async setupRealtimeSubscriptions(): Promise<void> {
    for (const table of this.config.enabledTables) {
      try {
        const subscription = supabaseClient.subscribe({
          table,
          event: '*',
          callback: (payload) => this.handleRealtimeChange(table, payload),
        });

        this.realtimeSubscriptions.set(table, subscription);
        console.log(`[CloudSyncService] Set up real-time subscription for ${table}`);
      } catch (error) {
        console.warn(`[CloudSyncService] Failed to subscribe to ${table}:`, error);
      }
    }
  }

  /**
   * Handle real-time changes from Supabase
   */
  private async handleRealtimeChange(
    table: keyof Database,
    payload: RealtimePostgresChangesPayload<any>
  ): Promise<void> {
    try {
      const { eventType, new: newRecord, old: oldRecord } = payload;
      
      console.log(`[CloudSyncService] Real-time change in ${table}:`, eventType);

      switch (eventType) {
        case 'INSERT':
          await this.applyInsertToLocal(table, newRecord);
          break;
        case 'UPDATE':
          await this.applyUpdateToLocal(table, newRecord, oldRecord);
          break;
        case 'DELETE':
          await this.applyDeleteToLocal(table, oldRecord);
          break;
      }

      this.emit('realtime-change', { table, eventType, data: newRecord || oldRecord });
    } catch (error) {
      console.error(`[CloudSyncService] Error handling real-time change for ${table}:`, error);
      this.emit('error', { type: 'realtime', table, error });
    }
  }

  /**
   * Apply INSERT operation to local PGLite database
   */
  private async applyInsertToLocal(table: keyof Database, data: any): Promise<void> {
    const columns = Object.keys(data);
    const values = Object.values(data);
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    
    const sql = `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders}) ON CONFLICT DO NOTHING`;
    
    await this.pgliteClient.runQuery(this.orgId, sql, values);
    console.log(`[CloudSyncService] Applied INSERT to local ${table}`);
  }

  /**
   * Apply UPDATE operation to local PGLite database
   */
  private async applyUpdateToLocal(table: keyof Database, newData: any, oldData: any): Promise<void> {
    // Check for conflicts
    const conflict = await this.detectConflict(table, newData, oldData);
    if (conflict) {
      const resolution = await this.resolveConflict(table, newData, oldData, conflict);
      if (resolution.action === 'skip') {
        console.log(`[CloudSyncService] Skipped conflicting update for ${table}`);
        return;
      }
      if (resolution.data) {
        newData = resolution.data;
      }
    }

    const columns = Object.keys(newData).filter(key => key !== 'id');
    const setClause = columns.map((col, i) => `${col} = $${i + 2}`).join(', ');
    const values = [newData.id, ...columns.map(col => newData[col])];
    
    const sql = `UPDATE ${table} SET ${setClause} WHERE id = $1`;
    
    await this.pgliteClient.runQuery(this.orgId, sql, values);
    console.log(`[CloudSyncService] Applied UPDATE to local ${table}`);
  }

  /**
   * Apply DELETE operation to local PGLite database
   */
  private async applyDeleteToLocal(table: keyof Database, data: any): Promise<void> {
    const sql = `DELETE FROM ${table} WHERE id = $1`;
    await this.pgliteClient.runQuery(this.orgId, sql, [data.id]);
    console.log(`[CloudSyncService] Applied DELETE to local ${table}`);
  }

  /**
   * Sync a table from PGLite to Supabase
   */
  private async syncTableToCloud(table: keyof Database, userId: string): Promise<void> {
    const batchSize = this.config.batchSize;
    let offset = 0;
    let hasMore = true;

    while (hasMore) {
      const result = await this.pgliteClient.runQuery(
        this.orgId,
        `SELECT * FROM ${table} WHERE uid = $1 OR user_id = $1 ORDER BY updated_at DESC LIMIT $2 OFFSET $3`,
        [userId, batchSize, offset]
      );

      const records = result.rows || [];
      hasMore = records.length === batchSize;
      offset += batchSize;

      if (records.length === 0) break;

      // Process records in batches
      for (const record of records) {
        try {
          await this.syncRecordToCloud(table, record);
        } catch (error) {
          console.error(`[CloudSyncService] Failed to sync record to cloud:`, error);
          this.syncStats.failedOperations++;
        }
      }

      this.syncStats.successfulOperations += records.length;
    }
  }

  /**
   * Sync a single record from PGLite to Supabase
   */
  private async syncRecordToCloud(table: keyof Database, record: any): Promise<void> {
    const { data, error } = await supabaseClient.from(table).upsert(record);
    
    if (error) {
      throw new Error(`Failed to upsert to ${table}: ${error.message}`);
    }
  }

  /**
   * Sync a table from Supabase to PGLite
   */
  private async syncTableFromCloud(table: keyof Database, userId: string): Promise<void> {
    const batchSize = this.config.batchSize;
    let offset = 0;
    let hasMore = true;

    while (hasMore) {
      const { data: records, error } = await supabaseClient
        .from(table)
        .select('*')
        .or(`uid.eq.${userId},user_id.eq.${userId}`)
        .order('updated_at', { ascending: false })
        .range(offset, offset + batchSize - 1);

      if (error) {
        throw new Error(`Failed to fetch from ${table}: ${error.message}`);
      }

      hasMore = records && records.length === batchSize;
      offset += batchSize;

      if (!records || records.length === 0) break;

      // Process records in batches
      for (const record of records) {
        try {
          await this.syncRecordToLocal(table, record);
        } catch (error) {
          console.error(`[CloudSyncService] Failed to sync record to local:`, error);
          this.syncStats.failedOperations++;
        }
      }

      this.syncStats.successfulOperations += records.length;
    }
  }

  /**
   * Sync a single record from Supabase to PGLite
   */
  private async syncRecordToLocal(table: keyof Database, record: any): Promise<void> {
    const columns = Object.keys(record);
    const values = Object.values(record);
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ');
    const updateClause = columns.map((col, i) => `${col} = EXCLUDED.${col}`).join(', ');
    
    const sql = `
      INSERT INTO ${table} (${columns.join(', ')}) 
      VALUES (${placeholders})
      ON CONFLICT (id) DO UPDATE SET ${updateClause}
    `;
    
    await this.pgliteClient.runQuery(this.orgId, sql, values);
  }

  /**
   * Detect conflicts between local and remote data
   */
  private async detectConflict(table: keyof Database, remoteData: any, localData: any): Promise<any> {
    // Get current local data
    const result = await this.pgliteClient.runQuery(
      this.orgId,
      `SELECT * FROM ${table} WHERE id = $1`,
      [remoteData.id]
    );

    const currentLocal = result.rows?.[0];
    if (!currentLocal) return null;

    // Check if local data has been modified since the remote change
    const localTimestamp = new Date((currentLocal as any).updated_at || (currentLocal as any).created_at).getTime();
    const remoteTimestamp = new Date(remoteData.updated_at || remoteData.created_at).getTime();
    
    // If local is newer, we have a conflict
    if (localTimestamp > remoteTimestamp) {
      return {
        local: currentLocal,
        remote: remoteData,
        localTimestamp,
        remoteTimestamp,
      };
    }

    return null;
  }

  /**
   * Resolve conflicts based on configured strategy
   */
  private async resolveConflict(
    table: keyof Database,
    remoteData: any,
    localData: any,
    conflict: any
  ): Promise<ConflictResolution> {
    this.syncStats.conflictsResolved++;

    switch (this.config.conflictResolution) {
      case 'local-wins':
        return { action: 'skip', reason: 'Local data takes precedence' };
      
      case 'remote-wins':
        return { action: 'use-remote', data: remoteData, reason: 'Remote data takes precedence' };
      
      case 'last-modified-wins':
        if (conflict.localTimestamp > conflict.remoteTimestamp) {
          return { action: 'skip', reason: 'Local data is newer' };
        } else {
          return { action: 'use-remote', data: remoteData, reason: 'Remote data is newer' };
        }
      
      case 'merge':
        const mergedData = this.mergeData(conflict.local, remoteData);
        return { action: 'merge', data: mergedData, reason: 'Data merged' };
      
      default:
        return { action: 'skip', reason: 'Unknown conflict resolution strategy' };
    }
  }

  /**
   * Merge conflicting data
   */
  private mergeData(localData: any, remoteData: any): any {
    // Simple merge strategy - remote data takes precedence for most fields
    // but preserve local timestamps if they're newer
    const merged = { ...localData, ...remoteData };
    
    const localTimestamp = new Date(localData.updated_at || localData.created_at).getTime();
    const remoteTimestamp = new Date(remoteData.updated_at || remoteData.created_at).getTime();
    
    if (localTimestamp > remoteTimestamp) {
      merged.updated_at = localData.updated_at;
    }
    
    return merged;
  }

  /**
   * Process offline queue
   */
  private async processOfflineQueue(): Promise<void> {
    if (!this.onlineStatus || this.syncQueue.length === 0) {
      return;
    }

    console.log(`[CloudSyncService] Processing ${this.syncQueue.length} queued operations`);

    const operations = [...this.syncQueue];
    this.syncQueue = [];

    for (const operation of operations) {
      try {
        await this.executeQueuedOperation(operation);
        this.syncStats.successfulOperations++;
      } catch (error) {
        console.error('[CloudSyncService] Failed to execute queued operation:', error);
        
        operation.retryCount++;
        if (operation.retryCount < this.config.maxRetries) {
          // Re-queue for retry
          this.syncQueue.push(operation);
        } else {
          this.syncStats.failedOperations++;
          this.emit('operation-failed', { operation, error });
        }
      }
    }
  }

  /**
   * Execute a queued operation
   */
  private async executeQueuedOperation(operation: SyncOperation): Promise<void> {
    const { table, operation: op, data } = operation;
    const tableName = String(table);

    switch (op) {
      case 'INSERT':
        await (supabaseClient as any).from(tableName).insert(data);
        break;
      case 'UPDATE':
        await (supabaseClient as any).from(tableName).update(data).eq('id', data.id);
        break;
      case 'DELETE':
        await (supabaseClient as any).from(tableName).delete().eq('id', data.id);
        break;
    }
  }

  /**
   * Start periodic sync
   */
  private startPeriodicSync(): void {
    if (this.syncInterval) {
      clearInterval(this.syncInterval);
    }

    this.syncInterval = setInterval(async () => {
      if (this.onlineStatus && supabaseClient.getCurrentUserId()) {
        try {
          await this.bidirectionalSync(supabaseClient.getCurrentUserId()!);
        } catch (error) {
          console.error('[CloudSyncService] Periodic sync failed:', error);
        }
      }
    }, this.config.syncInterval);
  }

  /**
   * Handle online/offline status changes
   */
  private handleOnlineStatusChange(isOnline: boolean): void {
    this.onlineStatus = isOnline;
    this.emit('status-change', { isOnline });

    if (isOnline) {
      console.log('[CloudSyncService] Back online - processing queued operations');
      this.processOfflineQueue();
    } else {
      console.log('[CloudSyncService] Gone offline - queuing operations');
    }
  }

  /**
   * Update sync statistics
   */
  private updateSyncStats(duration: number, success: boolean): void {
    this.syncStats.totalOperations++;
    
    if (success) {
      this.syncStats.lastSyncDuration = duration;
      const totalTime = this.syncStats.averageSyncTime * (this.syncStats.totalOperations - 1) + duration;
      this.syncStats.averageSyncTime = totalTime / this.syncStats.totalOperations;
    }
  }

  /**
   * Get last sync time
   */
  private getLastSyncTime(): number {
    // This would be stored in local storage or PGLite
    return Date.now() - this.config.syncInterval;
  }

  /**
   * Check if currently syncing
   */
  private isSyncing(): boolean {
    return this.listeners('sync-start').length > this.listeners('sync-complete').length;
  }

  /**
   * Get last error
   */
  private getLastError(): string | undefined {
    // This would be stored and retrieved from local state
    return undefined;
  }

  /**
   * Get synced table counts
   */
  private getSyncedTableCounts(): Record<string, number> {
    // This would return actual counts from PGLite
    return this.config.enabledTables.reduce((acc, table) => {
      acc[table] = 0; // Would be actual count
      return acc;
    }, {} as Record<string, number>);
  }
}

// Export singleton instance
export const cloudSyncService = new CloudSyncService();

export default cloudSyncService;