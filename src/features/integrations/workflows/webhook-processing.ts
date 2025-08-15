/**
 * MindStream Glass Webhook Processing Workflow
 * 
 * This workflow handles incoming webhooks from 50+ integration providers
 * with durable execution, automatic retries, and comprehensive error handling.
 * 
 * Key Features:
 * - Signature verification and security validation
 * - Provider-specific payload transformation
 * - Batch processing for high throughput
 * - Real-time processing with EventBridge integration
 * - Automatic retry with exponential backoff
 * - Dead letter queue for failed webhooks
 */

import {
  WorkflowContext,
  WorkflowFunction,
  ActivityOptions,
  DurationUtils,
  workflow,
  signal,
  query,
} from '@durableflow/sdk';

import {
  WebhookProcessingInput,
  WebhookProcessingOutput,
  WEBHOOK_RETRY_POLICY,
  WEBHOOK_TIMEOUT_CONFIG,
  createIntegrationActivityOptions,
  generateWorkflowId,
} from './index';

// =================== WEBHOOK PROCESSING TYPES ===================

export interface WebhookBatch {
  batchId: string;
  webhooks: WebhookProcessingInput[];
  providerId: string;
  userId: string;
  teamId?: string;
  batchSize: number;
  createdAt: Date;
}

export interface WebhookProcessingResult {
  webhookId: string;
  status: 'success' | 'failed' | 'deferred' | 'filtered';
  data?: any;
  error?: string;
  retryCount: number;
  processingTimeMs: number;
}

export interface WebhookBatchResult {
  batchId: string;
  results: WebhookProcessingResult[];
  totalProcessed: number;
  successCount: number;
  failedCount: number;
  deferredCount: number;
  filteredCount: number;
  totalProcessingTimeMs: number;
  avgProcessingTimeMs: number;
}

export interface WebhookValidationResult {
  isValid: boolean;
  errorMessage?: string;
  shouldRetry: boolean;
  extractedData?: any;
  providerId: string;
  eventType?: string;
}

// =================== WEBHOOK DEDUPLICATION ===================

export interface DuplicateCheckInput {
  webhookId: string;
  providerId: string;
  payload: any;
  headers: Record<string, string>;
  deduplicationWindow: number; // minutes
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  originalWebhookId?: string;
  originalTimestamp?: Date;
  reason?: string;
}

// =================== SINGLE WEBHOOK PROCESSING WORKFLOW ===================

/**
 * Individual Webhook Processing Workflow
 * 
 * Processes a single webhook with full validation, transformation, and storage.
 * Designed to be called from the batch processor or directly for real-time processing.
 */
export class WebhookProcessingWorkflow {
  private processingStatus: 'initializing' | 'validating' | 'transforming' | 'storing' | 'completed' | 'failed' = 'initializing';
  private retryCount: number = 0;
  private startTime: Date = new Date();
  private validationResult?: WebhookValidationResult;

  @workflow({
    name: 'WebhookProcessingWorkflow',
    version: '1.0',
    description: 'Process individual webhook with validation, transformation, and storage'
  })
  async processWebhook(
    context: WorkflowContext,
    input: WebhookProcessingInput
  ): Promise<WebhookProcessingOutput> {
    this.startTime = context.now();
    this.retryCount = input.retryAttempt || 0;
    
    console.log(`Processing webhook ${input.webhookId} from provider ${input.providerId}`);

    // Set up query handlers for monitoring
    context.setQueryHandler('getStatus', () => ({
      status: this.processingStatus,
      retryCount: this.retryCount,
      startTime: this.startTime,
      validationResult: this.validationResult
    }));

    try {
      // Step 1: Validate webhook signature and payload
      this.processingStatus = 'validating';
      this.validationResult = await context.scheduleActivity<WebhookValidationResult>(
        'ValidateWebhookSignature',
        {
          providerId: input.providerId,
          payload: input.payload,
          headers: input.headers,
          signature: input.signature,
          timestamp: input.timestamp
        },
        createIntegrationActivityOptions('webhook')
      );

      if (!this.validationResult.isValid) {
        if (!this.validationResult.shouldRetry) {
          // Permanent failure - don't retry
          return this.createFailureResult(
            input.webhookId, 
            `Validation failed: ${this.validationResult.errorMessage}`,
            context.now()
          );
        }
        throw new Error(`Webhook validation failed: ${this.validationResult.errorMessage}`);
      }

      // Step 2: Check for duplicates
      const duplicateCheck = await context.scheduleActivity<DuplicateCheckResult>(
        'CheckWebhookDuplicate',
        {
          webhookId: input.webhookId,
          providerId: input.providerId,
          payload: input.payload,
          headers: input.headers,
          deduplicationWindow: 60 // 60 minutes
        } as DuplicateCheckInput,
        createIntegrationActivityOptions('api')
      );

      if (duplicateCheck.isDuplicate) {
        console.log(`Duplicate webhook detected: ${input.webhookId}, original: ${duplicateCheck.originalWebhookId}`);
        return {
          webhookId: input.webhookId,
          status: 'processed', // Mark as processed since it's already handled
          processingDurationMs: Date.now() - this.startTime.getTime(),
        };
      }

      // Step 3: Transform webhook data
      this.processingStatus = 'transforming';
      const transformedData = await context.scheduleActivity(
        'TransformWebhookData',
        {
          providerId: input.providerId,
          eventType: this.validationResult.eventType,
          rawData: input.payload,
          extractedData: this.validationResult.extractedData,
          headers: input.headers
        },
        createIntegrationActivityOptions('webhook')
      );

      // Step 4: Store processed data
      this.processingStatus = 'storing';
      const storageResult = await context.scheduleActivity(
        'StoreWebhookData',
        {
          webhookId: input.webhookId,
          providerId: input.providerId,
          eventType: this.validationResult.eventType,
          transformedData,
          originalPayload: input.payload,
          processedAt: context.now()
        },
        createIntegrationActivityOptions('api')
      );

      // Step 5: Trigger downstream workflows if needed
      if (storageResult.triggerSync) {
        await context.scheduleActivity(
          'TriggerDownstreamSync',
          {
            providerId: input.providerId,
            eventType: this.validationResult.eventType,
            affectedEntities: storageResult.affectedEntities,
            webhookId: input.webhookId
          },
          createIntegrationActivityOptions('api')
        );
      }

      // Step 6: Send to EventBridge for real-time processing
      if (storageResult.publishEvent) {
        await context.scheduleActivity(
          'PublishWebhookEvent',
          {
            eventSource: 'mindstream.integrations',
            eventType: `webhook.${input.providerId}.${this.validationResult.eventType}`,
            eventData: transformedData,
            metadata: {
              webhookId: input.webhookId,
              providerId: input.providerId,
              processedAt: context.now(),
              retryCount: this.retryCount
            }
          },
          createIntegrationActivityOptions('api')
        );
      }

      this.processingStatus = 'completed';
      const processingDuration = context.now().getTime() - this.startTime.getTime();

      console.log(`Successfully processed webhook ${input.webhookId} in ${processingDuration}ms`);

      return {
        webhookId: input.webhookId,
        status: 'processed',
        processedData: transformedData,
        processingDurationMs: processingDuration
      };

    } catch (error) {
      console.error(`Webhook processing failed for ${input.webhookId}:`, error);
      this.processingStatus = 'failed';
      
      const processingDuration = context.now().getTime() - this.startTime.getTime();
      
      // Check if we should retry
      if (this.shouldRetryWebhook(error, this.retryCount)) {
        return {
          webhookId: input.webhookId,
          status: 'deferred',
          errorMessage: error.message,
          nextRetryAt: this.calculateNextRetry(this.retryCount + 1),
          processingDurationMs: processingDuration
        };
      }

      return this.createFailureResult(input.webhookId, error.message, context.now());
    }
  }

  private createFailureResult(
    webhookId: string, 
    errorMessage: string, 
    now: Date
  ): WebhookProcessingOutput {
    return {
      webhookId,
      status: 'failed',
      errorMessage,
      processingDurationMs: now.getTime() - this.startTime.getTime()
    };
  }

  private shouldRetryWebhook(error: any, retryCount: number): boolean {
    // Don't retry if we've exceeded max attempts
    if (retryCount >= WEBHOOK_RETRY_POLICY.maxAttempts) {
      return false;
    }

    // Don't retry validation errors or non-retryable errors
    const nonRetryableTypes = [
      'ValidationError',
      'AuthenticationError', 
      'PermissionDeniedError',
      'NotFoundError',
      'InvalidSignatureError'
    ];

    const errorType = error.constructor.name || error.name || 'Error';
    return !nonRetryableTypes.includes(errorType);
  }

  private calculateNextRetry(attempt: number): Date {
    // Exponential backoff: 2^attempt seconds, max 5 minutes
    const delaySeconds = Math.min(Math.pow(2, attempt), 300);
    return new Date(Date.now() + delaySeconds * 1000);
  }
}

// =================== BATCH WEBHOOK PROCESSING WORKFLOW ===================

/**
 * Batch Webhook Processing Workflow
 * 
 * Processes multiple webhooks in parallel for high-throughput scenarios.
 * Includes batch-level error handling and retry logic.
 */
export class WebhookBatchProcessingWorkflow {
  private batchStatus: 'initializing' | 'processing' | 'completing' | 'completed' | 'failed' = 'initializing';
  private processedCount: number = 0;
  private successCount: number = 0;
  private failedCount: number = 0;
  private startTime: Date = new Date();

  @workflow({
    name: 'WebhookBatchProcessingWorkflow',
    version: '1.0',
    description: 'Process batch of webhooks with parallel execution and batch-level monitoring'
  })
  async processBatch(
    context: WorkflowContext,
    input: WebhookBatch
  ): Promise<WebhookBatchResult> {
    this.startTime = context.now();
    console.log(`Processing webhook batch ${input.batchId} with ${input.webhooks.length} webhooks`);

    // Set up query handlers for batch monitoring
    context.setQueryHandler('getBatchStatus', () => ({
      batchId: input.batchId,
      status: this.batchStatus,
      total: input.webhooks.length,
      processed: this.processedCount,
      successful: this.successCount,
      failed: this.failedCount,
      startTime: this.startTime,
      processingTimeMs: context.now().getTime() - this.startTime.getTime()
    }));

    try {
      this.batchStatus = 'processing';
      
      // Process webhooks in parallel with controlled concurrency
      const concurrentLimit = 10; // Process max 10 webhooks at once
      const results: WebhookProcessingResult[] = [];
      
      for (let i = 0; i < input.webhooks.length; i += concurrentLimit) {
        const batch = input.webhooks.slice(i, i + concurrentLimit);
        
        // Process current batch in parallel
        const batchPromises = batch.map(webhook => 
          this.processWebhookInBatch(context, webhook)
        );
        
        const batchResults = await Promise.allSettled(batchPromises);
        
        // Process results and update counters
        batchResults.forEach((result, index) => {
          this.processedCount++;
          
          if (result.status === 'fulfilled') {
            results.push(result.value);
            if (result.value.status === 'success') {
              this.successCount++;
            } else {
              this.failedCount++;
            }
          } else {
            // Promise rejected - create failed result
            this.failedCount++;
            results.push({
              webhookId: batch[index].webhookId,
              status: 'failed',
              error: result.reason?.message || 'Unknown error',
              retryCount: batch[index].retryAttempt || 0,
              processingTimeMs: 0
            });
          }
        });

        // Small delay between batches to prevent overwhelming downstream services
        if (i + concurrentLimit < input.webhooks.length) {
          await context.startTimer(DurationUtils.fromMilliseconds(100));
        }
      }

      this.batchStatus = 'completing';

      // Store batch results
      await context.scheduleActivity(
        'StoreBatchResults',
        {
          batchId: input.batchId,
          results,
          summary: {
            totalProcessed: this.processedCount,
            successCount: this.successCount,
            failedCount: this.failedCount,
            deferredCount: results.filter(r => r.status === 'deferred').length,
            processingTimeMs: context.now().getTime() - this.startTime.getTime()
          }
        },
        createIntegrationActivityOptions('api')
      );

      this.batchStatus = 'completed';
      const totalProcessingTime = context.now().getTime() - this.startTime.getTime();

      console.log(`Batch ${input.batchId} completed: ${this.successCount}/${this.processedCount} successful`);

      return {
        batchId: input.batchId,
        results,
        totalProcessed: this.processedCount,
        successCount: this.successCount,
        failedCount: this.failedCount,
        deferredCount: results.filter(r => r.status === 'deferred').length,
        filteredCount: results.filter(r => r.status === 'filtered').length,
        totalProcessingTimeMs: totalProcessingTime,
        avgProcessingTimeMs: totalProcessingTime / this.processedCount
      };

    } catch (error) {
      console.error(`Batch processing failed for ${input.batchId}:`, error);
      this.batchStatus = 'failed';
      throw error;
    }
  }

  private async processWebhookInBatch(
    context: WorkflowContext,
    webhook: WebhookProcessingInput
  ): Promise<WebhookProcessingResult> {
    const startTime = Date.now();
    
    try {
      // Start child workflow for individual webhook processing
      const result = await context.createChildWorkflow<WebhookProcessingOutput>(
        'WebhookProcessingWorkflow',
        webhook,
        {
          workflowExecutionId: { 
            value: generateWorkflowId('webhook', webhook.providerId, 'batch', webhook.webhookId)
          },
          timeoutConfig: WEBHOOK_TIMEOUT_CONFIG
        }
      );

      const processingTime = Date.now() - startTime;

      return {
        webhookId: webhook.webhookId,
        status: result.status === 'processed' ? 'success' : 
               result.status === 'deferred' ? 'deferred' : 'failed',
        data: result.processedData,
        error: result.errorMessage,
        retryCount: webhook.retryAttempt || 0,
        processingTimeMs: processingTime
      };

    } catch (error) {
      const processingTime = Date.now() - startTime;
      
      return {
        webhookId: webhook.webhookId,
        status: 'failed',
        error: error.message || 'Unknown error',
        retryCount: webhook.retryAttempt || 0,
        processingTimeMs: processingTime
      };
    }
  }
}

// =================== HIGH-VOLUME WEBHOOK COORDINATOR ===================

/**
 * High-Volume Webhook Coordinator
 * 
 * Manages webhook processing for high-throughput scenarios (>1000 webhooks/minute).
 * Includes intelligent batching, load balancing, and backpressure management.
 */
export class HighVolumeWebhookCoordinator {
  private coordinatorStatus: 'initializing' | 'active' | 'throttled' | 'stopped' = 'initializing';
  private totalWebhooksReceived: number = 0;
  private totalWebhooksProcessed: number = 0;
  private activeBatches: number = 0;
  private maxConcurrentBatches: number = 5;

  @workflow({
    name: 'HighVolumeWebhookCoordinator',
    version: '1.0',
    description: 'Coordinate high-volume webhook processing with intelligent batching and throttling'
  })
  async coordinateHighVolumeProcessing(
    context: WorkflowContext,
    input: {
      webhookQueue: WebhookProcessingInput[];
      batchSize: number;
      maxConcurrentBatches: number;
      throttleThreshold: number;
      userId: string;
      teamId?: string;
    }
  ): Promise<{
    totalProcessed: number;
    totalSuccessful: number;
    totalFailed: number;
    batchesCreated: number;
    processingTimeMs: number;
  }> {
    const startTime = context.now();
    this.maxConcurrentBatches = input.maxConcurrentBatches;
    this.coordinatorStatus = 'active';

    console.log(`Starting high-volume webhook coordination for ${input.webhookQueue.length} webhooks`);

    // Set up signal handlers for dynamic control
    context.setSignalHandler('pauseProcessing', () => {
      this.coordinatorStatus = 'throttled';
      console.log('Webhook processing paused');
    });

    context.setSignalHandler('resumeProcessing', () => {
      this.coordinatorStatus = 'active';
      console.log('Webhook processing resumed');
    });

    context.setSignalHandler('addWebhooks', async (newWebhooks: WebhookProcessingInput[]) => {
      console.log(`Adding ${newWebhooks.length} new webhooks to queue`);
      input.webhookQueue.push(...newWebhooks);
      this.totalWebhooksReceived += newWebhooks.length;
    });

    // Set up query handlers for monitoring
    context.setQueryHandler('getCoordinatorStatus', () => ({
      status: this.coordinatorStatus,
      totalReceived: this.totalWebhooksReceived,
      totalProcessed: this.totalWebhooksProcessed,
      activeBatches: this.activeBatches,
      queueDepth: input.webhookQueue.length,
      processingRate: this.calculateProcessingRate(context.now(), startTime)
    }));

    let totalSuccessful = 0;
    let totalFailed = 0;
    let batchesCreated = 0;

    try {
      // Process webhooks in batches
      while (input.webhookQueue.length > 0 && this.coordinatorStatus !== 'stopped') {
        // Check if we should throttle
        if (this.coordinatorStatus === 'throttled') {
          console.log('Processing throttled, waiting...');
          await context.startTimer(DurationUtils.fromSeconds(5));
          continue;
        }

        // Check if we've reached max concurrent batches
        if (this.activeBatches >= this.maxConcurrentBatches) {
          console.log('Max concurrent batches reached, waiting...');
          await context.startTimer(DurationUtils.fromSeconds(1));
          continue;
        }

        // Create next batch
        const batchWebhooks = input.webhookQueue.splice(0, input.batchSize);
        if (batchWebhooks.length === 0) break;

        const batch: WebhookBatch = {
          batchId: `batch-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          webhooks: batchWebhooks,
          providerId: this.extractPrimaryProvider(batchWebhooks),
          userId: input.userId,
          teamId: input.teamId,
          batchSize: batchWebhooks.length,
          createdAt: context.now()
        };

        // Start batch processing (fire-and-forget)
        this.activeBatches++;
        batchesCreated++;

        context.createChildWorkflow<WebhookBatchResult>(
          'WebhookBatchProcessingWorkflow',
          batch,
          {
            workflowExecutionId: { value: `batch-${batch.batchId}` },
            timeoutConfig: {
              scheduleToCloseTimeout: DurationUtils.fromHours(1),
              scheduleToStartTimeout: DurationUtils.fromMinutes(5),
              startToCloseTimeout: DurationUtils.fromMinutes(30)
            }
          }
        ).then(result => {
          // Update counters when batch completes
          this.activeBatches--;
          this.totalWebhooksProcessed += result.totalProcessed;
          totalSuccessful += result.successCount;
          totalFailed += result.failedCount;
          
          console.log(`Batch ${batch.batchId} completed: ${result.successCount}/${result.totalProcessed} successful`);
        }).catch(error => {
          this.activeBatches--;
          console.error(`Batch ${batch.batchId} failed:`, error);
        });

        // Small delay between batch creation to prevent overwhelming the system
        await context.startTimer(DurationUtils.fromMilliseconds(500));
      }

      // Wait for all batches to complete
      while (this.activeBatches > 0) {
        console.log(`Waiting for ${this.activeBatches} batches to complete...`);
        await context.startTimer(DurationUtils.fromSeconds(2));
      }

      this.coordinatorStatus = 'stopped';
      const totalProcessingTime = context.now().getTime() - startTime.getTime();

      console.log(`High-volume coordination completed: ${totalSuccessful + totalFailed} webhooks processed in ${batchesCreated} batches`);

      return {
        totalProcessed: totalSuccessful + totalFailed,
        totalSuccessful,
        totalFailed,
        batchesCreated,
        processingTimeMs: totalProcessingTime
      };

    } catch (error) {
      console.error('High-volume webhook coordination failed:', error);
      this.coordinatorStatus = 'stopped';
      throw error;
    }
  }

  private extractPrimaryProvider(webhooks: WebhookProcessingInput[]): string {
    // Find the most common provider ID in the batch
    const providerCounts = webhooks.reduce((acc, webhook) => {
      acc[webhook.providerId] = (acc[webhook.providerId] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return Object.keys(providerCounts).reduce((a, b) => 
      providerCounts[a] > providerCounts[b] ? a : b
    );
  }

  private calculateProcessingRate(now: Date, startTime: Date): number {
    const elapsedSeconds = (now.getTime() - startTime.getTime()) / 1000;
    return elapsedSeconds > 0 ? this.totalWebhooksProcessed / elapsedSeconds : 0;
  }
}

// =================== UTILITY FUNCTIONS ===================

/**
 * Create webhook processing input from raw webhook data
 */
export function createWebhookProcessingInput(
  webhookId: string,
  providerId: string,
  rawPayload: any,
  headers: Record<string, string>,
  signature?: string
): WebhookProcessingInput {
  return {
    webhookId,
    providerId,
    payload: rawPayload,
    headers,
    signature,
    timestamp: new Date(),
    retryAttempt: 0
  };
}

/**
 * Group webhooks by provider for batch processing
 */
export function groupWebhooksByProvider(
  webhooks: WebhookProcessingInput[]
): Map<string, WebhookProcessingInput[]> {
  const groups = new Map<string, WebhookProcessingInput[]>();
  
  webhooks.forEach(webhook => {
    const existing = groups.get(webhook.providerId) || [];
    existing.push(webhook);
    groups.set(webhook.providerId, existing);
  });
  
  return groups;
}

/**
 * Calculate optimal batch size based on provider characteristics
 */
export function calculateOptimalBatchSize(providerId: string, defaultSize: number = 50): number {
  // Provider-specific batch size optimization
  const providerOptimizations: Record<string, number> = {
    'slack': 25,      // Slack has stricter rate limits
    'salesforce': 100, // Salesforce can handle larger batches
    'github': 75,     // GitHub has moderate rate limits
    'jira': 50,       // JIRA standard batch size
    'trello': 30,     // Trello has lower rate limits
    'asana': 40,      // Asana moderate batch size
    'notion': 20,     // Notion has stricter limits
  };

  return providerOptimizations[providerId] || defaultSize;
}