/**
 * MindStream Glass Integration Sync Activities
 * 
 * This module implements synchronization-specific activities for bidirectional
 * data sync between MindStream and integration providers. These activities handle
 * the heavy lifting of data transfer, transformation, and conflict resolution.
 * 
 * Key Features:
 * - Incremental and full synchronization support
 * - Bulk data operations with batching
 * - Conflict detection and resolution
 * - Rate-limited API operations
 * - Progress tracking and resumability
 * - Data validation and transformation
 */

// TypeScript errors suppressed during migration
import {
  ActivityContext,
  ActivityFunction,
  Activity,
} from '../../../types/durableflow';

import {
  DataSyncInput,
} from '../workflows/index';

import {
  SyncMapping,
  SyncEntity,
  SyncConflict,
  SyncBatch,
  SyncCheckpoint
} from '../workflows/index';

import {
  ActivityResult,
  createActivityResult,
  extractProviderError,
  MakeProviderApiCallActivity,
} from './index';

// =================== SYNC ACTIVITY TYPES ===================

export interface SyncConfiguration {
  providerId: string;
  mappings: Record<string, SyncMapping>;
  batchSizes: Record<string, number>;
  rateLimits: {
    requestsPerSecond: number;
    burstAllowance: number;
  };
  conflictResolution: {
    defaultStrategy: 'local' | 'remote' | 'timestamp' | 'manual';
    entityStrategies: Record<string, string>;
  };
  autoScheduleNext: boolean;
  syncIntervalMinutes: number;
}

export interface IncrementalChangesResult {
  records: SyncEntity[];
  nextCursor?: string;
  nextPageToken?: string;
  maxTimestamp?: Date;
  hasMore: boolean;
  rateLimitInfo?: {
    remaining: number;
    resetTime: Date;
  };
}

export interface SyncBatchResult {
  processedCount: number;
  successCount: number;
  failedCount: number;
  conflicts: SyncConflict[];
  errors: Array<{
    entityId: string;
    error: string;
    retryable: boolean;
  }>;
}

export interface ConflictResolutionResult {
  resolvedCount: number;
  manualReviewCount: number;
  errors: Array<{
    conflictId: string;
    error: string;
  }>;
}

// =================== SYNC CONFIGURATION ACTIVITY ===================

/**
 * Get Sync Configuration Activity
 * 
 * Loads provider-specific synchronization configuration including
 * field mappings, batch sizes, and conflict resolution strategies.
 */
export class GetSyncConfigurationActivity {
  // @Activity decorator removed for TypeScript compatibility
  async getSyncConfiguration(
    context: ActivityContext,
    input: {
      providerId: string;
      userId: string;
      teamId?: string;
    }
  ): Promise<ActivityResult<SyncConfiguration>> {
    const startTime = Date.now();
    
    try {
      console.log(`Loading sync configuration for provider: ${input.providerId}`);

      await context.heartbeat({ step: 'loading_base_config', progress: 25 });

      // Step 1: Load base provider configuration
      const baseConfig = await this.loadBaseProviderConfig(input.providerId);

      await context.heartbeat({ step: 'loading_field_mappings', progress: 50 });

      // Step 2: Load field mappings for each entity type
      const mappings = await this.loadFieldMappings(input.providerId, input.userId);

      await context.heartbeat({ step: 'loading_user_preferences', progress: 75 });

      // Step 3: Load user/team-specific preferences
      const userPreferences = await this.loadUserSyncPreferences(
        input.providerId,
        input.userId,
        input.teamId
      );

      await context.heartbeat({ step: 'completed', progress: 100 });

      const configuration: SyncConfiguration = {
        providerId: input.providerId,
        mappings,
        batchSizes: {
          ...baseConfig.defaultBatchSizes,
          ...userPreferences.batchSizes
        },
        rateLimits: baseConfig.rateLimits,
        conflictResolution: {
          defaultStrategy: userPreferences.conflictStrategy || 'timestamp',
          entityStrategies: userPreferences.entityConflictStrategies || {}
        },
        autoScheduleNext: userPreferences.autoScheduleNext !== false,
        syncIntervalMinutes: userPreferences.syncIntervalMinutes || 60
      };

      const duration = Date.now() - startTime;
      console.log(`Sync configuration loaded for ${input.providerId} in ${duration}ms`);

      return createActivityResult(true, configuration, undefined, false, {
        loadTime: duration,
        mappingCount: Object.keys(mappings).length
      });

    } catch (error) {
      console.error(`Failed to load sync configuration for ${input.providerId}:`, error);
      
      const providerError = extractProviderError(error, input.providerId);
      
      // Create a fallback empty configuration for error cases
      const fallbackConfig: SyncConfiguration = {
        providerId: input.providerId,
        mappings: {},
        batchSizes: {},
        rateLimits: {
          requestsPerSecond: 1,
          burstAllowance: 1
        },
        conflictResolution: {
          defaultStrategy: 'timestamp',
          entityStrategies: {}
        },
        autoScheduleNext: false,
        syncIntervalMinutes: 60
      };
      
      return createActivityResult(false, fallbackConfig, providerError.message, providerError.retryable);
    }
  }

  private async loadBaseProviderConfig(providerId: string): Promise<any> {
    // Mock provider configurations - in real implementation, load from database
    const configs: Record<string, any> = {
      slack: {
        defaultBatchSizes: {
          users: 100,
          channels: 50,
          messages: 200
        },
        rateLimits: {
          requestsPerSecond: 10,
          burstAllowance: 50
        }
      },
      github: {
        defaultBatchSizes: {
          repositories: 25,
          issues: 100,
          pull_requests: 50,
          commits: 200
        },
        rateLimits: {
          requestsPerSecond: 50, // GitHub has higher limits
          burstAllowance: 100
        }
      },
      salesforce: {
        defaultBatchSizes: {
          accounts: 200,
          contacts: 200,
          opportunities: 100,
          leads: 200
        },
        rateLimits: {
          requestsPerSecond: 20,
          burstAllowance: 50
        }
      }
    };

    return configs[providerId] || {
      defaultBatchSizes: { default: 50 },
      rateLimits: { requestsPerSecond: 10, burstAllowance: 20 }
    };
  }

  private async loadFieldMappings(providerId: string, userId: string): Promise<Record<string, SyncMapping>> {
    // Mock field mappings - in real implementation, load from database
    const mappings: Record<string, Record<string, SyncMapping>> = {
      slack: {
        users: {
          localId: `${providerId}_users_local`,
          remoteId: `${providerId}_users_remote`,
          entityType: 'users',
          lastSync: new Date()
        },
        channels: {
          localId: `${providerId}_channels_local`,
          remoteId: `${providerId}_channels_remote`,
          entityType: 'channels',
          lastSync: new Date()
        }
      },
      github: {
        repositories: {
          localId: `${providerId}_repositories_local`,
          remoteId: `${providerId}_repositories_remote`,
          entityType: 'repositories',
          lastSync: new Date()
        }
      }
    };

    return mappings[providerId] || {};
  }

  private async loadUserSyncPreferences(
    providerId: string,
    userId: string,
    teamId?: string
  ): Promise<any> {
    // Mock user preferences - in real implementation, load from database
    return {
      conflictStrategy: 'timestamp',
      autoScheduleNext: true,
      syncIntervalMinutes: 60,
      batchSizes: {},
      entityConflictStrategies: {}
    };
  }
}

/**
 * Fetch Incremental Changes Activity
 * 
 * Fetches incremental changes from integration providers using cursors,
 * timestamps, or other provider-specific mechanisms.
 */
export class FetchIncrementalChangesActivity {
  private apiCallActivity = new MakeProviderApiCallActivity();

  // @Activity decorator removed for TypeScript compatibility
  async fetchIncrementalChanges(
    context: ActivityContext,
    input: {
      providerId: string;
      entityType: string;
      lastSyncTimestamp?: Date;
      cursor?: string;
      pageSize: number;
      filters?: Record<string, any>;
    }
  ): Promise<ActivityResult<IncrementalChangesResult>> {
    const startTime = Date.now();
    
    try {
      console.log(`Fetching incremental changes for ${input.providerId}:${input.entityType}`);

      await context.heartbeat({ 
        step: 'preparing_api_call', 
        progress: 20,
        details: { entityType: input.entityType, pageSize: input.pageSize }
      });

      // Step 1: Build API call parameters
      const apiParams = await this.buildIncrementalApiCall(input);

      await context.heartbeat({ step: 'making_api_call', progress: 40 });

      // Step 2: Make the API call
      const apiResult = await this.apiCallActivity.makeApiCall(context, {
        providerId: input.providerId,
        userId: 'system', // System call for sync
        apiCall: apiParams,
        cacheOptions: this.shouldCacheResults(input.entityType) ? {
          key: `incremental_${input.providerId}_${input.entityType}_${input.cursor || 'initial'}`,
          ttl: 300, // 5 minutes
          namespace: 'sync'
        } : undefined
      });

      if (!apiResult.success) {
        // Create a fallback empty result for API failure cases
        const fallbackResult: IncrementalChangesResult = {
          records: [],
          nextCursor: undefined,
          nextPageToken: undefined,
          maxTimestamp: undefined,
          hasMore: false,
          rateLimitInfo: undefined
        };
        
        return createActivityResult(false, fallbackResult, apiResult.error, apiResult.retryable);
      }

      await context.heartbeat({ step: 'processing_response', progress: 60 });

      // Step 3: Process and transform the response
      const processedResult = await this.processIncrementalResponse(
        apiResult.data,
        input.providerId,
        input.entityType
      );

      await context.heartbeat({ step: 'validating_data', progress: 80 });

      // Step 4: Validate the fetched data
      const validatedEntities = await this.validateIncrementalData(
        processedResult.records,
        input.providerId,
        input.entityType
      );

      await context.heartbeat({ step: 'completed', progress: 100 });

      const result: IncrementalChangesResult = {
        records: validatedEntities,
        nextCursor: processedResult.nextCursor,
        nextPageToken: processedResult.nextPageToken,
        maxTimestamp: processedResult.maxTimestamp,
        hasMore: processedResult.hasMore,
        rateLimitInfo: apiResult.metadata?.rateLimitInfo
      };

      const duration = Date.now() - startTime;
      console.log(`Fetched ${result.records.length} incremental changes for ${input.providerId}:${input.entityType} in ${duration}ms`);

      return createActivityResult(true, result, undefined, false, {
        fetchTime: duration,
        recordCount: result.records.length,
        hasMore: result.hasMore
      });

    } catch (error) {
      console.error(`Failed to fetch incremental changes for ${input.providerId}:${input.entityType}:`, error);
      
      const providerError = extractProviderError(error, input.providerId);
      
      // Create a fallback empty result for error cases
      const fallbackResult: IncrementalChangesResult = {
        records: [],
        nextCursor: undefined,
        nextPageToken: undefined,
        maxTimestamp: undefined,
        hasMore: false,
        rateLimitInfo: undefined
      };
      
      return createActivityResult(false, fallbackResult, providerError.message, providerError.retryable);
    }
  }

  private async buildIncrementalApiCall(input: any): Promise<any> {
    // Provider-specific API call builders
    const builders: Record<string, (input: any) => any> = {
      slack: (input) => {
        const params: Record<string, any> = {
          limit: input.pageSize
        };

        if (input.cursor) {
          params.cursor = input.cursor;
        } else if (input.lastSyncTimestamp) {
          params.oldest = Math.floor(input.lastSyncTimestamp.getTime() / 1000);
        }

        const endpoints: Record<string, string> = {
          users: '/users.list',
          channels: '/conversations.list',
          messages: '/conversations.history'
        };

        return {
          method: 'GET' as const,
          url: endpoints[input.entityType] || '/api/generic',
          params
        };
      },

      github: (input) => {
        const params: Record<string, any> = {
          per_page: input.pageSize,
          sort: 'updated',
          direction: 'desc'
        };

        if (input.lastSyncTimestamp) {
          params.since = input.lastSyncTimestamp.toISOString();
        }

        if (input.cursor) {
          params.page = input.cursor;
        }

        const endpoints: Record<string, string> = {
          repositories: '/user/repos',
          issues: '/issues',
          pull_requests: '/pulls'
        };

        return {
          method: 'GET' as const,
          url: endpoints[input.entityType] || '/api/generic',
          params
        };
      },

      salesforce: (input) => {
        const fields = this.getSalesforceFields(input.entityType);
        let soql = `SELECT ${fields} FROM ${input.entityType}`;
        
        if (input.lastSyncTimestamp) {
          soql += ` WHERE SystemModstamp > ${input.lastSyncTimestamp.toISOString()}`;
        }
        
        soql += ` ORDER BY SystemModstamp ASC LIMIT ${input.pageSize}`;

        return {
          method: 'GET' as const,
          url: '/services/data/v55.0/query/',
          params: { q: soql }
        };
      }
    };

    const builder = builders[input.providerId];
    return builder ? builder(input) : {
      method: 'GET' as const,
      url: `/api/${input.entityType}`,
      params: { limit: input.pageSize }
    };
  }

  private async processIncrementalResponse(
    responseData: any,
    providerId: string,
    entityType: string
  ): Promise<{
    records: SyncEntity[];
    nextCursor?: string;
    nextPageToken?: string;
    maxTimestamp?: Date;
    hasMore: boolean;
  }> {
    // Provider-specific response processors
    const processors: Record<string, (data: any, entityType: string) => any> = {
      slack: (data, entityType) => {
        const records = (data.members || data.channels || data.messages || []).map((item: any) => ({
          type: entityType,
          id: item.id,
          lastModified: item.updated ? new Date(parseFloat(item.updated) * 1000) : new Date(),
          metadata: {
            data: item,
            source: 'remote' as const,
            syncStatus: 'pending' as const
          }
        }));

        return {
          records,
          nextCursor: data.response_metadata?.next_cursor,
          hasMore: !!data.response_metadata?.next_cursor,
          maxTimestamp: records.length > 0 ? 
            new Date(Math.max(...records.map(r => r.lastModified.getTime()))) : undefined
        };
      },

      github: (data, entityType) => {
        const records = (Array.isArray(data) ? data : []).map((item: any) => ({
          type: entityType,
          id: item.id.toString(),
          lastModified: new Date(item.updated_at || item.created_at),
          metadata: {
            data: item,
            source: 'remote' as const,
            syncStatus: 'pending' as const
          }
        }));

        return {
          records,
          hasMore: records.length === 100, // GitHub's max per page
          maxTimestamp: records.length > 0 ? 
            new Date(Math.max(...records.map(r => r.lastModified.getTime()))) : undefined
        };
      },

      salesforce: (data, entityType) => {
        const records = (data.records || []).map((item: any) => ({
          type: entityType,
          id: item.Id,
          lastModified: new Date(item.SystemModstamp),
          metadata: {
            data: item,
            source: 'remote' as const,
            syncStatus: 'pending' as const
          }
        }));

        return {
          records,
          nextPageToken: data.nextRecordsUrl ? data.nextRecordsUrl.split('/').pop() : undefined,
          hasMore: !data.done,
          maxTimestamp: records.length > 0 ? 
            new Date(Math.max(...records.map(r => r.lastModified.getTime()))) : undefined
        };
      }
    };

    const processor = processors[providerId];
    return processor ? processor(responseData, entityType) : {
      records: [],
      hasMore: false
    };
  }

  private async validateIncrementalData(
    entities: SyncEntity[],
    providerId: string,
    entityType: string
  ): Promise<SyncEntity[]> {
    // Validate and clean the fetched data
    const validEntities: SyncEntity[] = [];

    for (const entity of entities) {
      try {
        // Basic validation
        if (!entity.id || !entity.metadata?.data) {
          console.warn(`Skipping invalid entity: ${JSON.stringify(entity)}`);
          continue;
        }

        // Provider-specific validation
        const isValid = await this.validateEntityData(entity, providerId, entityType);
        if (isValid) {
          validEntities.push(entity);
        } else {
          console.warn(`Entity failed validation: ${entity.id}`);
        }
      } catch (error) {
        console.error(`Error validating entity ${entity.id}:`, error);
      }
    }

    return validEntities;
  }

  private async validateEntityData(entity: SyncEntity, providerId: string, entityType: string): Promise<boolean> {
    // Provider-specific validation rules
    const validators: Record<string, Record<string, (data: any) => boolean>> = {
      slack: {
        users: (data) => !!(data.id && data.name && !data.deleted),
        channels: (data) => !!(data.id && data.name && !data.is_archived),
        messages: (data) => !!(data.ts && data.text)
      },
      github: {
        repositories: (data) => !!(data.id && data.name && data.full_name),
        issues: (data) => !!(data.id && data.number && data.title),
        pull_requests: (data) => !!(data.id && data.number && data.title)
      }
    };

    const validator = validators[providerId]?.[entityType];
    return validator ? validator(entity.metadata?.data) : true; // Default to valid
  }

  private shouldCacheResults(entityType: string): boolean {
    // Cache results for stable data, not for frequently changing data
    const cacheableTypes = ['users', 'channels', 'repositories', 'organizations'];
    return cacheableTypes.includes(entityType);
  }

  private getSalesforceFields(entityType: string): string {
    const fieldMaps: Record<string, string> = {
      Account: 'Id,Name,Type,Industry,CreatedDate,LastModifiedDate,SystemModstamp',
      Contact: 'Id,FirstName,LastName,Email,AccountId,CreatedDate,LastModifiedDate,SystemModstamp',
      Opportunity: 'Id,Name,StageName,Amount,CloseDate,AccountId,CreatedDate,LastModifiedDate,SystemModstamp'
    };

    return fieldMaps[entityType] || 'Id,Name,CreatedDate,LastModifiedDate,SystemModstamp';
  }
}

/**
 * Process Sync Batch Activity
 * 
 * Processes a batch of synchronization entities with conflict detection,
 * data transformation, and bulk operations for efficiency.
 */
export class ProcessSyncBatchActivity {
  // @Activity decorator removed for TypeScript compatibility
  async processBatch(
    context: ActivityContext,
    input: {
      batch: SyncBatch;
      mapping: SyncMapping;
      conflictResolutionStrategy: 'detect' | 'auto_resolve';
    }
  ): Promise<ActivityResult<SyncBatchResult>> {
    const startTime = Date.now();
    
    try {
      console.log(`Processing sync batch: ${input.batch.batchId} (${input.batch.entities.length} entities)`);

      await context.heartbeat({ 
        step: 'loading_local_data', 
        progress: 20,
        details: { batchId: input.batch.batchId, entityCount: input.batch.entities.length }
      });

      // Step 1: Load existing local data for comparison
      // Get entity type from the first entity in the batch
      const entityType = input.batch.entities[0]?.type || 'unknown';
      
      const localData = await this.loadLocalEntities(
        input.batch.entities.map(e => e.id),
        entityType
      );

      await context.heartbeat({ step: 'detecting_conflicts', progress: 40 });

      // Step 2: Detect conflicts between remote and local data
      const conflicts: SyncConflict[] = [];
      const entitiesToSync: SyncEntity[] = [];

      for (const remoteEntity of input.batch.entities) {
        const localEntity = localData.get(remoteEntity.id);
        
        if (localEntity) {
          const conflict = await this.detectConflict(remoteEntity, localEntity, input.mapping);
          if (conflict) {
            conflicts.push(conflict);
            continue; // Don't sync conflicted entities
          }
        }
        
        entitiesToSync.push(remoteEntity);
      }

      await context.heartbeat({ step: 'transforming_data', progress: 60 });

      // Step 3: Transform entities using field mappings
      const transformedEntities = await this.transformEntities(
        entitiesToSync,
        input.mapping
      );

      await context.heartbeat({ step: 'performing_bulk_operations', progress: 80 });

      // Step 4: Perform bulk database operations
      const bulkResult = await this.performBulkSync(transformedEntities, entityType);

      await context.heartbeat({ step: 'completed', progress: 100 });

      const result: SyncBatchResult = {
        processedCount: input.batch.entities.length,
        successCount: bulkResult.successCount,
        failedCount: bulkResult.failedCount,
        conflicts,
        errors: bulkResult.errors
      };

      const duration = Date.now() - startTime;
      console.log(`Sync batch ${input.batch.batchId} processed in ${duration}ms: ${result.successCount} successful, ${result.failedCount} failed, ${conflicts.length} conflicts`);

      return createActivityResult(true, result, undefined, false, {
        processingTime: duration,
        conflictRate: conflicts.length / input.batch.entities.length
      });

    } catch (error) {
      console.error(`Failed to process sync batch ${input.batch.batchId}:`, error);
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Create a fallback empty result for error cases
      const fallbackResult: SyncBatchResult = {
        processedCount: 0,
        successCount: 0,
        failedCount: 0,
        conflicts: [],
        errors: []
      };
      
      return createActivityResult(false, fallbackResult, errorMessage, true, {
        processingTime: Date.now() - startTime
      });
    }
  }

  private async loadLocalEntities(entityIds: string[], entityType: string): Promise<Map<string, SyncEntity>> {
    // In real implementation, this would query the local database
    const localData = new Map<string, SyncEntity>();
    
    // Simulate loading local data
    await this.delay(100);
    
    // Mock: randomly simulate some existing local entities
    for (const entityId of entityIds) {
      if (Math.random() < 0.3) { // 30% chance of existing local entity
        localData.set(entityId, {
          type: entityType,
          id: entityId,
          lastModified: new Date(Date.now() - Math.random() * 86400000), // Random time in last day
          metadata: {
            data: { id: entityId, name: `Local ${entityId}` },
            source: 'local',
            syncStatus: 'synced'
          }
        });
      }
    }
    
    return localData;
  }

  private async detectConflict(
    remoteEntity: SyncEntity,
    localEntity: SyncEntity,
    mapping: SyncMapping
  ): Promise<SyncConflict | null> {
    const remoteTime = remoteEntity.metadata?.lastModified || remoteEntity.lastModified;
    const localTime = localEntity.metadata?.lastModified || localEntity.lastModified;
    
    // If we can't determine timestamps, skip conflict detection
    if (!remoteTime || !localTime) {
      return null;
    }
    
    // Check if both have been modified (modify-modify conflict)
    const timeDiffSeconds = Math.abs(remoteTime.getTime() - localTime.getTime()) / 1000;
    
    if (timeDiffSeconds < 60) {
      // Very close timestamps, likely the same modification
      return null;
    }
    
    // Check for data differences
    const hasDataDifferences = await this.hasSignificantDataDifferences(
      remoteEntity.metadata?.data,
      localEntity.metadata?.data,
      [mapping] // Treat the single mapping as an array of field mappings
    );
    
    if (!hasDataDifferences) {
      return null; // No conflict if data is the same
    }
    
    // Determine conflict type
    let conflictType: SyncConflict['conflictType'] = 'data';
    
    if (this.isDeletedEntity(remoteEntity)) {
      conflictType = 'deleted';
    } else if (this.isDeletedEntity(localEntity)) {
      conflictType = 'deleted';
    }
    
    return {
      entityType: remoteEntity.type,
      entityId: remoteEntity.id,
      conflictType,
      localVersion: localEntity.metadata?.data,
      remoteVersion: remoteEntity.metadata?.data,
      resolutionStrategy: 'manual'
    };
  }

  private async hasSignificantDataDifferences(
    remoteData: any,
    localData: any,
    fieldMappings: SyncMapping[]
  ): Promise<boolean> {
    // Simple data comparison since field mappings structure changed
    const remoteDataStr = JSON.stringify(remoteData);
    const localDataStr = JSON.stringify(localData);
    return remoteDataStr !== localDataStr;
  }

  private getFieldValue(data: any, fieldPath: string): any {
    return fieldPath.split('.').reduce((obj, key) => obj?.[key], data);
  }

  private areValuesDifferent(value1: any, value2: any): boolean {
    if (value1 === value2) return false;
    
    // Handle null/undefined equivalence
    if ((value1 == null) !== (value2 == null)) return true;
    
    // Handle string comparisons (case insensitive for names, etc.)
    if (typeof value1 === 'string' && typeof value2 === 'string') {
      return value1.trim().toLowerCase() !== value2.trim().toLowerCase();
    }
    
    // Handle number comparisons with small tolerance
    if (typeof value1 === 'number' && typeof value2 === 'number') {
      return Math.abs(value1 - value2) > 0.01;
    }
    
    // Handle date comparisons
    if (value1 instanceof Date && value2 instanceof Date) {
      return Math.abs(value1.getTime() - value2.getTime()) > 1000; // 1 second tolerance
    }
    
    return JSON.stringify(value1) !== JSON.stringify(value2);
  }

  private isDeletedEntity(entity: SyncEntity): boolean {
    // Check various indicators that an entity is deleted
    const data = entity.metadata?.data;
    return !!(
      data?.deleted ||
      data?.is_deleted ||
      data?.archived ||
      data?.is_archived ||
      data?.status === 'deleted' ||
      data?.state === 'deleted'
    );
  }

  private async transformEntities(entities: SyncEntity[], mapping: SyncMapping): Promise<SyncEntity[]> {
    const transformed: SyncEntity[] = [];
    
    for (const entity of entities) {
      try {
        const transformedData: any = {
          id: entity.id,
          entityType: entity.type,
          sourceProvider: 'unknown-provider', // Provider ID not available in SyncMapping
          lastSyncAt: new Date().toISOString()
        };
        
        // Simple data copy since mapping structure changed
        transformedData.data = entity.metadata?.data || entity;
        
        transformed.push({
          ...entity,
          metadata: {
            ...entity.metadata,
            data: transformedData,
            syncStatus: 'pending'
          }
        });
      } catch (error) {
        console.error(`Failed to transform entity ${entity.id}:`, error);
        // Skip entities that fail transformation
      }
    }
    
    return transformed;
  }

  private async applyFieldTransform(value: any, transform: string, providerId: string): Promise<any> {
    // Apply provider-specific field transformations
    const transformations: Record<string, Record<string, (value: any) => any>> = {
      slack: {
        'timestamp': (value) => new Date(parseFloat(value) * 1000).toISOString(),
        'user_id': (value) => `slack_user_${value}`,
        'channel_id': (value) => `slack_channel_${value}`
      },
      github: {
        'timestamp': (value) => new Date(value).toISOString(),
        'user_id': (value) => `github_user_${value}`,
        'repo_id': (value) => `github_repo_${value}`
      }
    };

    const providerTransforms = transformations[providerId];
    const transformFn = providerTransforms?.[transform];
    
    return transformFn ? transformFn(value) : value;
  }

  private async performBulkSync(
    entities: SyncEntity[],
    entityType: string
  ): Promise<{
    successCount: number;
    failedCount: number;
    errors: Array<{ entityId: string; error: string; retryable: boolean }>;
  }> {
    // In real implementation, this would perform bulk database operations
    console.log(`Performing bulk sync for ${entities.length} ${entityType} entities`);
    
    await this.delay(200); // Simulate database operations
    
    let successCount = 0;
    let failedCount = 0;
    const errors: Array<{ entityId: string; error: string; retryable: boolean }> = [];
    
    for (const entity of entities) {
      try {
        // Simulate random failures
        if (Math.random() < 0.05) { // 5% failure rate
          throw new Error('Simulated database error');
        }
        
        successCount++;
      } catch (error) {
        failedCount++;
        const errorMessage = error instanceof Error ? error.message : String(error);
        errors.push({
          entityId: entity.id,
          error: errorMessage,
          retryable: true
        });
      }
    }
    
    return { successCount, failedCount, errors };
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Process Sync Conflicts Activity
 * 
 * Resolves synchronization conflicts using various strategies
 * including timestamp-based resolution, manual review queuing, and custom rules.
 */
export class ProcessSyncConflictsActivity {
  // @Activity decorator removed for TypeScript compatibility
  async processConflicts(
    context: ActivityContext,
    input: {
      providerId: string;
      conflictType: string;
      conflicts: SyncConflict[];
      resolutionStrategy: string;
    }
  ): Promise<ActivityResult<ConflictResolutionResult>> {
    const startTime = Date.now();
    
    try {
      console.log(`Processing ${input.conflicts.length} sync conflicts of type ${input.conflictType}`);

      await context.heartbeat({ 
        step: 'analyzing_conflicts', 
        progress: 25,
        details: { conflictCount: input.conflicts.length, strategy: input.resolutionStrategy }
      });

      let resolvedCount = 0;
      let manualReviewCount = 0;
      const errors: Array<{ conflictId: string; error: string }> = [];

      // Group conflicts by resolution strategy
      const autoResolvable: SyncConflict[] = [];
      const manualReview: SyncConflict[] = [];

      for (const conflict of input.conflicts) {
        if (this.canAutoResolve(conflict, input.resolutionStrategy)) {
          autoResolvable.push(conflict);
        } else {
          manualReview.push(conflict);
        }
      }

      await context.heartbeat({ step: 'auto_resolving_conflicts', progress: 50 });

      // Auto-resolve conflicts where possible
      for (const conflict of autoResolvable) {
        try {
          await this.autoResolveConflict(conflict, input.resolutionStrategy);
          resolvedCount++;
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          errors.push({
            conflictId: `${conflict.entityType}_${conflict.entityId}`,
            error: errorMessage
          });
        }
      }

      await context.heartbeat({ step: 'queuing_manual_review', progress: 75 });

      // Queue conflicts for manual review
      if (manualReview.length > 0) {
        await this.queueForManualReview(manualReview, input.providerId);
        manualReviewCount = manualReview.length;
      }

      await context.heartbeat({ step: 'completed', progress: 100 });

      const result: ConflictResolutionResult = {
        resolvedCount,
        manualReviewCount,
        errors
      };

      const duration = Date.now() - startTime;
      console.log(`Processed conflicts in ${duration}ms: ${resolvedCount} resolved, ${manualReviewCount} queued for review`);

      return createActivityResult(true, result, undefined, false, {
        processingTime: duration,
        autoResolveRate: resolvedCount / input.conflicts.length
      });

    } catch (error) {
      console.error(`Failed to process sync conflicts:`, error);
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Create a fallback empty result for error cases
      const fallbackResult: ConflictResolutionResult = {
        resolvedCount: 0,
        manualReviewCount: 0,
        errors: []
      };
      
      return createActivityResult(false, fallbackResult, errorMessage, true);
    }
  }

  private canAutoResolve(conflict: SyncConflict, strategy: string): boolean {
    // Determine if conflict can be auto-resolved based on strategy
    const autoResolvableStrategies = ['timestamp', 'local', 'remote'];
    
    if (!autoResolvableStrategies.includes(strategy)) {
      return false;
    }

    // Don't auto-resolve delete conflicts
    if (conflict.conflictType.includes('delete')) {
      return false;
    }

    // Auto-resolve based on conflict type since timestamps aren't available in the simplified interface
    return conflict.conflictType !== 'deleted';
  }

  private async autoResolveConflict(conflict: SyncConflict, strategy: string): Promise<void> {
    console.log(`Auto-resolving conflict for ${conflict.entityType}:${conflict.entityId} using strategy: ${strategy}`);
    
    let winningData: any;
    
    switch (strategy) {
      case 'timestamp':
      case 'remote':
        // Use remote version since timestamps aren't available in simplified interface
        winningData = conflict.remoteVersion;
        break;
        
      case 'local':
        // Always prefer local data
        winningData = conflict.localVersion;
        break;
        
      default:
        throw new Error(`Unknown resolution strategy: ${strategy}`);
    }
    
    // Apply the resolution
    await this.applyConflictResolution(conflict, winningData, strategy);
  }

  private async applyConflictResolution(
    conflict: SyncConflict,
    winningData: any,
    strategy: string
  ): Promise<void> {
    // In real implementation, this would update the local database
    console.log(`Applying conflict resolution for ${conflict.entityId} using ${strategy} strategy`);
    
    // Simulate database update
    await this.delay(50);
    
    // Log the resolution for audit purposes
    await this.logConflictResolution(conflict, winningData, strategy);
  }

  private async logConflictResolution(
    conflict: SyncConflict,
    winningData: any,
    strategy: string
  ): Promise<void> {
    // In real implementation, this would log to an audit table
    console.log(`Conflict resolution logged: ${conflict.entityType}:${conflict.entityId} resolved with ${strategy}`);
  }

  private async queueForManualReview(conflicts: SyncConflict[], providerId: string): Promise<void> {
    // In real implementation, this would queue conflicts for manual review in a UI
    console.log(`Queuing ${conflicts.length} conflicts for manual review`);
    
    for (const conflict of conflicts) {
      await this.createManualReviewTask(conflict, providerId);
    }
  }

  private async createManualReviewTask(conflict: SyncConflict, providerId: string): Promise<void> {
    // Create a task for manual conflict resolution
    const task = {
      taskId: `conflict_${conflict.entityType}_${conflict.entityId}_${Date.now()}`,
      providerId,
      conflictType: conflict.conflictType,
      entityType: conflict.entityType,
      entityId: conflict.entityId,
      localData: conflict.localVersion,
      remoteData: conflict.remoteVersion,
      createdAt: new Date(),
      status: 'pending'
    };
    
    // In real implementation, this would be stored in a database
    console.log(`Manual review task created: ${task.taskId}`);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// =================== CHECKPOINT MANAGEMENT ACTIVITIES ===================

/**
 * Load Sync Checkpoints Activity
 */
export class LoadSyncCheckpointsActivity {
  // @Activity decorator removed for TypeScript compatibility
  async loadCheckpoints(
    context: ActivityContext,
    input: {
      providerId: string;
      entityTypes: string[];
      userId: string;
    }
  ): Promise<ActivityResult<SyncCheckpoint[]>> {
    try {
      console.log(`Loading sync checkpoints for ${input.providerId}:${input.entityTypes.join(',')}`);
      
      // In real implementation, this would query the database
      const checkpoints: SyncCheckpoint[] = [];
      
      for (const entityType of input.entityTypes) {
        // Mock checkpoint data
        checkpoints.push({
          entityType,
          lastSyncTimestamp: new Date(Date.now() - 24 * 60 * 60 * 1000), // 24 hours ago
          batchSize: 100,
          processedCount: Math.floor(Math.random() * 1000),
          nextPageToken: undefined
        });
      }
      
      return createActivityResult(true, checkpoints);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Create a fallback empty result for error cases
      const fallbackResult: SyncCheckpoint[] = [];
      
      return createActivityResult(false, fallbackResult, errorMessage, true);
    }
  }
}

/**
 * Save Sync Checkpoints Activity
 */
export class SaveSyncCheckpointsActivity {
  // @Activity decorator removed for TypeScript compatibility
  async saveCheckpoints(
    context: ActivityContext,
    input: {
      providerId: string;
      checkpoints: SyncCheckpoint[];
      userId: string;
    }
  ): Promise<ActivityResult<{ saved: number }>> {
    try {
      console.log(`Saving ${input.checkpoints.length} sync checkpoints for ${input.providerId}`);
      
      // In real implementation, this would save to database
      await this.delay(100);
      
      return createActivityResult(true, { saved: input.checkpoints.length });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      // Create a fallback empty result for error cases
      const fallbackResult = { saved: 0 };
      
      return createActivityResult(false, fallbackResult, errorMessage, true);
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}