/**
 * Cloud Sync Integration Example
 * 
 * Demonstrates how to integrate and use the complete cloud sync system
 * between PGLite (local) and Supabase (cloud) with all features.
 */

import { cloudSyncService } from './cloudSyncService';
import { offlineSyncQueue } from './offlineSyncQueue';
import { syncErrorHandler } from './syncErrorHandler';
import { supabaseClient } from './supabaseClient';

/**
 * Complete Cloud Sync Integration Example
 * 
 * This example shows how to set up and use the full cloud sync system
 * with error handling, offline support, and real-time updates.
 */
export class CloudSyncExample {
  private userId: string;
  private initialized = false;

  constructor(userId: string) {
    this.userId = userId;
  }

  /**
   * Initialize the complete sync system
   */
  async initialize(): Promise<void> {
    console.log('[CloudSyncExample] Initializing cloud sync system...');

    try {
      // 1. Initialize Supabase client
      await supabaseClient.initialize();
      console.log('[CloudSyncExample] ✅ Supabase client initialized');

      // 2. Initialize cloud sync service
      await cloudSyncService.initialize();
      console.log('[CloudSyncExample] ✅ Cloud sync service initialized');

      // 3. Set up event listeners for monitoring
      this.setupEventListeners();
      console.log('[CloudSyncExample] ✅ Event listeners set up');

      this.initialized = true;
      console.log('[CloudSyncExample] 🎉 Cloud sync system fully initialized');

    } catch (error) {
      console.error('[CloudSyncExample] ❌ Initialization failed:', error);
      
      // Handle initialization error
      await syncErrorHandler.handleError(error as Error, {
        operation: 'initialization',
        userId: this.userId,
        timestamp: Date.now(),
      });

      throw error;
    }
  }

  /**
   * Perform initial data synchronization
   */
  async performInitialSync(): Promise<void> {
    if (!this.initialized) {
      throw new Error('Cloud sync system not initialized');
    }

    console.log('[CloudSyncExample] Starting initial data synchronization...');

    try {
      // 1. Check if we're online
      if (!supabaseClient.isAvailable()) {
        console.log('[CloudSyncExample] Offline mode - skipping cloud sync');
        return;
      }

      // 2. Perform bidirectional sync
      await cloudSyncService.bidirectionalSync(this.userId);
      console.log('[CloudSyncExample] ✅ Initial sync completed');

      // 3. Show sync statistics
      const stats = cloudSyncService.getSyncStats();
      console.log('[CloudSyncExample] Sync stats:', {
        totalOperations: stats.totalOperations,
        successful: stats.successfulOperations,
        failed: stats.failedOperations,
        conflicts: stats.conflictsResolved,
      });

    } catch (error) {
      console.error('[CloudSyncExample] ❌ Initial sync failed:', error);
      
      await syncErrorHandler.handleError(error as Error, {
        operation: 'initial-sync',
        userId: this.userId,
        timestamp: Date.now(),
      });
    }
  }

  /**
   * Create a new session (demonstrating offline-capable operations)
   */
  async createSession(title: string, type: 'ask' | 'listen' = 'ask'): Promise<string> {
    console.log(`[CloudSyncExample] Creating new ${type} session: ${title}`);

    const sessionData = {
      id: `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      uid: this.userId,
      title,
      session_type: type,
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      ended_at: null,
      sync_state: 'pending',
    };

    try {
      if (supabaseClient.isAvailable()) {
        // Online: Try to sync immediately
        await supabaseClient.from('sessions').insert(sessionData);
        console.log('[CloudSyncExample] ✅ Session created and synced to cloud');
      } else {
        // Offline: Queue for later sync
        await offlineSyncQueue.addOperation(
          'sessions',
          'INSERT',
          sessionData,
          this.userId,
          { priority: 'high' }
        );
        console.log('[CloudSyncExample] 📝 Session queued for sync when online');
      }

      return sessionData.id;

    } catch (error) {
      console.error('[CloudSyncExample] ❌ Failed to create session:', error);
      
      // Queue the operation as fallback
      await offlineSyncQueue.addOperation(
        'sessions',
        'INSERT',
        sessionData,
        this.userId,
        { priority: 'high' }
      );

      await syncErrorHandler.handleError(error as Error, {
        operation: 'create-session',
        table: 'sessions',
        recordId: sessionData.id,
        userId: this.userId,
        timestamp: Date.now(),
        metadata: { title, type },
      });

      return sessionData.id;
    }
  }

  /**
   * Update a session (demonstrating conflict resolution)
   */
  async updateSession(sessionId: string, updates: Partial<any>): Promise<void> {
    console.log(`[CloudSyncExample] Updating session ${sessionId}`);

    const updateData = {
      id: sessionId,
      ...updates,
      updated_at: new Date().toISOString(),
    };

    try {
      if (supabaseClient.isAvailable()) {
        // Online: Update with conflict detection
        const { data, error } = await supabaseClient
          .from('sessions')
          .update(updateData)
          .eq('id', sessionId)
          .select()
          .single();

        if (error) throw error;

        console.log('[CloudSyncExample] ✅ Session updated and synced to cloud');
      } else {
        // Offline: Queue for later sync
        await offlineSyncQueue.addOperation(
          'sessions',
          'UPDATE',
          updateData,
          this.userId,
          { priority: 'normal' }
        );
        console.log('[CloudSyncExample] 📝 Session update queued for sync');
      }

    } catch (error) {
      console.error('[CloudSyncExample] ❌ Failed to update session:', error);
      
      // Queue as fallback
      await offlineSyncQueue.addOperation(
        'sessions',
        'UPDATE',
        updateData,
        this.userId,
        { priority: 'normal' }
      );

      await syncErrorHandler.handleError(error as Error, {
        operation: 'update-session',
        table: 'sessions',
        recordId: sessionId,
        userId: this.userId,
        timestamp: Date.now(),
        metadata: updates,
      });
    }
  }

  /**
   * Get current sync status
   */
  getSyncStatus(): {
    cloudSync: any;
    offlineQueue: any;
    errors: any;
  } {
    return {
      cloudSync: cloudSyncService.getSyncState(),
      offlineQueue: offlineSyncQueue.getStats(),
      errors: syncErrorHandler.getStats(),
    };
  }

  /**
   * Force a manual sync
   */
  async forceSync(): Promise<void> {
    console.log('[CloudSyncExample] Forcing manual sync...');

    if (!supabaseClient.isAvailable()) {
      console.log('[CloudSyncExample] Cannot force sync - offline');
      return;
    }

    try {
      await cloudSyncService.bidirectionalSync(this.userId);
      console.log('[CloudSyncExample] ✅ Manual sync completed');
    } catch (error) {
      console.error('[CloudSyncExample] ❌ Manual sync failed:', error);
      
      await syncErrorHandler.handleError(error as Error, {
        operation: 'manual-sync',
        userId: this.userId,
        timestamp: Date.now(),
      });
    }
  }

  /**
   * Handle going offline
   */
  async handleOffline(): Promise<void> {
    console.log('[CloudSyncExample] 📴 Going offline - switching to local-only mode');
    
    // All operations will automatically be queued
    // No special handling needed as the system is designed for offline-first
  }

  /**
   * Handle coming back online
   */
  async handleOnline(): Promise<void> {
    console.log('[CloudSyncExample] 🌐 Back online - processing queued operations');
    
    try {
      // The system automatically processes queued operations
      // But we can also force an immediate sync
      await this.forceSync();
      
      const queueStats = offlineSyncQueue.getStats();
      console.log(`[CloudSyncExample] Processed ${queueStats.pendingOperations} queued operations`);
      
    } catch (error) {
      console.error('[CloudSyncExample] ❌ Error processing offline queue:', error);
    }
  }

  /**
   * Clean up resources
   */
  async cleanup(): Promise<void> {
    console.log('[CloudSyncExample] Cleaning up cloud sync system...');

    try {
      await cloudSyncService.cleanup();
      await offlineSyncQueue.cleanup();
      syncErrorHandler.cleanup();
      
      console.log('[CloudSyncExample] ✅ Cleanup completed');
    } catch (error) {
      console.error('[CloudSyncExample] ❌ Cleanup error:', error);
    }
  }

  /**
   * Set up event listeners for monitoring sync activity
   */
  private setupEventListeners(): void {
    // Cloud sync events
    cloudSyncService.on('sync-start', (data) => {
      console.log(`[CloudSyncExample] 🔄 Sync started (${data.direction})`, data);
    });

    cloudSyncService.on('sync-complete', (data) => {
      console.log(`[CloudSyncExample] ✅ Sync completed (${data.direction})`, data);
    });

    cloudSyncService.on('sync-error', (data) => {
      console.error(`[CloudSyncExample] ❌ Sync error (${data.direction}):`, data.error);
    });

    cloudSyncService.on('realtime-change', (data) => {
      console.log(`[CloudSyncExample] ⚡ Real-time change in ${data.table}:`, data.eventType);
    });

    cloudSyncService.on('operation-queued', (operation) => {
      console.log(`[CloudSyncExample] 📝 Operation queued:`, operation.operation, operation.table);
    });

    // Offline queue events
    offlineSyncQueue.on('operation-added', (operation) => {
      console.log(`[CloudSyncExample] ➕ Operation added to queue:`, operation.operation, operation.table);
    });

    offlineSyncQueue.on('operation-success', (result) => {
      console.log(`[CloudSyncExample] ✅ Queued operation succeeded:`, result.operation.operation);
    });

    offlineSyncQueue.on('operation-failed-permanently', (data) => {
      console.error(`[CloudSyncExample] ❌ Operation failed permanently:`, data.operation.operation);
    });

    offlineSyncQueue.on('online-status-changed', (data) => {
      console.log(`[CloudSyncExample] 🌐 Online status changed:`, data.isOnline ? 'ONLINE' : 'OFFLINE');
    });

    // Error handler events
    syncErrorHandler.on('error', (error) => {
      console.error(`[CloudSyncExample] 🚨 Sync error detected:`, error.type, error.message);
    });

    syncErrorHandler.on('error-resolved', (error) => {
      console.log(`[CloudSyncExample] ✅ Error resolved:`, error.id, error.resolutionMethod);
    });

    syncErrorHandler.on('auto-recovery-success', (data) => {
      console.log(`[CloudSyncExample] 🔧 Auto-recovery succeeded:`, data.strategy);
    });

    // Authentication events
    supabaseClient.onAuthStateChange((user) => {
      if (user) {
        console.log(`[CloudSyncExample] 👤 User authenticated:`, user.email);
      } else {
        console.log(`[CloudSyncExample] 👤 User signed out`);
      }
    });
  }
}

/**
 * Example usage of the Cloud Sync system
 */
export async function demonstrateCloudSync(): Promise<void> {
  console.log('🚀 Starting Cloud Sync Demonstration');

  const userId = 'demo-user-123';
  const syncExample = new CloudSyncExample(userId);

  try {
    // 1. Initialize the system
    await syncExample.initialize();

    // 2. Perform initial sync
    await syncExample.performInitialSync();

    // 3. Create some sessions
    const sessionId1 = await syncExample.createSession('Demo Ask Session', 'ask');
    const sessionId2 = await syncExample.createSession('Demo Listen Session', 'listen');

    // 4. Update a session
    await syncExample.updateSession(sessionId1, {
      title: 'Updated Demo Session',
      metadata: { updated: true },
    });

    // 5. Show current status
    const status = syncExample.getSyncStatus();
    console.log('📊 Current sync status:', status);

    // 6. Simulate going offline and online
    await syncExample.handleOffline();
    
    // Create session while offline
    await syncExample.createSession('Offline Session', 'ask');
    
    await syncExample.handleOnline();

    // 7. Force a final sync
    await syncExample.forceSync();

    console.log('✅ Cloud Sync Demonstration completed successfully');

  } catch (error) {
    console.error('❌ Cloud Sync Demonstration failed:', error);
  } finally {
    // Clean up
    await syncExample.cleanup();
  }
}

// Export for testing
export default CloudSyncExample;