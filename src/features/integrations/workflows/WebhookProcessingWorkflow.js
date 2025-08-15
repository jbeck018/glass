// Temporal Webhook Processing Workflow - Reliable webhook processing with retries

const { 
    proxyActivities,
    sleep,
    currentTimeMillis,
    uuid4,
    setHandler,
    condition
} = require('@temporalio/workflow');

// Import activity interfaces
const activities = proxyActivities({
    startToCloseTimeout: '5m',
    heartbeatTimeout: '30s',
    retryPolicy: {
        initialInterval: '1s',
        maximumInterval: '30s',
        backoffCoefficient: 2,
        maximumAttempts: 5,
        nonRetryableErrorTypes: ['ValidationError', 'AuthenticationError']
    }
});

/**
 * Main webhook processing workflow
 * Handles incoming webhooks with validation, transformation, and routing
 */
async function webhookProcessingWorkflow(eventId, integrationId, payload, headers = {}, isRetry = false) {
    console.log(`[WebhookProcessingWorkflow] Processing webhook event ${eventId} for integration ${integrationId}`);

    const processingSession = {
        id: uuid4(),
        eventId,
        integrationId,
        startTime: currentTimeMillis(),
        status: 'processing',
        isRetry,
        retryCount: 0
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
            return { status: 'skipped', reason: 'duplicate' };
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
        const transformedData = await activities.transformWebhookData(payload, dataMappings, integration.schema);

        // Determine webhook event type and route accordingly
        const eventType = await activities.determineWebhookEventType(integrationId, payload, headers);
        
        let processingResult;
        switch (eventType.category) {
            case 'data_sync':
                processingResult = await processDataSyncWebhook(integrationId, transformedData, eventType);
                break;
            case 'notification':
                processingResult = await processNotificationWebhook(integrationId, transformedData, eventType);
                break;
            case 'status_update':
                processingResult = await processStatusUpdateWebhook(integrationId, transformedData, eventType);
                break;
            case 'system_event':
                processingResult = await processSystemEventWebhook(integrationId, transformedData, eventType);
                break;
            default:
                processingResult = await processGenericWebhook(integrationId, transformedData, eventType);
        }

        // Update processing session with results
        processingSession.status = 'completed';
        processingSession.endTime = currentTimeMillis();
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
        processingSession.endTime = currentTimeMillis();
        processingSession.duration = processingSession.endTime - processingSession.startTime;
        processingSession.error = error.message;

        await activities.failWebhookProcessing(processingSession);

        // Emit webhook failed event
        await activities.emitWebhookEvent('failed', eventId, integrationId, {
            error: error.message,
            duration: processingSession.duration,
            retryCount: processingSession.retryCount
        });

        // Determine if we should retry
        if (shouldRetryWebhookProcessing(error, processingSession)) {
            console.log(`[WebhookProcessingWorkflow] Scheduling retry for webhook ${eventId}`);
            await activities.scheduleWebhookRetry(eventId, error.message, calculateRetryDelay(processingSession.retryCount));
        } else {
            // Mark as permanently failed
            await activities.markWebhookAsFailed(eventId, error.message);
        }

        throw error;
    }
}

/**
 * Process data synchronization webhooks
 * These webhooks contain data changes that need to be synced to MindStream
 */
async function processDataSyncWebhook(integrationId, transformedData, eventType) {
    console.log(`[WebhookProcessingWorkflow] Processing data sync webhook: ${eventType.name}`);

    const result = {
        type: 'data_sync',
        eventType: eventType.name,
        recordsProcessed: 0,
        recordsCreated: 0,
        recordsUpdated: 0,
        recordsDeleted: 0,
        errors: []
    };

    try {
        // Extract records from transformed data
        const records = transformedData.records || [transformedData];

        for (const record of records) {
            try {
                // Check rate limits before processing each record
                const rateLimitResult = await activities.checkWebhookRateLimit(integrationId);
                if (!rateLimitResult.allowed) {
                    await sleep(`${rateLimitResult.retryAfter}s`);
                }

                // Determine operation type (create, update, delete)
                const operation = await activities.determineRecordOperation(integrationId, record, eventType);

                let operationResult;
                switch (operation.type) {
                    case 'create':
                        operationResult = await activities.createRecord(integrationId, record, operation.entityType);
                        result.recordsCreated++;
                        break;
                    case 'update':
                        operationResult = await activities.updateRecord(integrationId, record, operation.entityType, operation.existingId);
                        result.recordsUpdated++;
                        break;
                    case 'delete':
                        operationResult = await activities.deleteRecord(integrationId, operation.existingId, operation.entityType);
                        result.recordsDeleted++;
                        break;
                    case 'upsert':
                        operationResult = await activities.upsertRecord(integrationId, record, operation.entityType);
                        if (operationResult.created) {
                            result.recordsCreated++;
                        } else {
                            result.recordsUpdated++;
                        }
                        break;
                }

                result.recordsProcessed++;

                // Log the operation for audit trail
                await activities.logDataSyncOperation(integrationId, operation, operationResult);

            } catch (recordError) {
                console.error(`[WebhookProcessingWorkflow] Error processing record:`, recordError);
                result.errors.push({
                    record: record.id || 'unknown',
                    error: recordError.message
                });
            }
        }

        // Update integration last sync timestamp
        await activities.updateLastWebhookTimestamp(integrationId, currentTimeMillis());

        return result;

    } catch (error) {
        console.error(`[WebhookProcessingWorkflow] Data sync webhook processing failed:`, error);
        throw error;
    }
}

/**
 * Process notification webhooks
 * These webhooks trigger notifications to users or teams
 */
async function processNotificationWebhook(integrationId, transformedData, eventType) {
    console.log(`[WebhookProcessingWorkflow] Processing notification webhook: ${eventType.name}`);

    const result = {
        type: 'notification',
        eventType: eventType.name,
        notificationsSent: 0,
        errors: []
    };

    try {
        // Extract notification data
        const notifications = transformedData.notifications || [transformedData];

        for (const notification of notifications) {
            try {
                // Determine target users/teams for notification
                const targets = await activities.determineNotificationTargets(integrationId, notification, eventType);

                for (const target of targets) {
                    // Check notification preferences
                    const preferences = await activities.getNotificationPreferences(target.id, target.type);
                    
                    if (preferences.enabled && preferences.channels.includes(eventType.name)) {
                        // Send notification
                        await activities.sendNotification(target, notification, eventType, preferences);
                        result.notificationsSent++;
                    }
                }

                // Log notification for audit trail
                await activities.logNotificationWebhook(integrationId, notification, targets);

            } catch (notificationError) {
                console.error(`[WebhookProcessingWorkflow] Error processing notification:`, notificationError);
                result.errors.push({
                    notification: notification.id || 'unknown',
                    error: notificationError.message
                });
            }
        }

        return result;

    } catch (error) {
        console.error(`[WebhookProcessingWorkflow] Notification webhook processing failed:`, error);
        throw error;
    }
}

/**
 * Process status update webhooks
 * These webhooks update the status of integration or related entities
 */
async function processStatusUpdateWebhook(integrationId, transformedData, eventType) {
    console.log(`[WebhookProcessingWorkflow] Processing status update webhook: ${eventType.name}`);

    const result = {
        type: 'status_update',
        eventType: eventType.name,
        updatesProcessed: 0,
        errors: []
    };

    try {
        // Extract status updates
        const updates = transformedData.updates || [transformedData];

        for (const update of updates) {
            try {
                // Apply status update
                await activities.applyStatusUpdate(integrationId, update, eventType);
                result.updatesProcessed++;

                // Check if status update affects integration health
                if (update.affects_integration) {
                    await activities.checkIntegrationHealth(integrationId);
                }

                // Log status update
                await activities.logStatusUpdate(integrationId, update, eventType);

            } catch (updateError) {
                console.error(`[WebhookProcessingWorkflow] Error processing status update:`, updateError);
                result.errors.push({
                    update: update.id || 'unknown',
                    error: updateError.message
                });
            }
        }

        return result;

    } catch (error) {
        console.error(`[WebhookProcessingWorkflow] Status update webhook processing failed:`, error);
        throw error;
    }
}

/**
 * Process system event webhooks
 * These webhooks handle system-level events like authentication changes
 */
async function processSystemEventWebhook(integrationId, transformedData, eventType) {
    console.log(`[WebhookProcessingWorkflow] Processing system event webhook: ${eventType.name}`);

    const result = {
        type: 'system_event',
        eventType: eventType.name,
        eventsProcessed: 0,
        errors: []
    };

    try {
        // Handle different system events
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

        result.eventsProcessed = 1;

        // Log system event
        await activities.logSystemEvent(integrationId, transformedData, eventType);

        return result;

    } catch (error) {
        console.error(`[WebhookProcessingWorkflow] System event webhook processing failed:`, error);
        throw error;
    }
}

/**
 * Process generic webhooks that don't fit specific categories
 */
async function processGenericWebhook(integrationId, transformedData, eventType) {
    console.log(`[WebhookProcessingWorkflow] Processing generic webhook: ${eventType.name}`);

    const result = {
        type: 'generic',
        eventType: eventType.name,
        processed: true
    };

    try {
        // Store generic webhook data for later processing or analysis
        await activities.storeGenericWebhookData(integrationId, transformedData, eventType);

        // Check if there are any custom handlers for this event type
        const customHandlers = await activities.getCustomWebhookHandlers(integrationId, eventType.name);
        
        for (const handler of customHandlers) {
            try {
                await activities.executeCustomWebhookHandler(handler, transformedData, eventType);
            } catch (handlerError) {
                console.error(`[WebhookProcessingWorkflow] Custom handler error:`, handlerError);
                // Don't fail the entire webhook for custom handler errors
            }
        }

        // Log generic webhook
        await activities.logGenericWebhook(integrationId, transformedData, eventType);

        return result;

    } catch (error) {
        console.error(`[WebhookProcessingWorkflow] Generic webhook processing failed:`, error);
        throw error;
    }
}

/**
 * Determine if webhook processing should be retried
 */
function shouldRetryWebhookProcessing(error, processingSession) {
    // Don't retry validation errors
    if (error.name === 'ValidationError') {
        return false;
    }

    // Don't retry authentication errors
    if (error.name === 'AuthenticationError' || error.message.includes('unauthorized')) {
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
function calculateRetryDelay(retryCount) {
    const baseDelay = 1000; // 1 second
    const maxDelay = 300000; // 5 minutes
    
    const delay = Math.min(baseDelay * Math.pow(2, retryCount), maxDelay);
    
    // Add jitter to avoid thundering herd
    const jitter = Math.random() * 0.1 * delay;
    
    return delay + jitter;
}

/**
 * Signal handlers for workflow control
 */
setHandler('pauseProcessing', async () => {
    console.log('[WebhookProcessingWorkflow] Received pause signal');
    await condition(() => false); // Wait for resume
});

setHandler('resumeProcessing', async () => {
    console.log('[WebhookProcessingWorkflow] Received resume signal');
});

setHandler('cancelProcessing', async () => {
    console.log('[WebhookProcessingWorkflow] Received cancel signal');
    throw new Error('Webhook processing cancelled by user');
});

module.exports = {
    webhookProcessingWorkflow
};