/**
 * Activity client and execution management for Durable-Flow SDK
 */

import {
  ActivityOptions,
  ActivityInfo,
  ActivityContext,
  ActivityFunction,
  ActivityDefinition
} from './types';
import { 
  ActivityError, 
  ActivityTimeoutError, 
  ActivityCancelledError,
  ValidationError 
} from './errors';
import { ValidationUtils, DurationUtils, IdUtils } from './utils';

// =================== ACTIVITY CLIENT ===================

export interface ActivityClient {
  /**
   * Register an activity implementation
   */
  registerActivity<TInput = any, TOutput = any>(
    activityType: string,
    implementation: ActivityFunction<TInput, TOutput>,
    options?: Partial<ActivityOptions>
  ): void;

  /**
   * Start activity execution (used internally by workflows)
   */
  executeActivity<TInput = any, TOutput = any>(
    activityType: string,
    input: TInput,
    options?: ActivityOptions
  ): Promise<TOutput>;

  /**
   * Get activity execution info
   */
  getActivityInfo(): ActivityInfo | undefined;

  /**
   * Send heartbeat from activity
   */
  heartbeat(details?: any): void;

  /**
   * Check if activity is cancelled
   */
  isCancelled(): boolean;
}

// =================== ACTIVITY CONTEXT IMPLEMENTATION ===================

export class ActivityContextImpl implements ActivityContext {
  public readonly activityInfo: ActivityInfo;
  private cancelled: boolean = false;
  private heartbeatDetails: any;
  private lastHeartbeat: Date = new Date();
  private readonly heartbeatInterval: number;

  constructor(
    activityInfo: ActivityInfo,
    heartbeatTimeoutMs?: number
  ) {
    this.activityInfo = activityInfo;
    this.heartbeatInterval = heartbeatTimeoutMs || 30000; // 30 seconds default
    
    // Start heartbeat monitoring if timeout is configured
    if (heartbeatTimeoutMs && heartbeatTimeoutMs > 0) {
      this.startHeartbeatMonitoring();
    }
  }

  heartbeat(details?: any): void {
    if (this.cancelled) {
      throw new ActivityCancelledError(this.activityInfo);
    }

    this.heartbeatDetails = details;
    this.lastHeartbeat = new Date();
    
    console.log(`Activity heartbeat: ${this.activityInfo.activityId}`, {
      details,
      timestamp: this.lastHeartbeat.toISOString()
    });
  }

  getHeartbeatDetails<T = any>(): T | undefined {
    return this.heartbeatDetails;
  }

  isCancelled(): boolean {
    return this.cancelled;
  }

  // =================== INTERNAL METHODS ===================

  cancel(): void {
    this.cancelled = true;
    console.log(`Activity cancelled: ${this.activityInfo.activityId}`);
  }

  private startHeartbeatMonitoring(): void {
    const checkInterval = Math.min(this.heartbeatInterval / 4, 5000); // Check every 1/4 of timeout or 5s, whichever is smaller
    
    const intervalId = setInterval(() => {
      if (this.cancelled) {
        clearInterval(intervalId);
        return;
      }

      const timeSinceLastHeartbeat = Date.now() - this.lastHeartbeat.getTime();
      if (timeSinceLastHeartbeat > this.heartbeatInterval) {
        clearInterval(intervalId);
        this.cancelled = true;
        console.error(`Activity heartbeat timeout: ${this.activityInfo.activityId}`);
        throw new ActivityTimeoutError(this.activityInfo, 'heartbeat');
      }
    }, checkInterval);
  }
}

// =================== ACTIVITY CLIENT IMPLEMENTATION ===================

export class ActivityClientImpl implements ActivityClient {
  private readonly activities = new Map<string, {
    implementation: ActivityFunction;
    options: Partial<ActivityOptions>;
  }>();
  
  private currentActivityContext?: ActivityContextImpl;

  registerActivity<TInput = any, TOutput = any>(
    activityType: string,
    implementation: ActivityFunction<TInput, TOutput>,
    options?: Partial<ActivityOptions>
  ): void {
    if (!activityType) {
      throw new ValidationError('activityType is required');
    }

    if (!implementation || typeof implementation !== 'function') {
      throw new ValidationError('implementation must be a function');
    }

    if (options) {
      ValidationUtils.validateActivityOptions(options);
    }

    if (this.activities.has(activityType)) {
      console.warn(`Activity type '${activityType}' is already registered. Overwriting.`);
    }

    this.activities.set(activityType, {
      implementation,
      options: options || {}
    });

    console.log(`Registered activity: ${activityType}`);
  }

  async executeActivity<TInput = any, TOutput = any>(
    activityType: string,
    input: TInput,
    options?: ActivityOptions
  ): Promise<TOutput> {
    const activity = this.activities.get(activityType);
    if (!activity) {
      throw new ActivityError(`Activity type '${activityType}' is not registered`);
    }

    // Merge options (method options override registration options)
    const mergedOptions = { ...activity.options, ...options };

    // Create activity info
    const activityInfo: ActivityInfo = {
      activityId: IdUtils.generateActivityId(activityType),
      activityType,
      workflowExecution: { value: 'mock-workflow-id' }, // In real implementation, this would come from workflow context
      scheduledTime: new Date(),
      startedTime: new Date(),
      attempt: 1
    };

    // Create activity context
    const heartbeatTimeoutMs = mergedOptions.heartbeatTimeout ? 
      DurationUtils.toMilliseconds(mergedOptions.heartbeatTimeout) : undefined;
    
    const context = new ActivityContextImpl(activityInfo, heartbeatTimeoutMs);
    this.currentActivityContext = context;

    try {
      console.log(`Executing activity: ${activityType} (${activityInfo.activityId})`);
      
      // Set up timeout handling
      const timeoutPromise = this.createTimeoutPromise(mergedOptions, activityInfo);
      const executionPromise = activity.implementation(input, context);

      // Race between execution and timeout
      const result = await Promise.race([executionPromise, timeoutPromise]);
      
      console.log(`Activity completed: ${activityType} (${activityInfo.activityId})`);
      return result as TOutput;

    } catch (error) {
      console.error(`Activity failed: ${activityType} (${activityInfo.activityId})`, error);
      
      if (error instanceof ActivityError) {
        throw error;
      }
      
      throw new ActivityError(
        `Activity execution failed: ${error instanceof Error ? error.message : String(error)}`,
        activityInfo,
        error instanceof Error ? error : new Error(String(error))
      );
    } finally {
      this.currentActivityContext = undefined;
    }
  }

  getActivityInfo(): ActivityInfo | undefined {
    return this.currentActivityContext?.activityInfo;
  }

  heartbeat(details?: any): void {
    if (!this.currentActivityContext) {
      throw new ActivityError('No active activity context for heartbeat');
    }
    
    this.currentActivityContext.heartbeat(details);
  }

  isCancelled(): boolean {
    return this.currentActivityContext?.isCancelled() || false;
  }

  // =================== PRIVATE HELPER METHODS ===================

  private async createTimeoutPromise(
    options: Partial<ActivityOptions>,
    activityInfo: ActivityInfo
  ): Promise<never> {
    const timeouts: Array<{ type: string; ms: number }> = [];

    if (options.scheduleToCloseTimeout) {
      timeouts.push({
        type: 'scheduleToClose',
        ms: DurationUtils.toMilliseconds(options.scheduleToCloseTimeout)
      });
    }

    if (options.scheduleToStartTimeout) {
      timeouts.push({
        type: 'scheduleToStart',
        ms: DurationUtils.toMilliseconds(options.scheduleToStartTimeout)
      });
    }

    if (options.startToCloseTimeout) {
      timeouts.push({
        type: 'startToClose',
        ms: DurationUtils.toMilliseconds(options.startToCloseTimeout)
      });
    }

    if (timeouts.length === 0) {
      // Return a promise that never resolves if no timeouts are configured
      return new Promise(() => {});
    }

    // Use the shortest timeout
    const shortestTimeout = timeouts.reduce((min, current) => 
      current.ms < min.ms ? current : min
    );

    return new Promise((_, reject) => {
      setTimeout(() => {
        const timeoutType = shortestTimeout.type as 'scheduleToClose' | 'scheduleToStart' | 'startToClose';
        reject(new ActivityTimeoutError(activityInfo, timeoutType));
      }, shortestTimeout.ms);
    });
  }
}

// =================== ACTIVITY REGISTRATION HELPERS ===================

export class ActivityRegistry {
  private static instance?: ActivityRegistry;
  private readonly client: ActivityClientImpl;

  private constructor() {
    this.client = new ActivityClientImpl();
  }

  static getInstance(): ActivityRegistry {
    if (!ActivityRegistry.instance) {
      ActivityRegistry.instance = new ActivityRegistry();
    }
    return ActivityRegistry.instance;
  }

  getClient(): ActivityClient {
    return this.client;
  }

  /**
   * Register multiple activities at once
   */
  registerActivities(definitions: ActivityDefinition[]): void {
    for (const definition of definitions) {
      this.client.registerActivity(
        definition.type,
        definition.implementation,
        definition.options
      );
    }
  }

  /**
   * Check if an activity type is registered
   */
  isRegistered(activityType: string): boolean {
    try {
      // Attempt to get the activity to check if it exists
      const client = this.client as ActivityClientImpl;
      return (client as any).activities.has(activityType);
    } catch {
      return false;
    }
  }

  /**
   * Get all registered activity types
   */
  getRegisteredActivityTypes(): string[] {
    const client = this.client as ActivityClientImpl;
    return Array.from((client as any).activities.keys());
  }

  /**
   * Clear all registered activities (useful for testing)
   */
  clear(): void {
    const client = this.client as ActivityClientImpl;
    (client as any).activities.clear();
  }
}

// =================== ACTIVITY WORKER ===================

export interface WorkerCapabilities {
  maxConcurrentActivities: number;
  maxConcurrentWorkflows: number;
  supportedLanguages: string[];
  memoryLimitMb: number;
  cpuLimitCores: number;
}

export interface WorkerOptions {
  taskQueue: string;
  identity: string;
  maxConcurrentActivities: number;
  maxConcurrentWorkflows: number;
  capabilities?: WorkerCapabilities;
}

/**
 * Activity Worker that processes activities from a task queue
 */
export class ActivityWorker {
  private readonly options: WorkerOptions;
  private readonly registry: ActivityRegistry;
  private isRunning: boolean = false;
  private stopPromise?: Promise<void>;

  constructor(options: WorkerOptions) {
    this.options = options;
    this.registry = ActivityRegistry.getInstance();
    this.validateOptions();
  }

  private validateOptions(): void {
    if (!this.options.taskQueue) {
      throw new ValidationError('taskQueue is required');
    }
    if (!this.options.identity) {
      throw new ValidationError('identity is required');
    }
    if (this.options.maxConcurrentActivities < 1) {
      throw new ValidationError('maxConcurrentActivities must be at least 1');
    }
  }

  /**
   * Start the activity worker
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      return;
    }

    console.log(`Starting ActivityWorker: ${this.options.identity}`);
    console.log(`Task Queue: ${this.options.taskQueue}`);
    console.log(`Max Concurrent Activities: ${this.options.maxConcurrentActivities}`);

    this.isRunning = true;
    
    // In real implementation, this would start polling for activities
    console.log('ActivityWorker started successfully');
  }

  /**
   * Stop the activity worker
   */
  async stop(): Promise<void> {
    if (!this.isRunning) {
      return;
    }

    if (this.stopPromise) {
      return this.stopPromise;
    }

    this.stopPromise = this.performStop();
    return this.stopPromise;
  }

  private async performStop(): Promise<void> {
    console.log(`Stopping ActivityWorker: ${this.options.identity}`);
    
    this.isRunning = false;
    
    // In real implementation, this would gracefully stop processing activities
    console.log('ActivityWorker stopped successfully');
  }

  /**
   * Check if the worker is running
   */
  isWorkerRunning(): boolean {
    return this.isRunning;
  }

  /**
   * Get worker configuration
   */
  getOptions(): WorkerOptions {
    return { ...this.options };
  }
}

// =================== CONVENIENCE DECORATORS ===================

/**
 * Decorator for activity functions to automatically register them
 */
export function Activity(
  activityType: string,
  options?: Partial<ActivityOptions>
) {
  return function (
    target: any,
    propertyKey: string,
    descriptor: PropertyDescriptor
  ) {
    const originalMethod = descriptor.value;
    
    // Register the activity when the decorator is applied
    ActivityRegistry.getInstance().getClient().registerActivity(
      activityType,
      originalMethod,
      options
    );
    
    return descriptor;
  };
}

/**
 * Helper to create activity definitions
 */
export function createActivityDefinition<TInput = any, TOutput = any>(
  type: string,
  implementation: ActivityFunction<TInput, TOutput>,
  options?: Partial<ActivityOptions>
): ActivityDefinition<TInput, TOutput> {
  return {
    type,
    implementation,
    options
  };
}