/**
 * MindStream Glass Data Synchronization Workflow
 * 
 * This workflow handles bidirectional data synchronization between MindStream
 * and 50+ integration providers with incremental sync, conflict resolution,
 * and comprehensive error handling.
 * 
 * Key Features:
 * - Full and incremental synchronization modes
 * - Bidirectional conflict resolution
 * - Rate-limited API calls with backoff
 * - Progress tracking and resumability
 * - Data transformation and validation
 * - Bulk operations for high-volume data
 */

import {
  WorkflowContext,
  WorkflowFunction,
  ActivityOptions,
  DurationUtils,
  workflow,
  signal,
  query,
} from '@durableflow/sdk';

import {
  DataSyncInput,
  DataSyncOutput,
  IntegrationProvider,
  SYNC_RETRY_POLICY,
  SYNC_TIMEOUT_CONFIG,
  API_CALL_RETRY_POLICY,
  createIntegrationActivityOptions,
  generateWorkflowId,
  SyncProgress,
} from './index';

// =================== DATA SYNC TYPES ===================

export interface SyncEntity {
  entityType: string;
  entityId: string;
  data: any;
  lastModified: Date;
  version?: string;
  hash?: string;
  source: 'local' | 'remote';
  syncStatus: 'pending' | 'synced' | 'conflict' | 'failed';
}

export interface SyncBatch {
  batchId: string;
  entities: SyncEntity[];
  entityType: string;
  direction: 'push' | 'pull' | 'bidirectional';
  batchSize: number;
  retryCount: number;
}

export interface SyncConflict {
  entityType: string;
  entityId: string;
  conflictType: 'modify_modify' | 'modify_delete' | 'delete_modify';
  localData: any;
  remoteData: any;
  localTimestamp: Date;
  remoteTimestamp: Date;
  resolution?: 'local' | 'remote' | 'merge' | 'manual';
}

export interface SyncMapping {
  providerId: string;
  entityType: string;
  fieldMappings: Array<{
    localField: string;
    remoteField: string;
    transform?: string;
    required?: boolean;
    defaultValue?: any;
  }>;
  identifierField: string;
  timestampField: string;
}

export interface SyncCheckpoint {
  providerId: string;
  entityType: string;
  lastSyncTimestamp: Date;
  lastSyncCursor?: string;
  recordsProcessed: number;
  nextPageToken?: string;
  status: 'active' | 'completed' | 'failed' | 'paused';
}

export interface SyncStatistics {
  totalRecords: number;
  processedRecords: number;
  successfulRecords: number;
  failedRecords: number;
  conflictRecords: number;
  skippedRecords: number;
  bytesProcessed: number;
  startTime: Date;
  endTime?: Date;
  estimatedCompletion?: Date;
  throughputPerSecond: number;
}

// =================== INCREMENTAL SYNC WORKFLOW ===================

/**
 * Incremental Data Synchronization Workflow
 * 
 * Synchronizes only changes since the last sync, optimized for regular intervals.
 * Supports cursor-based and timestamp-based incremental sync patterns.
 */
export class IncrementalDataSyncWorkflow {
  private syncProgress: SyncProgress = {
    totalRecords: 0,
    processedRecords: 0,
    currentBatch: 0,
    estimatedCompletion: new Date(),
    currentEntity: ''
  };

  private syncStatistics: SyncStatistics = {
    totalRecords: 0,
    processedRecords: 0,
    successfulRecords: 0,
    failedRecords: 0,
    conflictRecords: 0,
    skippedRecords: 0,
    bytesProcessed: 0,
    startTime: new Date(),
    throughputPerSecond: 0
  };

  private conflicts: SyncConflict[] = [];
  private checkpoints: Map<string, SyncCheckpoint> = new Map();

  @workflow({
    name: 'IncrementalDataSyncWorkflow',
    version: '1.0',
    description: 'Incremental synchronization workflow with conflict resolution and progress tracking'
  })
  async performIncrementalSync(
    context: WorkflowContext,
    input: DataSyncInput
  ): Promise<DataSyncOutput> {
    this.syncStatistics.startTime = context.now();
    console.log(`Starting incremental sync for provider ${input.providerId}, entities: ${input.entityTypes.join(', ')}`);

    // Set up signal handlers for dynamic control
    context.setSignalHandler('pauseSync', this.handlePauseSync.bind(this));
    context.setSignalHandler('resumeSync', this.handleResumeSync.bind(this));
    context.setSignalHandler('resolveConflict', this.handleResolveConflict.bind(this));

    // Set up query handlers for monitoring
    context.setQueryHandler('getSyncProgress', () => this.syncProgress);
    context.setQueryHandler('getSyncStatistics', () => this.syncStatistics);
    context.setQueryHandler('getConflicts', () => this.conflicts);
    context.setQueryHandler('getCheckpoints', () => Array.from(this.checkpoints.values()));

    try {
      // Step 1: Get sync configuration and mappings
      const syncConfig = await context.scheduleActivity(
        'GetSyncConfiguration',
        {
          providerId: input.providerId,
          userId: input.userId,
          teamId: input.teamId
        },
        createIntegrationActivityOptions('api')
      );

      // Step 2: Load existing checkpoints
      const existingCheckpoints = await context.scheduleActivity<SyncCheckpoint[]>(
        'LoadSyncCheckpoints',
        {
          providerId: input.providerId,
          entityTypes: input.entityTypes,
          userId: input.userId
        },
        createIntegrationActivityOptions('api')
      );

      existingCheckpoints.forEach(checkpoint => {
        this.checkpoints.set(checkpoint.entityType, checkpoint);
      });

      // Step 3: Sync each entity type
      const syncResults: Array<{
        entityType: string;
        recordsProcessed: number;
        conflicts: SyncConflict[];
        checkpoint: SyncCheckpoint;
      }> = [];

      for (const entityType of input.entityTypes) {
        this.syncProgress.currentEntity = entityType;
        console.log(`Syncing entity type: ${entityType}`);

        try {
          const entityResult = await this.syncEntityType(
            context,
            input,
            entityType,
            syncConfig
          );

          syncResults.push(entityResult);
          
          // Update statistics
          this.syncStatistics.processedRecords += entityResult.recordsProcessed;
          this.syncStatistics.successfulRecords += entityResult.recordsProcessed - entityResult.conflicts.length;
          this.syncStatistics.conflictRecords += entityResult.conflicts.length;
          this.conflicts.push(...entityResult.conflicts);

        } catch (error) {
          console.error(`Failed to sync entity type ${entityType}:`, error);
          this.syncStatistics.failedRecords += 1;
          
          // Continue with other entity types even if one fails
          continue;
        }
      }

      // Step 4: Handle conflicts if any
      if (this.conflicts.length > 0) {
        await this.processConflicts(context, input.providerId);
      }

      // Step 5: Update final statistics and checkpoints
      this.syncStatistics.endTime = context.now();
      this.syncStatistics.throughputPerSecond = this.calculateThroughput();

      await context.scheduleActivity(
        'SaveSyncCheckpoints',
        {
          providerId: input.providerId,
          checkpoints: Array.from(this.checkpoints.values()),
          userId: input.userId
        },
        createIntegrationActivityOptions('api')
      );

      // Step 6: Schedule next incremental sync if configured
      if (syncConfig.autoScheduleNext) {
        await context.scheduleActivity(
          'ScheduleNextIncrementalSync',
          {
            providerId: input.providerId,
            nextSyncAt: new Date(Date.now() + syncConfig.syncIntervalMinutes * 60 * 1000),
            userId: input.userId,
            teamId: input.teamId
          },
          createIntegrationActivityOptions('api')
        );
      }

      const totalDurationMs = context.now().getTime() - this.syncStatistics.startTime.getTime();

      console.log(`Incremental sync completed for provider ${input.providerId}: ${this.syncStatistics.successfulRecords} successful, ${this.syncStatistics.conflictRecords} conflicts, ${this.syncStatistics.failedRecords} failed`);

      return {
        providerId: input.providerId,
        syncId: generateWorkflowId('incremental-sync', input.providerId, input.userId),
        status: this.syncStatistics.failedRecords > 0 ? 'partial' : 'completed',
        recordsProcessed: this.syncStatistics.processedRecords,
        recordsSuccessful: this.syncStatistics.successfulRecords,
        recordsFailed: this.syncStatistics.failedRecords,
        errorDetails: this.conflicts.length > 0 ? [{
          type: 'conflicts',
          count: this.conflicts.length,
          details: this.conflicts
        }] : undefined,
        durationMs: totalDurationMs
      };

    } catch (error) {
      console.error(`Incremental sync failed for provider ${input.providerId}:`, error);
      this.syncStatistics.endTime = context.now();
      
      return {
        providerId: input.providerId,
        syncId: generateWorkflowId('incremental-sync', input.providerId, input.userId),
        status: 'failed',
        recordsProcessed: this.syncStatistics.processedRecords,
        recordsSuccessful: this.syncStatistics.successfulRecords,
        recordsFailed: this.syncStatistics.processedRecords - this.syncStatistics.successfulRecords,
        errorDetails: [{ type: 'workflow_error', message: error.message }],
        durationMs: context.now().getTime() - this.syncStatistics.startTime.getTime()
      };
    }
  }

  private async syncEntityType(
    context: WorkflowContext,
    input: DataSyncInput,
    entityType: string,
    syncConfig: any
  ): Promise<{
    entityType: string;
    recordsProcessed: number;
    conflicts: SyncConflict[];
    checkpoint: SyncCheckpoint;
  }> {
    const checkpoint = this.checkpoints.get(entityType) || {
      providerId: input.providerId,
      entityType,
      lastSyncTimestamp: input.lastSyncTimestamp || new Date(0),
      recordsProcessed: 0,
      status: 'active' as const
    };

    let hasMoreData = true;
    let recordsProcessed = 0;
    const entityConflicts: SyncConflict[] = [];

    while (hasMoreData) {
      // Fetch incremental changes from provider
      const changesResult = await context.scheduleActivity(
        'FetchIncrementalChanges',
        {
          providerId: input.providerId,
          entityType,
          lastSyncTimestamp: checkpoint.lastSyncTimestamp,
          cursor: checkpoint.lastSyncCursor,
          pageSize: input.batchSize || 100,
          filters: input.filters
        },
        createIntegrationActivityOptions('sync')
      );

      if (changesResult.records.length === 0) {
        hasMoreData = false;
        continue;
      }

      // Process batch of changes
      const batchResult = await this.processSyncBatch(
        context,
        {
          batchId: `${entityType}-${Date.now()}`,
          entities: changesResult.records,
          entityType,
          direction: 'bidirectional',
          batchSize: changesResult.records.length,
          retryCount: 0
        },
        syncConfig.mappings[entityType]
      );

      recordsProcessed += batchResult.processedCount;
      entityConflicts.push(...batchResult.conflicts);

      // Update checkpoint
      checkpoint.lastSyncTimestamp = changesResult.maxTimestamp || checkpoint.lastSyncTimestamp;
      checkpoint.lastSyncCursor = changesResult.nextCursor;
      checkpoint.recordsProcessed += batchResult.processedCount;
      checkpoint.nextPageToken = changesResult.nextPageToken;

      // Check if there's more data
      hasMoreData = !!changesResult.nextPageToken;

      // Update progress
      this.syncProgress.processedRecords += batchResult.processedCount;
      this.syncProgress.currentBatch++;

      // Small delay to avoid overwhelming the provider API
      await context.startTimer(DurationUtils.fromMilliseconds(500));
    }

    checkpoint.status = 'completed';
    this.checkpoints.set(entityType, checkpoint);

    return {
      entityType,
      recordsProcessed,
      conflicts: entityConflicts,
      checkpoint
    };
  }

  private async processSyncBatch(
    context: WorkflowContext,
    batch: SyncBatch,
    mapping: SyncMapping
  ): Promise<{
    processedCount: number;
    conflicts: SyncConflict[];
  }> {
    console.log(`Processing sync batch: ${batch.batchId} with ${batch.entities.length} entities`);

    const batchResult = await context.scheduleActivity(
      'ProcessSyncBatch',
      {
        batch,
        mapping,
        conflictResolutionStrategy: 'detect' // Don't auto-resolve, just detect
      },
      createIntegrationActivityOptions('sync')
    );

    return {
      processedCount: batchResult.processedCount,
      conflicts: batchResult.conflicts
    };
  }

  private async processConflicts(context: WorkflowContext, providerId: string): Promise<void> {
    console.log(`Processing ${this.conflicts.length} sync conflicts`);

    // Group conflicts by type for batch processing
    const conflictGroups = this.groupConflictsByType(this.conflicts);

    for (const [conflictType, conflicts] of conflictGroups) {
      await context.scheduleActivity(
        'ProcessSyncConflicts',
        {
          providerId,
          conflictType,
          conflicts,
          resolutionStrategy: this.getConflictResolutionStrategy(conflictType)
        },
        createIntegrationActivityOptions('api')
      );
    }
  }

  private groupConflictsByType(conflicts: SyncConflict[]): Map<string, SyncConflict[]> {
    const groups = new Map<string, SyncConflict[]>();
    
    conflicts.forEach(conflict => {
      const existing = groups.get(conflict.conflictType) || [];
      existing.push(conflict);
      groups.set(conflict.conflictType, existing);
    });
    
    return groups;
  }

  private getConflictResolutionStrategy(conflictType: string): string {
    const strategies: Record<string, string> = {
      'modify_modify': 'timestamp', // Use most recent modification
      'modify_delete': 'preserve',  // Preserve the modification
      'delete_modify': 'preserve'   // Preserve the modification
    };

    return strategies[conflictType] || 'manual';
  }

  private calculateThroughput(): number {
    const durationSeconds = this.syncStatistics.endTime 
      ? (this.syncStatistics.endTime.getTime() - this.syncStatistics.startTime.getTime()) / 1000
      : 0;
    
    return durationSeconds > 0 ? this.syncStatistics.processedRecords / durationSeconds : 0;
  }

  // Signal handlers
  @signal('pauseSync')
  async handlePauseSync(): Promise<void> {
    console.log('Sync paused by signal');
    // Implementation would pause the sync process
  }

  @signal('resumeSync')
  async handleResumeSync(): Promise<void> {
    console.log('Sync resumed by signal');
    // Implementation would resume the sync process
  }

  @signal('resolveConflict')
  async handleResolveConflict(input: { 
    entityType: string; 
    entityId: string; 
    resolution: 'local' | 'remote' | 'merge' 
  }): Promise<void> {
    console.log(`Manual conflict resolution: ${input.entityType}:${input.entityId} -> ${input.resolution}`);
    
    // Find and update the conflict
    const conflict = this.conflicts.find(
      c => c.entityType === input.entityType && c.entityId === input.entityId
    );
    
    if (conflict) {
      conflict.resolution = input.resolution;
    }
  }
}

// =================== FULL DATA SYNC WORKFLOW ===================

/**
 * Full Data Synchronization Workflow
 * 
 * Performs complete data synchronization, typically used for initial setup
 * or when incremental sync has been interrupted for an extended period.
 */
export class FullDataSyncWorkflow {
  private syncProgress: SyncProgress = {
    totalRecords: 0,
    processedRecords: 0,
    currentBatch: 0,
    estimatedCompletion: new Date(),
    currentEntity: ''
  };

  private syncStatistics: SyncStatistics = {
    totalRecords: 0,
    processedRecords: 0,
    successfulRecords: 0,
    failedRecords: 0,
    conflictRecords: 0,
    skippedRecords: 0,
    bytesProcessed: 0,
    startTime: new Date(),
    throughputPerSecond: 0
  };

  @workflow({
    name: 'FullDataSyncWorkflow',
    version: '1.0',
    description: 'Complete data synchronization workflow for initial setup and full refresh'
  })
  async performFullSync(
    context: WorkflowContext,
    input: DataSyncInput
  ): Promise<DataSyncOutput> {
    this.syncStatistics.startTime = context.now();
    console.log(`Starting full sync for provider ${input.providerId}`);

    // Set up signal handlers
    context.setSignalHandler('pauseSync', () => {
      console.log('Full sync paused');
    });

    context.setSignalHandler('cancelSync', () => {
      console.log('Full sync cancelled');
      throw new Error('Sync cancelled by user');
    });

    // Set up query handlers
    context.setQueryHandler('getSyncProgress', () => this.syncProgress);
    context.setQueryHandler('getSyncStatistics', () => this.syncStatistics);

    try {
      // Step 1: Get total record counts for progress tracking
      const recordCounts = await context.scheduleActivity(
        'GetTotalRecordCounts',
        {
          providerId: input.providerId,
          entityTypes: input.entityTypes,
          filters: input.filters
        },
        createIntegrationActivityOptions('api')
      );

      this.syncProgress.totalRecords = Object.values(recordCounts).reduce((a: number, b: number) => a + b, 0);
      this.syncStatistics.totalRecords = this.syncProgress.totalRecords;

      console.log(`Full sync will process approximately ${this.syncProgress.totalRecords} records`);

      // Step 2: Clear existing sync state
      await context.scheduleActivity(
        'ClearSyncState',
        {
          providerId: input.providerId,
          userId: input.userId,
          teamId: input.teamId
        },
        createIntegrationActivityOptions('api')
      );

      // Step 3: Sync each entity type completely
      let totalProcessed = 0;
      let totalSuccessful = 0;
      let totalFailed = 0;

      for (const entityType of input.entityTypes) {
        this.syncProgress.currentEntity = entityType;
        console.log(`Full sync of entity type: ${entityType} (${recordCounts[entityType]} records)`);

        try {
          const entityResult = await this.syncEntityTypeComplete(
            context,
            input,
            entityType,
            recordCounts[entityType]
          );

          totalProcessed += entityResult.processed;
          totalSuccessful += entityResult.successful;
          totalFailed += entityResult.failed;

        } catch (error) {
          console.error(`Failed to full sync entity type ${entityType}:`, error);
          totalFailed += recordCounts[entityType] || 0;
        }
      }

      // Step 4: Create initial checkpoints for future incremental syncs
      await context.scheduleActivity(
        'CreateInitialCheckpoints',
        {
          providerId: input.providerId,
          entityTypes: input.entityTypes,
          syncTimestamp: context.now(),
          userId: input.userId
        },
        createIntegrationActivityOptions('api')
      );

      this.syncStatistics.endTime = context.now();
      this.syncStatistics.processedRecords = totalProcessed;
      this.syncStatistics.successfulRecords = totalSuccessful;
      this.syncStatistics.failedRecords = totalFailed;
      this.syncStatistics.throughputPerSecond = this.calculateThroughput();

      const status = totalFailed > 0 ? 'partial' : 'completed';
      const totalDurationMs = context.now().getTime() - this.syncStatistics.startTime.getTime();

      console.log(`Full sync completed for provider ${input.providerId}: ${totalSuccessful}/${totalProcessed} successful`);

      return {
        providerId: input.providerId,
        syncId: generateWorkflowId('full-sync', input.providerId, input.userId),
        status,
        recordsProcessed: totalProcessed,
        recordsSuccessful: totalSuccessful,
        recordsFailed: totalFailed,
        durationMs: totalDurationMs,
        nextSyncAt: new Date(Date.now() + 24 * 60 * 60 * 1000) // Next sync in 24 hours
      };

    } catch (error) {
      console.error(`Full sync failed for provider ${input.providerId}:`, error);
      
      return {
        providerId: input.providerId,
        syncId: generateWorkflowId('full-sync', input.providerId, input.userId),
        status: 'failed',
        recordsProcessed: this.syncStatistics.processedRecords,
        recordsSuccessful: this.syncStatistics.successfulRecords,
        recordsFailed: this.syncStatistics.totalRecords - this.syncStatistics.successfulRecords,
        errorDetails: [{ type: 'workflow_error', message: error.message }],
        durationMs: context.now().getTime() - this.syncStatistics.startTime.getTime()
      };
    }
  }

  private async syncEntityTypeComplete(
    context: WorkflowContext,
    input: DataSyncInput,
    entityType: string,
    totalRecords: number
  ): Promise<{ processed: number; successful: number; failed: number }> {
    let processedCount = 0;
    let successCount = 0;
    let failedCount = 0;
    let offset = 0;
    const batchSize = input.batchSize || 100;

    while (processedCount < totalRecords) {
      console.log(`Processing batch ${Math.floor(offset / batchSize) + 1} for ${entityType} (${processedCount}/${totalRecords})`);

      try {
        // Fetch batch of records
        const batchData = await context.scheduleActivity(
          'FetchEntityBatch',
          {
            providerId: input.providerId,
            entityType,
            offset,
            limit: batchSize,
            filters: input.filters
          },
          createIntegrationActivityOptions('sync')
        );

        if (batchData.records.length === 0) {
          // No more records
          break;
        }

        // Process the batch
        const batchResult = await context.scheduleActivity(
          'ProcessFullSyncBatch',
          {
            providerId: input.providerId,
            entityType,
            records: batchData.records,
            batchNumber: Math.floor(offset / batchSize) + 1
          },
          createIntegrationActivityOptions('sync')
        );

        processedCount += batchResult.processedCount;
        successCount += batchResult.successCount;
        failedCount += batchResult.failedCount;

        // Update progress
        this.syncProgress.processedRecords += batchResult.processedCount;
        this.syncProgress.currentBatch = Math.floor(offset / batchSize) + 1;
        this.syncProgress.estimatedCompletion = this.calculateEstimatedCompletion(context.now());

        offset += batchSize;

        // Rate limiting delay
        await context.startTimer(DurationUtils.fromMilliseconds(200));

      } catch (error) {
        console.error(`Batch processing failed for ${entityType} at offset ${offset}:`, error);
        failedCount += Math.min(batchSize, totalRecords - processedCount);
        processedCount += Math.min(batchSize, totalRecords - processedCount);
        offset += batchSize;
      }
    }

    return { processed: processedCount, successful: successCount, failed: failedCount };
  }

  private calculateThroughput(): number {
    if (!this.syncStatistics.endTime) return 0;
    
    const durationSeconds = (this.syncStatistics.endTime.getTime() - this.syncStatistics.startTime.getTime()) / 1000;
    return durationSeconds > 0 ? this.syncStatistics.processedRecords / durationSeconds : 0;
  }

  private calculateEstimatedCompletion(now: Date): Date {
    if (this.syncProgress.processedRecords === 0) return now;
    
    const elapsed = now.getTime() - this.syncStatistics.startTime.getTime();
    const rate = this.syncProgress.processedRecords / elapsed;
    const remaining = this.syncProgress.totalRecords - this.syncProgress.processedRecords;
    const estimatedRemainingMs = remaining / rate;
    
    return new Date(now.getTime() + estimatedRemainingMs);
  }
}

// =================== BIDIRECTIONAL SYNC WORKFLOW ===================

/**
 * Bidirectional Sync Workflow
 * 
 * Handles complex bidirectional synchronization with conflict detection,
 * resolution strategies, and data transformation in both directions.
 */
export class BidirectionalSyncWorkflow {
  @workflow({
    name: 'BidirectionalSyncWorkflow',
    version: '1.0',
    description: 'Bidirectional synchronization with conflict resolution'
  })
  async performBidirectionalSync(
    context: WorkflowContext,
    input: DataSyncInput & {
      syncDirection: 'push' | 'pull' | 'bidirectional';
      conflictResolution: 'local' | 'remote' | 'timestamp' | 'manual';
    }
  ): Promise<DataSyncOutput> {
    console.log(`Starting bidirectional sync for provider ${input.providerId}`);

    try {
      const results = [];

      // Step 1: Pull changes from remote (if pulling or bidirectional)
      if (input.syncDirection === 'pull' || input.syncDirection === 'bidirectional') {
        const pullResult = await context.createChildWorkflow<DataSyncOutput>(
          'IncrementalDataSyncWorkflow',
          {
            ...input,
            syncType: 'incremental'
          },
          {
            workflowExecutionId: { 
              value: generateWorkflowId('pull-sync', input.providerId, input.userId) 
            },
            timeoutConfig: SYNC_TIMEOUT_CONFIG
          }
        );
        results.push(pullResult);
      }

      // Step 2: Push local changes to remote (if pushing or bidirectional)
      if (input.syncDirection === 'push' || input.syncDirection === 'bidirectional') {
        const pushResult = await context.scheduleActivity<DataSyncOutput>(
          'PushLocalChanges',
          {
            providerId: input.providerId,
            entityTypes: input.entityTypes,
            userId: input.userId,
            teamId: input.teamId,
            conflictResolution: input.conflictResolution
          },
          createIntegrationActivityOptions('sync')
        );
        results.push(pushResult);
      }

      // Step 3: Resolve any conflicts that occurred
      const conflicts = await context.scheduleActivity(
        'DetectSyncConflicts',
        {
          providerId: input.providerId,
          entityTypes: input.entityTypes,
          syncResults: results
        },
        createIntegrationActivityOptions('api')
      );

      if (conflicts.length > 0) {
        await context.scheduleActivity(
          'ResolveBidirectionalConflicts',
          {
            providerId: input.providerId,
            conflicts,
            resolutionStrategy: input.conflictResolution
          },
          createIntegrationActivityOptions('api')
        );
      }

      // Aggregate results
      const totalProcessed = results.reduce((sum, r) => sum + r.recordsProcessed, 0);
      const totalSuccessful = results.reduce((sum, r) => sum + r.recordsSuccessful, 0);
      const totalFailed = results.reduce((sum, r) => sum + r.recordsFailed, 0);

      return {
        providerId: input.providerId,
        syncId: generateWorkflowId('bidirectional-sync', input.providerId, input.userId),
        status: totalFailed > 0 ? 'partial' : 'completed',
        recordsProcessed: totalProcessed,
        recordsSuccessful: totalSuccessful,
        recordsFailed: totalFailed,
        durationMs: Math.max(...results.map(r => r.durationMs))
      };

    } catch (error) {
      console.error(`Bidirectional sync failed for provider ${input.providerId}:`, error);
      throw error;
    }
  }
}

// =================== UTILITY FUNCTIONS ===================

/**
 * Determine optimal sync strategy based on data volume and patterns
 */
export function determineSyncStrategy(
  recordCount: number,
  lastSyncAge: number,
  changeRate: number
): 'full' | 'incremental' | 'targeted' {
  // If more than 7 days since last sync or no previous sync, do full sync
  if (lastSyncAge > 7 * 24 * 60 * 60 * 1000) {
    return 'full';
  }

  // If change rate is high (>50% of records changed), consider full sync
  if (changeRate > 0.5) {
    return 'full';
  }

  // If small dataset, full sync is often more efficient
  if (recordCount < 1000) {
    return 'full';
  }

  // Default to incremental for most cases
  return 'incremental';
}

/**
 * Calculate optimal batch size based on entity characteristics
 */
export function calculateOptimalBatchSize(
  entityType: string,
  recordSize: number,
  rateLimit: number
): number {
  // Base batch size on record size and rate limits
  const maxBatchSizeBySize = Math.max(1, Math.floor(1024 * 1024 / recordSize)); // Max 1MB per batch
  const maxBatchSizeByRate = Math.max(1, Math.floor(rateLimit / 10)); // Use 10% of rate limit

  return Math.min(maxBatchSizeBySize, maxBatchSizeByRate, 1000); // Never exceed 1000 records
}

/**
 * Create sync mapping from provider configuration
 */
export function createSyncMapping(
  providerId: string,
  entityType: string,
  providerSchema: any,
  localSchema: any
): SyncMapping {
  // This would analyze schemas and create optimal field mappings
  // For now, return a placeholder
  return {
    providerId,
    entityType,
    fieldMappings: [],
    identifierField: 'id',
    timestampField: 'updated_at'
  };
}