/**
 * TrailBase Repositories Index
 * Exports all TrailBase-specific repositories and utilities
 */

// TypeScript errors suppressed during migration
import TrailBaseClient from './trailbaseClient';
import TrailBaseRepository from './baseRepository';
import TeamRepository from './teamRepository';
import TeamActivityRepository from './teamActivityRepository';
import TeamFeatureFlagsRepository from './teamFeatureFlagsRepository';
import type { RepositoryHealth, TrailBaseConfig, Database } from '@mindstream/types';
import { withErrorHandling } from '@mindstream/types';

// Configuration interface for initialization
interface RepositoryConfig {
  baseUrl?: string;
  apiKey?: string;
  timeout?: number;
  retries?: number;
}

// Health status for repositories
interface RepositoryHealthStatus {
  status: 'healthy' | 'unhealthy' | 'degraded';
  repositories: Record<string, { status: string; error?: string }>;
  client: RepositoryHealth | null;
  error?: string;
}

// Singleton instances for commonly used repositories
let clientInstance: TrailBaseClient | null = null;
let teamRepoInstance: TeamRepository | null = null;
let activityRepoInstance: TeamActivityRepository | null = null;
let featureFlagsRepoInstance: TeamFeatureFlagsRepository | null = null;

/**
 * Get shared TrailBase client instance
 * @returns Client instance
 */
export function getTrailBaseClient(): TrailBaseClient {
  if (!clientInstance) {
    clientInstance = new TrailBaseClient();
  }
  return clientInstance;
}

/**
 * Get team repository instance
 * @returns Repository instance
 */
export function getTeamRepository(): TeamRepository {
  if (!teamRepoInstance) {
    teamRepoInstance = new TeamRepository(getTrailBaseClient());
  }
  return teamRepoInstance;
}

/**
 * Get team activity repository instance
 * @returns Repository instance
 */
export function getTeamActivityRepository(): TeamActivityRepository {
  if (!activityRepoInstance) {
    activityRepoInstance = new TeamActivityRepository(getTrailBaseClient());
  }
  return activityRepoInstance;
}

/**
 * Get team feature flags repository instance
 * @returns Repository instance
 */
export function getTeamFeatureFlagsRepository(): TeamFeatureFlagsRepository {
  if (!featureFlagsRepoInstance) {
    featureFlagsRepoInstance = new TeamFeatureFlagsRepository(getTrailBaseClient());
  }
  return featureFlagsRepoInstance;
}

/**
 * Initialize all TrailBase repositories
 * @param config - Configuration options
 */
export async function initializeRepositories(config: RepositoryConfig = {}): Promise<void> {
  return withErrorHandling(async () => {
    console.log('[TrailBase] Initializing repositories...');
    
    const client = getTrailBaseClient();
    
    // Apply configuration
    if (config.baseUrl) {
      (client as any).config.baseUrl = config.baseUrl;
    }
    if (config.apiKey) {
      (client as any).config.apiKey = config.apiKey;
    }
    if (config.timeout) {
      (client as any).config.timeout = config.timeout;
    }
    if (config.retries) {
      (client as any).config.retries = config.retries;
    }
    
    // Test connection
    await client.connect();
    
    console.log('[TrailBase] Repositories initialized successfully');
  }, 'TrailBaseRepositories.initializeRepositories');
}

/**
 * Close all repository connections
 */
export async function closeRepositories(): Promise<void> {
  return withErrorHandling(async () => {
    console.log('[TrailBase] Closing repository connections...');
    
    if (clientInstance) {
      await clientInstance.close();
      clientInstance = null;
    }
    
    // Reset instances
    teamRepoInstance = null;
    activityRepoInstance = null;
    featureFlagsRepoInstance = null;
    
    console.log('[TrailBase] Repository connections closed');
  }, 'TrailBaseRepositories.closeRepositories');
}

/**
 * Get health status of all repositories
 * @returns Health status
 */
export async function getRepositoryHealth(): Promise<RepositoryHealthStatus> {
  return withErrorHandling(async () => {
    const health: RepositoryHealthStatus = {
      status: 'healthy',
      repositories: {},
      client: null
    };
    
    try {
      const client = getTrailBaseClient();
      health.client = await client.getHealth();
      
      // Test basic operations for each repository
      const repos = {
        teams: getTeamRepository(),
        activity: getTeamActivityRepository(),
        featureFlags: getTeamFeatureFlagsRepository()
      };
      
      for (const [name, repo] of Object.entries(repos)) {
        try {
          await (repo as any).ensureConnection();
          health.repositories[name] = { status: 'healthy' };
        } catch (error: any) {
          health.repositories[name] = { 
            status: 'unhealthy', 
            error: error.message 
          };
          health.status = 'degraded';
        }
      }
      
    } catch (error: any) {
      health.status = 'unhealthy';
      health.error = error.message;
    }
    
    return health;
  }, 'TrailBaseRepositories.getRepositoryHealth');
}

/**
 * Create a new repository instance for a custom table
 * @param tableName - Table name
 * @param teamScoped - Whether the table is team-scoped
 * @returns Repository instance
 */
export function createCustomRepository(
  tableName: string, 
  teamScoped: boolean = true
): TrailBaseRepository<Database, any> {
  const repo = new (TrailBaseRepository as any)(tableName, getTrailBaseClient(), {
    teamScoped,
    autoTimestamps: true,
    auditLog: false
  });
  return repo;
}

/**
 * Factory function for creating repositories with shared client
 * @param tableName - Table name
 * @param teamScoped - Whether the table is team-scoped
 * @returns Repository instance
 */
export function createRepository(
  tableName: string, 
  teamScoped: boolean = true
): TrailBaseRepository<Database, any> {
  return createCustomRepository(tableName, teamScoped);
}

/**
 * Reset all singleton instances (for testing)
 */
export function resetInstances(): void {
  clientInstance = null;
  teamRepoInstance = null;
  activityRepoInstance = null;
  featureFlagsRepoInstance = null;
}

/**
 * Get client statistics
 * @returns Client statistics
 */
export function getClientStats(): Record<string, any> {
  if (!clientInstance) {
    return { status: 'not_initialized' };
  }
  return clientInstance.getStats();
}

/**
 * Configure TrailBase client
 * @param config - TrailBase configuration
 */
export function configureClient(config: TrailBaseConfig): void {
  if (clientInstance) {
    console.warn('[TrailBase] Client already initialized. Configuration changes will take effect on next restart.');
  }
  // Store config for next client creation
  (globalThis as any).__TRAILBASE_CONFIG = config;
}

/**
 * Create TrailBase client with custom configuration
 * @param config - Custom configuration
 * @returns New client instance
 */
export function createTrailBaseClient(config?: TrailBaseConfig): TrailBaseClient {
  return new TrailBaseClient(config);
}

/**
 * Batch operation helper for multiple repository operations
 * @param operations - Array of operations to execute
 * @returns Results of all operations
 */
export async function batchOperation<T>(
  operations: Array<() => Promise<T>>
): Promise<Array<{ success: boolean; result?: T; error?: string }>> {
  return withErrorHandling(async () => {
    const results: Array<{ success: boolean; result?: T; error?: string }> = [];
    
    for (const operation of operations) {
      try {
        const result = await operation();
        results.push({ success: true, result });
      } catch (error: any) {
        results.push({ success: false, error: error.message });
      }
    }
    
    return results;
  }, 'TrailBaseRepositories.batchOperation');
}

/**
 * Wait for repositories to be ready
 * @param timeout - Timeout in milliseconds
 * @returns Whether repositories are ready
 */
export async function waitForReady(timeout: number = 10000): Promise<boolean> {
  return withErrorHandling(async () => {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      try {
        const health = await getRepositoryHealth();
        if (health.status === 'healthy') {
          return true;
        }
      } catch (error) {
        // Continue waiting
      }
      
      // Wait 100ms before next check
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    return false;
  }, 'TrailBaseRepositories.waitForReady');
}

// Export classes
export {
  TrailBaseClient,
  TrailBaseRepository,
  TeamRepository,
  TeamActivityRepository,
  TeamFeatureFlagsRepository
};

// Export types
export type {
  RepositoryConfig,
  RepositoryHealthStatus,
  TrailBaseConfig
};

// Default export with all utilities
export default {
  // Classes
  TrailBaseClient,
  TrailBaseRepository,
  TeamRepository,
  TeamActivityRepository,
  TeamFeatureFlagsRepository,
  
  // Instance getters
  getTrailBaseClient,
  getTeamRepository,
  getTeamActivityRepository,
  getTeamFeatureFlagsRepository,
  
  // Utilities
  initializeRepositories,
  closeRepositories,
  getRepositoryHealth,
  createCustomRepository,
  createRepository,
  resetInstances,
  getClientStats,
  configureClient,
  createTrailBaseClient,
  batchOperation,
  waitForReady
};