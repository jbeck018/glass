/**
 * Webhook Processing Workflow - Reliable webhook processing with retries
 * TypeScript implementation with proper type safety and durable-flow SDK integration
 */

import {
  WorkflowFunction,
  WorkflowContext,
  ActivityOptions,
  workflow,
  Duration
} from '@durableflow/sdk';

// createDuration utility functions
export const createDuration = {
  fromMinutes: (minutes: number): Duration => ({ seconds: minutes * 60 } as Duration),
  fromSeconds: (seconds: number): Duration => ({ seconds } as Duration),
  fromHours: (hours: number): Duration => ({ seconds: hours * 3600 } as Duration),
  fromMilliseconds: (ms: number): Duration => ({ seconds: ms / 1000 } as Duration),
};

// Mock createActivityProxy since it's not available in the SDK - handled by function below
import {
  WebhookProcessingConfig,
  WebhookProcessingSession,
  WebhookProcessingResult,
  IntegrationRecord,
  IntegrationConfig,
  RateLimitResult,
  WebhookEventCategory,
  ProcessingError
} from '@mindstream/types';

// Activity definitions for webhook processing
interface WebhookActivities {
  startWebhookProcessing(session: WebhookProcessingSession): Promise<void>;
  validateWebhookPayload(integrationId: string, payload: unknown, headers: Record<string, string>): Promise<{ valid: boolean; error?: string }>;
  checkWebhookDuplicate(integrationId: string, payload: unknown, headers: Record<string, string>): Promise<boolean>;
  markWebhookAsSkipped(eventId: string, reason: string): Promise<void>;
  getIntegrationConfig(integrationId: string): Promise<IntegrationConfig | null>;
  getDataMappings(integrationId: string): Promise<Record<string, unknown>>;
  transformWebhookData(payload: unknown, mappings: Record<string, unknown>, schema: unknown): Promise<Record<string, unknown>>;
  determineWebhookEventType(integrationId: string, payload: unknown, headers: Record<string, string>): Promise<{ category: WebhookEventCategory; name: string }>;
  completeWebhookProcessing(session: WebhookProcessingSession): Promise<void>;
  failWebhookProcessing(session: WebhookProcessingSession): Promise<void>;
  emitWebhookEvent(eventType: string, eventId: string, integrationId: string, data: Record<string, unknown>): Promise<void>;
  scheduleWebhookRetry(eventId: string, errorMessage: string, delayMs: number): Promise<void>;
  markWebhookAsFailed(eventId: string, errorMessage: string): Promise<void>;
  
  // Data sync activities
  checkWebhookRateLimit(integrationId: string): Promise<RateLimitResult>;
  determineRecordOperation(integrationId: string, record: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<{ type: string; entityType: string; existingId?: string }>;
  createRecord(integrationId: string, record: Record<string, unknown>, entityType: string): Promise<{ success: boolean; id?: string; created?: boolean }>;
  updateRecord(integrationId: string, record: Record<string, unknown>, entityType: string, existingId: string): Promise<{ success: boolean; updated?: boolean }>;
  deleteRecord(integrationId: string, existingId: string, entityType: string): Promise<{ success: boolean; deleted?: boolean }>;
  upsertRecord(integrationId: string, record: Record<string, unknown>, entityType: string): Promise<{ success: boolean; created?: boolean; updated?: boolean }>;
  logDataSyncOperation(integrationId: string, operation: unknown, result: unknown): Promise<void>;
  updateLastWebhookTimestamp(integrationId: string, timestamp: number): Promise<void>;
  
  // Notification activities
  determineNotificationTargets(integrationId: string, notification: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<Array<{ id: string; type: string }>>;
  getNotificationPreferences(targetId: string, targetType: string): Promise<{ enabled: boolean; channels: string[] }>;
  sendNotification(target: { id: string; type: string }, notification: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }, preferences: { enabled: boolean; channels: string[] }): Promise<void>;
  logNotificationWebhook(integrationId: string, notification: Record<string, unknown>, targets: Array<{ id: string; type: string }>): Promise<void>;
  
  // Status update activities
  applyStatusUpdate(integrationId: string, update: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<void>;
  checkIntegrationHealth(integrationId: string): Promise<void>;
  logStatusUpdate(integrationId: string, update: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<void>;
  
  // System event activities
  handleAuthRevoked(integrationId: string, data: Record<string, unknown>): Promise<void>;
  handlePermissionChanged(integrationId: string, data: Record<string, unknown>): Promise<void>;
  handleRateLimitChanged(integrationId: string, data: Record<string, unknown>): Promise<void>;
  handleWebhookTest(integrationId: string, data: Record<string, unknown>): Promise<void>;
  handleGenericSystemEvent(integrationId: string, data: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<void>;
  logSystemEvent(integrationId: string, data: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<void>;
  
  // Generic webhook activities
  storeGenericWebhookData(integrationId: string, data: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<void>;
  getCustomWebhookHandlers(integrationId: string, eventTypeName: string): Promise<unknown[]>;
  executeCustomWebhookHandler(handler: unknown, data: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<void>;
  logGenericWebhook(integrationId: string, data: Record<string, unknown>, eventType: { name: string; category: WebhookEventCategory }): Promise<void>;
}

// Activity options configuration
const ACTIVITY_OPTIONS: ActivityOptions = {
  startToCloseTimeout: createDuration.fromSeconds(300), // 5 minutes
  heartbeatTimeout: createDuration.fromSeconds(30),
  retryPolicy: {
    maxAttempts: 5,
    initialInterval: createDuration.fromSeconds(1),
    maxInterval: createDuration.fromSeconds(30),
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['ValidationError', 'AuthenticationError']
  }
};

/**
 * Main webhook processing workflow
 * Handles incoming webhooks with validation, transformation, and routing
 */
export async function webhookProcessingWorkflow(
  config: WebhookProcessingConfig,
  context: WorkflowContext
): Promise<WebhookProcessingResult> {
  const { eventId, integrationId, payload, headers, isRetry, retryCount = 0 } = config;
  
  console.log(`[WebhookProcessingWorkflow] Processing webhook event ${eventId} for integration ${integrationId}`);

  // Create activity proxy with proper typing
  const activities = createActivityProxy(context);

  const processingSession: WebhookProcessingSession = {
    id: generateUuid(),
    eventId,
    integrationId,
    startTime: Date.now(),
    status: 'processing',
    isRetry,
    retryCount
  };

  try {
    // Start processing session
    await activities.startWebhookProcessing(processingSession);

    // Validate webhook payload
    const validationResult = await activities.validateWebhookPayload(integrationId, payload, headers);
    if (!validationResult.valid) {
      throw new Error(`Webhook validation failed: ${validationResult.error}`);
    }

    // Check for duplicate webhook (idempotency)
    const isDuplicate = await activities.checkWebhookDuplicate(integrationId, payload, headers);
    if (isDuplicate) {
      console.log(`[WebhookProcessingWorkflow] Duplicate webhook detected for event ${eventId}, skipping`);
      await activities.markWebhookAsSkipped(eventId, 'duplicate');
      return { success: true, eventType: 'duplicate' };
    }

    // Get integration configuration and data mappings
    const [integration, dataMappings] = await Promise.all([
      activities.getIntegrationConfig(integrationId),
      activities.getDataMappings(integrationId)
    ]);

    if (!integration) {
      throw new Error(`Integration ${integrationId} not found`);
    }

    // Transform webhook data according to mappings
    const transformedData = await activities.transformWebhookData(payload, dataMappings, integration.dataSchema || {});

    // Determine webhook event type and route accordingly
    const eventType = await activities.determineWebhookEventType(integrationId, payload, headers);
    
    let processingResult: WebhookProcessingResult;
    switch (eventType.category) {
      case 'data_sync':
        processingResult = await processDataSyncWebhook(integrationId, transformedData, eventType, activities, context);
        break;
      case 'notification':
        processingResult = await processNotificationWebhook(integrationId, transformedData, eventType, activities);
        break;
      case 'status_update':
        processingResult = await processStatusUpdateWebhook(integrationId, transformedData, eventType, activities);
        break;
      case 'system_event':
        processingResult = await processSystemEventWebhook(integrationId, transformedData, eventType, activities);
        break;
      default:
        processingResult = await processGenericWebhook(integrationId, transformedData, eventType, activities);
    }

    // Update processing session with results
    processingSession.status = 'completed';
    processingSession.endTime = Date.now();
    processingSession.duration = processingSession.endTime - processingSession.startTime;
    processingSession.result = processingResult;

    await activities.completeWebhookProcessing(processingSession);

    // Emit webhook processed event
    await activities.emitWebhookEvent('processed', eventId, integrationId, {
      eventType: eventType.name,
      result: processingResult,
      duration: processingSession.duration
    });

    console.log(`[WebhookProcessingWorkflow] Successfully processed webhook ${eventId}`);
    return processingResult;

  } catch (error) {
    console.error(`[WebhookProcessingWorkflow] Failed to process webhook ${eventId}:`, error);

    // Update processing session with error
    processingSession.status = 'failed';
    processingSession.endTime = Date.now();
    processingSession.duration = processingSession.endTime - processingSession.startTime;
    processingSession.error = error instanceof Error ? error.message : String(error);

    await activities.failWebhookProcessing(processingSession);

    // Emit webhook failed event
    await activities.emitWebhookEvent('failed', eventId, integrationId, {
      error: processingSession.error,
      duration: processingSession.duration,
      retryCount: processingSession.retryCount
    });

    // Determine if we should retry
    if (shouldRetryWebhookProcessing(error, processingSession)) {
      console.log(`[WebhookProcessingWorkflow] Scheduling retry for webhook ${eventId}`);
      await activities.scheduleWebhookRetry(eventId, processingSession.error, calculateRetryDelay(processingSession.retryCount));
    } else {
      // Mark as permanently failed
      await activities.markWebhookAsFailed(eventId, processingSession.error);
    }

    throw error;
  }
};

/**
 * Create typed activity proxy
 */
function createActivityProxy(context: WorkflowContext): WebhookActivities {
  // Mock implementation - in a real scenario this would create activity proxies
  return {} as WebhookActivities;
}

/**
 * Process data synchronization webhooks
 */
async function processDataSyncWebhook(
  integrationId: string,
  transformedData: Record<string, unknown>,
  eventType: { name: string; category: WebhookEventCategory },
  activities: WebhookActivities,
  context: WorkflowContext
): Promise<WebhookProcessingResult> {
  console.log(`[WebhookProcessingWorkflow] Processing data sync webhook: ${eventType.name}`);

  const result: WebhookProcessingResult = {
    success: true,
    eventType: eventType.name,
    processedRecords: 0,
    errors: []
  };

  try {
    // Extract records from transformed data
    const records = (transformedData.records as Record<string, unknown>[]) || [transformedData];

    for (const record of records) {
      try {
        // Check rate limits before processing each record
        const rateLimitResult = await activities.checkWebhookRateLimit(integrationId);
        if (!rateLimitResult.allowed && rateLimitResult.retryAfter) {
          await context.startTimer(createDuration.fromSeconds(rateLimitResult.retryAfter));
        }

        // Determine operation type (create, update, delete)
        const operation = await activities.determineRecordOperation(integrationId, record, eventType);

        let operationResult;
        switch (operation.type) {
          case 'create':
            operationResult = await activities.createRecord(integrationId, record, operation.entityType);
            break;
          case 'update':
            operationResult = await activities.updateRecord(integrationId, record, operation.entityType, operation.existingId!);
            break;
          case 'delete':
            operationResult = await activities.deleteRecord(integrationId, operation.existingId!, operation.entityType);
            break;
          case 'upsert':
            operationResult = await activities.upsertRecord(integrationId, record, operation.entityType);
            break;
        }

        if (result.processedRecords !== undefined) {
          result.processedRecords++;
        }

        // Log the operation for audit trail
        await activities.logDataSyncOperation(integrationId, operation, operationResult);

      } catch (recordError) {
        console.error(`[WebhookProcessingWorkflow] Error processing record:`, recordError);
        if (result.errors) {
          result.errors.push({
            code: 'RECORD_PROCESSING_ERROR',
            message: recordError instanceof Error ? recordError.message : String(recordError),
            record_id: (record.id as string) || 'unknown'
          });
        }
      }
    }

    // Update integration last sync timestamp
    await activities.updateLastWebhookTimestamp(integrationId, Date.now());

    return result;

  } catch (error) {
    console.error(`[WebhookProcessingWorkflow] Data sync webhook processing failed:`, error);
    result.success = false;
    if (result.errors) {
      result.errors.push({
        code: 'DATA_SYNC_ERROR',
        message: error instanceof Error ? error.message : String(error)
      });
    }
    return result;
  }
}

/**
 * Process notification webhooks
 */
async function processNotificationWebhook(
  integrationId: string,
  transformedData: Record<string, unknown>,
  eventType: { name: string; category: WebhookEventCategory },
  activities: WebhookActivities
): Promise<WebhookProcessingResult> {
  console.log(`[WebhookProcessingWorkflow] Processing notification webhook: ${eventType.name}`);

  const result: WebhookProcessingResult = {
    success: true,
    eventType: eventType.name,
    processedRecords: 0,
    errors: []
  };

  try {
    const notifications = (transformedData.notifications as Record<string, unknown>[]) || [transformedData];

    for (const notification of notifications) {
      try {
        const targets = await activities.determineNotificationTargets(integrationId, notification, eventType);

        for (const target of targets) {
          const preferences = await activities.getNotificationPreferences(target.id, target.type);
          
          if (preferences.enabled && preferences.channels.includes(eventType.name)) {
            await activities.sendNotification(target, notification, eventType, preferences);
          }
        }

        await activities.logNotificationWebhook(integrationId, notification, targets);
        
        if (result.processedRecords !== undefined) {
          result.processedRecords++;
        }

      } catch (notificationError) {
        console.error(`[WebhookProcessingWorkflow] Error processing notification:`, notificationError);
        if (result.errors) {
          result.errors.push({
            code: 'NOTIFICATION_ERROR',
            message: notificationError instanceof Error ? notificationError.message : String(notificationError),
            record_id: (notification.id as string) || 'unknown'
          });
        }
      }
    }

    return result;

  } catch (error) {
    console.error(`[WebhookProcessingWorkflow] Notification webhook processing failed:`, error);
    result.success = false;
    if (result.errors) {
      result.errors.push({
        code: 'NOTIFICATION_PROCESSING_ERROR',
        message: error instanceof Error ? error.message : String(error)
      });
    }
    return result;
  }
}

/**
 * Process status update webhooks
 */
async function processStatusUpdateWebhook(
  integrationId: string,
  transformedData: Record<string, unknown>,
  eventType: { name: string; category: WebhookEventCategory },
  activities: WebhookActivities
): Promise<WebhookProcessingResult> {
  console.log(`[WebhookProcessingWorkflow] Processing status update webhook: ${eventType.name}`);

  const result: WebhookProcessingResult = {
    success: true,
    eventType: eventType.name,
    processedRecords: 0,
    errors: []
  };

  try {
    const updates = (transformedData.updates as Record<string, unknown>[]) || [transformedData];

    for (const update of updates) {
      try {
        await activities.applyStatusUpdate(integrationId, update, eventType);

        if (update.affects_integration) {
          await activities.checkIntegrationHealth(integrationId);
        }

        await activities.logStatusUpdate(integrationId, update, eventType);
        
        if (result.processedRecords !== undefined) {
          result.processedRecords++;
        }

      } catch (updateError) {
        console.error(`[WebhookProcessingWorkflow] Error processing status update:`, updateError);
        if (result.errors) {
          result.errors.push({
            code: 'STATUS_UPDATE_ERROR',
            message: updateError instanceof Error ? updateError.message : String(updateError),
            record_id: (update.id as string) || 'unknown'
          });
        }
      }
    }

    return result;

  } catch (error) {
    console.error(`[WebhookProcessingWorkflow] Status update webhook processing failed:`, error);
    result.success = false;
    if (result.errors) {
      result.errors.push({
        code: 'STATUS_UPDATE_PROCESSING_ERROR',
        message: error instanceof Error ? error.message : String(error)
      });
    }
    return result;
  }
}

/**
 * Process system event webhooks
 */
async function processSystemEventWebhook(
  integrationId: string,
  transformedData: Record<string, unknown>,
  eventType: { name: string; category: WebhookEventCategory },
  activities: WebhookActivities
): Promise<WebhookProcessingResult> {
  console.log(`[WebhookProcessingWorkflow] Processing system event webhook: ${eventType.name}`);

  const result: WebhookProcessingResult = {
    success: true,
    eventType: eventType.name,
    processedRecords: 1,
    errors: []
  };

  try {
    switch (eventType.name) {
      case 'auth_revoked':
        await activities.handleAuthRevoked(integrationId, transformedData);
        break;
      case 'permission_changed':
        await activities.handlePermissionChanged(integrationId, transformedData);
        break;
      case 'rate_limit_changed':
        await activities.handleRateLimitChanged(integrationId, transformedData);
        break;
      case 'webhook_test':
        await activities.handleWebhookTest(integrationId, transformedData);
        break;
      default:
        await activities.handleGenericSystemEvent(integrationId, transformedData, eventType);
    }

    await activities.logSystemEvent(integrationId, transformedData, eventType);

    return result;

  } catch (error) {
    console.error(`[WebhookProcessingWorkflow] System event webhook processing failed:`, error);
    result.success = false;
    if (result.errors) {
      result.errors.push({
        code: 'SYSTEM_EVENT_ERROR',
        message: error instanceof Error ? error.message : String(error)
      });
    }
    return result;
  }
}

/**
 * Process generic webhooks
 */
async function processGenericWebhook(
  integrationId: string,
  transformedData: Record<string, unknown>,
  eventType: { name: string; category: WebhookEventCategory },
  activities: WebhookActivities
): Promise<WebhookProcessingResult> {
  console.log(`[WebhookProcessingWorkflow] Processing generic webhook: ${eventType.name}`);

  const result: WebhookProcessingResult = {
    success: true,
    eventType: eventType.name,
    processedRecords: 1,
    errors: []
  };

  try {
    await activities.storeGenericWebhookData(integrationId, transformedData, eventType);

    const customHandlers = await activities.getCustomWebhookHandlers(integrationId, eventType.name);
    
    for (const handler of customHandlers) {
      try {
        await activities.executeCustomWebhookHandler(handler, transformedData, eventType);
      } catch (handlerError) {
        console.error(`[WebhookProcessingWorkflow] Custom handler error:`, handlerError);
        // Don't fail the entire webhook for custom handler errors
        if (result.errors) {
          result.errors.push({
            code: 'CUSTOM_HANDLER_ERROR',
            message: handlerError instanceof Error ? handlerError.message : String(handlerError)
          });
        }
      }
    }

    await activities.logGenericWebhook(integrationId, transformedData, eventType);

    return result;

  } catch (error) {
    console.error(`[WebhookProcessingWorkflow] Generic webhook processing failed:`, error);
    result.success = false;
    if (result.errors) {
      result.errors.push({
        code: 'GENERIC_WEBHOOK_ERROR',
        message: error instanceof Error ? error.message : String(error)
      });
    }
    return result;
  }
}

/**
 * Determine if webhook processing should be retried
 */
function shouldRetryWebhookProcessing(error: unknown, processingSession: WebhookProcessingSession): boolean {
  const errorMessage = error instanceof Error ? error.message : String(error);
  const errorName = error instanceof Error ? error.name : '';

  // Don't retry validation errors
  if (errorName === 'ValidationError') {
    return false;
  }

  // Don't retry authentication errors
  if (errorName === 'AuthenticationError' || errorMessage.includes('unauthorized')) {
    return false;
  }

  // Don't retry if we've already retried too many times
  if (processingSession.retryCount >= 5) {
    return false;
  }

  // Retry for network errors, temporary failures, and rate limiting
  return true;
}

/**
 * Calculate retry delay with exponential backoff
 */
function calculateRetryDelay(retryCount: number): number {
  const baseDelay = 1000; // 1 second
  const maxDelay = 300000; // 5 minutes
  
  const delay = Math.min(baseDelay * Math.pow(2, retryCount), maxDelay);
  
  // Add jitter to avoid thundering herd
  const jitter = Math.random() * 0.1 * delay;
  
  return delay + jitter;
}

/**
 * Generate UUID v4
 */
function generateUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

export default webhookProcessingWorkflow;

// Export workflow metadata for registration
export const webhookProcessingWorkflowMetadata = {
  name: 'webhook-processing-workflow',
  taskQueue: 'webhook-processing',
  timeouts: {
    execution: createDuration.fromMinutes(30),
    run: createDuration.fromMinutes(15)
  }
};