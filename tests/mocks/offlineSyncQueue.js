/**
 * Mock OfflineSyncQueue for tests
 * Prevents setInterval timeout issues by mocking all timer-related functionality
 */

class MockOfflineSyncQueue {
  constructor(orgId = 'default', customConfig = {}) {
    this.orgId = orgId;
    this.queue = [];
    this.processing = false;
    this.processingInterval = null;
    this.persistInterval = null;
    
    this.config = {
      maxQueueSize: 10000,
      maxRetries: 5,
      retryDelays: [1000, 2000, 5000, 10000, 30000],
      batchSize: 20,
      persistInterval: 5000,
      operationTimeout: 30000,
      ...customConfig
    };

    this.stats = {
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

    // Track this instance for cleanup
    if (global.activeQueues) {
      global.activeQueues.add(this);
    }
  }

  async addOperation(table, operation, data, userId, options = {}) {
    const operationId = `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const queueOperation = {
      id: operationId,
      table,
      operation,
      data,
      userId,
      timestamp: Date.now(),
      retryCount: 0,
      maxRetries: options.maxRetries ?? this.config.maxRetries,
      priority: options.priority ?? 'normal',
      metadata: options.metadata,
      expiresAt: options.expiresIn ? Date.now() + options.expiresIn : undefined,
      dependsOn: options.dependsOn,
    };

    this.queue.push(queueOperation);
    this.stats.totalOperations++;
    this.stats.pendingOperations++;
    
    return operationId;
  }

  async processQueue() {
    if (this.processing || this.queue.length === 0) {
      return;
    }
    this.processing = true;
    // Mock processing logic
    this.processing = false;
  }

  getStats() {
    return { ...this.stats };
  }

  getQueue() {
    return [...this.queue];
  }

  clearQueue() {
    const clearedCount = this.queue.length;
    this.queue = [];
    this.stats.pendingOperations = 0;
    return clearedCount;
  }

  removeOperation(operationId) {
    const index = this.queue.findIndex(op => op.id === operationId);
    if (index !== -1) {
      this.queue.splice(index, 1);
      this.stats.pendingOperations--;
      return true;
    }
    return false;
  }

  getOperationsByTable(table) {
    return this.queue.filter(op => op.table === table);
  }

  getOperationsByUser(userId) {
    return this.queue.filter(op => op.userId === userId);
  }

  cleanupExpiredOperations() {
    const now = Date.now();
    const initialCount = this.queue.length;
    
    this.queue = this.queue.filter(op => {
      if (op.expiresAt && op.expiresAt < now) {
        return false;
      }
      return true;
    });

    const expiredCount = initialCount - this.queue.length;
    if (expiredCount > 0) {
      this.stats.pendingOperations -= expiredCount;
    }
  }

  pause() {
    // Mock pause - no actual intervals to clear
  }

  resume() {
    // Mock resume - no actual intervals to set
  }

  async cleanup() {
    // Mock cleanup - no actual intervals to clear
    this.queue = [];
    this.processing = false;
    this.processingInterval = null;
    this.persistInterval = null;
    
    // Remove from tracked instances
    if (global.activeQueues) {
      global.activeQueues.delete(this);
    }
  }

  async destroy() {
    await this.cleanup();
  }

  // Event emitter mock methods
  on(_event, _listener) {
    // Mock event listener
  }

  emit(_event, _data) {
    // Mock event emission
  }
}

// Mock the singleton instance
const mockOfflineSyncQueue = new MockOfflineSyncQueue();

module.exports = {
  OfflineSyncQueue: MockOfflineSyncQueue,
  offlineSyncQueue: mockOfflineSyncQueue,
  default: mockOfflineSyncQueue
};