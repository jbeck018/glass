// Temporal Sync Workflow - Durable execution for integration synchronization

const { 
    proxyActivities,
    sleep,
    currentTimeMillis,
    uuid4,
    continueAsNew,
    setHandler,
    condition
} = require('@temporalio/workflow');

// Import activity interfaces
const activities = proxyActivities({
    startToCloseTimeout: '10m',
    heartbeatTimeout: '30s',
    retryPolicy: {
        initialInterval: '1s',
        maximumInterval: '60s',
        backoffCoefficient: 2,
        maximumAttempts: 5
    }
});

/**
 * Main sync workflow for integration data synchronization
 * Handles both scheduled and on-demand sync operations
 */
async function syncWorkflow(config) {
    const {
        integrationId,
        syncType = 'incremental', // 'incremental', 'full', 'bulk'
        schedule = null, // Cron schedule for recurring sync
        batchSize = 1000,
        maxDuration = '2h'
    } = config;

    console.log(`[SyncWorkflow] Starting sync for integration ${integrationId}, type: ${syncType}`);

    // Initialize sync session
    const syncSession = {
        id: uuid4(),
        integrationId,
        syncType,
        startTime: currentTimeMillis(),
        status: 'running',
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
            await sleep(`${rateLimitResult.retryAfter}s`);
        }

        // Execute sync based on type
        let syncResult;
        switch (syncType) {
            case 'incremental':
                syncResult = await incrementalSync(integrationId, syncSession, batchSize);
                break;
            case 'full':
                syncResult = await fullSync(integrationId, syncSession, batchSize);
                break;
            case 'bulk':
                syncResult = await bulkSync(integrationId, syncSession, batchSize);
                break;
            default:
                throw new Error(`Unknown sync type: ${syncType}`);
        }

        // Update sync session with results
        syncSession.status = 'completed';
        syncSession.endTime = currentTimeMillis();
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
            await scheduleNextSync(integrationId, schedule, config);
        }

        return syncSession;

    } catch (error) {
        console.error(`[SyncWorkflow] Sync failed for ${integrationId}:`, error);

        // Update sync session with error
        syncSession.status = 'failed';
        syncSession.endTime = currentTimeMillis();
        syncSession.error = error.message;
        syncSession.duration = syncSession.endTime - syncSession.startTime;

        await activities.updateSyncSession(syncSession);

        // Emit error event
        await activities.emitSyncEvent('failed', syncSession.id, integrationId, {
            error: error.message,
            stats: syncSession.stats,
            duration: syncSession.duration
        });

        // Determine if we should retry
        if (shouldRetrySync(error, syncSession.stats)) {
            console.log(`[SyncWorkflow] Scheduling retry for ${integrationId}`);
            await activities.scheduleRetrySync(integrationId, error.message, 5 * 60 * 1000); // 5 minutes
        }

        throw error;
    }
}

/**
 * Incremental sync - sync only changed data since last sync
 */
async function incrementalSync(integrationId, syncSession, batchSize) {
    console.log(`[SyncWorkflow] Starting incremental sync for ${integrationId}`);

    // Get last sync timestamp
    const lastSyncTime = await activities.getLastSyncTimestamp(integrationId);
    const stats = { ...syncSession.stats };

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
        await sleep('1s');
    }

    // Update last sync timestamp
    await activities.updateLastSyncTimestamp(integrationId, syncSession.startTime);

    return { stats };
}

/**
 * Full sync - sync all data regardless of timestamps
 */
async function fullSync(integrationId, syncSession, batchSize) {
    console.log(`[SyncWorkflow] Starting full sync for ${integrationId}`);

    const stats = { ...syncSession.stats };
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
        await sleep('2s');
    }

    // Update last sync timestamp
    await activities.updateLastSyncTimestamp(integrationId, syncSession.startTime);

    return { stats };
}

/**
 * Bulk sync - optimized for large datasets using bulk APIs
 */
async function bulkSync(integrationId, syncSession, batchSize) {
    console.log(`[SyncWorkflow] Starting bulk sync for ${integrationId}`);

    const stats = { ...syncSession.stats };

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
        await sleep('30s'); // Poll every 30 seconds
        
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
async function scheduleNextSync(integrationId, schedule, config) {
    // Calculate next run time based on cron schedule
    const nextRunTime = await activities.calculateNextRunTime(schedule);
    const delay = nextRunTime - currentTimeMillis();

    if (delay > 0) {
        // Sleep until next scheduled time
        await sleep(delay);
        
        // Continue as new workflow to avoid history growth
        await continueAsNew({
            ...config,
            integrationId,
            syncType: 'incremental' // Recurring syncs are always incremental
        });
    }
}

/**
 * Determine if sync should be retried based on error and stats
 */
function shouldRetrySync(error, stats) {
    // Don't retry if it's a configuration error
    if (error.message.includes('not found') || error.message.includes('unauthorized')) {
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
 * Signal handlers for workflow control
 */
setHandler('pauseSync', async () => {
    console.log('[SyncWorkflow] Received pause signal');
    // Wait for resume signal
    await condition(() => false); // Will wait indefinitely until resumed
});

setHandler('resumeSync', async () => {
    console.log('[SyncWorkflow] Received resume signal');
    // Signal handler automatically resumes workflow
});

setHandler('cancelSync', async () => {
    console.log('[SyncWorkflow] Received cancel signal');
    throw new Error('Sync cancelled by user');
});

module.exports = {
    syncWorkflow
};