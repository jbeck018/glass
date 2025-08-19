/**
 * MindStream Glass Integration Activities
 * 
 * This module defines all activity implementations for the durable-flow integration
 * framework. Activities are the building blocks that perform actual work within
 * workflows, such as API calls, data transformations, and database operations.
 * 
 * Key Features:
 * - Provider-agnostic activity implementations
 * - Comprehensive error handling and retries
 * - Rate limiting and backoff strategies
 * - Caching and performance optimizations
 * - Monitoring and observability hooks
 */

import {
  ActivityContext,
  ActivityFunction,
  Activity,
} from '../../../types/durableflow';

import {
  IntegrationProvider,
  IntegrationHealthInput,
  IntegrationHealthOutput,
} from '../workflows/index';

// =================== ACTIVITY BASE TYPES ===================

export interface ActivityResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  retryable?: boolean;
  metadata?: Record<string, any>;
  duration?: number;
}

export interface ProviderConnection {
  providerId: string;
  connectionId: string;
  credentials: any;
  baseUrl: string;
  rateLimits: {
    requestsPerSecond: number;
    burstAllowance: number;
    resetInterval: number;
  };
  lastUsed: Date;
  status: 'active' | 'expired' | 'error';
}

export interface ApiCallOptions {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH';
  url: string;
  headers?: Record<string, string>;
  params?: Record<string, any>;
  body?: any;
  timeout?: number;
  retries?: number;
  rateLimit?: boolean;
}

export interface CacheOptions {
  key: string;
  ttl?: number; // seconds
  namespace?: string;
  tags?: string[];
  compressed?: boolean;
}

// =================== CORE PROVIDER ACTIVITIES ===================

/**
 * Initialize Integration Provider Activity
 * 
 * Sets up a new integration provider connection, validates credentials,
 * and prepares the provider for data synchronization.
 */
export class InitializeIntegrationProviderActivity {
  async initializeProvider(
    context: ActivityContext,
    input: {
      providerId: string;
      userId: string;
      teamId?: string;
      config: IntegrationProvider;
    }
  ): Promise<ActivityResult<{ connectionId: string; capabilities: string[] }>> {
    const startTime = Date.now();
    
    try {
      console.log(`Initializing provider: ${input.providerId} for user: ${input.userId}`);
      
      // Send heartbeat to indicate activity is running
      await context.heartbeat({ step: 'validating_credentials', progress: 10 });

      // Step 1: Load and validate provider credentials
      const credentials = await this.loadProviderCredentials(input.providerId, input.userId);
      if (!credentials) {
        return {
          success: false,
          error: 'Provider credentials not found',
          retryable: false
        };
      }

      await context.heartbeat({ step: 'testing_connection', progress: 30 });

      // Step 2: Test provider connection
      const connectionTest = await this.testProviderConnection(input.config, credentials);
      if (!connectionTest.success) {
        return {
          success: false,
          error: `Connection test failed: ${connectionTest.error}`,
          retryable: connectionTest.retryable
        };
      }

      await context.heartbeat({ step: 'discovering_capabilities', progress: 60 });

      // Step 3: Discover provider capabilities
      const capabilities = await this.discoverProviderCapabilities(input.config, credentials);

      await context.heartbeat({ step: 'storing_connection', progress: 80 });

      // Step 4: Store connection information
      const connectionId = await this.storeProviderConnection(
        input.providerId,
        input.userId,
        input.teamId,
        credentials,
        capabilities
      );

      await context.heartbeat({ step: 'completed', progress: 100 });

      const duration = Date.now() - startTime;
      console.log(`Provider ${input.providerId} initialized successfully in ${duration}ms`);

      return {
        success: true,
        data: {
          connectionId,
          capabilities: capabilities.available
        },
        duration,
        metadata: {
          providerId: input.providerId,
          userId: input.userId,
          capabilityCount: capabilities.available.length
        }
      };

    } catch (error) {
      console.error(`Failed to initialize provider ${input.providerId}:`, error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown initialization error',
        retryable: this.isRetryableError(error),
        duration: Date.now() - startTime
      };
    }
  }

  private async loadProviderCredentials(providerId: string, userId: string): Promise<any> {
    // In a real implementation, this would load encrypted credentials from the database
    // For now, return mock credentials structure
    return {
      type: 'oauth2',
      accessToken: 'mock_access_token',
      refreshToken: 'mock_refresh_token',
      expiresAt: new Date(Date.now() + 3600 * 1000), // 1 hour from now
      scopes: ['read', 'write']
    };
  }

  private async testProviderConnection(
    config: IntegrationProvider,
    credentials: any
  ): Promise<{ success: boolean; error?: string; retryable?: boolean }> {
    // Simulate connection test
    try {
      // This would make an actual API call to test the connection
      await this.delay(500); // Simulate network call
      
      return { success: true };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      return {
        success: false,
        error: errorMessage,
        retryable: !errorMessage.includes('authentication')
      };
    }
  }

  private async discoverProviderCapabilities(
    config: IntegrationProvider,
    credentials: any
  ): Promise<{ available: string[]; limitations: any[] }> {
    // Simulate capability discovery
    await this.delay(300);
    
    return {
      available: config.capabilities,
      limitations: []
    };
  }

  private async storeProviderConnection(
    providerId: string,
    userId: string,
    teamId: string | undefined,
    credentials: any,
    capabilities: any
  ): Promise<string> {
    // Generate connection ID and store in database
    const connectionId = `conn_${providerId}_${userId}_${Date.now()}`;
    
    // In real implementation, this would store in the database
    console.log(`Storing connection ${connectionId} for provider ${providerId}`);
    
    return connectionId;
  }

  private isRetryableError(error: any): boolean {
    if (!error) return false;
    
    const nonRetryableTypes = [
      'AuthenticationError',
      'PermissionDeniedError',
      'NotFoundError',
      'ValidationError'
    ];
    
    const errorType = error.constructor.name || error.name || 'Error';
    return !nonRetryableTypes.includes(errorType);
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Check Integration Health Activity
 * 
 * Performs comprehensive health checks on integration providers including
 * connection status, authentication validity, rate limit status, and API availability.
 */
export class CheckIntegrationHealthActivity {
  async checkHealth(
    context: ActivityContext,
    input: IntegrationHealthInput
  ): Promise<IntegrationHealthOutput> {
    const startTime = Date.now();
    console.log(`Starting health check for provider: ${input.providerId}`);

    try {
      const healthChecks: IntegrationHealthOutput['checks'] = [];
      let overallStatus: 'healthy' | 'degraded' | 'unhealthy' = 'healthy';

      // Step 1: Connection Check
      await context.heartbeat({ step: 'connection_check', progress: 20 });
      const connectionCheck = await this.checkConnection(input.providerId, input.userId);
      healthChecks.push(connectionCheck);
      
      if (connectionCheck.status !== 'pass') {
        overallStatus = 'unhealthy';
      }

      // Step 2: Authentication Check
      if (input.checkType === 'auth' || input.checkType === 'full') {
        await context.heartbeat({ step: 'auth_check', progress: 40 });
        const authCheck = await this.checkAuthentication(input.providerId, input.userId);
        healthChecks.push(authCheck);
        
        if (authCheck.status === 'fail') {
          overallStatus = 'unhealthy';
        } else if (authCheck.status === 'warn' && overallStatus === 'healthy') {
          overallStatus = 'degraded';
        }
      }

      // Step 3: Rate Limit Check
      if (input.checkType === 'rate_limit' || input.checkType === 'full') {
        await context.heartbeat({ step: 'rate_limit_check', progress: 60 });
        const rateLimitCheck = await this.checkRateLimit(input.providerId);
        healthChecks.push(rateLimitCheck);
        
        if (rateLimitCheck.status === 'warn' && overallStatus === 'healthy') {
          overallStatus = 'degraded';
        }
      }

      // Step 4: API Availability Check
      if (input.checkType === 'full') {
        await context.heartbeat({ step: 'api_check', progress: 80 });
        const apiCheck = await this.checkApiAvailability(input.providerId, input.userId);
        healthChecks.push(apiCheck);
        
        if (apiCheck.status === 'fail') {
          overallStatus = 'unhealthy';
        } else if (apiCheck.status === 'warn' && overallStatus === 'healthy') {
          overallStatus = 'degraded';
        }
      }

      await context.heartbeat({ step: 'completed', progress: 100 });

      const result: IntegrationHealthOutput = {
        providerId: input.providerId,
        status: overallStatus,
        checks: healthChecks,
        lastCheckAt: new Date()
      };

      console.log(`Health check completed for ${input.providerId}: ${overallStatus}`);
      return result;

    } catch (error) {
      console.error(`Health check failed for provider ${input.providerId}:`, error);
      
      return {
        providerId: input.providerId,
        status: 'unhealthy',
        checks: [{
          type: 'error',
          status: 'fail',
          message: error instanceof Error ? error.message : 'Unknown health check error'
        }],
        lastCheckAt: new Date()
      };
    }
  }

  private async checkConnection(providerId: string, userId: string) {
    const startTime = Date.now();
    
    try {
      // Simulate connection check
      await this.delay(200);
      
      // In real implementation, this would attempt to connect to the provider
      const latency = Date.now() - startTime;
      
      return {
        type: 'connection',
        status: 'pass' as const,
        message: 'Connection successful',
        latencyMs: latency
      };
    } catch (error) {
      return {
        type: 'connection',
        status: 'fail' as const,
        message: `Connection failed: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  private async checkAuthentication(providerId: string, userId: string) {
    try {
      // Load and validate credentials
      await this.delay(300);
      
      // In real implementation, this would validate auth tokens
      const tokenExpiry = new Date(Date.now() + 30 * 60 * 1000); // 30 minutes
      const warningThreshold = new Date(Date.now() + 5 * 60 * 1000); // 5 minutes
      
      if (tokenExpiry < new Date()) {
        return {
          type: 'authentication',
          status: 'fail' as const,
          message: 'Authentication token expired'
        };
      } else if (tokenExpiry < warningThreshold) {
        return {
          type: 'authentication',
          status: 'warn' as const,
          message: 'Authentication token expires soon'
        };
      } else {
        return {
          type: 'authentication',
          status: 'pass' as const,
          message: 'Authentication valid'
        };
      }
    } catch (error) {
      return {
        type: 'authentication',
        status: 'fail' as const,
        message: `Authentication check failed: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  private async checkRateLimit(providerId: string) {
    try {
      await this.delay(100);
      
      // In real implementation, this would check current rate limit status
      const remaining = 450; // Mock remaining requests
      const limit = 500;
      const resetTime = new Date(Date.now() + 60 * 1000); // Resets in 1 minute
      
      const utilizationPercent = ((limit - remaining) / limit) * 100;
      
      if (utilizationPercent > 90) {
        return {
          type: 'rate_limit',
          status: 'warn' as const,
          message: `Rate limit at ${utilizationPercent.toFixed(1)}% (${remaining}/${limit} remaining)`
        };
      } else {
        return {
          type: 'rate_limit',
          status: 'pass' as const,
          message: `Rate limit OK (${remaining}/${limit} remaining)`
        };
      }
    } catch (error) {
      return {
        type: 'rate_limit',
        status: 'fail' as const,
        message: `Rate limit check failed: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  private async checkApiAvailability(providerId: string, userId: string) {
    const startTime = Date.now();
    
    try {
      // Make a lightweight API call to test availability
      await this.delay(400);
      
      const latency = Date.now() - startTime;
      
      if (latency > 2000) {
        return {
          type: 'api_availability',
          status: 'warn' as const,
          message: `API responding slowly (${latency}ms)`,
          latencyMs: latency
        };
      } else {
        return {
          type: 'api_availability',
          status: 'pass' as const,
          message: 'API responding normally',
          latencyMs: latency
        };
      }
    } catch (error) {
      return {
        type: 'api_availability',
        status: 'fail' as const,
        message: `API unavailable: ${error instanceof Error ? error.message : String(error)}`
      };
    }
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

/**
 * Make Provider API Call Activity
 * 
 * Generic activity for making rate-limited API calls to integration providers
 * with automatic retries, caching, and error handling.
 */
export class MakeProviderApiCallActivity {
  private rateLimitCache = new Map<string, { count: number; resetTime: Date }>();

  async makeApiCall(
    context: ActivityContext,
    input: {
      providerId: string;
      userId: string;
      apiCall: ApiCallOptions;
      cacheOptions?: CacheOptions;
      rateLimitKey?: string;
    }
  ): Promise<ActivityResult<any>> {
    const startTime = Date.now();
    
    try {
      console.log(`Making API call to ${input.providerId}: ${input.apiCall.method} ${input.apiCall.url}`);

      // Step 1: Check cache if caching is enabled
      if (input.cacheOptions && input.apiCall.method === 'GET') {
        await context.heartbeat({ step: 'checking_cache', progress: 10 });
        const cachedResult = await this.checkCache(input.cacheOptions);
        if (cachedResult) {
          console.log(`Cache hit for ${input.cacheOptions.key}`);
          return {
            success: true,
            data: cachedResult,
            duration: Date.now() - startTime,
            metadata: { cached: true }
          };
        }
      }

      // Step 2: Check rate limits
      await context.heartbeat({ step: 'checking_rate_limits', progress: 30 });
      const rateLimitCheck = await this.checkRateLimit(input.providerId, input.rateLimitKey);
      if (!rateLimitCheck.allowed) {
        const waitTime = rateLimitCheck.resetTime.getTime() - Date.now();
        if (waitTime > 0 && waitTime < 60000) { // Wait max 1 minute
          console.log(`Rate limit hit, waiting ${waitTime}ms`);
          await this.delay(waitTime);
        } else {
          return {
            success: false,
            error: 'Rate limit exceeded',
            retryable: true,
            metadata: { rateLimitResetTime: rateLimitCheck.resetTime }
          };
        }
      }

      // Step 3: Load provider connection and credentials
      await context.heartbeat({ step: 'loading_credentials', progress: 50 });
      const connection = await this.loadProviderConnection(input.providerId, input.userId);
      if (!connection) {
        return {
          success: false,
          error: 'Provider connection not found',
          retryable: false
        };
      }

      // Step 4: Make the API call
      await context.heartbeat({ step: 'making_api_call', progress: 70 });
      const response = await this.executeApiCall(input.apiCall, connection);

      // Step 5: Cache the result if caching is enabled
      if (input.cacheOptions && response.success && input.apiCall.method === 'GET') {
        await context.heartbeat({ step: 'caching_result', progress: 90 });
        await this.cacheResult(input.cacheOptions, response.data);
      }

      await context.heartbeat({ step: 'completed', progress: 100 });

      const duration = Date.now() - startTime;
      console.log(`API call to ${input.providerId} completed in ${duration}ms`);

      return {
        success: response.success,
        data: response.data,
        error: response.error,
        retryable: response.retryable,
        duration,
        metadata: {
          statusCode: response.statusCode,
          rateLimited: !rateLimitCheck.allowed
        }
      };

    } catch (error) {
      console.error(`API call to ${input.providerId} failed:`, error);
      
      return {
        success: false,
        error: error instanceof Error ? error.message : 'API call failed',
        retryable: this.isRetryableError(error),
        duration: Date.now() - startTime
      };
    }
  }

  private async checkCache(options: CacheOptions): Promise<any> {
    // In real implementation, this would check Redis or memory cache
    // For now, return null (cache miss)
    return null;
  }

  private async cacheResult(options: CacheOptions, data: any): Promise<void> {
    // In real implementation, this would store in Redis or memory cache
    console.log(`Caching result for key: ${options.key}`);
  }

  private async checkRateLimit(
    providerId: string,
    rateLimitKey?: string
  ): Promise<{ allowed: boolean; resetTime: Date }> {
    const key = rateLimitKey || providerId;
    const now = new Date();
    
    const current = this.rateLimitCache.get(key);
    if (!current || current.resetTime < now) {
      // Reset rate limit window
      this.rateLimitCache.set(key, {
        count: 1,
        resetTime: new Date(now.getTime() + 60000) // 1 minute window
      });
      return { allowed: true, resetTime: new Date(now.getTime() + 60000) };
    }

    // Check if we're within limits (100 requests per minute as default)
    const limit = 100;
    if (current.count >= limit) {
      return { allowed: false, resetTime: current.resetTime };
    }

    // Increment count and allow
    current.count++;
    return { allowed: true, resetTime: current.resetTime };
  }

  private async loadProviderConnection(providerId: string, userId: string): Promise<ProviderConnection | null> {
    // In real implementation, this would load from database
    return {
      providerId,
      connectionId: `conn_${providerId}_${userId}`,
      credentials: {
        accessToken: 'mock_token',
        refreshToken: 'mock_refresh'
      },
      baseUrl: `https://api.${providerId}.com`,
      rateLimits: {
        requestsPerSecond: 10,
        burstAllowance: 50,
        resetInterval: 60
      },
      lastUsed: new Date(),
      status: 'active'
    };
  }

  private async executeApiCall(
    options: ApiCallOptions,
    connection: ProviderConnection
  ): Promise<{
    success: boolean;
    data?: any;
    error?: string;
    retryable?: boolean;
    statusCode?: number;
  }> {
    try {
      // Simulate API call
      await this.delay(Math.random() * 500 + 200);
      
      // Mock different response scenarios
      const scenarios = ['success', 'rate_limit', 'auth_error', 'server_error', 'timeout'];
      const scenario = scenarios[Math.floor(Math.random() * scenarios.length)];
      
      switch (scenario) {
        case 'success':
          return {
            success: true,
            data: { mock: 'data', timestamp: new Date().toISOString() },
            statusCode: 200
          };
          
        case 'rate_limit':
          return {
            success: false,
            error: 'Rate limit exceeded',
            retryable: true,
            statusCode: 429
          };
          
        case 'auth_error':
          return {
            success: false,
            error: 'Authentication failed',
            retryable: false,
            statusCode: 401
          };
          
        case 'server_error':
          return {
            success: false,
            error: 'Internal server error',
            retryable: true,
            statusCode: 500
          };
          
        case 'timeout':
          throw new Error('Request timeout');
          
        default:
          return {
            success: true,
            data: { mock: 'data' },
            statusCode: 200
          };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : String(error),
        retryable: true
      };
    }
  }

  private isRetryableError(error: any): boolean {
    if (!error) return false;
    
    // Network errors, timeouts, and 5xx errors are generally retryable
    const retryablePatterns = [
      /timeout/i,
      /network/i,
      /connection/i,
      /enotfound/i,
      /econnreset/i
    ];
    
    return retryablePatterns.some(pattern => pattern.test(error.message || ''));
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// =================== UTILITY FUNCTIONS ===================

/**
 * Create a standardized activity result
 */
export function createActivityResult<T>(
  success: boolean,
  data?: T,
  error?: string,
  retryable: boolean = false,
  metadata?: Record<string, any>
): ActivityResult<T> {
  return {
    success,
    data,
    error,
    retryable,
    metadata
  };
}

/**
 * Extract provider-specific error information
 */
export function extractProviderError(error: any, providerId: string): {
  message: string;
  code?: string;
  retryable: boolean;
} {
  // Provider-specific error handling
  const providerErrorHandlers: Record<string, (error: any) => any> = {
    slack: (err) => ({
      message: err.error || err.message,
      code: err.error,
      retryable: err.error !== 'invalid_auth'
    }),
    
    salesforce: (err) => ({
      message: err.message || err.errorCode,
      code: err.errorCode,
      retryable: !['INVALID_LOGIN', 'INVALID_SESSION_ID'].includes(err.errorCode)
    }),
    
    github: (err) => ({
      message: err.message,
      code: err.status?.toString(),
      retryable: err.status >= 500 || err.status === 429
    })
  };

  const handler = providerErrorHandlers[providerId];
  if (handler) {
    return handler(error);
  }

  // Default error handling
  return {
    message: error.message || 'Unknown error',
    retryable: true
  };
}

/**
 * Generate cache key for provider data
 */
export function generateCacheKey(
  providerId: string,
  operation: string,
  params: Record<string, any>,
  userId?: string
): string {
  const paramString = Object.entries(params)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('&');
  
  const userPart = userId ? `:${userId}` : '';
  return `provider:${providerId}:${operation}${userPart}:${Buffer.from(paramString).toString('base64')}`;
}

export * from './webhook-handler';
export * from './integration-sync';
export * from './IntegrationActivities';
export * from './TransformationActivities';
export * from './WebhookActivities';