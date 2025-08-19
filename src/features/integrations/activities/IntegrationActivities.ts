/**
 * Integration Activities - Durable Flow activities for integration operations
 * TypeScript implementation with comprehensive type safety
 */

import { Activity, ActivityContext } from '../../../types/durableflow';
import {
  IntegrationConfig,
  IntegrationRecord,
  RecordBatch,
  ConnectionTestResult,
  RateLimitResult,
  BatchProcessingResult,
  SyncSession,
  SyncStatistics
} from '@mindstream/types';

/**
 * Database service interface
 */
interface DatabaseService {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
}

/**
 * Integration service interface
 */
interface IntegrationService {
  getIntegration(integrationId: string): Promise<IntegrationConfig | null>;
  updateIntegration(integrationId: string, updates: Partial<IntegrationConfig>): Promise<void>;
  getProvider(integrationId: string): Promise<any>;
}

/**
 * Rate limit service interface
 */
interface RateLimitService {
  checkRateLimit(integrationId: string, tokens?: number): Promise<RateLimitResult>;
}

/**
 * Event service interface
 */
interface EventService {
  emit(eventType: string, data: Record<string, unknown>): Promise<void>;
}

/**
 * Integration Activities implementation
 */
export class IntegrationActivities {
  constructor(
    private db: DatabaseService,
    private integrationService: IntegrationService,
    private rateLimitService: RateLimitService,
    private eventService: EventService
  ) {}

  /**
   * Create sync session
   */
  @Activity()
  async createSyncSession(context: ActivityContext, session: SyncSession): Promise<void> {
    await this.db.query(
      `INSERT INTO sync_sessions (
        id, integration_id, sync_type, status, start_time, stats
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.integrationId,
        session.syncType,
        session.status,
        session.startTime,
        JSON.stringify(session.stats)
      ]
    );
  }

  /**
   * Get integration configuration
   */
  @Activity()
  async getIntegrationConfig(context: ActivityContext, integrationId: string): Promise<IntegrationConfig | null> {
    return await this.integrationService.getIntegration(integrationId);
  }

  /**
   * Check sync rate limit
   */
  @Activity()
  async checkSyncRateLimit(context: ActivityContext, integrationId: string): Promise<RateLimitResult> {
    return await this.rateLimitService.checkRateLimit(integrationId, 1);
  }

  /**
   * Update sync session
   */
  @Activity()
  async updateSyncSession(context: ActivityContext, session: SyncSession): Promise<void> {
    await this.db.query(
      `UPDATE sync_sessions SET 
        status = ?, end_time = ?, duration = ?, stats = ?, error = ?
       WHERE id = ?`,
      [
        session.status,
        session.endTime,
        session.duration,
        JSON.stringify(session.stats),
        session.error,
        session.id
      ]
    );
  }

  /**
   * Emit sync event
   */
  @Activity()
  async emitSyncEvent(
    context: ActivityContext,
    eventType: string, 
    sessionId: string, 
    integrationId: string, 
    data: Record<string, unknown>
  ): Promise<void> {
    await this.eventService.emit(`sync.${eventType}`, {
      sessionId,
      integrationId,
      ...data
    });
  }

  /**
   * Get last sync timestamp
   */
  @Activity()
  async getLastSyncTimestamp(context: ActivityContext, integrationId: string): Promise<number> {
    const [result] = await this.db.query<{ last_sync_time: number }>(
      'SELECT last_sync_time FROM integrations WHERE id = ?',
      [integrationId]
    );
    return result ? result.last_sync_time : 0;
  }

  /**
   * Fetch changed records from provider
   */
  @Activity()
  async fetchChangedRecords(
    context: ActivityContext,
    integrationId: string, 
    lastSyncTime: number, 
    offset: number, 
    batchSize: number
  ): Promise<{ records: IntegrationRecord[]; hasMore: boolean; totalCount: number }> {
    const provider = await this.integrationService.getProvider(integrationId);
    const batch = await provider.fetchChangedRecords(lastSyncTime, offset, batchSize);
    
    return {
      records: batch.records,
      hasMore: batch.hasMore || false,
      totalCount: batch.totalCount
    };
  }

  /**
   * Process sync batch
   */
  @Activity()
  async processSyncBatch(
    context: ActivityContext,
    integrationId: string, 
    records: IntegrationRecord[], 
    syncType: string
  ): Promise<BatchProcessingResult> {
    const result: BatchProcessingResult = {
      processed: 0,
      created: 0,
      updated: 0,
      skipped: 0,
      errors: 0
    };

    for (const record of records) {
      try {
        // Store record in database
        await this.db.query(
          `INSERT OR REPLACE INTO integration_records (
            id, integration_id, external_id, type, data, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [
            record.id || `${integrationId}_${record.external_id}`,
            integrationId,
            record.external_id,
            record.type,
            JSON.stringify(record.data),
            Date.now(),
            Date.now()
          ]
        );

        result.processed++;
        if (syncType === 'incremental') {
          result.updated++;
        } else {
          result.created++;
        }

      } catch (error) {
        console.error('Failed to process record:', error);
        result.errors++;
      }
    }

    return result;
  }

  /**
   * Update sync progress
   */
  @Activity()
  async updateSyncProgress(
    context: ActivityContext,
    sessionId: string, 
    stats: SyncStatistics, 
    progress: number
  ): Promise<void> {
    await this.db.query(
      'UPDATE sync_sessions SET stats = ?, progress = ? WHERE id = ?',
      [JSON.stringify(stats), progress, sessionId]
    );
  }

  /**
   * Update last sync timestamp
   */
  @Activity()
  async updateLastSyncTimestamp(context: ActivityContext, integrationId: string, timestamp: number): Promise<void> {
    await this.db.query(
      'UPDATE integrations SET last_sync_time = ? WHERE id = ?',
      [timestamp, integrationId]
    );
  }

  /**
   * Fetch all records for full sync
   */
  @Activity()
  async fetchAllRecords(
    context: ActivityContext,
    integrationId: string, 
    offset: number, 
    batchSize: number
  ): Promise<{ records: IntegrationRecord[]; hasMore: boolean; totalCount: number }> {
    const provider = await this.integrationService.getProvider(integrationId);
    const batch = await provider.fetchAllRecords(offset, batchSize);
    
    return {
      records: batch.records,
      hasMore: batch.hasMore || false,
      totalCount: batch.totalCount
    };
  }

  /**
   * Clear sync state for fresh start
   */
  @Activity()
  async clearSyncState(context: ActivityContext, integrationId: string): Promise<void> {
    await this.db.query(
      'DELETE FROM integration_records WHERE integration_id = ?',
      [integrationId]
    );
  }

  /**
   * Check if integration supports bulk operations
   */
  @Activity()
  async checkBulkSupport(context: ActivityContext, integrationId: string): Promise<boolean> {
    const provider = await this.integrationService.getProvider(integrationId);
    return provider.supportsBulkOperations ? provider.supportsBulkOperations() : false;
  }

  /**
   * Start bulk export job
   */
  @Activity()
  async startBulkExport(context: ActivityContext, integrationId: string): Promise<{ id: string; status: string }> {
    const provider = await this.integrationService.getProvider(integrationId);
    
    if (!provider.startBulkExport) {
      throw new Error('Provider does not support bulk export');
    }
    
    const job = await provider.startBulkExport();
    return { id: job.id, status: job.status };
  }

  /**
   * Check bulk export status
   */
  @Activity()
  async checkBulkExportStatus(
    context: ActivityContext,
    integrationId: string, 
    jobId: string
  ): Promise<{ completed: boolean; failed: boolean; progress?: number; error?: string }> {
    const provider = await this.integrationService.getProvider(integrationId);
    
    if (!provider.checkBulkExportStatus) {
      throw new Error('Provider does not support bulk export status check');
    }
    
    const status = await provider.checkBulkExportStatus(jobId);
    return {
      completed: status.completed,
      failed: status.failed,
      progress: status.progress,
      error: status.error
    };
  }

  /**
   * Download bulk data
   */
  @Activity()
  async downloadBulkData(
    context: ActivityContext,
    integrationId: string, 
    jobId: string
  ): Promise<{ downloadUrl: string; totalRecords: number }> {
    const provider = await this.integrationService.getProvider(integrationId);
    
    if (!provider.downloadBulkData) {
      throw new Error('Provider does not support bulk data download');
    }
    
    const data = await provider.downloadBulkData(jobId);
    return {
      downloadUrl: data.downloadUrl,
      totalRecords: data.totalRecords
    };
  }

  /**
   * Process bulk chunk
   */
  @Activity()
  async processBulkChunk(
    context: ActivityContext,
    integrationId: string, 
    downloadUrl: string, 
    start: number, 
    end: number
  ): Promise<BatchProcessingResult> {
    const provider = await this.integrationService.getProvider(integrationId);
    
    if (!provider.processBulkChunk) {
      throw new Error('Provider does not support bulk chunk processing');
    }
    
    return await provider.processBulkChunk(downloadUrl, start, end);
  }

  /**
   * Cleanup bulk export
   */
  @Activity()
  async cleanupBulkExport(context: ActivityContext, integrationId: string, jobId: string): Promise<void> {
    const provider = await this.integrationService.getProvider(integrationId);
    
    if (provider.cleanupBulkExport) {
      await provider.cleanupBulkExport(jobId);
    }
  }

  /**
   * Calculate next run time based on cron schedule
   */
  @Activity()
  async calculateNextRunTime(context: ActivityContext, schedule: string): Promise<number> {
    // Simple implementation - in production use a proper cron parser
    const now = Date.now();
    
    // Parse basic schedule formats
    if (schedule === 'hourly') {
      return now + (60 * 60 * 1000);
    } else if (schedule === 'daily') {
      return now + (24 * 60 * 60 * 1000);
    } else if (schedule.startsWith('*/')) {
      // Handle */N format (every N minutes)
      const minutes = parseInt(schedule.slice(2));
      return now + (minutes * 60 * 1000);
    }
    
    // Default to 1 hour
    return now + (60 * 60 * 1000);
  }

  /**
   * Schedule retry sync
   */
  @Activity()
  async scheduleRetrySync(
    context: ActivityContext,
    integrationId: string, 
    errorMessage: string, 
    delayMs: number
  ): Promise<void> {
    await this.db.query(
      `INSERT INTO sync_retries (
        integration_id, error_message, scheduled_at, delay_ms
      ) VALUES (?, ?, ?, ?)`,
      [integrationId, errorMessage, Date.now() + delayMs, delayMs]
    );
  }

  /**
   * Heartbeat activity to keep workflow alive
   */
  @Activity()
  async heartbeat(context: ActivityContext, data: Record<string, unknown>): Promise<void> {
    // This is a no-op activity used to send heartbeats in long-running workflows
    console.log('[IntegrationActivities] Heartbeat:', data);
  }

  /**
   * Test connection to integration provider
   */
  async testConnection(integrationId: string): Promise<ConnectionTestResult> {
    try {
      const provider = await this.integrationService.getProvider(integrationId);
      return await provider.testConnection();
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Validate integration configuration
   */
  async validateConfiguration(integrationId: string): Promise<{ valid: boolean; errors: string[] }> {
    try {
      const config = await this.integrationService.getIntegration(integrationId);
      
      if (!config) {
        return { valid: false, errors: ['Integration not found'] };
      }

      const errors: string[] = [];

      // Basic validation
      if (!config.provider) {
        errors.push('Provider is required');
      }

      if (!config.config || Object.keys(config.config).length === 0) {
        errors.push('Configuration is required');
      }

      // Test connection
      const connectionTest = await this.testConnection(integrationId);
      if (!connectionTest.success) {
        errors.push(`Connection test failed: ${connectionTest.error}`);
      }

      return { valid: errors.length === 0, errors };

    } catch (error) {
      return {
        valid: false,
        errors: [error instanceof Error ? error.message : String(error)]
      };
    }
  }
}

/**
 * Create activity instances for dependency injection
 */
export function createIntegrationActivities(
  db: DatabaseService,
  integrationService: IntegrationService,
  rateLimitService: RateLimitService,
  eventService: EventService
): IntegrationActivities {
  return new IntegrationActivities(db, integrationService, rateLimitService, eventService);
}

export default IntegrationActivities;