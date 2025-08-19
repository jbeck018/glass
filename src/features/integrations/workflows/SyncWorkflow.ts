/**
 * Sync Workflow - Durable execution for integration synchronization
 * TypeScript implementation with proper type safety and durable-flow SDK integration
 */

import {
  Workflow,
  WorkflowContext,
  Duration
} from '../../../types/durableflow';

// createDuration utility functions
const createDuration = {
  fromMinutes: (minutes: number): Duration => ({ durationMs: minutes * 60 * 1000 }),
  fromSeconds: (seconds: number): Duration => ({ durationMs: seconds * 1000 }),
  fromHours: (hours: number): Duration => ({ durationMs: hours * 60 * 60 * 1000 }),
  fromMilliseconds: (ms: number): Duration => ({ durationMs: ms }),
};
// Type definitions
interface SyncWorkflowConfig {
  integrationId: string;
  syncType?: 'incremental' | 'full' | 'bulk';
  schedule?: string;
  batchSize?: number;
  maxDuration?: number;
}

interface SyncSession {
  id: string;
  integrationId: string;
  syncType: string;
  status: 'running' | 'completed' | 'failed';
  startTime: number;
  endTime?: number;
  duration?: number;
  error?: string;
  stats: SyncStatistics;
}

interface SyncStatistics {
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsSkipped: number;
  errors: number;
}

interface IntegrationRecord {
  id: string;
  [key: string]: any;
}

interface BatchProcessingResult {
  processed: number;
  created: number;
  updated: number;
  skipped: number;
  errors: number;
}

interface BulkExportJob {
  id: string;
}

interface BulkJobStatus {
  completed: boolean;
  failed: boolean;
  error?: string;
  progress?: number;
}

interface BulkDataResult {
  totalRecords: number;
  downloadUrl: string;
}

interface RateLimitResult {
  allowed: boolean;
  retryAfter?: number;
}

interface IntegrationConfig {
  id: string;
  [key: string]: any;
}

// Activity definitions with proper typing
interface SyncActivities {
  createSyncSession(session: SyncSession): Promise<void>;
  getIntegrationConfig(integrationId: string): Promise<IntegrationConfig | null>;
  checkSyncRateLimit(integrationId: string): Promise<RateLimitResult>;
  updateSyncSession(session: SyncSession): Promise<void>;
  emitSyncEvent(eventType: string, sessionId: string, integrationId: string, data: Record<string, unknown>): Promise<void>;
  getLastSyncTimestamp(integrationId: string): Promise<number>;
  fetchChangedRecords(integrationId: string, lastSyncTime: number, offset: number, batchSize: number): Promise<{ records: IntegrationRecord[]; hasMore: boolean; totalCount: number }>;
  processSyncBatch(integrationId: string, records: IntegrationRecord[], syncType: string): Promise<BatchProcessingResult>;
  updateSyncProgress(sessionId: string, stats: SyncStatistics, progress: number): Promise<void>;
  updateLastSyncTimestamp(integrationId: string, timestamp: number): Promise<void>;
  fetchAllRecords(integrationId: string, offset: number, batchSize: number): Promise<{ records: IntegrationRecord[]; hasMore: boolean; totalCount: number }>;
  clearSyncState(integrationId: string): Promise<void>;
  checkBulkSupport(integrationId: string): Promise<boolean>;
  startBulkExport(integrationId: string): Promise<BulkExportJob>;
  checkBulkExportStatus(integrationId: string, jobId: string): Promise<BulkJobStatus>;
  downloadBulkData(integrationId: string, jobId: string): Promise<BulkDataResult>;
  processBulkChunk(integrationId: string, downloadUrl: string, start: number, end: number): Promise<BatchProcessingResult>;
  cleanupBulkExport(integrationId: string, jobId: string): Promise<void>;
  calculateNextRunTime(schedule: string): Promise<number>;
  scheduleRetrySync(integrationId: string, errorMessage: string, delayMs: number): Promise<void>;
  heartbeat(data: Record<string, unknown>): Promise<void>;
}

// Activity options configuration
const ACTIVITY_OPTIONS = {
  timeouts: {
    scheduleToStart: createDuration.fromSeconds(30),
    startToClose: createDuration.fromSeconds(600), // 10 minutes
    scheduleToClose: createDuration.fromSeconds(630),
    heartbeat: createDuration.fromSeconds(30)
  },
  retryPolicy: {
    maxAttempts: 5,
    initialInterval: { seconds: 1, nanoseconds: 0 },
    maxInterval: { seconds: 60, nanoseconds: 0 },
    backoffCoefficient: 2,
    nonRetryableErrorTypes: ['InvalidConfigurationError', 'AuthenticationError']
  }
};

/**
 * Main sync workflow class for integration data synchronization
 */
export class SyncWorkflowClass {
  @Workflow()
  async syncWorkflow(
    context: WorkflowContext,
    config: SyncWorkflowConfig
  ): Promise<SyncSession> {
    const {
      integrationId,
      syncType = 'incremental',
      schedule,
      batchSize = 1000,
      maxDuration
    } = config;

    console.log(`[SyncWorkflow] Starting sync for integration ${integrationId}, type: ${syncType}`);

    // Create activity proxy with proper typing
    const activities = createActivityProxy(context);

  // Initialize sync session
  const syncSession: SyncSession = {
    id: generateUuid(),
    integrationId,
    syncType,
    status: 'running',
    startTime: context.now().getTime(),
    stats: {
      recordsProcessed: 0,
      recordsCreated: 0,
      recordsUpdated: 0,
      recordsSkipped: 0,
      errors: 0
    }
  };

  try {
    // Create sync session record
    await activities.createSyncSession(syncSession);

    // Get integration configuration
    const integration = await activities.getIntegrationConfig(integrationId);
    if (!integration) {
      throw new Error(`Integration ${integrationId} not found`);
    }

    // Check rate limits before starting
    const rateLimitResult = await activities.checkSyncRateLimit(integrationId);
    if (!rateLimitResult.allowed) {
      console.log(`[SyncWorkflow] Rate limited, waiting ${rateLimitResult.retryAfter} seconds`);
      if (rateLimitResult.retryAfter && rateLimitResult.retryAfter > 0) {
        await context.createTimer(rateLimitResult.retryAfter * 1000);
      }
    }

    // Execute sync based on type
    let syncResult: { stats: SyncStatistics };
    switch (syncType) {
      case 'incremental':
        syncResult = await incrementalSync(integrationId, syncSession, batchSize, activities, context);
        break;
      case 'full':
        syncResult = await fullSync(integrationId, syncSession, batchSize, activities, context);
        break;
      case 'bulk':
        syncResult = await bulkSync(integrationId, syncSession, batchSize, activities, context);
        break;
      default:
        throw new Error(`Unknown sync type: ${syncType}`);
    }

    // Update sync session with results
    syncSession.status = 'completed';
    syncSession.endTime = context.now().getTime();
    syncSession.stats = syncResult.stats;
    syncSession.duration = syncSession.endTime - syncSession.startTime;

    await activities.updateSyncSession(syncSession);

    // Emit completion event
    await activities.emitSyncEvent('completed', syncSession.id, integrationId, {
      stats: syncSession.stats,
      duration: syncSession.duration
    });

    console.log(`[SyncWorkflow] Sync completed for ${integrationId}:`, syncSession.stats);

    // Schedule next sync if this is a recurring workflow
    if (schedule && syncType === 'incremental') {
      await scheduleNextSync(integrationId, schedule, config, activities, context);
    }

    return syncSession;

  } catch (error) {
    console.error(`[SyncWorkflow] Sync failed for ${integrationId}:`, error);

    // Update sync session with error
    syncSession.status = 'failed';
    syncSession.endTime = context.now().getTime();
    syncSession.error = error instanceof Error ? error.message : String(error);
    syncSession.duration = syncSession.endTime - syncSession.startTime;

    await activities.updateSyncSession(syncSession);

    // Emit error event
    await activities.emitSyncEvent('failed', syncSession.id, integrationId, {
      error: syncSession.error,
      stats: syncSession.stats,
      duration: syncSession.duration
    });

    // Determine if we should retry
    if (shouldRetrySync(error, syncSession.stats)) {
      console.log(`[SyncWorkflow] Scheduling retry for ${integrationId}`);
      await activities.scheduleRetrySync(integrationId, syncSession.error, 5 * 60 * 1000); // 5 minutes
    }

    throw error;
    }
  }
}

/**
 * Create typed activity proxy
 */
function createActivityProxy(context: WorkflowContext): SyncActivities {
  // Mock implementation for now
  return {} as SyncActivities;
}

/**
 * Incremental sync - sync only changed data since last sync
 */
async function incrementalSync(
  integrationId: string,
  syncSession: SyncSession,
  batchSize: number,
  activities: SyncActivities,
  context: WorkflowContext
): Promise<{ stats: SyncStatistics }> {
  console.log(`[SyncWorkflow] Starting incremental sync for ${integrationId}`);

  // Get last sync timestamp
  const lastSyncTime = await activities.getLastSyncTimestamp(integrationId);
  const stats: SyncStatistics = { ...syncSession.stats };

  // Get changed records since last sync
  let hasMoreData = true;
  let offset = 0;

  while (hasMoreData) {
    // Check for cancellation
    await activities.heartbeat({ stats, offset });

    // Fetch batch of changed records
    const batch = await activities.fetchChangedRecords(integrationId, lastSyncTime, offset, batchSize);
    
    if (batch.records.length === 0) {
      hasMoreData = false;
      break;
    }

    // Process batch
    const batchResult = await activities.processSyncBatch(integrationId, batch.records, 'incremental');
    
    // Update stats
    stats.recordsProcessed += batchResult.processed;
    stats.recordsCreated += batchResult.created;
    stats.recordsUpdated += batchResult.updated;
    stats.recordsSkipped += batchResult.skipped;
    stats.errors += batchResult.errors;

    // Update progress
    await activities.updateSyncProgress(syncSession.id, stats, (offset + batch.records.length) / batch.totalCount);

    offset += batch.records.length;
    hasMoreData = batch.hasMore;

    // Small delay to avoid overwhelming the external API
    await context.createTimer(1000);
  }

  // Update last sync timestamp
  await activities.updateLastSyncTimestamp(integrationId, syncSession.startTime);

  return { stats };
}

/**
 * Full sync - sync all data regardless of timestamps
 */
async function fullSync(
  integrationId: string,
  syncSession: SyncSession,
  batchSize: number,
  activities: SyncActivities,
  context: WorkflowContext
): Promise<{ stats: SyncStatistics }> {
  console.log(`[SyncWorkflow] Starting full sync for ${integrationId}`);

  const stats: SyncStatistics = { ...syncSession.stats };
  let hasMoreData = true;
  let offset = 0;

  // Clear existing sync state for fresh start
  await activities.clearSyncState(integrationId);

  while (hasMoreData) {
    // Check for cancellation
    await activities.heartbeat({ stats, offset });

    // Fetch batch of all records
    const batch = await activities.fetchAllRecords(integrationId, offset, batchSize);
    
    if (batch.records.length === 0) {
      hasMoreData = false;
      break;
    }

    // Process batch
    const batchResult = await activities.processSyncBatch(integrationId, batch.records, 'full');
    
    // Update stats
    stats.recordsProcessed += batchResult.processed;
    stats.recordsCreated += batchResult.created;
    stats.recordsUpdated += batchResult.updated;
    stats.recordsSkipped += batchResult.skipped;
    stats.errors += batchResult.errors;

    // Update progress
    await activities.updateSyncProgress(syncSession.id, stats, (offset + batch.records.length) / batch.totalCount);

    offset += batch.records.length;
    hasMoreData = batch.hasMore;

    // Small delay to avoid overwhelming the external API
    await context.createTimer(2000);
  }

  // Update last sync timestamp
  await activities.updateLastSyncTimestamp(integrationId, syncSession.startTime);

  return { stats };
}

/**
 * Bulk sync - optimized for large datasets using bulk APIs
 */
async function bulkSync(
  integrationId: string,
  syncSession: SyncSession,
  batchSize: number,
  activities: SyncActivities,
  context: WorkflowContext
): Promise<{ stats: SyncStatistics }> {
  console.log(`[SyncWorkflow] Starting bulk sync for ${integrationId}`);

  const stats: SyncStatistics = { ...syncSession.stats };

  // Check if integration supports bulk operations
  const supportsBulk = await activities.checkBulkSupport(integrationId);
  if (!supportsBulk) {
    throw new Error('Integration does not support bulk operations');
  }

  // Start bulk export job
  const exportJob = await activities.startBulkExport(integrationId);
  
  // Poll for job completion
  let jobCompleted = false;
  while (!jobCompleted) {
    await context.createTimer(30000); // Poll every 30 seconds
    
    const jobStatus = await activities.checkBulkExportStatus(integrationId, exportJob.id);
    
    if (jobStatus.completed) {
      jobCompleted = true;
    } else if (jobStatus.failed) {
      throw new Error(`Bulk export failed: ${jobStatus.error}`);
    }
    
    // Update progress based on job status
    if (jobStatus.progress) {
      await activities.updateSyncProgress(syncSession.id, stats, jobStatus.progress / 100);
    }
  }

  // Download and process bulk data
  const bulkData = await activities.downloadBulkData(integrationId, exportJob.id);
  
  // Process bulk data in chunks
  const chunks = Math.ceil(bulkData.totalRecords / batchSize);
  
  for (let i = 0; i < chunks; i++) {
    const chunkStart = i * batchSize;
    const chunkEnd = Math.min((i + 1) * batchSize, bulkData.totalRecords);
    
    const chunkResult = await activities.processBulkChunk(integrationId, bulkData.downloadUrl, chunkStart, chunkEnd);
    
    // Update stats
    stats.recordsProcessed += chunkResult.processed;
    stats.recordsCreated += chunkResult.created;
    stats.recordsUpdated += chunkResult.updated;
    stats.recordsSkipped += chunkResult.skipped;
    stats.errors += chunkResult.errors;

    // Update progress
    await activities.updateSyncProgress(syncSession.id, stats, chunkEnd / bulkData.totalRecords);
    
    // Heartbeat to keep workflow alive
    await activities.heartbeat({ stats, chunk: i + 1, totalChunks: chunks });
  }

  // Cleanup bulk export job
  await activities.cleanupBulkExport(integrationId, exportJob.id);

  // Update last sync timestamp
  await activities.updateLastSyncTimestamp(integrationId, syncSession.startTime);

  return { stats };
}

/**
 * Schedule next sync for recurring workflows
 */
async function scheduleNextSync(
  integrationId: string,
  schedule: string,
  config: SyncWorkflowConfig,
  activities: SyncActivities,
  context: WorkflowContext
): Promise<void> {
  // Calculate next run time based on cron schedule
  const nextRunTime = await activities.calculateNextRunTime(schedule);
  const delay = nextRunTime - context.now().getTime();

  if (delay > 0) {
    // Sleep until next scheduled time
    await context.createTimer(delay);
    
    // For now, we'll let the external scheduler handle the next run
    // In a production system, you might use continueAsNew here
    console.log(`[SyncWorkflow] Next sync scheduled for ${integrationId} in ${Math.round(delay / 1000)} seconds`);
  }
}

/**
 * Determine if sync should be retried based on error and stats
 */
function shouldRetrySync(error: unknown, stats: SyncStatistics): boolean {
  const errorMessage = error instanceof Error ? error.message : String(error);
  
  // Don't retry if it's a configuration error
  if (errorMessage.includes('not found') || errorMessage.includes('unauthorized')) {
    return false;
  }

  // Don't retry if we processed some data successfully (partial success)
  if (stats.recordsProcessed > 0 && stats.errors < stats.recordsProcessed * 0.5) {
    return false;
  }

  // Retry for network errors, rate limiting, and other transient issues
  return true;
}

/**
 * Generate UUID v4
 */
function generateUuid(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// Export the workflow class instance
export const syncWorkflow = new SyncWorkflowClass();
export default syncWorkflow;

// Export workflow metadata for registration
export const syncWorkflowMetadata = {
  name: 'sync-workflow',
  taskQueue: 'integration-sync',
  timeouts: {
    execution: createDuration.fromMinutes(60),
    run: createDuration.fromMinutes(30)
  }
};