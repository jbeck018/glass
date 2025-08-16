/**
 * Core type definitions for the Durable-Flow SDK
 */

// =================== BASIC TYPES ===================

export interface Duration {
  readonly seconds: number;
  readonly nanoseconds: number;
}

export interface WorkflowExecutionId {
  readonly value: string;
}

export interface RetryPolicy {
  readonly maxAttempts: number;
  readonly initialInterval: Duration;
  readonly maxInterval: Duration;
  readonly backoffCoefficient: number;
  readonly nonRetryableErrorTypes: string[];
}

// =================== CLIENT CONFIGURATION ===================

export interface ClientConfig {
  readonly hostPort: string;
  readonly namespace: string;
  readonly credentials?: {
    readonly type: 'none' | 'tls' | 'mtls';
    readonly cert?: string;
    readonly key?: string;
    readonly ca?: string;
  };
  readonly retryPolicy?: RetryPolicy;
  readonly timeout?: Duration;
}

// =================== WORKFLOW CONFIGURATION ===================

export interface TimeoutConfig {
  readonly scheduleToCloseTimeout?: Duration;
  readonly scheduleToStartTimeout?: Duration;
  readonly startToCloseTimeout?: Duration;
}

export interface WorkflowOptions {
  readonly workflowExecutionId?: WorkflowExecutionId;
  readonly timeoutConfig?: TimeoutConfig;
  readonly retryPolicy?: RetryPolicy;
  readonly memo?: Record<string, any>;
  readonly searchAttributes?: Record<string, any>;
}

export interface WorkflowExecution {
  readonly workflowExecutionId: WorkflowExecutionId;
  readonly status: WorkflowExecutionStatus;
  readonly output?: any;
  readonly error?: Error;
  readonly startedAt?: Date;
  readonly completedAt?: Date;
}

export enum WorkflowExecutionStatus {
  UNSPECIFIED = 0,
  RUNNING = 1,
  COMPLETED = 2,
  FAILED = 3,
  CANCELED = 4,
  TERMINATED = 5,
  CONTINUED_AS_NEW = 6,
  TIMED_OUT = 7
}

// =================== ACTIVITY CONFIGURATION ===================

export interface ActivityOptions {
  readonly scheduleToCloseTimeout?: Duration;
  readonly scheduleToStartTimeout?: Duration;
  readonly startToCloseTimeout?: Duration;
  readonly heartbeatTimeout?: Duration;
  readonly retryPolicy?: RetryPolicy;
}

export interface ActivityInfo {
  readonly activityId: string;
  readonly activityType: string;
  readonly workflowExecution: WorkflowExecutionId;
  readonly scheduledTime: Date;
  readonly startedTime?: Date;
  readonly attempt: number;
}

// =================== SIGNAL AND QUERY ===================

export interface QueryResult<T = any> {
  readonly result?: T;
  readonly error?: Error;
}

export interface SignalWithStartWorkflowOptions extends WorkflowOptions {
  readonly signalName: string;
  readonly signalInput?: any;
}

// =================== WORKFLOW CONTEXT ===================

export interface WorkflowContext {
  readonly workflowInfo: {
    readonly workflowExecutionId: WorkflowExecutionId;
    readonly workflowType: string;
    readonly namespace: string;
    readonly startTime: Date;
    readonly executionTimeout?: Duration;
    readonly runTimeout?: Duration;
    readonly taskTimeout?: Duration;
    readonly attempt: number;
  };
  
  readonly executeActivity: <T = any>(
    activityType: string,
    input?: any,
    options?: ActivityOptions
  ) => Promise<T>;
  
  readonly scheduleActivity: <T = any>(
    activityType: string,
    input?: any,
    options?: ActivityOptions
  ) => Promise<T>;
  
  readonly sleep: (duration: Duration) => Promise<void>;
  readonly currentTimeMillis: () => number;
  readonly now: () => number;
  readonly random: () => number;
  
  readonly startTimer: (duration: Duration) => Promise<void>;
  
  readonly createChildWorkflow: <TInput = any, TOutput = any>(
    workflowType: string,
    input: TInput,
    options?: WorkflowOptions
  ) => Promise<{ workflowExecutionId: WorkflowExecutionId }>;
  
  readonly setQueryHandler: <T = any>(
    queryType: string,
    handler: (input?: any) => T
  ) => void;
  
  readonly setSignalHandler: (
    signalType: string,
    handler: (input?: any) => void
  ) => void;
}

// =================== ACTIVITY CONTEXT ===================

export interface ActivityContext {
  readonly activityInfo: ActivityInfo;
  readonly heartbeat: (details?: any) => void;
  readonly getHeartbeatDetails: <T = any>() => T | undefined;
  readonly isCancelled: () => boolean;
}

// =================== WORKFLOW AND ACTIVITY DEFINITIONS ===================

export type WorkflowFunction<TInput = any, TOutput = any> = (
  input: TInput,
  context: WorkflowContext
) => Promise<TOutput>;

export type ActivityFunction<TInput = any, TOutput = any> = (
  input: TInput,
  context: ActivityContext
) => Promise<TOutput>;

export interface WorkflowDefinition<TInput = any, TOutput = any> {
  readonly type: string;
  readonly implementation: WorkflowFunction<TInput, TOutput>;
  readonly options?: Partial<WorkflowOptions>;
}

export interface ActivityDefinition<TInput = any, TOutput = any> {
  readonly type: string;
  readonly implementation: ActivityFunction<TInput, TOutput>;
  readonly options?: Partial<ActivityOptions>;
}

// =================== ERROR HANDLING ===================

export interface WorkflowError extends Error {
  readonly workflowExecutionId?: WorkflowExecutionId;
  readonly activityId?: string;
  readonly cause?: Error;
}

export interface ActivityError extends Error {
  readonly activityInfo?: ActivityInfo;
  readonly cause?: Error;
}