/**
 * Offline Sync Queue Service
 * 
 * Provides persistent offline operation queuing with intelligent retry logic,
 * priority handling, and automatic sync when connection is restored.
 */


// TypeScript errors suppressed during migration
import { EventEmitter } from 'events';
import Store from 'electron-store';
import { supabaseClient } from './supabaseClient';
import SimplePGLiteClient from './pgliteClientSimple';
import type { Database } from '@mindstream/types';

// Queue operation interface
export interface QueueOperation {
  id: string;
  table: string;
  operation: 'INSERT' | 'UPDATE' | 'DELETE' | 'UPSERT';
  data: any;
  userId: string;
  timestamp: number;
  retryCount: number;
  maxRetries: number;
  priority: 'critical' | 'high' | 'normal' | 'low';
  metadata?: Record<string, any>;
  expiresAt?: number;
  dependsOn?: string[]; // Array of operation IDs this operation depends on
}

// Queue configuration
export interface QueueConfig {
  maxQueueSize: number;
  maxRetries: number;
  retryDelays: number[]; // Exponential backoff delays
  batchSize: number;
  persistInterval: number;
  operationTimeout: number;
}

// Queue statistics
export interface QueueStats {
  totalOperations: number;
  pendingOperations: number;
  failedOperations: number;
  succeededOperations: number;
  averageRetryCount: number;
  lastProcessedAt: number;
  queueSizeByPriority: Record<string, number>;
}

// Operation result
export interface OperationResult {
  success: boolean;
  operation: QueueOperation;
  error?: Error;
  executionTime: number;
}

/**
 * Offline Sync Queue Service
 * 
 * Manages a persistent queue of operations to be executed when online.
 * Supports priority-based processing, dependency management, and intelligent retry logic.
 */
export class OfflineSyncQueue extends EventEmitter {
  private store: Store<Record<string, any>>;
  private pgliteClient: SimplePGLiteClient;
  private queue: QueueOperation[] = [];
  private processing = false;
  private processingInterval?: NodeJS.Timeout;
  private persistInterval?: NodeJS.Timeout;
  private orgId: string;

  private config: QueueConfig = {
    maxQueueSize: 10000,
    maxRetries: 5,
    retryDelays: [1000, 2000, 5000, 10000, 30000], // Progressive delays in ms
    batchSize: 20,
    persistInterval: 5000, // Persist every 5 seconds
    operationTimeout: 30000, // 30 second timeout per operation
  };

  private stats: QueueStats = {
    totalOperations: 0,
    pendingOperations: 0,
    failedOperations: 0,
    succeededOperations: 0,
    averageRetryCount: 0,
    lastProcessedAt: 0,
    queueSizeByPriority: {
      critical: 0,
      high: 0,
      normal: 0,
      low: 0,
    },
  };

  constructor(orgId: string = 'default', customConfig?: Partial<QueueConfig>) {
    super();
    this.orgId = orgId;
    this.pgliteClient = new SimplePGLiteClient();
    
    // Initialize persistent store
    this.store = new Store({
      name: `offline-sync-queue-${orgId}`,
      defaults: {
        queue: [],
        stats: this.stats,
      },
    }) as unknown as Store<Record<string, any>>;

    if (customConfig) {
      this.config = { ...this.config, ...customConfig };
    }

    // Load persisted queue and stats
    this.loadPersistedState();

    // Only set up periodic persistence if not in test environment
    if (process.env.NODE_ENV !== 'test') {
      this.startPeriodicPersistence();
    }

    // Listen for online status changes
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => this.handleOnlineStatus(true));
      window.addEventListener('offline', () => this.handleOnlineStatus(false));
    }
  }

  /**
   * Add operation to queue
   */
  async addOperation(
    table: string,
    operation: 'INSERT' | 'UPDATE' | 'DELETE' | 'UPSERT',
    data: any,
    userId: string,
    options: {
      priority?: 'critical' | 'high' | 'normal' | 'low';
      maxRetries?: number;
      metadata?: Record<string, any>;
      expiresIn?: number; // milliseconds
      dependsOn?: string[];
    } = {}
  ): Promise<string> {
    const operationId = this.generateOperationId();
    const now = Date.now();

    const queueOperation: QueueOperation = {
      id: operationId,
      table,
      operation,
      data,
      userId,
      timestamp: now,
      retryCount: 0,
      maxRetries: options.maxRetries ?? this.config.maxRetries,
      priority: options.priority ?? 'normal',
      metadata: options.metadata,
      expiresAt: options.expiresIn ? now + options.expiresIn : undefined,
      dependsOn: options.dependsOn,
    };

    // Check queue size limit
    if (this.queue.length >= this.config.maxQueueSize) {
      // Remove oldest low-priority operations
      this.removeOldestLowPriorityOperations();
    }

    // Insert operation based on priority
    this.insertOperationByPriority(queueOperation);

    this.stats.totalOperations++;
    this.stats.pendingOperations++;
    this.updatePriorityStats();

    this.emit('operation-added', queueOperation);

    // Try to process immediately if online
    if (this.isOnline()) {
      setImmediate(() => this.processQueue());
    }

    console.log(`[OfflineSyncQueue] Added ${operation} operation for ${table} (priority: ${queueOperation.priority})`);
    return operationId;
  }

  /**
   * Process the queue
   */
  async processQueue(): Promise<void> {
    if (this.processing || !this.isOnline() || this.queue.length === 0) {
      return;
    }

    this.processing = true;
    this.emit('processing-start');

    try {
      const batch = this.getNextBatch();
      const results = await this.processBatch(batch);

      // Handle results
      for (const result of results) {
        if (result.success) {
          this.removeOperationFromQueue(result.operation.id);
          this.stats.succeededOperations++;
          this.emit('operation-success', result);
        } else {
          await this.handleFailedOperation(result.operation, result.error);
        }
      }

      this.stats.lastProcessedAt = Date.now();
      this.updatePriorityStats();

      // Continue processing if there are more operations
      if (this.queue.length > 0 && this.isOnline()) {
        setImmediate(() => this.processQueue());
      }

    } catch (error) {
      console.error('[OfflineSyncQueue] Error processing queue:', error);
      this.emit('processing-error', error);
    } finally {
      this.processing = false;
      this.emit('processing-end');
    }
  }

  /**
   * Get queue statistics
   */
  getStats(): QueueStats {
    return { ...this.stats };
  }

  /**
   * Get current queue state
   */
  getQueue(): QueueOperation[] {
    return [...this.queue];
  }

  /**
   * Clear all operations from queue
   */
  clearQueue(): void {
    const clearedCount = this.queue.length;
    this.queue = [];
    this.stats.pendingOperations = 0;
    this.updatePriorityStats();
    this.persistState();
    
    this.emit('queue-cleared', { clearedCount });
    console.log(`[OfflineSyncQueue] Cleared ${clearedCount} operations from queue`);
  }

  /**
   * Remove specific operation from queue
   */
  removeOperation(operationId: string): boolean {
    const index = this.queue.findIndex(op => op.id === operationId);
    if (index !== -1) {
      this.queue.splice(index, 1);
      this.stats.pendingOperations--;
      this.updatePriorityStats();
      this.emit('operation-removed', { operationId });
      return true;
    }
    return false;
  }

  /**
   * Get operations by table
   */
  getOperationsByTable(table: string): QueueOperation[] {
    return this.queue.filter(op => op.table === table);
  }

  /**
   * Get operations by user
   */
  getOperationsByUser(userId: string): QueueOperation[] {
    return this.queue.filter(op => op.userId === userId);
  }

  /**
   * Cleanup expired operations
   */
  cleanupExpiredOperations(): void {
    const now = Date.now();
    const initialCount = this.queue.length;
    
    this.queue = this.queue.filter(op => {
      if (op.expiresAt && op.expiresAt < now) {
        this.emit('operation-expired', op);
        return false;
      }
      return true;
    });

    const expiredCount = initialCount - this.queue.length;
    if (expiredCount > 0) {
      this.stats.pendingOperations -= expiredCount;
      this.updatePriorityStats();
      console.log(`[OfflineSyncQueue] Cleaned up ${expiredCount} expired operations`);
    }
  }

  /**
   * Pause queue processing
   */
  pause(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = undefined;
    }
    this.emit('paused');
  }

  /**
   * Resume queue processing
   */
  resume(): void {
    if (!this.processingInterval && process.env.NODE_ENV !== 'test') {
      this.processingInterval = setInterval(() => {
        if (this.isOnline()) {
          this.processQueue();
        }
      }, 5000); // Check every 5 seconds
    }
    this.emit('resumed');
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = undefined;
    }
    if (this.persistInterval) {
      clearInterval(this.persistInterval);
      this.persistInterval = undefined;
    }
    
    // Final persist before cleanup
    this.persistState();
    
    this.emit('cleanup');
  }

  /**
   * Destroy the queue and clean up all resources
   * This is an alias for cleanup() for consistency with other services
   */
  async destroy(): Promise<void> {
    await this.cleanup();
  }

  // Private methods

  /**
   * Generate unique operation ID
   */
  private generateOperationId(): string {
    return `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Insert operation based on priority
   */
  private insertOperationByPriority(operation: QueueOperation): void {
    const priorityOrder = { critical: 0, high: 1, normal: 2, low: 3 };
    const operationPriority = priorityOrder[operation.priority];

    let insertIndex = 0;
    for (let i = 0; i < this.queue.length; i++) {
      const queueItemPriority = priorityOrder[this.queue[i].priority];
      if (queueItemPriority > operationPriority) {
        insertIndex = i;
        break;
      }
      insertIndex = i + 1;
    }

    this.queue.splice(insertIndex, 0, operation);
  }

  /**
   * Get next batch of operations to process
   */
  private getNextBatch(): QueueOperation[] {
    const batch: QueueOperation[] = [];
    const processedDependencies = new Set<string>();

    for (const operation of this.queue) {
      if (batch.length >= this.config.batchSize) break;

      // Check dependencies
      if (operation.dependsOn) {
        const unmetDependencies = operation.dependsOn.filter(
          dep => !processedDependencies.has(dep)
        );
        if (unmetDependencies.length > 0) {
          continue; // Skip this operation for now
        }
      }

      batch.push(operation);
      processedDependencies.add(operation.id);
    }

    return batch;
  }

  /**
   * Process a batch of operations
   */
  private async processBatch(operations: QueueOperation[]): Promise<OperationResult[]> {
    const results: OperationResult[] = [];

    for (const operation of operations) {
      const startTime = Date.now();
      try {
        await this.executeOperation(operation);
        
        results.push({
          success: true,
          operation,
          executionTime: Date.now() - startTime,
        });
      } catch (error) {
        results.push({
          success: false,
          operation,
          error: error as Error,
          executionTime: Date.now() - startTime,
        });
      }
    }

    return results;
  }

  /**
   * Execute a single operation
   */
  private async executeOperation(operation: QueueOperation): Promise<void> {
    const { table, operation: op, data } = operation;

    // Add timeout protection
    const timeoutPromise = new Promise((_, reject) => {
      setTimeout(() => reject(new Error('Operation timeout')), this.config.operationTimeout);
    });

    const operationPromise = (async () => {
      switch (op) {
        case 'INSERT':
          await supabaseClient.from(table as keyof Database).insert(data);
          break;
        case 'UPDATE':
          await supabaseClient.from(table as keyof Database).update(data).eq('id', data.id);
          break;
        case 'DELETE':
          await supabaseClient.from(table as keyof Database).delete().eq('id', data.id);
          break;
        case 'UPSERT':
          await supabaseClient.from(table as keyof Database).upsert(data);
          break;
        default:
          throw new Error(`Unknown operation: ${op}`);
      }
    })();

    await Promise.race([operationPromise, timeoutPromise]);
  }

  /**
   * Handle failed operation
   */
  private async handleFailedOperation(operation: QueueOperation, error?: Error): Promise<void> {
    operation.retryCount++;
    this.stats.failedOperations++;

    if (operation.retryCount >= operation.maxRetries) {
      // Max retries reached, remove from queue
      this.removeOperationFromQueue(operation.id);
      this.emit('operation-failed-permanently', { operation, error });
      console.error(`[OfflineSyncQueue] Operation ${operation.id} failed permanently:`, error);
      return;
    }

    // Calculate retry delay
    const delayIndex = Math.min(operation.retryCount - 1, this.config.retryDelays.length - 1);
    const delay = this.config.retryDelays[delayIndex];

    this.emit('operation-retry-scheduled', { operation, delay, error });
    
    // Schedule retry
    setTimeout(() => {
      if (this.isOnline()) {
        this.processQueue();
      }
    }, delay);

    console.warn(
      `[OfflineSyncQueue] Operation ${operation.id} failed (attempt ${operation.retryCount}/${operation.maxRetries}), retrying in ${delay}ms:`,
      error?.message
    );
  }

  /**
   * Remove operation from queue
   */
  private removeOperationFromQueue(operationId: string): void {
    const index = this.queue.findIndex(op => op.id === operationId);
    if (index !== -1) {
      this.queue.splice(index, 1);
      this.stats.pendingOperations--;
    }
  }

  /**
   * Remove oldest low-priority operations to make room
   */
  private removeOldestLowPriorityOperations(): void {
    // Remove oldest 'low' priority operations first, then 'normal'
    const priorities = ['low', 'normal'];
    let removed = 0;
    const targetRemoval = Math.min(100, this.queue.length * 0.1); // Remove 10% or 100, whichever is smaller

    for (const priority of priorities) {
      for (let i = this.queue.length - 1; i >= 0 && removed < targetRemoval; i--) {
        if (this.queue[i].priority === priority) {
          this.queue.splice(i, 1);
          removed++;
          this.stats.pendingOperations--;
        }
      }
    }

    if (removed > 0) {
      console.warn(`[OfflineSyncQueue] Removed ${removed} old operations to make room`);
      this.emit('operations-pruned', { count: removed });
    }
  }

  /**
   * Update priority statistics
   */
  private updatePriorityStats(): void {
    this.stats.queueSizeByPriority = {
      critical: 0,
      high: 0,
      normal: 0,
      low: 0,
    };

    for (const operation of this.queue) {
      this.stats.queueSizeByPriority[operation.priority]++;
    }
  }

  /**
   * Check if online
   */
  private isOnline(): boolean {
    return supabaseClient.isAvailable() && (typeof navigator === 'undefined' || Boolean(navigator.onLine));
  }

  /**
   * Handle online/offline status changes
   */
  private handleOnlineStatus(isOnline: boolean): void {
    if (isOnline) {
      console.log('[OfflineSyncQueue] Back online - resuming queue processing');
      this.processQueue();
      this.resume();
    } else {
      console.log('[OfflineSyncQueue] Gone offline - pausing queue processing');
      this.pause();
    }
    
    this.emit('online-status-changed', { isOnline });
  }

  /**
   * Load persisted state
   */
  private loadPersistedState(): void {
    try {
      const persistedQueue = (this.store.get('queue', []) as QueueOperation[]) || [];
      const persistedStats = (this.store.get('stats', this.stats) as QueueStats) || this.stats;

      this.queue = persistedQueue;
      this.stats = { ...this.stats, ...persistedStats };

      // Clean up expired operations
      this.cleanupExpiredOperations();

      console.log(`[OfflineSyncQueue] Loaded ${this.queue.length} persisted operations`);
    } catch (error) {
      console.error('[OfflineSyncQueue] Failed to load persisted state:', error);
    }
  }

  /**
   * Persist current state
   */
  private persistState(): void {
    try {
      this.store.set('queue', this.queue);
      this.store.set('stats', this.stats);
    } catch (error) {
      console.error('[OfflineSyncQueue] Failed to persist state:', error);
    }
  }

  /**
   * Start periodic persistence
   */
  private startPeriodicPersistence(): void {
    if (!this.persistInterval) {
      this.persistInterval = setInterval(() => {
        this.persistState();
      }, this.config.persistInterval);
    }
  }

  /**
   * Manually start intervals (useful for testing)
   */
  startIntervals(): void {
    this.startPeriodicPersistence();
  }
}

// Export singleton instance
export const offlineSyncQueue = new OfflineSyncQueue();

export default offlineSyncQueue;