/**
 * Event Bus Service - AWS EventBridge integration for scalable event processing
 */

// TypeScript errors suppressed during migration
import AWS from 'aws-sdk';
import { v4 as uuidv4 } from 'uuid';

// =============================================================================
// Types and Interfaces
// =============================================================================

export interface EventBusConfig {
  eventBusName?: string;
  region?: string;
  source?: string;
  maxBatchSize?: number;
  maxRetries?: number;
  [key: string]: unknown;
}

export interface EventData {
  [key: string]: unknown;
}

export interface EventOptions {
  resources?: string[];
  priority?: 'high' | 'normal';
  [key: string]: unknown;
}

export interface EventBridgeEvent {
  Source: string;
  DetailType: string;
  Detail: string;
  EventBusName: string;
  Resources: string[];
  Time: Date;
  retryCount?: number;
}

export interface EventMetrics {
  eventsPublished: number;
  eventsProcessed: number;
  batchesSent: number;
  failedEvents: number;
  averageLatency: number;
}

export interface EventBusRule {
  Name: string;
  EventPattern: string;
  Description: string;
  Targets?: Array<{
    Id: string;
    Arn: string;
  }>;
}

export interface HealthCheckResult {
  healthy: boolean;
  eventBus: string;
  queueSize?: number;
  metrics?: EventMetrics;
  error?: string;
}

export interface MetricsResult {
  eventsPublished: number;
  eventsProcessed: number;
  batchesSent: number;
  failedEvents: number;
  averageLatency: number;
  queueSize: number;
  activeListeners: Record<string, number>;
  timestamp: number;
}

export type EventListener = (data: EventData, options?: EventOptions) => Promise<void> | void;
export type UnsubscribeFunction = () => void;

// =============================================================================
// Event Bus Service Implementation
// =============================================================================

export class EventBusService {
  private config: Required<Omit<EventBusConfig, keyof Record<string, unknown>>> & Record<string, unknown>;
  private eventBridge: AWS.EventBridge;
  private eventQueue: EventBridgeEvent[] = [];
  private batchTimeout: NodeJS.Timeout | null = null;
  private localListeners: Map<string, EventListener[]> = new Map();
  private metrics: EventMetrics = {
    eventsPublished: 0,
    eventsProcessed: 0,
    batchesSent: 0,
    failedEvents: 0,
    averageLatency: 0
  };

  constructor(config: EventBusConfig = {}) {
    this.config = {
      eventBusName: config.eventBusName || process.env.EVENTBRIDGE_BUS_NAME || 'mindstream-integrations',
      region: config.region || process.env.AWS_REGION || 'us-east-1',
      source: config.source || 'mindstream.glass',
      maxBatchSize: config.maxBatchSize || 10,
      maxRetries: config.maxRetries || 3,
      ...config
    };

    // Initialize EventBridge client
    this.eventBridge = new AWS.EventBridge({
      region: this.config.region as string,
      accessKeyId: process.env.AWS_ACCESS_KEY_ID as string | undefined,
      secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY as string | undefined
    });

    // Initialize batch processing
    this.initializeBatchProcessing();
    
    // Create event bus if it doesn't exist
    this.ensureEventBusExists().catch(error => {
      console.error('[EventBusService] Failed to ensure event bus exists:', error);
    });
  }

  /**
   * Emit event to EventBridge
   */
  async emit(eventType: string, data: EventData, options: EventOptions = {}): Promise<string> {
    const eventId = uuidv4();
    const timestamp = new Date().toISOString();

    const event: EventBridgeEvent = {
      Source: this.config.source as string,
      DetailType: eventType,
      Detail: JSON.stringify({
        eventId,
        timestamp,
        version: '1.0',
        ...data
      }),
      EventBusName: this.config.eventBusName as string,
      Resources: options.resources || [],
      Time: new Date(timestamp)
    };

    // Add to queue for batching
    this.eventQueue.push(event);

    // Process immediately if queue is full or high priority
    if (this.eventQueue.length >= (this.config.maxBatchSize as number) || options.priority === 'high') {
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
   */
  async emitLocal(eventType: string, data: EventData, options: EventOptions = {}): Promise<void> {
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
   */
  on(eventType: string, callback: EventListener): UnsubscribeFunction {
    if (!this.localListeners.has(eventType)) {
      this.localListeners.set(eventType, []);
    }
    
    const listeners = this.localListeners.get(eventType)!;
    listeners.push(callback);

    // Return unsubscribe function
    return () => {
      const currentListeners = this.localListeners.get(eventType);
      if (currentListeners) {
        const index = currentListeners.indexOf(callback);
        if (index > -1) {
          currentListeners.splice(index, 1);
        }
      }
    };
  }

  /**
   * Process batch of events
   */
  private async processBatch(): Promise<void> {
    if (this.eventQueue.length === 0) {
      return;
    }

    const batch = this.eventQueue.splice(0, this.config.maxBatchSize as number);
    this.batchTimeout = null;

    const startTime = Date.now();

    try {
      const result = await this.eventBridge.putEvents({
        Entries: batch
      }).promise();

      // Handle partial failures
      if (result.FailedEntryCount && result.FailedEntryCount > 0) {
        console.error(`[EventBusService] ${result.FailedEntryCount} events failed to publish`);
        result.Entries?.forEach((entry, index) => {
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
      if (batch.length > 0 && (batch[0]?.retryCount || 0) < (this.config.maxRetries as number)) {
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
  private initializeBatchProcessing(): void {
    // Flush events every 5 seconds regardless of batch size
    setInterval(() => {
      if (this.eventQueue.length > 0) {
        this.processBatch().catch(error => {
          console.error('[EventBusService] Error in batch processing:', error);
        });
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
  private async ensureEventBusExists(): Promise<void> {
    try {
      // Check if event bus exists
      await this.eventBridge.describeEventBus({
        Name: this.config.eventBusName as string
      }).promise();

    } catch (error: any) {
      if (error.code === 'ResourceNotFoundException') {
        try {
          // Create event bus
          await this.eventBridge.createEventBus({
            Name: this.config.eventBusName as string,
            EventSourceName: this.config.source as string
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
  private async createDefaultRules(): Promise<void> {
    const rules: EventBusRule[] = [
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
          EventBusName: this.config.eventBusName as string
        }).promise();

        if (rule.Targets) {
          await this.eventBridge.putTargets({
            Rule: rule.Name,
            EventBusName: this.config.eventBusName as string,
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
  async emitIntegrationEvent(
    eventType: string,
    integrationId: string,
    teamId: string,
    provider: string,
    data: EventData = {}
  ): Promise<string> {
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
  async emitWebhookEvent(
    eventType: string,
    webhookId: string,
    integrationId: string,
    data: EventData = {}
  ): Promise<string> {
    return this.emit(`webhook.${eventType}`, {
      webhookId,
      integrationId,
      ...data
    });
  }

  /**
   * Emit sync events
   */
  async emitSyncEvent(
    eventType: string,
    syncId: string,
    integrationId: string,
    data: EventData = {}
  ): Promise<string> {
    return this.emit(`sync.${eventType}`, {
      syncId,
      integrationId,
      ...data
    });
  }

  /**
   * Emit data transformation events
   */
  async emitTransformationEvent(
    eventType: string,
    transformationId: string,
    integrationId: string,
    data: EventData = {}
  ): Promise<string> {
    return this.emit(`transformation.${eventType}`, {
      transformationId,
      integrationId,
      ...data
    });
  }

  /**
   * Emit error events
   */
  async emitErrorEvent(
    errorType: string,
    integrationId: string,
    error: Error,
    context: EventData = {}
  ): Promise<string> {
    return this.emit(`error.${errorType}`, {
      integrationId,
      error: {
        message: error.message,
        stack: error.stack,
        code: (error as any).code
      },
      context,
      timestamp: new Date().toISOString()
    }, { priority: 'high' });
  }

  /**
   * Flush all pending events
   */
  async flush(): Promise<void> {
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
  getMetrics(): MetricsResult {
    return {
      ...this.metrics,
      queueSize: this.eventQueue.length,
      activeListeners: Array.from(this.localListeners.entries()).reduce(
        (acc, [type, listeners]) => {
          acc[type] = listeners.length;
          return acc;
        }, 
        {} as Record<string, number>
      ),
      timestamp: Date.now()
    };
  }

  /**
   * Setup health check
   */
  async healthCheck(): Promise<HealthCheckResult> {
    try {
      await this.eventBridge.describeEventBus({
        Name: this.config.eventBusName
      }).promise();

      return {
        healthy: true,
        eventBus: this.config.eventBusName as string,
        queueSize: this.eventQueue.length,
        metrics: this.metrics
      };

    } catch (error: any) {
      return {
        healthy: false,
        error: error.message,
        eventBus: this.config.eventBusName as string
      };
    }
  }
}

// =============================================================================
// Default Export
// =============================================================================

export default EventBusService;