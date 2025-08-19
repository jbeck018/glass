/**
 * Workflow client and execution management for Durable-Flow SDK
 */

import {
  WorkflowExecutionId,
  WorkflowOptions,
  WorkflowExecution,
  WorkflowExecutionStatus,
  QueryResult,
  SignalWithStartWorkflowOptions,
  WorkflowFunction
} from './types';
import { 
  WorkflowError, 
  WorkflowNotFoundError, 
  WorkflowAlreadyExistsError,
  ValidationError,
  SerializationError 
} from './errors';
import { ValidationUtils, SerializationUtils, IdUtils } from './utils';

// =================== WORKFLOW CLIENT ===================

export interface WorkflowClient {
  /**
   * Start a new workflow execution
   */
  startWorkflowExecution<TInput = any, TOutput = any>(
    workflowType: string,
    input: TInput,
    options?: WorkflowOptions
  ): Promise<{ workflowExecutionId: WorkflowExecutionId }>;

  /**
   * Start workflow with signal
   */
  signalWithStartWorkflowExecution<TInput = any, TOutput = any>(
    workflowType: string,
    input: TInput,
    options: SignalWithStartWorkflowOptions
  ): Promise<{ workflowExecutionId: WorkflowExecutionId }>;

  /**
   * Send signal to running workflow
   */
  signalWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId,
    signalName: string,
    signalInput?: any
  ): Promise<void>;

  /**
   * Query workflow execution
   */
  queryWorkflowExecution<TResult = any>(
    workflowExecutionId: WorkflowExecutionId,
    queryName: string,
    queryInput?: any
  ): Promise<TResult>;

  /**
   * Cancel workflow execution
   */
  cancelWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId,
    reason?: string
  ): Promise<void>;

  /**
   * Terminate workflow execution
   */
  terminateWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId,
    reason?: string
  ): Promise<void>;

  /**
   * Get workflow execution details
   */
  describeWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId
  ): Promise<WorkflowExecution>;

  /**
   * Get workflow execution result (blocks until completion)
   */
  getWorkflowResult<TResult = any>(
    workflowExecutionId: WorkflowExecutionId,
    timeout?: number
  ): Promise<TResult>;

  /**
   * List workflow executions with filters
   */
  listWorkflowExecutions(filters?: {
    workflowType?: string;
    status?: WorkflowExecutionStatus;
    startTimeFilter?: {
      earliestTime?: Date;
      latestTime?: Date;
    };
    limit?: number;
    nextPageToken?: string;
  }): Promise<{
    executions: WorkflowExecution[];
    nextPageToken?: string;
  }>;
}

// =================== WORKFLOW CLIENT IMPLEMENTATION ===================

export class WorkflowClientImpl implements WorkflowClient {
  private readonly namespace: string;
  private readonly connectionConfig: any;

  constructor(namespace: string, connectionConfig: any) {
    this.namespace = namespace;
    this.connectionConfig = connectionConfig;
  }

  async startWorkflowExecution<TInput = any, TOutput = any>(
    workflowType: string,
    input: TInput,
    options?: WorkflowOptions
  ): Promise<{ workflowExecutionId: WorkflowExecutionId }> {
    // Validate inputs
    if (!workflowType) {
      throw new ValidationError('workflowType is required');
    }

    if (options) {
      ValidationUtils.validateWorkflowOptions(options);
    }

    // Generate workflow ID if not provided
    const workflowExecutionId = options?.workflowExecutionId || {
      value: IdUtils.generateWorkflowId(workflowType)
    };

    try {
      // Serialize input
      const serializedInput = SerializationUtils.serialize(input);

      // In a real implementation, this would make an RPC call to the durable-flow server
      // For now, simulate the operation
      console.log(`Starting workflow: ${workflowType} (${workflowExecutionId.value})`);
      console.log(`Input size: ${serializedInput.length} bytes`);

      // Simulate network delay
      await this.delay(50);

      // Check for workflow already exists (simulate)
      const exists = await this.checkWorkflowExists(workflowExecutionId);
      if (exists) {
        throw new WorkflowAlreadyExistsError(workflowExecutionId);
      }

      // Return the execution ID
      return { workflowExecutionId };
    } catch (error) {
      if (error instanceof Error && error.message.includes('JSON')) {
        throw new SerializationError('input', `Failed to serialize workflow input: ${error.message}`, error);
      }
      throw error;
    }
  }

  async signalWithStartWorkflowExecution<TInput = any, TOutput = any>(
    workflowType: string,
    input: TInput,
    options: SignalWithStartWorkflowOptions
  ): Promise<{ workflowExecutionId: WorkflowExecutionId }> {
    if (!options.signalName) {
      throw new ValidationError('signalName is required for signalWithStart');
    }

    // Start the workflow first
    const result = await this.startWorkflowExecution(workflowType, input, options);

    // Send the initial signal
    await this.signalWorkflowExecution(result.workflowExecutionId, options.signalName, options.signalInput);

    return result;
  }

  async signalWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId,
    signalName: string,
    signalInput?: any
  ): Promise<void> {
    if (!signalName) {
      throw new ValidationError('signalName is required');
    }

    try {
      // Serialize signal input if provided
      const serializedSignalInput = signalInput !== undefined ? 
        SerializationUtils.serialize(signalInput) : undefined;

      console.log(`Sending signal: ${signalName} to workflow ${workflowExecutionId.value}`);
      
      // Simulate network delay
      await this.delay(30);

      // Check if workflow exists
      const exists = await this.checkWorkflowExists(workflowExecutionId);
      if (!exists) {
        throw new WorkflowNotFoundError(workflowExecutionId);
      }

    } catch (error) {
      if (error instanceof Error && error.message.includes('JSON')) {
        throw new SerializationError('signal', `Failed to serialize signal input: ${error.message}`, error);
      }
      throw error;
    }
  }

  async queryWorkflowExecution<TResult = any>(
    workflowExecutionId: WorkflowExecutionId,
    queryName: string,
    queryInput?: any
  ): Promise<TResult> {
    if (!queryName) {
      throw new ValidationError('queryName is required');
    }

    try {
      console.log(`Querying workflow: ${queryName} on ${workflowExecutionId.value}`);
      
      // Simulate network delay
      await this.delay(20);

      // Check if workflow exists
      const exists = await this.checkWorkflowExists(workflowExecutionId);
      if (!exists) {
        throw new WorkflowNotFoundError(workflowExecutionId);
      }

      // Return mock result - in real implementation, this would come from the workflow
      return {} as TResult;

    } catch (error) {
      if (error instanceof Error && error.message.includes('JSON')) {
        throw new SerializationError('query', `Failed to serialize query input: ${error.message}`, error);
      }
      throw error;
    }
  }

  async cancelWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId,
    reason?: string
  ): Promise<void> {
    console.log(`Cancelling workflow: ${workflowExecutionId.value} (reason: ${reason || 'No reason provided'})`);
    
    // Simulate network delay
    await this.delay(30);

    // Check if workflow exists
    const exists = await this.checkWorkflowExists(workflowExecutionId);
    if (!exists) {
      throw new WorkflowNotFoundError(workflowExecutionId);
    }
  }

  async terminateWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId,
    reason?: string
  ): Promise<void> {
    console.log(`Terminating workflow: ${workflowExecutionId.value} (reason: ${reason || 'No reason provided'})`);
    
    // Simulate network delay
    await this.delay(30);

    // Check if workflow exists
    const exists = await this.checkWorkflowExists(workflowExecutionId);
    if (!exists) {
      throw new WorkflowNotFoundError(workflowExecutionId);
    }
  }

  async describeWorkflowExecution(
    workflowExecutionId: WorkflowExecutionId
  ): Promise<WorkflowExecution> {
    console.log(`Describing workflow: ${workflowExecutionId.value}`);
    
    // Simulate network delay
    await this.delay(20);

    // Check if workflow exists
    const exists = await this.checkWorkflowExists(workflowExecutionId);
    if (!exists) {
      throw new WorkflowNotFoundError(workflowExecutionId);
    }

    // Return mock workflow execution - in real implementation, this would come from the server
    return {
      workflowExecutionId,
      status: WorkflowExecutionStatus.RUNNING,
      startedAt: new Date(),
    };
  }

  async getWorkflowResult<TResult = any>(
    workflowExecutionId: WorkflowExecutionId,
    timeout?: number
  ): Promise<TResult> {
    console.log(`Getting workflow result: ${workflowExecutionId.value} (timeout: ${timeout || 'none'})`);
    
    // Check if workflow exists
    const exists = await this.checkWorkflowExists(workflowExecutionId);
    if (!exists) {
      throw new WorkflowNotFoundError(workflowExecutionId);
    }

    // In real implementation, this would block until the workflow completes
    // For now, simulate immediate completion
    await this.delay(100);

    return {} as TResult;
  }

  async listWorkflowExecutions(filters?: {
    workflowType?: string;
    status?: WorkflowExecutionStatus;
    startTimeFilter?: {
      earliestTime?: Date;
      latestTime?: Date;
    };
    limit?: number;
    nextPageToken?: string;
  }): Promise<{
    executions: WorkflowExecution[];
    nextPageToken?: string;
  }> {
    console.log('Listing workflow executions with filters:', filters);
    
    // Simulate network delay
    await this.delay(50);

    // Return mock empty list - in real implementation, this would query the server
    return {
      executions: [],
      nextPageToken: undefined
    };
  }

  // =================== PRIVATE HELPER METHODS ===================

  private async checkWorkflowExists(workflowExecutionId: WorkflowExecutionId): Promise<boolean> {
    // In real implementation, this would check with the durable-flow server
    // For now, simulate that workflows always exist unless they have 'not-found' in the ID
    return !workflowExecutionId.value.includes('not-found');
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// =================== WORKFLOW REGISTRY ===================

import type { WorkflowDefinition } from './types';

/**
 * Workflow Registry for registering and managing workflow definitions
 */
export class WorkflowRegistry {
  private static instance?: WorkflowRegistry;
  private readonly workflows = new Map<string, {
    implementation: WorkflowFunction<any, any>;
    options: Partial<WorkflowOptions>;
  }>();

  private constructor() {}

  static getInstance(): WorkflowRegistry {
    if (!WorkflowRegistry.instance) {
      WorkflowRegistry.instance = new WorkflowRegistry();
    }
    return WorkflowRegistry.instance;
  }

  /**
   * Register a workflow implementation
   */
  registerWorkflow<TInput = any, TOutput = any>(
    workflowType: string,
    implementation: WorkflowFunction<TInput, TOutput>,
    options?: Partial<WorkflowOptions>
  ): void {
    if (!workflowType) {
      throw new ValidationError('workflowType is required');
    }

    if (!implementation || typeof implementation !== 'function') {
      throw new ValidationError('implementation must be a function');
    }

    if (options) {
      ValidationUtils.validateWorkflowOptions(options);
    }

    if (this.workflows.has(workflowType)) {
      console.warn(`Workflow type '${workflowType}' is already registered. Overwriting.`);
    }

    this.workflows.set(workflowType, {
      implementation,
      options: options || {}
    });

    console.log(`Registered workflow: ${workflowType}`);
  }

  /**
   * Register multiple workflows at once
   */
  registerWorkflows(definitions: WorkflowDefinition[]): void {
    for (const definition of definitions) {
      this.registerWorkflow(
        definition.type,
        definition.implementation,
        definition.options
      );
    }
  }

  /**
   * Check if a workflow type is registered
   */
  isRegistered(workflowType: string): boolean {
    return this.workflows.has(workflowType);
  }

  /**
   * Get all registered workflow types
   */
  getRegisteredWorkflowTypes(): string[] {
    return Array.from(this.workflows.keys());
  }

  /**
   * Get workflow implementation and options
   */
  getWorkflow(workflowType: string): {
    implementation: WorkflowFunction<any, any>;
    options: Partial<WorkflowOptions>;
  } | undefined {
    return this.workflows.get(workflowType);
  }

  /**
   * Clear all registered workflows (useful for testing)
   */
  clear(): void {
    this.workflows.clear();
  }
}

/**
 * Helper to create workflow definitions
 */
export function createWorkflowDefinition<TInput = any, TOutput = any>(
  type: string,
  implementation: WorkflowFunction<TInput, TOutput>,
  options?: Partial<WorkflowOptions>
): WorkflowDefinition<TInput, TOutput> {
  return {
    type,
    implementation,
    options
  };
}