/**
 * Offline Queue Manager for MindStream Glass
 * 
 * Manages a persistent queue of sync operations when offline or disconnected.
 * Provides priority-based processing, dependency resolution, and intelligent retry logic.
 */

import { randomUUID } from 'crypto';
import { EventEmitter } from 'events';
import type {
  IOfflineQueueManager,
  OfflineQueueItem,
  OfflineQueueStats,
  SyncEvent,
  SyncPriority,
  SyncError,
  SyncErrorType
} from '../types';
import type { Database } from '@mindstream/types';

/**
 * Queue configuration
 */
interface QueueConfig {
  max_size: number;
  max_age_hours: number;
  batch_size: number;
  batch_timeout: number;
  priority_weights: Record<SyncPriority, number>;
  retry_delays: number[];
  max_retries: number;
  persistence_enabled: boolean;
  storage_path?: string;
}

/**
 * Queue persistence interface
 */
interface QueuePersistence {
  save(items: OfflineQueueItem[]): Promise<void>;
  load(): Promise<OfflineQueueItem[]>;
  clear(): Promise<void>;
}

/**
 * Processing context for queue items
 */
interface ProcessingContext {
  batch_id: string;
  started_at: number;
  items: OfflineQueueItem[];
  resolved_dependencies: Set<string>;
  failed_items: Set<string>;
}

/**
 * Advanced offline queue manager with priority and dependency support
 */
export class OfflineQueueManager extends EventEmitter implements IOfflineQueueManager {
  private config: QueueConfig;
  private queue: OfflineQueueItem[] = [];
  private processing = false;
  private processingTimer: NodeJS.Timeout | null = null;
  private persistence: QueuePersistence | null = null;
  
  // Statistics tracking
  private stats = {
    total_enqueued: 0,
    total_processed: 0,
    total_failed: 0,
    total_retries: 0,
    processing_time_total: 0,
    last_processing_time: 0
  };

  constructor(config: QueueConfig, persistence?: QueuePersistence) {
    super();
    
    this.config = {
      max_size: 10000,
      max_age_hours: 72,
      batch_size: 50,
      batch_timeout: 5000,
      priority_weights: {
        immediate: 1000,
        high: 100,
        normal: 10,
        low: 1,
        background: 0.1
      },
      retry_delays: [1000, 5000, 15000, 30000, 60000], // Exponential backoff
      max_retries: 5,
      persistence_enabled: true,
      ...config
    };

    this.persistence = persistence;
    
    // Load persisted queue on startup
    if (this.persistence && this.config.persistence_enabled) {
      this.loadPersistedQueue();
    }

    // Start periodic cleanup
    setInterval(() => this.cleanupExpiredItems(), 60000); // Every minute
  }

  /**
   * Add item to queue
   */
  async enqueue(item: OfflineQueueItem): Promise<void> {
    try {
      // Check queue size limits
      if (this.queue.length >= this.config.max_size) {
        await this.evictOldestItems();
      }

      // Validate dependencies
      if (item.dependencies) {
        for (const depId of item.dependencies) {
          if (!this.queue.find(q => q.id === depId)) {
            console.warn(`[OfflineQueueManager] Dependency ${depId} not found in queue`);
          }
        }
      }

      // Insert in priority order
      const insertIndex = this.findInsertionIndex(item);
      this.queue.splice(insertIndex, 0, item);
      
      this.stats.total_enqueued++;
      
      console.log(`[OfflineQueueManager] Enqueued item ${item.id} with priority ${item.priority}`);
      
      // Persist if enabled
      if (this.persistence && this.config.persistence_enabled) {
        await this.persistence.save(this.queue);
      }

      this.emit('item_enqueued', item);
      
      // Start processing if not already running
      if (!this.processing) {
        this.scheduleProcessing();
      }

    } catch (error) {
      console.error('[OfflineQueueManager] Failed to enqueue item:', error);
      throw error;
    }
  }

  /**
   * Remove and return next item from queue
   */
  async dequeue(): Promise<OfflineQueueItem | null> {
    if (this.queue.length === 0) {
      return null;
    }

    // Find next processable item (considering dependencies and retry timing)
    const now = Date.now();
    
    for (let i = 0; i < this.queue.length; i++) {
      const item = this.queue[i];
      
      // Check if item is ready for processing (retry timing)
      if (item.retry_after > now) {
        continue;
      }

      // Check dependencies
      if (item.dependencies && !this.areDependenciesResolved(item.dependencies)) {
        continue;
      }

      // Remove from queue
      const dequeuedItem = this.queue.splice(i, 1)[0];
      
      // Persist if enabled
      if (this.persistence && this.config.persistence_enabled) {
        await this.persistence.save(this.queue);
      }

      return dequeuedItem;
    }

    return null; // No processable items
  }

  /**
   * Peek at next item without removing it
   */
  async peek(): Promise<OfflineQueueItem | null> {
    if (this.queue.length === 0) {
      return null;
    }

    const now = Date.now();
    
    for (const item of this.queue) {
      if (item.retry_after <= now && 
          (!item.dependencies || this.areDependenciesResolved(item.dependencies))) {
        return item;
      }
    }

    return null;
  }

  /**
   * Remove specific item from queue
   */
  async remove(id: string): Promise<void> {
    const index = this.queue.findIndex(item => item.id === id);
    if (index !== -1) {
      this.queue.splice(index, 1);
      
      // Persist if enabled
      if (this.persistence && this.config.persistence_enabled) {
        await this.persistence.save(this.queue);
      }

      console.log(`[OfflineQueueManager] Removed item ${id}`);
      this.emit('item_removed', id);
    }
  }

  /**
   * Clear entire queue
   */
  async clear(): Promise<void> {
    this.queue = [];
    this.stats = {
      total_enqueued: 0,
      total_processed: 0,
      total_failed: 0,
      total_retries: 0,
      processing_time_total: 0,
      last_processing_time: 0
    };

    if (this.persistence && this.config.persistence_enabled) {
      await this.persistence.clear();
    }

    console.log('[OfflineQueueManager] Queue cleared');
    this.emit('queue_cleared');
  }

  /**
   * Get current queue size
   */
  async size(): Promise<number> {
    return this.queue.length;
  }

  /**
   * Get queue statistics
   */
  async getStats(): Promise<OfflineQueueStats> {
    const now = Date.now();
    const itemsByPriority: Record<SyncPriority, number> = {
      immediate: 0,
      high: 0,
      normal: 0,
      low: 0,
      background: 0
    };
    
    const itemsByTable: Record<string, number> = {};
    let oldestAge = 0;
    let newestAge = Infinity;
    let totalSize = 0;
    let pendingItems = 0;
    let failedItems = 0;

    for (const item of this.queue) {
      const age = now - item.created_at;
      oldestAge = Math.max(oldestAge, age);
      newestAge = Math.min(newestAge, age);
      
      itemsByPriority[item.priority]++;
      
      const tableName = item.event.table as string;
      itemsByTable[tableName] = (itemsByTable[tableName] || 0) + 1;
      
      totalSize += this.estimateItemSize(item);
      
      if (item.retry_after > now) {
        failedItems++;
      } else {
        pendingItems++;
      }
    }

    return {
      total_items: this.queue.length,
      pending_items: pendingItems,
      failed_items: failedItems,
      size_bytes: totalSize,
      oldest_item_age: oldestAge,
      newest_item_age: newestAge === Infinity ? 0 : newestAge,
      items_by_priority: itemsByPriority,
      items_by_table: itemsByTable
    };
  }

  /**
   * Process queue items in batches
   */
  async process(): Promise<void> {
    if (this.processing) {
      console.log('[OfflineQueueManager] Processing already in progress');
      return;
    }

    this.processing = true;
    const startTime = Date.now();
    
    try {
      console.log(`[OfflineQueueManager] Starting batch processing (${this.queue.length} items)`);
      
      let processedCount = 0;
      let batchCount = 0;
      
      while (this.queue.length > 0) {
        const batch = await this.prepareBatch();
        if (batch.length === 0) {
          break; // No processable items
        }

        batchCount++;
        const batchId = randomUUID();
        
        const context: ProcessingContext = {
          batch_id: batchId,
          started_at: Date.now(),
          items: batch,
          resolved_dependencies: new Set(),
          failed_items: new Set()
        };

        try {
          await this.processBatch(context);
          processedCount += batch.length;
          
        } catch (error) {
          console.error(`[OfflineQueueManager] Batch ${batchId} failed:`, error);
          await this.handleBatchFailure(context, error as Error);
        }

        // Prevent infinite loops
        if (batchCount > 100) {
          console.warn('[OfflineQueueManager] Too many batches, stopping to prevent infinite loop');
          break;
        }
      }

      const processingTime = Date.now() - startTime;
      this.stats.processing_time_total += processingTime;
      this.stats.last_processing_time = processingTime;
      
      console.log(`[OfflineQueueManager] Processing completed: ${processedCount} items in ${processingTime}ms`);
      this.emit('processing_completed', { processed: processedCount, time: processingTime });

    } finally {
      this.processing = false;
    }
  }

  /**
   * Prepare batch of items for processing
   */
  private async prepareBatch(): Promise<OfflineQueueItem[]> {
    const batch: OfflineQueueItem[] = [];
    const now = Date.now();
    
    for (let i = 0; i < Math.min(this.config.batch_size, this.queue.length); i++) {
      const item = await this.dequeue();
      if (!item) {
        break;
      }
      
      batch.push(item);
    }

    return batch;
  }

  /**
   * Process a batch of queue items
   */
  private async processBatch(context: ProcessingContext): Promise<void> {
    console.log(`[OfflineQueueManager] Processing batch ${context.batch_id} with ${context.items.length} items`);
    
    const promises = context.items.map(item => this.processItem(item, context));
    
    // Wait for all items in batch to complete
    const results = await Promise.allSettled(promises);
    
    let successCount = 0;
    let failureCount = 0;
    
    for (let i = 0; i < results.length; i++) {
      const result = results[i];
      const item = context.items[i];
      
      if (result.status === 'fulfilled') {
        successCount++;
        this.stats.total_processed++;
        context.resolved_dependencies.add(item.id);
        this.emit('item_processed', item);
        
      } else {
        failureCount++;
        context.failed_items.add(item.id);
        await this.handleItemFailure(item, result.reason);
      }
    }
    
    console.log(`[OfflineQueueManager] Batch ${context.batch_id} completed: ${successCount} success, ${failureCount} failed`);
  }

  /**
   * Process individual queue item
   */
  private async processItem(item: OfflineQueueItem, context: ProcessingContext): Promise<void> {
    try {
      // Emit for external processing
      const result = await new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          reject(new Error('Item processing timeout'));
        }, 30000); // 30 second timeout
        
        this.emit('process_item', item, (error?: Error) => {
          clearTimeout(timeout);
          if (error) {
            reject(error);
          } else {
            resolve();
          }
        });
      });

      console.log(`[OfflineQueueManager] Successfully processed item ${item.id}`);
      
    } catch (error) {
      console.error(`[OfflineQueueManager] Failed to process item ${item.id}:`, error);
      throw error;
    }
  }

  /**
   * Handle individual item processing failure
   */
  private async handleItemFailure(item: OfflineQueueItem, error: any): Promise<void> {
    this.stats.total_failed++;
    
    const currentRetries = item.event.retry_count || 0;
    
    if (currentRetries < this.config.max_retries) {
      // Calculate retry delay
      const delayIndex = Math.min(currentRetries, this.config.retry_delays.length - 1);
      const delay = this.config.retry_delays[delayIndex];
      
      // Update item for retry
      const retryItem: OfflineQueueItem = {
        ...item,
        retry_after: Date.now() + delay,
        event: {
          ...item.event,
          retry_count: currentRetries + 1
        }
      };
      
      // Re-enqueue for retry
      await this.enqueue(retryItem);
      this.stats.total_retries++;
      
      console.log(`[OfflineQueueManager] Item ${item.id} scheduled for retry ${currentRetries + 1}/${this.config.max_retries} in ${delay}ms`);
      
    } else {
      // Max retries exceeded
      console.error(`[OfflineQueueManager] Item ${item.id} failed permanently after ${currentRetries} retries`);
      
      const syncError: SyncError = {
        id: randomUUID(),
        type: 'storage_error' as SyncErrorType,
        message: `Queue item failed permanently: ${error.message}`,
        event_id: item.event.id,
        table: item.event.table,
        record_id: item.event.record_id,
        timestamp: Date.now(),
        retry_count: currentRetries,
        is_recoverable: false,
        context: {
          item_id: item.id,
          priority: item.priority,
          created_at: item.created_at
        }
      };
      
      this.emit('item_failed_permanently', item, syncError);
    }
  }

  /**
   * Handle batch processing failure
   */
  private async handleBatchFailure(context: ProcessingContext, error: Error): Promise<void> {
    console.error(`[OfflineQueueManager] Batch ${context.batch_id} failed:`, error);
    
    // Re-enqueue all items in the batch for retry
    for (const item of context.items) {
      if (!context.failed_items.has(item.id)) {
        await this.handleItemFailure(item, error);
      }
    }
  }

  /**
   * Schedule processing with timeout
   */
  private scheduleProcessing(): void {
    if (this.processingTimer) {
      clearTimeout(this.processingTimer);
    }
    
    this.processingTimer = setTimeout(() => {
      this.process().catch(error => {
        console.error('[OfflineQueueManager] Scheduled processing failed:', error);
      });
    }, this.config.batch_timeout);
  }

  /**
   * Find insertion index for priority-ordered queue
   */
  private findInsertionIndex(item: OfflineQueueItem): number {
    const itemWeight = this.config.priority_weights[item.priority];
    
    for (let i = 0; i < this.queue.length; i++) {
      const queueWeight = this.config.priority_weights[this.queue[i].priority];
      if (itemWeight > queueWeight) {
        return i;
      }
    }
    
    return this.queue.length;
  }

  /**
   * Check if dependencies are resolved
   */
  private areDependenciesResolved(dependencies: string[]): boolean {
    for (const depId of dependencies) {
      // Check if dependency is still in queue (not resolved)
      if (this.queue.find(item => item.id === depId)) {
        return false;
      }
    }
    return true;
  }

  /**
   * Evict oldest items when queue is full
   */
  private async evictOldestItems(): Promise<void> {
    // Sort by created_at and remove oldest 10%
    const sortedByAge = [...this.queue].sort((a, b) => a.created_at - b.created_at);
    const evictCount = Math.floor(this.queue.length * 0.1);
    
    for (let i = 0; i < evictCount; i++) {
      const item = sortedByAge[i];
      await this.remove(item.id);
      console.log(`[OfflineQueueManager] Evicted old item ${item.id}`);
    }
  }

  /**
   * Estimate memory size of queue item
   */
  private estimateItemSize(item: OfflineQueueItem): number {
    return JSON.stringify(item).length * 2; // Rough estimate in bytes
  }

  /**
   * Clean up expired items
   */
  private cleanupExpiredItems(): void {
    const now = Date.now();
    const maxAge = this.config.max_age_hours * 60 * 60 * 1000;
    
    let removedCount = 0;
    
    this.queue = this.queue.filter(item => {
      const age = now - item.created_at;
      if (age > maxAge) {
        removedCount++;
        return false;
      }
      return true;
    });
    
    if (removedCount > 0) {
      console.log(`[OfflineQueueManager] Cleaned up ${removedCount} expired items`);
      
      // Persist after cleanup
      if (this.persistence && this.config.persistence_enabled) {
        this.persistence.save(this.queue).catch(error => {
          console.error('[OfflineQueueManager] Failed to persist after cleanup:', error);
        });
      }
    }
  }

  /**
   * Load persisted queue from storage
   */
  private async loadPersistedQueue(): Promise<void> {
    try {
      if (this.persistence) {
        const items = await this.persistence.load();
        this.queue = items;
        console.log(`[OfflineQueueManager] Loaded ${items.length} persisted items`);
      }
    } catch (error) {
      console.error('[OfflineQueueManager] Failed to load persisted queue:', error);
    }
  }

  /**
   * Get processing statistics
   */
  getProcessingStats(): {
    total_enqueued: number;
    total_processed: number;
    total_failed: number;
    total_retries: number;
    success_rate: number;
    average_processing_time: number;
    last_processing_time: number;
  } {
    const successRate = this.stats.total_enqueued > 0 
      ? this.stats.total_processed / this.stats.total_enqueued 
      : 0;
    
    const avgProcessingTime = this.stats.total_processed > 0
      ? this.stats.processing_time_total / this.stats.total_processed
      : 0;

    return {
      ...this.stats,
      success_rate: successRate,
      average_processing_time: avgProcessingTime
    };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<QueueConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Clean up resources
   */
  cleanup(): void {
    if (this.processingTimer) {
      clearTimeout(this.processingTimer);
      this.processingTimer = null;
    }
    
    this.processing = false;
    this.removeAllListeners();
  }
}

export default OfflineQueueManager;