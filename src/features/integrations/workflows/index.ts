/**
 * MindStream Glass Durable-Flow Integration Workflows
 * 
 * This module defines the main workflow orchestrations for the 50+ integrations
 * architecture using the durable-flow platform for durable execution.
 * 
 * Key Features:
 * - Webhook processing workflows
 * - Data synchronization workflows
 * - Error recovery and retries
 * - Long-running integration processes
 * - Integration health monitoring
 */

import {
  WorkflowContext,
  WorkflowFunction,
  ActivityOptions,
  WorkflowOptions,
  RetryPolicy,
  TimeoutConfig,
  DurationUtils,
  workflow,
  signal,
  query,
} from '@durableflow/sdk';

// =================== TYPES ===================

export interface IntegrationProvider {
  id: string;
  name: string;
  type: 'webhook' | 'polling' | 'realtime';
  capabilities: string[];
  rateLimits: {
    requests_per_minute: number;
    burst_limit: number;
  };
  authConfig: {
    type: 'oauth' | 'api_key' | 'jwt';
    scopes?: string[];
    endpoints?: Record<string, string>;
  };
}

export interface WebhookProcessingInput {
  webhookId: string;
  providerId: string;
  payload: any;
  headers: Record<string, string>;
  signature?: string;
  timestamp: Date;
  retryAttempt?: number;
}

export interface WebhookProcessingOutput {
  webhookId: string;
  status: 'processed' | 'failed' | 'deferred';
  processedData?: any;
  errorMessage?: string;
  nextRetryAt?: Date;
  processingDurationMs: number;
}

export interface DataSyncInput {
  providerId: string;
  syncType: 'full' | 'incremental' | 'targeted';
  entityTypes: string[];
  lastSyncTimestamp?: Date;
  filters?: Record<string, any>;
  batchSize?: number;
  userId: string;
  teamId?: string;
}

export interface DataSyncOutput {
  providerId: string;
  syncId: string;
  status: 'completed' | 'failed' | 'partial';
  recordsProcessed: number;
  recordsSuccessful: number;
  recordsFailed: number;
  errorDetails?: any[];
  nextSyncAt?: Date;
  durationMs: number;
}

export interface IntegrationHealthInput {
  providerId: string;
  checkType: 'connection' | 'auth' | 'rate_limit' | 'full';
  userId: string;
}

export interface IntegrationHealthOutput {
  providerId: string;
  status: 'healthy' | 'degraded' | 'unhealthy';
  checks: Array<{
    type: string;
    status: 'pass' | 'fail' | 'warn';
    message: string;
    latencyMs?: number;
  }>;
  lastCheckAt: Date;
}

// =================== WORKFLOW STATUS TYPES ===================

export interface IntegrationWorkflowStatus {
  activeWebhooks: number;
  activeSyncs: number;
  healthChecks: Record<string, IntegrationHealthOutput>;
  errorRate: number;
  lastActivity: Date;
}

export interface SyncProgress {
  totalRecords: number;
  processedRecords: number;
  currentBatch: number;
  estimatedCompletion: Date;
  currentEntity: string;
}

// =================== STANDARD RETRY POLICIES ===================

export const WEBHOOK_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 5,
  initialInterval: DurationUtils.fromSeconds(1),
  maxInterval: DurationUtils.fromMinutes(5),
  backoffCoefficient: 2.0,
  nonRetryableErrorTypes: [
    'ValidationError',
    'AuthenticationError',
    'PermissionDeniedError',
    'NotFoundError'
  ]
};

export const SYNC_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 3,
  initialInterval: DurationUtils.fromSeconds(30),
  maxInterval: DurationUtils.fromMinutes(15),
  backoffCoefficient: 2.0,
  nonRetryableErrorTypes: [
    'AuthenticationError',
    'PermissionDeniedError'
  ]
};

export const API_CALL_RETRY_POLICY: RetryPolicy = {
  maxAttempts: 4,
  initialInterval: DurationUtils.fromSeconds(2),
  maxInterval: DurationUtils.fromMinutes(2),
  backoffCoefficient: 1.5,
  nonRetryableErrorTypes: [
    'ValidationError',
    'AuthenticationError',
    'PermissionDeniedError',
    'NotFoundError'
  ]
};

// =================== STANDARD TIMEOUT CONFIGS ===================

export const WEBHOOK_TIMEOUT_CONFIG: TimeoutConfig = {
  scheduleToCloseTimeout: DurationUtils.fromMinutes(10),
  scheduleToStartTimeout: DurationUtils.fromMinutes(1),
  startToCloseTimeout: DurationUtils.fromMinutes(5),
  heartbeatTimeout: DurationUtils.fromSeconds(30)
};

export const SYNC_TIMEOUT_CONFIG: TimeoutConfig = {
  scheduleToCloseTimeout: DurationUtils.fromHours(6),
  scheduleToStartTimeout: DurationUtils.fromMinutes(5),
  startToCloseTimeout: DurationUtils.fromHours(4),
  heartbeatTimeout: DurationUtils.fromMinutes(5)
};

export const HEALTH_CHECK_TIMEOUT_CONFIG: TimeoutConfig = {
  scheduleToCloseTimeout: DurationUtils.fromMinutes(5),
  scheduleToStartTimeout: DurationUtils.fromSeconds(30),
  startToCloseTimeout: DurationUtils.fromMinutes(2),
  heartbeatTimeout: DurationUtils.fromSeconds(15)
};

// =================== MAIN ORCHESTRATION WORKFLOW ===================

/**
 * Main Integration Orchestration Workflow
 * 
 * This is the parent workflow that manages all integration activities:
 * - Webhook processing coordination
 * - Scheduled data synchronization
 * - Health monitoring
 * - Error recovery and alerting
 */
export class IntegrationOrchestrationWorkflow {
  private workflowStatus: IntegrationWorkflowStatus = {
    activeWebhooks: 0,
    activeSyncs: 0,
    healthChecks: {},
    errorRate: 0,
    lastActivity: new Date()
  };

  private syncSchedules: Map<string, Date> = new Map();
  private healthCheckSchedules: Map<string, Date> = new Map();

  @workflow({
    name: 'IntegrationOrchestrationWorkflow',
    version: '1.0',
    description: 'Main orchestration workflow for MindStream integration platform'
  })
  async orchestrateIntegrations(
    context: WorkflowContext,
    input: {
      providers: IntegrationProvider[];
      userId: string;
      teamId?: string;
      config: {
        enableWebhooks: boolean;
        enableScheduledSync: boolean;
        enableHealthChecks: boolean;
        syncIntervalMinutes: number;
        healthCheckIntervalMinutes: number;
      };
    }
  ): Promise<void> {
    console.log(`Starting integration orchestration for user ${input.userId}`);
    
    // Set up signal handlers for dynamic control
    context.setSignalHandler('pauseIntegration', this.handlePauseIntegration.bind(this));
    context.setSignalHandler('resumeIntegration', this.handleResumeIntegration.bind(this));
    context.setSignalHandler('updateProvider', this.handleUpdateProvider.bind(this));
    context.setSignalHandler('triggerSync', this.handleTriggerSync.bind(this));

    // Set up query handlers for monitoring
    context.setQueryHandler('getStatus', () => this.workflowStatus);
    context.setQueryHandler('getHealthStatus', () => this.getHealthStatus());
    context.setQueryHandler('getSyncProgress', (providerId: string) => this.getSyncProgress(providerId));

    try {
      // Initialize providers and set up schedules
      for (const provider of input.providers) {
        await this.initializeProvider(context, provider, input.userId, input.teamId);
        
        if (input.config.enableScheduledSync) {
          this.scheduleNextSync(provider.id, input.config.syncIntervalMinutes);
        }
        
        if (input.config.enableHealthChecks) {
          this.scheduleNextHealthCheck(provider.id, input.config.healthCheckIntervalMinutes);
        }
      }

      // Main orchestration loop - runs indefinitely
      while (true) {
        this.workflowStatus.lastActivity = context.now();
        
        // Process scheduled synchronizations
        if (input.config.enableScheduledSync) {
          await this.processScheduledSyncs(context, input.providers, input.userId, input.teamId);
        }
        
        // Process scheduled health checks
        if (input.config.enableHealthChecks) {
          await this.processScheduledHealthChecks(context, input.providers, input.userId);
        }
        
        // Wait for next cycle (1 minute intervals)
        await context.startTimer(DurationUtils.fromMinutes(1));
      }

    } catch (error) {
      console.error('Integration orchestration failed:', error);
      throw error;
    }
  }

  private async initializeProvider(
    context: WorkflowContext,
    provider: IntegrationProvider,
    userId: string,
    teamId?: string
  ): Promise<void> {
    console.log(`Initializing provider: ${provider.name}`);
    
    await context.scheduleActivity(
      'InitializeIntegrationProvider',
      {
        providerId: provider.id,
        userId,
        teamId,
        config: provider
      },
      {
        timeoutConfig: WEBHOOK_TIMEOUT_CONFIG,
        retryPolicy: API_CALL_RETRY_POLICY
      }
    );
  }

  private scheduleNextSync(providerId: string, intervalMinutes: number): void {
    const nextSync = new Date(Date.now() + intervalMinutes * 60 * 1000);
    this.syncSchedules.set(providerId, nextSync);
  }

  private scheduleNextHealthCheck(providerId: string, intervalMinutes: number): void {
    const nextCheck = new Date(Date.now() + intervalMinutes * 60 * 1000);
    this.healthCheckSchedules.set(providerId, nextCheck);
  }

  private async processScheduledSyncs(
    context: WorkflowContext,
    providers: IntegrationProvider[],
    userId: string,
    teamId?: string
  ): Promise<void> {
    const now = context.now();
    
    for (const provider of providers) {
      const scheduledTime = this.syncSchedules.get(provider.id);
      
      if (scheduledTime && now >= scheduledTime) {
        console.log(`Starting scheduled sync for provider: ${provider.name}`);
        
        // Start sync workflow (fire-and-forget)
        context.createChildWorkflow(
          'DataSynchronizationWorkflow',
          {
            providerId: provider.id,
            syncType: 'incremental',
            entityTypes: provider.capabilities,
            userId,
            teamId,
            batchSize: 100
          } as DataSyncInput,
          {
            workflowExecutionId: { 
              value: `sync-${provider.id}-${userId}-${Date.now()}` 
            },
            timeoutConfig: SYNC_TIMEOUT_CONFIG
          }
        );
        
        // Schedule next sync
        this.scheduleNextSync(provider.id, 60); // Default 60 minutes
        this.workflowStatus.activeSyncs++;
      }
    }
  }

  private async processScheduledHealthChecks(
    context: WorkflowContext,
    providers: IntegrationProvider[],
    userId: string
  ): Promise<void> {
    const now = context.now();
    
    for (const provider of providers) {
      const scheduledTime = this.healthCheckSchedules.get(provider.id);
      
      if (scheduledTime && now >= scheduledTime) {
        console.log(`Running health check for provider: ${provider.name}`);
        
        try {
          const healthResult = await context.scheduleActivity<IntegrationHealthOutput>(
            'CheckIntegrationHealth',
            {
              providerId: provider.id,
              checkType: 'full',
              userId
            } as IntegrationHealthInput,
            {
              timeoutConfig: HEALTH_CHECK_TIMEOUT_CONFIG,
              retryPolicy: API_CALL_RETRY_POLICY
            }
          );
          
          this.workflowStatus.healthChecks[provider.id] = healthResult;
          
          // Schedule next health check
          this.scheduleNextHealthCheck(provider.id, 30); // Default 30 minutes
          
        } catch (error) {
          console.error(`Health check failed for provider ${provider.id}:`, error);
          
          // Create unhealthy status
          this.workflowStatus.healthChecks[provider.id] = {
            providerId: provider.id,
            status: 'unhealthy',
            checks: [{
              type: 'connection',
              status: 'fail',
              message: error.message || 'Unknown error'
            }],
            lastCheckAt: now
          };
        }
      }
    }
  }

  // Signal handlers
  @signal('pauseIntegration')
  async handlePauseIntegration(input: { providerId?: string }): Promise<void> {
    console.log('Pausing integration:', input.providerId || 'all');
    // Implementation would pause specific or all integrations
  }

  @signal('resumeIntegration')
  async handleResumeIntegration(input: { providerId?: string }): Promise<void> {
    console.log('Resuming integration:', input.providerId || 'all');
    // Implementation would resume specific or all integrations
  }

  @signal('updateProvider')
  async handleUpdateProvider(input: { provider: IntegrationProvider }): Promise<void> {
    console.log('Updating provider configuration:', input.provider.id);
    // Implementation would update provider configuration
  }

  @signal('triggerSync')
  async handleTriggerSync(input: { providerId: string; syncType: 'full' | 'incremental' }): Promise<void> {
    console.log('Manual sync triggered:', input.providerId, input.syncType);
    // Implementation would trigger immediate sync
  }

  // Query handlers
  @query('getStatus')
  getHealthStatus(): Record<string, IntegrationHealthOutput> {
    return this.workflowStatus.healthChecks;
  }

  @query('getSyncProgress')
  getSyncProgress(providerId: string): SyncProgress | null {
    // This would be implemented to return real-time sync progress
    // For now, return null as placeholder
    return null;
  }
}

// =================== UTILITY FUNCTIONS ===================

/**
 * Create standard activity options for integration activities
 */
export function createIntegrationActivityOptions(
  type: 'webhook' | 'sync' | 'api' | 'health'
): ActivityOptions {
  const configs = {
    webhook: { timeout: WEBHOOK_TIMEOUT_CONFIG, retry: WEBHOOK_RETRY_POLICY },
    sync: { timeout: SYNC_TIMEOUT_CONFIG, retry: SYNC_RETRY_POLICY },
    api: { timeout: WEBHOOK_TIMEOUT_CONFIG, retry: API_CALL_RETRY_POLICY },
    health: { timeout: HEALTH_CHECK_TIMEOUT_CONFIG, retry: API_CALL_RETRY_POLICY }
  };

  return {
    timeoutConfig: configs[type].timeout,
    retryPolicy: configs[type].retry
  };
}

/**
 * Generate unique workflow execution ID
 */
export function generateWorkflowId(
  workflowType: string,
  providerId: string,
  userId: string,
  suffix?: string
): string {
  const timestamp = Date.now();
  const parts = [workflowType, providerId, userId, timestamp];
  if (suffix) parts.push(suffix);
  return parts.join('-');
}

/**
 * Validate integration provider configuration
 */
export function validateIntegrationProvider(provider: IntegrationProvider): void {
  if (!provider.id || !provider.name) {
    throw new Error('Provider ID and name are required');
  }
  
  if (!['webhook', 'polling', 'realtime'].includes(provider.type)) {
    throw new Error('Invalid provider type');
  }
  
  if (!provider.capabilities || provider.capabilities.length === 0) {
    throw new Error('Provider must have at least one capability');
  }
  
  if (!provider.rateLimits || !provider.authConfig) {
    throw new Error('Provider must have rate limits and auth configuration');
  }
}

export * from './webhook-processing';
export * from './data-sync';