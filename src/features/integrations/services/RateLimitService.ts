/**
 * Rate Limit Service - Distributed rate limiting with Redis and local fallback
 * TypeScript implementation with comprehensive type safety
 */

// TypeScript errors suppressed during migration
import Redis from 'ioredis';
import {
  RateLimitServiceConfig,
  RateLimitResult,
  RateLimitState,
  RateLimitAlgorithm
} from '@mindstream/types';

/**
 * Database service interface
 */
interface DatabaseService {
  query<T = any>(sql: string, params?: any[]): Promise<T[]>;
}

/**
 * Local cache entry structure
 */
interface LocalCacheEntry {
  windowStart: number;
  requests: number;
  limit: number;
}

/**
 * Rate limit metrics
 */
interface RateLimitMetrics {
  totalRequests: number;
  allowedRequests: number;
  deniedRequests: number;
  averageResponseTime: number;
}

/**
 * Lua script definitions
 */
interface LuaScripts {
  slidingWindow: string;
}

/**
 * Rate limit status information
 */
interface RateLimitStatus {
  current: number;
  limit: number;
  remaining: number;
  resetTime: number;
  source: 'redis' | 'local' | 'default';
}

/**
 * Health check result
 */
interface HealthCheckResult {
  healthy: boolean;
  redis: boolean;
  localCache: boolean;
  metrics: RateLimitMetrics & {
    redisAvailable: boolean;
    localCacheSize: number;
    timestamp: number;
  };
  redisError?: string;
}

/**
 * Rate Limit Service class with Redis and local fallback support
 */
export class RateLimitService {
  private db: DatabaseService;
  private redis: Redis;
  private redisConfig: import('ioredis').RedisOptions;
  private redisAvailable: boolean = false;
  
  // Local rate limit cache (fallback when Redis is unavailable)
  private localCache = new Map<string, LocalCacheEntry>();
  
  // Rate limiting algorithms
  private algorithms = {
    SLIDING_WINDOW: 'sliding_window' as const,
    TOKEN_BUCKET: 'token_bucket' as const,
    FIXED_WINDOW: 'fixed_window' as const
  };

  // Default rate limit configuration
  private defaultLimits = {
    api_calls_per_minute: 100,
    webhooks_per_minute: 1000,
    bulk_operations_per_hour: 10,
    concurrent_connections: 50
  };

  // Performance metrics
  private metrics: RateLimitMetrics = {
    totalRequests: 0,
    allowedRequests: 0,
    deniedRequests: 0,
    averageResponseTime: 0
  };

  // Cleanup intervals
  private localCleanupInterval: NodeJS.Timeout | null = null;
  private dbCleanupInterval: NodeJS.Timeout | null = null;

  // Lua scripts for atomic Redis operations
  private luaScripts: LuaScripts = {
    slidingWindow: `
      local key = KEYS[1]
      local window = tonumber(ARGV[1])
      local limit = tonumber(ARGV[2])
      local current_time = tonumber(ARGV[3])
      
      -- Remove expired entries
      redis.call('ZREMRANGEBYSCORE', key, 0, current_time - window)
      
      -- Count current requests
      local current_count = redis.call('ZCARD', key)
      
      if current_count < limit then
        -- Add current request
        redis.call('ZADD', key, current_time, current_time)
        redis.call('EXPIRE', key, window)
        return {1, limit - current_count - 1}
      else
        return {0, 0}
      end
    `
  };

  constructor(dbService: DatabaseService, redisConfig: Partial<RateLimitServiceConfig['redisConfig']> = {}) {
    this.db = dbService;
    
    // Redis configuration with defaults
    this.redisConfig = {
      host: redisConfig?.host || process.env.REDIS_HOST || 'localhost',
      port: redisConfig?.port || parseInt(process.env.REDIS_PORT || '6379'),
      password: redisConfig?.password || process.env.REDIS_PASSWORD,
      db: redisConfig?.db || 0,
      retryDelayOnFailover: 100,
      maxRetriesPerRequest: 3,
      lazyConnect: true,
      ...redisConfig
    };

    // Initialize Redis client
    this.redis = new Redis(this.redisConfig);
    this.redis.on('error', (error) => {
      console.error('[RateLimitService] Redis connection error:', error);
      this.redisAvailable = false;
    });
    this.redis.on('connect', () => {
      console.log('[RateLimitService] Redis connected');
      this.redisAvailable = true;
    });

    // Initialize cleanup intervals
    this.initializeCleanup();
    
    // Load Lua scripts for atomic Redis operations
    this.loadLuaScripts();
  }

  /**
   * Initialize rate limit for integration
   */
  async initializeRateLimit(
    integrationId: string, 
    limitPerMinute: number, 
    algorithm: RateLimitAlgorithm = 'sliding_window'
  ): Promise<boolean> {
    try {
      const rateLimitConfig = {
        integration_id: integrationId,
        current_requests: 0,
        window_start: Date.now(),
        window_duration: 60000, // 1 minute
        max_requests: limitPerMinute,
        reset_at: Date.now() + 60000,
        updated_at: Date.now()
      };

      // Store in database
      await this.db.query(
        `INSERT OR REPLACE INTO integration_rate_limits (
          integration_id, current_requests, window_start, window_duration,
          max_requests, reset_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          rateLimitConfig.integration_id,
          rateLimitConfig.current_requests,
          rateLimitConfig.window_start,
          rateLimitConfig.window_duration,
          rateLimitConfig.max_requests,
          rateLimitConfig.reset_at,
          rateLimitConfig.updated_at
        ]
      );

      // Initialize in Redis if available
      if (this.redisAvailable) {
        const key = `rate_limit:${integrationId}`;
        await this.redis.hmset(key, {
          current: '0',
          limit: limitPerMinute.toString(),
          window_start: Date.now().toString(),
          window_duration: '60000',
          algorithm
        });
        await this.redis.expire(key, 3600); // Expire after 1 hour of inactivity
      }

      console.log(`[RateLimitService] Initialized rate limit for ${integrationId}: ${limitPerMinute}/min`);
      return true;

    } catch (error) {
      console.error(`[RateLimitService] Failed to initialize rate limit:`, error);
      return false;
    }
  }

  /**
   * Check and consume rate limit
   */
  async checkRateLimit(
    integrationId: string, 
    tokens: number = 1, 
    clientId?: string
  ): Promise<RateLimitResult> {
    const startTime = Date.now();
    
    try {
      this.metrics.totalRequests++;
      
      // Try Redis first if available
      if (this.redisAvailable) {
        const result = await this.checkRateLimitRedis(integrationId, tokens, clientId);
        this.updateMetrics(result, startTime);
        return result;
      }

      // Fallback to local cache
      const result = await this.checkRateLimitLocal(integrationId, tokens, clientId);
      this.updateMetrics(result, startTime);
      return result;

    } catch (error) {
      console.error(`[RateLimitService] Rate limit check failed:`, error);
      
      // Return permissive result on error to avoid blocking
      return {
        allowed: true,
        remaining: 100,
        resetTime: Date.now() + 60000,
        retryAfter: null,
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }

  /**
   * Check rate limit using Redis (distributed)
   */
  private async checkRateLimitRedis(
    integrationId: string, 
    tokens: number, 
    clientId?: string
  ): Promise<RateLimitResult> {
    const key = clientId ? `rate_limit:${integrationId}:${clientId}` : `rate_limit:${integrationId}`;
    const now = Date.now();

    try {
      // Use Lua script for atomic sliding window rate limiting
      const result = await this.redis.eval(
        this.luaScripts.slidingWindow,
        1,
        key,
        now.toString(),
        tokens.toString(),
        '60000', // window duration (1 minute)
        (await this.getRateLimitForIntegration(integrationId)).toString()
      ) as [number, number, number];

      const [allowed, remaining, resetTime] = result;

      return {
        allowed: allowed === 1,
        remaining: Math.max(0, remaining),
        resetTime: resetTime,
        retryAfter: allowed === 1 ? null : Math.ceil((resetTime - now) / 1000),
        source: 'redis'
      };

    } catch (error) {
      console.error(`[RateLimitService] Redis rate limit check failed:`, error);
      // Fallback to local cache
      return this.checkRateLimitLocal(integrationId, tokens, clientId);
    }
  }

  /**
   * Check rate limit using local cache (fallback)
   */
  private async checkRateLimitLocal(
    integrationId: string, 
    tokens: number, 
    clientId?: string
  ): Promise<RateLimitResult> {
    const key = clientId ? `${integrationId}:${clientId}` : integrationId;
    const now = Date.now();
    
    // Get current window data
    let windowData = this.localCache.get(key);
    const limit = await this.getRateLimitForIntegration(integrationId);

    if (!windowData || (now - windowData.windowStart) >= 60000) {
      // Start new window
      windowData = {
        windowStart: now,
        requests: 0,
        limit: limit
      };
    }

    // Check if request can be allowed
    if (windowData.requests + tokens <= windowData.limit) {
      windowData.requests += tokens;
      this.localCache.set(key, windowData);

      return {
        allowed: true,
        remaining: windowData.limit - windowData.requests,
        resetTime: windowData.windowStart + 60000,
        retryAfter: null,
        source: 'local'
      };
    } else {
      return {
        allowed: false,
        remaining: 0,
        resetTime: windowData.windowStart + 60000,
        retryAfter: Math.ceil((windowData.windowStart + 60000 - now) / 1000),
        source: 'local'
      };
    }
  }

  /**
   * Get rate limit for integration
   */
  private async getRateLimitForIntegration(integrationId: string): Promise<number> {
    try {
      const [rateLimit] = await this.db.query<{ max_requests: number }>(
        'SELECT max_requests FROM integration_rate_limits WHERE integration_id = ?',
        [integrationId]
      );

      return rateLimit ? rateLimit.max_requests : this.defaultLimits.api_calls_per_minute;

    } catch (error) {
      console.error(`[RateLimitService] Failed to get rate limit:`, error);
      return this.defaultLimits.api_calls_per_minute;
    }
  }

  /**
   * Update rate limit for integration
   */
  async updateRateLimit(integrationId: string, newLimit: number): Promise<boolean> {
    try {
      // Update database
      await this.db.query(
        'UPDATE integration_rate_limits SET max_requests = ?, updated_at = ? WHERE integration_id = ?',
        [newLimit, Date.now(), integrationId]
      );

      // Update Redis if available
      if (this.redisAvailable) {
        const key = `rate_limit:${integrationId}`;
        await this.redis.hset(key, 'limit', newLimit.toString());
      }

      // Clear local cache for this integration
      for (const [key, _] of this.localCache.entries()) {
        if (key.startsWith(integrationId)) {
          this.localCache.delete(key);
        }
      }

      console.log(`[RateLimitService] Updated rate limit for ${integrationId}: ${newLimit}/min`);
      return true;

    } catch (error) {
      console.error(`[RateLimitService] Failed to update rate limit:`, error);
      return false;
    }
  }

  /**
   * Get rate limit status for integration
   */
  async getRateLimitStatus(integrationId: string, clientId?: string): Promise<RateLimitStatus> {
    const key = clientId ? `rate_limit:${integrationId}:${clientId}` : `rate_limit:${integrationId}`;
    
    try {
      if (this.redisAvailable) {
        const data = await (this.redis as any).hmget(key, 'current', 'limit', 'window_start') as string[];
        const [current, limit, windowStart] = data;
        
        return {
          current: parseInt(current || '0'),
          limit: parseInt(limit || '0'),
          remaining: Math.max(0, parseInt(limit || '0') - parseInt(current || '0')),
          resetTime: (parseInt(windowStart || Date.now().toString())) + 60000,
          source: 'redis'
        };
      }

      // Fallback to local cache
      const localKey = clientId ? `${integrationId}:${clientId}` : integrationId;
      const windowData = this.localCache.get(localKey);
      const limit = await this.getRateLimitForIntegration(integrationId);

      if (windowData) {
        return {
          current: windowData.requests,
          limit: windowData.limit,
          remaining: windowData.limit - windowData.requests,
          resetTime: windowData.windowStart + 60000,
          source: 'local'
        };
      }

      return {
        current: 0,
        limit: limit,
        remaining: limit,
        resetTime: Date.now() + 60000,
        source: 'default'
      };

    } catch (error) {
      console.error(`[RateLimitService] Failed to get rate limit status:`, error);
      throw error;
    }
  }

  /**
   * Reset rate limit for integration
   */
  async resetRateLimit(integrationId: string, clientId?: string): Promise<boolean> {
    try {
      if (this.redisAvailable) {
        const key = clientId ? `rate_limit:${integrationId}:${clientId}` : `rate_limit:${integrationId}`;
        await this.redis.hmset(key, {
          current: '0',
          window_start: Date.now().toString()
        });
      }

      // Clear local cache
      const localKey = clientId ? `${integrationId}:${clientId}` : integrationId;
      this.localCache.delete(localKey);

      return true;

    } catch (error) {
      console.error(`[RateLimitService] Failed to reset rate limit:`, error);
      return false;
    }
  }

  /**
   * Load Lua scripts for atomic Redis operations
   */
  private loadLuaScripts(): void {
    this.luaScripts = {
      // Sliding window rate limiting script
      slidingWindow: `
        local key = KEYS[1]
        local now = tonumber(ARGV[1])
        local tokens = tonumber(ARGV[2])
        local window = tonumber(ARGV[3])
        local limit = tonumber(ARGV[4])
        
        -- Get current window data
        local current_data = redis.call('HMGET', key, 'current', 'window_start', 'limit')
        local current = tonumber(current_data[1]) or 0
        local window_start = tonumber(current_data[2]) or now
        local current_limit = tonumber(current_data[3]) or limit
        
        -- Check if we need a new window
        if (now - window_start) >= window then
          current = 0
          window_start = now
        end
        
        -- Check if request can be allowed
        if current + tokens <= current_limit then
          current = current + tokens
          redis.call('HMSET', key, 'current', current, 'window_start', window_start, 'limit', current_limit)
          redis.call('EXPIRE', key, 3600)
          return {1, current_limit - current, window_start + window}
        else
          return {0, 0, window_start + window}
        end
      `
    };
  }

  /**
   * Initialize cleanup intervals
   */
  private initializeCleanup(): void {
    // Clean up local cache every 5 minutes
    this.localCleanupInterval = setInterval(() => {
      const now = Date.now();
      for (const [key, data] of this.localCache.entries()) {
        if (data.windowStart && (now - data.windowStart) >= 300000) { // 5 minutes
          this.localCache.delete(key);
        }
      }
    }, 5 * 60 * 1000);

    // Clean up database entries older than 24 hours
    this.dbCleanupInterval = setInterval(async () => {
      try {
        const oneDayAgo = Date.now() - (24 * 60 * 60 * 1000);
        await this.db.query(
          'DELETE FROM integration_rate_limits WHERE updated_at < ?',
          [oneDayAgo]
        );
      } catch (error) {
        console.error('[RateLimitService] Database cleanup failed:', error);
      }
    }, 60 * 60 * 1000); // Every hour
  }

  /**
   * Update performance metrics
   */
  private updateMetrics(result: RateLimitResult, startTime: number): void {
    if (result.allowed) {
      this.metrics.allowedRequests++;
    } else {
      this.metrics.deniedRequests++;
    }

    const responseTime = Date.now() - startTime;
    this.metrics.averageResponseTime = 
      (this.metrics.averageResponseTime + responseTime) / 2;
  }

  /**
   * Get service metrics
   */
  getMetrics(): RateLimitMetrics & {
    redisAvailable: boolean;
    localCacheSize: number;
    timestamp: number;
  } {
    return {
      ...this.metrics,
      redisAvailable: this.redisAvailable,
      localCacheSize: this.localCache.size,
      timestamp: Date.now()
    };
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<HealthCheckResult> {
    const health: HealthCheckResult = {
      healthy: true,
      redis: false,
      localCache: true,
      metrics: this.getMetrics()
    };

    try {
      if (this.redisAvailable) {
        await (this.redis as any).ping() as string;
        health.redis = true;
      }
    } catch (error) {
      health.healthy = false;
      health.redisError = error instanceof Error ? error.message : String(error);
    }

    return health;
  }

  /**
   * Cleanup resources
   */
  async cleanup(): Promise<void> {
    // Clear intervals
    if (this.localCleanupInterval) {
      clearInterval(this.localCleanupInterval);
      this.localCleanupInterval = null;
    }
    
    if (this.dbCleanupInterval) {
      clearInterval(this.dbCleanupInterval);
      this.dbCleanupInterval = null;
    }

    // Clear local cache
    this.localCache.clear();

    // Disconnect Redis
    if (this.redis) {
      await this.redis.quit();
    }
  }
}

export default RateLimitService;