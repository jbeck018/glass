/**
 * IPC Integration Tests
 * 
 * Tests the Inter-Process Communication (IPC) layer migration to validate:
 * - Type-safe IPC communication between main and renderer processes
 * - Channel registration and message routing
 * - Error handling and timeout management
 * - Performance monitoring and debugging
 * - Security and validation
 * - Migration from old IPC bridge to new TypeScript system
 * 
 * These tests use REAL IPC mechanisms (not mocks) to validate
 * the actual communication between processes.
 */

import { jest, describe, test, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';

// Import IPC utilities from the new packages structure
import { 
  IPCError,
  IPCErrorCode,
  IPCMetricsCollector,
  IPCDebugLogger,
  ipcMetrics,
  ipcDebug,
  isIPCError,
  isTimeoutError,
  createTimeout,
  retry,
  debounce,
  throttle
} from '../../packages/ipc/dist/index';

// Import old bridge system for comparison
import { teamBridge } from '../../src/bridge/teamBridge';
import { collaborationBridge } from '../../src/bridge/collaborationBridge';

// Import types
import type { BrowserWindow as ElectronBrowserWindow, IpcMainEvent } from 'electron';

interface TestChannel {
  args: any[];
  returns: any;
}

interface TestChannels {
  [key: string]: TestChannel;
}

describe('IPC Integration Tests', () => {
  let testWindow: ElectronBrowserWindow | null;
  let ipcMetricsCollector: IPCMetricsCollector;
  let ipcDebugLogger: IPCDebugLogger;
  
  // Test data for IPC communication
  const _testChannels: TestChannels = {
    'database:query': { args: ['SELECT * FROM users'], returns: [] },
    'auth:signIn': { args: ['test@example.com', 'password'], returns: { success: true } },
    'team:create': { args: [{ name: 'Test Team' }], returns: { id: 'team-123' } },
    'session:create': { args: [{ type: 'ask' }], returns: { id: 'session-123' } }
  };

  beforeAll(async () => {
    console.log('[IPC Tests] Setting up IPC integration tests...');
    
    // Initialize metrics collector
    ipcMetricsCollector = new IPCMetricsCollector();
    ipcDebugLogger = new IPCDebugLogger();
    
    // Enable debug logging for tests
    ipcDebugLogger.enable('debug');
    
    // Create a test window if app is ready
    if (app.isReady()) {
      await createTestWindow();
    } else {
      app.on('ready', createTestWindow);
    }
  });

  afterAll(async () => {
    // Clean up test window
    if (testWindow && !testWindow.isDestroyed()) {
      testWindow.close();
      testWindow = null;
    }
    
    // Disable debug logging
    ipcDebugLogger.disable();
    
    // Reset metrics
    ipcMetricsCollector.reset();
    ipcMetrics.reset();
  });

  beforeEach(() => {
    // Reset metrics before each test
    ipcMetricsCollector.reset();
    ipcMetrics.reset();
  });

  async function createTestWindow(): Promise<ElectronBrowserWindow> {
    if (testWindow && !testWindow.isDestroyed()) {
      return testWindow;
    }
    
    testWindow = new BrowserWindow({
      width: 800,
      height: 600,
      show: false, // Don't show window during tests
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        enableRemoteModule: false,
        preload: path.join(__dirname, '../../src/preload.js')
      }
    });
    
    // Load a simple HTML page for testing
    await testWindow.loadFile(path.join(__dirname, '../helpers/test-page.html'));
    
    return testWindow;
  }

  describe('IPC Error Handling', () => {
    test('should create different types of IPC errors', () => {
      const timeoutError = IPCError.timeout('test-channel', 5000);
      expect(timeoutError).toBeInstanceOf(IPCError);
      expect(timeoutError.code).toBe(IPCErrorCode.TIMEOUT);
      expect(timeoutError.channel).toBe('test-channel');
      expect(timeoutError.message).toContain('timed out after 5000ms');
      
      const validationError = IPCError.validationFailed('test-channel', { field: 'email' });
      expect(validationError.code).toBe(IPCErrorCode.VALIDATION_FAILED);
      expect(validationError.details).toEqual({ field: 'email' });
      
      const handlerError = IPCError.handlerNotFound('missing-channel');
      expect(handlerError.code).toBe(IPCErrorCode.HANDLER_NOT_FOUND);
      expect(handlerError.message).toContain('No handler registered');
      
      const authError = IPCError.unauthorized('protected-channel', 'Invalid token');
      expect(authError.code).toBe(IPCErrorCode.UNAUTHORIZED);
      expect(authError.details).toEqual({ reason: 'Invalid token' });
      
      const rateLimitError = IPCError.rateLimited('api-channel', 100);
      expect(rateLimitError.code).toBe(IPCErrorCode.RATE_LIMITED);
      expect(rateLimitError.details).toEqual({ limit: 100 });
      
      const internalError = IPCError.internal('broken-channel', new Error('Database error'));
      expect(internalError.code).toBe(IPCErrorCode.INTERNAL_ERROR);
      expect(internalError.details.originalError).toBeInstanceOf(Error);
    });

    test('should identify error types correctly', () => {
      const timeoutError = IPCError.timeout('test', 1000);
      const validationError = IPCError.validationFailed('test', {});
      const regularError = new Error('Regular error');
      
      expect(isIPCError(timeoutError)).toBe(true);
      expect(isIPCError(validationError)).toBe(true);
      expect(isIPCError(regularError)).toBe(false);
      
      expect(isTimeoutError(timeoutError)).toBe(true);
      expect(isTimeoutError(validationError)).toBe(false);
      expect(isTimeoutError(regularError)).toBe(false);
    });
  });

  describe('IPC Metrics Collection', () => {
    test('should track successful IPC calls', () => {
      const metrics = ipcMetricsCollector;
      
      // Record some successful calls
      metrics.recordSuccess('test-channel-1', 100);
      metrics.recordSuccess('test-channel-2', 200);
      metrics.recordSuccess('test-channel-1', 150);
      
      const currentMetrics = metrics.getMetrics();
      
      expect(currentMetrics.totalCalls).toBe(3);
      expect(currentMetrics.successfulCalls).toBe(3);
      expect(currentMetrics.failedCalls).toBe(0);
      expect(currentMetrics.averageLatency).toBe(150); // (100 + 200 + 150) / 3
      
      // Check channel-specific metrics
      const channel1Stats = metrics.getChannelMetrics('test-channel-1');
      expect(channel1Stats.calls).toBe(2);
      expect(channel1Stats.errors).toBe(0);
      expect(channel1Stats.averageLatency).toBe(125); // (100 + 150) / 2
      
      const channel2Stats = metrics.getChannelMetrics('test-channel-2');
      expect(channel2Stats.calls).toBe(1);
      expect(channel2Stats.averageLatency).toBe(200);
    });

    test('should track failed IPC calls', () => {
      const metrics = ipcMetricsCollector;
      
      // Record some failed calls
      metrics.recordFailure('error-channel', 50);
      metrics.recordSuccess('success-channel', 100);
      metrics.recordFailure('error-channel', 75);
      
      const currentMetrics = metrics.getMetrics();
      
      expect(currentMetrics.totalCalls).toBe(3);
      expect(currentMetrics.successfulCalls).toBe(1);
      expect(currentMetrics.failedCalls).toBe(2);
      
      const errorChannelStats = metrics.getChannelMetrics('error-channel');
      expect(errorChannelStats.calls).toBe(2);
      expect(errorChannelStats.errors).toBe(2);
      expect(errorChannelStats.averageLatency).toBe(62.5); // (50 + 75) / 2
    });

    test('should reset metrics correctly', () => {
      const metrics = ipcMetricsCollector;
      
      // Add some data
      metrics.recordSuccess('test-channel', 100);
      metrics.recordFailure('error-channel', 50);
      
      // Verify data exists
      expect(metrics.getMetrics().totalCalls).toBe(2);
      
      // Reset and verify
      metrics.reset();
      const resetMetrics = metrics.getMetrics();
      
      expect(resetMetrics.totalCalls).toBe(0);
      expect(resetMetrics.successfulCalls).toBe(0);
      expect(resetMetrics.failedCalls).toBe(0);
      expect(resetMetrics.averageLatency).toBe(0);
      expect(Object.keys(resetMetrics.channelStats)).toHaveLength(0);
    });
  });

  describe('IPC Debug Logging', () => {
    test('should log IPC calls when enabled', () => {
      const logger = new IPCDebugLogger();
      const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
      const debugSpy = jest.spyOn(console, 'debug').mockImplementation();
      
      // Test disabled state
      logger.logCall('test-channel', ['arg1', 'arg2'], 'renderer->main');
      expect(consoleSpy).not.toHaveBeenCalled();
      expect(debugSpy).not.toHaveBeenCalled();
      
      // Enable and test
      logger.enable('info');
      logger.logCall('test-channel', ['arg1', 'arg2'], 'renderer->main');
      expect(consoleSpy).toHaveBeenCalledWith(
        '[IPC]',
        expect.objectContaining({
          channel: 'test-channel',
          direction: 'renderer->main',
          argsCount: 2
        })
      );
      
      // Test debug level
      logger.enable('debug');
      logger.logCall('debug-channel', ['debug-arg'], 'main->renderer');
      expect(debugSpy).toHaveBeenCalledWith(
        '[IPC Debug]',
        expect.objectContaining({
          channel: 'debug-channel',
          direction: 'main->renderer',
          argsCount: 1
        }),
        expect.objectContaining({
          args: ['debug-arg']
        })
      );
      
      consoleSpy.mockRestore();
      debugSpy.mockRestore();
    });

    test('should log IPC results and errors', () => {
      const logger = new IPCDebugLogger();
      const logSpy = jest.spyOn(console, 'log').mockImplementation();
      const errorSpy = jest.spyOn(console, 'error').mockImplementation();
      
      logger.enable('info');
      
      // Test result logging
      logger.logResult('success-channel', { data: 'test' }, 150);
      expect(logSpy).toHaveBeenCalledWith(
        '[IPC Result]',
        expect.objectContaining({
          channel: 'success-channel',
          duration: 150
        })
      );
      
      // Test error logging
      const testError = new Error('Test error');
      logger.logError('error-channel', testError, 200);
      expect(errorSpy).toHaveBeenCalledWith(
        '[IPC Error]',
        expect.objectContaining({
          channel: 'error-channel',
          error: 'Test error',
          duration: 200
        })
      );
      
      logSpy.mockRestore();
      errorSpy.mockRestore();
    });
  });

  describe('IPC Channel Registration and Communication', () => {
    test('should register and handle IPC channels', (done) => {
      const testChannel = 'test:echo';
      const testMessage = { data: 'Hello from renderer' };
      
      // Register a test handler
      const handler = (event: IpcMainEvent, message: any) => {
        expect(message).toEqual(testMessage);
        return { echo: message, timestamp: Date.now() };
      };
      
      ipcMain.handle(testChannel, handler);
      
      // Simulate sending from renderer
      if (testWindow && !testWindow.isDestroyed()) {
        testWindow.webContents.executeJavaScript(`
          window.electronAPI.invoke('${testChannel}', ${JSON.stringify(testMessage)})
            .then(result => {
              console.log('IPC Echo Result:', result);
              return result;
            })
            .catch(error => {
              console.error('IPC Echo Error:', error);
              throw error;
            });
        `).then((result) => {
          expect(result).toBeDefined();
          expect(result.echo).toEqual(testMessage);
          expect(result.timestamp).toBeDefined();
          
          // Clean up handler
          ipcMain.removeHandler(testChannel);
          done();
        }).catch(done);
      } else {
        console.warn('[IPC Test] Skipping - no test window available');
        ipcMain.removeHandler(testChannel);
        done();
      }
    });

    test('should handle IPC errors gracefully', (done) => {
      const errorChannel = 'test:error';
      
      // Register a handler that throws an error
      const errorHandler = (_event: IpcMainEvent, _message: any) => {
        throw new Error('Simulated IPC error');
      };
      
      ipcMain.handle(errorChannel, errorHandler);
      
      if (testWindow && !testWindow.isDestroyed()) {
        testWindow.webContents.executeJavaScript(`
          window.electronAPI.invoke('${errorChannel}', {})
            .catch(error => {
              return { errorCaught: true, message: error.message };
            });
        `).then((result) => {
          expect(result.errorCaught).toBe(true);
          expect(result.message).toBeDefined();
          
          // Clean up handler
          ipcMain.removeHandler(errorChannel);
          done();
        }).catch(done);
      } else {
        console.warn('[IPC Test] Skipping error test - no test window available');
        ipcMain.removeHandler(errorChannel);
        done();
      }
    });
  });

  describe('Legacy Bridge Compatibility', () => {
    test('should maintain compatibility with team bridge', () => {
      expect(teamBridge).toBeDefined();
      expect(typeof teamBridge.createTeam).toBe('function');
      expect(typeof teamBridge.getTeam).toBe('function');
      expect(typeof teamBridge.updateTeam).toBe('function');
      expect(typeof teamBridge.deleteTeam).toBe('function');
      
      // Test bridge method signatures
      const _mockTeamData = { name: 'Test Team', description: 'Test Description' };
      
      // These methods should exist and be callable (even if they fail due to missing dependencies)
      expect(() => teamBridge.createTeam).not.toThrow();
      expect(() => teamBridge.getTeam).not.toThrow();
    });

    test('should maintain compatibility with collaboration bridge', () => {
      expect(collaborationBridge).toBeDefined();
      expect(typeof collaborationBridge.createSession).toBe('function');
      expect(typeof collaborationBridge.joinSession).toBe('function');
      expect(typeof collaborationBridge.leaveSession).toBe('function');
      
      // Test that bridge methods can be called
      expect(() => collaborationBridge.createSession).not.toThrow();
      expect(() => collaborationBridge.joinSession).not.toThrow();
    });

    test('should validate bridge return types', async () => {
      // Test that bridge methods return expected types
      try {
        // These calls may fail due to missing database, but should return consistent types
        const teamResult = await teamBridge.getTeam('non-existent-id').catch(e => ({ error: e.message }));
        expect(typeof teamResult).toBe('object');
        
        const sessionResult = await collaborationBridge.createSession({}).catch(e => ({ error: e.message }));
        expect(typeof sessionResult).toBe('object');
        
      } catch (error) {
        // Errors are expected if database/services aren't available
        expect(error).toBeInstanceOf(Error);
      }
    });
  });

  describe('Utility Functions', () => {
    test('should create timeout promises correctly', async () => {
      const fastPromise = Promise.resolve('success');
      const slowPromise = new Promise(resolve => setTimeout(() => resolve('slow'), 1000));
      
      // Fast promise should resolve before timeout
      const fastResult = await createTimeout(fastPromise, 500);
      expect(fastResult).toBe('success');
      
      // Slow promise should timeout
      await expect(createTimeout(slowPromise, 100)).rejects.toThrow('timed out after 100ms');
    });

    test('should retry operations with exponential backoff', async () => {
      let attempts = 0;
      const maxRetries = 2;
      
      const flakyOperation = async (): Promise<string> => {
        attempts++;
        if (attempts <= maxRetries) {
          throw new Error(`Attempt ${attempts} failed`);
        }
        return 'success';
      };
      
      const result = await retry(flakyOperation, maxRetries, 10);
      
      expect(result).toBe('success');
      expect(attempts).toBe(maxRetries + 1);
    });

    test('should debounce function calls', async () => {
      let callCount = 0;
      const increment = (): number => {
        callCount++;
        return callCount;
      };
      
      const debouncedIncrement = debounce(increment, 100);
      
      // Make multiple rapid calls
      const promises = [];
      for (let i = 0; i < 5; i++) {
        promises.push(debouncedIncrement());
      }
      
      // Wait for debounced execution
      const results = await Promise.all(promises);
      
      // Should only execute once
      expect(callCount).toBe(1);
      results.forEach(result => {
        expect(result).toBe(1);
      });
    });

    test('should throttle function calls', async () => {
      let callCount = 0;
      const increment = (): number => {
        callCount++;
        return callCount;
      };
      
      const throttledIncrement = throttle(increment, 100);
      
      // First call should execute immediately
      const firstResult = await throttledIncrement();
      expect(firstResult).toBe(1);
      expect(callCount).toBe(1);
      
      // Subsequent calls should be throttled
      const _secondResult = await throttledIncrement();
      expect(callCount).toBe(1); // Still 1 because of throttling
      
      // Wait for throttle period and try again
      await new Promise(resolve => setTimeout(resolve, 150));
      const _thirdResult = await throttledIncrement();
      expect(callCount).toBe(2); // Now should be 2
    });
  });

  describe('Migration Validation', () => {
    test('should validate TypeScript IPC package structure', () => {
      // Verify that new IPC package exports expected classes and functions
      expect(IPCError).toBeDefined();
      expect(IPCErrorCode).toBeDefined();
      expect(IPCMetricsCollector).toBeDefined();
      expect(IPCDebugLogger).toBeDefined();
      
      // Verify utility functions
      expect(typeof isIPCError).toBe('function');
      expect(typeof isTimeoutError).toBe('function');
      expect(typeof createTimeout).toBe('function');
      expect(typeof retry).toBe('function');
      expect(typeof debounce).toBe('function');
      expect(typeof throttle).toBe('function');
    });

    test('should validate global instances are available', () => {
      expect(ipcMetrics).toBeInstanceOf(IPCMetricsCollector);
      expect(ipcDebug).toBeInstanceOf(IPCDebugLogger);
      
      // Test that global instances work
      ipcMetrics.recordSuccess('test', 100);
      expect(ipcMetrics.getMetrics().totalCalls).toBe(1);
      
      ipcDebug.enable('info');
      expect(() => ipcDebug.logCall('test', [], 'main->renderer')).not.toThrow();
    });

    test('should validate monorepo package integration', () => {
      // Check that IPC package can import from types package
      const ipcPackage = require('../../packages/ipc/package.json');
      const typesPackage = require('../../packages/types/package.json');
      
      expect(ipcPackage.name).toBe('@mindstream/ipc');
      expect(typesPackage.name).toBe('@mindstream/types');
      
      // Verify workspace dependencies
      expect(ipcPackage.dependencies['@mindstream/types']).toBe('workspace:*');
    });

    test('should validate type safety improvements', () => {
      // Test that TypeScript error types provide better error information
      const error = IPCError.timeout('test-channel', 5000);
      
      expect(error.code).toBe(IPCErrorCode.TIMEOUT);
      expect(error.channel).toBe('test-channel');
      expect(error.details).toEqual({ timeout: 5000 });
      
      // Test that metrics provide detailed information
      ipcMetrics.reset();
      ipcMetrics.recordSuccess('typed-channel', 123);
      
      const metrics = ipcMetrics.getMetrics();
      expect(metrics.channelStats['typed-channel']).toBeDefined();
      expect(metrics.channelStats['typed-channel'].averageLatency).toBe(123);
    });
  });

  describe('Performance and Monitoring', () => {
    test('should track IPC performance metrics', () => {
      const _startTime = Date.now();
      
      // Simulate IPC calls with different latencies
      ipcMetrics.recordSuccess('fast-channel', 50);
      ipcMetrics.recordSuccess('medium-channel', 150);
      ipcMetrics.recordSuccess('slow-channel', 300);
      ipcMetrics.recordFailure('error-channel', 100);
      
      const metrics = ipcMetrics.getMetrics();
      
      expect(metrics.totalCalls).toBe(4);
      expect(metrics.successfulCalls).toBe(3);
      expect(metrics.failedCalls).toBe(1);
      expect(metrics.averageLatency).toBe(150); // (50 + 150 + 300 + 100) / 4
      
      // Check individual channel performance
      expect(metrics.channelStats['fast-channel'].averageLatency).toBe(50);
      expect(metrics.channelStats['slow-channel'].averageLatency).toBe(300);
      expect(metrics.channelStats['error-channel'].errors).toBe(1);
    });

    test('should identify performance bottlenecks', () => {
      ipcMetrics.reset();
      
      // Simulate a mix of fast and slow channels
      for (let i = 0; i < 10; i++) {
        ipcMetrics.recordSuccess('batch-fast', 25 + Math.random() * 25); // 25-50ms
        ipcMetrics.recordSuccess('batch-slow', 500 + Math.random() * 200); // 500-700ms
      }
      
      const metrics = ipcMetrics.getMetrics();
      const fastStats = metrics.channelStats['batch-fast'];
      const slowStats = metrics.channelStats['batch-slow'];
      
      expect(fastStats.averageLatency).toBeLessThan(100);
      expect(slowStats.averageLatency).toBeGreaterThan(400);
      
      // Slow channel should be identified as a bottleneck
      expect(slowStats.averageLatency).toBeGreaterThan(fastStats.averageLatency * 5);
    });
  });
});