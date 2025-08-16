/**
 * Error classes for the Durable-Flow SDK
 */

import { WorkflowExecutionId, ActivityInfo } from './types';

// =================== BASE ERRORS ===================

export class DurableFlowError extends Error {
  public readonly cause?: Error;

  constructor(message: string, cause?: Error) {
    super(message);
    this.name = this.constructor.name;
    this.cause = cause;
    
    // Maintain proper stack trace
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }
}

// =================== CLIENT ERRORS ===================

export class ConnectionError extends DurableFlowError {
  constructor(message: string, cause?: Error) {
    super(`Connection error: ${message}`, cause);
  }
}

export class AuthenticationError extends DurableFlowError {
  constructor(message: string, cause?: Error) {
    super(`Authentication error: ${message}`, cause);
  }
}

export class ValidationError extends DurableFlowError {
  constructor(message: string, cause?: Error) {
    super(`Validation error: ${message}`, cause);
  }
}

export class ConfigurationError extends DurableFlowError {
  constructor(message: string, cause?: Error) {
    super(`Configuration error: ${message}`, cause);
  }
}

// =================== WORKFLOW ERRORS ===================

export class WorkflowError extends DurableFlowError {
  public readonly workflowExecutionId?: WorkflowExecutionId;

  constructor(
    message: string, 
    workflowExecutionId?: WorkflowExecutionId, 
    cause?: Error
  ) {
    super(`Workflow error: ${message}`, cause);
    this.workflowExecutionId = workflowExecutionId;
  }
}

export class WorkflowNotFoundError extends WorkflowError {
  constructor(workflowExecutionId: WorkflowExecutionId, cause?: Error) {
    super(
      `Workflow not found: ${workflowExecutionId.value}`, 
      workflowExecutionId, 
      cause
    );
  }
}

export class WorkflowAlreadyExistsError extends WorkflowError {
  constructor(workflowExecutionId: WorkflowExecutionId, cause?: Error) {
    super(
      `Workflow already exists: ${workflowExecutionId.value}`, 
      workflowExecutionId, 
      cause
    );
  }
}

export class WorkflowTimeoutError extends WorkflowError {
  public readonly timeoutType: 'scheduleToClose' | 'scheduleToStart' | 'startToClose';

  constructor(
    workflowExecutionId: WorkflowExecutionId,
    timeoutType: 'scheduleToClose' | 'scheduleToStart' | 'startToClose',
    cause?: Error
  ) {
    super(
      `Workflow timeout (${timeoutType}): ${workflowExecutionId.value}`, 
      workflowExecutionId, 
      cause
    );
    this.timeoutType = timeoutType;
  }
}

export class WorkflowTerminatedError extends WorkflowError {
  public readonly reason: string;

  constructor(
    workflowExecutionId: WorkflowExecutionId,
    reason: string,
    cause?: Error
  ) {
    super(
      `Workflow terminated: ${workflowExecutionId.value} (reason: ${reason})`, 
      workflowExecutionId, 
      cause
    );
    this.reason = reason;
  }
}

export class WorkflowCancelledError extends WorkflowError {
  public readonly reason: string;

  constructor(
    workflowExecutionId: WorkflowExecutionId,
    reason: string,
    cause?: Error
  ) {
    super(
      `Workflow cancelled: ${workflowExecutionId.value} (reason: ${reason})`, 
      workflowExecutionId, 
      cause
    );
    this.reason = reason;
  }
}

// =================== ACTIVITY ERRORS ===================

export class ActivityError extends DurableFlowError {
  public readonly activityInfo?: ActivityInfo;

  constructor(message: string, activityInfo?: ActivityInfo, cause?: Error) {
    super(`Activity error: ${message}`, cause);
    this.activityInfo = activityInfo;
  }
}

export class ActivityTimeoutError extends ActivityError {
  public readonly timeoutType: 'scheduleToClose' | 'scheduleToStart' | 'startToClose' | 'heartbeat';

  constructor(
    activityInfo: ActivityInfo,
    timeoutType: 'scheduleToClose' | 'scheduleToStart' | 'startToClose' | 'heartbeat',
    cause?: Error
  ) {
    super(
      `Activity timeout (${timeoutType}): ${activityInfo.activityId}`, 
      activityInfo, 
      cause
    );
    this.timeoutType = timeoutType;
  }
}

export class ActivityCancelledError extends ActivityError {
  constructor(activityInfo: ActivityInfo, cause?: Error) {
    super(`Activity cancelled: ${activityInfo.activityId}`, activityInfo, cause);
  }
}

export class ActivityRetryError extends ActivityError {
  public readonly attemptNumber: number;
  public readonly maxAttempts: number;

  constructor(
    activityInfo: ActivityInfo,
    attemptNumber: number,
    maxAttempts: number,
    cause?: Error
  ) {
    super(
      `Activity retry failed: ${activityInfo.activityId} (attempt ${attemptNumber}/${maxAttempts})`, 
      activityInfo, 
      cause
    );
    this.attemptNumber = attemptNumber;
    this.maxAttempts = maxAttempts;
  }
}

// =================== SIGNAL AND QUERY ERRORS ===================

export class SignalError extends DurableFlowError {
  public readonly workflowExecutionId: WorkflowExecutionId;
  public readonly signalName: string;

  constructor(
    workflowExecutionId: WorkflowExecutionId,
    signalName: string,
    message: string,
    cause?: Error
  ) {
    super(`Signal error (${signalName}): ${message}`, cause);
    this.workflowExecutionId = workflowExecutionId;
    this.signalName = signalName;
  }
}

export class QueryError extends DurableFlowError {
  public readonly workflowExecutionId: WorkflowExecutionId;
  public readonly queryName: string;

  constructor(
    workflowExecutionId: WorkflowExecutionId,
    queryName: string,
    message: string,
    cause?: Error
  ) {
    super(`Query error (${queryName}): ${message}`, cause);
    this.workflowExecutionId = workflowExecutionId;
    this.queryName = queryName;
  }
}

// =================== SERIALIZATION ERRORS ===================

export class SerializationError extends DurableFlowError {
  public readonly dataType: 'input' | 'output' | 'signal' | 'query';

  constructor(dataType: 'input' | 'output' | 'signal' | 'query', message: string, cause?: Error) {
    super(`Serialization error (${dataType}): ${message}`, cause);
    this.dataType = dataType;
  }
}

// =================== NETWORK ERRORS ===================

export class NetworkError extends DurableFlowError {
  public readonly operation: string;
  public readonly retryable: boolean;

  constructor(operation: string, message: string, retryable: boolean = true, cause?: Error) {
    super(`Network error (${operation}): ${message}`, cause);
    this.operation = operation;
    this.retryable = retryable;
  }
}

export class ServiceUnavailableError extends NetworkError {
  constructor(operation: string, cause?: Error) {
    super(operation, 'Service temporarily unavailable', true, cause);
  }
}

export class RateLimitError extends NetworkError {
  public readonly retryAfter?: number;

  constructor(operation: string, retryAfter?: number, cause?: Error) {
    super(operation, 'Rate limit exceeded', true, cause);
    this.retryAfter = retryAfter;
  }
}

// =================== ERROR UTILITIES ===================

export class ErrorUtils {
  /**
   * Check if an error is retryable
   */
  static isRetryable(error: Error): boolean {
    // Non-retryable errors
    if (error instanceof ValidationError ||
        error instanceof AuthenticationError ||
        error instanceof ConfigurationError ||
        error instanceof WorkflowAlreadyExistsError ||
        error instanceof ActivityCancelledError ||
        error instanceof WorkflowCancelledError ||
        error instanceof WorkflowTerminatedError) {
      return false;
    }

    // Network errors with explicit retryable flag
    if (error instanceof NetworkError) {
      return error.retryable;
    }

    // Workflow and activity errors are generally retryable
    if (error instanceof WorkflowError || error instanceof ActivityError) {
      return true;
    }

    // Default to non-retryable for unknown errors
    return false;
  }

  /**
   * Extract root cause from error chain
   */
  static getRootCause(error: Error): Error {
    let current = error;
    while (current instanceof DurableFlowError && current.cause) {
      current = current.cause;
    }
    return current;
  }

  /**
   * Create error summary for logging
   */
  static createErrorSummary(error: Error): {
    name: string;
    message: string;
    workflowId?: string;
    activityId?: string;
    retryable: boolean;
    rootCause?: string;
  } {
    const summary: {
      name: string;
      message: string;
      workflowId?: string;
      activityId?: string;
      retryable: boolean;
      rootCause?: string;
    } = {
      name: error.name,
      message: error.message,
      retryable: ErrorUtils.isRetryable(error)
    };

    // Add workflow/activity context if available
    if (error instanceof WorkflowError && error.workflowExecutionId) {
      summary.workflowId = error.workflowExecutionId.value;
    }

    if (error instanceof ActivityError && error.activityInfo) {
      summary.activityId = error.activityInfo.activityId;
      summary.workflowId = error.activityInfo.workflowExecution.value;
    }

    // Add root cause if different from main error
    const rootCause = ErrorUtils.getRootCause(error);
    if (rootCause !== error) {
      summary.rootCause = `${rootCause.name}: ${rootCause.message}`;
    }

    return summary;
  }

  /**
   * Wrap an unknown error in a DurableFlowError
   */
  static wrapError(error: unknown, context: string): DurableFlowError {
    if (error instanceof DurableFlowError) {
      return error;
    }

    if (error instanceof Error) {
      return new DurableFlowError(`${context}: ${error.message}`, error);
    }

    return new DurableFlowError(`${context}: ${String(error)}`);
  }
}