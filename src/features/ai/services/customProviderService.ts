/**
 * Custom AI Provider Service
 * Manages custom AI provider lifecycle, health monitoring, and usage
 */

// TypeScript errors suppressed during migration
import { CustomAIProvider } from '../providers/customProvider';
import { AIProviderRepository } from '../repositories/aiProviderRepository';
import TeamRepository from '../../team/repositories/teamRepository';
import { TeamRole, AIMessageRole } from '@mindstream/types';

// =============================================================================
// Interface Definitions
// =============================================================================

interface ModelConfig extends Record<string, unknown> {
  models?: string[];
  default_model?: string;
  timeout?: number;
  headers?: Record<string, string>;
  endpoints?: Record<string, string>;
  parameters?: {
    temperature?: number;
    max_tokens?: number;
    top_p?: number;
    frequency_penalty?: number;
    presence_penalty?: number;
  };
}

interface ProviderConfig {
  id?: string;
  name: string;
  provider_type?: string;
  base_url: string;
  api_key: string;
  model_config?: Record<string, unknown>;
  is_active?: boolean;
  is_shared?: boolean;
}

interface ValidationResult {
  valid: boolean;
  errors: string[];
}

interface HealthCheckResult {
  healthy: boolean;
  responseTime: number;
  error?: string;
  endpoint?: string;
  details?: any;
  functionalTest?: any;
}

interface UsageData {
  model_used?: string;
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  response_time_ms?: number;
  status?: string;
  error_message?: string;
}

interface Provider {
  id: string;
  name: string;
  created_by: string;
  is_active: boolean;
  is_shared: boolean;
  base_url: string;
  api_key?: string;
  api_key_encrypted?: string;
  model_config?: Record<string, unknown>;
  provider_type: string;
}

interface UserRole {
  role: TeamRole;
  user_id: string;
  team_id: string;
}

interface ProviderWithStats extends Provider {
  usage_stats: any;
  can_edit: boolean;
}

interface ProviderUsage {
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
  top_models: any[];
  top_users: any[];
}

interface ProviderFilters {
  is_active?: boolean;
  provider_type?: string;
  health_status?: string;
}

interface AIRequestOptions {
  model?: string;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  [key: string]: any;
}

interface StreamingOptions extends AIRequestOptions {
  stream?: boolean;
}

// =============================================================================
// Service Implementation
// =============================================================================

export class CustomProviderService {
  private providerRepo: AIProviderRepository;
  private teamRepo: TeamRepository;
  private providerInstances: Map<string, CustomAIProvider>;
  private healthCheckInterval: number;
  private healthCheckTimer: NodeJS.Timeout | null;

  constructor(
    providerRepository?: AIProviderRepository,
    teamRepository?: TeamRepository
  ) {
    this.providerRepo = providerRepository || new AIProviderRepository(null);
    this.teamRepo = teamRepository || new TeamRepository();
    this.providerInstances = new Map(); // Cache for provider instances
    this.healthCheckInterval = 5 * 60 * 1000; // 5 minutes
    this.healthCheckTimer = null;
    this.startHealthChecking();
  }

  /**
   * Create a custom AI provider
   * @param teamId - Team ID
   * @param userId - User ID creating the provider
   * @param config - Provider configuration
   * @returns Created provider with health status
   */
  public async createCustomProvider(
    teamId: string,
    userId: string,
    config: ProviderConfig
  ): Promise<Provider & { healthCheck: HealthCheckResult; canEdit: boolean }> {
    // Validate user permissions
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole || !['admin', 'member'].includes(userRole.role)) {
      throw new Error('Insufficient permissions to create AI providers');
    }

    // Validate configuration
    const validation = await this.validateProviderConfig(config);
    if (!validation.valid) {
      throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
    }

    // Test connection before creating
    const healthCheck = await this.testProviderConnection(config);
    console.log(`Provider health check result:`, {
      name: config.name,
      healthy: healthCheck.healthy,
      responseTime: healthCheck.responseTime
    });

    // Create provider record
    const provider = await this.providerRepo.createCustomProvider(teamId, userId, config);

    // Store initial health status
    await this.providerRepo.updateHealth(provider.id, healthCheck);

    // Log creation event
    console.log(`Custom provider created: ${provider.name} (${provider.id}) by user ${userId}`);

    return {
      ...provider,
      healthCheck,
      canEdit: true // Creator can always edit
    };
  }

  /**
   * Update an existing provider
   * @param providerId - Provider ID
   * @param teamId - Team ID
   * @param userId - User ID making the update
   * @param updates - Update data
   * @returns Updated provider
   */
  public async updateProvider(
    providerId: string,
    teamId: string,
    userId: string,
    updates: Partial<ProviderConfig>
  ): Promise<Provider> {
    const provider = await this.providerRepo.findById(providerId, teamId);
    if (!provider) {
      throw new Error('Provider not found');
    }

    // Check permissions
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    const canUpdate = provider.created_by === userId || userRole?.role === 'admin';
    
    if (!canUpdate) {
      throw new Error('Insufficient permissions to update this provider');
    }

    // Validate updates
    if (updates.base_url || updates.api_key || updates.model_config) {
      // Get provider with decrypted credentials for validation
      const providerWithCredentials = await this.providerRepo.getProviderWithCredentials(
        providerId,
        teamId,
        userId
      );
      
      const testConfig: ProviderConfig = {
        name: provider.name,
        base_url: updates.base_url || provider.base_url || '',
        api_key: updates.api_key || providerWithCredentials?.api_key || '',
        provider_type: updates.provider_type || provider.provider_type,
        model_config: updates.model_config || (typeof provider.model_config === 'string' ? JSON.parse(provider.model_config || '{}') : provider.model_config) || {},
        is_active: updates.is_active !== undefined ? updates.is_active : Boolean(provider.is_active),
        is_shared: updates.is_shared !== undefined ? updates.is_shared : Boolean(provider.is_shared)
      };
      const validation = await this.validateProviderConfig(testConfig);
      if (!validation.valid) {
        throw new Error(`Invalid configuration: ${validation.errors.join(', ')}`);
      }
    }

    // Update provider
    const updatedProvider = await this.providerRepo.updateProvider(
      providerId,
      teamId,
      userId,
      updates
    );

    // Clear cached instance if configuration changed
    if (updates.base_url || updates.api_key || updates.model_config) {
      this.providerInstances.delete(providerId);
      
      // Test new configuration
      const providerWithCredentials = await this.providerRepo.getProviderWithCredentials(
        providerId,
        teamId,
        userId
      );
      
      const healthCheck = await this.testProviderConnection({
        name: provider.name,
        base_url: updates.base_url || provider.base_url || '',
        api_key: updates.api_key || providerWithCredentials?.api_key || '',
        provider_type: updates.provider_type || provider.provider_type,
        model_config: updates.model_config || (typeof provider.model_config === 'string' ? JSON.parse(provider.model_config || '{}') : provider.model_config) || {},
        is_active: updates.is_active !== undefined ? updates.is_active : Boolean(provider.is_active),
        is_shared: updates.is_shared !== undefined ? updates.is_shared : Boolean(provider.is_shared)
      });
      await this.providerRepo.updateHealth(providerId, healthCheck);
    }

    return updatedProvider;
  }

  /**
   * Get available providers for a team user
   * @param teamId - Team ID
   * @param userId - User ID
   * @param filters - Optional filters
   * @returns Available providers with usage stats
   */
  public async getAvailableProviders(
    teamId: string,
    userId: string,
    filters: ProviderFilters = {}
  ): Promise<ProviderWithStats[]> {
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a team member');
    }

    const providers = await this.providerRepo.getAvailableProviders(teamId, userId, filters);

    // Add usage statistics for each provider
    const providersWithStats = await Promise.all(
      providers.map(async (provider): Promise<ProviderWithStats> => {
        const usage = await this.providerRepo.getProviderUsage(provider.id, '24h');
        return {
          ...provider,
          usage_stats: usage,
          can_edit: provider.created_by === userId || userRole.role === 'admin'
        };
      })
    );

    return providersWithStats;
  }

  /**
   * Get or create provider instance
   * @param providerId - Provider ID
   * @param teamId - Team ID
   * @param userId - User ID
   * @returns Provider instance
   */
  public async getProviderInstance(
    providerId: string,
    teamId: string,
    userId: string
  ): Promise<CustomAIProvider> {
    // Check cache first
    if (this.providerInstances.has(providerId)) {
      return this.providerInstances.get(providerId)!;
    }

    // Get provider with credentials
    const provider = await this.providerRepo.getProviderWithCredentials(
      providerId,
      teamId,
      userId
    );

    if (!provider) {
      throw new Error('Provider not found or access denied');
    }

    if (!provider.is_active) {
      throw new Error('Provider is not active');
    }

    // Create provider instance
    const providerInstance = new CustomAIProvider({
      id: provider.id,
      name: provider.name,
      base_url: provider.base_url,
      api_key: provider.api_key!,
      model_config: provider.model_config
    });

    // Cache instance for performance
    this.providerInstances.set(providerId, providerInstance);

    return providerInstance;
  }

  /**
   * Process AI request using custom provider
   * @param providerId - Provider ID
   * @param teamId - Team ID
   * @param userId - User ID
   * @param sessionId - Session ID (optional)
   * @param prompt - AI prompt
   * @param options - Request options
   * @returns AI response
   */
  public async processAIRequest(
    providerId: string,
    teamId: string,
    userId: string,
    sessionId: string | null,
    prompt: any,
    options: AIRequestOptions = {}
  ): Promise<any> {
    const startTime = Date.now();

    try {
      const providerInstance = await this.getProviderInstance(providerId, teamId, userId);
      
      // Process the request
      const response = await providerInstance.generateContent(prompt, options);
      
      const responseTime = Date.now() - startTime;

      // Log usage
      await this.providerRepo.logUsage(providerId, sessionId, userId, {
        model_used: options.model || providerInstance.defaultModel,
        prompt_tokens: response.usage?.prompt_tokens || 0,
        completion_tokens: response.usage?.completion_tokens || 0,
        total_tokens: response.usage?.total_tokens || 0,
        response_time_ms: responseTime,
        status: 'success'
      });

      return response;

    } catch (error: any) {
      const responseTime = Date.now() - startTime;

      // Log error
      await this.providerRepo.logUsage(providerId, sessionId, userId, {
        model_used: options.model || 'unknown',
        response_time_ms: responseTime,
        status: 'error',
        error_message: error.message
      });

      console.error(`AI request failed for provider ${providerId}:`, error.message);
      throw error;
    }
  }

  /**
   * Stream AI response using custom provider
   * @param providerId - Provider ID
   * @param teamId - Team ID
   * @param userId - User ID
   * @param messages - Chat messages
   * @param options - Streaming options
   * @returns Streaming response
   */
  public async streamAIResponse(
    providerId: string,
    teamId: string,
    userId: string,
    messages: any[],
    options: StreamingOptions = {}
  ): Promise<Response> {
    const providerInstance = await this.getProviderInstance(providerId, teamId, userId);
    return await providerInstance.streamChat(messages, { ...options, stream: true });
  }

  /**
   * Test provider connection
   * @param config - Provider configuration
   * @returns Test result
   */
  public async testProviderConnection(config: ProviderConfig): Promise<HealthCheckResult> {
    try {
      const tempProvider = new CustomAIProvider(config);
      const healthCheck = await tempProvider.validateConnection();
      
      // Also perform a functional test if basic health check passes
      if (healthCheck.healthy) {
        const functionalTest = await tempProvider.test();
        (healthCheck as any).functionalTest = functionalTest;
        
        if (!functionalTest.success) {
          healthCheck.healthy = false;
          healthCheck.error = `Functional test failed: ${functionalTest.error}`;
        }
      }
      
      return healthCheck;
      
    } catch (error: any) {
      return {
        healthy: false,
        responseTime: 0,
        error: error.message
      };
    }
  }

  /**
   * Validate provider configuration
   * @param config - Provider configuration to validate
   * @returns Validation result
   */
  public async validateProviderConfig(config: ProviderConfig): Promise<ValidationResult> {
    const errors: string[] = [];

    // Basic validation
    if (!config.name || config.name.trim().length === 0) {
      errors.push('Provider name is required');
    }

    if (!config.base_url) {
      errors.push('Base URL is required');
    } else {
      try {
        const url = new URL(config.base_url);
        if (!['http:', 'https:'].includes(url.protocol)) {
          errors.push('Base URL must use HTTP or HTTPS protocol');
        }
      } catch (error) {
        errors.push('Invalid base URL format');
      }
    }

    if (!config.api_key || config.api_key.trim().length === 0) {
      errors.push('API key is required');
    }

    // Model configuration validation
    if (config.model_config) {
      const modelConfig = config.model_config;
      
      if (modelConfig.models && !Array.isArray(modelConfig.models)) {
        errors.push('Models must be an array');
      }

      if (modelConfig.models && Array.isArray(modelConfig.models) && modelConfig.models.length === 0) {
        errors.push('At least one model must be specified');
      }

      if (modelConfig.timeout && (
        typeof modelConfig.timeout !== 'number' || 
        modelConfig.timeout < 1000 || 
        modelConfig.timeout > 300000
      )) {
        errors.push('Timeout must be a number between 1000 and 300000 milliseconds');
      }

      // Validate parameters
      if (modelConfig.parameters && typeof modelConfig.parameters === 'object') {
        const params = modelConfig.parameters as any;
        
        if (params.temperature !== undefined && (
          typeof params.temperature !== 'number' || 
          params.temperature < 0 || 
          params.temperature > 2
        )) {
          errors.push('Temperature must be a number between 0 and 2');
        }

        if (params.max_tokens !== undefined && (
          typeof params.max_tokens !== 'number' || 
          params.max_tokens < 1
        )) {
          errors.push('Max tokens must be a positive number');
        }

        if (params.top_p !== undefined && (
          typeof params.top_p !== 'number' || 
          params.top_p < 0 || 
          params.top_p > 1
        )) {
          errors.push('Top P must be a number between 0 and 1');
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  /**
   * Delete a custom provider
   * @param providerId - Provider ID
   * @param teamId - Team ID
   * @param userId - User ID making the deletion
   * @returns Success status
   */
  public async deleteProvider(
    providerId: string,
    teamId: string,
    userId: string
  ): Promise<boolean> {
    const provider = await this.providerRepo.findById(providerId, teamId);
    if (!provider) {
      throw new Error('Provider not found');
    }

    // Check permissions
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    const canDelete = provider.created_by === userId || userRole?.role === 'admin';
    
    if (!canDelete) {
      throw new Error('Insufficient permissions to delete this provider');
    }

    // Remove from cache
    this.providerInstances.delete(providerId);

    // Delete from database
    const success = await this.providerRepo.delete(providerId, teamId);

    if (success) {
      console.log(`Provider deleted: ${provider.name} (${providerId}) by user ${userId}`);
    }

    return success;
  }

  /**
   * Share/unshare provider with team
   * @param providerId - Provider ID
   * @param teamId - Team ID
   * @param userId - User ID
   * @param isShared - Share status
   * @returns Updated provider
   */
  public async updateProviderSharing(
    providerId: string,
    teamId: string,
    userId: string,
    isShared: boolean
  ): Promise<Provider> {
    const provider = await this.providerRepo.findById(providerId, teamId);
    if (!provider) {
      throw new Error('Provider not found');
    }

    // Only owner can change sharing settings
    if (provider.created_by !== userId) {
      throw new Error('Only the provider owner can change sharing settings');
    }

    return await this.providerRepo.updateProvider(providerId, teamId, userId, {
      is_shared: isShared
    });
  }

  /**
   * Get provider usage analytics
   * @param providerId - Provider ID
   * @param teamId - Team ID
   * @param userId - User ID
   * @param timeRange - Time range
   * @returns Usage analytics
   */
  public async getProviderAnalytics(
    providerId: string,
    teamId: string,
    userId: string,
    timeRange: string = '30d'
  ): Promise<ProviderUsage> {
    const provider = await this.providerRepo.findById(providerId, teamId);
    if (!provider) {
      throw new Error('Provider not found');
    }

    // Check access
    if (!provider.is_shared && provider.created_by !== userId) {
      throw new Error('Access denied to provider analytics');
    }

    return await this.providerRepo.getProviderUsage(providerId, timeRange as any);
  }

  /**
   * Start health checking background process
   */
  private startHealthChecking(): void {
    if (this.healthCheckTimer) return;

    this.healthCheckTimer = setInterval(async () => {
      await this.performHealthChecks();
    }, this.healthCheckInterval);

    console.log('Provider health checking started');
  }

  /**
   * Perform health checks on active providers
   */
  private async performHealthChecks(): Promise<void> {
    try {
      const providers = await this.providerRepo.getProvidersForHealthCheck(5);
      
      if (providers.length === 0) return;

      console.log(`Performing health checks for ${providers.length} providers`);

      for (const provider of providers) {
        try {
          // Decrypt API key for health check
          if (provider.api_key_encrypted) {
            const encryptionService = require('../../common/services/encryptionService').default;
            provider.api_key = await encryptionService.decrypt(provider.api_key_encrypted);
          }

          const healthCheck = await this.testProviderConnection({
            name: provider.name,
            provider_type: provider.provider_type,
            base_url: provider.base_url,
            api_key: provider.api_key || '',
            model_config: provider.model_config
          });

          await this.providerRepo.updateHealth(provider.id, healthCheck);

          // Clear cached instance if unhealthy
          if (!healthCheck.healthy) {
            this.providerInstances.delete(provider.id);
          }

        } catch (error: any) {
          console.error(`Health check failed for provider ${provider.id}:`, error.message);
          
          await this.providerRepo.updateHealth(provider.id, {
            healthy: false,
            responseTime: 0,
            error: error.message
          });

          this.providerInstances.delete(provider.id);
        }
      }

    } catch (error: any) {
      console.error('Health check process failed:', error);
    }
  }

  /**
   * Stop health checking
   */
  public stopHealthChecking(): void {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
      console.log('Provider health checking stopped');
    }
  }

  /**
   * Get provider statistics for team dashboard
   * @param teamId - Team ID
   * @param timeRange - Time range
   * @returns Team provider statistics
   */
  public async getTeamProviderStats(
    teamId: string,
    timeRange: string = '30d'
  ): Promise<any[]> {
    return await this.providerRepo.getTeamProviderStats(teamId, timeRange as any);
  }

  /**
   * Clean up service resources
   */
  public destroy(): void {
    this.stopHealthChecking();
    this.providerInstances.clear();
  }
}

export default CustomProviderService;