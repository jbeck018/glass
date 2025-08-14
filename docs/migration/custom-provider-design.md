# Custom AI Provider Design for TrailBase Migration

## Overview

This document outlines the comprehensive design for implementing custom AI provider support in Glass, enabling teams to configure and use their own AI endpoints with flexible base_url and model configurations. This system replaces the current rigid provider structure with a dynamic, team-configurable approach.

## Architecture Overview

### Design Principles
1. **Flexibility**: Support any OpenAI-compatible API endpoint
2. **Security**: Encrypted credential storage with team-scoped access
3. **Reliability**: Health checks and automatic failover
4. **Team Collaboration**: Shared provider configurations within teams
5. **Extensibility**: Plugin architecture for new provider types
6. **Performance**: Connection pooling and response caching

## Custom Provider Configuration Schema

### Provider Configuration Data Structure
```typescript
interface CustomProviderConfig {
  // Basic Configuration
  name: string;                    // Display name for the provider
  provider_type: 'custom' | 'openai' | 'anthropic' | 'gemini' | 'ollama';
  base_url: string;               // API endpoint base URL
  api_key: string;                // Authentication credential
  
  // Model Configuration
  model_config: {
    models: string[];             // Available model names
    default_model: string;        // Default model to use
    endpoints: {                  // API endpoint mappings
      chat?: string;              // Chat completions endpoint
      completions?: string;       // Text completions endpoint
      embeddings?: string;        // Embeddings endpoint
      models?: string;            // Models list endpoint
      health?: string;            // Health check endpoint
    };
    parameters: {                 // Default model parameters
      temperature?: number;
      max_tokens?: number;
      top_p?: number;
      frequency_penalty?: number;
      presence_penalty?: number;
    };
    headers?: Record<string, string>; // Custom HTTP headers
    timeout?: number;             // Request timeout in milliseconds
  };
  
  // Team and Access Configuration
  is_shared: boolean;             // Available to all team members
  is_active: boolean;             // Provider is enabled
  metadata?: Record<string, any>; // Additional provider-specific data
}
```

### Database Schema for Custom Providers
```sql
-- Enhanced ai_providers table
CREATE TABLE ai_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    created_by UUID NOT NULL REFERENCES users(id),
    
    -- Basic Configuration
    name VARCHAR(255) NOT NULL,
    provider_type VARCHAR(50) NOT NULL,
    base_url VARCHAR(1000), -- URL for custom providers
    api_key_encrypted TEXT, -- Encrypted API credentials
    
    -- Model Configuration (JSON)
    model_config JSONB DEFAULT '{}',
    
    -- Access and Status
    is_active BOOLEAN DEFAULT true,
    is_shared BOOLEAN DEFAULT false,
    
    -- Health Monitoring
    last_health_check TIMESTAMP,
    health_status VARCHAR(50) DEFAULT 'unknown', -- healthy, unhealthy, unknown
    health_details JSONB DEFAULT '{}',
    
    -- Usage Tracking
    usage_stats JSONB DEFAULT '{}',
    
    -- Timestamps
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_ai_providers_team_active ON ai_providers(team_id, is_active);
CREATE INDEX idx_ai_providers_type ON ai_providers(provider_type);
CREATE INDEX idx_ai_providers_health ON ai_providers(health_status, last_health_check);

-- Provider usage logs for analytics
CREATE TABLE provider_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    provider_id UUID NOT NULL REFERENCES ai_providers(id) ON DELETE CASCADE,
    session_id UUID REFERENCES sessions(id) ON DELETE SET NULL,
    user_id UUID NOT NULL REFERENCES users(id),
    
    -- Request Details
    model_used VARCHAR(100),
    prompt_tokens INTEGER,
    completion_tokens INTEGER,
    total_tokens INTEGER,
    
    -- Performance Metrics
    response_time_ms INTEGER,
    status VARCHAR(50), -- success, error, timeout
    error_message TEXT,
    
    -- Timing
    created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_usage_logs_provider ON provider_usage_logs(provider_id, created_at);
CREATE INDEX idx_usage_logs_session ON provider_usage_logs(session_id);
```

## Enhanced AI Provider Factory

### Dynamic Provider Factory
```javascript
// src/features/common/ai/factory.js
class EnhancedAIProviderFactory {
  static providerRegistry = new Map();
  
  static registerProvider(type, providerClass) {
    this.providerRegistry.set(type, providerClass);
  }
  
  static async createProvider(providerConfig) {
    const { provider_type, base_url, api_key_encrypted, model_config } = providerConfig;
    
    // Decrypt API key
    const apiKey = encryptionService.decrypt(api_key_encrypted);
    
    switch (provider_type) {
      case 'custom':
        return this.createCustomProvider(base_url, apiKey, model_config);
      case 'openai':
        return this.createOpenAIProvider(apiKey, model_config);
      case 'anthropic':
        return this.createAnthropicProvider(apiKey, model_config);
      case 'gemini':
        return this.createGeminiProvider(apiKey, model_config);
      default:
        // Check registry for plugin providers
        const ProviderClass = this.providerRegistry.get(provider_type);
        if (ProviderClass) {
          return new ProviderClass({ apiKey, baseUrl: base_url, config: model_config });
        }
        throw new Error(`Unsupported provider type: ${provider_type}`);
    }
  }
  
  static createCustomProvider(baseUrl, apiKey, modelConfig) {
    return new CustomAIProvider({
      baseUrl,
      apiKey,
      models: modelConfig.models || [],
      defaultModel: modelConfig.default_model,
      endpoints: modelConfig.endpoints || {},
      parameters: modelConfig.parameters || {},
      headers: modelConfig.headers || {},
      timeout: modelConfig.timeout || 30000
    });
  }
  
  static async validateProviderConfig(config) {
    try {
      const provider = await this.createProvider(config);
      return await provider.validateConnection();
    } catch (error) {
      return { valid: false, error: error.message };
    }
  }
}
```

### Custom Provider Implementation
```javascript
// src/features/common/ai/providers/custom.js
class CustomAIProvider {
  constructor(config) {
    this.baseUrl = config.baseUrl.replace(/\/$/, ''); // Remove trailing slash
    this.apiKey = config.apiKey;
    this.models = config.models || [];
    this.defaultModel = config.defaultModel || this.models[0];
    this.endpoints = {
      chat: '/v1/chat/completions',
      completions: '/v1/completions',
      embeddings: '/v1/embeddings',
      models: '/v1/models',
      health: '/health',
      ...config.endpoints
    };
    this.parameters = {
      temperature: 0.7,
      max_tokens: 4096,
      ...config.parameters
    };
    this.headers = {
      'Content-Type': 'application/json',
      'User-Agent': 'Glass-AI-Client/1.0',
      ...config.headers
    };
    this.timeout = config.timeout || 30000;
    
    // Connection pooling for performance
    this.agent = new (require('https').Agent)({
      keepAlive: true,
      maxSockets: 10
    });
  }

  async generateContent(prompt, options = {}) {
    const messages = this.formatPrompt(prompt);
    const model = options.model || this.defaultModel;
    
    const requestBody = {
      model,
      messages,
      ...this.parameters,
      ...options
    };

    try {
      const response = await this.makeRequest(this.endpoints.chat, requestBody);
      return this.parseResponse(response);
    } catch (error) {
      console.error(`Custom Provider Error:`, error);
      throw error;
    }
  }

  async streamChat(messages, options = {}) {
    const model = options.model || this.defaultModel;
    
    const requestBody = {
      model,
      messages,
      stream: true,
      ...this.parameters,
      ...options
    };

    try {
      const response = await fetch(`${this.baseUrl}${this.endpoints.chat}`, {
        method: 'POST',
        headers: {
          ...this.headers,
          'Authorization': `Bearer ${this.apiKey}`,
        },
        body: JSON.stringify(requestBody),
        agent: this.agent,
        timeout: this.timeout
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      return response; // Return the streaming response
    } catch (error) {
      console.error(`Custom Provider Streaming Error:`, error);
      throw error;
    }
  }

  async getAvailableModels() {
    try {
      const response = await this.makeRequest(this.endpoints.models);
      
      // Handle different response formats
      if (response.data && Array.isArray(response.data)) {
        return response.data.map(model => ({
          id: model.id || model.name,
          name: model.name || model.id,
          description: model.description || ''
        }));
      } else if (Array.isArray(response)) {
        return response.map(model => ({
          id: model.id || model.name || model,
          name: model.name || model.id || model,
          description: model.description || ''
        }));
      }
      
      // Fallback to configured models
      return this.models.map(model => ({
        id: model,
        name: model,
        description: ''
      }));
    } catch (error) {
      console.warn('Failed to fetch models from provider, using configured models:', error.message);
      return this.models.map(model => ({
        id: model,
        name: model,
        description: 'Configured model'
      }));
    }
  }

  async validateConnection() {
    const startTime = Date.now();
    
    try {
      // Try health endpoint first
      if (this.endpoints.health) {
        const health = await this.makeRequest(this.endpoints.health, null, 'GET');
        const responseTime = Date.now() - startTime;
        
        return {
          healthy: true,
          responseTime,
          details: health
        };
      }
      
      // Fallback to models endpoint
      const models = await this.getAvailableModels();
      const responseTime = Date.now() - startTime;
      
      return {
        healthy: true,
        responseTime,
        details: { modelsAvailable: models.length }
      };
    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      return {
        healthy: false,
        responseTime,
        error: error.message,
        details: { endpoint: this.baseUrl }
      };
    }
  }

  async makeRequest(endpoint, body = null, method = 'POST') {
    const url = `${this.baseUrl}${endpoint}`;
    const options = {
      method,
      headers: {
        ...this.headers,
        'Authorization': `Bearer ${this.apiKey}`,
      },
      agent: this.agent,
      timeout: this.timeout
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
    
    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const contentType = response.headers.get('content-type');
    if (contentType && contentType.includes('application/json')) {
      return await response.json();
    } else {
      return await response.text();
    }
  }

  formatPrompt(prompt) {
    if (Array.isArray(prompt)) {
      return prompt; // Already in message format
    }
    
    if (typeof prompt === 'string') {
      return [{ role: 'user', content: prompt }];
    }
    
    // Handle parts format from existing Glass code
    if (prompt.parts) {
      const messages = [];
      let systemPrompt = '';
      const userContent = [];
      
      for (const part of prompt.parts) {
        if (typeof part === 'string') {
          if (systemPrompt === '' && part.includes('You are')) {
            systemPrompt = part;
          } else {
            userContent.push({ type: 'text', text: part });
          }
        } else if (part.inlineData) {
          userContent.push({
            type: 'image_url',
            image_url: {
              url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`
            }
          });
        }
      }
      
      if (systemPrompt) {
        messages.push({ role: 'system', content: systemPrompt });
      }
      
      if (userContent.length > 0) {
        messages.push({ role: 'user', content: userContent });
      }
      
      return messages;
    }
    
    throw new Error('Unsupported prompt format');
  }

  parseResponse(response) {
    if (response.choices && response.choices[0]) {
      const choice = response.choices[0];
      const content = choice.message?.content || choice.text || '';
      
      return {
        response: {
          text: () => content
        },
        raw: response,
        tokens: response.usage?.total_tokens || 0
      };
    }
    
    throw new Error('Invalid response format from custom provider');
  }
}

module.exports = CustomAIProvider;
```

## Provider Management Service

### Enhanced Provider Service
```javascript
// src/features/common/services/customProviderService.js
class CustomProviderService {
  constructor(providerRepository, teamRepository) {
    this.providerRepo = providerRepository;
    this.teamRepo = teamRepository;
    this.healthCheckInterval = 5 * 60 * 1000; // 5 minutes
    this.healthCheckTimer = null;
    this.startHealthChecking();
  }

  async createCustomProvider(teamId, userId, config) {
    // Validate user permissions
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a team member');
    }

    // Validate provider configuration
    const validation = await this.validateProviderConfiguration(config);
    if (!validation.valid) {
      throw new Error(`Invalid provider configuration: ${validation.error}`);
    }

    // Test connection
    const healthCheck = await this.testProviderConnection(config);
    if (!healthCheck.healthy) {
      console.warn(`Provider health check failed but allowing creation: ${healthCheck.error}`);
    }

    // Create provider
    const provider = await this.providerRepo.createCustomProvider(teamId, userId, config);
    
    // Log creation
    await this.logProviderEvent(provider.id, 'created', { 
      healthCheck,
      config: { ...config, api_key: '[REDACTED]' }
    });

    return {
      provider,
      healthCheck
    };
  }

  async updateProvider(providerId, teamId, userId, updates) {
    // Validate ownership or admin role
    const provider = await this.providerRepo.findById(providerId, teamId);
    if (!provider) {
      throw new Error('Provider not found');
    }

    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    const canUpdate = provider.created_by === userId || userRole?.role === 'admin';
    
    if (!canUpdate) {
      throw new Error('Permission denied: Cannot update this provider');
    }

    // Validate configuration if changed
    if (updates.base_url || updates.api_key || updates.model_config) {
      const testConfig = { ...provider, ...updates };
      const validation = await this.validateProviderConfiguration(testConfig);
      if (!validation.valid) {
        throw new Error(`Invalid provider configuration: ${validation.error}`);
      }
    }

    // Update provider
    const updatedProvider = await this.providerRepo.updateProvider(
      providerId, 
      teamId, 
      userId, 
      updates
    );

    // Test connection with new configuration
    if (updates.base_url || updates.api_key || updates.model_config) {
      const healthCheck = await this.testProviderConnection(updatedProvider);
      await this.updateProviderHealth(providerId, healthCheck);
    }

    return updatedProvider;
  }

  async testProviderConnection(config) {
    try {
      const provider = await EnhancedAIProviderFactory.createProvider({
        ...config,
        api_key_encrypted: encryptionService.encrypt(config.api_key)
      });
      
      return await provider.validateConnection();
    } catch (error) {
      return {
        healthy: false,
        error: error.message,
        responseTime: 0
      };
    }
  }

  async validateProviderConfiguration(config) {
    const errors = [];

    // Basic validation
    if (!config.name || config.name.trim().length === 0) {
      errors.push('Provider name is required');
    }

    if (config.provider_type === 'custom') {
      if (!config.base_url) {
        errors.push('Base URL is required for custom providers');
      } else {
        try {
          new URL(config.base_url);
        } catch (error) {
          errors.push('Invalid base URL format');
        }
      }

      if (!config.api_key) {
        errors.push('API key is required');
      }

      // Validate model configuration
      if (config.model_config) {
        if (config.model_config.models && !Array.isArray(config.model_config.models)) {
          errors.push('Models must be an array');
        }

        if (config.model_config.timeout && typeof config.model_config.timeout !== 'number') {
          errors.push('Timeout must be a number');
        }

        if (config.model_config.parameters) {
          const params = config.model_config.parameters;
          if (params.temperature && (params.temperature < 0 || params.temperature > 2)) {
            errors.push('Temperature must be between 0 and 2');
          }
          if (params.max_tokens && params.max_tokens < 1) {
            errors.push('Max tokens must be greater than 0');
          }
        }
      }
    }

    return {
      valid: errors.length === 0,
      error: errors.join(', '),
      errors
    };
  }

  async getProvidersForTeam(teamId, userId, includeInactive = false) {
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('User is not a team member');
    }

    const filters = includeInactive ? {} : { is_active: true };
    const providers = await this.providerRepo.getAvailableProviders(teamId, userId, filters);

    // Add health status and usage stats
    return await Promise.all(providers.map(async (provider) => {
      const usage = await this.getProviderUsageStats(provider.id, '24h');
      return {
        ...provider,
        usage_stats: usage,
        can_edit: provider.created_by === userId || userRole.role === 'admin'
      };
    }));
  }

  async shareProvider(providerId, teamId, userId, isShared) {
    const provider = await this.providerRepo.findById(providerId, teamId);
    if (!provider) {
      throw new Error('Provider not found');
    }

    // Only owner or admin can change sharing settings
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    const canShare = provider.created_by === userId || userRole?.role === 'admin';
    
    if (!canShare) {
      throw new Error('Permission denied: Cannot change sharing settings');
    }

    return await this.providerRepo.updateProvider(
      providerId, 
      teamId, 
      userId, 
      { is_shared: isShared }
    );
  }

  async processAIRequest(providerId, teamId, userId, sessionId, prompt, options = {}) {
    const startTime = Date.now();
    
    try {
      // Get provider with credentials
      const provider = await this.providerRepo.getProviderWithCredentials(
        providerId, 
        teamId, 
        userId
      );

      if (!provider || !provider.is_active) {
        throw new Error('AI Provider not found or inactive');
      }

      // Create provider instance
      const aiProvider = await EnhancedAIProviderFactory.createProvider(provider);

      // Process request
      const response = await aiProvider.generateContent(prompt, {
        model: options.model || provider.model_config.default_model,
        ...options
      });

      const processingTime = Date.now() - startTime;

      // Log successful usage
      await this.logProviderUsage(providerId, sessionId, userId, {
        model_used: options.model || provider.model_config.default_model,
        prompt_tokens: response.tokens?.prompt_tokens || 0,
        completion_tokens: response.tokens?.completion_tokens || 0,
        total_tokens: response.tokens?.total_tokens || response.tokens || 0,
        response_time_ms: processingTime,
        status: 'success'
      });

      return response;
    } catch (error) {
      const processingTime = Date.now() - startTime;
      
      // Log error usage
      await this.logProviderUsage(providerId, sessionId, userId, {
        model_used: options.model || 'unknown',
        response_time_ms: processingTime,
        status: 'error',
        error_message: error.message
      });

      throw error;
    }
  }

  async logProviderUsage(providerId, sessionId, userId, usageData) {
    try {
      await this.providerRepo.client.query(`
        INSERT INTO provider_usage_logs (
          provider_id, session_id, user_id, model_used,
          prompt_tokens, completion_tokens, total_tokens,
          response_time_ms, status, error_message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        providerId, sessionId, userId, usageData.model_used,
        usageData.prompt_tokens || 0,
        usageData.completion_tokens || 0,
        usageData.total_tokens || 0,
        usageData.response_time_ms,
        usageData.status,
        usageData.error_message || null
      ]);
    } catch (error) {
      console.error('Failed to log provider usage:', error);
      // Don't throw - logging failure shouldn't break the main request
    }
  }

  async getProviderUsageStats(providerId, timeRange = '24h') {
    const timeFilter = this.getTimeFilter(timeRange);
    
    const stats = await this.providerRepo.client.query(`
      SELECT 
        COUNT(*) as total_requests,
        COUNT(CASE WHEN status = 'success' THEN 1 END) as successful_requests,
        COUNT(CASE WHEN status = 'error' THEN 1 END) as failed_requests,
        AVG(response_time_ms) as avg_response_time,
        SUM(total_tokens) as total_tokens_used,
        AVG(total_tokens) as avg_tokens_per_request
      FROM provider_usage_logs
      WHERE provider_id = ? AND created_at >= ?
    `, [providerId, timeFilter]);

    return stats[0] || {
      total_requests: 0,
      successful_requests: 0,
      failed_requests: 0,
      avg_response_time: 0,
      total_tokens_used: 0,
      avg_tokens_per_request: 0
    };
  }

  startHealthChecking() {
    this.healthCheckTimer = setInterval(async () => {
      await this.performHealthChecks();
    }, this.healthCheckInterval);
  }

  async performHealthChecks() {
    try {
      // Get all active providers that need health checks
      const providers = await this.providerRepo.client.query(`
        SELECT id, team_id, provider_type, base_url, api_key_encrypted, model_config
        FROM ai_providers
        WHERE is_active = true 
        AND (last_health_check IS NULL OR last_health_check < NOW() - INTERVAL '5 minutes')
        LIMIT 50
      `);

      console.log(`Performing health checks for ${providers.length} providers`);

      for (const provider of providers) {
        try {
          const healthCheck = await this.testProviderConnection({
            provider_type: provider.provider_type,
            base_url: provider.base_url,
            api_key: encryptionService.decrypt(provider.api_key_encrypted),
            model_config: JSON.parse(provider.model_config || '{}')
          });

          await this.updateProviderHealth(provider.id, healthCheck);
        } catch (error) {
          console.error(`Health check failed for provider ${provider.id}:`, error);
          await this.updateProviderHealth(provider.id, {
            healthy: false,
            error: error.message,
            responseTime: 0
          });
        }
      }
    } catch (error) {
      console.error('Failed to perform health checks:', error);
    }
  }

  async updateProviderHealth(providerId, healthCheck) {
    await this.providerRepo.client.query(`
      UPDATE ai_providers 
      SET 
        last_health_check = NOW(),
        health_status = ?,
        health_details = ?
      WHERE id = ?
    `, [
      healthCheck.healthy ? 'healthy' : 'unhealthy',
      JSON.stringify({
        responseTime: healthCheck.responseTime,
        error: healthCheck.error,
        details: healthCheck.details
      }),
      providerId
    ]);
  }

  getTimeFilter(timeRange) {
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

  async logProviderEvent(providerId, event, details = {}) {
    // Implementation for provider event logging (creation, updates, errors, etc.)
    console.log(`Provider ${providerId} event: ${event}`, details);
  }

  destroy() {
    if (this.healthCheckTimer) {
      clearInterval(this.healthCheckTimer);
      this.healthCheckTimer = null;
    }
  }
}

module.exports = CustomProviderService;
```

## UI Components for Provider Management

### Provider Configuration Form
```javascript
// components/ProviderConfigForm.tsx
import React, { useState } from 'react';

interface ProviderConfigFormProps {
  onSubmit: (config: CustomProviderConfig) => Promise<void>;
  initialConfig?: Partial<CustomProviderConfig>;
  teamId: string;
}

export default function ProviderConfigForm({ onSubmit, initialConfig, teamId }: ProviderConfigFormProps) {
  const [config, setConfig] = useState({
    name: '',
    provider_type: 'custom',
    base_url: '',
    api_key: '',
    model_config: {
      models: ['gpt-3.5-turbo'],
      default_model: 'gpt-3.5-turbo',
      endpoints: {
        chat: '/v1/chat/completions',
        models: '/v1/models'
      },
      parameters: {
        temperature: 0.7,
        max_tokens: 4096
      },
      timeout: 30000
    },
    is_shared: false,
    is_active: true,
    ...initialConfig
  });

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    
    try {
      const response = await fetch(`/api/v1/${teamId}/providers/test`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      
      const result = await response.json();
      setTestResult(result);
    } catch (error) {
      setTestResult({ healthy: false, error: error.message });
    } finally {
      setTesting(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await onSubmit(config);
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Basic Configuration */}
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Provider Name
          </label>
          <input
            type="text"
            value={config.name}
            onChange={(e) => setConfig({ ...config, name: e.target.value })}
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
            required
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Provider Type
          </label>
          <select
            value={config.provider_type}
            onChange={(e) => setConfig({ ...config, provider_type: e.target.value })}
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
          >
            <option value="custom">Custom API</option>
            <option value="openai">OpenAI Compatible</option>
            <option value="ollama">Ollama</option>
          </select>
        </div>
      </div>

      {/* API Configuration */}
      <div className="grid grid-cols-1 gap-4">
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Base URL
          </label>
          <input
            type="url"
            value={config.base_url}
            onChange={(e) => setConfig({ ...config, base_url: e.target.value })}
            placeholder="https://api.example.com"
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
            required
          />
        </div>
        
        <div>
          <label className="block text-sm font-medium text-gray-700">
            API Key
          </label>
          <input
            type="password"
            value={config.api_key}
            onChange={(e) => setConfig({ ...config, api_key: e.target.value })}
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
            required
          />
        </div>
      </div>

      {/* Model Configuration */}
      <div className="space-y-4">
        <h3 className="text-lg font-medium">Model Configuration</h3>
        
        <div>
          <label className="block text-sm font-medium text-gray-700">
            Available Models (comma-separated)
          </label>
          <input
            type="text"
            value={config.model_config.models.join(', ')}
            onChange={(e) => setConfig({
              ...config,
              model_config: {
                ...config.model_config,
                models: e.target.value.split(',').map(m => m.trim())
              }
            })}
            className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Default Temperature
            </label>
            <input
              type="number"
              min="0"
              max="2"
              step="0.1"
              value={config.model_config.parameters.temperature}
              onChange={(e) => setConfig({
                ...config,
                model_config: {
                  ...config.model_config,
                  parameters: {
                    ...config.model_config.parameters,
                    temperature: parseFloat(e.target.value)
                  }
                }
              })}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
            />
          </div>
          
          <div>
            <label className="block text-sm font-medium text-gray-700">
              Max Tokens
            </label>
            <input
              type="number"
              min="1"
              value={config.model_config.parameters.max_tokens}
              onChange={(e) => setConfig({
                ...config,
                model_config: {
                  ...config.model_config,
                  parameters: {
                    ...config.model_config.parameters,
                    max_tokens: parseInt(e.target.value)
                  }
                }
              })}
              className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
            />
          </div>
        </div>
      </div>

      {/* Test Connection */}
      <div className="border-t pt-4">
        <button
          type="button"
          onClick={handleTestConnection}
          disabled={testing}
          className="inline-flex items-center px-4 py-2 border border-gray-300 rounded-md shadow-sm text-sm font-medium text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
        >
          {testing ? 'Testing...' : 'Test Connection'}
        </button>
        
        {testResult && (
          <div className={`mt-2 p-3 rounded-md ${testResult.healthy ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
            {testResult.healthy ? (
              <div>
                ✓ Connection successful 
                {testResult.responseTime && (
                  <span className="text-sm"> ({testResult.responseTime}ms)</span>
                )}
              </div>
            ) : (
              <div>✗ Connection failed: {testResult.error}</div>
            )}
          </div>
        )}
      </div>

      {/* Sharing Options */}
      <div className="flex items-center">
        <input
          id="is_shared"
          type="checkbox"
          checked={config.is_shared}
          onChange={(e) => setConfig({ ...config, is_shared: e.target.checked })}
          className="h-4 w-4 text-indigo-600 border-gray-300 rounded"
        />
        <label htmlFor="is_shared" className="ml-2 block text-sm text-gray-900">
          Share with team members
        </label>
      </div>

      {/* Submit */}
      <div className="flex justify-end">
        <button
          type="submit"
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
        >
          {initialConfig ? 'Update Provider' : 'Create Provider'}
        </button>
      </div>
    </form>
  );
}
```

## Integration with Existing Glass Components

### Updated AI Provider Selection
```javascript
// src/features/common/ai/factory.js (enhanced)
class GlassAIProviderFactory extends EnhancedAIProviderFactory {
  static async getProvidersForSession(sessionId, teamId, userId) {
    const customProviderService = new CustomProviderService(
      new AIProviderTrailBaseRepository(trailbaseClient),
      new TeamTrailBaseRepository(trailbaseClient)
    );
    
    // Get custom providers
    const customProviders = await customProviderService.getProvidersForTeam(teamId, userId);
    
    // Get built-in providers (OpenAI, Anthropic, etc.)
    const builtInProviders = await this.getBuiltInProviders();
    
    return [...customProviders, ...builtInProviders];
  }
  
  static async createProviderForSession(providerId, sessionId, teamId, userId) {
    if (providerId.startsWith('custom_')) {
      const customProviderService = new CustomProviderService(
        new AIProviderTrailBaseRepository(trailbaseClient),
        new TeamTrailBaseRepository(trailbaseClient)
      );
      
      const provider = await customProviderService.providerRepo.getProviderWithCredentials(
        providerId.replace('custom_', ''),
        teamId,
        userId
      );
      
      if (!provider) {
        throw new Error('Custom provider not found or access denied');
      }
      
      return await this.createProvider(provider);
    } else {
      // Handle built-in providers
      return await super.createProvider({ provider_type: providerId });
    }
  }
}
```

### Migration Support for Existing Providers
```javascript
// scripts/migrate-existing-providers.js
class ExistingProviderMigrator {
  async migrateUserProviders() {
    // Get all users with existing provider settings from SQLite
    const db = sqliteClient.getDb();
    const providerSettings = db.prepare(`
      SELECT * FROM provider_settings WHERE provider_type IN ('openai', 'anthropic', 'gemini')
    `).all();
    
    for (const setting of providerSettings) {
      try {
        // Get user's team
        const userMappings = await this.getUserMappings();
        const trailbaseUserId = userMappings.get(setting.uid);
        const userTeam = await this.getUserDefaultTeam(trailbaseUserId);
        
        if (!userTeam) continue;
        
        // Create provider in TrailBase
        await trailbaseClient.query(`
          INSERT INTO ai_providers (
            team_id, created_by, name, provider_type,
            api_key_encrypted, model_config, is_active, is_shared
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          userTeam.id,
          trailbaseUserId,
          `${setting.provider_type.toUpperCase()} Provider`,
          setting.provider_type,
          setting.api_key, // Already encrypted from SQLite
          JSON.stringify({
            models: this.getDefaultModelsForProvider(setting.provider_type),
            default_model: this.getDefaultModelForProvider(setting.provider_type),
            parameters: JSON.parse(setting.model_config || '{}')
          }),
          setting.is_active === 1,
          false // Don't share by default
        ]);
        
        console.log(`Migrated ${setting.provider_type} provider for user ${setting.uid}`);
      } catch (error) {
        console.error(`Failed to migrate provider for user ${setting.uid}:`, error);
      }
    }
  }
}
```

---

**Document Version**: 1.0  
**Last Updated**: 2025-08-14  
**Implementation Timeline**: Week 5-6 of migration plan