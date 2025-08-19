/**
 * Enhanced type definitions for Supabase RealtimeClient
 * 
 * Extends the base RealtimeClient type to include connection event handlers
 * that are used in our sync services.
 */

import { RealtimeClient, RealtimeChannel } from '@supabase/supabase-js';

/**
 * Enhanced RealtimeClient with connection event handlers
 */
export interface EnhancedRealtimeClient extends RealtimeClient {
  onOpen?: () => void;
  onClose?: () => void;
  onError?: (error: any) => void;
}

/**
 * Real-time connection state
 */
export type RealtimeConnectionState = 'connecting' | 'open' | 'closing' | 'closed';

/**
 * Connection event handlers
 */
export interface RealtimeConnectionHandlers {
  onOpen?: () => void;
  onClose?: (event?: CloseEvent) => void;
  onError?: (error: Event | Error) => void;
  onStateChange?: (state: RealtimeConnectionState) => void;
}

/**
 * Realtime client configuration
 */
export interface RealtimeClientConfig {
  url?: string;
  apiKey?: string;
  schema?: string;
  table?: string;
  heartbeatIntervalMs?: number;
  reconnectAfterMs?: number | ((tries: number) => number);
  logger?: (level: string, message: string, meta?: any) => void;
  transport?: WebSocket;
  timeout?: number;
}

/**
 * Enhanced channel subscription options
 */
export interface EnhancedChannelOptions {
  table: string;
  events?: ('INSERT' | 'UPDATE' | 'DELETE' | '*')[];
  filter?: string;
  schema?: string;
}

/**
 * Type-safe wrapper for RealtimeClient
 */
export class TypeSafeRealtimeClient {
  private client: RealtimeClient;
  private handlers: RealtimeConnectionHandlers = {};

  constructor(client: RealtimeClient) {
    this.client = client;
  }

  /**
   * Set connection opened handler
   */
  onOpen(handler: () => void): void {
    this.handlers.onOpen = handler;
    // Note: Actual Supabase implementation may require different approach
    // This is a type-safe wrapper that can be adapted to the actual API
  }

  /**
   * Set connection closed handler
   */
  onClose(handler: (event?: CloseEvent) => void): void {
    this.handlers.onClose = handler;
  }

  /**
   * Set error handler
   */
  onError(handler: (error: Event | Error) => void): void {
    this.handlers.onError = handler;
  }

  /**
   * Get the underlying client
   */
  getClient(): RealtimeClient {
    return this.client;
  }

  /**
   * Connect to realtime server
   */
  async connect(): Promise<void> {
    // Implementation would depend on actual Supabase RealtimeClient API
    // This provides a type-safe interface
  }

  /**
   * Disconnect from realtime server
   */
  disconnect(): void {
    this.client.disconnect();
  }

  /**
   * Create a channel subscription
   */
  channel(topic: string): RealtimeChannel {
    return this.client.channel(topic);
  }

  /**
   * Remove a channel
   */
  removeChannel(channel: RealtimeChannel): Promise<'ok' | 'timed out' | 'error'> {
    return this.client.removeChannel(channel);
  }

  /**
   * Remove all channels
   */
  removeAllChannels(): Promise<('ok' | 'timed out' | 'error')[]> {
    return this.client.removeAllChannels();
  }
}

/**
 * Type guard to check if client has enhanced features
 */
export function isEnhancedRealtimeClient(client: any): client is EnhancedRealtimeClient {
  return client && typeof client.onOpen !== 'undefined';
}

/**
 * Create a type-safe wrapper for RealtimeClient
 */
export function createTypeSafeRealtimeClient(client: RealtimeClient): TypeSafeRealtimeClient {
  return new TypeSafeRealtimeClient(client);
}