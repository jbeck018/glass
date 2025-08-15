/**
 * MindStream Glass Webhook Handler Activities
 * 
 * This module implements webhook-specific activities for processing incoming
 * webhooks from 50+ integration providers. Each activity handles a specific
 * aspect of webhook processing with comprehensive error handling and validation.
 * 
 * Key Features:
 * - Signature verification for security
 * - Provider-specific payload transformation
 * - Duplicate detection and deduplication
 * - Event publishing to EventBridge
 * - Comprehensive logging and monitoring
 */

import {
  ActivityContext,
  ActivityFunction,
  activity,
} from '@durableflow/sdk';

import {
  WebhookProcessingInput,
  WebhookValidationResult,
  DuplicateCheckInput,
  DuplicateCheckResult,
} from '../workflows/webhook-processing';

import {
  ActivityResult,
  createActivityResult,
  extractProviderError,
  generateCacheKey,
} from './index';

import crypto from 'crypto';

// =================== WEBHOOK VALIDATION TYPES ===================

export interface WebhookSignature {
  providerId: string;
  algorithm: string;
  signature: string;
  timestamp?: string;
  tolerance?: number; // seconds
}

export interface WebhookPayloadValidation {
  isValid: boolean;
  errors: string[];
  eventType?: string;
  extractedData?: any;
  metadata?: Record<string, any>;
}

export interface WebhookTransformationResult {
  transformedData: any;
  entityMappings: Array<{
    entityType: string;
    entityId: string;
    operation: 'create' | 'update' | 'delete';
    data: any;
  }>;
  metadata: Record<string, any>;
  requiresSync?: boolean;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
}

// =================== WEBHOOK VALIDATION ACTIVITY ===================

/**
 * Validate Webhook Signature Activity
 * 
 * Validates webhook authenticity using provider-specific signature schemes
 * including HMAC-SHA256, JWT, and custom validation methods.
 */
export class ValidateWebhookSignatureActivity {
  private readonly providerValidators = new Map<string, (payload: any, headers: Record<string, string>, signature?: string) => Promise<WebhookValidationResult>>();

  constructor() {
    this.initializeProviderValidators();
  }

  @activity({
    name: 'ValidateWebhookSignature',
    version: '1.0',
    description: 'Validate webhook signature and extract event data'
  })
  async validateSignature(
    context: ActivityContext,
    input: {
      providerId: string;
      payload: any;
      headers: Record<string, string>;
      signature?: string;
      timestamp: Date;
    }
  ): Promise<WebhookValidationResult> {
    const startTime = Date.now();
    
    try {
      console.log(`Validating webhook signature for provider: ${input.providerId}`);
      
      await context.heartbeat({ step: 'loading_provider_config', progress: 20 });

      // Step 1: Load provider-specific validation configuration
      const providerConfig = await this.loadProviderConfig(input.providerId);
      if (!providerConfig) {
        return {
          isValid: false,
          errorMessage: `No configuration found for provider: ${input.providerId}`,
          shouldRetry: false,
          providerId: input.providerId
        };
      }

      await context.heartbeat({ step: 'validating_timestamp', progress: 40 });

      // Step 2: Validate timestamp if required
      if (providerConfig.requireTimestampValidation) {
        const timestampValid = this.validateTimestamp(input.timestamp, providerConfig.timestampTolerance || 300);
        if (!timestampValid) {
          return {
            isValid: false,
            errorMessage: 'Webhook timestamp is outside acceptable tolerance',
            shouldRetry: false,
            providerId: input.providerId
          };
        }
      }

      await context.heartbeat({ step: 'validating_signature', progress: 60 });

      // Step 3: Validate signature using provider-specific method
      const validator = this.providerValidators.get(input.providerId);
      if (!validator) {
        // Use generic HMAC validation as fallback
        const signatureValid = await this.validateGenericHmacSignature(
          input.payload,
          input.headers,
          input.signature,
          providerConfig.secret
        );
        
        if (!signatureValid) {
          return {
            isValid: false,
            errorMessage: 'Invalid webhook signature',
            shouldRetry: false,
            providerId: input.providerId
          };
        }
      } else {
        // Use provider-specific validator
        const validationResult = await validator(input.payload, input.headers, input.signature);
        if (!validationResult.isValid) {
          return validationResult;
        }
      }

      await context.heartbeat({ step: 'extracting_event_data', progress: 80 });

      // Step 4: Extract event type and data
      const eventData = await this.extractEventData(input.providerId, input.payload, input.headers);

      await context.heartbeat({ step: 'completed', progress: 100 });

      console.log(`Webhook signature validated successfully for ${input.providerId}, event: ${eventData.eventType}`);

      return {
        isValid: true,
        providerId: input.providerId,
        eventType: eventData.eventType,
        extractedData: eventData.data
      };

    } catch (error) {
      console.error(`Webhook signature validation failed for ${input.providerId}:`, error);
      
      return {
        isValid: false,
        errorMessage: error.message || 'Signature validation error',
        shouldRetry: this.isRetryableValidationError(error),
        providerId: input.providerId
      };
    }
  }

  private async loadProviderConfig(providerId: string): Promise<any> {
    // In real implementation, this would load from database
    // Mock provider configurations
    const configs: Record<string, any> = {
      slack: {
        requireTimestampValidation: true,
        timestampTolerance: 300,
        signatureHeader: 'X-Slack-Signature',
        timestampHeader: 'X-Slack-Request-Timestamp',
        secret: process.env.SLACK_WEBHOOK_SECRET || 'mock_secret'
      },
      github: {
        requireTimestampValidation: false,
        signatureHeader: 'X-Hub-Signature-256',
        secret: process.env.GITHUB_WEBHOOK_SECRET || 'mock_secret'
      },
      salesforce: {
        requireTimestampValidation: true,
        timestampTolerance: 600,
        signatureHeader: 'X-Salesforce-Signature',
        secret: process.env.SALESFORCE_WEBHOOK_SECRET || 'mock_secret'
      }
    };

    return configs[providerId];
  }

  private validateTimestamp(timestamp: Date, tolerance: number): boolean {
    const now = Date.now();
    const webhookTime = timestamp.getTime();
    const diff = Math.abs(now - webhookTime) / 1000;
    
    return diff <= tolerance;
  }

  private async validateGenericHmacSignature(
    payload: any,
    headers: Record<string, string>,
    signature: string | undefined,
    secret: string
  ): Promise<boolean> {
    if (!signature || !secret) return false;

    try {
      const payloadString = typeof payload === 'string' ? payload : JSON.stringify(payload);
      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(payloadString)
        .digest('hex');
      
      // Handle different signature formats
      const providedSignature = signature.startsWith('sha256=') 
        ? signature.substring(7) 
        : signature;
      
      return crypto.timingSafeEqual(
        Buffer.from(expectedSignature, 'hex'),
        Buffer.from(providedSignature, 'hex')
      );
    } catch (error) {
      console.error('Generic HMAC signature validation failed:', error);
      return false;
    }
  }

  private async extractEventData(
    providerId: string,
    payload: any,
    headers: Record<string, string>
  ): Promise<{ eventType: string; data: any }> {
    // Provider-specific event data extraction
    const extractors: Record<string, (payload: any, headers: Record<string, string>) => { eventType: string; data: any }> = {
      slack: (payload, headers) => ({
        eventType: payload.event?.type || payload.type || 'unknown',
        data: payload.event || payload
      }),
      
      github: (payload, headers) => ({
        eventType: headers['x-github-event'] || 'unknown',
        data: payload
      }),
      
      salesforce: (payload, headers) => ({
        eventType: payload.sobject || payload.type || 'unknown',
        data: payload
      }),
      
      jira: (payload, headers) => ({
        eventType: `${payload.issue_event_type_name || 'unknown'}`,
        data: payload
      })
    };

    const extractor = extractors[providerId];
    if (extractor) {
      return extractor(payload, headers);
    }

    // Generic extraction
    return {
      eventType: payload.event_type || payload.type || headers['x-event-type'] || 'unknown',
      data: payload
    };
  }

  private isRetryableValidationError(error: any): boolean {
    // Signature validation errors are usually not retryable
    const nonRetryablePatterns = [
      /signature/i,
      /timestamp/i,
      /authentication/i,
      /invalid.*secret/i
    ];

    const errorMessage = error.message || '';
    return !nonRetryablePatterns.some(pattern => pattern.test(errorMessage));
  }

  private initializeProviderValidators(): void {
    // Slack webhook validation
    this.providerValidators.set('slack', async (payload, headers, signature) => {
      const slackSignature = headers['x-slack-signature'];
      const timestamp = headers['x-slack-request-timestamp'];
      
      if (!slackSignature || !timestamp) {
        return {
          isValid: false,
          errorMessage: 'Missing Slack signature or timestamp headers',
          shouldRetry: false,
          providerId: 'slack'
        };
      }

      // Slack-specific signature validation
      const baseString = `v0:${timestamp}:${JSON.stringify(payload)}`;
      const secret = process.env.SLACK_WEBHOOK_SECRET || 'mock_secret';
      const expectedSignature = 'v0=' + crypto
        .createHmac('sha256', secret)
        .update(baseString)
        .digest('hex');

      if (!crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(slackSignature))) {
        return {
          isValid: false,
          errorMessage: 'Invalid Slack signature',
          shouldRetry: false,
          providerId: 'slack'
        };
      }

      return {
        isValid: true,
        providerId: 'slack',
        eventType: payload.event?.type || payload.type,
        extractedData: payload.event || payload
      };
    });

    // GitHub webhook validation
    this.providerValidators.set('github', async (payload, headers, signature) => {
      const githubSignature = headers['x-hub-signature-256'];
      
      if (!githubSignature) {
        return {
          isValid: false,
          errorMessage: 'Missing GitHub signature header',
          shouldRetry: false,
          providerId: 'github'
        };
      }

      const secret = process.env.GITHUB_WEBHOOK_SECRET || 'mock_secret';
      const expectedSignature = 'sha256=' + crypto
        .createHmac('sha256', secret)
        .update(JSON.stringify(payload))
        .digest('hex');

      if (!crypto.timingSafeEqual(Buffer.from(expectedSignature), Buffer.from(githubSignature))) {
        return {
          isValid: false,
          errorMessage: 'Invalid GitHub signature',
          shouldRetry: false,
          providerId: 'github'
        };
      }

      return {
        isValid: true,
        providerId: 'github',
        eventType: headers['x-github-event'] || 'unknown',
        extractedData: payload
      };
    });

    // Add more provider validators as needed...
  }
}

/**
 * Check Webhook Duplicate Activity
 * 
 * Detects and prevents processing of duplicate webhooks using configurable
 * deduplication strategies including content hashing and ID tracking.
 */
export class CheckWebhookDuplicateActivity {
  private readonly duplicateCache = new Map<string, { timestamp: Date; webhookId: string }>();

  @activity({
    name: 'CheckWebhookDuplicate',
    version: '1.0',
    description: 'Check for duplicate webhooks and prevent reprocessing'
  })
  async checkDuplicate(
    context: ActivityContext,
    input: DuplicateCheckInput
  ): Promise<DuplicateCheckResult> {
    try {
      console.log(`Checking for duplicate webhook: ${input.webhookId}`);

      await context.heartbeat({ step: 'generating_content_hash', progress: 25 });

      // Step 1: Generate content-based hash for deduplication
      const contentHash = await this.generateContentHash(input.payload, input.providerId);
      const deduplicationKey = `${input.providerId}:${contentHash}`;

      await context.heartbeat({ step: 'checking_recent_duplicates', progress: 50 });

      // Step 2: Check recent duplicates in memory cache
      const cacheResult = this.checkCachedDuplicate(deduplicationKey, input.deduplicationWindow);
      if (cacheResult.isDuplicate) {
        return cacheResult;
      }

      await context.heartbeat({ step: 'checking_persistent_storage', progress: 75 });

      // Step 3: Check persistent storage for duplicates
      const storageResult = await this.checkPersistentDuplicate(
        input.webhookId,
        deduplicationKey,
        input.providerId,
        input.deduplicationWindow
      );

      if (storageResult.isDuplicate) {
        // Cache the result for faster future lookups
        this.duplicateCache.set(deduplicationKey, {
          timestamp: new Date(),
          webhookId: storageResult.originalWebhookId || input.webhookId
        });
        return storageResult;
      }

      await context.heartbeat({ step: 'recording_webhook', progress: 90 });

      // Step 4: Record this webhook to prevent future duplicates
      await this.recordWebhook(input.webhookId, deduplicationKey, input.providerId);
      
      // Cache for future checks
      this.duplicateCache.set(deduplicationKey, {
        timestamp: new Date(),
        webhookId: input.webhookId
      });

      await context.heartbeat({ step: 'completed', progress: 100 });

      return {
        isDuplicate: false
      };

    } catch (error) {
      console.error(`Duplicate check failed for webhook ${input.webhookId}:`, error);
      
      // In case of error, assume not a duplicate to avoid losing webhooks
      return {
        isDuplicate: false,
        reason: `Duplicate check failed: ${error.message}`
      };
    }
  }

  private async generateContentHash(payload: any, providerId: string): Promise<string> {
    // Create a normalized representation for hashing
    const normalized = this.normalizePayloadForHashing(payload, providerId);
    const content = JSON.stringify(normalized);
    
    return crypto
      .createHash('sha256')
      .update(content)
      .digest('hex');
  }

  private normalizePayloadForHashing(payload: any, providerId: string): any {
    // Provider-specific normalization to ignore timestamp fields that change
    const normalizers: Record<string, (payload: any) => any> = {
      slack: (payload) => {
        const normalized = { ...payload };
        // Remove timestamp fields that might vary
        delete normalized.ts;
        delete normalized.event_ts;
        delete normalized.api_app_id; // Sometimes varies
        return normalized;
      },
      
      github: (payload) => {
        const normalized = { ...payload };
        // Remove fields that might vary for the same logical event
        delete normalized.created_at;
        delete normalized.updated_at;
        if (normalized.repository) {
          delete normalized.repository.updated_at;
        }
        return normalized;
      },
      
      salesforce: (payload) => {
        const normalized = { ...payload };
        // Remove Salesforce system fields
        delete normalized.LastModifiedDate;
        delete normalized.SystemModstamp;
        return normalized;
      }
    };

    const normalizer = normalizers[providerId];
    return normalizer ? normalizer(payload) : payload;
  }

  private checkCachedDuplicate(
    deduplicationKey: string,
    windowMinutes: number
  ): DuplicateCheckResult {
    const cached = this.duplicateCache.get(deduplicationKey);
    if (!cached) {
      return { isDuplicate: false };
    }

    const windowMs = windowMinutes * 60 * 1000;
    const age = Date.now() - cached.timestamp.getTime();
    
    if (age > windowMs) {
      // Remove expired entry
      this.duplicateCache.delete(deduplicationKey);
      return { isDuplicate: false };
    }

    return {
      isDuplicate: true,
      originalWebhookId: cached.webhookId,
      originalTimestamp: cached.timestamp,
      reason: 'Found in memory cache'
    };
  }

  private async checkPersistentDuplicate(
    webhookId: string,
    deduplicationKey: string,
    providerId: string,
    windowMinutes: number
  ): Promise<DuplicateCheckResult> {
    try {
      // In real implementation, this would query the database
      // For now, simulate database check
      await this.delay(50);
      
      // Mock: randomly return duplicate for testing
      if (Math.random() < 0.1) { // 10% chance of duplicate
        return {
          isDuplicate: true,
          originalWebhookId: `orig_${webhookId}`,
          originalTimestamp: new Date(Date.now() - 60000),
          reason: 'Found in persistent storage'
        };
      }

      return { isDuplicate: false };
    } catch (error) {
      console.error('Persistent duplicate check failed:', error);
      return { isDuplicate: false };
    }
  }

  private async recordWebhook(
    webhookId: string,
    deduplicationKey: string,
    providerId: string
  ): Promise<void> {
    try {
      // In real implementation, this would insert into database
      console.log(`Recording webhook ${webhookId} with deduplication key ${deduplicationKey}`);
      await this.delay(10);
    } catch (error) {
      console.error('Failed to record webhook for deduplication:', error);
      // Don't throw - this shouldn't fail the webhook processing
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Transform Webhook Data Activity
 * 
 * Transforms webhook payloads into standardized MindStream format
 * with provider-specific mapping and data enrichment.
 */
export class TransformWebhookDataActivity {
  @activity({
    name: 'TransformWebhookData',
    version: '1.0',
    description: 'Transform webhook payload to MindStream standard format'
  })
  async transformData(
    context: ActivityContext,
    input: {
      providerId: string;
      eventType: string;
      rawData: any;
      extractedData: any;
      headers: Record<string, string>;
    }
  ): Promise<ActivityResult<WebhookTransformationResult>> {
    const startTime = Date.now();
    
    try {
      console.log(`Transforming webhook data for ${input.providerId}, event: ${input.eventType}`);

      await context.heartbeat({ step: 'loading_transformation_rules', progress: 20 });

      // Step 1: Load transformation rules for provider and event type
      const transformationRules = await this.loadTransformationRules(input.providerId, input.eventType);

      await context.heartbeat({ step: 'applying_transformations', progress: 40 });

      // Step 2: Apply provider-specific transformations
      const transformedData = await this.applyTransformations(
        input.extractedData || input.rawData,
        transformationRules,
        input.providerId,
        input.eventType
      );

      await context.heartbeat({ step: 'mapping_entities', progress: 60 });

      // Step 3: Map to MindStream entities
      const entityMappings = await this.mapToEntities(
        transformedData,
        input.providerId,
        input.eventType
      );

      await context.heartbeat({ step: 'enriching_data', progress: 80 });

      // Step 4: Enrich with additional context
      const enrichedData = await this.enrichData(transformedData, input.providerId, entityMappings);

      await context.heartbeat({ step: 'completed', progress: 100 });

      const result: WebhookTransformationResult = {
        transformedData: enrichedData,
        entityMappings,
        metadata: {
          providerId: input.providerId,
          eventType: input.eventType,
          transformedAt: new Date().toISOString(),
          originalSize: JSON.stringify(input.rawData).length,
          transformedSize: JSON.stringify(enrichedData).length
        },
        requiresSync: this.determineIfSyncRequired(input.eventType, entityMappings),
        priority: this.determinePriority(input.eventType, transformedData)
      };

      console.log(`Webhook data transformed successfully for ${input.providerId}`);

      return createActivityResult(true, result);

    } catch (error) {
      console.error(`Webhook data transformation failed for ${input.providerId}:`, error);
      
      const providerError = extractProviderError(error, input.providerId);
      return createActivityResult(false, undefined, providerError.message, providerError.retryable);
    }
  }

  private async loadTransformationRules(providerId: string, eventType: string): Promise<any> {
    // In real implementation, this would load from database or config
    const rules: Record<string, Record<string, any>> = {
      slack: {
        'message.channels': {
          fields: {
            'event.text': 'content',
            'event.user': 'userId',
            'event.channel': 'channelId',
            'event.ts': 'timestamp'
          },
          entityType: 'message'
        },
        'channel_created': {
          fields: {
            'event.channel.name': 'channelName',
            'event.channel.id': 'channelId',
            'event.channel.creator': 'createdBy'
          },
          entityType: 'channel'
        }
      },
      github: {
        'push': {
          fields: {
            'repository.name': 'repositoryName',
            'repository.full_name': 'repositoryFullName',
            'pusher.name': 'pusherName',
            'commits': 'commits'
          },
          entityType: 'push_event'
        },
        'pull_request': {
          fields: {
            'pull_request.title': 'title',
            'pull_request.body': 'description',
            'pull_request.user.login': 'author',
            'pull_request.state': 'status'
          },
          entityType: 'pull_request'
        }
      }
    };

    return rules[providerId]?.[eventType] || { fields: {}, entityType: 'generic' };
  }

  private async applyTransformations(
    data: any,
    rules: any,
    providerId: string,
    eventType: string
  ): Promise<any> {
    const transformed: any = {
      sourceProvider: providerId,
      eventType,
      processedAt: new Date().toISOString()
    };

    // Apply field mappings
    for (const [sourcePath, targetField] of Object.entries(rules.fields)) {
      const value = this.getNestedValue(data, sourcePath as string);
      if (value !== undefined) {
        transformed[targetField as string] = value;
      }
    }

    // Apply provider-specific custom transformations
    const customTransformations: Record<string, (data: any, transformed: any) => any> = {
      slack: (data, transformed) => {
        // Convert Slack timestamp format
        if (transformed.timestamp) {
          transformed.timestamp = new Date(parseFloat(transformed.timestamp) * 1000).toISOString();
        }
        
        // Extract mentions from text
        if (transformed.content) {
          transformed.mentions = this.extractSlackMentions(transformed.content);
        }
        
        return transformed;
      },
      
      github: (data, transformed) => {
        // Extract relevant commit information
        if (transformed.commits && Array.isArray(transformed.commits)) {
          transformed.commitCount = transformed.commits.length;
          transformed.commitSummary = transformed.commits.map((commit: any) => ({
            id: commit.id,
            message: commit.message,
            author: commit.author.name
          }));
        }
        
        return transformed;
      }
    };

    const customTransform = customTransformations[providerId];
    return customTransform ? customTransform(data, transformed) : transformed;
  }

  private getNestedValue(obj: any, path: string): any {
    return path.split('.').reduce((current, key) => {
      return current && current[key] !== undefined ? current[key] : undefined;
    }, obj);
  }

  private extractSlackMentions(text: string): string[] {
    if (!text) return [];
    
    const mentionRegex = /<@([^>]+)>/g;
    const mentions: string[] = [];
    let match;
    
    while ((match = mentionRegex.exec(text)) !== null) {
      mentions.push(match[1]);
    }
    
    return mentions;
  }

  private async mapToEntities(
    transformedData: any,
    providerId: string,
    eventType: string
  ): Promise<WebhookTransformationResult['entityMappings']> {
    // Map webhook data to MindStream entities
    const mappings: WebhookTransformationResult['entityMappings'] = [];

    const entityMappers: Record<string, Record<string, (data: any) => any>> = {
      slack: {
        'message.channels': (data) => ({
          entityType: 'conversation',
          entityId: `slack_message_${data.channelId}_${data.timestamp}`,
          operation: 'create',
          data: {
            content: data.content,
            providerId: 'slack',
            channelId: data.channelId,
            userId: data.userId,
            timestamp: data.timestamp,
            mentions: data.mentions || []
          }
        }),
        'channel_created': (data) => ({
          entityType: 'channel',
          entityId: `slack_channel_${data.channelId}`,
          operation: 'create',
          data: {
            name: data.channelName,
            providerId: 'slack',
            channelId: data.channelId,
            createdBy: data.createdBy
          }
        })
      },
      github: {
        'push': (data) => ({
          entityType: 'code_event',
          entityId: `github_push_${data.repositoryName}_${Date.now()}`,
          operation: 'create',
          data: {
            repository: data.repositoryFullName,
            pusher: data.pusherName,
            commitCount: data.commitCount,
            commits: data.commitSummary,
            providerId: 'github'
          }
        })
      }
    };

    const mapper = entityMappers[providerId]?.[eventType];
    if (mapper) {
      const entityMapping = mapper(transformedData);
      mappings.push(entityMapping);
    }

    return mappings;
  }

  private async enrichData(
    transformedData: any,
    providerId: string,
    entityMappings: any[]
  ): Promise<any> {
    // Add enrichment data
    const enriched = {
      ...transformedData,
      enrichment: {
        userContext: await this.getUserContext(transformedData.userId, providerId),
        teamContext: await this.getTeamContext(providerId),
        integrationMetadata: {
          connectionStatus: 'active',
          lastSyncAt: new Date().toISOString(),
          dataVersion: '1.0'
        }
      }
    };

    return enriched;
  }

  private async getUserContext(userId: string, providerId: string): Promise<any> {
    if (!userId) return null;

    // In real implementation, this would fetch user context from the database
    return {
      userId,
      providerId,
      lastActivity: new Date().toISOString()
    };
  }

  private async getTeamContext(providerId: string): Promise<any> {
    // In real implementation, this would fetch team context
    return {
      providerId,
      integrationEnabled: true,
      permissions: ['read', 'write']
    };
  }

  private determineIfSyncRequired(eventType: string, entityMappings: any[]): boolean {
    // Determine if this webhook should trigger a data sync
    const syncTriggeringEvents = [
      'user_change',
      'team_join',
      'team_leave',
      'channel_created',
      'channel_deleted',
      'repository_created',
      'repository_deleted'
    ];

    return syncTriggeringEvents.some(trigger => eventType.includes(trigger));
  }

  private determinePriority(
    eventType: string,
    transformedData: any
  ): 'low' | 'normal' | 'high' | 'urgent' {
    // Determine processing priority based on event type and content
    if (eventType.includes('error') || eventType.includes('alert')) {
      return 'urgent';
    }

    if (eventType.includes('security') || eventType.includes('auth')) {
      return 'high';
    }

    if (eventType.includes('message') || eventType.includes('comment')) {
      return 'normal';
    }

    return 'low';
  }
}

/**
 * Store Webhook Data Activity
 * 
 * Stores processed webhook data in the appropriate storage systems
 * with proper indexing and relationship mapping.
 */
export class StoreWebhookDataActivity {
  @activity({
    name: 'StoreWebhookData',
    version: '1.0',
    description: 'Store processed webhook data in MindStream database'
  })
  async storeData(
    context: ActivityContext,
    input: {
      webhookId: string;
      providerId: string;
      eventType: string;
      transformedData: any;
      originalPayload: any;
      processedAt: Date;
    }
  ): Promise<ActivityResult<{
    storageId: string;
    triggerSync: boolean;
    publishEvent: boolean;
    affectedEntities: string[];
  }>> {
    const startTime = Date.now();
    
    try {
      console.log(`Storing webhook data: ${input.webhookId}`);

      await context.heartbeat({ step: 'preparing_storage', progress: 20 });

      // Step 1: Prepare data for storage
      const storageData = {
        webhookId: input.webhookId,
        providerId: input.providerId,
        eventType: input.eventType,
        transformedData: input.transformedData,
        originalPayload: input.originalPayload,
        processedAt: input.processedAt,
        storedAt: new Date()
      };

      await context.heartbeat({ step: 'storing_primary_data', progress: 40 });

      // Step 2: Store in primary database
      const storageId = await this.storeInPrimaryDatabase(storageData);

      await context.heartbeat({ step: 'updating_indexes', progress: 60 });

      // Step 3: Update search indexes
      await this.updateSearchIndexes(storageId, input.transformedData);

      await context.heartbeat({ step: 'creating_relationships', progress: 80 });

      // Step 4: Create entity relationships
      const affectedEntities = await this.createEntityRelationships(
        storageId,
        input.transformedData,
        input.providerId
      );

      await context.heartbeat({ step: 'completed', progress: 100 });

      const result = {
        storageId,
        triggerSync: this.shouldTriggerSync(input.eventType),
        publishEvent: this.shouldPublishEvent(input.eventType),
        affectedEntities
      };

      console.log(`Webhook data stored successfully: ${storageId}`);
      return createActivityResult(true, result, undefined, false, {
        processingTime: Date.now() - startTime,
        dataSize: JSON.stringify(storageData).length
      });

    } catch (error) {
      console.error(`Failed to store webhook data ${input.webhookId}:`, error);
      
      const providerError = extractProviderError(error, input.providerId);
      return createActivityResult(false, undefined, providerError.message, providerError.retryable);
    }
  }

  private async storeInPrimaryDatabase(data: any): Promise<string> {
    // In real implementation, this would store in SQLite/Firebase/TrailBase
    const storageId = `storage_${data.webhookId}_${Date.now()}`;
    
    console.log(`Storing webhook data with ID: ${storageId}`);
    await this.delay(100); // Simulate database write
    
    return storageId;
  }

  private async updateSearchIndexes(storageId: string, transformedData: any): Promise<void> {
    // In real implementation, this would update search indexes
    console.log(`Updating search indexes for storage ID: ${storageId}`);
    await this.delay(50);
  }

  private async createEntityRelationships(
    storageId: string,
    transformedData: any,
    providerId: string
  ): Promise<string[]> {
    // In real implementation, this would create relationships in the graph
    const affectedEntities: string[] = [];
    
    if (transformedData.userId) {
      affectedEntities.push(`user:${providerId}:${transformedData.userId}`);
    }
    
    if (transformedData.channelId) {
      affectedEntities.push(`channel:${providerId}:${transformedData.channelId}`);
    }
    
    console.log(`Created relationships for entities: ${affectedEntities.join(', ')}`);
    await this.delay(30);
    
    return affectedEntities;
  }

  private shouldTriggerSync(eventType: string): boolean {
    const syncTriggeringEvents = [
      'user_change',
      'team_join',
      'channel_created',
      'repository_created'
    ];
    
    return syncTriggeringEvents.some(trigger => eventType.includes(trigger));
  }

  private shouldPublishEvent(eventType: string): boolean {
    // Most webhook events should be published for real-time processing
    return !eventType.includes('test') && !eventType.includes('ping');
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Publish Webhook Event Activity
 * 
 * Publishes processed webhook events to EventBridge for downstream processing
 * and real-time notifications.
 */
export class PublishWebhookEventActivity {
  @activity({
    name: 'PublishWebhookEvent',
    version: '1.0',
    description: 'Publish webhook event to EventBridge for downstream processing'
  })
  async publishEvent(
    context: ActivityContext,
    input: {
      eventSource: string;
      eventType: string;
      eventData: any;
      metadata: Record<string, any>;
    }
  ): Promise<ActivityResult<{ eventId: string; published: boolean }>> {
    try {
      console.log(`Publishing webhook event: ${input.eventType}`);

      await context.heartbeat({ step: 'preparing_event', progress: 50 });

      // Step 1: Prepare event payload
      const eventPayload = {
        version: '1.0',
        source: input.eventSource,
        'detail-type': input.eventType,
        time: new Date().toISOString(),
        detail: {
          ...input.eventData,
          metadata: input.metadata
        }
      };

      await context.heartbeat({ step: 'publishing_to_eventbridge', progress: 100 });

      // Step 2: Publish to EventBridge (simulated)
      const eventId = await this.publishToEventBridge(eventPayload);

      console.log(`Event published successfully: ${eventId}`);
      return createActivityResult(true, { eventId, published: true });

    } catch (error) {
      console.error(`Failed to publish webhook event:`, error);
      return createActivityResult(false, undefined, error.message, true);
    }
  }

  private async publishToEventBridge(eventPayload: any): Promise<string> {
    // In real implementation, this would use AWS EventBridge SDK
    const eventId = `event_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    console.log(`Publishing event to EventBridge: ${eventId}`);
    await this.delay(100); // Simulate EventBridge publish
    
    return eventId;
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}