/**
 * Workflow and activity decorators for Durable-Flow SDK
 */

import { WorkflowOptions, ActivityOptions } from './types';

// =================== WORKFLOW DECORATORS ===================

/**
 * Decorator for workflow functions
 */
export function workflow(options?: Partial<WorkflowOptions>) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    
    // Add workflow metadata
    if (!target.constructor.workflows) {
      target.constructor.workflows = new Map();
    }
    
    target.constructor.workflows.set(propertyKey, {
      implementation: originalMethod,
      options: options || {}
    });
    
    return descriptor;
  };
}

/**
 * Decorator for signal handlers within workflows
 */
export function signal(signalName?: string) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    const name = signalName || propertyKey;
    
    // Add signal metadata
    if (!target.constructor.signals) {
      target.constructor.signals = new Map();
    }
    
    target.constructor.signals.set(name, {
      handler: originalMethod,
      methodName: propertyKey
    });
    
    return descriptor;
  };
}

/**
 * Decorator for query handlers within workflows
 */
export function query(queryName?: string) {
  return function (target: any, propertyKey: string, descriptor: PropertyDescriptor) {
    const originalMethod = descriptor.value;
    const name = queryName || propertyKey;
    
    // Add query metadata
    if (!target.constructor.queries) {
      target.constructor.queries = new Map();
    }
    
    target.constructor.queries.set(name, {
      handler: originalMethod,
      methodName: propertyKey
    });
    
    return descriptor;
  };
}

// =================== ACTIVITY DECORATORS ===================

/**
 * Decorator for activity functions (already defined in activity.ts, re-export here)
 */
export { Activity } from './activity';

// =================== WORKFLOW CLASS HELPERS ===================

/**
 * Base class for workflow implementations
 */
export abstract class WorkflowImplementation {
  /**
   * Override this method to implement workflow logic
   */
  abstract execute(input: any, context: any): Promise<any>;
  
  /**
   * Get registered signal handlers
   */
  static getSignalHandlers(): Map<string, any> {
    return (this as any).signals || new Map();
  }
  
  /**
   * Get registered query handlers
   */
  static getQueryHandlers(): Map<string, any> {
    return (this as any).queries || new Map();
  }
  
  /**
   * Get workflow metadata
   */
  static getWorkflowMetadata(): Map<string, any> {
    return (this as any).workflows || new Map();
  }
}

/**
 * Base class for activity implementations
 */
export abstract class ActivityImplementation {
  /**
   * Override this method to implement activity logic
   */
  abstract execute(input: any, context: any): Promise<any>;
}

// =================== UTILITY FUNCTIONS ===================

/**
 * Register a workflow class with all its decorators
 */
export function registerWorkflowClass(
  workflowClass: typeof WorkflowImplementation,
  workflowType: string
): void {
  // In a real implementation, this would register the workflow with the runtime
  console.log(`Registering workflow class: ${workflowType}`);
  
  const metadata = workflowClass.getWorkflowMetadata();
  const signals = workflowClass.getSignalHandlers();
  const queries = workflowClass.getQueryHandlers();
  
  console.log(`  - ${metadata.size} workflow methods`);
  console.log(`  - ${signals.size} signal handlers`);
  console.log(`  - ${queries.size} query handlers`);
}

/**
 * Register an activity class
 */
export function registerActivityClass(
  activityClass: typeof ActivityImplementation,
  activityType: string
): void {
  // In a real implementation, this would register the activity with the runtime
  console.log(`Registering activity class: ${activityType}`);
}