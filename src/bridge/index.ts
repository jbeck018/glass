/**
 * Bridge Index - Central Bridge Management
 * Manages all IPC bridges for MindStream Glass application
 * Type-safe unified initialization and management for all communication bridges
 */

import { EventEmitter } from 'events';
import type { IFeatureBridge } from './featureBridge';
import type { ITeamBridge } from './teamBridge';
import type { ICollaborationBridge } from './collaborationBridge';
import type { IInternalBridge } from './internalBridge';
import type { IWindowBridge } from './windowBridge';
import type { IUpdateBridge } from './updateBridge';

// Import bridge instances
import featureBridge from './featureBridge';
import windowBridge from './windowBridge';
import internalBridge from './internalBridge';
import teamBridge from './teamBridge';
import collaborationBridge from './collaborationBridge';
import updateBridge from './updateBridge';

/**
 * Bridge type definitions
 */
type BridgeName = 'internal' | 'window' | 'feature' | 'team' | 'collaboration' | 'update';

type BridgeInstance = 
  | IInternalBridge 
  | IWindowBridge 
  | IFeatureBridge 
  | ITeamBridge 
  | ICollaborationBridge
  | IUpdateBridge;

interface BridgeInfo {
  instance: BridgeInstance;
  initialized: boolean;
  initializeMethod?: () => Promise<void>;
  shutdownMethod?: () => Promise<void>;
}

/**
 * Bridge lifecycle events
 */
interface BridgeManagerEvents {
  'bridge-initialized': { bridge: BridgeName; duration: number };
  'bridge-error': { bridge: BridgeName; error: Error };
  'error': Error;
  'all-bridges-initialized': { bridges: BridgeName[]; totalDuration: number };
  'bridge-shutdown': { bridge: BridgeName };
  'all-bridges-shutdown': { bridges: BridgeName[] };
  'bridge-status-changed': { bridge: BridgeName; status: 'initializing' | 'ready' | 'error' | 'shutdown' };
}

/**
 * Bridge Manager Interface
 */
interface IBridgeManager {
  // Lifecycle methods
  initializeAll(): Promise<void>;
  shutdown(): Promise<void>;
  restart(): Promise<void>;
  
  // Bridge access
  getBridge<T extends BridgeName>(bridgeName: T): BridgeInstance | null;
  isInitialized(): boolean;
  
  // Status and monitoring
  getStatus(): Record<string, unknown>;
  getHealthInfo(): Record<string, unknown>;
  
  // Event handling
  on<K extends keyof BridgeManagerEvents>(event: K, listener: (data: BridgeManagerEvents[K]) => void): void;
  off<K extends keyof BridgeManagerEvents>(event: K, listener: (data: BridgeManagerEvents[K]) => void): void;
  emit<K extends keyof BridgeManagerEvents>(event: K, data: BridgeManagerEvents[K]): void;
}

/**
 * Central bridge manager that handles initialization and management
 * of all IPC communication bridges in the application
 */
class BridgeManager extends EventEmitter implements IBridgeManager {
  private readonly bridges = new Map<BridgeName, BridgeInfo>();
  private initialized = false;
  private readonly initializationOrder: BridgeName[] = [
    'internal',    // Internal event bus - must be first
    'window',      // Window management
    'feature',     // Core features (ask, listen, settings, etc.)
    'update',      // Auto-update functionality
    'team',        // Team management operations
    'collaboration' // Real-time collaboration
  ];
  private initializationStartTime = 0;

  constructor() {
    super();
    this.setupBridges();
    this.setupErrorHandling();
  }

  /**
   * Setup bridge instances
   */
  private setupBridges(): void {
    // Register bridges with their initialization methods
    this.bridges.set('internal', {
      instance: internalBridge,
      initialized: false,
      // Internal bridge doesn't need initialization
    });

    this.bridges.set('window', {
      instance: windowBridge,
      initialized: false,
      initializeMethod: () => windowBridge.initialize()
    });

    this.bridges.set('feature', {
      instance: featureBridge,
      initialized: false,
      initializeMethod: () => featureBridge.initialize()
    });

    this.bridges.set('team', {
      instance: teamBridge,
      initialized: false,
      initializeMethod: () => teamBridge.initialize()
    });

    this.bridges.set('collaboration', {
      instance: collaborationBridge,
      initialized: false,
      initializeMethod: () => collaborationBridge.initialize()
    });

    this.bridges.set('update', {
      instance: updateBridge,
      initialized: false,
      initializeMethod: () => updateBridge.initialize()
    });
  }

  /**
   * Setup error handling for the bridge manager
   */
  private setupErrorHandling(): void {
    this.on('error', (error: Error) => {
      console.error('[BridgeManager] Unhandled error:', error);
      internalBridge.emit('bridge-manager:error', {
        bridge: 'manager',
        error,
        timestamp: Date.now()
      });
    });
  }

  /**
   * Initialize all bridges in the correct order
   */
  async initializeAll(): Promise<void> {
    if (this.initialized) {
      console.warn('[BridgeManager] Bridges already initialized');
      return;
    }

    console.log('[BridgeManager] Initializing all IPC bridges...');
    this.initializationStartTime = Date.now();
    const errors: Array<{ bridge: BridgeName; error: Error }> = [];

    try {
      // Initialize bridges in order
      for (const bridgeName of this.initializationOrder) {
        await this.initializeBridge(bridgeName, errors);
      }

      // Check if all critical bridges initialized successfully
      const criticalBridges: BridgeName[] = ['internal', 'window', 'feature', 'update'];
      const failedCritical = criticalBridges.filter(name => {
        const bridge = this.bridges.get(name);
        return !bridge?.initialized;
      });

      if (failedCritical.length > 0) {
        throw new Error(`Critical bridges failed to initialize: ${failedCritical.join(', ')}`);
      }

      this.initialized = true;
      const totalDuration = Date.now() - this.initializationStartTime;
      
      console.log(`[BridgeManager] All bridges initialized successfully in ${totalDuration}ms`);

      // Setup inter-bridge communication
      this.setupBridgeCommunication();

      // Emit success event
      this.emit('all-bridges-initialized', {
        bridges: this.initializationOrder.filter(name => this.bridges.get(name)?.initialized),
        totalDuration
      });

      // Notify internal bridge
      internalBridge.emit('bridge-manager:initialized', {
        bridges: Array.from(this.bridges.keys()),
        timestamp: Date.now()
      });

    } catch (error) {
      console.error('[BridgeManager] Failed to initialize bridges:', error);
      
      // Log individual bridge errors
      if (errors.length > 0) {
        console.error('[BridgeManager] Individual bridge errors:', errors);
      }
      
      throw error;
    }
  }

  /**
   * Initialize a single bridge
   */
  private async initializeBridge(bridgeName: BridgeName, errors: Array<{ bridge: BridgeName; error: Error }>): Promise<void> {
    const bridgeInfo = this.bridges.get(bridgeName);
    if (!bridgeInfo) {
      throw new Error(`Bridge '${bridgeName}' not found`);
    }

    console.log(`[BridgeManager] Initializing ${bridgeName} bridge...`);
    this.emit('bridge-status-changed', { bridge: bridgeName, status: 'initializing' });
    
    const startTime = Date.now();
    
    try {
      if (bridgeInfo.initializeMethod) {
        await bridgeInfo.initializeMethod();
      } else if (bridgeName === 'internal') {
        // Internal bridge is just an EventEmitter, no initialization needed
        console.log(`[BridgeManager] ${bridgeName} bridge ready (EventEmitter)`);
      } else {
        console.warn(`[BridgeManager] ${bridgeName} bridge has no initialize method`);
      }

      bridgeInfo.initialized = true;
      const duration = Date.now() - startTime;
      
      console.log(`[BridgeManager] ${bridgeName} bridge initialized successfully in ${duration}ms`);
      
      this.emit('bridge-initialized', { bridge: bridgeName, duration });
      this.emit('bridge-status-changed', { bridge: bridgeName, status: 'ready' });
      
    } catch (error) {
      const bridgeError = error as Error;
      console.error(`[BridgeManager] Failed to initialize ${bridgeName} bridge:`, bridgeError);
      
      errors.push({ bridge: bridgeName, error: bridgeError });
      this.emit('bridge-error', { bridge: bridgeName, error: bridgeError });
      this.emit('bridge-status-changed', { bridge: bridgeName, status: 'error' });
      
      // For non-critical bridges, continue initialization
      const criticalBridges: BridgeName[] = ['internal', 'window', 'feature', 'update'];
      if (criticalBridges.includes(bridgeName)) {
        throw bridgeError;
      }
    }
  }

  /**
   * Setup communication between bridges using the internal event bus
   */
  private setupBridgeCommunication(): void {
    console.log('[BridgeManager] Setting up inter-bridge communication...');

    try {
      // Team events that collaboration bridge should listen to
      internalBridge.on('team-member-added', (data) => {
        // Notify collaboration bridge to update permissions
        if (collaborationBridge.events) {
          collaborationBridge.events.emit('team-member-added', data);
        }
      });

      internalBridge.on('team-member-removed', (data) => {
        // Notify collaboration bridge to remove user from active sessions
        if (collaborationBridge.events) {
          collaborationBridge.events.emit('team-member-removed', data);
        }
      });

      internalBridge.on('team-deleted', (data) => {
        // Notify collaboration bridge to end all team sessions
        if (collaborationBridge.events) {
          collaborationBridge.events.emit('team-deleted', data);
        }
      });

      // Window events that other bridges might need
      internalBridge.on('window-focus-changed', (data) => {
        // Could be used for presence updates in collaboration
        if (collaborationBridge.events) {
          collaborationBridge.events.emit('window-focus-changed', data);
        }
      });

      // Feature events that team/collaboration bridges might need
      internalBridge.on('session-created', (data) => {
        // Notify team bridge for potential auto-sharing
        internalBridge.broadcastToTeamBridges('session-created', data);
      });

      console.log('[BridgeManager] Inter-bridge communication setup completed');
      
    } catch (error) {
      console.error('[BridgeManager] Failed to setup inter-bridge communication:', error);
    }
  }

  /**
   * Get a specific bridge instance with type safety
   */
  getBridge<T extends BridgeName>(bridgeName: T): BridgeInstance | null {
    const bridgeInfo = this.bridges.get(bridgeName);
    return bridgeInfo?.instance || null;
  }

  /**
   * Check if bridges are initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get status of all bridges
   */
  getStatus(): Record<string, unknown> {
    const status = {
      initialized: this.initialized,
      bridges: {} as Record<BridgeName, unknown>,
      total_bridges: this.bridges.size,
      initialization_order: this.initializationOrder,
      timestamp: new Date().toISOString()
    };

    for (const [name, bridgeInfo] of this.bridges.entries()) {
      status.bridges[name] = {
        initialized: bridgeInfo.initialized,
        has_initialize_method: !!bridgeInfo.initializeMethod,
        has_shutdown_method: !!bridgeInfo.shutdownMethod,
        instance_type: bridgeInfo.instance.constructor?.name || 'Unknown',
        status: bridgeInfo.initialized ? 'ready' : 'not_initialized'
      };

      // Get bridge-specific status if available
      try {
        if ('getStatus' in bridgeInfo.instance && typeof bridgeInfo.instance.getStatus === 'function') {
          (status.bridges[name] as any).bridge_status = bridgeInfo.instance.getStatus();
        }
      } catch (error) {
        (status.bridges[name] as any).status_error = (error as Error).message;
      }
    }

    return status;
  }

  /**
   * Get bridge statistics and health information
   */
  getHealthInfo(): Record<string, unknown> {
    const health = {
      status: this.initialized ? 'healthy' : 'not_initialized',
      bridges: {} as Record<string, unknown>,
      memory_usage: process.memoryUsage(),
      uptime: process.uptime(),
      initialization_time: this.initializationStartTime > 0 ? Date.now() - this.initializationStartTime : null,
      timestamp: new Date().toISOString()
    };

    // Check each bridge's health
    for (const [name, bridgeInfo] of this.bridges.entries()) {
      health.bridges[name] = {
        status: bridgeInfo.initialized ? 'active' : 'inactive',
        initialized: bridgeInfo.initialized,
        has_initialize: !!bridgeInfo.initializeMethod
      };

      // Get bridge-specific health info if available
      try {
        if ('getHealthInfo' in bridgeInfo.instance && typeof bridgeInfo.instance.getHealthInfo === 'function') {
          (health.bridges[name] as any).health_info = bridgeInfo.instance.getHealthInfo();
        }
      } catch (error) {
        (health.bridges[name] as any).health_error = (error as Error).message;
      }

      // Special health checks for specific bridges
      if (name === 'collaboration' && 'getStatus' in bridgeInfo.instance) {
        try {
          (health.bridges[name] as any).collaboration_status = bridgeInfo.instance.getStatus();
        } catch (error) {
          (health.bridges[name] as any).collaboration_error = (error as Error).message;
        }
      }

      if (name === 'internal') {
        try {
          (health.bridges[name] as any).internal_health = internalBridge.getHealthInfo();
        } catch (error) {
          (health.bridges[name] as any).internal_error = (error as Error).message;
        }
      }
    }

    return health;
  }

  /**
   * Shutdown all bridges gracefully
   */
  async shutdown(): Promise<void> {
    if (!this.initialized) {
      console.log('[BridgeManager] Bridges not initialized, nothing to shutdown');
      return;
    }

    console.log('[BridgeManager] Shutting down all bridges...');
    const startTime = Date.now();

    try {
      // Shutdown in reverse order
      const shutdownOrder = [...this.initializationOrder].reverse();

      for (const bridgeName of shutdownOrder) {
        await this.shutdownBridge(bridgeName);
      }

      // Clear initialization state
      this.initialized = false;
      this.initializationStartTime = 0;

      const duration = Date.now() - startTime;
      console.log(`[BridgeManager] All bridges shutdown completed in ${duration}ms`);

      // Emit shutdown events
      this.emit('all-bridges-shutdown', { bridges: shutdownOrder });
      internalBridge.emit('bridge-manager:shutdown', {
        bridges: shutdownOrder,
        timestamp: Date.now()
      });

    } catch (error) {
      console.error('[BridgeManager] Error during bridge shutdown:', error);
      throw error;
    }
  }

  /**
   * Shutdown a single bridge
   */
  private async shutdownBridge(bridgeName: BridgeName): Promise<void> {
    const bridgeInfo = this.bridges.get(bridgeName);
    if (!bridgeInfo || !bridgeInfo.initialized) {
      return;
    }

    console.log(`[BridgeManager] Shutting down ${bridgeName} bridge...`);
    this.emit('bridge-status-changed', { bridge: bridgeName, status: 'shutdown' });

    try {
      if (bridgeInfo.shutdownMethod) {
        await bridgeInfo.shutdownMethod();
      } else if ('shutdown' in bridgeInfo.instance && typeof bridgeInfo.instance.shutdown === 'function') {
        await bridgeInfo.instance.shutdown();
      }

      bridgeInfo.initialized = false;
      this.emit('bridge-shutdown', { bridge: bridgeName });
      
    } catch (error) {
      console.error(`[BridgeManager] Error shutting down ${bridgeName} bridge:`, error);
      this.emit('bridge-error', { bridge: bridgeName, error: error as Error });
    }
  }

  /**
   * Restart all bridges
   */
  async restart(): Promise<void> {
    console.log('[BridgeManager] Restarting all bridges...');
    await this.shutdown();
    await this.initializeAll();
    console.log('[BridgeManager] Bridge restart completed');
  }

  /**
   * Type-safe event emitter methods
   */
  emit<K extends keyof BridgeManagerEvents>(event: K, data: BridgeManagerEvents[K]): boolean {
    return super.emit(event, data);
  }

  on<K extends keyof BridgeManagerEvents>(event: K, listener: (data: BridgeManagerEvents[K]) => void): this {
    return super.on(event, listener);
  }

  off<K extends keyof BridgeManagerEvents>(event: K, listener: (data: BridgeManagerEvents[K]) => void): this {
    return super.off(event, listener);
  }

  /**
   * Get bridge performance metrics
   */
  getPerformanceMetrics(): Record<string, unknown> {
    return {
      initialization_time: this.initializationStartTime > 0 ? Date.now() - this.initializationStartTime : null,
      initialized_bridges: Array.from(this.bridges.entries())
        .filter(([, info]) => info.initialized)
        .map(([name]) => name),
      total_bridges: this.bridges.size,
      memory_usage: process.memoryUsage(),
      timestamp: new Date().toISOString()
    };
  }
}

// Create singleton instance
const bridgeManager = new BridgeManager();

// Export types
export type { IBridgeManager, BridgeName, BridgeInstance, BridgeManagerEvents };

// Export both the manager and individual bridges for backward compatibility
export {
  // Primary interface
  bridgeManager,
  
  // Individual bridges for direct access if needed
  featureBridge,
  windowBridge,
  internalBridge,
  teamBridge,
  collaborationBridge,
  updateBridge,

  // Bridge manager class
  BridgeManager
};

// Convenience methods
export const initialize = () => bridgeManager.initializeAll();
export const shutdown = () => bridgeManager.shutdown();
export const restart = () => bridgeManager.restart();
export const getStatus = () => bridgeManager.getStatus();
export const getHealth = () => bridgeManager.getHealthInfo();
export const isReady = () => bridgeManager.isInitialized();
export const getBridge = <T extends BridgeName>(name: T) => bridgeManager.getBridge(name);
export const on = <K extends keyof BridgeManagerEvents>(event: K, handler: (data: BridgeManagerEvents[K]) => void) => bridgeManager.on(event, handler);

// Default export
export default bridgeManager;

// Legacy CommonJS export for backward compatibility
module.exports = {
  // Primary interface
  bridgeManager,
  
  // Individual bridges for direct access if needed
  featureBridge,
  windowBridge,
  internalBridge,
  teamBridge,
  collaborationBridge,
  updateBridge,

  // Convenience methods
  initialize,
  shutdown,
  restart,
  getStatus,
  getHealth,
  isReady,
  getBridge,
  on
};