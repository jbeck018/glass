// TypeScript errors suppressed during migration
import type {
  RepositoryHealth
} from '@mindstream/types';
import {
  createConnectionError,
  createRepositoryError,
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';

// Node.js fetch polyfill
const fetch = require('node-fetch');

/**
 * TrailBase client configuration
 */
interface TrailBaseConfig {
  baseUrl?: string;
  apiKey?: string;
  timeout?: number;
  retries?: number;
}

/**
 * HTTP request options
 */
interface RequestOptions {
  headers?: Record<string, string>;
  timeout?: number;
}

/**
 * Query options for find operations
 */
interface FindOptions {
  where?: Record<string, unknown>;
  teamId?: string;
  orderBy?: string;
  limit?: number;
  offset?: number;
  select?: string | string[];
}

/**
 * Search options
 */
interface SearchOptions {
  teamId?: string;
  limit?: number;
  offset?: number;
}

/**
 * Authentication response
 */
interface AuthResponse {
  token?: string;
  user?: unknown;
  expires?: number;
}

/**
 * Query result structure
 */
interface QueryResult {
  rows: unknown[];
  count?: number;
}

/**
 * Client statistics
 */
interface ClientStats {
  requestCount: number;
  isConnected: boolean;
  baseUrl: string;
}

/**
 * Health check response
 */
interface HealthResponse {
  status: 'healthy' | 'unhealthy';
  responseTime?: number;
  error?: string;
  stats: ClientStats;
}

/**
 * TrailBase HTTP Client with comprehensive TypeScript typing
 * Provides REST API connection to TrailBase server
 */
class TrailBaseClient {
  private readonly config: Required<TrailBaseConfig>;
  private isConnected: boolean = false;
  private requestCount: number = 0;
  private authToken: string | null = null;

  constructor(config: TrailBaseConfig = {}) {
    this.config = {
      baseUrl: process.env.TRAILBASE_URL || 'http://localhost:8080',
      apiKey: process.env.TRAILBASE_API_KEY || '',
      timeout: 5000,
      retries: 3,
      ...config
    };
  }

  /**
   * Initialize connection to TrailBase server
   */
  async connect(): Promise<void> {
    if (this.isConnected) {
      return;
    }

    return withErrorHandling(async () => {
      // Test connection with health check
      const response = await this.request<{ status: string }>('GET', '/health');
      
      if (response.status === 'ok' || response.status === 'healthy') {
        this.isConnected = true;
        console.log('TrailBase connection established successfully');
      } else {
        throw createConnectionError('TrailBase health check failed');
      }
    }, 'TrailBaseClient.connect');
  }

  /**
   * Make HTTP request to TrailBase API
   */
  async request<T = unknown>(
    method: string,
    endpoint: string,
    data: unknown = null,
    options: RequestOptions = {}
  ): Promise<T> {
    if (!this.isConnected && endpoint !== '/health') {
      await this.connect();
    }

    const url = `${this.config.baseUrl}${endpoint}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    if (this.authToken) {
      headers['Authorization'] = `Bearer ${this.authToken}`;
    }

    if (this.config.apiKey) {
      headers['X-API-Key'] = this.config.apiKey;
    }

    const requestOptions: any = {
      method,
      headers,
      timeout: options.timeout || this.config.timeout,
    };

    if (data && ['POST', 'PUT', 'PATCH'].includes(method)) {
      requestOptions.body = JSON.stringify(data);
    }

    const start = Date.now();
    this.requestCount++;

    try {
      const response = await fetch(url, requestOptions);
      const duration = Date.now() - start;

      // Log slow requests
      if (duration > 100) {
        console.warn(`Slow TrailBase request (${duration}ms):`, {
          method,
          endpoint,
          status: response.status
        });
      }

      if (!response.ok) {
        const errorText = await response.text();
        throw createConnectionError(`TrailBase API error: ${response.status} ${errorText}`);
      }

      return await response.json() as T;
    } catch (error) {
      console.error('TrailBase request failed:', {
        method,
        endpoint,
        error: error instanceof Error ? error.message : String(error)
      });
      throw convertDatabaseError(error as Error, `TrailBaseClient.request.${method}`);
    }
  }

  /**
   * Authenticate with TrailBase
   */
  async authenticate(email: string, password: string): Promise<AuthResponse> {
    return withErrorHandling(async () => {
      const response = await this.request<AuthResponse>('POST', '/auth/login', {
        email,
        password
      });

      if (response.token) {
        this.authToken = response.token;
      }

      return response;
    }, 'TrailBaseClient.authenticate');
  }

  /**
   * Get current user info
   */
  async getCurrentUser<T = unknown>(): Promise<T> {
    return this.request<T>('GET', '/auth/me');
  }

  /**
   * Find records from a table
   */
  async find<T = unknown>(table: string, options: FindOptions = {}): Promise<T[]> {
    return withErrorHandling(async () => {
      const {
        where = {},
        teamId,
        orderBy,
        limit = 50,
        offset = 0,
        select
      } = options;

      const params = new URLSearchParams();
      
      // Add filters
      Object.entries(where).forEach(([key, value]) => {
        params.append(`filter[${key}]`, String(value));
      });

      if (teamId) {
        params.append('filter[team_id]', teamId);
      }

      if (orderBy) {
        params.append('sort', orderBy);
      }

      if (limit) {
        params.append('limit', String(limit));
      }

      if (offset) {
        params.append('offset', String(offset));
      }

      if (select) {
        params.append('select', Array.isArray(select) ? select.join(',') : select);
      }

      const endpoint = `/api/records/${table}?${params.toString()}`;
      return await this.request<T[]>('GET', endpoint);
    }, 'TrailBaseClient.find');
  }

  /**
   * Find a single record by ID
   */
  async findById<T = unknown>(table: string, id: string, teamId: string | null = null): Promise<T | null> {
    return withErrorHandling(async () => {
      try {
        let endpoint = `/api/records/${table}/${id}`;
        
        if (teamId) {
          endpoint += `?filter[team_id]=${teamId}`;
        }

        return await this.request<T>('GET', endpoint);
      } catch (error) {
        if (error instanceof Error && error.message.includes('404')) {
          return null;
        }
        throw error;
      }
    }, 'TrailBaseClient.findById');
  }

  /**
   * Insert a new record
   */
  async insert<T = unknown>(table: string, data: Record<string, unknown>): Promise<T> {
    return withErrorHandling(async () => {
      return await this.request<T>('POST', `/api/records/${table}`, data);
    }, 'TrailBaseClient.insert');
  }

  /**
   * Update a record
   */
  async update<T = unknown>(
    table: string,
    id: string,
    data: Record<string, unknown>,
    teamId: string | null = null
  ): Promise<T> {
    return withErrorHandling(async () => {
      const endpoint = `/api/records/${table}/${id}`;
      const updateData = { ...data };
      
      if (teamId) {
        updateData.team_id = teamId; // Ensure team scoping
      }

      return await this.request<T>('PUT', endpoint, updateData);
    }, 'TrailBaseClient.update');
  }

  /**
   * Delete a record
   */
  async delete(table: string, id: string, teamId: string | null = null): Promise<boolean> {
    return withErrorHandling(async () => {
      try {
        let endpoint = `/api/records/${table}/${id}`;
        
        if (teamId) {
          endpoint += `?filter[team_id]=${teamId}`;
        }

        await this.request('DELETE', endpoint);
        return true;
      } catch (error) {
        console.error('Delete failed:', error);
        return false;
      }
    }, 'TrailBaseClient.delete');
  }

  /**
   * Count records in a table
   */
  async count(table: string, where: Record<string, unknown> = {}, teamId: string | null = null): Promise<number> {
    return withErrorHandling(async () => {
      const params = new URLSearchParams();
      params.append('count', 'true');

      Object.entries(where).forEach(([key, value]) => {
        params.append(`filter[${key}]`, String(value));
      });

      if (teamId) {
        params.append('filter[team_id]', teamId);
      }

      const endpoint = `/api/records/${table}?${params.toString()}`;
      const response = await this.request<{ count?: number }>('GET', endpoint);
      
      return response.count || 0;
    }, 'TrailBaseClient.count');
  }

  /**
   * Execute full-text search
   */
  async search<T = unknown>(table: string, query: string, options: SearchOptions = {}): Promise<T[]> {
    return withErrorHandling(async () => {
      const { teamId, limit = 20, offset = 0 } = options;
      
      const params = new URLSearchParams();
      params.append('q', query);
      params.append('limit', String(limit));
      params.append('offset', String(offset));

      if (teamId) {
        params.append('filter[team_id]', teamId);
      }

      const endpoint = `/api/search/${table}?${params.toString()}`;
      return await this.request<T[]>('GET', endpoint);
    }, 'TrailBaseClient.search');
  }

  /**
   * Execute custom SQL query (if supported by TrailBase)
   */
  async query(sql: string, params: unknown[] = []): Promise<QueryResult> {
    return withErrorHandling(async () => {
      return await this.request<QueryResult>('POST', '/api/query', {
        sql,
        params
      });
    }, 'TrailBaseClient.query');
  }

  /**
   * Start a transaction (if supported)
   */
  async transaction<T>(callback: (client: this) => Promise<T>): Promise<T> {
    // TrailBase transactions would need to be implemented on the server side
    // For now, just execute the callback
    return await callback(this);
  }

  /**
   * Get client statistics
   */
  getStats(): ClientStats {
    return {
      requestCount: this.requestCount,
      isConnected: this.isConnected,
      baseUrl: this.config.baseUrl
    };
  }

  /**
   * Health check
   */
  async healthCheck(): Promise<HealthResponse> {
    try {
      const start = Date.now();
      const response = await this.request<{ status?: string }>('GET', '/health');
      const responseTime = Date.now() - start;

      return {
        status: 'healthy' as const,
        responseTime,
        stats: this.getStats()
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error instanceof Error ? error.message : String(error),
        stats: this.getStats()
      };
    }
  }

  /**
   * Get repository health status
   */
  async getHealth(): Promise<RepositoryHealth> {
    const healthResponse = await this.healthCheck();
    
    return {
      status: healthResponse.status === 'healthy' ? 'healthy' : 'unhealthy',
      lastCheck: Date.now(),
      latency: healthResponse.responseTime,
      error: healthResponse.error
    };
  }

  /**
   * Close connection (cleanup)
   */
  async close(): Promise<void> {
    this.isConnected = false;
    this.authToken = null;
    console.log('TrailBase client closed');
  }

  /**
   * Check if client is connected
   */
  get connected(): boolean {
    return this.isConnected;
  }

  /**
   * Check connection status (method for compatibility)
   */
  checkConnection(): boolean {
    return this.isConnected;
  }
}

export default TrailBaseClient;
export type {
  TrailBaseConfig,
  RequestOptions,
  FindOptions,
  SearchOptions,
  AuthResponse,
  QueryResult,
  ClientStats,
  HealthResponse
};