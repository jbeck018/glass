/**
 * Type definitions for durable-flow SDK
 * 
 * This module provides TypeScript definitions for the durable-flow integration
 * framework used in MindStream Glass. Since @durableflow/sdk is not available
 * as a package, we define the necessary types here.
 */

// =================== CORE ACTIVITY TYPES ===================

export interface ActivityContext {
  /**
   * Send a heartbeat to indicate the activity is still running
   * @param data Optional data to include with the heartbeat
   */
  heartbeat(data?: { step?: string; progress?: number; [key: string]: any }): Promise<void>;

  /**
   * Log a message from within the activity
   * @param level Log level
   * @param message Log message
   * @param metadata Optional metadata
   */
  log(level: 'debug' | 'info' | 'warn' | 'error', message: string, metadata?: any): void;

  /**
   * Get the current activity execution ID
   */
  getExecutionId(): string;

  /**
   * Get the current workflow execution ID
   */
  getWorkflowExecutionId(): string;

  /**
   * Cancel the activity execution
   * @param reason Cancellation reason
   */
  cancel(reason?: string): void;

  /**
   * Check if the activity has been cancelled
   */
  isCancelled(): boolean;
}

export interface ActivityFunction<TInput = any, TOutput = any> {
  (context: ActivityContext, input: TInput): Promise<TOutput>;
}

// =================== ACTIVITY DECORATOR ===================

/**
 * Activity decorator for marking methods as durable activities
 * 
 * Note: This is a TypeScript-compatible implementation that doesn't actually
 * provide runtime decoration but satisfies the type system.
 */
export function Activity<TInput = any, TOutput = any>(options?: {
  name?: string;
  timeout?: number;
  retryPolicy?: any;
}): MethodDecorator {
  return function (
    target: any,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor
  ): void {
    // In a real implementation, this would register the activity with the framework
    // For now, we just mark the method without changing its behavior
  };
}

// =================== WORKFLOW TYPES ===================

export interface WorkflowContext {
  /**
   * Execute an activity within the workflow
   */
  executeActivity<T>(activityName: string, input: any): Promise<T>;

  /**
   * Schedule an activity with options
   */
  scheduleActivity<T>(activityName: string, input: any, options?: any): Promise<T>;

  /**
   * Start a timer within the workflow
   */
  createTimer(durationMs: number): Promise<void>;

  /**
   * Wait for an external signal
   */
  waitForSignal<T>(signalName: string): Promise<T>;

  /**
   * Send a signal to another workflow
   */
  sendSignal(workflowId: string, signalName: string, data: any): Promise<void>;

  /**
   * Set a query handler for external queries
   */
  setQueryHandler<T>(queryName: string, handler: () => T): void;

  /**
   * Get the current workflow execution ID
   */
  getExecutionId(): string;

  /**
   * Get workflow input
   */
  getInput<T>(): T;

  /**
   * Log from within the workflow
   */
  log(level: 'debug' | 'info' | 'warn' | 'error', message: string, metadata?: any): void;

  /**
   * Get current workflow time (deterministic)
   */
  now(): Date;

  /**
   * Sleep for a duration
   */
  sleep(durationMs: number): Promise<void>;

  /**
   * Generate a UUID (deterministic)
   */
  uuid(): string;

  /**
   * Get workflow memo
   */
  getMemo(): Record<string, any>;

  /**
   * Set workflow memo
   */
  setMemo(memo: Record<string, any>): void;

  /**
   * Set a signal handler for external signals
   */
  setSignalHandler<T>(signalName: string, handler: (data: T) => void): void;

  /**
   * Create a child workflow
   */
  createChildWorkflow<T>(workflowName: string, input: any, options?: any): Promise<T>;
}

export interface WorkflowFunction<TInput = any, TOutput = any> {
  (context: WorkflowContext, input: TInput): Promise<TOutput>;
}

/**
 * Workflow decorator for marking functions as durable workflows
 */
export function Workflow<TInput = any, TOutput = any>(options?: {
  name?: string;
  timeout?: number;
  retryPolicy?: any;
}): MethodDecorator {
  return function (
    target: any,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor
  ): void {
    // In a real implementation, this would register the workflow with the framework
    // For now, we just mark the method without changing its behavior
  };
}

/**
 * Signal decorator for marking methods as signal handlers
 */
export function signal(signalName?: string): MethodDecorator {
  return function (
    target: any,
    propertyKey: string | symbol,
    descriptor: PropertyDescriptor
  ): void {
    // In a real implementation, this would register the signal handler
    // For now, we just mark the method without changing its behavior
  };
}

// =================== DURATION TYPES ===================

export interface Duration {
  durationMs: number;
}

/**
 * Create a Duration from milliseconds
 */
export function ms(milliseconds: number): Duration {
  return { durationMs: milliseconds };
}

/**
 * Create a Duration from seconds
 */
export function seconds(seconds: number): Duration {
  return { durationMs: seconds * 1000 };
}

/**
 * Create a Duration from minutes
 */
export function minutes(minutes: number): Duration {
  return { durationMs: minutes * 60 * 1000 };
}

/**
 * Create a Duration from hours
 */
export function hours(hours: number): Duration {
  return { durationMs: hours * 60 * 60 * 1000 };
}

/**
 * Create a Duration from days
 */
export function days(days: number): Duration {
  return { durationMs: days * 24 * 60 * 60 * 1000 };
}

// =================== EXECUTION AND SCHEDULING ===================

export interface ExecutionOptions {
  /**
   * Unique execution ID - if not provided, one will be generated
   */
  executionId?: string;

  /**
   * Timeout for the entire execution
   */
  timeoutMs?: number;

  /**
   * Retry policy for failed executions
   */
  retryPolicy?: RetryPolicy;

  /**
   * Metadata to attach to the execution
   */
  metadata?: Record<string, any>;
}

export interface RetryPolicy {
  /**
   * Maximum number of retry attempts
   */
  maxAttempts: number;

  /**
   * Initial retry delay in milliseconds
   */
  initialDelayMs: number;

  /**
   * Backoff multiplier for exponential backoff
   */
  backoffMultiplier?: number;

  /**
   * Maximum delay between retries
   */
  maxDelayMs?: number;

  /**
   * Whether to retry on certain error types
   */
  retryableErrors?: string[];
}

export interface ScheduleOptions {
  /**
   * Cron expression for recurring schedules
   */
  cron?: string;

  /**
   * Fixed interval in milliseconds
   */
  intervalMs?: number;

  /**
   * Time zone for cron schedules
   */
  timeZone?: string;

  /**
   * Start time for the schedule
   */
  startTime?: Date;

  /**
   * End time for the schedule
   */
  endTime?: Date;
}

// =================== CLIENT INTERFACE ===================

export interface DurableFlowClient {
  /**
   * Execute a workflow
   */
  executeWorkflow<T>(
    workflowName: string,
    input: any,
    options?: ExecutionOptions
  ): Promise<T>;

  /**
   * Execute an activity
   */
  executeActivity<T>(
    activityName: string,
    input: any,
    options?: ExecutionOptions
  ): Promise<T>;

  /**
   * Schedule a workflow for later execution
   */
  scheduleWorkflow(
    workflowName: string,
    input: any,
    scheduleOptions: ScheduleOptions,
    executionOptions?: ExecutionOptions
  ): Promise<string>;

  /**
   * Cancel a scheduled workflow
   */
  cancelSchedule(scheduleId: string): Promise<void>;

  /**
   * Get the status of a workflow execution
   */
  getExecutionStatus(executionId: string): Promise<ExecutionStatus>;

  /**
   * Cancel a running workflow execution
   */
  cancelExecution(executionId: string, reason?: string): Promise<void>;
}

export interface ExecutionStatus {
  executionId: string;
  status: 'running' | 'completed' | 'failed' | 'cancelled' | 'terminated';
  startTime: Date;
  endTime?: Date;
  result?: any;
  error?: string;
  metadata?: Record<string, any>;
}

// =================== ERROR TYPES ===================

export class ActivityError extends Error {
  constructor(
    message: string,
    public readonly code?: string,
    public readonly retryable: boolean = false
  ) {
    super(message);
    this.name = 'ActivityError';
  }
}

export class WorkflowError extends Error {
  constructor(
    message: string,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'WorkflowError';
  }
}

export class TimeoutError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TimeoutError';
  }
}

export class CancelledError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CancelledError';
  }
}

// =================== CONFIGURATION ===================

export interface DurableFlowConfig {
  /**
   * Backend storage type
   */
  backend: 'memory' | 'sqlite' | 'postgresql' | 'redis';

  /**
   * Connection string for the backend
   */
  connectionString?: string;

  /**
   * Default retry policy for activities
   */
  defaultRetryPolicy?: RetryPolicy;

  /**
   * Default timeout for activities
   */
  defaultActivityTimeoutMs?: number;

  /**
   * Default timeout for workflows
   */
  defaultWorkflowTimeoutMs?: number;

  /**
   * Maximum number of concurrent executions
   */
  maxConcurrentExecutions?: number;

  /**
   * Logging configuration
   */
  logging?: {
    level: 'debug' | 'info' | 'warn' | 'error';
    format: 'json' | 'text';
  };
}

// =================== FACTORY FUNCTION ===================

/**
 * Create a new DurableFlow client instance
 */
export function createDurableFlowClient(config: DurableFlowConfig): DurableFlowClient {
  // This would create and configure the actual client
  // For now, return a mock implementation
  return {} as DurableFlowClient;
}

// =================== EXPORTS ===================

// All types and functions are already exported inline above
// No need for additional export statements to avoid redeclaration conflicts