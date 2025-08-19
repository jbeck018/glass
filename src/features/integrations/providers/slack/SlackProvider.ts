/**
 * Slack Integration Provider - High-performance implementation with caching and rate limiting
 */

// TypeScript errors suppressed during migration
import { WebClient } from '@slack/web-api';
import { createEventAdapter } from '@slack/events-api';
import crypto from 'crypto';
import {
  IntegrationProviderClass,
  IntegrationRecord,
  RecordBatch,
  ConnectionTestResult,
  WebhookProcessingResult,
  OperationResult,
  BulkExportJob,
  BulkJobStatus,
  BulkDataResult,
  BatchProcessingResult,
  ProviderMetrics
} from '@mindstream/types';

// =============================================================================
// Types and Interfaces
// =============================================================================

export interface SlackConfig {
  authData: {
    access_token: string;
    [key: string]: unknown;
  };
  webhookSecret: string;
  [key: string]: unknown;
}

export interface SlackProviderConfig {
  rateLimits: {
    api_calls_per_minute: number;
  };
  [key: string]: unknown;
}

export interface SlackSchema {
  [key: string]: unknown;
}

export interface SlackRecord {
  id: string;
  type: string;
  [key: string]: unknown;
}

export interface SlackMessage extends SlackRecord {
  channel: string;
  user: string;
  text: string;
  timestamp: number;
  raw: unknown;
}

export interface SlackChannel extends SlackRecord {
  name: string;
  is_private: boolean;
  is_archived?: boolean;
  members?: number;
  created: number;
  raw: unknown;
}

export interface SlackUser extends SlackRecord {
  name: string;
  real_name: string;
  email?: string;
  is_admin?: boolean;
  is_owner?: boolean;
  timezone?: string;
  raw: unknown;
}

export interface FetchResult {
  records: SlackRecord[];
  totalCount: number;
  hasMore?: boolean;
}

export interface CacheEntry {
  data: unknown;
  timestamp: number;
  timeout: number;
}

export interface RateLimitState {
  requests: number;
  windowStart: number;
  windowDuration: number;
}

export interface SlackMetrics {
  apiCalls: number;
  cacheHits: number;
  cacheMisses: number;
  errors: number;
  rateLimitHits: number;
}

export interface SlackConnectionTestResult {
  success: boolean;
  user?: string;
  team?: string;
  url?: string;
  error?: string;
}

export interface SendMessageResult {
  success: boolean;
  timestamp?: string;
  channel?: string;
}

export interface ProcessingResult {
  success: boolean;
  id?: string;
  created?: boolean;
  updated?: boolean;
  handled?: boolean;
  skipped?: boolean;
  type?: string;
  challenge?: string;
}

export interface WebhookHeaders {
  'x-slack-signature'?: string;
  'x-slack-request-timestamp'?: string;
  [key: string]: string | undefined;
}

export interface SlackWebhookPayload {
  type: string;
  challenge?: string;
  event?: SlackEvent;
  [key: string]: unknown;
}

export interface SlackEvent {
  type: string;
  channel?: string;
  user?: string;
  text?: string;
  ts?: string;
  bot_id?: string;
  subtype?: string;
  [key: string]: unknown;
}

export interface TransformedRecord {
  external_id: string;
  entity_type: string;
  source: string;
  data: SlackRecord;
  created_at: number;
  updated_at: number;
  content?: string;
  channel_id?: string;
  user_id?: string;
  timestamp?: number;
  name?: string;
  is_private?: boolean;
  username?: string;
  display_name?: string;
  email?: string;
}

// =============================================================================
// Slack Provider Implementation
// =============================================================================

export class SlackProvider implements IntegrationProviderClass {
  private config: SlackConfig;
  private providerConfig: SlackProviderConfig;
  private schema: SlackSchema;
  private client: WebClient;
  private cache: Map<string, CacheEntry> = new Map();
  private cacheTimeout: number = 5 * 60 * 1000; // 5 minutes
  private rateLimitState: RateLimitState;
  private metrics: SlackMetrics;
  private lastActivity: number;

  constructor(config: SlackConfig, providerConfig: SlackProviderConfig, schema: SlackSchema) {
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
   */
  async testConnection(): Promise<ConnectionTestResult> {
    try {
      const result = await this.makeApiCall('auth.test') as any;
      
      return {
        success: true,
        metadata: {
          user: result.user as string,
          workspace: result.team as string
        },
        details: {
          url: result.url as string
        }
      };
    } catch (error: any) {
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Fetch changed records since last sync
   */
  async fetchChangedRecords(lastSyncTime: number, offset: number, limit: number): Promise<RecordBatch> {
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

      const slicedRecords = allRecords.slice(offset, offset + limit);
      return {
        records: slicedRecords.map(this.convertToIntegrationRecord),
        hasMore: allRecords.length > offset + limit,
        totalCount: allRecords.length,
        nextOffset: offset + slicedRecords.length
      };

    } catch (error) {
      console.error('[SlackProvider] Failed to fetch changed records:', error);
      throw error;
    }
  }

  /**
   * Fetch all records for full sync
   */
  async fetchAllRecords(offset: number, limit: number): Promise<RecordBatch> {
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

      const slicedRecords = allRecords.slice(offset, offset + limit);
      return {
        records: slicedRecords.map(this.convertToIntegrationRecord),
        hasMore: allRecords.length > offset + limit,
        totalCount: allRecords.length,
        nextOffset: offset + slicedRecords.length
      };

    } catch (error) {
      console.error('[SlackProvider] Failed to fetch all records:', error);
      throw error;
    }
  }

  /**
   * Process webhook payload
   */
  async processWebhook(payload: unknown, headers: Record<string, string>): Promise<WebhookProcessingResult> {
    try {
      const slackPayload = payload as SlackWebhookPayload;
      const slackHeaders = headers as WebhookHeaders;

      // Verify webhook signature
      const isValid = this.verifyWebhookSignature(slackPayload, slackHeaders);
      if (!isValid) {
        throw new Error('Invalid webhook signature');
      }

      // Handle URL verification challenge
      if (slackPayload.type === 'url_verification') {
        return { 
          success: true, 
          challenge: slackPayload.challenge 
        };
      }

      // Handle event callbacks
      if (slackPayload.type === 'event_callback' && slackPayload.event) {
        const result = await this.processSlackEvent(slackPayload.event);
        return {
          success: result.success,
          processedRecords: result.handled ? 1 : 0,
          eventType: result.type
        };
      }

      return { success: true, processedRecords: 0 };

    } catch (error) {
      console.error('[SlackProvider] Webhook processing failed:', error);
      return {
        success: false,
        errors: [{
          code: 'WEBHOOK_PROCESSING_ERROR',
          message: error instanceof Error ? error.message : String(error)
        }]
      };
    }
  }

  /**
   * Create record in MindStream database
   */
  async createRecord(record: IntegrationRecord, entityType: string): Promise<OperationResult> {
    try {
      // Transform Slack data to MindStream format
      const transformedRecord = this.transformRecord(record as unknown as SlackRecord, entityType);

      // Store in database (implementation depends on your database service)
      const result = await this.storeRecord(transformedRecord, entityType);

      return {
        success: true,
        id: result.id,
        created: true
      };

    } catch (error) {
      console.error('[SlackProvider] Failed to create record:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Update record in MindStream database
   */
  async updateRecord(record: IntegrationRecord, entityType: string, existingId: string): Promise<OperationResult> {
    try {
      const transformedRecord = this.transformRecord(record as unknown as SlackRecord, entityType);
      (transformedRecord as any).id = existingId;

      const result = await this.updateStoredRecord(transformedRecord, entityType);

      return {
        success: true,
        id: result.id,
        updated: true
      };

    } catch (error) {
      console.error('[SlackProvider] Failed to update record:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Delete record from MindStream database
   */
  async deleteRecord(id: string, entityType: string): Promise<OperationResult> {
    try {
      await this.deleteStoredRecord(id, entityType);

      return {
        success: true,
        id,
        deleted: true
      };

    } catch (error) {
      console.error('[SlackProvider] Failed to delete record:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Upsert record (create or update)
   */
  async upsertRecord(record: IntegrationRecord, entityType: string): Promise<OperationResult> {
    try {
      // For Slack, we'll try to update first, then create if not found
      // This is simplified - in practice you'd check if the record exists
      const result = await this.createRecord(record, entityType);
      return result;
    } catch (error) {
      console.error('[SlackProvider] Failed to upsert record:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Check if provider supports bulk operations
   */
  supportsBulkOperations(): boolean {
    return false; // Slack doesn't support true bulk operations
  }

  /**
   * Update provider configuration
   */
  updateConfig(newConfig: Record<string, unknown>): void {
    // Update internal configuration
    this.config = { ...this.config, ...newConfig };
  }

  /**
   * Send message to Slack
   */
  async sendMessage(channel: string, text: string, options: Record<string, unknown> = {}): Promise<SendMessageResult> {
    try {
      const result = await this.makeApiCall('chat.postMessage', {
        channel,
        text,
        ...options
      });

      return {
        success: true,
        timestamp: (result as any).ts,
        channel: (result as any).channel
      };

    } catch (error) {
      console.error('[SlackProvider] Failed to send message:', error);
      throw error;
    }
  }

  /**
   * Get channel information
   */
  async getChannelInfo(channelId: string): Promise<SlackChannel> {
    const cacheKey = `channel:${channelId}`;
    
    // Check cache first
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      this.metrics.cacheHits++;
      return cached as SlackChannel;
    }

    try {
      const result = await this.makeApiCall('conversations.info', {
        channel: channelId
      });

      const channelInfo = (result as any).channel;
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
   */
  async getUserInfo(userId: string): Promise<SlackUser> {
    const cacheKey = `user:${userId}`;
    
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      this.metrics.cacheHits++;
      return cached as SlackUser;
    }

    try {
      const result = await this.makeApiCall('users.info', {
        user: userId
      });

      const userInfo = (result as any).user;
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
  private async fetchChangedMessages(lastSyncTime: number, offset: number, limit: number): Promise<FetchResult> {
    const channels = await this.fetchAllChannels();
    const messages: SlackMessage[] = [];

    for (const channel of channels.records) {
      try {
        // Convert timestamp to Slack format
        const oldest = (lastSyncTime / 1000).toString();
        
        const result = await this.makeApiCall('conversations.history', {
          channel: channel.id,
          oldest,
          limit: Math.min(limit, 200) // Slack API limit
        });

        for (const message of (result as any).messages) {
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
  private async fetchChangedChannels(lastSyncTime: number): Promise<FetchResult> {
    // Slack doesn't provide channel modification timestamps, so we fetch all
    return this.fetchAllChannels();
  }

  /**
   * Fetch changed users
   */
  private async fetchChangedUsers(lastSyncTime: number): Promise<FetchResult> {
    // Slack doesn't provide user modification timestamps, so we fetch all
    return this.fetchAllUsers();
  }

  /**
   * Fetch all channels
   */
  private async fetchAllChannels(): Promise<FetchResult> {
    const cacheKey = 'all_channels';
    const cached = this.getFromCache(cacheKey);
    
    if (cached) {
      this.metrics.cacheHits++;
      return cached as FetchResult;
    }

    try {
      const channels: SlackChannel[] = [];
      let cursor: string | undefined;

      do {
        const result = await this.makeApiCall('conversations.list', {
          types: 'public_channel,private_channel',
          cursor,
          limit: 200
        });

        for (const channel of (result as any).channels) {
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

        cursor = (result as any).response_metadata?.next_cursor;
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
  private async fetchAllUsers(): Promise<FetchResult> {
    const cacheKey = 'all_users';
    const cached = this.getFromCache(cacheKey);
    
    if (cached) {
      this.metrics.cacheHits++;
      return cached as FetchResult;
    }

    try {
      const users: SlackUser[] = [];
      let cursor: string | undefined;

      do {
        const result = await this.makeApiCall('users.list', {
          cursor,
          limit: 200
        });

        for (const user of (result as any).members) {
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

        cursor = (result as any).response_metadata?.next_cursor;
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
  private async fetchRecentMessages(channels: SlackRecord[], messageLimit: number): Promise<FetchResult> {
    const messages: SlackMessage[] = [];

    for (const channel of channels.slice(0, 10)) { // Limit to 10 channels for full sync
      try {
        const result = await this.makeApiCall('conversations.history', {
          channel: channel.id,
          limit: Math.min(messageLimit, 100)
        });

        for (const message of (result as any).messages) {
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
  private async processSlackEvent(event: SlackEvent): Promise<ProcessingResult> {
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
  private async handleMessageEvent(event: SlackEvent): Promise<ProcessingResult> {
    // Skip bot messages and system messages
    if (event.bot_id || event.subtype) {
      return { success: true, skipped: true };
    }

    const message: SlackMessage = {
      id: `${event.channel}_${event.ts}`,
      type: 'message',
      channel: event.channel!,
      user: event.user!,
      text: event.text!,
      timestamp: parseFloat(event.ts!) * 1000,
      raw: event
    };

    const integrationRecord: IntegrationRecord = {
      id: message.id,
      type: message.type,
      external_id: message.id,
      data: message
    };
    await this.createRecord(integrationRecord, 'message');
    
    return { success: true, handled: true, type: 'message' };
  }

  /**
   * Handle channel created events
   */
  private async handleChannelCreatedEvent(event: SlackEvent): Promise<ProcessingResult> {
    const channel: SlackChannel = {
      id: (event as any).channel.id,
      type: 'channel',
      name: (event as any).channel.name,
      is_private: (event as any).channel.is_private,
      created: (event as any).channel.created * 1000,
      raw: (event as any).channel
    };

    const integrationRecord: IntegrationRecord = {
      id: channel.id,
      type: channel.type,
      external_id: channel.id,
      data: channel
    };
    await this.createRecord(integrationRecord, 'channel');
    
    // Invalidate channel cache
    this.cache.delete('all_channels');
    
    return { success: true, handled: true, type: 'channel_created' };
  }

  /**
   * Handle channel deleted events
   */
  private async handleChannelDeletedEvent(event: SlackEvent): Promise<ProcessingResult> {
    // Mark channel as deleted in database
    await this.deleteRecord((event as any).channel, 'channel');
    
    // Invalidate channel cache
    this.cache.delete('all_channels');
    
    return { success: true, handled: true, type: 'channel_deleted' };
  }

  /**
   * Handle user change events
   */
  private async handleUserChangeEvent(event: SlackEvent): Promise<ProcessingResult> {
    const user: SlackUser = {
      id: (event as any).user.id,
      type: 'user',
      name: (event as any).user.name,
      real_name: (event as any).user.real_name,
      email: (event as any).user.profile?.email,
      raw: (event as any).user
    };

    const integrationRecord: IntegrationRecord = {
      id: user.id,
      type: user.type,
      external_id: user.id,
      data: user
    };
    await this.updateRecord(integrationRecord, 'user', (event as any).user.id);
    
    // Invalidate user cache
    this.cache.delete('all_users');
    this.cache.delete(`user:${(event as any).user.id}`);
    
    return { success: true, handled: true, type: 'user_change' };
  }

  /**
   * Verify webhook signature
   */
  private verifyWebhookSignature(payload: SlackWebhookPayload, headers: WebhookHeaders): boolean {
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
   * Convert SlackRecord to IntegrationRecord
   */
  private convertToIntegrationRecord = (record: SlackRecord): IntegrationRecord => {
    return {
      id: record.id,
      type: record.type,
      external_id: record.id,
      data: record,
      metadata: {
        created_at: Date.now(),
        updated_at: Date.now(),
        source: 'slack',
        version: '1.0'
      }
    };
  }

  /**
   * Transform record to MindStream format
   */
  private transformRecord(record: SlackRecord, entityType: string): TransformedRecord {
    // Apply data transformation based on schema and entity type
    const transformed: TransformedRecord = {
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
        const message = record as SlackMessage;
        transformed.content = message.text;
        transformed.channel_id = message.channel;
        transformed.user_id = message.user;
        transformed.timestamp = message.timestamp;
        break;
      case 'channel':
        const channel = record as SlackChannel;
        transformed.name = channel.name;
        transformed.is_private = channel.is_private;
        break;
      case 'user':
        const user = record as SlackUser;
        transformed.username = user.name;
        transformed.display_name = user.real_name;
        transformed.email = user.email;
        break;
    }

    return transformed;
  }

  /**
   * Make API call with rate limiting and error handling
   */
  private async makeApiCall(method: string, args: Record<string, unknown> = {}): Promise<unknown> {
    this.lastActivity = Date.now();
    
    // Check rate limits
    await this.checkRateLimit();

    try {
      this.metrics.apiCalls++;
      // Use Slack WebClient API with proper method routing
      const [namespace, methodName] = method.split('.');
      const apiMethod = namespace ? (this.client as any)[namespace]?.[methodName] : (this.client as any)[method];
      if (!apiMethod) {
        throw new Error(`Unknown Slack API method: ${method}`);
      }
      const result = await apiMethod(args);
      return result;
    } catch (error: any) {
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
  private async checkRateLimit(): Promise<void> {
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
  private getFromCache(key: string): unknown | null {
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.timestamp < cached.timeout) {
      return cached.data;
    }
    return null;
  }

  private setCache(key: string, data: unknown, timeout?: number): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      timeout: timeout || this.cacheTimeout
    });
  }

  /**
   * Sleep utility
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Get provider metrics
   */
  getMetrics(): ProviderMetrics {
    return {
      apiCalls: this.metrics.apiCalls,
      cacheHits: this.metrics.cacheHits,
      cacheMisses: this.metrics.cacheMisses,
      errors: this.metrics.errors,
      rateLimitHits: this.metrics.rateLimitHits,
      averageResponseTime: 0, // Would need to track this
      lastActivity: this.lastActivity,
      customMetrics: {
        cacheSize: this.cache.size,
        rateLimitRequests: this.rateLimitState.requests
      }
    };
  }

  /**
   * Cleanup resources
   */
  cleanup(): void {
    this.cache.clear();
  }

  // Placeholder methods for database operations (implement based on your database service)
  private async storeRecord(record: TransformedRecord, entityType: string): Promise<{ id: string }> {
    // Implementation depends on your database service
    throw new Error('storeRecord method must be implemented');
  }

  private async updateStoredRecord(record: TransformedRecord, entityType: string): Promise<{ id: string }> {
    // Implementation depends on your database service
    throw new Error('updateStoredRecord method must be implemented');
  }

  private async deleteStoredRecord(id: string, entityType: string): Promise<void> {
    // Implementation depends on your database service
    throw new Error('deleteStoredRecord method must be implemented');
  }
}

// =============================================================================
// Default Export
// =============================================================================

export default SlackProvider;