/**
 * @mindstream/ipc - Type-safe IPC communication for MindStream Glass
 * 
 * Provides type-safe wrappers for Electron IPC communication with automatic
 * validation, error handling, and developer experience improvements.
 */

// Main process exports
export * from './main';

// Renderer process exports  
export * from './renderer';

// Re-export types for convenience
export type {
  IPCChannelMap,
  IPCChannelName,
  IPCChannelArgs,
  IPCChannelReturn,
  IPCEventMap,
  IPCEventName,
  IPCEventData,
  PlatformInfo,
} from '@mindstream/types';

// =============================================================================
// Common Utilities
// =============================================================================

/**
 * IPC error codes
 */
export enum IPCErrorCode {
  TIMEOUT = 'IPC_TIMEOUT',
  VALIDATION_FAILED = 'IPC_VALIDATION_FAILED',
  HANDLER_NOT_FOUND = 'IPC_HANDLER_NOT_FOUND',
  UNAUTHORIZED = 'IPC_UNAUTHORIZED',
  RATE_LIMITED = 'IPC_RATE_LIMITED',
  INTERNAL_ERROR = 'IPC_INTERNAL_ERROR',
}

/**
 * Base IPC error class
 */
export class IPCError extends Error {
  public readonly code: IPCErrorCode;
  public readonly channel?: string;
  public readonly details?: unknown;
  
  constructor(
    code: IPCErrorCode,
    message: string,
    channel?: string,
    details?: unknown
  ) {
    super(message);
    this.name = 'IPCError';
    this.code = code;
    this.channel = channel;
    this.details = details;
  }
  
  /**
   * Create a timeout error
   */
  static timeout(channel: string, timeout: number): IPCError {
    return new IPCError(
      IPCErrorCode.TIMEOUT,
      `IPC call to ${channel} timed out after ${timeout}ms`,
      channel,
      { timeout }
    );
  }
  
  /**
   * Create a validation error
   */
  static validationFailed(channel: string, details: unknown): IPCError {
    return new IPCError(
      IPCErrorCode.VALIDATION_FAILED,
      `Validation failed for IPC channel ${channel}`,
      channel,
      details
    );
  }
  
  /**
   * Create a handler not found error
   */
  static handlerNotFound(channel: string): IPCError {
    return new IPCError(
      IPCErrorCode.HANDLER_NOT_FOUND,
      `No handler registered for IPC channel ${channel}`,
      channel
    );
  }
  
  /**
   * Create an unauthorized error
   */
  static unauthorized(channel: string, reason?: string): IPCError {
    return new IPCError(
      IPCErrorCode.UNAUTHORIZED,
      `Unauthorized access to IPC channel ${channel}${reason ? `: ${reason}` : ''}`,
      channel,
      { reason }
    );
  }
  
  /**
   * Create a rate limited error
   */
  static rateLimited(channel: string, limit: number): IPCError {
    return new IPCError(
      IPCErrorCode.RATE_LIMITED,
      `Rate limit exceeded for IPC channel ${channel} (limit: ${limit} requests/minute)`,
      channel,
      { limit }
    );
  }
  
  /**
   * Create an internal error
   */
  static internal(channel: string, originalError: Error): IPCError {
    return new IPCError(
      IPCErrorCode.INTERNAL_ERROR,
      `Internal error in IPC channel ${channel}: ${originalError.message}`,
      channel,
      { originalError }
    );
  }
}

/**
 * IPC performance metrics
 */
export interface IPCMetrics {
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
  averageLatency: number;
  channelStats: Record<string, {
    calls: number;
    errors: number;
    averageLatency: number;
    lastCall: number;
  }>;
}

/**
 * IPC metrics collector
 */
export class IPCMetricsCollector {
  private metrics: IPCMetrics = {
    totalCalls: 0,
    successfulCalls: 0,
    failedCalls: 0,
    averageLatency: 0,
    channelStats: {},
  };
  
  private latencySum = 0;
  
  /**
   * Record a successful IPC call
   */
  recordSuccess(channel: string, latency: number): void {
    this.metrics.totalCalls++;
    this.metrics.successfulCalls++;
    this.latencySum += latency;
    this.metrics.averageLatency = this.latencySum / this.metrics.totalCalls;
    
    this.updateChannelStats(channel, latency, false);
  }
  
  /**
   * Record a failed IPC call
   */
  recordFailure(channel: string, latency: number): void {
    this.metrics.totalCalls++;
    this.metrics.failedCalls++;
    this.latencySum += latency;
    this.metrics.averageLatency = this.latencySum / this.metrics.totalCalls;
    
    this.updateChannelStats(channel, latency, true);
  }
  
  /**
   * Get current metrics
   */
  getMetrics(): IPCMetrics {
    return { ...this.metrics };
  }
  
  /**
   * Reset metrics
   */
  reset(): void {
    this.metrics = {
      totalCalls: 0,
      successfulCalls: 0,
      failedCalls: 0,
      averageLatency: 0,
      channelStats: {},
    };
    this.latencySum = 0;
  }
  
  /**
   * Get metrics for a specific channel
   */
  getChannelMetrics(channel: string) {
    return this.metrics.channelStats[channel] || {
      calls: 0,
      errors: 0,
      averageLatency: 0,
      lastCall: 0,
    };
  }
  
  private updateChannelStats(channel: string, latency: number, isError: boolean): void {
    if (!this.metrics.channelStats[channel]) {
      this.metrics.channelStats[channel] = {
        calls: 0,
        errors: 0,
        averageLatency: 0,
        lastCall: 0,
      };
    }
    
    const stats = this.metrics.channelStats[channel];
    const oldCalls = stats.calls;
    const oldLatencySum = stats.averageLatency * oldCalls;
    
    stats.calls++;
    stats.averageLatency = (oldLatencySum + latency) / stats.calls;
    stats.lastCall = Date.now();
    
    if (isError) {
      stats.errors++;
    }
  }
}

/**
 * Global metrics collector instance
 */
export const ipcMetrics = new IPCMetricsCollector();

// =============================================================================
// Development Utilities
// =============================================================================

/**
 * IPC debug logger
 */
export class IPCDebugLogger {
  private enabled = false;
  private logLevel: 'debug' | 'info' | 'warn' | 'error' = 'info';
  
  /**
   * Enable debug logging
   */
  enable(logLevel: 'debug' | 'info' | 'warn' | 'error' = 'info'): void {
    this.enabled = true;
    this.logLevel = logLevel;
  }
  
  /**
   * Disable debug logging
   */
  disable(): void {
    this.enabled = false;
  }
  
  /**
   * Log IPC call
   */
  logCall(channel: string, args: unknown[], direction: 'main->renderer' | 'renderer->main'): void {
    if (!this.enabled) return;
    
    const logData = {
      channel,
      direction,
      argsCount: args.length,
      timestamp: new Date().toISOString(),
    };
    
    if (this.logLevel === 'debug') {
      console.debug('[IPC Debug]', logData, { args });
    } else {
      console.log('[IPC]', logData);
    }
  }
  
  /**
   * Log IPC result
   */
  logResult(channel: string, result: unknown, duration: number): void {
    if (!this.enabled) return;
    
    const logData = {
      channel,
      duration,
      timestamp: new Date().toISOString(),
    };
    
    console.log('[IPC Result]', logData);
  }
  
  /**
   * Log IPC error
   */
  logError(channel: string, error: Error, duration: number): void {
    if (!this.enabled) return;
    
    const logData = {
      channel,
      error: error.message,
      duration,
      timestamp: new Date().toISOString(),
    };
    
    console.error('[IPC Error]', logData);
  }
}

/**
 * Global debug logger instance
 */
export const ipcDebug = new IPCDebugLogger();

// =============================================================================
// Type Guards
// =============================================================================

/**
 * Check if an error is an IPC error
 */
export function isIPCError(error: unknown): error is IPCError {
  return error instanceof IPCError;
}

/**
 * Check if an error is a timeout error
 */
export function isTimeoutError(error: unknown): boolean {
  return isIPCError(error) && error.code === IPCErrorCode.TIMEOUT;
}

/**
 * Check if an error is a validation error
 */
export function isValidationError(error: unknown): boolean {
  return isIPCError(error) && error.code === IPCErrorCode.VALIDATION_FAILED;
}

/**
 * Check if an error is an authorization error
 */
export function isAuthorizationError(error: unknown): boolean {
  return isIPCError(error) && error.code === IPCErrorCode.UNAUTHORIZED;
}

/**
 * Check if an error is a rate limiting error
 */
export function isRateLimitError(error: unknown): boolean {
  return isIPCError(error) && error.code === IPCErrorCode.RATE_LIMITED;
}

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Create a promise that rejects after a timeout
 */
export function createTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeoutId = setTimeout(() => {
      reject(new Error(`Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    
    promise
      .then(result => {
        clearTimeout(timeoutId);
        resolve(result);
      })
      .catch(error => {
        clearTimeout(timeoutId);
        reject(error);
      });
  });
}

/**
 * Retry a function with exponential backoff
 */
export async function retry<T>(
  fn: () => Promise<T>,
  maxRetries: number = 3,
  baseDelay: number = 1000
): Promise<T> {
  let lastError: Error;
  
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error as Error;
      
      if (attempt < maxRetries) {
        const delay = baseDelay * Math.pow(2, attempt);
        await new Promise(resolve => setTimeout(resolve, delay));
      }
    }
  }
  
  throw lastError!;
}

/**
 * Create a debounced function
 */
export function debounce<T extends (...args: any[]) => any>(
  fn: T,
  delay: number
): T {
  let timeoutId: NodeJS.Timeout;
  
  return ((...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    return new Promise((resolve, reject) => {
      timeoutId = setTimeout(async () => {
        try {
          const result = await fn(...args);
          resolve(result);
        } catch (error) {
          reject(error);
        }
      }, delay);
    });
  }) as T;
}

/**
 * Create a throttled function
 */
export function throttle<T extends (...args: any[]) => any>(
  fn: T,
  delay: number
): T {
  let lastCall = 0;
  let timeoutId: NodeJS.Timeout;
  
  return ((...args: Parameters<T>) => {
    const now = Date.now();
    const timeSinceLastCall = now - lastCall;
    
    if (timeSinceLastCall >= delay) {
      lastCall = now;
      return fn(...args);
    }
    
    return new Promise((resolve, reject) => {
      clearTimeout(timeoutId);
      
      timeoutId = setTimeout(async () => {
        lastCall = Date.now();
        try {
          const result = await fn(...args);
          resolve(result);
        } catch (error) {
          reject(error);
        }
      }, delay - timeSinceLastCall);
    });
  }) as T;
}