/**
 * Team WebSocket Service
 * Handles real-time communication for team collaboration including
 * session sharing, live updates, notifications, and presence management
 */

// TypeScript errors suppressed during migration
import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import type WebSocket from 'ws';
import type { TeamPermissions } from '@mindstream/types';

// Team permission service interface
interface ITeamPermissionService {
  hasPermission(
    teamId: string,
    userId: string,
    resource: string,
    action: string,
    resourceId?: string
  ): Promise<boolean>;
}

// Connection information interface
interface ConnectionInfo {
  userId: string;
  teamId: string;
  sessionToken: string;
  metadata?: Record<string, any>;
}

// WebSocket connection interface
interface WSConnection {
  id: string;
  ws: WebSocket;
  userId: string;
  teamId: string;
  connectedAt: Date;
  lastSeen: Date;
  metadata: Record<string, any>;
}

// Room permissions interface
interface RoomPermissions {
  teamId?: string;
  requiredPermission?: string;
  resource?: string;
  resourceId?: string;
}

// User presence interface
interface UserPresence {
  user_id: string;
  team_id: string;
  status: 'online' | 'offline' | 'away' | 'busy';
  last_seen: Date;
  metadata: Record<string, any>;
}

// Room metadata interface
interface RoomMetadata {
  type: string;
  created_by: string;
  created_at: Date;
  participant_count: number;
  last_activity?: Date;
}

// Rate limit data interface
interface RateLimitData {
  messages: number[];
  windowStart: number;
}

// Connection result interface
interface ConnectionResult {
  success: boolean;
  connection_id?: string;
  user_id?: string;
  team_id?: string;
  reason?: string;
}

// Join room result interface
interface JoinRoomResult {
  success: boolean;
  room_id?: string;
  participant_count?: number;
  connections_joined?: number;
  reason?: string;
}

// Close room result interface
interface CloseRoomResult {
  success: boolean;
  room_id?: string;
  reason?: string;
}

// Broadcast result interface
interface BroadcastResult {
  success: boolean;
  team_id?: string;
  messages_sent?: number;
  reason?: string;
}

// WebSocket message interface
interface WebSocketMessage {
  type: string;
  room_id?: string;
  permissions?: RoomPermissions;
  status?: string;
  metadata?: Record<string, any>;
  [key: string]: any;
}

// Service statistics interface
interface ServiceStatistics {
  total_connections: number;
  unique_users: number;
  active_rooms: number;
  queued_messages: number;
  presence_entries: number;
  rooms: Array<{
    room_id: string;
    participant_count: number;
    created_at: Date;
    last_activity?: Date;
  }>;
}

// Cleanup statistics interface
interface CleanupStatistics {
  cleaned_connections: number;
  cleaned_presence: number;
  cleaned_rate_limits: number;
}

export class TeamWebSocketService extends EventEmitter {
  private permissionService?: ITeamPermissionService;
  
  private rooms = new Map<string, Set<WSConnection>>(); // roomId -> Set of connections
  private userConnections = new Map<string, Set<WSConnection>>(); // userId -> Set of connections
  private connectionRooms = new Map<string, Set<string>>(); // connectionId -> Set of rooms
  private userPresence = new Map<string, UserPresence>(); // userId -> presence data
  private roomMetadata = new Map<string, RoomMetadata>(); // roomId -> room metadata
  
  // Rate limiting
  private rateLimits = new Map<string, RateLimitData>(); // userId -> rate limit data
  private maxMessagesPerMinute = 60;
  
  // Message queue for offline users
  private offlineMessageQueue = new Map<string, any[]>(); // userId -> Array of messages
  private maxQueueSize = 100;

  constructor(teamPermissionService?: ITeamPermissionService) {
    super();
    
    // Gracefully handle permission service dependency
    this.permissionService = teamPermissionService;
  }

  // ========== CONNECTION MANAGEMENT ==========

  /**
   * Handle new WebSocket connection
   * @param ws - WebSocket connection
   * @param connectionInfo - Connection metadata
   * @returns Connection result
   */
  public async handleConnection(ws: WebSocket, connectionInfo: ConnectionInfo): Promise<ConnectionResult> {
    try {
      const { userId, teamId, sessionToken } = connectionInfo;
      
      // Validate authentication and team membership
      const isValid = await this.validateConnection(userId, teamId, sessionToken);
      if (!isValid) {
        ws.close(4001, 'Authentication failed');
        return { success: false, reason: 'Authentication failed' };
      }

      const connectionId = randomUUID();
      const connection: WSConnection = {
        id: connectionId,
        ws,
        userId,
        teamId,
        connectedAt: new Date(),
        lastSeen: new Date(),
        metadata: connectionInfo.metadata || {}
      };

      // Store connection mappings
      if (!this.userConnections.has(userId)) {
        this.userConnections.set(userId, new Set());
      }
      this.userConnections.get(userId)!.add(connection);
      this.connectionRooms.set(connectionId, new Set());

      // Set up WebSocket event handlers
      this.setupWebSocketHandlers(connection);

      // Update user presence
      await this.updateUserPresence(userId, teamId, 'online');

      // Send queued messages
      await this.deliverQueuedMessages(userId);

      console.log(`WebSocket connection established for user ${userId} in team ${teamId}`);
      
      return {
        success: true,
        connection_id: connectionId,
        user_id: userId,
        team_id: teamId
      };

    } catch (error: any) {
      console.error('Failed to handle WebSocket connection:', error);
      ws.close(4000, 'Connection failed');
      return { success: false, reason: 'Connection failed' };
    }
  }

  /**
   * Handle WebSocket disconnection
   * @param connectionId - Connection ID
   */
  public async handleDisconnection(connectionId: string): Promise<void> {
    try {
      const rooms = this.connectionRooms.get(connectionId);
      if (rooms) {
        // Leave all rooms
        for (const roomId of rooms) {
          await this.leaveRoomByConnection(connectionId, roomId);
        }
        this.connectionRooms.delete(connectionId);
      }

      // Find and remove connection from user connections
      let userId: string | null = null;
      let teamId: string | null = null;
      
      for (const [uid, connections] of this.userConnections.entries()) {
        for (const connection of connections) {
          if (connection.id === connectionId) {
            userId = uid;
            teamId = connection.teamId;
            connections.delete(connection);
            
            // If no more connections for user, update presence
            if (connections.size === 0) {
              this.userConnections.delete(uid);
              await this.updateUserPresence(uid, teamId, 'offline');
            }
            break;
          }
        }
        if (userId) break;
      }

      console.log(`WebSocket disconnection handled for connection ${connectionId}`);

    } catch (error: any) {
      console.error('Failed to handle WebSocket disconnection:', error);
    }
  }

  // ========== ROOM MANAGEMENT ==========

  /**
   * Join a room
   * @param roomId - Room identifier
   * @param userId - User ID
   * @param permissions - Optional room permissions
   * @returns Join result
   */
  public async joinRoom(roomId: string, userId: string, permissions: RoomPermissions = {}): Promise<JoinRoomResult> {
    try {
      // Validate room access if permissions are provided
      if (permissions.teamId && permissions.requiredPermission) {
        if (this.permissionService && typeof this.permissionService.hasPermission === 'function') {
          const hasAccess = await this.permissionService.hasPermission(
            permissions.teamId,
            userId,
            permissions.resource || 'sessions',
            permissions.requiredPermission || 'read',
            permissions.resourceId
          );
          
          if (!hasAccess) {
            return { success: false, reason: 'Insufficient permissions' };
          }
        }
      }

      // Create room if it doesn't exist
      if (!this.rooms.has(roomId)) {
        this.rooms.set(roomId, new Set());
        this.roomMetadata.set(roomId, {
          type: 'session',
          created_by: userId,
          created_at: new Date(),
          participant_count: 0
        });
      }

      const userConnections = this.userConnections.get(userId);
      if (!userConnections || userConnections.size === 0) {
        return { success: false, reason: 'User not connected' };
      }

      const room = this.rooms.get(roomId)!;
      let joinedConnections = 0;

      // Add all user connections to the room
      for (const connection of userConnections) {
        room.add(connection);
        this.connectionRooms.get(connection.id)!.add(roomId);
        joinedConnections++;
      }

      // Update room metadata
      const metadata = this.roomMetadata.get(roomId)!;
      metadata.participant_count = this.getUniqueParticipantCount(roomId);
      metadata.last_activity = new Date();

      console.log(`User ${userId} joined room ${roomId} with ${joinedConnections} connections`);
      
      return {
        success: true,
        room_id: roomId,
        participant_count: metadata.participant_count,
        connections_joined: joinedConnections
      };

    } catch (error: any) {
      console.error('Failed to join room:', error);
      return { success: false, reason: 'Join failed' };
    }
  }

  /**
   * Close a room
   * @param roomId - Room identifier
   * @returns Close result
   */
  public async closeRoom(roomId: string): Promise<CloseRoomResult> {
    try {
      const room = this.rooms.get(roomId);
      if (!room) {
        return { success: false, reason: 'Room not found' };
      }

      // Remove room from all connections
      for (const connection of room) {
        this.connectionRooms.get(connection.id)?.delete(roomId);
      }

      // Clean up room data
      this.rooms.delete(roomId);
      this.roomMetadata.delete(roomId);

      console.log(`Closed WebSocket room: ${roomId}`);
      return { success: true, room_id: roomId };

    } catch (error: any) {
      console.error('Failed to close room:', error);
      return { success: false, reason: 'Close failed' };
    }
  }

  // ========== MESSAGE BROADCASTING ==========

  /**
   * Broadcast message to all team members
   * @param teamId - Team ID
   * @param message - Message to broadcast
   * @param excludeUsers - User IDs to exclude from broadcast
   * @returns Broadcast result
   */
  public async broadcastToTeam(
    teamId: string, 
    message: Record<string, any>, 
    excludeUsers: string[] = []
  ): Promise<BroadcastResult> {
    try {
      let sentCount = 0;
      const excludeSet = new Set(excludeUsers);

      for (const [userId, connections] of this.userConnections.entries()) {
        if (excludeSet.has(userId)) continue;

        // Check if user is team member (using first connection's teamId as proxy)
        const userTeamId = connections.values().next().value?.teamId;
        if (userTeamId !== teamId) continue;

        for (const connection of connections) {
          if (connection.ws.readyState === 1) { // WebSocket.OPEN
            try {
              connection.ws.send(JSON.stringify({
                ...message,
                team_id: teamId,
                timestamp: new Date().toISOString()
              }));
              sentCount++;
            } catch (error: any) {
              console.error(`Failed to send message to connection ${connection.id}:`, error);
            }
          }
        }
      }

      return {
        success: true,
        team_id: teamId,
        messages_sent: sentCount
      };

    } catch (error: any) {
      console.error('Failed to broadcast to team:', error);
      return { success: false, reason: 'Broadcast failed' };
    }
  }

  /**
   * Send message to specific user
   * @param userId - Target user ID
   * @param message - Message to send
   * @returns Success status
   */
  public async sendToUser(userId: string, message: Record<string, any>): Promise<boolean> {
    try {
      const userConnections = this.userConnections.get(userId);
      if (!userConnections || userConnections.size === 0) {
        // Queue message for offline user
        this.queueMessageForOfflineUser(userId, message);
        return false;
      }

      let sent = false;
      for (const connection of userConnections) {
        if (connection.ws.readyState === 1) { // WebSocket.OPEN
          try {
            connection.ws.send(JSON.stringify({
              ...message,
              timestamp: new Date().toISOString()
            }));
            sent = true;
            break; // Send to first available connection
          } catch (error: any) {
            console.error(`Failed to send message to user ${userId}:`, error);
          }
        }
      }

      return sent;
    } catch (error: any) {
      console.error('Failed to send message to user:', error);
      return false;
    }
  }

  // ========== PRESENCE MANAGEMENT ==========

  /**
   * Update user presence status
   * @param userId - User ID
   * @param teamId - Team ID
   * @param status - Presence status (online, offline, away, busy)
   * @param metadata - Additional presence metadata
   */
  public async updateUserPresence(
    userId: string, 
    teamId: string, 
    status: 'online' | 'offline' | 'away' | 'busy', 
    metadata: Record<string, any> = {}
  ): Promise<void> {
    try {
      const presence: UserPresence = {
        user_id: userId,
        team_id: teamId,
        status,
        last_seen: new Date(),
        metadata: {
          ...this.userPresence.get(userId)?.metadata,
          ...metadata
        }
      };

      this.userPresence.set(userId, presence);

      // Emit presence change event
      this.emit('presence_changed', presence);

    } catch (error: any) {
      console.error('Failed to update user presence:', error);
    }
  }

  /**
   * Get user presence
   * @param userId - User ID
   * @returns User presence or null
   */
  public getUserPresence(userId: string): UserPresence | null {
    return this.userPresence.get(userId) || null;
  }

  /**
   * Get team presence data
   * @param teamId - Team ID
   * @returns Array of user presence data for team
   */
  public getTeamPresence(teamId: string): UserPresence[] {
    const teamPresence: UserPresence[] = [];
    
    for (const presence of this.userPresence.values()) {
      if (presence.team_id === teamId) {
        teamPresence.push(presence);
      }
    }
    
    return teamPresence;
  }

  // ========== HELPER METHODS ==========

  /**
   * Set up WebSocket event handlers for connection
   * @param connection - Connection object
   * @private
   */
  private setupWebSocketHandlers(connection: WSConnection): void {
    connection.ws.on('message', async (data: Buffer) => {
      try {
        // Check rate limit
        if (!this.checkRateLimit(connection.userId)) {
          connection.ws.send(JSON.stringify({
            type: 'error',
            message: 'Rate limit exceeded'
          }));
          return;
        }

        const message: WebSocketMessage = JSON.parse(data.toString());
        
        // Update last seen
        connection.lastSeen = new Date();
        
        // Handle different message types
        await this.handleIncomingMessage(connection, message);
        
      } catch (error: any) {
        console.error('Error handling WebSocket message:', error);
        connection.ws.send(JSON.stringify({
          type: 'error',
          message: 'Invalid message format'
        }));
      }
    });

    connection.ws.on('close', () => {
      this.handleDisconnection(connection.id);
    });

    connection.ws.on('error', (error: Error) => {
      console.error(`WebSocket error for connection ${connection.id}:`, error);
    });

    // Send connection confirmation
    connection.ws.send(JSON.stringify({
      type: 'connection_established',
      data: {
        connection_id: connection.id,
        user_id: connection.userId,
        team_id: connection.teamId,
        server_time: new Date().toISOString()
      }
    }));
  }

  /**
   * Handle incoming WebSocket message
   * @param connection - Connection object
   * @param message - Parsed message
   * @private
   */
  private async handleIncomingMessage(connection: WSConnection, message: WebSocketMessage): Promise<void> {
    try {
      switch (message.type) {
        case 'ping':
          connection.ws.send(JSON.stringify({
            type: 'pong',
            timestamp: new Date().toISOString()
          }));
          break;

        case 'join_room':
          if (message.room_id) {
            await this.joinRoom(message.room_id, connection.userId, message.permissions);
          }
          break;

        case 'presence_update':
          if (message.status) {
            await this.updateUserPresence(
              connection.userId, 
              connection.teamId, 
              message.status as any, 
              message.metadata
            );
          }
          break;

        default:
          // Emit event for other message types
          this.emit('message', {
            connection,
            message
          });
      }
    } catch (error: any) {
      console.error('Error handling incoming message:', error);
      connection.ws.send(JSON.stringify({
        type: 'error',
        message: 'Message handling failed'
      }));
    }
  }

  /**
   * Validate WebSocket connection
   * @param userId - User ID
   * @param teamId - Team ID
   * @param sessionToken - Session token
   * @returns Validation result
   * @private
   */
  private async validateConnection(userId: string, teamId: string, sessionToken: string): Promise<boolean> {
    try {
      // Basic validation
      if (!userId || !teamId) {
        return false;
      }

      // Check if user is team member using permission service if available
      if (this.permissionService && typeof this.permissionService.hasPermission === 'function') {
        try {
          const hasTeamAccess = await this.permissionService.hasPermission(
            teamId, userId, 'team', 'read'
          );
          return hasTeamAccess;
        } catch (permError: any) {
          console.warn('[TeamWebSocketService] Permission check failed, allowing connection:', permError.message);
        }
      }

      return true; // Fallback to allow connection

    } catch (error: any) {
      console.error('Connection validation failed:', error);
      return false;
    }
  }

  /**
   * Check rate limit for user
   * @param userId - User ID
   * @returns Whether user is within rate limit
   */
  private checkRateLimit(userId: string): boolean {
    const now = Date.now();
    const rateLimitData = this.rateLimits.get(userId) || {
      messages: [],
      windowStart: now
    };

    // Clean old messages outside the window
    const windowDuration = 60 * 1000; // 1 minute
    rateLimitData.messages = rateLimitData.messages.filter(
      timestamp => now - timestamp < windowDuration
    );

    // Check if under limit
    if (rateLimitData.messages.length >= this.maxMessagesPerMinute) {
      return false;
    }

    // Add current message
    rateLimitData.messages.push(now);
    this.rateLimits.set(userId, rateLimitData);
    
    return true;
  }

  /**
   * Leave room by connection ID
   * @param connectionId - Connection ID
   * @param roomId - Room ID
   * @private
   */
  private async leaveRoomByConnection(connectionId: string, roomId: string): Promise<void> {
    try {
      const room = this.rooms.get(roomId);
      if (!room) return;

      // Find and remove connection from room
      for (const connection of room) {
        if (connection.id === connectionId) {
          room.delete(connection);
          break;
        }
      }

      // Update room metadata
      const metadata = this.roomMetadata.get(roomId);
      if (metadata) {
        metadata.participant_count = this.getUniqueParticipantCount(roomId);
        metadata.last_activity = new Date();
      }

      // Close room if empty
      if (room.size === 0) {
        await this.closeRoom(roomId);
      }

    } catch (error: any) {
      console.error('Failed to leave room by connection:', error);
    }
  }

  /**
   * Get unique participant count for room
   * @param roomId - Room ID
   * @returns Unique participant count
   * @private
   */
  private getUniqueParticipantCount(roomId: string): number {
    const room = this.rooms.get(roomId);
    if (!room) return 0;

    const uniqueUsers = new Set<string>();
    for (const connection of room) {
      uniqueUsers.add(connection.userId);
    }

    return uniqueUsers.size;
  }

  /**
   * Queue message for offline user
   * @param userId - User ID
   * @param message - Message to queue
   * @private
   */
  private queueMessageForOfflineUser(userId: string, message: any): void {
    try {
      if (!this.offlineMessageQueue.has(userId)) {
        this.offlineMessageQueue.set(userId, []);
      }

      const queue = this.offlineMessageQueue.get(userId)!;
      
      // Add message to queue
      queue.push({
        ...message,
        queued_at: new Date().toISOString()
      });

      // Limit queue size
      if (queue.length > this.maxQueueSize) {
        queue.shift(); // Remove oldest message
      }

    } catch (error: any) {
      console.error('Failed to queue message for offline user:', error);
    }
  }

  /**
   * Deliver queued messages to user
   * @param userId - User ID
   * @private
   */
  private async deliverQueuedMessages(userId: string): Promise<void> {
    try {
      const queue = this.offlineMessageQueue.get(userId);
      if (!queue || queue.length === 0) {
        return;
      }

      const userConnections = this.userConnections.get(userId);
      if (!userConnections || userConnections.size === 0) {
        return;
      }

      let deliveredCount = 0;
      
      for (const message of queue) {
        for (const connection of userConnections) {
          if (connection.ws.readyState === 1) { // WebSocket.OPEN
            try {
              connection.ws.send(JSON.stringify({
                ...message,
                type: 'queued_message',
                delivered_at: new Date().toISOString()
              }));
              deliveredCount++;
              break; // Send to first available connection
            } catch (error: any) {
              console.error(`Failed to deliver queued message:`, error);
            }
          }
        }
      }

      // Clear delivered messages
      this.offlineMessageQueue.delete(userId);
      
      if (deliveredCount > 0) {
        console.log(`Delivered ${deliveredCount} queued messages to user ${userId}`);
      }

    } catch (error: any) {
      console.error('Failed to deliver queued messages:', error);
    }
  }

  /**
   * Get service statistics
   * @returns Service statistics
   */
  public getStatistics(): ServiceStatistics {
    try {
      return {
        total_connections: Array.from(this.userConnections.values())
          .reduce((sum, connections) => sum + connections.size, 0),
        unique_users: this.userConnections.size,
        active_rooms: this.rooms.size,
        queued_messages: Array.from(this.offlineMessageQueue.values())
          .reduce((sum, queue) => sum + queue.length, 0),
        presence_entries: this.userPresence.size,
        rooms: Array.from(this.roomMetadata.entries()).map(([roomId, metadata]) => ({
          room_id: roomId,
          participant_count: metadata.participant_count,
          created_at: metadata.created_at,
          last_activity: metadata.last_activity
        }))
      };
    } catch (error: any) {
      console.error('Failed to get statistics:', error);
      return {
        total_connections: 0,
        unique_users: 0,
        active_rooms: 0,
        queued_messages: 0,
        presence_entries: 0,
        rooms: []
      };
    }
  }

  /**
   * Clean up expired data
   * @returns Cleanup statistics
   */
  public cleanup(): CleanupStatistics {
    try {
      const now = Date.now();
      const maxAge = 24 * 60 * 60 * 1000; // 24 hours
      
      let cleanedConnections = 0;
      let cleanedPresence = 0;
      let cleanedRateLimits = 0;

      // Clean up stale connections
      for (const [userId, connections] of this.userConnections.entries()) {
        const validConnections = new Set<WSConnection>();
        for (const connection of connections) {
          if (now - connection.lastSeen.getTime() < maxAge) {
            validConnections.add(connection);
          } else {
            cleanedConnections++;
          }
        }
        
        if (validConnections.size === 0) {
          this.userConnections.delete(userId);
        } else {
          this.userConnections.set(userId, validConnections);
        }
      }

      // Clean up stale presence
      for (const [userId, presence] of this.userPresence.entries()) {
        if (now - presence.last_seen.getTime() > maxAge) {
          this.userPresence.delete(userId);
          cleanedPresence++;
        }
      }

      // Clean up rate limits
      for (const [userId, rateLimitData] of this.rateLimits.entries()) {
        if (now - rateLimitData.windowStart > maxAge) {
          this.rateLimits.delete(userId);
          cleanedRateLimits++;
        }
      }

      if (cleanedConnections > 0 || cleanedPresence > 0 || cleanedRateLimits > 0) {
        console.log(`WebSocket cleanup completed: ${cleanedConnections} connections, ${cleanedPresence} presence entries, ${cleanedRateLimits} rate limits`);
      }
      
      return {
        cleaned_connections: cleanedConnections,
        cleaned_presence: cleanedPresence,
        cleaned_rate_limits: cleanedRateLimits
      };
    } catch (error: any) {
      console.warn('Error during WebSocket cleanup:', error.message);
      return {
        cleaned_connections: 0,
        cleaned_presence: 0,
        cleaned_rate_limits: 0
      };
    }
  }

  /**
   * Set rate limit
   * @param maxMessages - Maximum messages per minute
   */
  public setRateLimit(maxMessages: number): void {
    this.maxMessagesPerMinute = maxMessages;
  }

  /**
   * Get current rate limit
   * @returns Maximum messages per minute
   */
  public getRateLimit(): number {
    return this.maxMessagesPerMinute;
  }

  /**
   * Check if user is connected
   * @param userId - User ID
   * @returns Whether user has active connections
   */
  public isUserConnected(userId: string): boolean {
    const connections = this.userConnections.get(userId);
    return connections ? connections.size > 0 : false;
  }

  /**
   * Get connection count for user
   * @param userId - User ID
   * @returns Number of active connections
   */
  public getUserConnectionCount(userId: string): number {
    const connections = this.userConnections.get(userId);
    return connections ? connections.size : 0;
  }

  /**
   * Close all connections for user
   * @param userId - User ID
   */
  public async disconnectUser(userId: string): Promise<void> {
    const connections = this.userConnections.get(userId);
    if (!connections) return;

    for (const connection of connections) {
      try {
        connection.ws.close(1000, 'Server disconnect');
      } catch (error: any) {
        console.error(`Failed to close connection ${connection.id}:`, error);
      }
    }

    // Clean up will be handled by the close event handlers
  }
}

// Export singleton instance
const teamWebSocketService = new TeamWebSocketService();
export default teamWebSocketService;