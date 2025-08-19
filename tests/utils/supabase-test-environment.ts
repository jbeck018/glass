/**
 * Supabase Test Environment Utilities
 * 
 * Comprehensive utilities for detecting, configuring, and managing Supabase test environments.
 * Provides robust environment detection, health checking, and setup instructions.
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'crypto';

export interface SupabaseTestConfig {
  url?: string;
  anonKey?: string;
  serviceKey?: string;
  jwtSecret?: string;
  localUrl?: string;
  localAnonKey?: string;
  isLocal?: boolean;
  skipIfUnavailable?: boolean;
}

export interface SupabaseEnvironmentStatus {
  available: boolean;
  config: SupabaseTestConfig;
  healthCheck: {
    connection: boolean;
    auth: boolean;
    database: boolean;
    storage: boolean;
    realtime: boolean;
  };
  warnings: string[];
  setupInstructions: string[];
}

export class SupabaseTestEnvironment {
  private static instance: SupabaseTestEnvironment;
  private client: SupabaseClient | null = null;
  private serviceClient: SupabaseClient | null = null;
  private config: SupabaseTestConfig = {};
  private status: SupabaseEnvironmentStatus | null = null;
  private cleanupTasks: Array<() => Promise<void>> = [];

  constructor(overrideConfig?: Partial<SupabaseTestConfig>) {
    this.detectEnvironment(overrideConfig);
  }

  /**
   * Get singleton instance of SupabaseTestEnvironment
   */
  static getInstance(overrideConfig?: Partial<SupabaseTestConfig>): SupabaseTestEnvironment {
    if (!SupabaseTestEnvironment.instance) {
      SupabaseTestEnvironment.instance = new SupabaseTestEnvironment(overrideConfig);
    }
    return SupabaseTestEnvironment.instance;
  }

  /**
   * Detect and configure Supabase test environment
   */
  private detectEnvironment(overrideConfig?: Partial<SupabaseTestConfig>): void {
    this.config = {
      // Try local Supabase first (supabase local dev)
      localUrl: process.env.SUPABASE_LOCAL_URL || 'http://localhost:54321',
      localAnonKey: process.env.SUPABASE_LOCAL_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0',
      
      // Remote Supabase configuration
      url: process.env.SUPABASE_URL,
      anonKey: process.env.SUPABASE_ANON_KEY,
      serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      jwtSecret: process.env.SUPABASE_JWT_SECRET,
      
      // Test configuration
      skipIfUnavailable: process.env.SKIP_SUPABASE_TESTS === 'true',
      isLocal: process.env.SUPABASE_USE_LOCAL === 'true',
      
      // Override with provided config
      ...overrideConfig
    };

    // Auto-detect local Supabase if no remote config
    if (!this.config.url && !this.config.isLocal) {
      this.config.isLocal = true;
    }
  }

  /**
   * Check if Supabase test environment is available and healthy
   */
  async checkEnvironment(): Promise<SupabaseEnvironmentStatus> {
    if (this.status) {
      return this.status;
    }

    const status: SupabaseEnvironmentStatus = {
      available: false,
      config: this.config,
      healthCheck: {
        connection: false,
        auth: false,
        database: false,
        storage: false,
        realtime: false
      },
      warnings: [],
      setupInstructions: []
    };

    try {
      // Try local Supabase first
      if (this.config.isLocal || !this.config.url) {
        const localStatus = await this.checkLocalSupabase();
        if (localStatus.available) {
          this.status = localStatus;
          return localStatus;
        } else {
          status.warnings.push(...localStatus.warnings);
          status.setupInstructions.push(...localStatus.setupInstructions);
        }
      }

      // Try remote Supabase
      if (this.config.url && this.config.anonKey) {
        const remoteStatus = await this.checkRemoteSupabase();
        if (remoteStatus.available) {
          this.status = remoteStatus;
          return remoteStatus;
        } else {
          status.warnings.push(...remoteStatus.warnings);
          status.setupInstructions.push(...remoteStatus.setupInstructions);
        }
      }

      // No Supabase available
      if (!this.config.url) {
        status.setupInstructions.push(
          'No Supabase configuration found. To run Supabase tests:',
          '',
          '1. For local development (recommended):',
          '   - Install Supabase CLI: npm install -g supabase',
          '   - Run: supabase start',
          '   - Set environment variable: SUPABASE_USE_LOCAL=true',
          '',
          '2. For remote Supabase:',
          '   - Set SUPABASE_URL=your-project-url',
          '   - Set SUPABASE_ANON_KEY=your-anon-key',
          '   - Set SUPABASE_SERVICE_ROLE_KEY=your-service-key (optional)',
          '',
          '3. To skip Supabase tests:',
          '   - Set SKIP_SUPABASE_TESTS=true'
        );
      }

      this.status = status;
      return status;

    } catch (error) {
      status.warnings.push(`Environment check failed: ${error.message}`);
      this.status = status;
      return status;
    }
  }

  /**
   * Check local Supabase instance (supabase local dev)
   */
  private async checkLocalSupabase(): Promise<SupabaseEnvironmentStatus> {
    const status: SupabaseEnvironmentStatus = {
      available: false,
      config: { ...this.config, isLocal: true },
      healthCheck: {
        connection: false,
        auth: false,
        database: false,
        storage: false,
        realtime: false
      },
      warnings: [],
      setupInstructions: []
    };

    try {
      const localClient = createClient(
        this.config.localUrl!,
        this.config.localAnonKey!,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false
          }
        }
      );

      // Test basic connection
      const { data, error } = await localClient
        .from('_supabase_health_check')
        .select('*')
        .limit(1);

      if (!error || error.code === 'PGRST116') { // Table not found is OK
        status.healthCheck.connection = true;
        status.healthCheck.database = true;
        status.available = true;
        
        this.client = localClient;
        this.config.url = this.config.localUrl;
        this.config.anonKey = this.config.localAnonKey;
        
        // Run additional health checks
        await this.runHealthChecks(status);
        
        return status;
      }

    } catch (error) {
      status.warnings.push(`Local Supabase connection failed: ${error.message}`);
    }

    status.setupInstructions.push(
      'Local Supabase not available. To start local Supabase:',
      '1. Install Supabase CLI: npm install -g supabase',
      '2. Initialize project: supabase init (if not already done)',
      '3. Start services: supabase start',
      '4. Set environment: SUPABASE_USE_LOCAL=true'
    );

    return status;
  }

  /**
   * Check remote Supabase instance
   */
  private async checkRemoteSupabase(): Promise<SupabaseEnvironmentStatus> {
    const status: SupabaseEnvironmentStatus = {
      available: false,
      config: { ...this.config, isLocal: false },
      healthCheck: {
        connection: false,
        auth: false,
        database: false,
        storage: false,
        realtime: false
      },
      warnings: [],
      setupInstructions: []
    };

    if (!this.config.url || !this.config.anonKey) {
      status.warnings.push('Missing remote Supabase configuration');
      status.setupInstructions.push(
        'To use remote Supabase, set environment variables:',
        '- SUPABASE_URL=your-project-url',
        '- SUPABASE_ANON_KEY=your-anon-key',
        '- SUPABASE_SERVICE_ROLE_KEY=your-service-key (optional)'
      );
      return status;
    }

    try {
      const remoteClient = createClient(
        this.config.url!,
        this.config.anonKey!,
        {
          auth: {
            autoRefreshToken: false,
            persistSession: false
          }
        }
      );

      // Test basic connection
      const { data, error } = await remoteClient
        .from('_supabase_health_check')
        .select('*')
        .limit(1);

      if (!error || error.code === 'PGRST116') { // Table not found is OK
        status.healthCheck.connection = true;
        status.healthCheck.database = true;
        status.available = true;
        
        this.client = remoteClient;
        
        // Create service client if available
        if (this.config.serviceKey) {
          this.serviceClient = createClient(
            this.config.url!,
            this.config.serviceKey!,
            {
              auth: {
                autoRefreshToken: false,
                persistSession: false
              }
            }
          );
        }

        // Run additional health checks
        await this.runHealthChecks(status);
        
        return status;
      } else {
        status.warnings.push(`Remote Supabase connection failed: ${error.message}`);
      }

    } catch (error) {
      status.warnings.push(`Remote Supabase connection error: ${error.message}`);
    }

    return status;
  }

  /**
   * Run comprehensive health checks on Supabase
   */
  private async runHealthChecks(status: SupabaseEnvironmentStatus): Promise<void> {
    if (!this.client) return;

    // Test auth
    try {
      const { data, error } = await this.client.auth.getSession();
      status.healthCheck.auth = !error;
    } catch (error) {
      status.warnings.push(`Auth health check failed: ${error.message}`);
    }

    // Test storage
    try {
      const { data, error } = await this.client.storage.listBuckets();
      status.healthCheck.storage = !error;
    } catch (error) {
      status.warnings.push(`Storage health check failed: ${error.message}`);
    }

    // Test realtime (basic channel creation)
    try {
      const channel = this.client.channel('health-check');
      status.healthCheck.realtime = true;
      channel.unsubscribe();
    } catch (error) {
      status.warnings.push(`Realtime health check failed: ${error.message}`);
    }
  }

  /**
   * Get configured Supabase client for tests
   */
  async getClient(): Promise<SupabaseClient | null> {
    if (!this.client) {
      const status = await this.checkEnvironment();
      if (!status.available) {
        return null;
      }
    }
    return this.client;
  }

  /**
   * Get service role client for admin operations
   */
  async getServiceClient(): Promise<SupabaseClient | null> {
    if (!this.serviceClient && this.config.serviceKey) {
      const client = await this.getClient();
      if (client) {
        this.serviceClient = createClient(
          this.config.url!,
          this.config.serviceKey!,
          {
            auth: {
              autoRefreshToken: false,
              persistSession: false
            }
          }
        );
      }
    }
    return this.serviceClient;
  }

  /**
   * Add cleanup task to be executed after tests
   */
  addCleanupTask(task: () => Promise<void>): void {
    this.cleanupTasks.push(task);
  }

  /**
   * Execute all cleanup tasks
   */
  async cleanup(): Promise<void> {
    for (const task of this.cleanupTasks) {
      try {
        await task();
      } catch (error) {
        console.warn('Cleanup task failed:', error.message);
      }
    }
    this.cleanupTasks = [];
  }

  /**
   * Create test data and return cleanup function
   */
  async createTestData(tableName: string, data: any): Promise<{ id: string; cleanup: () => Promise<void> }> {
    const client = await this.getServiceClient() || await this.getClient();
    if (!client) {
      throw new Error('No Supabase client available');
    }

    const testId = data.id || randomUUID();
    const testData = { ...data, id: testId };

    const { error } = await client
      .from(tableName)
      .insert(testData);

    if (error) {
      throw new Error(`Failed to create test data: ${error.message}`);
    }

    const cleanup = async () => {
      try {
        await client.from(tableName).delete().eq('id', testId);
      } catch (error) {
        console.warn(`Failed to cleanup test data from ${tableName}:`, error.message);
      }
    };

    this.addCleanupTask(cleanup);

    return { id: testId, cleanup };
  }

  /**
   * Reset environment state (for testing)
   */
  static reset(): void {
    SupabaseTestEnvironment.instance = null as any;
  }
}

/**
 * Utility function for test files to check Supabase availability
 */
export async function checkSupabaseAvailability(config?: Partial<SupabaseTestConfig>): Promise<SupabaseEnvironmentStatus> {
  const env = SupabaseTestEnvironment.getInstance(config);
  return await env.checkEnvironment();
}

/**
 * Skip test helper that provides clear messages
 */
export function skipIfSupabaseUnavailable(testName: string = 'test'): (status: SupabaseEnvironmentStatus) => void {
  return (status: SupabaseEnvironmentStatus) => {
    if (!status.available) {
      console.warn(`\n🔶 Skipping ${testName} - Supabase not available`);
      
      if (status.warnings.length > 0) {
        console.warn('Warnings:');
        status.warnings.forEach(warning => console.warn(`  - ${warning}`));
      }
      
      if (status.setupInstructions.length > 0) {
        console.warn('\nSetup instructions:');
        status.setupInstructions.forEach(instruction => console.warn(`  ${instruction}`));
      }
      
      console.warn('\n');
    }
  };
}

/**
 * Get mock Supabase client for fallback testing
 */
export function getMockSupabaseClient(): SupabaseClient {
  // Return the existing mock from our test setup
  const { createClient } = require('../mocks/supabase.js');
  return createClient('mock://localhost', 'mock-key');
}

/**
 * Test decorator for Supabase tests
 */
export function supabaseTest(testName: string, testFn: (env: SupabaseTestEnvironment) => Promise<void>) {
  return async () => {
    const env = SupabaseTestEnvironment.getInstance();
    const status = await env.checkEnvironment();
    
    if (!status.available) {
      skipIfSupabaseUnavailable(testName)(status);
      return;
    }

    try {
      await testFn(env);
    } finally {
      await env.cleanup();
    }
  };
}