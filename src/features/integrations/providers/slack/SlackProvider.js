// Slack Integration Provider - High-performance implementation with caching and rate limiting

const { WebClient } = require('@slack/web-api');
const { createEventAdapter } = require('@slack/events-api');
const crypto = require('crypto');

class SlackProvider {
    constructor(config, providerConfig, schema) {
        this.config = config;
        this.providerConfig = providerConfig;
        this.schema = schema;
        
        // Initialize Slack Web API client
        this.client = new WebClient(config.authData.access_token, {
            retryConfig: {
                retries: 3,
                factor: 2,
                minTimeout: 1000,
                maxTimeout: 30000
            }
        });

        // Cache for frequently accessed data
        this.cache = new Map();
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes

        // Rate limiting state
        this.rateLimitState = {
            requests: 0,
            windowStart: Date.now(),
            windowDuration: 60000 // 1 minute
        };

        // Metrics tracking
        this.metrics = {
            apiCalls: 0,
            cacheHits: 0,
            cacheMisses: 0,
            errors: 0,
            rateLimitHits: 0
        };

        this.lastActivity = Date.now();
    }

    /**
     * Test connection to Slack
     * @returns {Promise<object>} Test result
     */
    async testConnection() {
        try {
            const result = await this.makeApiCall('auth.test');
            
            return {
                success: true,
                user: result.user,
                team: result.team,
                url: result.url
            };
        } catch (error) {
            return {
                success: false,
                error: error.message
            };
        }
    }

    /**
     * Fetch changed records since last sync
     * @param {number} lastSyncTime - Timestamp of last sync
     * @param {number} offset - Pagination offset
     * @param {number} limit - Batch size
     * @returns {Promise<object>} Batch of changed records
     */
    async fetchChangedRecords(lastSyncTime, offset, limit) {
        try {
            // Slack doesn't have a native "changed since" API, so we use different strategies
            const changes = {
                messages: await this.fetchChangedMessages(lastSyncTime, offset, limit),
                channels: await this.fetchChangedChannels(lastSyncTime),
                users: await this.fetchChangedUsers(lastSyncTime)
            };

            const allRecords = [
                ...changes.messages.records,
                ...changes.channels.records,
                ...changes.users.records
            ];

            return {
                records: allRecords.slice(offset, offset + limit),
                hasMore: allRecords.length > offset + limit,
                totalCount: allRecords.length
            };

        } catch (error) {
            console.error('[SlackProvider] Failed to fetch changed records:', error);
            throw error;
        }
    }

    /**
     * Fetch all records for full sync
     * @param {number} offset - Pagination offset
     * @param {number} limit - Batch size
     * @returns {Promise<object>} Batch of all records
     */
    async fetchAllRecords(offset, limit) {
        try {
            const [channels, users] = await Promise.all([
                this.fetchAllChannels(),
                this.fetchAllUsers()
            ]);

            // For messages, we'll fetch recent messages from all channels
            const messages = await this.fetchRecentMessages(channels.records, 100);

            const allRecords = [
                ...channels.records,
                ...users.records,
                ...messages.records
            ];

            return {
                records: allRecords.slice(offset, offset + limit),
                hasMore: allRecords.length > offset + limit,
                totalCount: allRecords.length
            };

        } catch (error) {
            console.error('[SlackProvider] Failed to fetch all records:', error);
            throw error;
        }
    }

    /**
     * Process webhook payload
     * @param {object} payload - Webhook payload
     * @param {object} headers - Request headers
     * @returns {Promise<object>} Processing result
     */
    async processWebhook(payload, headers) {
        try {
            // Verify webhook signature
            const isValid = this.verifyWebhookSignature(payload, headers);
            if (!isValid) {
                throw new Error('Invalid webhook signature');
            }

            // Handle URL verification challenge
            if (payload.type === 'url_verification') {
                return { challenge: payload.challenge };
            }

            // Handle event callbacks
            if (payload.type === 'event_callback') {
                return await this.processSlackEvent(payload.event);
            }

            return { success: true };

        } catch (error) {
            console.error('[SlackProvider] Webhook processing failed:', error);
            throw error;
        }
    }

    /**
     * Create record in MindStream database
     * @param {object} record - Record to create
     * @param {string} entityType - Type of entity
     * @returns {Promise<object>} Creation result
     */
    async createRecord(record, entityType) {
        try {
            // Transform Slack data to MindStream format
            const transformedRecord = this.transformRecord(record, entityType);

            // Store in database (implementation depends on your database service)
            const result = await this.storeRecord(transformedRecord, entityType);

            return {
                success: true,
                id: result.id,
                created: true
            };

        } catch (error) {
            console.error('[SlackProvider] Failed to create record:', error);
            throw error;
        }
    }

    /**
     * Update record in MindStream database
     * @param {object} record - Record to update
     * @param {string} entityType - Type of entity
     * @param {string} existingId - Existing record ID
     * @returns {Promise<object>} Update result
     */
    async updateRecord(record, entityType, existingId) {
        try {
            const transformedRecord = this.transformRecord(record, entityType);
            transformedRecord.id = existingId;

            const result = await this.updateStoredRecord(transformedRecord, entityType);

            return {
                success: true,
                id: result.id,
                updated: true
            };

        } catch (error) {
            console.error('[SlackProvider] Failed to update record:', error);
            throw error;
        }
    }

    /**
     * Send message to Slack
     * @param {string} channel - Channel ID
     * @param {string} text - Message text
     * @param {object} options - Additional options
     * @returns {Promise<object>} Send result
     */
    async sendMessage(channel, text, options = {}) {
        try {
            const result = await this.makeApiCall('chat.postMessage', {
                channel,
                text,
                ...options
            });

            return {
                success: true,
                timestamp: result.ts,
                channel: result.channel
            };

        } catch (error) {
            console.error('[SlackProvider] Failed to send message:', error);
            throw error;
        }
    }

    /**
     * Get channel information
     * @param {string} channelId - Channel ID
     * @returns {Promise<object>} Channel info
     */
    async getChannelInfo(channelId) {
        const cacheKey = `channel:${channelId}`;
        
        // Check cache first
        const cached = this.getFromCache(cacheKey);
        if (cached) {
            this.metrics.cacheHits++;
            return cached;
        }

        try {
            const result = await this.makeApiCall('conversations.info', {
                channel: channelId
            });

            const channelInfo = result.channel;
            this.setCache(cacheKey, channelInfo);
            this.metrics.cacheMisses++;

            return channelInfo;

        } catch (error) {
            console.error('[SlackProvider] Failed to get channel info:', error);
            throw error;
        }
    }

    /**
     * Get user information
     * @param {string} userId - User ID
     * @returns {Promise<object>} User info
     */
    async getUserInfo(userId) {
        const cacheKey = `user:${userId}`;
        
        const cached = this.getFromCache(cacheKey);
        if (cached) {
            this.metrics.cacheHits++;
            return cached;
        }

        try {
            const result = await this.makeApiCall('users.info', {
                user: userId
            });

            const userInfo = result.user;
            this.setCache(cacheKey, userInfo);
            this.metrics.cacheMisses++;

            return userInfo;

        } catch (error) {
            console.error('[SlackProvider] Failed to get user info:', error);
            throw error;
        }
    }

    /**
     * Fetch changed messages since last sync
     */
    async fetchChangedMessages(lastSyncTime, offset, limit) {
        const channels = await this.fetchAllChannels();
        const messages = [];

        for (const channel of channels.records) {
            try {
                // Convert timestamp to Slack format
                const oldest = (lastSyncTime / 1000).toString();
                
                const result = await this.makeApiCall('conversations.history', {
                    channel: channel.id,
                    oldest,
                    limit: Math.min(limit, 200) // Slack API limit
                });

                for (const message of result.messages) {
                    messages.push({
                        id: `${channel.id}_${message.ts}`,
                        type: 'message',
                        channel: channel.id,
                        user: message.user,
                        text: message.text,
                        timestamp: parseFloat(message.ts) * 1000,
                        raw: message
                    });
                }

            } catch (error) {
                console.error(`[SlackProvider] Failed to fetch messages for channel ${channel.id}:`, error);
                // Continue with other channels
            }
        }

        return {
            records: messages.sort((a, b) => b.timestamp - a.timestamp),
            totalCount: messages.length
        };
    }

    /**
     * Fetch changed channels
     */
    async fetchChangedChannels(lastSyncTime) {
        // Slack doesn't provide channel modification timestamps, so we fetch all
        return this.fetchAllChannels();
    }

    /**
     * Fetch changed users
     */
    async fetchChangedUsers(lastSyncTime) {
        // Slack doesn't provide user modification timestamps, so we fetch all
        return this.fetchAllUsers();
    }

    /**
     * Fetch all channels
     */
    async fetchAllChannels() {
        const cacheKey = 'all_channels';
        const cached = this.getFromCache(cacheKey);
        
        if (cached) {
            this.metrics.cacheHits++;
            return cached;
        }

        try {
            const channels = [];
            let cursor;

            do {
                const result = await this.makeApiCall('conversations.list', {
                    types: 'public_channel,private_channel',
                    cursor,
                    limit: 200
                });

                for (const channel of result.channels) {
                    channels.push({
                        id: channel.id,
                        type: 'channel',
                        name: channel.name,
                        is_private: channel.is_private,
                        is_archived: channel.is_archived,
                        members: channel.num_members,
                        created: channel.created * 1000,
                        raw: channel
                    });
                }

                cursor = result.response_metadata?.next_cursor;
            } while (cursor);

            const result = { records: channels, totalCount: channels.length };
            this.setCache(cacheKey, result, 60000); // Cache for 1 minute
            this.metrics.cacheMisses++;

            return result;

        } catch (error) {
            console.error('[SlackProvider] Failed to fetch channels:', error);
            throw error;
        }
    }

    /**
     * Fetch all users
     */
    async fetchAllUsers() {
        const cacheKey = 'all_users';
        const cached = this.getFromCache(cacheKey);
        
        if (cached) {
            this.metrics.cacheHits++;
            return cached;
        }

        try {
            const users = [];
            let cursor;

            do {
                const result = await this.makeApiCall('users.list', {
                    cursor,
                    limit: 200
                });

                for (const user of result.members) {
                    if (!user.deleted && !user.is_bot) {
                        users.push({
                            id: user.id,
                            type: 'user',
                            name: user.name,
                            real_name: user.real_name,
                            email: user.profile?.email,
                            is_admin: user.is_admin,
                            is_owner: user.is_owner,
                            timezone: user.tz,
                            raw: user
                        });
                    }
                }

                cursor = result.response_metadata?.next_cursor;
            } while (cursor);

            const result = { records: users, totalCount: users.length };
            this.setCache(cacheKey, result, 300000); // Cache for 5 minutes
            this.metrics.cacheMisses++;

            return result;

        } catch (error) {
            console.error('[SlackProvider] Failed to fetch users:', error);
            throw error;
        }
    }

    /**
     * Fetch recent messages from channels
     */
    async fetchRecentMessages(channels, messageLimit) {
        const messages = [];

        for (const channel of channels.slice(0, 10)) { // Limit to 10 channels for full sync
            try {
                const result = await this.makeApiCall('conversations.history', {
                    channel: channel.id,
                    limit: Math.min(messageLimit, 100)
                });

                for (const message of result.messages) {
                    messages.push({
                        id: `${channel.id}_${message.ts}`,
                        type: 'message',
                        channel: channel.id,
                        user: message.user,
                        text: message.text,
                        timestamp: parseFloat(message.ts) * 1000,
                        raw: message
                    });
                }

            } catch (error) {
                console.error(`[SlackProvider] Failed to fetch recent messages for channel ${channel.id}:`, error);
            }
        }

        return {
            records: messages.sort((a, b) => b.timestamp - a.timestamp),
            totalCount: messages.length
        };
    }

    /**
     * Process Slack event from webhook
     */
    async processSlackEvent(event) {
        try {
            switch (event.type) {
                case 'message':
                    return await this.handleMessageEvent(event);
                case 'channel_created':
                    return await this.handleChannelCreatedEvent(event);
                case 'channel_deleted':
                    return await this.handleChannelDeletedEvent(event);
                case 'user_change':
                    return await this.handleUserChangeEvent(event);
                default:
                    console.log(`[SlackProvider] Unhandled event type: ${event.type}`);
                    return { success: true, handled: false };
            }
        } catch (error) {
            console.error('[SlackProvider] Event processing failed:', error);
            throw error;
        }
    }

    /**
     * Handle message events
     */
    async handleMessageEvent(event) {
        // Skip bot messages and system messages
        if (event.bot_id || event.subtype) {
            return { success: true, skipped: true };
        }

        const message = {
            id: `${event.channel}_${event.ts}`,
            type: 'message',
            channel: event.channel,
            user: event.user,
            text: event.text,
            timestamp: parseFloat(event.ts) * 1000,
            raw: event
        };

        await this.createRecord(message, 'message');
        
        return { success: true, handled: true, type: 'message' };
    }

    /**
     * Handle channel created events
     */
    async handleChannelCreatedEvent(event) {
        const channel = {
            id: event.channel.id,
            type: 'channel',
            name: event.channel.name,
            is_private: event.channel.is_private,
            created: event.channel.created * 1000,
            raw: event.channel
        };

        await this.createRecord(channel, 'channel');
        
        // Invalidate channel cache
        this.cache.delete('all_channels');
        
        return { success: true, handled: true, type: 'channel_created' };
    }

    /**
     * Handle channel deleted events
     */
    async handleChannelDeletedEvent(event) {
        // Mark channel as deleted in database
        await this.deleteRecord(event.channel, 'channel');
        
        // Invalidate channel cache
        this.cache.delete('all_channels');
        
        return { success: true, handled: true, type: 'channel_deleted' };
    }

    /**
     * Handle user change events
     */
    async handleUserChangeEvent(event) {
        const user = {
            id: event.user.id,
            type: 'user',
            name: event.user.name,
            real_name: event.user.real_name,
            email: event.user.profile?.email,
            raw: event.user
        };

        await this.updateRecord(user, 'user', event.user.id);
        
        // Invalidate user cache
        this.cache.delete('all_users');
        this.cache.delete(`user:${event.user.id}`);
        
        return { success: true, handled: true, type: 'user_change' };
    }

    /**
     * Verify webhook signature
     */
    verifyWebhookSignature(payload, headers) {
        const signature = headers['x-slack-signature'];
        const timestamp = headers['x-slack-request-timestamp'];
        
        if (!signature || !timestamp) {
            return false;
        }

        const signingSecret = this.config.webhookSecret;
        const baseString = `v0:${timestamp}:${JSON.stringify(payload)}`;
        const expectedSignature = 'v0=' + crypto
            .createHmac('sha256', signingSecret)
            .update(baseString)
            .digest('hex');

        return crypto.timingSafeEqual(
            Buffer.from(expectedSignature),
            Buffer.from(signature)
        );
    }

    /**
     * Transform record to MindStream format
     */
    transformRecord(record, entityType) {
        // Apply data transformation based on schema and entity type
        const transformed = {
            external_id: record.id,
            entity_type: entityType,
            source: 'slack',
            data: record,
            created_at: Date.now(),
            updated_at: Date.now()
        };

        // Apply specific transformations based on entity type
        switch (entityType) {
            case 'message':
                transformed.content = record.text;
                transformed.channel_id = record.channel;
                transformed.user_id = record.user;
                transformed.timestamp = record.timestamp;
                break;
            case 'channel':
                transformed.name = record.name;
                transformed.is_private = record.is_private;
                break;
            case 'user':
                transformed.username = record.name;
                transformed.display_name = record.real_name;
                transformed.email = record.email;
                break;
        }

        return transformed;
    }

    /**
     * Make API call with rate limiting and error handling
     */
    async makeApiCall(method, args = {}) {
        this.lastActivity = Date.now();
        
        // Check rate limits
        await this.checkRateLimit();

        try {
            this.metrics.apiCalls++;
            const result = await this.client.apiCall(method, args);
            return result;
        } catch (error) {
            this.metrics.errors++;
            
            if (error.code === 'ratelimited') {
                this.metrics.rateLimitHits++;
                const retryAfter = error.retryAfter || 60;
                console.log(`[SlackProvider] Rate limited, waiting ${retryAfter} seconds`);
                await this.sleep(retryAfter * 1000);
                return this.makeApiCall(method, args); // Retry
            }
            
            throw error;
        }
    }

    /**
     * Check and enforce rate limits
     */
    async checkRateLimit() {
        const now = Date.now();
        const windowElapsed = now - this.rateLimitState.windowStart;

        // Reset window if it's expired
        if (windowElapsed >= this.rateLimitState.windowDuration) {
            this.rateLimitState.requests = 0;
            this.rateLimitState.windowStart = now;
        }

        // Check if we're at the limit
        const limit = this.providerConfig.rateLimits.api_calls_per_minute;
        if (this.rateLimitState.requests >= limit) {
            const sleepTime = this.rateLimitState.windowDuration - windowElapsed;
            console.log(`[SlackProvider] Rate limit reached, sleeping for ${sleepTime}ms`);
            await this.sleep(sleepTime);
            
            // Reset after sleeping
            this.rateLimitState.requests = 0;
            this.rateLimitState.windowStart = Date.now();
        }

        this.rateLimitState.requests++;
    }

    /**
     * Cache management
     */
    getFromCache(key) {
        const cached = this.cache.get(key);
        if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
            return cached.data;
        }
        return null;
    }

    setCache(key, data, timeout = null) {
        this.cache.set(key, {
            data,
            timestamp: Date.now(),
            timeout: timeout || this.cacheTimeout
        });
    }

    /**
     * Sleep utility
     */
    sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * Get provider metrics
     */
    getMetrics() {
        return {
            ...this.metrics,
            cacheSize: this.cache.size,
            lastActivity: this.lastActivity,
            rateLimitState: { ...this.rateLimitState }
        };
    }

    /**
     * Cleanup resources
     */
    cleanup() {
        this.cache.clear();
    }

    // Placeholder methods for database operations (implement based on your database service)
    async storeRecord(record, entityType) {
        // Implementation depends on your database service
        throw new Error('storeRecord method must be implemented');
    }

    async updateStoredRecord(record, entityType) {
        // Implementation depends on your database service
        throw new Error('updateStoredRecord method must be implemented');
    }

    async deleteRecord(id, entityType) {
        // Implementation depends on your database service
        throw new Error('deleteRecord method must be implemented');
    }
}

module.exports = SlackProvider;