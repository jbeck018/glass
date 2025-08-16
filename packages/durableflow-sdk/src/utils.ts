/**
 * Utility functions for the Durable-Flow SDK
 */

import { Duration } from './types';

// =================== DURATION UTILITIES ===================

export class DurationUtils {
  /**
   * Create a duration from milliseconds
   */
  static fromMilliseconds(ms: number): Duration {
    const seconds = Math.floor(ms / 1000);
    const nanoseconds = (ms % 1000) * 1_000_000;
    return { seconds, nanoseconds };
  }

  /**
   * Create a duration from seconds
   */
  static fromSeconds(seconds: number): Duration {
    return { seconds: Math.floor(seconds), nanoseconds: 0 };
  }

  /**
   * Create a duration from minutes
   */
  static fromMinutes(minutes: number): Duration {
    return DurationUtils.fromSeconds(minutes * 60);
  }

  /**
   * Create a duration from hours
   */
  static fromHours(hours: number): Duration {
    return DurationUtils.fromMinutes(hours * 60);
  }

  /**
   * Create a duration from days
   */
  static fromDays(days: number): Duration {
    return DurationUtils.fromHours(days * 24);
  }

  /**
   * Convert duration to milliseconds
   */
  static toMilliseconds(duration: Duration): number {
    return duration.seconds * 1000 + Math.floor(duration.nanoseconds / 1_000_000);
  }

  /**
   * Convert duration to seconds
   */
  static toSeconds(duration: Duration): number {
    return duration.seconds + duration.nanoseconds / 1_000_000_000;
  }

  /**
   * Add two durations
   */
  static add(a: Duration, b: Duration): Duration {
    const totalNanoseconds = a.nanoseconds + b.nanoseconds;
    const carrySeconds = Math.floor(totalNanoseconds / 1_000_000_000);
    const nanoseconds = totalNanoseconds % 1_000_000_000;
    const seconds = a.seconds + b.seconds + carrySeconds;
    return { seconds, nanoseconds };
  }

  /**
   * Compare two durations
   */
  static compare(a: Duration, b: Duration): number {
    if (a.seconds !== b.seconds) {
      return a.seconds - b.seconds;
    }
    return a.nanoseconds - b.nanoseconds;
  }

  /**
   * Check if duration is zero
   */
  static isZero(duration: Duration): boolean {
    return duration.seconds === 0 && duration.nanoseconds === 0;
  }

  /**
   * Get the maximum of two durations
   */
  static max(a: Duration, b: Duration): Duration {
    return DurationUtils.compare(a, b) >= 0 ? a : b;
  }

  /**
   * Get the minimum of two durations
   */
  static min(a: Duration, b: Duration): Duration {
    return DurationUtils.compare(a, b) <= 0 ? a : b;
  }

  /**
   * Create a human-readable string from duration
   */
  static toString(duration: Duration): string {
    const totalMs = DurationUtils.toMilliseconds(duration);
    
    if (totalMs < 1000) {
      return `${totalMs}ms`;
    }
    
    const totalSeconds = Math.floor(totalMs / 1000);
    if (totalSeconds < 60) {
      return `${totalSeconds}s`;
    }
    
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    if (minutes < 60) {
      return seconds > 0 ? `${minutes}m ${seconds}s` : `${minutes}m`;
    }
    
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    if (hours < 24) {
      return remainingMinutes > 0 ? `${hours}h ${remainingMinutes}m` : `${hours}h`;
    }
    
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return remainingHours > 0 ? `${days}d ${remainingHours}h` : `${days}d`;
  }
}

// =================== ID GENERATION UTILITIES ===================

export class IdUtils {
  /**
   * Generate a unique workflow execution ID
   */
  static generateWorkflowId(prefix?: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    return prefix ? `${prefix}-${timestamp}-${random}` : `wf-${timestamp}-${random}`;
  }

  /**
   * Generate a unique activity ID
   */
  static generateActivityId(prefix?: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 15);
    return prefix ? `${prefix}-${timestamp}-${random}` : `act-${timestamp}-${random}`;
  }

  /**
   * Validate workflow execution ID format
   */
  static isValidWorkflowId(id: string): boolean {
    return typeof id === 'string' && id.length > 0 && id.length <= 1000;
  }
}

// =================== RETRY UTILITIES ===================

export class RetryUtils {
  /**
   * Calculate the next retry delay based on retry policy
   */
  static calculateRetryDelay(
    attempt: number,
    initialInterval: Duration,
    maxInterval: Duration,
    backoffCoefficient: number
  ): Duration {
    if (attempt <= 1) {
      return initialInterval;
    }

    const exponentialDelay = DurationUtils.toMilliseconds(initialInterval) * 
      Math.pow(backoffCoefficient, attempt - 1);
    
    const cappedDelay = Math.min(exponentialDelay, DurationUtils.toMilliseconds(maxInterval));
    
    return DurationUtils.fromMilliseconds(cappedDelay);
  }

  /**
   * Check if an error type is retryable based on retry policy
   */
  static isRetryableError(error: Error, nonRetryableErrorTypes: string[]): boolean {
    const errorType = error.constructor.name;
    return !nonRetryableErrorTypes.includes(errorType);
  }

  /**
   * Create a default retry policy
   */
  static createDefaultRetryPolicy(): import('./types').RetryPolicy {
    return {
      maxAttempts: 3,
      initialInterval: DurationUtils.fromSeconds(1),
      maxInterval: DurationUtils.fromMinutes(1),
      backoffCoefficient: 2.0,
      nonRetryableErrorTypes: ['ValidationError', 'AuthenticationError']
    };
  }
}

// =================== VALIDATION UTILITIES ===================

export class ValidationUtils {
  /**
   * Validate client configuration
   */
  static validateClientConfig(config: import('./types').ClientConfig): void {
    if (!config.hostPort) {
      throw new Error('hostPort is required in client configuration');
    }

    if (!config.namespace) {
      throw new Error('namespace is required in client configuration');
    }

    if (config.hostPort.includes('://')) {
      throw new Error('hostPort should not include protocol (http/https)');
    }
  }

  /**
   * Validate workflow options
   */
  static validateWorkflowOptions(options: import('./types').WorkflowOptions): void {
    if (options.workflowExecutionId && !IdUtils.isValidWorkflowId(options.workflowExecutionId.value)) {
      throw new Error('Invalid workflow execution ID format');
    }

    if (options.timeoutConfig?.scheduleToCloseTimeout && 
        DurationUtils.isZero(options.timeoutConfig.scheduleToCloseTimeout)) {
      throw new Error('scheduleToCloseTimeout must be greater than zero');
    }

    if (options.retryPolicy?.maxAttempts && options.retryPolicy.maxAttempts < 1) {
      throw new Error('maxAttempts must be at least 1');
    }
  }

  /**
   * Validate activity options
   */
  static validateActivityOptions(options: import('./types').ActivityOptions): void {
    if (options.scheduleToCloseTimeout && DurationUtils.isZero(options.scheduleToCloseTimeout)) {
      throw new Error('scheduleToCloseTimeout must be greater than zero');
    }

    if (options.retryPolicy?.maxAttempts && options.retryPolicy.maxAttempts < 1) {
      throw new Error('maxAttempts must be at least 1');
    }
  }
}

// =================== SERIALIZATION UTILITIES ===================

export class SerializationUtils {
  /**
   * Serialize data for workflow/activity input/output
   */
  static serialize(data: any): string {
    try {
      return JSON.stringify(data, null, 0);
    } catch (error) {
      throw new Error(`Failed to serialize data: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Deserialize data from workflow/activity input/output
   */
  static deserialize<T = any>(data: string): T {
    try {
      return JSON.parse(data);
    } catch (error) {
      throw new Error(`Failed to deserialize data: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Check if data is serializable
   */
  static isSerializable(data: any): boolean {
    try {
      JSON.stringify(data);
      return true;
    } catch {
      return false;
    }
  }
}