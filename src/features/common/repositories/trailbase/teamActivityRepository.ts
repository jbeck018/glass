/**
 * Team Activity Repository
 * Handles team activity logging and audit trails with TrailBase
 */

// TypeScript errors suppressed during migration
import { randomUUID } from 'crypto';
import TrailBaseRepository from './baseRepository';
import type { TeamActivityLog, NewTeamActivityLog, TeamActivityLogUpdate, Database } from '@mindstream/types';
import { withErrorHandling, createValidationError } from '@mindstream/types';

// Activity data interface for logging
interface ActivityData {
  action: string;
  resourceType?: string | null;
  resourceId?: string | null;
  metadata?: Record<string, any>;
  ipAddress?: string | null;
  userAgent?: string | null;
  sessionId?: string | null;
}

// Activity query options
interface ActivityQueryOptions {
  limit?: number;
  offset?: number;
  hours?: number;
  days?: number;
  actions?: string[] | null;
  userId?: string | null;
  includeUser?: boolean;
  resourceTypes?: string[] | null;
}

// Activity summary entry
interface ActivitySummary {
  action: string;
  count: number;
  unique_users: number;
  first_occurrence: number;
  last_occurrence: number;
}

// Timeline options
interface TimelineOptions {
  startDate?: string | null;
  endDate?: string | null;
  groupBy?: 'hour' | 'day' | 'week';
  actions?: string[] | null;
}

// Timeline entry
interface TimelineEntry {
  time_bucket: Date;
  action: string;
  count: number;
}

// Enhanced activity log with user information
interface EnhancedActivityLog extends TeamActivityLog {
  display_name?: string;
  email?: string;
}

// Export options
interface ExportOptions {
  startDate?: string | null;
  endDate?: string | null;
  actions?: string[] | null;
  includeMetadata?: boolean;
}

export class TeamActivityRepository extends TrailBaseRepository<Database, 'team_activity_logs'> {
  constructor(trailbaseClient: any = null) {
    super('team_activity_logs', trailbaseClient);
  }

  /**
   * Log team activity
   * @param activityData - Activity data
   * @param teamId - Team ID
   * @param userId - User ID
   * @returns Created activity log
   */
  public async logActivity(
    activityData: ActivityData,
    teamId: string,
    userId: string
  ): Promise<TeamActivityLog> {
    return withErrorHandling(async () => {
      const {
        action,
        resourceType = null,
        resourceId = null,
        metadata = {},
        ipAddress = null,
        userAgent = null,
        sessionId = null
      } = activityData;

      if (!action || action.trim().length === 0) {
        throw createValidationError('Action is required for activity logging');
      }

      const activityRecord: NewTeamActivityLog = {
        id: randomUUID(), // Generate ID
        team_id: teamId,
        user_id: userId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        metadata: JSON.stringify(metadata),
        ip_address: ipAddress,
        user_agent: userAgent,
        session_id: sessionId,
        created_at: Math.floor(Date.now() / 1000)
      };

      return await this.createForTeam(teamId, activityRecord);
    }, 'TeamActivityRepository.logActivity');
  }

  /**
   * Get recent activities for team
   * @param teamId - Team ID
   * @param options - Query options
   * @returns Activity logs
   */
  public async getRecentActivities(
    teamId: string,
    options: ActivityQueryOptions = {}
  ): Promise<EnhancedActivityLog[]> {
    return withErrorHandling(async () => {
      const {
        limit = 50,
        offset = 0,
        hours = 24,
        actions = null,
        userId = null,
        includeUser = true
      } = options;

      await this.ensureConnection();

      let query = `
        SELECT 
          tal.*
          ${includeUser ? ', u.display_name, u.email' : ''}
        FROM team_activity_logs tal
        ${includeUser ? 'LEFT JOIN users u ON tal.user_id = u.uid' : ''}
        WHERE tal.team_id = $1
        AND tal.created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${hours} hours')
      `;

      const params: any[] = [teamId];

      if (actions && actions.length > 0) {
        query += ` AND tal.action = ANY($${params.length + 1})`;
        params.push(actions);
      }

      if (userId) {
        query += ` AND tal.user_id = $${params.length + 1}`;
        params.push(userId);
      }

      query += ` ORDER BY tal.created_at DESC LIMIT ${limit} OFFSET ${offset}`;

      const result = await this.client.query(query, params);
      return (result.rows || []).map((row: any) => ({
        ...row,
        metadata: row.metadata ? JSON.parse(row.metadata) : {}
      }));
    }, 'TeamActivityRepository.getRecentActivities');
  }

  /**
   * Get activity summary by action type
   * @param teamId - Team ID
   * @param options - Query options
   * @returns Activity summary
   */
  public async getActivitySummary(
    teamId: string,
    options: Pick<ActivityQueryOptions, 'hours' | 'days'> = {}
  ): Promise<ActivitySummary[]> {
    return withErrorHandling(async () => {
      const { hours = 24, days = null } = options;
      
      await this.ensureConnection();

      const timeCondition = days 
        ? `tal.created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${days} days')`
        : `tal.created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${hours} hours')`;

      const query = `
        SELECT 
          action,
          COUNT(*) as count,
          COUNT(DISTINCT user_id) as unique_users,
          MIN(created_at) as first_occurrence,
          MAX(created_at) as last_occurrence
        FROM team_activity_logs tal
        WHERE team_id = $1 AND ${timeCondition}
        GROUP BY action
        ORDER BY count DESC
      `;

      const result = await this.client.query(query, [teamId]);
      return (result.rows || []) as ActivitySummary[];
    }, 'TeamActivityRepository.getActivitySummary');
  }

  /**
   * Get user activity in team
   * @param teamId - Team ID
   * @param userId - User ID
   * @param options - Query options
   * @returns User activities
   */
  public async getUserActivity(
    teamId: string,
    userId: string,
    options: Pick<ActivityQueryOptions, 'limit' | 'days' | 'actions'> = {}
  ): Promise<EnhancedActivityLog[]> {
    return withErrorHandling(async () => {
      const { limit = 100, days = 7, actions = null } = options;

      let query = `
        SELECT * FROM team_activity_logs 
        WHERE team_id = $1 AND user_id = $2
        AND created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${days} days')
      `;

      const params: any[] = [teamId, userId];

      if (actions && actions.length > 0) {
        query += ` AND action = ANY($${params.length + 1})`;
        params.push(actions);
      }

      query += ` ORDER BY created_at DESC LIMIT ${limit}`;

      const result = await this.client.query(query, params);
      return (result.rows || []).map((row: any) => ({
        ...row,
        metadata: row.metadata ? JSON.parse(row.metadata) : {}
      }));
    }, 'TeamActivityRepository.getUserActivity');
  }

  /**
   * Get resource activity
   * @param teamId - Team ID
   * @param resourceType - Resource type
   * @param resourceId - Resource ID
   * @param options - Query options
   * @returns Resource activities
   */
  public async getResourceActivity(
    teamId: string,
    resourceType: string,
    resourceId: string,
    options: Pick<ActivityQueryOptions, 'limit' | 'includeUser'> = {}
  ): Promise<EnhancedActivityLog[]> {
    return withErrorHandling(async () => {
      const { limit = 50, includeUser = true } = options;

      await this.ensureConnection();

      const query = `
        SELECT 
          tal.*
          ${includeUser ? ', u.display_name, u.email' : ''}
        FROM team_activity_logs tal
        ${includeUser ? 'LEFT JOIN users u ON tal.user_id = u.uid' : ''}
        WHERE tal.team_id = $1 
        AND tal.resource_type = $2 
        AND tal.resource_id = $3
        ORDER BY tal.created_at DESC
        LIMIT ${limit}
      `;

      const result = await this.client.query(query, [teamId, resourceType, resourceId]);
      return (result.rows || []).map((row: any) => ({
        ...row,
        metadata: row.metadata ? JSON.parse(row.metadata) : {}
      }));
    }, 'TeamActivityRepository.getResourceActivity');
  }

  /**
   * Search activities
   * @param teamId - Team ID
   * @param searchTerm - Search term
   * @param options - Search options
   * @returns Search results
   */
  public async searchActivities(
    teamId: string,
    searchTerm: string,
    options: Pick<ActivityQueryOptions, 'limit' | 'actions' | 'resourceTypes'> = {}
  ): Promise<EnhancedActivityLog[]> {
    return withErrorHandling(async () => {
      const { limit = 50, actions = null, resourceTypes = null } = options;

      if (!searchTerm || searchTerm.trim().length === 0) {
        throw createValidationError('Search term is required');
      }

      await this.ensureConnection();

      let query = `
        SELECT tal.*, u.display_name, u.email
        FROM team_activity_logs tal
        LEFT JOIN users u ON tal.user_id = u.uid
        WHERE tal.team_id = $1
        AND (
          tal.action ILIKE $2
          OR tal.metadata::text ILIKE $2
          OR u.display_name ILIKE $2
          OR u.email ILIKE $2
        )
      `;

      const params: any[] = [teamId, `%${searchTerm}%`];

      if (actions && actions.length > 0) {
        query += ` AND tal.action = ANY($${params.length + 1})`;
        params.push(actions);
      }

      if (resourceTypes && resourceTypes.length > 0) {
        query += ` AND tal.resource_type = ANY($${params.length + 1})`;
        params.push(resourceTypes);
      }

      query += ` ORDER BY tal.created_at DESC LIMIT ${limit}`;

      const result = await this.client.query(query, params);
      return (result.rows || []).map((row: any) => ({
        ...row,
        metadata: row.metadata ? JSON.parse(row.metadata) : {}
      }));
    }, 'TeamActivityRepository.searchActivities');
  }

  /**
   * Get activity timeline
   * @param teamId - Team ID
   * @param options - Timeline options
   * @returns Activity timeline
   */
  public async getActivityTimeline(
    teamId: string,
    options: TimelineOptions = {}
  ): Promise<TimelineEntry[]> {
    return withErrorHandling(async () => {
      const { 
        startDate = null, 
        endDate = null, 
        groupBy = 'hour',
        actions = null 
      } = options;

      await this.ensureConnection();

      let timeFormat: string;
      let timeCondition = '';
      
      switch (groupBy) {
        case 'hour':
          timeFormat = "date_trunc('hour', to_timestamp(created_at))";
          break;
        case 'day':
          timeFormat = "date_trunc('day', to_timestamp(created_at))";
          break;
        case 'week':
          timeFormat = "date_trunc('week', to_timestamp(created_at))";
          break;
        default:
          timeFormat = "date_trunc('hour', to_timestamp(created_at))";
      }

      if (startDate && endDate) {
        timeCondition = `AND created_at >= EXTRACT(EPOCH FROM '${startDate}'::timestamp) 
                       AND created_at <= EXTRACT(EPOCH FROM '${endDate}'::timestamp)`;
      } else {
        // Default to last 7 days
        timeCondition = `AND created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days')`;
      }

      let query = `
        SELECT 
          ${timeFormat} as time_bucket,
          action,
          COUNT(*) as count
        FROM team_activity_logs
        WHERE team_id = $1 ${timeCondition}
      `;

      const params: any[] = [teamId];

      if (actions && actions.length > 0) {
        query += ` AND action = ANY($${params.length + 1})`;
        params.push(actions);
      }

      query += ` 
        GROUP BY time_bucket, action
        ORDER BY time_bucket DESC, count DESC
      `;

      const result = await this.client.query(query, params);
      return (result.rows || []) as TimelineEntry[];
    }, 'TeamActivityRepository.getActivityTimeline');
  }

  /**
   * Clean old activities (data retention)
   * @param teamId - Team ID
   * @param retentionDays - Days to retain
   * @returns Number of deleted records
   */
  public async cleanOldActivities(teamId: string, retentionDays: number = 90): Promise<number> {
    return withErrorHandling(async () => {
      if (retentionDays < 1) {
        throw createValidationError('Retention days must be at least 1');
      }

      await this.ensureConnection();

      const query = `
        DELETE FROM team_activity_logs 
        WHERE team_id = $1 
        AND created_at < EXTRACT(EPOCH FROM NOW() - INTERVAL '${retentionDays} days')
      `;

      const result = await this.client.query(query, [teamId]);
      return (result as any)?.rowCount || 0;
    }, 'TeamActivityRepository.cleanOldActivities');
  }

  /**
   * Export activities to CSV format
   * @param teamId - Team ID
   * @param options - Export options
   * @returns CSV data
   */
  public async exportActivities(teamId: string, options: ExportOptions = {}): Promise<string> {
    return withErrorHandling(async () => {
      const { 
        startDate = null, 
        endDate = null,
        actions = null,
        includeMetadata = false 
      } = options;

      const where: Record<string, any> = {};

      if (startDate) {
        where.created_at = { '>=': Math.floor(new Date(startDate).getTime() / 1000) };
      }

      if (endDate) {
        const endTimestamp = Math.floor(new Date(endDate).getTime() / 1000);
        if (where.created_at) {
          where.created_at['<='] = endTimestamp;
        } else {
          where.created_at = { '<=': endTimestamp };
        }
      }

      if (actions && actions.length > 0) {
        where.action = { 'in': actions };
      }

      const activities = await this.find({
        teamId,
        where,
        orderBy: 'created_at DESC',
        limit: 10000 // Reasonable export limit
      });

      // Convert to CSV
      const headers = [
        'ID', 'Team ID', 'User ID', 'Action', 'Resource Type', 'Resource ID',
        'IP Address', 'User Agent', 'Created At', 'Session ID'
      ];

      if (includeMetadata) {
        headers.push('Metadata');
      }

      const csvRows = [headers.join(',')];

      for (const activity of activities) {
        const row = [
          activity.id,
          activity.team_id,
          activity.user_id,
          activity.action,
          activity.resource_type || '',
          activity.resource_id || '',
          activity.ip_address || '',
          activity.user_agent || '',
          new Date(activity.created_at * 1000).toISOString(),
          activity.session_id || ''
        ];

        if (includeMetadata) {
          row.push(activity.metadata || '{}');
        }

        csvRows.push(row.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','));
      }

      return csvRows.join('\n');
    }, 'TeamActivityRepository.exportActivities');
  }

  /**
   * Get activity count by action type
   * @param teamId - Team ID
   * @param actionType - Action type to count
   * @param options - Options for time filtering
   * @returns Activity count
   */
  public async getActivityCount(
    teamId: string,
    actionType: string,
    options: Pick<ActivityQueryOptions, 'hours' | 'days'> = {}
  ): Promise<number> {
    return withErrorHandling(async () => {
      const { hours = 24, days = null } = options;

      const timeCondition = days 
        ? `created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${days} days')`
        : `created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${hours} hours')`;

      const query = `
        SELECT COUNT(*) as count
        FROM team_activity_logs
        WHERE team_id = $1 AND action = $2 AND ${timeCondition}
      `;

      const result = await this.client.query(query, [teamId, actionType]);
      return parseInt((result.rows[0] as any)?.count || '0');
    }, 'TeamActivityRepository.getActivityCount');
  }

  /**
   * Get most active users in team
   * @param teamId - Team ID
   * @param options - Query options
   * @returns Most active users with activity counts
   */
  public async getMostActiveUsers(
    teamId: string,
    options: Pick<ActivityQueryOptions, 'limit' | 'days'> = {}
  ): Promise<Array<{ user_id: string; display_name?: string; activity_count: number }>> {
    return withErrorHandling(async () => {
      const { limit = 10, days = 7 } = options;

      await this.ensureConnection();

      const query = `
        SELECT 
          tal.user_id,
          u.display_name,
          COUNT(*) as activity_count
        FROM team_activity_logs tal
        LEFT JOIN users u ON tal.user_id = u.uid
        WHERE tal.team_id = $1
        AND tal.created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '${days} days')
        GROUP BY tal.user_id, u.display_name
        ORDER BY activity_count DESC
        LIMIT ${limit}
      `;

      const result = await this.client.query(query, [teamId]);
      return (result.rows || []) as { user_id: string; display_name?: string; activity_count: number; }[];
    }, 'TeamActivityRepository.getMostActiveUsers');
  }

  /**
   * Batch log multiple activities
   * @param activities - Array of activity data
   * @param teamId - Team ID
   * @returns Created activity logs
   */
  public async batchLogActivities(
    activities: Array<ActivityData & { userId: string }>,
    teamId: string
  ): Promise<TeamActivityLog[]> {
    return withErrorHandling(async () => {
      if (!activities || activities.length === 0) {
        return [];
      }

      const activityRecords: NewTeamActivityLog[] = activities.map(activity => ({
        id: randomUUID(),
        team_id: teamId,
        user_id: activity.userId,
        action: activity.action,
        resource_type: activity.resourceType || null,
        resource_id: activity.resourceId || null,
        metadata: JSON.stringify(activity.metadata || {}),
        ip_address: activity.ipAddress || null,
        user_agent: activity.userAgent || null,
        session_id: activity.sessionId || null,
        created_at: Math.floor(Date.now() / 1000)
      }));

      return await this.bulkCreate(activityRecords, teamId);
    }, 'TeamActivityRepository.batchLogActivities');
  }
}

export default TeamActivityRepository;