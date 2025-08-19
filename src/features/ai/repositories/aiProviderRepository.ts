/**
 * AI Provider Repository - TrailBase Implementation
 * Manages custom and built-in AI provider configurations
 */

// TypeScript errors suppressed during migration
import { TrailBaseRepository } from '../../common/repositories/trailbase/baseRepository';
import encryptionService from '../../common/services/encryptionService';
import type { Database } from '@mindstream/types';

// =============================================================================
// Types and Interfaces
// =============================================================================

export interface AIProviderConfig {
  name: string;
  provider_type?: string;
  base_url: string;
  api_key: string;
  model_config?: Record<string, unknown>;
  is_active?: boolean;
  is_shared?: boolean;
}

export interface AIProviderUpdateData {
  name?: string;
  provider_type?: string;
  base_url?: string;
  api_key?: string;
  model_config?: Record<string, unknown>;
  is_active?: boolean;
  is_shared?: boolean;
}

export interface AIProvider {
  id: string;
  team_id: string;
  created_by: string;
  name: string;
  provider_type: string;
  base_url: string;
  api_key_encrypted?: string;
  api_key?: string; // Only present after decryption
  model_config: Record<string, unknown>;
  is_active: boolean;
  is_shared: boolean;
  health_status: 'unknown' | 'healthy' | 'unhealthy';
  health_details?: Record<string, unknown>;
  last_health_check?: Date | null;
  created_at: Date;
  updated_at: Date;
  created_by_name?: string;
  is_owner?: boolean;
}

// Database row type that matches the actual table structure
interface AIProviderRow {
  id: string;
  team_id: string;
  created_by: string;
  name: string;
  provider_type: string;
  base_url: string;
  api_key_encrypted?: string;
  model_config: string; // JSON string in database
  is_active: number | boolean;
  is_shared: number | boolean;
  health_status: string;
  health_details?: string; // JSON string in database
  last_health_check?: number | Date | null;
  created_at: number | Date;
  updated_at: number | Date;
  created_by_name?: string;
  is_owner?: boolean;
  usage_stats?: string; // JSON string in database
}

export interface ProviderFilters {
  is_active?: boolean;
  provider_type?: string;
  health_status?: string;
}

export interface HealthData {
  healthy: boolean;
  responseTime: number;
  error?: string;
  details?: Record<string, unknown>;
}

export interface UsageData {
  model_used?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  response_time_ms?: number;
  status?: 'success' | 'error';
  error_message?: string;
}

export interface ProviderUsageStats {
  total_requests: number;
  successful_requests: number;
  failed_requests: number;
  avg_response_time: number;
  total_tokens_used: number;
  total_prompt_tokens: number;
  total_completion_tokens: number;
  unique_users: number;
  models_used: number;
  success_rate: string;
  top_models: ModelUsageInfo[];
  top_users: UserUsageInfo[];
}

export interface ModelUsageInfo {
  model_used: string;
  usage_count: number;
  avg_response_time: number;
}

export interface UserUsageInfo {
  display_name: string;
  usage_count: number;
  tokens_used: number;
}

export interface TeamProviderStats {
  provider_name: string;
  provider_type: string;
  request_count: number;
  avg_response_time: number;
  total_tokens: number;
  active_users: number;
}

export type TimeRange = '1h' | '24h' | '7d' | '30d';

// =============================================================================
// AI Provider Repository Class
// =============================================================================

export class AIProviderRepository extends TrailBaseRepository<Database, 'ai_providers'> {
  constructor(trailbaseClient: any) {
    super('ai_providers', trailbaseClient);
  }

  /**
   * Create a custom AI provider
   */
  async createCustomProvider(
    teamId: string, 
    userId: string, 
    config: AIProviderConfig
  ): Promise<AIProvider> {
    const now = Date.now();
    const providerId = `provider_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const providerData = {
      id: providerId,
      team_id: teamId,
      created_by: userId,
      name: config.name,
      provider_type: config.provider_type || 'custom',
      base_url: config.base_url,
      api_key_encrypted: await encryptionService.encrypt(config.api_key),
      model_config: JSON.stringify(config.model_config || {}),
      is_active: config.is_active !== false ? 1 : 0,
      is_shared: config.is_shared || false ? 1 : 0,
      health_status: 'unknown' as const,
      created_at: now,
      updated_at: now
    };

    const createdProvider = await this.create(providerData, teamId, userId);
    return this.transformRowToProvider(createdProvider);
  }

  /**
   * Update AI provider
   */
  async updateProvider(
    providerId: string, 
    teamId: string, 
    userId: string, 
    updates: AIProviderUpdateData
  ): Promise<AIProvider> {
    const updateData: Record<string, unknown> = { ...updates };

    // Encrypt API key if being updated
    if (updates.api_key) {
      updateData.api_key_encrypted = await encryptionService.encrypt(updates.api_key);
      delete updateData.api_key;
    }

    // Update model_config as JSON string for database
    if (updates.model_config) {
      updateData.model_config = JSON.stringify(updates.model_config);
    }

    const updatedProvider = await this.update(providerId, updateData, teamId, userId);
    return this.transformRowToProvider(updatedProvider);
  }

  /**
   * Get provider with decrypted credentials
   */
  async getProviderWithCredentials(
    providerId: string, 
    teamId: string, 
    userId: string
  ): Promise<AIProvider | null> {
    const provider = await this.findById(providerId, teamId);
    if (!provider) return null;

    // Check access permissions
    if (!provider.is_shared && provider.created_by !== userId) {
      return null; // User doesn't have access to this provider
    }

    const transformedProvider = this.transformRowToProvider(provider);

    // Decrypt API key
    if (transformedProvider.api_key_encrypted && transformedProvider.api_key_encrypted !== null) {
      try {
        const decrypted = await encryptionService.decrypt(transformedProvider.api_key_encrypted);
        transformedProvider.api_key = decrypted ?? undefined;
      } catch (error) {
        console.error(`Failed to decrypt API key for provider ${providerId}:`, error);
        transformedProvider.api_key = undefined;
      }
    }

    return transformedProvider;
  }

  /**
   * Get available providers for a user in a team
   */
  async getAvailableProviders(
    teamId: string, 
    userId: string, 
    filters: ProviderFilters = {}
  ): Promise<AIProvider[]> {
    const whereConditions = ['team_id = $1'];
    const params: unknown[] = [teamId];
    let paramIndex = 2;

    // User can access shared providers or their own providers
    whereConditions.push(`(is_shared = true OR created_by = $${paramIndex})`);
    params.push(userId);
    paramIndex++;

    // Apply additional filters
    if (filters.is_active !== undefined) {
      whereConditions.push(`is_active = $${paramIndex}`);
      params.push(filters.is_active);
      paramIndex++;
    }

    if (filters.provider_type) {
      whereConditions.push(`provider_type = $${paramIndex}`);
      params.push(filters.provider_type);
      paramIndex++;
    }

    if (filters.health_status) {
      whereConditions.push(`health_status = $${paramIndex}`);
      params.push(filters.health_status);
      paramIndex++;
    }

    const result = await this.client.query(`
        SELECT 
            ap.*,
            u.display_name as created_by_name,
            CASE WHEN created_by = $2 THEN true ELSE false END as is_owner
        FROM ai_providers ap
        JOIN users u ON ap.created_by = u.id
        WHERE ${whereConditions.join(' AND ')}
        ORDER BY is_owner DESC, ap.is_shared DESC, ap.name ASC
    `, params);

    return result.rows.map(row => {
      const provider = this.transformRowToProvider(row);
      
      // Don't return encrypted API key in list views
      delete provider.api_key_encrypted;
      
      return provider;
    });
  }

  /**
   * Update provider health status
   */
  async updateHealth(providerId: string, healthData: HealthData): Promise<void> {
    const healthStatus = healthData.healthy ? 'healthy' : 'unhealthy';
    const healthDetails = {
      responseTime: healthData.responseTime,
      lastChecked: new Date().toISOString(),
      error: healthData.error,
      details: healthData.details
    };

    await this.client.query(`
        UPDATE ai_providers 
        SET 
            last_health_check = NOW(),
            health_status = $2,
            health_details = $3
        WHERE id = $1
    `, [providerId, healthStatus, JSON.stringify(healthDetails)]);
  }

  /**
   * Get provider usage analytics
   */
  async getProviderUsage(
    providerId: string, 
    timeRange: TimeRange = '24h'
  ): Promise<ProviderUsageStats> {
    const timeFilter = this.getTimeFilter(timeRange);
    
    const result = await this.client.query(`
        SELECT 
            COUNT(*) as total_requests,
            COUNT(CASE WHEN status = 'success' THEN 1 END) as successful_requests,
            COUNT(CASE WHEN status = 'error' THEN 1 END) as failed_requests,
            AVG(response_time_ms)::int as avg_response_time,
            SUM(total_tokens) as total_tokens_used,
            SUM(prompt_tokens) as total_prompt_tokens,
            SUM(completion_tokens) as total_completion_tokens,
            COUNT(DISTINCT user_id) as unique_users,
            COUNT(DISTINCT model_used) as models_used
        FROM provider_usage_logs
        WHERE provider_id = $1 AND created_at >= $2
    `, [providerId, timeFilter]);

    const stats = result.rows[0] as any;
    
    // Get top models used
    const topModels = await this.client.query(`
        SELECT 
            model_used,
            COUNT(*) as usage_count,
            AVG(response_time_ms)::int as avg_response_time
        FROM provider_usage_logs
        WHERE provider_id = $1 AND created_at >= $2 AND model_used IS NOT NULL
        GROUP BY model_used
        ORDER BY usage_count DESC
        LIMIT 5
    `, [providerId, timeFilter]);

    // Get top users
    const topUsers = await this.client.query(`
        SELECT 
            u.display_name,
            COUNT(*) as usage_count,
            SUM(total_tokens) as tokens_used
        FROM provider_usage_logs pul
        JOIN users u ON pul.user_id = u.id
        WHERE pul.provider_id = $1 AND pul.created_at >= $2
        GROUP BY u.id, u.display_name
        ORDER BY usage_count DESC
        LIMIT 5
    `, [providerId, timeFilter]);

    return {
      total_requests: parseInt(stats.total_requests),
      successful_requests: parseInt(stats.successful_requests),
      failed_requests: parseInt(stats.failed_requests),
      avg_response_time: stats.avg_response_time || 0,
      total_tokens_used: parseInt(stats.total_tokens_used || '0'),
      total_prompt_tokens: parseInt(stats.total_prompt_tokens || '0'),
      total_completion_tokens: parseInt(stats.total_completion_tokens || '0'),
      unique_users: parseInt(stats.unique_users),
      models_used: parseInt(stats.models_used),
      success_rate: stats.total_requests > 0 ? 
        (stats.successful_requests / stats.total_requests * 100).toFixed(2) : '0',
      top_models: topModels.rows as ModelUsageInfo[],
      top_users: topUsers.rows as UserUsageInfo[]
    };
  }

  /**
   * Log provider usage
   */
  async logUsage(
    providerId: string, 
    sessionId: string | null, 
    userId: string, 
    usageData: UsageData
  ): Promise<void> {
    try {
      await this.client.insert('provider_usage_logs', {
        provider_id: providerId,
        session_id: sessionId,
        user_id: userId,
        model_used: usageData.model_used,
        prompt_tokens: usageData.prompt_tokens || 0,
        completion_tokens: usageData.completion_tokens || 0,
        total_tokens: usageData.total_tokens || 0,
        response_time_ms: usageData.response_time_ms,
        status: usageData.status || 'success',
        error_message: usageData.error_message
      });
    } catch (error) {
      console.error('Failed to log provider usage:', error);
      // Don't throw - logging failure shouldn't break the main request
    }
  }

  /**
   * Get team provider statistics
   */
  async getTeamProviderStats(
    teamId: string, 
    timeRange: TimeRange = '30d'
  ): Promise<TeamProviderStats[]> {
    const timeFilter = this.getTimeFilter(timeRange);
    
    const result = await this.client.query(`
        SELECT 
            ap.name as provider_name,
            ap.provider_type,
            COUNT(pul.*) as request_count,
            AVG(pul.response_time_ms)::int as avg_response_time,
            SUM(pul.total_tokens) as total_tokens,
            COUNT(DISTINCT pul.user_id) as active_users
        FROM ai_providers ap
        LEFT JOIN provider_usage_logs pul ON ap.id = pul.provider_id 
            AND pul.created_at >= $2
        WHERE ap.team_id = $1 AND ap.is_active = true
        GROUP BY ap.id, ap.name, ap.provider_type
        ORDER BY request_count DESC
    `, [teamId, timeFilter]);

    return result.rows as TeamProviderStats[];
  }

  /**
   * Clean up old usage logs
   */
  async cleanupUsageLogs(retentionDays: number = 90): Promise<number> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const result = await this.client.query(
      'DELETE FROM provider_usage_logs WHERE created_at < $1',
      [cutoffDate]
    );

    return (result as any).rowCount || 0;
  }

  /**
   * Find providers needing health checks
   */
  async getProvidersForHealthCheck(intervalMinutes: number = 5): Promise<AIProvider[]> {
    const result = await this.client.query(`
        SELECT id, team_id, name, provider_type, base_url, api_key_encrypted, model_config
        FROM ai_providers
        WHERE is_active = true 
        AND (
            last_health_check IS NULL 
            OR last_health_check < NOW() - INTERVAL '${intervalMinutes} minutes'
        )
        LIMIT 50
    `);

    return result.rows.map(row => this.transformRowToProvider(row));
  }

  /**
   * Transform database row to AIProvider interface
   */
  private transformRowToProvider(row: any): AIProvider {
    // Parse model_config if it's a string
    let modelConfig: Record<string, unknown> = {};
    if (typeof row.model_config === 'string') {
      try {
        modelConfig = JSON.parse(row.model_config);
      } catch (error) {
        console.error(`Failed to parse model config for provider ${row.id}:`, error);
        modelConfig = {};
      }
    } else if (row.model_config && typeof row.model_config === 'object') {
      modelConfig = row.model_config;
    }

    // Parse health_details if it's a string
    let healthDetails: Record<string, unknown> | undefined;
    if (typeof row.health_details === 'string') {
      try {
        healthDetails = JSON.parse(row.health_details);
      } catch (error) {
        healthDetails = undefined;
      }
    } else if (row.health_details && typeof row.health_details === 'object') {
      healthDetails = row.health_details;
    }

    return {
      id: row.id,
      team_id: row.team_id,
      created_by: row.created_by,
      name: row.name,
      provider_type: row.provider_type,
      base_url: row.base_url,
      api_key_encrypted: row.api_key_encrypted,
      model_config: modelConfig,
      is_active: Boolean(row.is_active),
      is_shared: Boolean(row.is_shared),
      health_status: row.health_status as 'unknown' | 'healthy' | 'unhealthy',
      health_details: healthDetails,
      last_health_check: row.last_health_check ? new Date(row.last_health_check) : null,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
      created_by_name: row.created_by_name,
      is_owner: Boolean(row.is_owner)
    };
  }

  /**
   * Get time filter for queries
   */
  private getTimeFilter(timeRange: TimeRange): Date {
    const now = new Date();
    switch (timeRange) {
      case '1h':
        return new Date(now.getTime() - 60 * 60 * 1000);
      case '24h':
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
      case '7d':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      case '30d':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
    }
  }
}

export default AIProviderRepository;