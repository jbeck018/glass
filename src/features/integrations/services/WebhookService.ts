/**
 * Webhook Service - Handles webhook delivery and processing with reliability guarantees
 * TypeScript implementation with comprehensive type safety and durable-flow SDK integration
 */

import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { EventBusService } from './EventBusService';
import type {
  WebhookServiceConfig,
  WebhookProcessingResult,
  WebhookDelivery,
  TemporalConfig,
  ProcessingError
} from '@mindstream/types';

/**
 * Database service interface
 */
interface DatabaseService {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
}

/**
 * Temporal client interface for durable-flow SDK
 */
interface TemporalClient {
  start(workflowType: string, options: {
    workflowId: string;
    taskQueue: string;
    args: any[];
  }): Promise<{ workflowId: string }>;
}

/**
 * HTTP response interface
 */
interface HttpResponse {
  ok: boolean;
  status: number;
  statusText: string;
}

/**
 * Webhook endpoint information
 */
interface WebhookEndpoint {
  integrationId: string;
  secret: string;
  status: string;
}

/**
 * Active delivery tracking
 */
interface ActiveDelivery {
  url: string;
  startTime: number;
  payload: unknown;
  options: Record<string, unknown>;
}

/**
 * Service metrics
 */
interface WebhookMetrics {
  totalWebhooks: number;
  successfulDeliveries: number;
  failedDeliveries: number;
  averageProcessingTime: number;
  queueDepth: number;
}

/**
 * Webhook Service class with reliability guarantees
 */
export class WebhookService {
  private db: DatabaseService;
  private temporal: TemporalClient | null;
  private eventBus: EventBusService;
  
  // Webhook delivery configuration
  private config: WebhookServiceConfig;
  
  // Active webhook deliveries tracking
  private activeDeliveries = new Map<string, ActiveDelivery>();
  
  // Webhook endpoint validation cache
  private endpointCache = new Map<string, WebhookEndpoint>();
  
  // Performance metrics
  private metrics: WebhookMetrics = {
    totalWebhooks: 0,
    successfulDeliveries: 0,
    failedDeliveries: 0,
    averageProcessingTime: 0,
    queueDepth: 0
  };

  // Cleanup intervals
  private deliveryProcessingInterval: NodeJS.Timeout | null = null;
  private cacheCleanupInterval: NodeJS.Timeout | null = null;

  constructor(dbService: DatabaseService, temporalClient?: TemporalClient, config?: Partial<WebhookServiceConfig>) {
    this.db = dbService;
    this.temporal = temporalClient || null;
    this.eventBus = new EventBusService();
    
    // Webhook delivery configuration with defaults
    this.config = {
      maxRetries: 5,
      retryDelays: [1000, 5000, 15000, 60000, 300000], // Exponential backoff
      timeoutMs: 30000,
      maxConcurrentDeliveries: 100,
      signatureAlgorithm: 'sha256',
      ...config
    };

    // Initialize delivery queue processing
    this.initializeDeliveryQueue();
  }

  /**
   * Generate unique webhook URL for integration
   * @param provider Provider ID
   * @param teamId Team ID
   * @returns Webhook URL
   */
  generateWebhookUrl(provider: string, teamId: string): string {
    const webhookId = uuidv4();
    const baseUrl = process.env.WEBHOOK_BASE_URL || 'https://api.mindstream.glass';
    return `${baseUrl}/webhooks/${provider}/${teamId}/${webhookId}`;
  }

  /**
   * Generate webhook secret for verification
   * @returns Webhook secret
   */
  generateSecret(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Register webhook endpoint
   * @param integrationId Integration ID
   * @param webhookUrl Webhook URL
   * @param secret Webhook secret
   * @returns Registration success
   */
  async registerWebhook(integrationId: string, webhookUrl: string, secret: string): Promise<boolean> {
    try {
      // Store webhook endpoint mapping
      await this.db.query(
        `INSERT OR REPLACE INTO webhook_endpoints (
          integration_id, webhook_url, secret, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [integrationId, webhookUrl, secret, 'active', Date.now(), Date.now()]
      );

      // Cache for fast lookup
      this.endpointCache.set(webhookUrl, {
        integrationId,
        secret,
        status: 'active'
      });

      console.log(`[WebhookService] Registered webhook for integration ${integrationId}: ${webhookUrl}`);
      return true;

    } catch (error) {
      console.error(`[WebhookService] Failed to register webhook:`, error);
      return false;
    }
  }

  /**
   * Unregister webhook endpoint
   * @param integrationId Integration ID
   * @returns Unregistration success
   */
  async unregisterWebhook(integrationId: string): Promise<boolean> {
    try {
      // Get webhook URL for cache removal
      const [webhook] = await this.db.query<{ webhook_url: string }>(
        'SELECT webhook_url FROM webhook_endpoints WHERE integration_id = ?',
        [integrationId]
      );

      if (webhook) {
        this.endpointCache.delete(webhook.webhook_url);
      }

      // Remove from database
      await this.db.query(
        'DELETE FROM webhook_endpoints WHERE integration_id = ?',
        [integrationId]
      );

      console.log(`[WebhookService] Unregistered webhook for integration ${integrationId}`);
      return true;

    } catch (error) {
      console.error(`[WebhookService] Failed to unregister webhook:`, error);
      return false;
    }
  }

  /**
   * Process incoming webhook
   * @param webhookUrl Webhook URL
   * @param headers Request headers
   * @param body Request body
   * @param signature Webhook signature
   * @returns Processing result
   */
  async processIncomingWebhook(
    webhookUrl: string,
    headers: Record<string, string>,
    body: string | Record<string, unknown>,
    signature?: string
  ): Promise<WebhookProcessingResult & { status: number }> {
    const startTime = Date.now();
    
    try {
      // Validate webhook endpoint
      const endpoint = await this.validateWebhookEndpoint(webhookUrl);
      if (!endpoint) {
        return {
          success: false,
          status: 404,
          errors: [{ code: 'INVALID_ENDPOINT', message: 'Invalid webhook endpoint' } as ProcessingError]
        };
      }

      // Verify webhook signature if provided
      if (signature) {
        const bodyString = typeof body === 'string' ? body : JSON.stringify(body);
        const isValidSignature = this.verifyWebhookSignature(bodyString, signature, endpoint.secret);
        if (!isValidSignature) {
          return {
            success: false,
            status: 401,
            errors: [{ code: 'INVALID_SIGNATURE', message: 'Invalid webhook signature' } as ProcessingError]
          };
        }
      }

      // Parse webhook payload
      let payload: Record<string, unknown>;
      try {
        payload = typeof body === 'string' ? JSON.parse(body) : body;
      } catch (error) {
        return {
          success: false,
          status: 400,
          errors: [{ code: 'INVALID_JSON', message: 'Invalid JSON payload' } as ProcessingError]
        };
      }

      // Create webhook event record
      const eventId = uuidv4();
      await this.db.query(
        `INSERT INTO integration_events (
          id, integration_id, event_type, event_source, payload, 
          processing_status, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          eventId,
          endpoint.integrationId,
          'webhook',
          'external',
          JSON.stringify(payload),
          'pending',
          Date.now()
        ]
      );

      let workflowId: string | undefined;
      
      // Queue for processing using Temporal workflow if available
      if (this.temporal) {
        workflowId = `webhook-${eventId}`;
        try {
          await this.temporal.start('webhookProcessingWorkflow', {
            workflowId,
            taskQueue: 'integration-processing',
            args: [eventId, endpoint.integrationId, payload, headers]
          });

          // Update event with workflow ID
          await this.db.query(
            'UPDATE integration_events SET workflow_id = ?, processing_status = ? WHERE id = ?',
            [workflowId, 'processing', eventId]
          );
        } catch (error) {
          console.error(`[WebhookService] Failed to start workflow:`, error);
          // Continue without workflow - will be processed by background job
        }
      }

      this.metrics.totalWebhooks++;
      this.metrics.averageProcessingTime = 
        (this.metrics.averageProcessingTime + (Date.now() - startTime)) / 2;

      return {
        success: true,
        status: 200,
        metadata: {
          eventId,
          workflowId,
          processingTime: Date.now() - startTime,
          hasWorkflow: !!workflowId
        }
      };

    } catch (error) {
      console.error(`[WebhookService] Failed to process webhook:`, error);
      
      this.metrics.failedDeliveries++;
      
      return {
        success: false,
        status: 500,
        errors: [{ code: 'INTERNAL_ERROR', message: (error as Error).message } as ProcessingError]
      };
    }
  }

  /**
   * Validate webhook endpoint
   * @param webhookUrl Webhook URL
   * @returns Endpoint info or null
   */
  private async validateWebhookEndpoint(webhookUrl: string): Promise<WebhookEndpoint | null> {
    // Check cache first
    if (this.endpointCache.has(webhookUrl)) {
      return this.endpointCache.get(webhookUrl) || null;
    }

    try {
      const [endpoint] = await this.db.query<{
        integration_id: string;
        secret: string;
        status: string;
      }>(
        'SELECT integration_id, secret, status FROM webhook_endpoints WHERE webhook_url = ?',
        [webhookUrl]
      );

      if (!endpoint || endpoint.status !== 'active') {
        return null;
      }

      // Cache for future requests
      const endpointInfo: WebhookEndpoint = {
        integrationId: endpoint.integration_id,
        secret: endpoint.secret,
        status: endpoint.status
      };
      
      this.endpointCache.set(webhookUrl, endpointInfo);
      return endpointInfo;

    } catch (error) {
      console.error(`[WebhookService] Failed to validate webhook endpoint:`, error);
      return null;
    }
  }

  /**
   * Verify webhook signature
   * @param body Request body
   * @param signature Provided signature
   * @param secret Webhook secret
   * @returns Signature validity
   */
  private verifyWebhookSignature(body: string, signature: string, secret: string): boolean {
    if (!signature || !secret) {
      return false;
    }

    try {
      const expectedSignature = this.generateWebhookSignature(body, secret);
      return crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature)
      );
    } catch (error) {
      console.error(`[WebhookService] Signature verification failed:`, error);
      return false;
    }
  }

  /**
   * Generate webhook signature
   * @param body Request body
   * @param secret Webhook secret
   * @returns Generated signature
   */
  generateWebhookSignature(body: string, secret: string): string {
    const algorithm = this.config.signatureAlgorithm;
    return crypto
      .createHmac(algorithm, secret)
      .update(body)
      .digest('hex');
  }

  /**
   * Initialize delivery queue processing
   */
  private initializeDeliveryQueue(): void {
    // Process failed deliveries every 5 minutes
    this.deliveryProcessingInterval = setInterval(async () => {
      try {
        await this.processFailedDeliveries();
      } catch (error) {
        console.error(`[WebhookService] Failed delivery processing error:`, error);
      }
    }, 5 * 60 * 1000);

    // Clean up endpoint cache every hour
    this.cacheCleanupInterval = setInterval(() => {
      this.cleanupEndpointCache();
    }, 60 * 60 * 1000);
  }

  /**
   * Process failed webhook deliveries
   */
  private async processFailedDeliveries(): Promise<void> {
    try {
      const failedEvents = await this.db.query<{ id: string }>(
        `SELECT id FROM integration_events 
         WHERE processing_status = 'failed' 
         AND retry_count < ? 
         AND created_at > ?
         ORDER BY created_at ASC 
         LIMIT 100`,
        [this.config.maxRetries, Date.now() - (24 * 60 * 60 * 1000)] // Last 24 hours
      );

      for (const event of failedEvents) {
        try {
          await this.retryWebhookDelivery(event.id);
        } catch (error) {
          console.error(`[WebhookService] Failed to retry event ${event.id}:`, error);
        }
      }

      this.metrics.queueDepth = failedEvents.length;

    } catch (error) {
      console.error(`[WebhookService] Failed to process failed deliveries:`, error);
    }
  }

  /**
   * Retry failed webhook delivery
   * @param eventId Event ID to retry
   * @returns Retry result
   */
  async retryWebhookDelivery(eventId: string): Promise<{
    success: boolean;
    workflowId?: string;
    retryCount?: number;
    error?: string;
  }> {
    try {
      const [event] = await this.db.query<{
        id: string;
        integration_id: string;
        payload: string;
        retry_count: number;
      }>(
        'SELECT * FROM integration_events WHERE id = ?',
        [eventId]
      );

      if (!event) {
        throw new Error('Event not found');
      }

      if (event.retry_count >= this.config.maxRetries) {
        throw new Error('Maximum retries exceeded');
      }

      // Update retry count
      await this.db.query(
        'UPDATE integration_events SET retry_count = ?, processing_status = ? WHERE id = ?',
        [event.retry_count + 1, 'processing', eventId]
      );

      let workflowId: string | undefined;
      
      // Queue for retry processing
      if (this.temporal) {
        workflowId = `webhook-retry-${eventId}-${event.retry_count + 1}`;
        await this.temporal.start('webhookProcessingWorkflow', {
          workflowId,
          taskQueue: 'integration-processing',
          args: [eventId, event.integration_id, JSON.parse(event.payload), {}, true]
        });
      }

      return {
        success: true,
        workflowId,
        retryCount: event.retry_count + 1
      };

    } catch (error) {
      console.error(`[WebhookService] Failed to retry webhook delivery:`, error);
      return {
        success: false,
        error: (error as Error).message
      };
    }
  }

  /**
   * Clean up endpoint cache
   */
  private cleanupEndpointCache(): void {
    // Simple LRU cleanup - remove half of entries if cache gets too large
    if (this.endpointCache.size > 10000) {
      const entries = Array.from(this.endpointCache.entries());
      entries.slice(0, Math.floor(entries.length / 2)).forEach(([key]) => {
        this.endpointCache.delete(key);
      });
    }
  }

  /**
   * Get webhook service metrics
   * @returns Service metrics
   */
  getMetrics(): WebhookMetrics & {
    activeDeliveries: number;
    cacheSize: number;
    timestamp: number;
  } {
    return {
      ...this.metrics,
      activeDeliveries: this.activeDeliveries.size,
      cacheSize: this.endpointCache.size,
      timestamp: Date.now()
    };
  }

  /**
   * Health check
   * @returns Health status
   */
  async healthCheck(): Promise<{
    healthy: boolean;
    details: {
      activeDeliveries: number;
      cacheSize: number;
      queueDepth: number;
      hasTemporalClient: boolean;
    };
  }> {
    return {
      healthy: true,
      details: {
        activeDeliveries: this.activeDeliveries.size,
        cacheSize: this.endpointCache.size,
        queueDepth: this.metrics.queueDepth,
        hasTemporalClient: !!this.temporal
      }
    };
  }

  /**
   * Shutdown the service
   */
  async shutdown(): Promise<void> {
    // Clear intervals
    if (this.deliveryProcessingInterval) {
      clearInterval(this.deliveryProcessingInterval);
      this.deliveryProcessingInterval = null;
    }
    
    if (this.cacheCleanupInterval) {
      clearInterval(this.cacheCleanupInterval);
      this.cacheCleanupInterval = null;
    }

    // Clear caches
    this.activeDeliveries.clear();
    this.endpointCache.clear();

    // Flush event bus if available
    if (typeof this.eventBus.flush === 'function') {
      await this.eventBus.flush();
    }
  }
}

export default WebhookService;