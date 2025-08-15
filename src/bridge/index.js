// src/bridge/index.js
/**
 * Bridge Index - Central Bridge Management
 * Manages all IPC bridges for MindStream Glass application
 * Provides unified initialization and management for all communication bridges
 */

const featureBridge = require('./featureBridge');
const windowBridge = require('./windowBridge');
const internalBridge = require('./internalBridge');
const teamBridge = require('./teamBridge');
const collaborationBridge = require('./collaborationBridge');

/**
 * Central bridge manager that handles initialization and management
 * of all IPC communication bridges in the application
 */
class BridgeManager {
  constructor() {
    this.bridges = new Map();
    this.initialized = false;
    this.initializationOrder = [
      'internal',    // Internal event bus - must be first
      'window',      // Window management
      'feature',     // Core features (ask, listen, settings, etc.)
      'team',        // Team management operations
      'collaboration' // Real-time collaboration
    ];
  }

  /**
   * Initialize all bridges in the correct order
   * @returns {Promise<void>}
   */
  async initializeAll() {
    if (this.initialized) {
      console.warn('[BridgeManager] Bridges already initialized');
      return;
    }

    console.log('[BridgeManager] Initializing all IPC bridges...');
    const startTime = Date.now();

    try {
      // Register bridges
      this.bridges.set('internal', internalBridge);
      this.bridges.set('window', windowBridge);
      this.bridges.set('feature', featureBridge);
      this.bridges.set('team', teamBridge);
      this.bridges.set('collaboration', collaborationBridge);

      // Initialize bridges in order
      for (const bridgeName of this.initializationOrder) {
        const bridge = this.bridges.get(bridgeName);
        if (!bridge) {
          throw new Error(`Bridge '${bridgeName}' not found`);
        }

        console.log(`[BridgeManager] Initializing ${bridgeName} bridge...`);
        
        if (typeof bridge.initialize === 'function') {
          await bridge.initialize();
          console.log(`[BridgeManager] ${bridgeName} bridge initialized successfully`);
        } else if (bridgeName === 'internal') {
          // Internal bridge is just an EventEmitter, no initialization needed
          console.log(`[BridgeManager] ${bridgeName} bridge ready (EventEmitter)`);
        } else {
          console.warn(`[BridgeManager] ${bridgeName} bridge has no initialize method`);
        }
      }

      this.initialized = true;
      const duration = Date.now() - startTime;
      console.log(`[BridgeManager] All bridges initialized successfully in ${duration}ms`);

      // Setup inter-bridge communication
      this.setupBridgeCommunication();

    } catch (error) {
      console.error('[BridgeManager] Failed to initialize bridges:', error);
      throw error;
    }
  }

  /**
   * Setup communication between bridges using the internal event bus
   * @private
   */
  setupBridgeCommunication() {
    console.log('[BridgeManager] Setting up inter-bridge communication...');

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
      if (teamBridge.events) {
        teamBridge.events.emit('session-created', data);
      }
    });

    console.log('[BridgeManager] Inter-bridge communication setup completed');
  }

  /**
   * Get a specific bridge instance
   * @param {string} bridgeName - Name of the bridge
   * @returns {Object|null} Bridge instance or null if not found
   */
  getBridge(bridgeName) {
    return this.bridges.get(bridgeName) || null;
  }

  /**
   * Check if bridges are initialized
   * @returns {boolean} Initialization status
   */
  isInitialized() {
    return this.initialized;
  }

  /**
   * Get status of all bridges
   * @returns {Object} Bridge status information
   */
  getStatus() {
    const status = {
      initialized: this.initialized,
      bridges: {},
      total_bridges: this.bridges.size,
      initialization_order: this.initializationOrder
    };

    for (const [name, bridge] of this.bridges.entries()) {
      status.bridges[name] = {
        exists: !!bridge,
        has_initialize: typeof bridge.initialize === 'function',
        has_events: !!bridge.events || !!bridge.on,
        type: bridge.constructor?.name || 'Unknown'
      };
    }

    return status;
  }

  /**
   * Shutdown all bridges gracefully
   * @returns {Promise<void>}
   */
  async shutdown() {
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
        const bridge = this.bridges.get(bridgeName);
        if (bridge && typeof bridge.shutdown === 'function') {
          console.log(`[BridgeManager] Shutting down ${bridgeName} bridge...`);
          await bridge.shutdown();
        }
      }

      // Clear all bridges
      this.bridges.clear();
      this.initialized = false;

      const duration = Date.now() - startTime;
      console.log(`[BridgeManager] All bridges shutdown completed in ${duration}ms`);

    } catch (error) {
      console.error('[BridgeManager] Error during bridge shutdown:', error);
      throw error;
    }
  }

  /**
   * Restart all bridges
   * @returns {Promise<void>}
   */
  async restart() {
    console.log('[BridgeManager] Restarting all bridges...');
    await this.shutdown();
    await this.initializeAll();
    console.log('[BridgeManager] Bridge restart completed');
  }

  /**
   * Register event handlers for bridge lifecycle events
   * @param {string} event - Event name ('initialized', 'shutdown', 'error')
   * @param {Function} handler - Event handler function
   */
  on(event, handler) {
    internalBridge.on(`bridge-manager:${event}`, handler);
  }

  /**
   * Emit bridge lifecycle events
   * @param {string} event - Event name
   * @param {*} data - Event data
   * @private
   */
  emit(event, data) {
    internalBridge.emit(`bridge-manager:${event}`, data);
  }

  /**
   * Get bridge statistics and health information
   * @returns {Object} Bridge health statistics
   */
  getHealthInfo() {
    const health = {
      status: this.initialized ? 'healthy' : 'not_initialized',
      bridges: {},
      memory_usage: process.memoryUsage(),
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    };

    // Check each bridge's health
    for (const [name, bridge] of this.bridges.entries()) {
      health.bridges[name] = {
        status: 'active',
        has_initialize: typeof bridge.initialize === 'function',
        has_events: !!bridge.events || !!bridge.on,
        listeners: bridge.listenerCount ? bridge.listenerCount() : 'unknown'
      };

      // Special health checks for specific bridges
      if (name === 'collaboration' && bridge.getStatistics) {
        try {
          health.bridges[name].statistics = bridge.getStatistics();
        } catch (error) {
          health.bridges[name].statistics_error = error.message;
        }
      }
    }

    return health;
  }
}

// Create singleton instance
const bridgeManager = new BridgeManager();

// Export both the manager and individual bridges for backward compatibility
module.exports = {
  // Primary interface
  bridgeManager,
  
  // Individual bridges for direct access if needed
  featureBridge,
  windowBridge,
  internalBridge,
  teamBridge,
  collaborationBridge,

  // Convenience methods
  initialize: () => bridgeManager.initializeAll(),
  shutdown: () => bridgeManager.shutdown(),
  restart: () => bridgeManager.restart(),
  getStatus: () => bridgeManager.getStatus(),
  getHealth: () => bridgeManager.getHealthInfo(),
  isReady: () => bridgeManager.isInitialized(),

  // Bridge access
  getBridge: (name) => bridgeManager.getBridge(name),

  // Event handling
  on: (event, handler) => bridgeManager.on(event, handler)
};