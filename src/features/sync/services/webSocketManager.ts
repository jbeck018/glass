/**
 * WebSocket Manager for MindStream Glass
 * 
 * High-performance WebSocket connection manager with automatic reconnection,
 * exponential backoff, compression, and low-latency communication for real-time sync.
 */

import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import { gzipSync, gunzipSync } from 'zlib';
import type {
  IWebSocketManager,
  ConnectionStatus,
  SyncStatus,
  SyncError,
  SyncErrorType,
  CompressionConfig,
  CompressedData
} from '../types';

/**
 * WebSocket configuration
 */
interface WebSocketConfig {
  url: string;
  protocols?: string[];
  auto_reconnect: boolean;
  max_reconnect_attempts: number;
  reconnect_backoff_base: number;
  reconnect_backoff_max: number;
  heartbeat_interval: number;
  connection_timeout: number;
  message_timeout: number;
  compression: CompressionConfig;
  rate_limit: {
    messages_per_second: number;
    burst_size: number;
  };
}

/**
 * Message envelope for WebSocket communication
 */
interface WebSocketMessage {
  id: string;
  type: string;
  timestamp: number;
  compressed: boolean;
  checksum?: string;
  payload: any;
}

/**
 * Pending message tracking
 */
interface PendingMessage {
  id: string;
  message: WebSocketMessage;
  timestamp: number;
  timeout_id: NodeJS.Timeout;
  resolve: (value: any) => void;
  reject: (error: Error) => void;
}

/**
 * Rate limiting state
 */
interface RateLimitState {
  tokens: number;
  last_refill: number;
  message_queue: Array<{
    message: any;
    timestamp: number;
  }>;
}

/**
 * Advanced WebSocket manager with enterprise features
 */
export class WebSocketManager extends EventEmitter implements IWebSocketManager {
  private config: WebSocketConfig;
  private ws: WebSocket | null = null;
  private status: SyncStatus = 'disconnected';
  private reconnectAttempts = 0;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private heartbeatTimer: NodeJS.Timeout | null = null;
  private connectionTimer: NodeJS.Timeout | null = null;
  
  // Message tracking
  private pendingMessages = new Map<string, PendingMessage>();
  private messageSequence = 0;
  
  // Rate limiting
  private rateLimitState: RateLimitState;
  
  // Connection metrics
  private connectionStartTime = 0;
  private lastHeartbeat = 0;
  private latencyHistory: number[] = [];
  private bytesSent = 0;
  private bytesReceived = 0;
  private messagesSent = 0;
  private messagesReceived = 0;
  private errorCount = 0;
  private lastError: string | null = null;

  constructor(config: WebSocketConfig) {
    super();
    
    this.config = {
      auto_reconnect: true,
      max_reconnect_attempts: 10,
      reconnect_backoff_base: 1000,
      reconnect_backoff_max: 30000,
      heartbeat_interval: 30000,
      connection_timeout: 10000,
      message_timeout: 5000,
      compression: {
        enabled: true,
        algorithm: 'gzip',
        level: 6,
        min_size_bytes: 1024
      },
      rate_limit: {
        messages_per_second: 10,
        burst_size: 20
      },
      ...config
    };

    // Initialize rate limiting
    this.rateLimitState = {
      tokens: this.config.rate_limit.burst_size,
      last_refill: Date.now(),
      message_queue: []
    };

    // Start rate limit token refill
    setInterval(() => this.refillTokens(), 100);
  }

  /**
   * Connect to WebSocket server
   */
  async connect(url?: string, protocols?: string[]): Promise<void> {
    const connectUrl = url || this.config.url;
    const connectProtocols = protocols || this.config.protocols;

    if (this.status === 'connected' || this.status === 'reconnecting') {
      console.log('[WebSocketManager] Already connected or connecting');
      return;
    }

    this.status = 'reconnecting';
    this.connectionStartTime = Date.now();
    
    console.log(`[WebSocketManager] Connecting to ${connectUrl}`);

    return new Promise((resolve, reject) => {
      try {
        // Create WebSocket connection
        this.ws = new WebSocket(connectUrl, connectProtocols);
        
        // Set connection timeout
        this.connectionTimer = setTimeout(() => {
          this.handleConnectionTimeout();
          reject(new Error('Connection timeout'));
        }, this.config.connection_timeout);

        // WebSocket event handlers
        this.ws.onopen = () => {
          this.handleConnected();
          resolve();
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event);
        };

        this.ws.onclose = (event) => {
          this.handleDisconnected(event.code, event.reason);
        };

        this.ws.onerror = (error) => {
          this.handleError(error);
          reject(error);
        };

      } catch (error) {
        this.handleError(error as Error);
        reject(error);
      }
    });
  }

  /**
   * Disconnect from WebSocket server
   */
  async disconnect(): Promise<void> {
    console.log('[WebSocketManager] Disconnecting');
    
    this.status = 'disconnected';
    this.clearTimers();
    this.rejectPendingMessages('Connection closed');

    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }

    this.emit('status_change', this.getStatus());
  }

  /**
   * Send message through WebSocket
   */
  async send(data: any): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.isConnected()) {
        reject(new Error('WebSocket not connected'));
        return;
      }

      // Check rate limiting
      if (!this.checkRateLimit()) {
        // Queue message for later
        this.rateLimitState.message_queue.push({
          message: data,
          timestamp: Date.now()
        });
        
        // Try to send queued messages later
        setTimeout(() => this.processMessageQueue(), 100);
        resolve();
        return;
      }

      try {
        const message = this.prepareMessage(data);
        const serialized = this.serializeMessage(message);
        
        // Track pending message for acknowledgment
        const pendingMessage: PendingMessage = {
          id: message.id,
          message,
          timestamp: Date.now(),
          timeout_id: setTimeout(() => {
            this.pendingMessages.delete(message.id);
            reject(new Error('Message timeout'));
          }, this.config.message_timeout),
          resolve,
          reject
        };

        this.pendingMessages.set(message.id, pendingMessage);
        
        // Send message
        this.ws!.send(serialized);
        this.updateSendMetrics(serialized.length);
        
        // For non-acknowledgment messages, resolve immediately
        if (!this.requiresAcknowledgment(message.type)) {
          clearTimeout(pendingMessage.timeout_id);
          this.pendingMessages.delete(message.id);
          resolve();
        }

      } catch (error) {
        reject(error);
      }
    });
  }

  /**
   * Get current connection status
   */
  getStatus(): ConnectionStatus {
    const now = Date.now();
    const averageLatency = this.latencyHistory.length > 0
      ? this.latencyHistory.reduce((a, b) => a + b, 0) / this.latencyHistory.length
      : 0;

    return {
      type: 'websocket',
      status: this.status,
      last_connected: this.connectionStartTime,
      last_heartbeat: this.lastHeartbeat,
      latency_ms: Math.round(averageLatency),
      reconnect_attempts: this.reconnectAttempts,
      error_count: this.errorCount,
      last_error: this.lastError,
      bytes_sent: this.bytesSent,
      bytes_received: this.bytesReceived,
      messages_sent: this.messagesSent,
      messages_received: this.messagesReceived
    };
  }

  /**
   * Handle successful connection
   */
  private handleConnected(): void {
    console.log('[WebSocketManager] Connected successfully');
    
    this.status = 'connected';
    this.reconnectAttempts = 0;
    this.lastHeartbeat = Date.now();
    
    this.clearTimers();
    this.startHeartbeat();
    
    this.emit('connected');
    this.emit('status_change', this.getStatus());
    
    // Process any queued messages
    this.processMessageQueue();
  }

  /**
   * Handle disconnection
   */
  private handleDisconnected(code: number, reason: string): void {
    console.log(`[WebSocketManager] Disconnected: ${code} - ${reason}`);
    
    this.status = 'disconnected';
    this.ws = null;
    this.clearTimers();
    this.rejectPendingMessages(reason || 'Connection closed');
    
    this.emit('disconnected', { code, reason });
    this.emit('status_change', this.getStatus());
    
    // Auto-reconnect if enabled
    if (this.config.auto_reconnect && this.reconnectAttempts < this.config.max_reconnect_attempts) {
      this.scheduleReconnect();
    }
  }

  /**
   * Handle incoming messages
   */
  private handleMessage(event: MessageEvent): void {
    try {
      this.bytesReceived += event.data.length;
      this.messagesReceived++;
      
      const message = this.deserializeMessage(event.data);
      
      // Handle acknowledgments
      if (message.type === 'ack' && this.pendingMessages.has(message.payload.message_id)) {
        const pending = this.pendingMessages.get(message.payload.message_id)!;
        clearTimeout(pending.timeout_id);
        this.pendingMessages.delete(message.payload.message_id);
        pending.resolve(message.payload);
        return;
      }

      // Handle heartbeat responses
      if (message.type === 'pong') {
        const latency = Date.now() - message.payload.timestamp;
        this.updateLatency(latency);
        this.lastHeartbeat = Date.now();
        return;
      }

      // Emit message to listeners
      this.emit('message', message);
      
      // Send acknowledgment if required
      if (this.requiresAcknowledgment(message.type)) {
        this.sendAcknowledgment(message.id);
      }

    } catch (error) {
      console.error('[WebSocketManager] Error handling message:', error);
      this.handleError(error as Error);
    }
  }

  /**
   * Handle WebSocket errors
   */
  private handleError(error: Error | Event): void {
    this.errorCount++;
    this.lastError = error instanceof Error ? error.message : 'WebSocket error';
    
    console.error('[WebSocketManager] WebSocket error:', this.lastError);
    
    const syncError: SyncError = {
      id: randomUUID(),
      type: 'network_error' as SyncErrorType,
      message: this.lastError,
      timestamp: Date.now(),
      retry_count: this.reconnectAttempts,
      is_recoverable: true,
      context: {
        connection_status: this.status,
        reconnect_attempts: this.reconnectAttempts
      }
    };

    this.emit('error', syncError);
    this.emit('status_change', this.getStatus());
  }

  /**
   * Handle connection timeout
   */
  private handleConnectionTimeout(): void {
    console.warn('[WebSocketManager] Connection timeout');
    
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    
    this.handleError(new Error('Connection timeout'));
  }

  /**
   * Schedule reconnection with exponential backoff
   */
  private scheduleReconnect(): void {
    this.reconnectAttempts++;
    
    const backoff = Math.min(
      this.config.reconnect_backoff_base * Math.pow(2, this.reconnectAttempts - 1),
      this.config.reconnect_backoff_max
    );
    
    console.log(`[WebSocketManager] Reconnecting in ${backoff}ms (attempt ${this.reconnectAttempts})`);
    
    this.reconnectTimer = setTimeout(async () => {
      try {
        await this.connect();
      } catch (error) {
        console.error('[WebSocketManager] Reconnection failed:', error);
        
        if (this.reconnectAttempts < this.config.max_reconnect_attempts) {
          this.scheduleReconnect();
        } else {
          console.error('[WebSocketManager] Max reconnection attempts reached');
          this.emit('max_reconnects_reached');
        }
      }
    }, backoff);
  }

  /**
   * Start heartbeat mechanism
   */
  private startHeartbeat(): void {
    this.heartbeatTimer = setInterval(() => {
      if (this.isConnected()) {
        this.send({
          type: 'ping',
          timestamp: Date.now()
        }).catch(error => {
          console.warn('[WebSocketManager] Heartbeat failed:', error);
        });
      }
    }, this.config.heartbeat_interval);
  }

  /**
   * Clear all timers
   */
  private clearTimers(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    
    if (this.connectionTimer) {
      clearTimeout(this.connectionTimer);
      this.connectionTimer = null;
    }
  }

  /**
   * Prepare message for sending
   */
  private prepareMessage(data: any): WebSocketMessage {
    return {
      id: randomUUID(),
      type: data.type || 'data',
      timestamp: Date.now(),
      compressed: false,
      payload: data
    };
  }

  /**
   * Serialize message with optional compression
   */
  private serializeMessage(message: WebSocketMessage): string {
    let serialized = JSON.stringify(message);
    
    // Apply compression if enabled and beneficial
    if (this.config.compression.enabled && 
        serialized.length >= this.config.compression.min_size_bytes) {
      
      try {
        const compressed = gzipSync(Buffer.from(serialized));
        
        if (compressed.length < serialized.length * 0.9) { // Only if 10%+ savings
          const compressedData: CompressedData = {
            algorithm: 'gzip',
            compressed_size: compressed.length,
            original_size: serialized.length,
            data: compressed.toString('base64'),
            checksum: this.calculateChecksum(serialized)
          };
          
          message.compressed = true;
          message.checksum = compressedData.checksum;
          serialized = JSON.stringify({
            ...message,
            payload: compressedData
          });
        }
      } catch (error) {
        console.warn('[WebSocketManager] Compression failed:', error);
      }
    }
    
    return serialized;
  }

  /**
   * Deserialize message with decompression
   */
  private deserializeMessage(data: string): WebSocketMessage {
    const message: WebSocketMessage = JSON.parse(data);
    
    if (message.compressed && message.payload) {
      try {
        const compressedData = message.payload as CompressedData;
        const decompressed = gunzipSync(Buffer.from(compressedData.data, 'base64'));
        const decompressedStr = decompressed.toString();
        
        // Verify checksum
        if (message.checksum && this.calculateChecksum(decompressedStr) !== message.checksum) {
          throw new Error('Checksum verification failed');
        }
        
        message.payload = JSON.parse(decompressedStr);
        message.compressed = false;
      } catch (error) {
        console.error('[WebSocketManager] Decompression failed:', error);
        throw error;
      }
    }
    
    return message;
  }

  /**
   * Calculate checksum for data integrity
   */
  private calculateChecksum(data: string): string {
    // Simple hash for demonstration - use crypto.createHash in production
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      const char = data.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return hash.toString(16);
  }

  /**
   * Check if message requires acknowledgment
   */
  private requiresAcknowledgment(messageType: string): boolean {
    return ['sync_event', 'conflict_resolution', 'batch_sync'].includes(messageType);
  }

  /**
   * Send acknowledgment for received message
   */
  private sendAcknowledgment(messageId: string): void {
    if (this.isConnected()) {
      this.ws!.send(JSON.stringify({
        type: 'ack',
        payload: { message_id: messageId },
        timestamp: Date.now()
      }));
    }
  }

  /**
   * Check rate limiting
   */
  private checkRateLimit(): boolean {
    this.refillTokens();
    
    if (this.rateLimitState.tokens > 0) {
      this.rateLimitState.tokens--;
      return true;
    }
    
    return false;
  }

  /**
   * Refill rate limiting tokens
   */
  private refillTokens(): void {
    const now = Date.now();
    const timePassed = now - this.rateLimitState.last_refill;
    const tokensToAdd = Math.floor(
      (timePassed / 1000) * this.config.rate_limit.messages_per_second
    );
    
    if (tokensToAdd > 0) {
      this.rateLimitState.tokens = Math.min(
        this.config.rate_limit.burst_size,
        this.rateLimitState.tokens + tokensToAdd
      );
      this.rateLimitState.last_refill = now;
    }
  }

  /**
   * Process queued messages
   */
  private processMessageQueue(): void {
    while (this.rateLimitState.message_queue.length > 0 && this.checkRateLimit()) {
      const item = this.rateLimitState.message_queue.shift()!;
      
      // Skip expired messages
      if (Date.now() - item.timestamp > this.config.message_timeout) {
        continue;
      }
      
      this.send(item.message).catch(error => {
        console.warn('[WebSocketManager] Failed to send queued message:', error);
      });
    }
  }

  /**
   * Reject all pending messages
   */
  private rejectPendingMessages(reason: string): void {
    for (const pending of this.pendingMessages.values()) {
      clearTimeout(pending.timeout_id);
      pending.reject(new Error(reason));
    }
    this.pendingMessages.clear();
  }

  /**
   * Update latency tracking
   */
  private updateLatency(latency: number): void {
    this.latencyHistory.push(latency);
    
    // Keep only recent latency measurements
    if (this.latencyHistory.length > 100) {
      this.latencyHistory.shift();
    }
  }

  /**
   * Update send metrics
   */
  private updateSendMetrics(bytes: number): void {
    this.bytesSent += bytes;
    this.messagesSent++;
  }

  /**
   * Check if WebSocket is connected
   */
  private isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<WebSocketConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get performance metrics
   */
  getMetrics(): {
    uptime: number;
    latency_avg: number;
    latency_p95: number;
    throughput_bps: number;
    message_rate: number;
    error_rate: number;
    compression_ratio: number;
  } {
    const uptime = this.status === 'connected' ? Date.now() - this.connectionStartTime : 0;
    const sortedLatency = [...this.latencyHistory].sort((a, b) => a - b);
    const p95Index = Math.floor(sortedLatency.length * 0.95);
    
    return {
      uptime,
      latency_avg: this.latencyHistory.length > 0 
        ? this.latencyHistory.reduce((a, b) => a + b, 0) / this.latencyHistory.length 
        : 0,
      latency_p95: sortedLatency[p95Index] || 0,
      throughput_bps: uptime > 0 ? ((this.bytesSent + this.bytesReceived) * 1000) / uptime : 0,
      message_rate: uptime > 0 ? ((this.messagesSent + this.messagesReceived) * 1000) / uptime : 0,
      error_rate: (this.messagesSent + this.messagesReceived) > 0 
        ? this.errorCount / (this.messagesSent + this.messagesReceived) 
        : 0,
      compression_ratio: this.bytesSent > 0 ? this.bytesReceived / this.bytesSent : 1
    };
  }

  /**
   * Clean up resources
   */
  cleanup(): void {
    this.disconnect();
    this.removeAllListeners();
    this.pendingMessages.clear();
    this.latencyHistory = [];
    this.rateLimitState.message_queue = [];
  }
}

export default WebSocketManager;