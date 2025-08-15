// Webhook Service - Handles webhook delivery and processing with reliability guarantees

const crypto = require('crypto');
const { v4: uuidv4 } = require('crypto').randomUUID || require('uuid').v4;
const { EventBusService } = require('./EventBusService');

class WebhookService {
    constructor(dbService, temporalClient) {
        this.db = dbService;
        this.temporal = temporalClient;
        this.eventBus = new EventBusService();
        
        // Webhook delivery configuration
        this.config = {
            maxRetries: 5,
            retryDelays: [1000, 5000, 15000, 60000, 300000], // Exponential backoff
            timeoutMs: 30000,
            maxConcurrentDeliveries: 100
        };

        // Active webhook deliveries tracking
        this.activeDeliveries = new Map();
        
        // Webhook endpoint validation cache
        this.endpointCache = new Map();
        
        // Performance metrics
        this.metrics = {
            totalWebhooks: 0,
            successfulDeliveries: 0,
            failedDeliveries: 0,
            averageProcessingTime: 0,
            queueDepth: 0
        };

        // Initialize delivery queue processing
        this.initializeDeliveryQueue();
    }

    /**
     * Generate unique webhook URL for integration
     * @param {string} provider - Provider ID
     * @param {string} teamId - Team ID
     * @returns {string} Webhook URL
     */
    generateWebhookUrl(provider, teamId) {
        const webhookId = uuidv4();
        const baseUrl = process.env.WEBHOOK_BASE_URL || 'https://api.mindstream.glass';
        return `${baseUrl}/webhooks/${provider}/${teamId}/${webhookId}`;
    }

    /**
     * Generate webhook secret for verification
     * @returns {string} Webhook secret
     */
    generateSecret() {
        return crypto.randomBytes(32).toString('hex');
    }

    /**
     * Register webhook endpoint
     * @param {string} integrationId - Integration ID
     * @param {string} webhookUrl - Webhook URL
     * @param {string} secret - Webhook secret
     * @returns {Promise<boolean>} Registration success
     */
    async registerWebhook(integrationId, webhookUrl, secret) {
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
     * @param {string} integrationId - Integration ID
     * @returns {Promise<boolean>} Unregistration success
     */
    async unregisterWebhook(integrationId) {
        try {
            // Get webhook URL for cache removal
            const [webhook] = await this.db.query(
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
     * @param {string} webhookUrl - Webhook URL
     * @param {object} headers - Request headers
     * @param {string} body - Request body
     * @param {string} signature - Webhook signature
     * @returns {Promise<object>} Processing result
     */
    async processIncomingWebhook(webhookUrl, headers, body, signature) {
        const startTime = Date.now();
        
        try {
            // Validate webhook endpoint
            const endpoint = await this.validateWebhookEndpoint(webhookUrl);
            if (!endpoint) {
                return {
                    success: false,
                    error: 'Invalid webhook endpoint',
                    status: 404
                };
            }

            // Verify webhook signature
            const isValidSignature = this.verifyWebhookSignature(body, signature, endpoint.secret);
            if (!isValidSignature) {
                return {
                    success: false,
                    error: 'Invalid webhook signature',
                    status: 401
                };
            }

            // Parse webhook payload
            let payload;
            try {
                payload = typeof body === 'string' ? JSON.parse(body) : body;
            } catch (error) {
                return {
                    success: false,
                    error: 'Invalid JSON payload',
                    status: 400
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

            // Queue for processing using Temporal workflow
            const workflowId = `webhook-${eventId}`;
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

            this.metrics.totalWebhooks++;
            this.metrics.averageProcessingTime = 
                (this.metrics.averageProcessingTime + (Date.now() - startTime)) / 2;

            return {
                success: true,
                eventId,
                workflowId,
                status: 200
            };

        } catch (error) {
            console.error(`[WebhookService] Failed to process webhook:`, error);
            
            this.metrics.failedDeliveries++;
            
            return {
                success: false,
                error: error.message,
                status: 500
            };
        }
    }

    /**
     * Send outgoing webhook
     * @param {string} url - Target URL
     * @param {object} payload - Payload to send
     * @param {object} options - Delivery options
     * @returns {Promise<object>} Delivery result
     */
    async sendWebhook(url, payload, options = {}) {
        const deliveryId = uuidv4();
        const startTime = Date.now();

        try {
            // Validate URL
            if (!this.isValidWebhookUrl(url)) {
                throw new Error('Invalid webhook URL');
            }

            // Prepare request
            const requestOptions = {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'MindStream-Glass/1.0',
                    'X-Delivery-ID': deliveryId,
                    'X-Timestamp': Date.now().toString(),
                    ...options.headers
                },
                body: JSON.stringify(payload),
                timeout: options.timeout || this.config.timeoutMs
            };

            // Add signature if secret provided
            if (options.secret) {
                const signature = this.generateWebhookSignature(requestOptions.body, options.secret);
                requestOptions.headers['X-Signature'] = signature;
            }

            // Track active delivery
            this.activeDeliveries.set(deliveryId, {
                url,
                startTime,
                payload,
                options
            });

            // Make request
            const response = await this.makeHttpRequest(url, requestOptions);
            
            // Clean up tracking
            this.activeDeliveries.delete(deliveryId);

            const duration = Date.now() - startTime;
            
            if (response.ok) {
                this.metrics.successfulDeliveries++;
                return {
                    success: true,
                    deliveryId,
                    status: response.status,
                    duration
                };
            } else {
                this.metrics.failedDeliveries++;
                return {
                    success: false,
                    deliveryId,
                    status: response.status,
                    error: `HTTP ${response.status}: ${response.statusText}`,
                    duration
                };
            }

        } catch (error) {
            this.activeDeliveries.delete(deliveryId);
            this.metrics.failedDeliveries++;
            
            return {
                success: false,
                deliveryId,
                error: error.message,
                duration: Date.now() - startTime
            };
        }
    }

    /**
     * Retry failed webhook delivery
     * @param {string} eventId - Event ID to retry
     * @returns {Promise<object>} Retry result
     */
    async retryWebhookDelivery(eventId) {
        try {
            const [event] = await this.db.query(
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

            // Queue for retry processing
            const workflowId = `webhook-retry-${eventId}-${event.retry_count + 1}`;
            await this.temporal.start('webhookProcessingWorkflow', {
                workflowId,
                taskQueue: 'integration-processing',
                args: [eventId, event.integration_id, JSON.parse(event.payload), {}, true]
            });

            return {
                success: true,
                workflowId,
                retryCount: event.retry_count + 1
            };

        } catch (error) {
            console.error(`[WebhookService] Failed to retry webhook delivery:`, error);
            throw error;
        }
    }

    /**
     * Validate webhook endpoint
     * @param {string} webhookUrl - Webhook URL
     * @returns {Promise<object|null>} Endpoint info or null
     */
    async validateWebhookEndpoint(webhookUrl) {
        // Check cache first
        if (this.endpointCache.has(webhookUrl)) {
            return this.endpointCache.get(webhookUrl);
        }

        try {
            const [endpoint] = await this.db.query(
                'SELECT integration_id, secret, status FROM webhook_endpoints WHERE webhook_url = ?',
                [webhookUrl]
            );

            if (!endpoint || endpoint.status !== 'active') {
                return null;
            }

            // Cache for future requests
            const endpointInfo = {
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
     * @param {string} body - Request body
     * @param {string} signature - Provided signature
     * @param {string} secret - Webhook secret
     * @returns {boolean} Signature validity
     */
    verifyWebhookSignature(body, signature, secret) {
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
     * @param {string} body - Request body
     * @param {string} secret - Webhook secret
     * @returns {string} Generated signature
     */
    generateWebhookSignature(body, secret) {
        return crypto
            .createHmac('sha256', secret)
            .update(body)
            .digest('hex');
    }

    /**
     * Validate webhook URL format
     * @param {string} url - URL to validate
     * @returns {boolean} URL validity
     */
    isValidWebhookUrl(url) {
        try {
            const parsed = new URL(url);
            return ['http:', 'https:'].includes(parsed.protocol);
        } catch {
            return false;
        }
    }

    /**
     * Make HTTP request with retry logic
     * @param {string} url - Target URL
     * @param {object} options - Request options
     * @returns {Promise<Response>} HTTP response
     */
    async makeHttpRequest(url, options) {
        const fetch = require('node-fetch');
        
        for (let attempt = 0; attempt < this.config.maxRetries; attempt++) {
            try {
                const response = await fetch(url, options);
                
                // Consider 2xx and 410 as successful (410 = endpoint disabled, don't retry)
                if (response.ok || response.status === 410) {
                    return response;
                }
                
                // Don't retry 4xx errors (except 408, 429)
                if (response.status >= 400 && response.status < 500 && 
                    response.status !== 408 && response.status !== 429) {
                    return response;
                }
                
                // Retry for 5xx errors and specific 4xx errors
                if (attempt < this.config.maxRetries - 1) {
                    await this.sleep(this.config.retryDelays[attempt] || 5000);
                    continue;
                }
                
                return response;
                
            } catch (error) {
                if (attempt < this.config.maxRetries - 1) {
                    await this.sleep(this.config.retryDelays[attempt] || 5000);
                    continue;
                }
                throw error;
            }
        }
    }

    /**
     * Initialize delivery queue processing
     */
    initializeDeliveryQueue() {
        // Process failed deliveries every 5 minutes
        setInterval(async () => {
            try {
                await this.processFailedDeliveries();
            } catch (error) {
                console.error(`[WebhookService] Failed delivery processing error:`, error);
            }
        }, 5 * 60 * 1000);

        // Clean up endpoint cache every hour
        setInterval(() => {
            this.cleanupEndpointCache();
        }, 60 * 60 * 1000);
    }

    /**
     * Process failed webhook deliveries
     */
    async processFailedDeliveries() {
        try {
            const failedEvents = await this.db.query(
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
     * Clean up endpoint cache
     */
    cleanupEndpointCache() {
        // Simple LRU cleanup - remove half of entries if cache gets too large
        if (this.endpointCache.size > 10000) {
            const entries = Array.from(this.endpointCache.entries());
            entries.slice(0, Math.floor(entries.length / 2)).forEach(([key]) => {
                this.endpointCache.delete(key);
            });
        }
    }

    /**
     * Sleep utility
     * @param {number} ms - Milliseconds to sleep
     * @returns {Promise<void>}
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get webhook service metrics
     * @returns {object} Service metrics
     */
    getMetrics() {
        return {
            ...this.metrics,
            activeDeliveries: this.activeDeliveries.size,
            cacheSize: this.endpointCache.size,
            timestamp: Date.now()
        };
    }
}

module.exports = { WebhookService };