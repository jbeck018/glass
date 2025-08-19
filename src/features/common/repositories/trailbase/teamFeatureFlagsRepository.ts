/**
 * Team Feature Flags Repository
 * Handles feature flag management with TrailBase
 */

// TypeScript errors suppressed during migration
import { randomUUID } from 'crypto';
import TrailBaseRepository from './baseRepository';
import type { TeamFeatureFlag, NewTeamFeatureFlag, TeamFeatureFlagUpdate, Database } from '@mindstream/types';
import { withErrorHandling, createValidationError, createNotFoundError } from '@mindstream/types';

// Feature flag data interface
interface FeatureFlagData {
  enabled?: boolean;
  config?: Record<string, any>;
  rolloutPercentage?: number;
  targetUsers?: string[];
}

// Enhanced feature flag with parsed fields
interface EnhancedFeatureFlag extends Omit<TeamFeatureFlag, 'config' | 'target_users'> {
  config: Record<string, any>;
  target_users: string[];
  meta?: {
    isEnabled: boolean;
    hasTargetUsers: boolean;
    isPartialRollout: boolean;
  };
}

// User features result
interface UserFeatures {
  [featureKey: string]: {
    enabled: boolean;
    config: Record<string, any>;
    rolloutPercentage: number;
  };
}

// Bulk operation result
interface BulkOperationResult {
  featureKey: string;
  success: boolean;
  flag?: TeamFeatureFlag;
  error?: string;
}

// Feature flag template
interface FeatureFlagTemplate {
  name: string;
  features: Record<string, FeatureFlagData>;
}

// Database query result types
interface FeatureFlagStatsRow {
  total_flags: string | number;
  enabled_flags: string | number;
  partial_rollout_flags: string | number;
  targeted_flags: string | number;
  avg_rollout_percentage: string | number;
}

interface RecentUpdatesRow {
  recent_updates: string | number;
}

// Feature flag statistics
interface FeatureFlagStats {
  total: number;
  enabled: number;
  disabled: number;
  partialRollout: number;
  targeted: number;
  averageRolloutPercentage: number;
  recentUpdates: number;
}

// Export data structure
interface ExportData {
  teamId: string;
  exportedAt: string;
  flags: Record<string, {
    enabled: boolean;
    config: Record<string, any>;
    rolloutPercentage: number;
    targetUsers: string[];
  }>;
}

// Import result
interface ImportResult {
  imported: number;
  errors: Array<{ featureKey: string; error: string }>;
  flags: BulkOperationResult[];
}

// Query options for feature flags
interface FeatureFlagQueryOptions {
  enabledOnly?: boolean;
  includeMeta?: boolean;
  limit?: number;
}

// Export options
interface ExportOptions {
  format?: 'json' | 'csv';
  enabledOnly?: boolean;
}

// Import data structure
interface ImportData {
  flags: Record<string, FeatureFlagData>;
}

export class TeamFeatureFlagsRepository extends TrailBaseRepository<Database, 'team_feature_flags'> {
  constructor(trailbaseClient: any = null) {
    super('team_feature_flags', trailbaseClient);
  }

  /**
   * Create or update a feature flag
   * @param teamId - Team ID
   * @param featureKey - Feature key
   * @param flagData - Flag configuration
   * @param userId - User ID
   * @returns Feature flag record
   */
  public async setFeatureFlag(
    teamId: string,
    featureKey: string,
    flagData: FeatureFlagData,
    userId: string
  ): Promise<TeamFeatureFlag> {
    return withErrorHandling(async () => {
      if (!featureKey || featureKey.trim().length === 0) {
        throw createValidationError('Feature key is required');
      }

      const {
        enabled = false,
        config = {},
        rolloutPercentage = 100,
        targetUsers = []
      } = flagData;

      if (rolloutPercentage < 0 || rolloutPercentage > 100) {
        throw createValidationError('Rollout percentage must be between 0 and 100');
      }

      // Check if flag already exists
      const existing = await this.getFeatureFlag(teamId, featureKey);
      
      const flagRecord: Partial<NewTeamFeatureFlag> = {
        feature_key: featureKey,
        enabled: enabled ? 1 : 0,
        config: JSON.stringify(config),
        rollout_percentage: rolloutPercentage,
        target_users: JSON.stringify(targetUsers),
        updated_at: Math.floor(Date.now() / 1000)
      };

      if (existing) {
        // Update existing flag
        const updated = await this.updateForTeam(teamId, existing.id, flagRecord as TeamFeatureFlagUpdate);
        if (!updated) {
          throw new Error('Failed to update feature flag');
        }
        return updated;
      } else {
        // Create new flag
        const newFlag: NewTeamFeatureFlag = {
          id: randomUUID(),
          team_id: teamId,
          feature_key: featureKey,
          enabled: enabled ? 1 : 0,
          config: JSON.stringify(config),
          rollout_percentage: rolloutPercentage,
          target_users: JSON.stringify(targetUsers),
          created_at: Math.floor(Date.now() / 1000),
          updated_at: Math.floor(Date.now() / 1000),
          created_by: userId
        };

        return await this.createForTeam(teamId, newFlag);
      }
    }, 'TeamFeatureFlagsRepository.setFeatureFlag');
  }

  /**
   * Get a specific feature flag
   * @param teamId - Team ID
   * @param featureKey - Feature key
   * @returns Feature flag record
   */
  public async getFeatureFlag(teamId: string, featureKey: string): Promise<EnhancedFeatureFlag | null> {
    return withErrorHandling(async () => {
      if (!featureKey) {
        throw createValidationError('Feature key is required');
      }

      const results = await this.findByTeam(teamId, {
        where: { feature_key: featureKey },
        limit: 1
      });

      const flag = results[0] || null;
      if (flag) {
        // Parse JSON fields
        return {
          ...flag,
          config: flag.config ? JSON.parse(flag.config) : {},
          target_users: flag.target_users ? JSON.parse(flag.target_users) : []
        };
      }

      return null;
    }, 'TeamFeatureFlagsRepository.getFeatureFlag');
  }

  /**
   * Get all feature flags for a team
   * @param teamId - Team ID
   * @param options - Query options
   * @returns Feature flags array
   */
  public async getTeamFeatureFlags(
    teamId: string,
    options: FeatureFlagQueryOptions = {}
  ): Promise<EnhancedFeatureFlag[]> {
    return withErrorHandling(async () => {
      const { enabledOnly = false, includeMeta = true } = options;

      const whereConditions: Record<string, any> = {};
      if (enabledOnly) {
        whereConditions.enabled = 1;
      }

      const flags = await this.findByTeam(teamId, {
        where: whereConditions,
        orderBy: 'feature_key ASC'
      });

      // Parse JSON fields and add metadata
      return flags.map(flag => {
        const enhanced: EnhancedFeatureFlag = {
          ...flag,
          config: flag.config ? JSON.parse(flag.config) : {},
          target_users: flag.target_users ? JSON.parse(flag.target_users) : []
        };

        if (includeMeta) {
          enhanced.meta = {
            isEnabled: flag.enabled === 1,
            hasTargetUsers: enhanced.target_users.length > 0,
            isPartialRollout: flag.rollout_percentage < 100
          };
        }

        return enhanced;
      });
    }, 'TeamFeatureFlagsRepository.getTeamFeatureFlags');
  }

  /**
   * Check if feature is enabled for a user
   * @param teamId - Team ID
   * @param featureKey - Feature key
   * @param userId - User ID
   * @returns Whether feature is enabled
   */
  public async isFeatureEnabled(teamId: string, featureKey: string, userId: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (!userId) {
        throw createValidationError('User ID is required');
      }

      const flag = await this.getFeatureFlag(teamId, featureKey);
      
      if (!flag || !flag.enabled) {
        return false;
      }

      // Check if user is specifically targeted
      if (flag.target_users && flag.target_users.length > 0) {
        return flag.target_users.includes(userId);
      }

      // Check rollout percentage
      if (flag.rollout_percentage < 100) {
        // Use consistent hash based on user ID and feature key
        const hash = this.hashUserFeature(userId, featureKey);
        const userPercentile = hash % 100;
        return userPercentile < flag.rollout_percentage;
      }

      return true;
    }, 'TeamFeatureFlagsRepository.isFeatureEnabled');
  }

  /**
   * Get feature flags for a specific user
   * @param teamId - Team ID
   * @param userId - User ID
   * @returns Enabled features for user
   */
  public async getUserFeatures(teamId: string, userId: string): Promise<UserFeatures> {
    return withErrorHandling(async () => {
      if (!userId) {
        throw createValidationError('User ID is required');
      }

      const allFlags = await this.getTeamFeatureFlags(teamId, { enabledOnly: true });
      const userFeatures: UserFeatures = {};

      for (const flag of allFlags) {
        const isEnabled = await this.isFeatureEnabled(teamId, flag.feature_key, userId);
        if (isEnabled) {
          userFeatures[flag.feature_key] = {
            enabled: true,
            config: flag.config,
            rolloutPercentage: flag.rollout_percentage
          };
        }
      }

      return userFeatures;
    }, 'TeamFeatureFlagsRepository.getUserFeatures');
  }

  /**
   * Bulk enable/disable features
   * @param teamId - Team ID
   * @param featureKeys - Array of feature keys
   * @param enabled - Whether to enable or disable
   * @param userId - User ID
   * @returns Updated feature flags
   */
  public async bulkToggleFeatures(
    teamId: string,
    featureKeys: string[],
    enabled: boolean,
    userId: string
  ): Promise<BulkOperationResult[]> {
    return withErrorHandling(async () => {
      if (!featureKeys || featureKeys.length === 0) {
        throw createValidationError('Feature keys array is required');
      }

      const results: BulkOperationResult[] = [];

      for (const featureKey of featureKeys) {
        try {
          const result = await this.setFeatureFlag(teamId, featureKey, { enabled }, userId);
          results.push({ featureKey, success: true, flag: result });
        } catch (error: any) {
          results.push({ featureKey, success: false, error: error.message });
        }
      }

      return results;
    }, 'TeamFeatureFlagsRepository.bulkToggleFeatures');
  }

  /**
   * Create feature flag template
   * @param teamId - Team ID
   * @param template - Template data
   * @param userId - User ID
   * @returns Created feature flags
   */
  public async createFeatureTemplate(
    teamId: string,
    template: FeatureFlagTemplate,
    userId: string
  ): Promise<BulkOperationResult[]> {
    return withErrorHandling(async () => {
      if (!template.features || Object.keys(template.features).length === 0) {
        throw createValidationError('Template features are required');
      }

      const results: BulkOperationResult[] = [];

      for (const [featureKey, config] of Object.entries(template.features)) {
        try {
          const flag = await this.setFeatureFlag(teamId, featureKey, config, userId);
          results.push({ featureKey, success: true, flag });
        } catch (error: any) {
          results.push({ featureKey, success: false, error: error.message });
        }
      }

      return results;
    }, 'TeamFeatureFlagsRepository.createFeatureTemplate');
  }

  /**
   * Get feature flag usage statistics
   * @param teamId - Team ID
   * @param options - Query options
   * @returns Usage statistics
   */
  public async getFeatureFlagStats(
    teamId: string,
    options: { days?: number } = {}
  ): Promise<FeatureFlagStats> {
    return withErrorHandling(async () => {
      await this.ensureConnection();

      const { days = 30 } = options;

      const statsQuery = `
        SELECT 
          COUNT(*) as total_flags,
          COUNT(CASE WHEN enabled = 1 THEN 1 END) as enabled_flags,
          COUNT(CASE WHEN rollout_percentage < 100 THEN 1 END) as partial_rollout_flags,
          COUNT(CASE WHEN target_users IS NOT NULL AND target_users != '[]' THEN 1 END) as targeted_flags,
          AVG(rollout_percentage) as avg_rollout_percentage
        FROM team_feature_flags
        WHERE team_id = $1
      `;

      const recentQuery = `
        SELECT COUNT(*) as recent_updates
        FROM team_feature_flags
        WHERE team_id = $1 
        AND updated_at >= ${Math.floor(Date.now() / 1000) - (days * 24 * 60 * 60)}
      `;

      const [stats, recent] = await Promise.all([
        this.client.query(statsQuery, [teamId]),
        this.client.query(recentQuery, [teamId])
      ]);

      const statsRow = stats.rows[0] as FeatureFlagStatsRow;
      const recentRow = recent.rows[0] as RecentUpdatesRow;

      return {
        total: parseInt(String(statsRow.total_flags)) || 0,
        enabled: parseInt(String(statsRow.enabled_flags)) || 0,
        disabled: (parseInt(String(statsRow.total_flags)) || 0) - (parseInt(String(statsRow.enabled_flags)) || 0),
        partialRollout: parseInt(String(statsRow.partial_rollout_flags)) || 0,
        targeted: parseInt(String(statsRow.targeted_flags)) || 0,
        averageRolloutPercentage: parseFloat(String(statsRow.avg_rollout_percentage)) || 0,
        recentUpdates: parseInt(String(recentRow.recent_updates)) || 0
      };
    }, 'TeamFeatureFlagsRepository.getFeatureFlagStats');
  }

  /**
   * Search feature flags
   * @param teamId - Team ID
   * @param searchTerm - Search term
   * @param options - Search options
   * @returns Search results
   */
  public async searchFeatureFlags(
    teamId: string,
    searchTerm: string,
    options: Pick<FeatureFlagQueryOptions, 'enabledOnly' | 'limit'> = {}
  ): Promise<TeamFeatureFlag[]> {
    return withErrorHandling(async () => {
      if (!searchTerm || searchTerm.trim().length === 0) {
        throw createValidationError('Search term is required');
      }

      const { enabledOnly = false, limit = 50 } = options;

      await this.ensureConnection();

      let query = `
        SELECT * FROM team_feature_flags
        WHERE team_id = $1
        AND (
          feature_key ILIKE $2
          OR config::text ILIKE $2
        )
      `;

      const params: any[] = [teamId, `%${searchTerm}%`];

      if (enabledOnly) {
        query += ` AND enabled = 1`;
      }

      query += ` ORDER BY feature_key ASC LIMIT ${limit}`;

      const result = await this.client.query(query, params);
      return (result.rows || []).map((flag: any): TeamFeatureFlag => ({
        ...flag,
        config: flag.config ? JSON.parse(flag.config) : {},
        target_users: flag.target_users ? JSON.parse(flag.target_users) : []
      }));
    }, 'TeamFeatureFlagsRepository.searchFeatureFlags');
  }

  /**
   * Export feature flags
   * @param teamId - Team ID
   * @param options - Export options
   * @returns Export data
   */
  public async exportFeatureFlags(
    teamId: string,
    options: ExportOptions = {}
  ): Promise<ExportData | string> {
    return withErrorHandling(async () => {
      const { format = 'json', enabledOnly = false } = options;

      const flags = await this.getTeamFeatureFlags(teamId, { enabledOnly });

      if (format === 'json') {
        return {
          teamId,
          exportedAt: new Date().toISOString(),
          flags: flags.reduce((acc: Record<string, any>, flag) => {
            acc[flag.feature_key] = {
              enabled: flag.enabled === 1,
              config: flag.config,
              rolloutPercentage: flag.rollout_percentage,
              targetUsers: flag.target_users
            };
            return acc;
          }, {})
        };
      }

      if (format === 'csv') {
        const headers = ['Feature Key', 'Enabled', 'Rollout %', 'Config', 'Target Users', 'Created At', 'Updated At'];
        const rows = [headers.join(',')];

        flags.forEach(flag => {
          const row = [
            flag.feature_key,
            flag.enabled === 1 ? 'true' : 'false',
            flag.rollout_percentage.toString(),
            JSON.stringify(flag.config),
            JSON.stringify(flag.target_users),
            new Date(flag.created_at * 1000).toISOString(),
            new Date(flag.updated_at * 1000).toISOString()
          ];
          rows.push(row.map(field => `"${String(field).replace(/"/g, '""')}"`).join(','));
        });

        return rows.join('\n');
      }

      throw createValidationError(`Unsupported export format: ${format}`);
    }, 'TeamFeatureFlagsRepository.exportFeatureFlags');
  }

  /**
   * Import feature flags
   * @param teamId - Team ID
   * @param data - Import data
   * @param userId - User ID
   * @returns Import results
   */
  public async importFeatureFlags(
    teamId: string,
    data: ImportData,
    userId: string
  ): Promise<ImportResult> {
    return withErrorHandling(async () => {
      if (!data.flags || Object.keys(data.flags).length === 0) {
        throw createValidationError('Import data flags are required');
      }

      const results: ImportResult = {
        imported: 0,
        errors: [],
        flags: []
      };

      for (const [featureKey, config] of Object.entries(data.flags)) {
        try {
          const flag = await this.setFeatureFlag(teamId, featureKey, config, userId);
          results.imported++;
          results.flags.push({ featureKey, success: true, flag });
        } catch (error: any) {
          results.errors.push({ featureKey, error: error.message });
        }
      }

      return results;
    }, 'TeamFeatureFlagsRepository.importFeatureFlags');
  }

  /**
   * Delete feature flag
   * @param teamId - Team ID
   * @param featureKey - Feature key
   * @returns Success status
   */
  public async deleteFeatureFlag(teamId: string, featureKey: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (!featureKey) {
        throw createValidationError('Feature key is required');
      }

      const flag = await this.getFeatureFlag(teamId, featureKey);
      if (!flag) {
        return false;
      }

      return await this.deleteForTeam(teamId, flag.id);
    }, 'TeamFeatureFlagsRepository.deleteFeatureFlag');
  }

  /**
   * Get feature flag history (if audit logging is enabled)
   * @param teamId - Team ID
   * @param featureKey - Feature key
   * @param options - Query options
   * @returns Feature flag history
   */
  public async getFeatureFlagHistory(
    teamId: string,
    featureKey: string,
    options: { limit?: number; days?: number } = {}
  ): Promise<EnhancedFeatureFlag[]> {
    return withErrorHandling(async () => {
      const { limit = 50, days = 30 } = options;

      // This would integrate with the audit logging system
      // For now, return the current flag
      const currentFlag = await this.getFeatureFlag(teamId, featureKey);
      return currentFlag ? [currentFlag] : [];
    }, 'TeamFeatureFlagsRepository.getFeatureFlagHistory');
  }

  /**
   * Get rollout analysis for a feature
   * @param teamId - Team ID
   * @param featureKey - Feature key
   * @returns Rollout analysis data
   */
  public async getFeatureRolloutAnalysis(
    teamId: string,
    featureKey: string
  ): Promise<{
    flag: EnhancedFeatureFlag | null;
    estimatedReach: number;
    targetedUsers: number;
    rolloutStage: 'disabled' | 'targeted' | 'partial' | 'full';
  }> {
    return withErrorHandling(async () => {
      const flag = await this.getFeatureFlag(teamId, featureKey);
      
      if (!flag) {
        return {
          flag: null,
          estimatedReach: 0,
          targetedUsers: 0,
          rolloutStage: 'disabled'
        };
      }

      let rolloutStage: 'disabled' | 'targeted' | 'partial' | 'full' = 'disabled';
      
      if (flag.enabled === 1) {
        if (flag.target_users.length > 0) {
          rolloutStage = 'targeted';
        } else if (flag.rollout_percentage < 100) {
          rolloutStage = 'partial';
        } else {
          rolloutStage = 'full';
        }
      }

      return {
        flag,
        estimatedReach: flag.rollout_percentage,
        targetedUsers: flag.target_users.length,
        rolloutStage
      };
    }, 'TeamFeatureFlagsRepository.getFeatureRolloutAnalysis');
  }

  /**
   * Create consistent hash for user-feature combination
   * @param userId - User ID
   * @param featureKey - Feature key
   * @returns Hash value
   * @private
   */
  private hashUserFeature(userId: string, featureKey: string): number {
    const str = `${userId}:${featureKey}`;
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash);
  }
}

export default TeamFeatureFlagsRepository;