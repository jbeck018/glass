// Event Bus Service - AWS EventBridge integration for scalable event processing

const AWS = require('aws-sdk');
const { v4: uuidv4 } = require('crypto').randomUUID || require('uuid').v4;

class EventBusService {
    constructor(config = {}) {
        this.config = {
            eventBusName: config.eventBusName || process.env.EVENTBRIDGE_BUS_NAME || 'mindstream-integrations',
            region: config.region || process.env.AWS_REGION || 'us-east-1',
            source: 'mindstream.glass',
            maxBatchSize: 10,
            maxRetries: 3,
            ...config
        };

        // Initialize EventBridge client
        this.eventBridge = new AWS.EventBridge({
            region: this.config.region,
            accessKeyId: process.env.AWS_ACCESS_KEY_ID,
            secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
        });

        // Event queue for batching
        this.eventQueue = [];
        this.batchTimeout = null;
        
        // Event listeners for local processing
        this.localListeners = new Map();
        
        // Performance metrics
        this.metrics = {
            eventsPublished: 0,
            eventsProcessed: 0,
            batchesSent: 0,
            failedEvents: 0,
            averageLatency: 0
        };

        // Initialize batch processing
        this.initializeBatchProcessing();
        
        // Create event bus if it doesn't exist
        this.ensureEventBusExists();
    }

    /**
     * Emit event to EventBridge
     * @param {string} eventType - Type of event
     * @param {object} data - Event data
     * @param {object} options - Additional options
     * @returns {Promise<string>} Event ID
     */
    async emit(eventType, data, options = {}) {
        const eventId = uuidv4();
        const timestamp = new Date().toISOString();

        const event = {
            Source: this.config.source,
            DetailType: eventType,
            Detail: JSON.stringify({
                eventId,
                timestamp,
                version: '1.0',
                ...data
            }),
            EventBusName: this.config.eventBusName,
            Resources: options.resources || [],
            Time: new Date(timestamp)
        };

        // Add to queue for batching
        this.eventQueue.push(event);

        // Process immediately if queue is full or high priority
        if (this.eventQueue.length >= this.config.maxBatchSize || options.priority === 'high') {
            await this.processBatch();
        } else if (!this.batchTimeout) {
            // Set timeout for batch processing (100ms for sub-100ms response times)
            this.batchTimeout = setTimeout(() => this.processBatch(), 100);
        }

        // Also emit locally for immediate processing
        await this.emitLocal(eventType, data, options);

        return eventId;
    }

    /**
     * Emit event locally (synchronous processing)
     * @param {string} eventType - Type of event
     * @param {object} data - Event data
     * @param {object} options - Additional options
     */
    async emitLocal(eventType, data, options = {}) {
        const listeners = this.localListeners.get(eventType) || [];
        
        const promises = listeners.map(async (listener) => {
            try {
                await listener(data, options);
                this.metrics.eventsProcessed++;
            } catch (error) {
                console.error(`[EventBusService] Local listener error for ${eventType}:`, error);
                this.metrics.failedEvents++;
            }
        });

        await Promise.all(promises);
    }

    /**
     * Subscribe to events locally
     * @param {string} eventType - Event type to listen for
     * @param {function} callback - Callback function
     * @returns {function} Unsubscribe function
     */
    on(eventType, callback) {
        if (!this.localListeners.has(eventType)) {
            this.localListeners.set(eventType, []);
        }
        
        this.localListeners.get(eventType).push(callback);

        // Return unsubscribe function
        return () => {
            const listeners = this.localListeners.get(eventType);
            if (listeners) {
                const index = listeners.indexOf(callback);
                if (index > -1) {
                    listeners.splice(index, 1);
                }
            }
        };
    }

    /**
     * Process batch of events
     */
    async processBatch() {
        if (this.eventQueue.length === 0) {
            return;
        }

        const batch = this.eventQueue.splice(0, this.config.maxBatchSize);
        this.batchTimeout = null;

        const startTime = Date.now();

        try {
            const result = await this.eventBridge.putEvents({
                Entries: batch
            }).promise();

            // Handle partial failures
            if (result.FailedEntryCount > 0) {
                console.error(`[EventBusService] ${result.FailedEntryCount} events failed to publish`);
                result.Entries.forEach((entry, index) => {
                    if (entry.ErrorCode) {
                        console.error(`[EventBusService] Event ${index} failed:`, entry.ErrorCode, entry.ErrorMessage);
                        this.metrics.failedEvents++;
                    }
                });
            }

            this.metrics.eventsPublished += batch.length - (result.FailedEntryCount || 0);
            this.metrics.batchesSent++;
            
            const latency = Date.now() - startTime;
            this.metrics.averageLatency = (this.metrics.averageLatency + latency) / 2;

        } catch (error) {
            console.error(`[EventBusService] Failed to publish batch:`, error);
            this.metrics.failedEvents += batch.length;

            // Re-queue failed events for retry (simple retry strategy)
            if (batch[0].retryCount < this.config.maxRetries) {
                batch.forEach(event => {
                    event.retryCount = (event.retryCount || 0) + 1;
                    this.eventQueue.push(event);
                });
            }
        }

        // Process remaining events if any
        if (this.eventQueue.length > 0) {
            this.batchTimeout = setTimeout(() => this.processBatch(), 100);
        }
    }

    /**
     * Initialize batch processing
     */
    initializeBatchProcessing() {
        // Flush events every 5 seconds regardless of batch size
        setInterval(() => {
            if (this.eventQueue.length > 0) {
                this.processBatch();
            }
        }, 5000);

        // Graceful shutdown handling
        process.on('SIGTERM', async () => {
            await this.flush();
        });

        process.on('SIGINT', async () => {
            await this.flush();
        });
    }

    /**
     * Ensure EventBridge bus exists
     */
    async ensureEventBusExists() {
        try {
            // Check if event bus exists
            await this.eventBridge.describeEventBus({
                Name: this.config.eventBusName
            }).promise();

        } catch (error) {
            if (error.code === 'ResourceNotFoundException') {
                try {
                    // Create event bus
                    await this.eventBridge.createEventBus({
                        Name: this.config.eventBusName,
                        EventSourceName: this.config.source
                    }).promise();

                    console.log(`[EventBusService] Created EventBridge bus: ${this.config.eventBusName}`);

                    // Create default rules for integration events
                    await this.createDefaultRules();

                } catch (createError) {
                    console.error(`[EventBusService] Failed to create EventBridge bus:`, createError);
                }
            } else {
                console.error(`[EventBusService] Failed to describe EventBridge bus:`, error);
            }
        }
    }

    /**
     * Create default EventBridge rules
     */
    async createDefaultRules() {
        const rules = [
            {
                Name: 'integration-events',
                EventPattern: JSON.stringify({
                    source: [this.config.source],
                    'detail-type': ['integration.created', 'integration.updated', 'integration.deleted']
                }),
                Description: 'Route integration lifecycle events',
                Targets: [{
                    Id: '1',
                    Arn: process.env.INTEGRATION_EVENTS_LAMBDA_ARN || 'arn:aws:lambda:us-east-1:123456789012:function:process-integration-events'
                }]
            },
            {
                Name: 'webhook-events',
                EventPattern: JSON.stringify({
                    source: [this.config.source],
                    'detail-type': ['webhook.received', 'webhook.processed', 'webhook.failed']
                }),
                Description: 'Route webhook events',
                Targets: [{
                    Id: '1',
                    Arn: process.env.WEBHOOK_EVENTS_LAMBDA_ARN || 'arn:aws:lambda:us-east-1:123456789012:function:process-webhook-events'
                }]
            },
            {
                Name: 'sync-events',
                EventPattern: JSON.stringify({
                    source: [this.config.source],
                    'detail-type': ['sync.started', 'sync.completed', 'sync.failed']
                }),
                Description: 'Route sync events',
                Targets: [{
                    Id: '1',
                    Arn: process.env.SYNC_EVENTS_LAMBDA_ARN || 'arn:aws:lambda:us-east-1:123456789012:function:process-sync-events'
                }]
            }
        ];

        for (const rule of rules) {
            try {
                await this.eventBridge.putRule({
                    Name: rule.Name,
                    EventPattern: rule.EventPattern,
                    Description: rule.Description,
                    EventBusName: this.config.eventBusName
                }).promise();

                if (rule.Targets) {
                    await this.eventBridge.putTargets({
                        Rule: rule.Name,
                        EventBusName: this.config.eventBusName,
                        Targets: rule.Targets
                    }).promise();
                }

                console.log(`[EventBusService] Created rule: ${rule.Name}`);

            } catch (error) {
                console.error(`[EventBusService] Failed to create rule ${rule.Name}:`, error);
            }
        }
    }

    /**
     * Emit integration lifecycle events
     */
    async emitIntegrationEvent(eventType, integrationId, teamId, provider, data = {}) {
        return this.emit(`integration.${eventType}`, {
            integrationId,
            teamId,
            provider,
            ...data
        });
    }

    /**
     * Emit webhook events
     */
    async emitWebhookEvent(eventType, webhookId, integrationId, data = {}) {
        return this.emit(`webhook.${eventType}`, {
            webhookId,
            integrationId,
            ...data
        });
    }

    /**
     * Emit sync events
     */
    async emitSyncEvent(eventType, syncId, integrationId, data = {}) {
        return this.emit(`sync.${eventType}`, {
            syncId,
            integrationId,
            ...data
        });
    }

    /**
     * Emit data transformation events
     */
    async emitTransformationEvent(eventType, transformationId, integrationId, data = {}) {
        return this.emit(`transformation.${eventType}`, {
            transformationId,
            integrationId,
            ...data
        });
    }

    /**
     * Emit error events
     */
    async emitErrorEvent(errorType, integrationId, error, context = {}) {
        return this.emit(`error.${errorType}`, {
            integrationId,
            error: {
                message: error.message,
                stack: error.stack,
                code: error.code
            },
            context,
            timestamp: new Date().toISOString()
        }, { priority: 'high' });
    }

    /**
     * Flush all pending events
     */
    async flush() {
        if (this.batchTimeout) {
            clearTimeout(this.batchTimeout);
            this.batchTimeout = null;
        }

        while (this.eventQueue.length > 0) {
            await this.processBatch();
        }
    }

    /**
     * Get event bus metrics
     */
    getMetrics() {
        return {
            ...this.metrics,
            queueSize: this.eventQueue.length,
            activeListeners: Array.from(this.localListeners.entries()).reduce(
                (acc, [type, listeners]) => {
                    acc[type] = listeners.length;
                    return acc;
                }, 
                {}
            ),
            timestamp: Date.now()
        };
    }

    /**
     * Setup health check
     */
    async healthCheck() {
        try {
            await this.eventBridge.describeEventBus({
                Name: this.config.eventBusName
            }).promise();

            return {
                healthy: true,
                eventBus: this.config.eventBusName,
                queueSize: this.eventQueue.length,
                metrics: this.metrics
            };

        } catch (error) {
            return {
                healthy: false,
                error: error.message,
                eventBus: this.config.eventBusName
            };
        }
    }
}

module.exports = { EventBusService };