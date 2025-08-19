/**
 * Sync Error Handler Service
 * 
 * Provides comprehensive error handling, retry logic, and recovery mechanisms
 * for cloud synchronization operations.
 */

import { EventEmitter } from 'events';
import Store from 'electron-store';

// Error types
export enum SyncErrorType {
  NETWORK_ERROR = 'network_error',
  AUTHENTICATION_ERROR = 'authentication_error',
  PERMISSION_ERROR = 'permission_error',
  VALIDATION_ERROR = 'validation_error',
  CONFLICT_ERROR = 'conflict_error',
  QUOTA_ERROR = 'quota_error',
  TIMEOUT_ERROR = 'timeout_error',
  DATABASE_ERROR = 'database_error',
  UNKNOWN_ERROR = 'unknown_error',
}

// Error severity levels
export enum ErrorSeverity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high',
  CRITICAL = 'critical',
}

// Retry strategy types
export enum RetryStrategy {
  EXPONENTIAL_BACKOFF = 'exponential_backoff',
  LINEAR_BACKOFF = 'linear_backoff',
  FIXED_DELAY = 'fixed_delay',
  IMMEDIATE = 'immediate',
  NO_RETRY = 'no_retry',
}

// Error context interface
export interface ErrorContext {
  operation: string;
  table?: string;
  recordId?: string;
  userId?: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

// Sync error interface
export interface SyncError {
  id: string;
  type: SyncErrorType;
  severity: ErrorSeverity;
  message: string;
  originalError: Error;
  context: ErrorContext;
  timestamp: number;
  retryCount: number;
  maxRetries: number;
  retryStrategy: RetryStrategy;
  nextRetryAt?: number;
  resolved: boolean;
  resolvedAt?: number;
  resolutionMethod?: string;
}

// Error handler configuration
export interface ErrorHandlerConfig {
  maxErrorHistory: number;
  defaultMaxRetries: number;
  retryDelays: {
    [key in RetryStrategy]: number[];
  };
  errorReporting: {
    enabled: boolean;
    endpoint?: string;
    includeStackTrace: boolean;
    includeUserData: boolean;
  };
  autoRecovery: {
    enabled: boolean;
    strategies: string[];
  };
}

// Error statistics
export interface ErrorStats {
  totalErrors: number;
  errorsByType: Record<SyncErrorType, number>;
  errorsBySeverity: Record<ErrorSeverity, number>;
  resolvedErrors: number;
  unresolvedErrors: number;
  averageResolutionTime: number;
  mostCommonError: SyncErrorType;
}

// Recovery strategy interface
export interface RecoveryStrategy {
  name: string;
  canHandle: (error: SyncError) => boolean;
  recover: (error: SyncError) => Promise<boolean>;
  priority: number;
}

/**
 * Sync Error Handler Service
 * 
 * Provides comprehensive error handling with automatic recovery,
 * intelligent retry logic, and detailed error reporting.
 */
export class SyncErrorHandler extends EventEmitter {
  private store: Store<Record<string, any>>;
  private errors: SyncError[] = [];
  private recoveryStrategies: RecoveryStrategy[] = [];
  private retryTimers: Map<string, NodeJS.Timeout> = new Map();

  private config: ErrorHandlerConfig = {
    maxErrorHistory: 1000,
    defaultMaxRetries: 3,
    retryDelays: {
      [RetryStrategy.EXPONENTIAL_BACKOFF]: [1000, 2000, 4000, 8000, 16000],
      [RetryStrategy.LINEAR_BACKOFF]: [1000, 2000, 3000, 4000, 5000],
      [RetryStrategy.FIXED_DELAY]: [5000, 5000, 5000, 5000, 5000],
      [RetryStrategy.IMMEDIATE]: [0, 0, 0, 0, 0],
      [RetryStrategy.NO_RETRY]: [],
    },
    errorReporting: {
      enabled: true,
      includeStackTrace: true,
      includeUserData: false,
    },
    autoRecovery: {
      enabled: true,
      strategies: ['reconnect', 'refresh-auth', 'fallback-local'],
    },
  };

  private stats: ErrorStats = {
    totalErrors: 0,
    errorsByType: {} as Record<SyncErrorType, number>,
    errorsBySeverity: {} as Record<ErrorSeverity, number>,
    resolvedErrors: 0,
    unresolvedErrors: 0,
    averageResolutionTime: 0,
    mostCommonError: SyncErrorType.UNKNOWN_ERROR,
  };

  constructor(customConfig?: Partial<ErrorHandlerConfig>) {
    super();
    
    this.store = new Store({
      name: 'sync-error-handler',
      defaults: {
        errors: [],
        stats: this.stats,
      },
    }) as unknown as Store<Record<string, any>>;

    if (customConfig) {
      this.config = { ...this.config, ...customConfig };
    }

    // Initialize error type and severity counters
    this.initializeStats();

    // Load persisted errors and stats
    this.loadPersistedState();

    // Register default recovery strategies
    this.registerDefaultRecoveryStrategies();
  }

  /**
   * Handle a synchronization error
   */
  async handleError(
    error: Error,
    context: ErrorContext,
    options: {
      maxRetries?: number;
      retryStrategy?: RetryStrategy;
      autoRecover?: boolean;
    } = {}
  ): Promise<SyncError> {
    const syncError: SyncError = {
      id: this.generateErrorId(),
      type: this.classifyError(error),
      severity: this.determineSeverity(error, context),
      message: error.message,
      originalError: error,
      context,
      timestamp: Date.now(),
      retryCount: 0,
      maxRetries: options.maxRetries ?? this.config.defaultMaxRetries,
      retryStrategy: options.retryStrategy ?? this.determineRetryStrategy(error),
      resolved: false,
    };

    // Add to error history
    this.addError(syncError);

    // Update statistics
    this.updateStats(syncError);

    // Emit error event
    this.emit('error', syncError);

    // Log error
    this.logError(syncError);

    // Attempt auto-recovery if enabled
    if (this.config.autoRecovery.enabled && (options.autoRecover !== false)) {
      await this.attemptAutoRecovery(syncError);
    }

    // Schedule retry if applicable
    if (syncError.retryStrategy !== RetryStrategy.NO_RETRY && syncError.maxRetries > 0) {
      this.scheduleRetry(syncError);
    }

    return syncError;
  }

  /**
   * Retry a failed operation
   */
  async retryOperation(errorId: string, retryFunction: () => Promise<void>): Promise<boolean> {
    const error = this.errors.find(e => e.id === errorId);
    if (!error || error.resolved) {
      return false;
    }

    error.retryCount++;
    this.emit('retry-attempt', error);

    try {
      await retryFunction();
      
      // Operation succeeded, mark error as resolved
      await this.resolveError(errorId, 'retry-success');
      return true;
      
    } catch (retryError) {
      this.emit('retry-failed', { error, retryError });
      
      // Check if we should continue retrying
      if (error.retryCount < error.maxRetries) {
        this.scheduleRetry(error);
      } else {
        this.emit('retry-exhausted', error);
        error.resolved = true;
        error.resolvedAt = Date.now();
        error.resolutionMethod = 'retry-exhausted';
      }
      
      return false;
    }
  }

  /**
   * Resolve an error
   */
  async resolveError(errorId: string, resolutionMethod: string): Promise<boolean> {
    const error = this.errors.find(e => e.id === errorId);
    if (!error || error.resolved) {
      return false;
    }

    error.resolved = true;
    error.resolvedAt = Date.now();
    error.resolutionMethod = resolutionMethod;

    // Cancel any pending retry
    const timer = this.retryTimers.get(errorId);
    if (timer) {
      clearTimeout(timer);
      this.retryTimers.delete(errorId);
    }

    // Update statistics
    this.stats.resolvedErrors++;
    this.stats.unresolvedErrors--;
    
    if (error.resolvedAt) {
      const resolutionTime = error.resolvedAt - error.timestamp;
      this.stats.averageResolutionTime = 
        (this.stats.averageResolutionTime * (this.stats.resolvedErrors - 1) + resolutionTime) /
        this.stats.resolvedErrors;
    }

    this.emit('error-resolved', error);
    this.persistState();
    
    return true;
  }

  /**
   * Get all errors
   */
  getErrors(filter?: {
    type?: SyncErrorType;
    severity?: ErrorSeverity;
    resolved?: boolean;
    userId?: string;
  }): SyncError[] {
    let filteredErrors = [...this.errors];

    if (filter) {
      if (filter.type) {
        filteredErrors = filteredErrors.filter(e => e.type === filter.type);
      }
      if (filter.severity) {
        filteredErrors = filteredErrors.filter(e => e.severity === filter.severity);
      }
      if (filter.resolved !== undefined) {
        filteredErrors = filteredErrors.filter(e => e.resolved === filter.resolved);
      }
      if (filter.userId) {
        filteredErrors = filteredErrors.filter(e => e.context.userId === filter.userId);
      }
    }

    return filteredErrors;
  }

  /**
   * Get error statistics
   */
  getStats(): ErrorStats {
    return { ...this.stats };
  }

  /**
   * Clear resolved errors older than specified age
   */
  clearOldErrors(maxAge: number = 24 * 60 * 60 * 1000): number { // Default: 24 hours
    const cutoffTime = Date.now() - maxAge;
    const initialCount = this.errors.length;
    
    this.errors = this.errors.filter(error => {
      if (error.resolved && error.resolvedAt && error.resolvedAt < cutoffTime) {
        return false;
      }
      return true;
    });

    const removedCount = initialCount - this.errors.length;
    if (removedCount > 0) {
      this.persistState();
      this.emit('errors-cleared', { count: removedCount });
    }

    return removedCount;
  }

  /**
   * Register a custom recovery strategy
   */
  registerRecoveryStrategy(strategy: RecoveryStrategy): void {
    this.recoveryStrategies.push(strategy);
    this.recoveryStrategies.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Get error by ID
   */
  getError(errorId: string): SyncError | undefined {
    return this.errors.find(e => e.id === errorId);
  }

  /**
   * Export errors for debugging
   */
  exportErrors(): string {
    return JSON.stringify({
      errors: this.errors,
      stats: this.stats,
      timestamp: Date.now(),
    }, null, 2);
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    // Clear all pending retry timers
    for (const timer of this.retryTimers.values()) {
      clearTimeout(timer);
    }
    this.retryTimers.clear();

    // Persist final state
    this.persistState();

    this.emit('cleanup');
  }

  // Private methods

  /**
   * Generate unique error ID
   */
  private generateErrorId(): string {
    return `err_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Classify error type
   */
  private classifyError(error: Error): SyncErrorType {
    const message = error.message.toLowerCase();
    
    if (message.includes('network') || message.includes('connection') || message.includes('fetch')) {
      return SyncErrorType.NETWORK_ERROR;
    }
    if (message.includes('auth') || message.includes('unauthorized') || message.includes('token')) {
      return SyncErrorType.AUTHENTICATION_ERROR;
    }
    if (message.includes('permission') || message.includes('forbidden') || message.includes('access')) {
      return SyncErrorType.PERMISSION_ERROR;
    }
    if (message.includes('validation') || message.includes('invalid') || message.includes('required')) {
      return SyncErrorType.VALIDATION_ERROR;
    }
    if (message.includes('conflict') || message.includes('duplicate') || message.includes('version')) {
      return SyncErrorType.CONFLICT_ERROR;
    }
    if (message.includes('quota') || message.includes('limit') || message.includes('rate')) {
      return SyncErrorType.QUOTA_ERROR;
    }
    if (message.includes('timeout') || message.includes('deadline')) {
      return SyncErrorType.TIMEOUT_ERROR;
    }
    if (message.includes('database') || message.includes('sql') || message.includes('query')) {
      return SyncErrorType.DATABASE_ERROR;
    }
    
    return SyncErrorType.UNKNOWN_ERROR;
  }

  /**
   * Determine error severity
   */
  private determineSeverity(error: Error, context: ErrorContext): ErrorSeverity {
    const errorType = this.classifyError(error);
    
    switch (errorType) {
      case SyncErrorType.AUTHENTICATION_ERROR:
      case SyncErrorType.PERMISSION_ERROR:
        return ErrorSeverity.HIGH;
      
      case SyncErrorType.DATABASE_ERROR:
      case SyncErrorType.CONFLICT_ERROR:
        return ErrorSeverity.MEDIUM;
      
      case SyncErrorType.NETWORK_ERROR:
      case SyncErrorType.TIMEOUT_ERROR:
        return ErrorSeverity.LOW;
      
      case SyncErrorType.VALIDATION_ERROR:
      case SyncErrorType.QUOTA_ERROR:
        return ErrorSeverity.MEDIUM;
      
      default:
        return ErrorSeverity.LOW;
    }
  }

  /**
   * Determine retry strategy based on error type
   */
  private determineRetryStrategy(error: Error): RetryStrategy {
    const errorType = this.classifyError(error);
    
    switch (errorType) {
      case SyncErrorType.NETWORK_ERROR:
      case SyncErrorType.TIMEOUT_ERROR:
        return RetryStrategy.EXPONENTIAL_BACKOFF;
      
      case SyncErrorType.QUOTA_ERROR:
        return RetryStrategy.LINEAR_BACKOFF;
      
      case SyncErrorType.AUTHENTICATION_ERROR:
        return RetryStrategy.FIXED_DELAY;
      
      case SyncErrorType.VALIDATION_ERROR:
      case SyncErrorType.PERMISSION_ERROR:
        return RetryStrategy.NO_RETRY;
      
      default:
        return RetryStrategy.EXPONENTIAL_BACKOFF;
    }
  }

  /**
   * Add error to history
   */
  private addError(error: SyncError): void {
    this.errors.unshift(error);
    
    // Maintain max history size
    if (this.errors.length > this.config.maxErrorHistory) {
      this.errors = this.errors.slice(0, this.config.maxErrorHistory);
    }
    
    this.persistState();
  }

  /**
   * Update error statistics
   */
  private updateStats(error: SyncError): void {
    this.stats.totalErrors++;
    this.stats.unresolvedErrors++;
    this.stats.errorsByType[error.type] = (this.stats.errorsByType[error.type] || 0) + 1;
    this.stats.errorsBySeverity[error.severity] = (this.stats.errorsBySeverity[error.severity] || 0) + 1;
    
    // Update most common error
    let maxCount = 0;
    for (const [type, count] of Object.entries(this.stats.errorsByType)) {
      if (count > maxCount) {
        maxCount = count;
        this.stats.mostCommonError = type as SyncErrorType;
      }
    }
  }

  /**
   * Schedule retry for an error
   */
  private scheduleRetry(error: SyncError): void {
    const delays = this.config.retryDelays[error.retryStrategy];
    const delayIndex = Math.min(error.retryCount, delays.length - 1);
    const delay = delays[delayIndex] || delays[delays.length - 1];
    
    error.nextRetryAt = Date.now() + delay;
    
    const timer = setTimeout(() => {
      this.emit('retry-ready', error);
      this.retryTimers.delete(error.id);
    }, delay);
    
    this.retryTimers.set(error.id, timer);
  }

  /**
   * Attempt automatic recovery
   */
  private async attemptAutoRecovery(error: SyncError): Promise<boolean> {
    for (const strategy of this.recoveryStrategies) {
      if (strategy.canHandle(error)) {
        try {
          const recovered = await strategy.recover(error);
          if (recovered) {
            await this.resolveError(error.id, `auto-recovery-${strategy.name}`);
            this.emit('auto-recovery-success', { error, strategy: strategy.name });
            return true;
          }
        } catch (recoveryError) {
          this.emit('auto-recovery-failed', { error, strategy: strategy.name, recoveryError });
        }
      }
    }
    
    return false;
  }

  /**
   * Register default recovery strategies
   */
  private registerDefaultRecoveryStrategies(): void {
    // Network reconnection strategy
    this.registerRecoveryStrategy({
      name: 'network-reconnect',
      priority: 100,
      canHandle: (error) => error.type === SyncErrorType.NETWORK_ERROR,
      recover: async (error) => {
        // Simple network connectivity check
        try {
          const response = await fetch('https://www.google.com/favicon.ico', { 
            method: 'HEAD',
            mode: 'no-cors',
          });
          return true;
        } catch {
          return false;
        }
      },
    });

    // Authentication refresh strategy
    this.registerRecoveryStrategy({
      name: 'auth-refresh',
      priority: 90,
      canHandle: (error) => error.type === SyncErrorType.AUTHENTICATION_ERROR,
      recover: async (error) => {
        // This would attempt to refresh the authentication token
        // Implementation depends on the auth system
        try {
          // const { supabaseClient } = await import('./supabaseClient');
          // await supabaseClient.refreshSession();
          return false; // Placeholder
        } catch {
          return false;
        }
      },
    });

    // Quota recovery strategy
    this.registerRecoveryStrategy({
      name: 'quota-wait',
      priority: 50,
      canHandle: (error) => error.type === SyncErrorType.QUOTA_ERROR,
      recover: async (error) => {
        // Wait for quota reset (simplified implementation)
        const waitTime = 60000; // 1 minute
        await new Promise(resolve => setTimeout(resolve, waitTime));
        return true;
      },
    });
  }

  /**
   * Log error
   */
  private logError(error: SyncError): void {
    const logLevel = this.getLogLevel(error.severity);
    const message = `[SyncErrorHandler] ${error.type}: ${error.message}`;
    
    switch (logLevel) {
      case 'error':
        console.error(message, error.context);
        break;
      case 'warn':
        console.warn(message, error.context);
        break;
      default:
        console.log(message, error.context);
    }
  }

  /**
   * Get log level for severity
   */
  private getLogLevel(severity: ErrorSeverity): string {
    switch (severity) {
      case ErrorSeverity.CRITICAL:
      case ErrorSeverity.HIGH:
        return 'error';
      case ErrorSeverity.MEDIUM:
        return 'warn';
      default:
        return 'log';
    }
  }

  /**
   * Initialize statistics
   */
  private initializeStats(): void {
    // Initialize error type counters
    for (const type of Object.values(SyncErrorType)) {
      this.stats.errorsByType[type] = 0;
    }
    
    // Initialize severity counters
    for (const severity of Object.values(ErrorSeverity)) {
      this.stats.errorsBySeverity[severity] = 0;
    }
  }

  /**
   * Load persisted state
   */
  private loadPersistedState(): void {
    try {
      const persistedErrors = (this.store.get('errors', []) as SyncError[]) || [];
      const persistedStats = (this.store.get('stats', this.stats) as ErrorStats) || this.stats;
      
      this.errors = persistedErrors;
      this.stats = { ...this.stats, ...persistedStats };
      
      console.log(`[SyncErrorHandler] Loaded ${this.errors.length} persisted errors`);
    } catch (error) {
      console.error('[SyncErrorHandler] Failed to load persisted state:', error);
    }
  }

  /**
   * Persist current state
   */
  private persistState(): void {
    try {
      this.store.set('errors', this.errors);
      this.store.set('stats', this.stats);
    } catch (error) {
      console.error('[SyncErrorHandler] Failed to persist state:', error);
    }
  }
}

// Export singleton instance
export const syncErrorHandler = new SyncErrorHandler();

export default syncErrorHandler;