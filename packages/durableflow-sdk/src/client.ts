/**
 * Main client implementation for Durable-Flow SDK
 */

import { ClientConfig, Duration } from './types';
import { WorkflowClient, WorkflowClientImpl } from './workflow';
import { ActivityClient, ActivityClientImpl } from './activity';
import { 
  ConnectionError, 
  AuthenticationError, 
  ConfigurationError,
  DurableFlowError 
} from './errors';
import { ValidationUtils, DurationUtils } from './utils';

// =================== MAIN CLIENT INTERFACE ===================

export interface DurableFlowClient {
  /**
   * Workflow client for workflow operations
   */
  readonly workflow: WorkflowClient;

  /**
   * Activity client for activity operations
   */
  readonly activity: ActivityClient;

  /**
   * Check if client is connected
   */
  isConnected(): boolean;

  /**
   * Get connection status
   */
  getConnectionStatus(): {
    connected: boolean;
    namespace: string;
    hostPort: string;
    lastError?: string;
  };

  /**
   * Test connection to the server
   */
  testConnection(): Promise<boolean>;

  /**
   * Close the client and cleanup resources
   */
  close(): Promise<void>;
}

// =================== CLIENT IMPLEMENTATION ===================

export class DurableFlowClientImpl implements DurableFlowClient {
  public readonly workflow: WorkflowClient;
  public readonly activity: ActivityClient;
  
  private readonly config: ClientConfig;
  private connected: boolean = false;
  private lastError?: string;
  private connectionPromise?: Promise<void>;

  constructor(config: ClientConfig) {
    // Validate configuration
    ValidationUtils.validateClientConfig(config);
    
    this.config = { ...config }; // Clone to prevent external mutations
    
    // Initialize sub-clients
    this.workflow = new WorkflowClientImpl(config.namespace, config);
    this.activity = new ActivityClientImpl();
  }

  isConnected(): boolean {
    return this.connected;
  }

  getConnectionStatus(): {
    connected: boolean;
    namespace: string;
    hostPort: string;
    lastError?: string;
  } {
    return {
      connected: this.connected,
      namespace: this.config.namespace,
      hostPort: this.config.hostPort,
      lastError: this.lastError
    };
  }

  async testConnection(): Promise<boolean> {
    try {
      console.log(`Testing connection to durable-flow server: ${this.config.hostPort}`);
      
      // Simulate connection test
      await this.performConnectionTest();
      
      this.connected = true;
      this.lastError = undefined;
      
      console.log('Connection test successful');
      return true;
      
    } catch (error) {
      this.connected = false;
      this.lastError = error instanceof Error ? error.message : String(error);
      
      console.error('Connection test failed:', this.lastError);
      return false;
    }
  }

  async close(): Promise<void> {
    console.log('Closing durable-flow client connection');
    
    try {
      // Cancel any pending connection attempts
      this.connectionPromise = undefined;
      
      // Perform cleanup
      await this.performCleanup();
      
      this.connected = false;
      this.lastError = undefined;
      
      console.log('Client connection closed successfully');
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error('Error during client cleanup:', errorMessage);
      throw new DurableFlowError(`Failed to close client: ${errorMessage}`, error as Error);
    }
  }

  // =================== INTERNAL CONNECTION MANAGEMENT ===================

  /**
   * Ensure client is connected (used internally by workflow/activity clients)
   */
  async ensureConnected(): Promise<void> {
    if (this.connected) {
      return;
    }

    // If connection is already in progress, wait for it
    if (this.connectionPromise) {
      return this.connectionPromise;
    }

    // Start new connection attempt
    this.connectionPromise = this.performConnection();
    
    try {
      await this.connectionPromise;
    } finally {
      this.connectionPromise = undefined;
    }
  }

  private async performConnection(): Promise<void> {
    console.log(`Connecting to durable-flow server: ${this.config.hostPort}`);
    
    try {
      // Validate credentials if provided
      if (this.config.credentials) {
        await this.validateCredentials();
      }

      // Perform connection handshake
      await this.performConnectionHandshake();
      
      // Test basic functionality
      await this.performConnectionTest();
      
      this.connected = true;
      this.lastError = undefined;
      
      console.log(`Successfully connected to durable-flow server: ${this.config.namespace}`);
      
    } catch (error) {
      this.connected = false;
      
      if (error instanceof DurableFlowError) {
        this.lastError = error.message;
        throw error;
      }
      
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.lastError = errorMessage;
      
      console.error('Connection failed:', errorMessage);
      throw new ConnectionError(`Failed to connect to ${this.config.hostPort}: ${errorMessage}`, error as Error);
    }
  }

  private async validateCredentials(): Promise<void> {
    const { credentials } = this.config;
    
    if (!credentials || credentials.type === 'none') {
      return; // No credentials to validate
    }

    console.log(`Validating ${credentials.type} credentials`);
    
    if (credentials.type === 'tls' || credentials.type === 'mtls') {
      if (!credentials.cert) {
        throw new AuthenticationError('TLS certificate is required');
      }
      
      if (credentials.type === 'mtls' && !credentials.key) {
        throw new AuthenticationError('TLS private key is required for mTLS');
      }

      // In real implementation, validate certificate format and expiration
      await this.delay(50); // Simulate validation time
    }
  }

  private async performConnectionHandshake(): Promise<void> {
    console.log('Performing connection handshake');
    
    // Simulate handshake protocol
    await this.delay(100);
    
    // Check if server is reachable
    if (this.config.hostPort.includes('unreachable')) {
      throw new ConnectionError('Server is unreachable');
    }
    
    // Check if namespace exists
    if (this.config.namespace.includes('invalid')) {
      throw new ConfigurationError('Invalid namespace');
    }
  }

  private async performConnectionTest(): Promise<void> {
    console.log('Testing connection functionality');
    
    // Simulate basic connectivity test
    await this.delay(50);
    
    // Test with timeout if configured
    if (this.config.timeout) {
      const timeoutMs = DurationUtils.toMilliseconds(this.config.timeout);
      
      const testPromise = this.delay(25);
      const timeoutPromise = this.delay(timeoutMs).then(() => {
        throw new ConnectionError('Connection test timed out');
      });
      
      await Promise.race([testPromise, timeoutPromise]);
    }
  }

  private async performCleanup(): Promise<void> {
    console.log('Performing client cleanup');
    
    // Simulate cleanup operations
    await this.delay(50);
    
    // In real implementation, this would:
    // - Close gRPC connections
    // - Cancel pending requests
    // - Clean up event listeners
    // - Release resources
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// =================== CLIENT FACTORY ===================

/**
 * Create a new durable-flow client
 */
export function createClient(config: ClientConfig): DurableFlowClient {
  return new DurableFlowClientImpl(config);
}

/**
 * Create a client with default configuration
 */
export function createDefaultClient(overrides?: Partial<ClientConfig>): DurableFlowClient {
  const defaultConfig: ClientConfig = {
    hostPort: process.env.DURABLE_FLOW_HOST || 'localhost:7233',
    namespace: process.env.DURABLE_FLOW_NAMESPACE || 'default',
    credentials: {
      type: 'none'
    },
    retryPolicy: {
      maxAttempts: 3,
      initialInterval: DurationUtils.fromSeconds(1),
      maxInterval: DurationUtils.fromMinutes(1),
      backoffCoefficient: 2.0,
      nonRetryableErrorTypes: ['ValidationError', 'AuthenticationError']
    },
    timeout: DurationUtils.fromSeconds(30)
  };

  const config = { ...defaultConfig, ...overrides };
  return createClient(config);
}

// =================== CONNECTION POOL MANAGEMENT ===================

export class ClientPool {
  private static instance?: ClientPool;
  private readonly clients = new Map<string, DurableFlowClient>();
  private readonly configs = new Map<string, ClientConfig>();

  private constructor() {}

  static getInstance(): ClientPool {
    if (!ClientPool.instance) {
      ClientPool.instance = new ClientPool();
    }
    return ClientPool.instance;
  }

  /**
   * Get or create a client for the given configuration
   */
  getClient(config: ClientConfig, poolKey?: string): DurableFlowClient {
    const key = poolKey || this.generatePoolKey(config);
    
    let client = this.clients.get(key);
    if (!client) {
      client = createClient(config);
      this.clients.set(key, client);
      this.configs.set(key, config);
      
      console.log(`Created new pooled client: ${key}`);
    }
    
    return client;
  }

  /**
   * Close and remove a client from the pool
   */
  async removeClient(poolKey: string): Promise<void> {
    const client = this.clients.get(poolKey);
    if (client) {
      await client.close();
      this.clients.delete(poolKey);
      this.configs.delete(poolKey);
      
      console.log(`Removed pooled client: ${poolKey}`);
    }
  }

  /**
   * Close all clients in the pool
   */
  async closeAll(): Promise<void> {
    console.log(`Closing ${this.clients.size} pooled clients`);
    
    const closePromises = Array.from(this.clients.values()).map(client => client.close());
    await Promise.all(closePromises);
    
    this.clients.clear();
    this.configs.clear();
    
    console.log('All pooled clients closed');
  }

  /**
   * Get pool status
   */
  getPoolStatus(): Array<{
    key: string;
    config: ClientConfig;
    connected: boolean;
  }> {
    return Array.from(this.clients.entries()).map(([key, client]) => ({
      key,
      config: this.configs.get(key)!,
      connected: client.isConnected()
    }));
  }

  private generatePoolKey(config: ClientConfig): string {
    return `${config.hostPort}:${config.namespace}`;
  }
}

// =================== HELPER FUNCTIONS ===================

/**
 * Get a shared client from the global pool
 */
export function getSharedClient(config: ClientConfig, poolKey?: string): DurableFlowClient {
  return ClientPool.getInstance().getClient(config, poolKey);
}

/**
 * Close shared client pool
 */
export async function closeSharedClients(): Promise<void> {
  await ClientPool.getInstance().closeAll();
}