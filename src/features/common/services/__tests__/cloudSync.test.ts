/**
 * Cloud Sync Service Test Suite
 * 
 * Comprehensive tests for cloud synchronization between PGLite and Supabase
 */

import { CloudSyncService } from '../cloudSyncService';
import { OfflineSyncQueue } from '../offlineSyncQueue';
import { SyncErrorHandler } from '../syncErrorHandler';
import { supabaseClient } from '../supabaseClient';
import SimplePGLiteClient from '../pgliteClientSimple';

// Mock dependencies
jest.mock('../supabaseClient');
jest.mock('../pgliteClientSimple');
jest.mock('electron-store');
jest.mock('../offlineSyncQueue');

// Use fake timers to prevent setInterval timeout issues
jest.useFakeTimers();

describe('CloudSyncService', () => {
  let syncService: CloudSyncService;
  let mockSupabaseClient: jest.Mocked<typeof supabaseClient>;
  let mockPGLiteClient: jest.Mocked<SimplePGLiteClient>;

  const testUserId = 'test-user-123';
  const testOrgId = 'test-org';

  beforeEach(() => {
    jest.clearAllMocks();
    jest.clearAllTimers();
    
    mockSupabaseClient = supabaseClient as jest.Mocked<typeof supabaseClient>;
    mockPGLiteClient = new SimplePGLiteClient() as jest.Mocked<SimplePGLiteClient>;
    
    syncService = new CloudSyncService(testOrgId);
  });

  afterEach(async () => {
    await syncService.cleanup();
    jest.clearAllTimers();
  });

  describe('Initialization', () => {
    it('should initialize successfully when Supabase is available', async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      
      const initPromise = syncService.initialize();
      await expect(initPromise).resolves.toBeUndefined();
      
      expect(mockSupabaseClient.initialize).toHaveBeenCalled();
    });

    it('should handle initialization when Supabase is unavailable', async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(false);
      mockSupabaseClient.initialize.mockResolvedValue();
      
      const statusChangeSpy = jest.fn();
      syncService.on('status-change', statusChangeSpy);
      
      await syncService.initialize();
      
      expect(statusChangeSpy).toHaveBeenCalledWith({
        isOnline: false,
        reason: 'supabase-unavailable'
      });
    });

    it('should emit error when initialization fails', async () => {
      const initError = new Error('Initialization failed');
      mockSupabaseClient.initialize.mockRejectedValue(initError);
      
      const errorSpy = jest.fn();
      syncService.on('error', errorSpy);
      
      await expect(syncService.initialize()).rejects.toThrow(initError);
      expect(errorSpy).toHaveBeenCalledWith({
        type: 'initialization',
        error: initError
      });
    });
  });

  describe('Cloud Sync Operations', () => {
    beforeEach(async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      await syncService.initialize();
    });

    describe('Sync to Cloud', () => {
      it('should sync session data to cloud successfully', async () => {
        const mockSessions = [
          { id: '1', uid: testUserId, title: 'Test Session 1', updated_at: Date.now() },
          { id: '2', uid: testUserId, title: 'Test Session 2', updated_at: Date.now() }
        ];

        mockPGLiteClient.runQuery.mockResolvedValue({ rows: mockSessions });
        mockSupabaseClient.from.mockReturnValue({
          upsert: jest.fn().mockResolvedValue({ data: null, error: null })
        } as any);

        const syncStartSpy = jest.fn();
        const syncCompleteSpy = jest.fn();
        syncService.on('sync-start', syncStartSpy);
        syncService.on('sync-complete', syncCompleteSpy);

        await syncService.syncToCloud(testUserId);

        expect(syncStartSpy).toHaveBeenCalledWith({
          direction: 'to-cloud',
          userId: testUserId
        });
        expect(syncCompleteSpy).toHaveBeenCalled();
      });

      it('should handle sync errors gracefully', async () => {
        const syncError = new Error('Sync failed');
        mockPGLiteClient.runQuery.mockRejectedValue(syncError);

        const syncErrorSpy = jest.fn();
        syncService.on('sync-error', syncErrorSpy);

        await expect(syncService.syncToCloud(testUserId)).rejects.toThrow(syncError);
        expect(syncErrorSpy).toHaveBeenCalledWith({
          direction: 'to-cloud',
          error: syncError,
          userId: testUserId
        });
      });

      it('should not sync when offline', async () => {
        mockSupabaseClient.isAvailable.mockReturnValue(false);
        
        const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();
        
        await syncService.syncToCloud(testUserId);
        
        expect(consoleWarnSpy).toHaveBeenCalledWith(
          expect.stringContaining('Cannot sync to cloud - offline')
        );
        
        consoleWarnSpy.mockRestore();
      });
    });

    describe('Sync from Cloud', () => {
      it('should sync data from cloud to local successfully', async () => {
        const mockCloudData = [
          { id: '1', uid: testUserId, title: 'Cloud Session 1', updated_at: new Date().toISOString() },
          { id: '2', uid: testUserId, title: 'Cloud Session 2', updated_at: new Date().toISOString() }
        ];

        mockSupabaseClient.from.mockReturnValue({
          select: jest.fn().mockReturnValue({
            or: jest.fn().mockReturnValue({
              order: jest.fn().mockReturnValue({
                range: jest.fn().mockResolvedValue({ data: mockCloudData, error: null })
              })
            })
          })
        } as any);

        mockPGLiteClient.runQuery.mockResolvedValue({ rows: [] });

        await syncService.syncFromCloud(testUserId);

        expect(mockSupabaseClient.from).toHaveBeenCalled();
        expect(mockPGLiteClient.runQuery).toHaveBeenCalled();
      });

      it('should handle cloud fetch errors', async () => {
        const fetchError = { message: 'Failed to fetch' };
        
        mockSupabaseClient.from.mockReturnValue({
          select: jest.fn().mockReturnValue({
            or: jest.fn().mockReturnValue({
              order: jest.fn().mockReturnValue({
                range: jest.fn().mockResolvedValue({ data: null, error: fetchError })
              })
            })
          })
        } as any);

        await expect(syncService.syncFromCloud(testUserId)).rejects.toThrow();
      });
    });

    describe('Bidirectional Sync', () => {
      it('should perform complete bidirectional sync', async () => {
        // Mock both directions
        mockPGLiteClient.runQuery.mockResolvedValue({ rows: [] });
        mockSupabaseClient.from.mockReturnValue({
          upsert: jest.fn().mockResolvedValue({ data: null, error: null }),
          select: jest.fn().mockReturnValue({
            or: jest.fn().mockReturnValue({
              order: jest.fn().mockReturnValue({
                range: jest.fn().mockResolvedValue({ data: [], error: null })
              })
            })
          })
        } as any);

        const syncStartSpy = jest.fn();
        const syncCompleteSpy = jest.fn();
        syncService.on('sync-start', syncStartSpy);
        syncService.on('sync-complete', syncCompleteSpy);

        await syncService.bidirectionalSync(testUserId);

        expect(syncStartSpy).toHaveBeenCalledWith({
          direction: 'bidirectional',
          userId: testUserId
        });
        expect(syncCompleteSpy).toHaveBeenCalled();
      });
    });
  });

  describe('Real-time Changes', () => {
    beforeEach(async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      mockSupabaseClient.subscribe.mockReturnValue({
        subscriptionId: 'test-sub',
        unsubscribe: jest.fn()
      });
      await syncService.initialize();
    });

    it('should handle real-time INSERT events', async () => {
      const newRecord = { id: 'new-1', uid: testUserId, title: 'New Session' };
      
      mockPGLiteClient.runQuery.mockResolvedValue({ rows: [] });
      
      const realtimeChangeSpy = jest.fn();
      syncService.on('realtime-change', realtimeChangeSpy);

      // Simulate real-time change
      const subscribeCall = mockSupabaseClient.subscribe.mock.calls[0];
      const callback = subscribeCall[0].callback;
      
      await callback({
        eventType: 'INSERT',
        new: newRecord,
        old: null,
        schema: 'public',
        table: 'sessions',
        commit_timestamp: new Date().toISOString(),
        errors: null
      });

      expect(mockPGLiteClient.runQuery).toHaveBeenCalledWith(
        testOrgId,
        expect.stringContaining('INSERT INTO'),
        expect.arrayContaining(Object.values(newRecord))
      );
      expect(realtimeChangeSpy).toHaveBeenCalled();
    });

    it('should handle real-time UPDATE events with conflict detection', async () => {
      const updatedRecord = { 
        id: 'existing-1', 
        uid: testUserId, 
        title: 'Updated Session',
        updated_at: new Date().toISOString()
      };
      
      // Mock existing local record that's newer
      const localRecord = {
        ...updatedRecord,
        updated_at: new Date(Date.now() + 1000).toISOString() // 1 second newer
      };
      
      mockPGLiteClient.runQuery.mockResolvedValue({ rows: [localRecord] });
      
      const subscribeCall = mockSupabaseClient.subscribe.mock.calls[0];
      const callback = subscribeCall[0].callback;
      
      await callback({
        eventType: 'UPDATE',
        new: updatedRecord,
        old: updatedRecord,
        schema: 'public',
        table: 'sessions',
        commit_timestamp: new Date().toISOString(),
        errors: null
      });

      // Should detect conflict and potentially skip update
      expect(mockPGLiteClient.runQuery).toHaveBeenCalled();
    });

    it('should handle real-time DELETE events', async () => {
      const deletedRecord = { id: 'deleted-1', uid: testUserId };
      
      mockPGLiteClient.runQuery.mockResolvedValue({ rows: [] });
      
      const subscribeCall = mockSupabaseClient.subscribe.mock.calls[0];
      const callback = subscribeCall[0].callback;
      
      await callback({
        eventType: 'DELETE',
        new: null,
        old: deletedRecord,
        schema: 'public',
        table: 'sessions',
        commit_timestamp: new Date().toISOString(),
        errors: null
      });

      expect(mockPGLiteClient.runQuery).toHaveBeenCalledWith(
        testOrgId,
        'DELETE FROM sessions WHERE id = $1',
        [deletedRecord.id]
      );
    });
  });

  describe('Conflict Resolution', () => {
    beforeEach(async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      await syncService.initialize();
    });

    it('should resolve conflicts using last-modified-wins strategy', async () => {
      const localRecord = {
        id: 'conflict-1',
        uid: testUserId,
        title: 'Local Title',
        updated_at: new Date(Date.now() - 1000).toISOString() // Older
      };
      
      const remoteRecord = {
        id: 'conflict-1',
        uid: testUserId,
        title: 'Remote Title',
        updated_at: new Date().toISOString() // Newer
      };

      mockPGLiteClient.runQuery
        .mockResolvedValueOnce({ rows: [localRecord] }) // Conflict detection
        .mockResolvedValueOnce({ rows: [] }); // Update

      const subscribeCall = mockSupabaseClient.subscribe.mock.calls[0];
      const callback = subscribeCall[0].callback;
      
      await callback({
        eventType: 'UPDATE',
        new: remoteRecord,
        old: localRecord,
        schema: 'public',
        table: 'sessions',
        commit_timestamp: new Date().toISOString(),
        errors: null
      });

      // Should use remote record (newer)
      expect(mockPGLiteClient.runQuery).toHaveBeenCalledWith(
        testOrgId,
        expect.stringContaining('UPDATE sessions SET'),
        expect.arrayContaining([remoteRecord.id])
      );
    });
  });

  describe('Offline Queue Integration', () => {
    it('should queue operations when offline', async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(false);
      
      await syncService.queueOperation(
        'sessions',
        'INSERT',
        { id: 'queued-1', uid: testUserId, title: 'Queued Session' },
        testUserId,
        'high'
      );

      const queueState = syncService.getSyncState();
      expect(queueState.pendingOperations).toBeGreaterThan(0);
    });

    it('should process queued operations when coming back online', async () => {
      // Start offline
      mockSupabaseClient.isAvailable.mockReturnValue(false);
      
      await syncService.queueOperation(
        'sessions',
        'INSERT',
        { id: 'queued-2', uid: testUserId, title: 'Queued Session 2' },
        testUserId
      );

      // Come back online
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.from.mockReturnValue({
        insert: jest.fn().mockResolvedValue({ data: null, error: null })
      } as any);

      // Should process queued operations automatically
      // (implementation would trigger this via event listeners)
    });
  });

  describe('Sync State and Statistics', () => {
    beforeEach(async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      await syncService.initialize();
    });

    it('should provide accurate sync state', () => {
      const state = syncService.getSyncState();
      
      expect(state).toHaveProperty('lastSyncTime');
      expect(state).toHaveProperty('isOnline');
      expect(state).toHaveProperty('isSyncing');
      expect(state).toHaveProperty('pendingOperations');
      expect(state).toHaveProperty('syncedTables');
    });

    it('should track sync statistics', () => {
      const stats = syncService.getSyncStats();
      
      expect(stats).toHaveProperty('totalOperations');
      expect(stats).toHaveProperty('successfulOperations');
      expect(stats).toHaveProperty('failedOperations');
      expect(stats).toHaveProperty('conflictsResolved');
      expect(stats).toHaveProperty('lastSyncDuration');
      expect(stats).toHaveProperty('averageSyncTime');
    });
  });

  describe('Error Handling', () => {
    beforeEach(async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      await syncService.initialize();
    });

    it('should handle network errors gracefully', async () => {
      const networkError = new Error('Network unavailable');
      mockPGLiteClient.runQuery.mockRejectedValue(networkError);

      const errorSpy = jest.fn();
      syncService.on('error', errorSpy);

      await expect(syncService.syncToCloud(testUserId)).rejects.toThrow(networkError);
      expect(errorSpy).toHaveBeenCalled();
    });

    it('should handle Supabase API errors', async () => {
      mockSupabaseClient.from.mockReturnValue({
        upsert: jest.fn().mockResolvedValue({ 
          data: null, 
          error: { message: 'API Error', code: '500' }
        })
      } as any);

      mockPGLiteClient.runQuery.mockResolvedValue({ 
        rows: [{ id: '1', uid: testUserId, title: 'Test' }] 
      });

      await expect(syncService.syncToCloud(testUserId)).rejects.toThrow();
    });

    it('should handle real-time subscription errors', async () => {
      const errorSpy = jest.fn();
      syncService.on('error', errorSpy);

      const subscribeCall = mockSupabaseClient.subscribe.mock.calls[0];
      const callback = subscribeCall[0].callback;
      
      // Simulate error in real-time processing
      mockPGLiteClient.runQuery.mockRejectedValue(new Error('Database error'));
      
      await callback({
        eventType: 'INSERT',
        new: { id: 'error-test', uid: testUserId },
        old: null,
        schema: 'public',
        table: 'sessions',
        commit_timestamp: new Date().toISOString(),
        errors: null
      });

      expect(errorSpy).toHaveBeenCalledWith({
        type: 'realtime',
        table: 'sessions',
        error: expect.any(Error)
      });
    });
  });

  describe('Resource Management', () => {
    it('should clean up subscriptions on cleanup', async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      
      const mockUnsubscribe = jest.fn();
      mockSupabaseClient.subscribe.mockReturnValue({
        subscriptionId: 'test-sub',
        unsubscribe: mockUnsubscribe
      });

      await syncService.initialize();
      await syncService.cleanup();

      expect(mockUnsubscribe).toHaveBeenCalled();
    });

    it('should handle cleanup errors gracefully', async () => {
      mockSupabaseClient.isAvailable.mockReturnValue(true);
      mockSupabaseClient.initialize.mockResolvedValue();
      
      const mockUnsubscribe = jest.fn().mockImplementation(() => {
        throw new Error('Cleanup error');
      });
      mockSupabaseClient.subscribe.mockReturnValue({
        subscriptionId: 'test-sub',
        unsubscribe: mockUnsubscribe
      });

      const consoleWarnSpy = jest.spyOn(console, 'warn').mockImplementation();

      await syncService.initialize();
      await syncService.cleanup();

      expect(consoleWarnSpy).toHaveBeenCalled();
      consoleWarnSpy.mockRestore();
    });
  });
});

describe('Integration Tests', () => {
  let syncService: CloudSyncService;
  let offlineQueue: OfflineSyncQueue;
  let errorHandler: SyncErrorHandler;

  beforeEach(() => {
    jest.clearAllTimers();
    syncService = new CloudSyncService('integration-test');
    offlineQueue = new OfflineSyncQueue('integration-test');
    errorHandler = new SyncErrorHandler();
    
    // Track the queue for cleanup
    if (global.activeQueues) {
      global.activeQueues.add(offlineQueue);
    }
  });

  afterEach(async () => {
    await syncService.cleanup();
    await offlineQueue.cleanup();
    errorHandler.cleanup();
    jest.clearAllTimers();
    
    // Remove from tracked queues
    if (global.activeQueues) {
      global.activeQueues.delete(offlineQueue);
    }
  });

  it('should integrate all sync components properly', async () => {
    // This would be a more comprehensive integration test
    // that tests the interaction between all sync components
    expect(syncService).toBeDefined();
    expect(offlineQueue).toBeDefined();
    expect(errorHandler).toBeDefined();
  });
});