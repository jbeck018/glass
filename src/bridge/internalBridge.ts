/**
 * Internal Bridge - Event Bus for Inter-Bridge Communication
 * Provides internal event handling between different bridge components
 * Type-safe EventEmitter with comprehensive event type definitions
 */

// TypeScript errors suppressed during migration
import { EventEmitter } from 'events';
import type { User, Team, TeamMember } from '@mindstream/types';

/**
 * Internal Bridge Event Map
 * Defines all possible internal events and their payload types
 */
interface InternalBridgeEvents {
  // Content protection events
  'content-protection-changed': boolean;
  'window-protection-toggled': { enabled: boolean; windowId?: string };
  
  // Team management events
  'team-member-added': {
    teamId: string;
    member: TeamMember;
    addedBy: string;
  };
  'team-member-removed': {
    teamId: string;
    memberId: string;
    removedBy: string;
  };
  'team-deleted': {
    teamId: string;
    deletedBy: string;
  };
  'team-created': {
    team: Team;
    createdBy: string;
  };
  'team-updated': {
    teamId: string;
    updates: Partial<Team>;
    updatedBy: string;
  };
  'team-switched': {
    fromTeamId?: string;
    toTeamId: string;
    userId: string;
  };
  
  // Window management events
  'window-focus-changed': {
    windowId: string;
    focused: boolean;
    timestamp: number;
  };
  'window-visibility-changed': {
    windowId: string;
    visible: boolean;
    reason?: string;
  };
  'window-moved': {
    windowId: string;
    position: { x: number; y: number };
  };
  'window-resized': {
    windowId: string;
    size: { width: number; height: number };
  };
  'window:requestVisibility': {
    name: string;
    visible: boolean;
  };
  
  // Session management events
  'session-created': {
    sessionId: string;
    userId: string;
    type: 'ask' | 'listen' | 'summary';
    metadata?: Record<string, unknown>;
  };
  'session-updated': {
    sessionId: string;
    updates: Record<string, unknown>;
    updatedBy: string;
  };
  'session-ended': {
    sessionId: string;
    userId: string;
    duration?: number;
  };
  
  // Authentication events
  'user-authenticated': {
    user: User;
    timestamp: number;
  };
  'user-logout': {
    userId: string;
    timestamp: number;
  };
  'auth-state-changed': {
    authenticated: boolean;
    user?: User;
  };
  
  // Model and provider events
  'model-state-changed': {
    provider: string;
    model?: string;
    status: 'connected' | 'disconnected' | 'error';
  };
  'provider-configured': {
    provider: string;
    configured: boolean;
  };
  'api-key-updated': {
    provider: string;
    hasKey: boolean;
  };
  
  // Collaboration events
  'collaboration-started': {
    collaborationId: string;
    sessionId: string;
    teamId: string;
    initiatedBy: string;
  };
  'collaboration-ended': {
    collaborationId: string;
    endedBy: string;
    duration?: number;
  };
  'participant-joined': {
    collaborationId: string;
    userId: string;
    timestamp: number;
  };
  'participant-left': {
    collaborationId: string;
    userId: string;
    timestamp: number;
  };
  
  // Bridge lifecycle events
  'bridge-manager:initialized': {
    bridges: string[];
    timestamp: number;
  };
  'bridge-manager:shutdown': {
    bridges: string[];
    timestamp: number;
  };
  'bridge-manager:error': {
    bridge: string;
    error: Error;
    timestamp: number;
  };
  
  // Performance and monitoring events
  'performance-warning': {
    component: string;
    metric: string;
    value: number;
    threshold: number;
  };
  'memory-warning': {
    usage: NodeJS.MemoryUsage;
    threshold: number;
  };
  'error-occurred': {
    component: string;
    error: Error;
    context?: Record<string, unknown>;
    timestamp: number;
  };
  
  // Settings events
  'settings-changed': {
    setting: string;
    oldValue: unknown;
    newValue: unknown;
    changedBy: string;
  };
  'preferences-updated': {
    preferences: Record<string, unknown>;
    updatedBy: string;
  };
  
  // Audio and transcription events
  'audio-capture-started': {
    source: 'microphone' | 'system';
    sessionId: string;
  };
  'audio-capture-stopped': {
    source: 'microphone' | 'system';
    sessionId: string;
    duration?: number;
  };
  'transcription-received': {
    sessionId: string;
    text: string;
    isPartial: boolean;
    speaker?: string;
  };
  
  // Generic events
  'debug': {
    component: string;
    message: string;
    data?: unknown;
  };
  'info': {
    component: string;
    message: string;
    data?: unknown;
  };
  'warning': {
    component: string;
    message: string;
    data?: unknown;
  };
}

/**
 * Type-safe Internal Bridge Event Emitter
 */
class TypedInternalBridge extends EventEmitter {
  /**
   * Emit a typed event
   */
  emit<K extends keyof InternalBridgeEvents>(
    event: K,
    data: InternalBridgeEvents[K]
  ): boolean {
    return super.emit(event, data);
  }

  /**
   * Listen for a typed event
   */
  on<K extends keyof InternalBridgeEvents>(
    event: K,
    listener: (data: InternalBridgeEvents[K]) => void
  ): this {
    return super.on(event, listener);
  }

  /**
   * Listen for a typed event once
   */
  once<K extends keyof InternalBridgeEvents>(
    event: K,
    listener: (data: InternalBridgeEvents[K]) => void
  ): this {
    return super.once(event, listener);
  }

  /**
   * Remove a typed event listener
   */
  off<K extends keyof InternalBridgeEvents>(
    event: K,
    listener: (data: InternalBridgeEvents[K]) => void
  ): this {
    return super.off(event, listener);
  }

  /**
   * Remove all listeners for a typed event
   */
  removeAllListeners<K extends keyof InternalBridgeEvents>(event?: K): this {
    return super.removeAllListeners(event);
  }

  /**
   * Get the number of listeners for a typed event
   */
  listenerCount<K extends keyof InternalBridgeEvents>(event: K): number {
    return super.listenerCount(event);
  }

  /**
   * Get all listeners for a typed event
   */
  listeners<K extends keyof InternalBridgeEvents>(
    event: K
  ): Array<(data: InternalBridgeEvents[K]) => void> {
    return super.listeners(event) as Array<(data: InternalBridgeEvents[K]) => void>;
  }
}

/**
 * Internal Bridge Interface
 */
interface IInternalBridge {
  // Event emitter methods
  emit<K extends keyof InternalBridgeEvents>(event: K, data: InternalBridgeEvents[K]): boolean;
  on<K extends keyof InternalBridgeEvents>(event: K, listener: (data: InternalBridgeEvents[K]) => void): IInternalBridge;
  once<K extends keyof InternalBridgeEvents>(event: K, listener: (data: InternalBridgeEvents[K]) => void): IInternalBridge;
  off<K extends keyof InternalBridgeEvents>(event: K, listener: (data: InternalBridgeEvents[K]) => void): IInternalBridge;
  removeAllListeners<K extends keyof InternalBridgeEvents>(event?: K): IInternalBridge;
  
  // Utility methods
  getEventNames(): (keyof InternalBridgeEvents)[];
  getMaxListeners(): number;
  setMaxListeners(max: number): IInternalBridge;
  
  // Bridge-specific methods
  broadcastToFeatureBridges(event: string, data: unknown): void;
  broadcastToTeamBridges(event: string, data: unknown): void;
  broadcastToCollaborationBridges(event: string, data: unknown): void;
  
  // Health and monitoring
  getHealthInfo(): Record<string, unknown>;
  getListenerStatistics(): Record<string, number>;
}

/**
 * Internal Bridge Implementation
 */
class InternalBridge extends TypedInternalBridge implements IInternalBridge {
  private readonly maxListeners: number = 100;
  private readonly debugMode: boolean;
  private eventHistory: Array<{ event: string; timestamp: number; data?: unknown }> = [];
  private readonly maxHistorySize: number = 1000;

  constructor() {
    super();
    this.debugMode = process.env.NODE_ENV === 'development';
    this.setMaxListeners(this.maxListeners);
    
    // Setup error handling
    this.on('error' as any, (error: Error) => {
      console.error('[InternalBridge] EventEmitter error:', error);
    });
    
    if (this.debugMode) {
      this.setupDebugLogging();
    }
  }

  /**
   * Override emit to add debugging and history tracking
   */
  emit<K extends keyof InternalBridgeEvents>(
    event: K,
    data: InternalBridgeEvents[K]
  ): boolean {
    // Add to event history
    this.addToHistory(event as string, data);
    
    // Debug logging
    if (this.debugMode) {
      console.debug(`[InternalBridge] Emitting event '${event}':`, data);
    }
    
    return super.emit(event, data);
  }

  /**
   * Broadcast event to feature bridges
   */
  broadcastToFeatureBridges(event: string, data: unknown): void {
    this.emit('debug', {
      component: 'InternalBridge',
      message: `Broadcasting to feature bridges: ${event}`,
      data: { event, data }
    });
    
    // Feature bridges can listen to these events
    super.emit(`feature:${event}` as keyof InternalBridgeEvents, data as any);
  }

  /**
   * Broadcast event to team bridges
   */
  broadcastToTeamBridges(event: string, data: unknown): void {
    this.emit('debug', {
      component: 'InternalBridge',
      message: `Broadcasting to team bridges: ${event}`,
      data: { event, data }
    });
    
    super.emit(`team:${event}` as keyof InternalBridgeEvents, data as any);
  }

  /**
   * Broadcast event to collaboration bridges
   */
  broadcastToCollaborationBridges(event: string, data: unknown): void {
    this.emit('debug', {
      component: 'InternalBridge',
      message: `Broadcasting to collaboration bridges: ${event}`,
      data: { event, data }
    });
    
    super.emit(`collaboration:${event}` as keyof InternalBridgeEvents, data as any);
  }

  /**
   * Get health information
   */
  getHealthInfo(): Record<string, unknown> {
    const eventNames = this.eventNames();
    const listenerCounts: Record<string, number> = {};
    
    eventNames.forEach(eventName => {
      listenerCounts[eventName as string] = this.listenerCount(eventName as any);
    });
    
    return {
      status: 'healthy',
      total_events: eventNames.length,
      total_listeners: Object.values(listenerCounts).reduce((sum, count) => sum + count, 0),
      max_listeners: this.getMaxListeners(),
      event_history_size: this.eventHistory.length,
      listener_counts: listenerCounts,
      memory_usage: process.memoryUsage(),
      uptime: process.uptime(),
      debug_mode: this.debugMode,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Get listener statistics
   */
  getListenerStatistics(): Record<string, number> {
    const stats: Record<string, number> = {};
    const eventNames = this.eventNames();
    
    eventNames.forEach(eventName => {
      stats[eventName as string] = this.listenerCount(eventName as any);
    });
    
    return stats;
  }

  /**
   * Get recent event history
   */
  getEventHistory(limit: number = 50): Array<{ event: string; timestamp: number; data?: unknown }> {
    return this.eventHistory.slice(-limit);
  }

  /**
   * Clear event history
   */
  clearEventHistory(): void {
    this.eventHistory = [];
  }

  /**
   * Add event to history
   */
  private addToHistory(event: string, data?: unknown): void {
    this.eventHistory.push({
      event,
      timestamp: Date.now(),
      data: this.debugMode ? data : undefined // Only store data in debug mode
    });
    
    // Limit history size
    if (this.eventHistory.length > this.maxHistorySize) {
      this.eventHistory = this.eventHistory.slice(-this.maxHistorySize / 2);
    }
  }

  /**
   * Setup debug logging for all events
   */
  private setupDebugLogging(): void {
    const originalEmit = this.emit.bind(this);
    
    // Log all events in debug mode
    this.onAny((event: string, data: unknown) => {
      if (event !== 'debug') { // Avoid infinite loops
        console.debug(`[InternalBridge] Event '${event}' emitted with ${this.listenerCount(event as any)} listeners`);
      }
    });
  }

  /**
   * Listen to any event (wildcard listener)
   */
  private onAny(listener: (event: string, data: unknown) => void): void {
    const originalEmit = super.emit.bind(this);
    
    // Override emit to call the wildcard listener
    (this as any).emit = function<K extends keyof InternalBridgeEvents>(
      event: K, 
      data: InternalBridgeEvents[K]
    ) {
      listener(event as string, data);
      return originalEmit.call(this, event, data);
    };
  }

  /**
   * Get event names (required by IInternalBridge interface)
   */
  getEventNames(): (keyof InternalBridgeEvents)[] {
    return [
      'feature:data-updated',
      'team:member-added',
      'team:member-removed', 
      'team:role-changed',
      'collaboration:session-started',
      'collaboration:session-ended',
      'collaboration:participant-joined',
      'collaboration:participant-left',
      'bridge-manager:initialization-complete',
      'bridge-manager:shutdown',
      'window:focus-changed',
      'window:visibility-changed',
      'content-protection-changed',
      'debug'
    ] as (keyof InternalBridgeEvents)[];
  }

  /**
   * Graceful shutdown
   */
  shutdown(): void {
    console.log('[InternalBridge] Shutting down internal bridge...');
    
    // Emit shutdown event
    this.emit('bridge-manager:shutdown', {
      bridges: ['internal'],
      timestamp: Date.now()
    });
    
    // Clear all listeners
    this.removeAllListeners();
    
    // Clear history
    this.clearEventHistory();
    
    console.log('[InternalBridge] Internal bridge shutdown completed');
  }
}

// Create singleton instance
const internalBridge = new InternalBridge();

// Export types for external use
export type { InternalBridgeEvents, IInternalBridge };
export default internalBridge;
export { InternalBridge };

// Legacy CommonJS export for backward compatibility
module.exports = internalBridge;

// Example event handlers that can be used by other bridges:
// internalBridge.on('content-protection-changed', (enabled) => {
//   // windowManager에서 처리
//   console.log('Content protection changed:', enabled);
// });