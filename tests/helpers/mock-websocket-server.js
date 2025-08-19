/**
 * Mock WebSocket Server for Real-time Collaboration Testing
 * Provides realistic WebSocket behavior for E2E tests
 */

const WebSocket = require('ws');

class MockWebSocketServer {
  constructor(port = 3001) {
    this.port = port;
    this.connections = new Map();
    this.rooms = new Map(); // Team/session rooms
    this.messageHistory = new Map();
    this.server = null;
  }

  start() {
    this.server = new WebSocket.Server({ 
      port: this.port,
      perMessageDeflate: false // Disable compression for testing
    });

    console.log(`🔌 Mock WebSocket server starting on port ${this.port}`);

    this.server.on('connection', (ws, req) => {
      const url = new URL(req.url, `ws://localhost:${this.port}`);
      const userId = url.searchParams.get('userId');
      const teamId = url.searchParams.get('teamId');
      const sessionId = url.searchParams.get('sessionId');

      const connectionId = `${userId}_${teamId}_${sessionId || 'global'}`;
      
      console.log(`📱 New connection: ${connectionId}`);

      // Store connection info
      const connectionInfo = {
        ws,
        userId,
        teamId,
        sessionId,
        connectedAt: Date.now(),
        lastActivity: Date.now()
      };

      this.connections.set(connectionId, connectionInfo);

      // Add to room for broadcasting
      const roomKey = sessionId || teamId;
      if (roomKey) {
        if (!this.rooms.has(roomKey)) {
          this.rooms.set(roomKey, new Set());
        }
        this.rooms.get(roomKey).add(connectionId);
      }

      // Send connection acknowledgment
      this.sendToConnection(connectionId, {
        type: 'connection_established',
        connectionId,
        userId,
        teamId,
        sessionId,
        serverTime: Date.now()
      });

      // Handle incoming messages
      ws.on('message', (data) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleMessage(connectionId, message);
        } catch (error) {
          console.error('Invalid JSON message:', error);
          this.sendToConnection(connectionId, {
            type: 'error',
            error: 'Invalid JSON format'
          });
        }
      });

      // Handle connection close
      ws.on('close', () => {
        console.log(`📱 Connection closed: ${connectionId}`);
        this.removeConnection(connectionId);
      });

      // Handle connection errors
      ws.on('error', (error) => {
        console.error(`WebSocket error for ${connectionId}:`, error);
        this.removeConnection(connectionId);
      });

      // Update user presence
      this.broadcastUserPresence(teamId, userId, 'online');
    });

    this.server.on('listening', () => {
      console.log(`✅ Mock WebSocket server listening on port ${this.port}`);
    });

    this.server.on('error', (error) => {
      console.error('WebSocket server error:', error);
    });

    // Cleanup inactive connections periodically
    setInterval(() => {
      this.cleanupInactiveConnections();
    }, 30000); // Every 30 seconds
  }

  handleMessage(connectionId, message) {
    const connection = this.connections.get(connectionId);
    if (!connection) return;

    // Update last activity
    connection.lastActivity = Date.now();

    // Add metadata to message
    const enrichedMessage = {
      ...message,
      senderId: connection.userId,
      senderTeamId: connection.teamId,
      serverTimestamp: Date.now()
    };

    console.log(`📨 Message from ${connectionId}:`, message.type);

    // Store in message history
    const roomKey = connection.sessionId || connection.teamId;
    if (roomKey) {
      if (!this.messageHistory.has(roomKey)) {
        this.messageHistory.set(roomKey, []);
      }
      this.messageHistory.get(roomKey).push(enrichedMessage);
    }

    // Handle different message types
    switch (message.type) {
      case 'collaborative_edit':
        this.handleCollaborativeEdit(connectionId, enrichedMessage);
        break;
        
      case 'cursor_position':
        this.handleCursorPosition(connectionId, enrichedMessage);
        break;
        
      case 'typing_indicator':
        this.handleTypingIndicator(connectionId, enrichedMessage);
        break;
        
      case 'voice_activity':
        this.handleVoiceActivity(connectionId, enrichedMessage);
        break;
        
      case 'session_state_change':
        this.handleSessionStateChange(connectionId, enrichedMessage);
        break;
        
      case 'join_room':
        this.handleJoinRoom(connectionId, enrichedMessage);
        break;
        
      case 'leave_room':
        this.handleLeaveRoom(connectionId, enrichedMessage);
        break;
        
      case 'ping':
        this.handlePing(connectionId, enrichedMessage);
        break;
        
      default:
        console.warn(`Unknown message type: ${message.type}`);
        this.sendToConnection(connectionId, {
          type: 'error',
          error: `Unknown message type: ${message.type}`
        });
    }
  }

  handleCollaborativeEdit(connectionId, message) {
    // Simulate operational transform or conflict resolution
    const processedMessage = {
      ...message,
      type: 'collaborative_edit_processed',
      operationId: this.generateOperationId(),
      processedAt: Date.now()
    };

    // Broadcast to all users in the session/team except sender
    this.broadcastToRoom(
      message.sessionId || message.senderTeamId,
      processedMessage,
      connectionId
    );

    // Send acknowledgment to sender
    this.sendToConnection(connectionId, {
      type: 'edit_acknowledged',
      operationId: processedMessage.operationId,
      originalMessageId: message.id
    });
  }

  handleCursorPosition(connectionId, message) {
    // Broadcast cursor position with user info
    const cursorMessage = {
      ...message,
      type: 'cursor_position_update',
      userId: message.senderId,
      userName: `User ${message.senderId}`,
      cursorColor: this.getUserCursorColor(message.senderId)
    };

    this.broadcastToRoom(
      message.sessionId || message.senderTeamId,
      cursorMessage,
      connectionId
    );
  }

  handleTypingIndicator(connectionId, message) {
    // Broadcast typing status
    const typingMessage = {
      ...message,
      type: 'typing_indicator_update',
      userId: message.senderId,
      userName: `User ${message.senderId}`
    };

    this.broadcastToRoom(
      message.sessionId || message.senderTeamId,
      typingMessage,
      connectionId
    );

    // Auto-clear typing indicator after 3 seconds
    setTimeout(() => {
      if (this.connections.has(connectionId)) {
        this.broadcastToRoom(
          message.sessionId || message.senderTeamId,
          {
            ...typingMessage,
            isTyping: false,
            autoCleared: true
          },
          connectionId
        );
      }
    }, 3000);
  }

  handleVoiceActivity(connectionId, message) {
    // Simulate voice activity detection
    const voiceMessage = {
      ...message,
      type: 'voice_activity_update',
      userId: message.senderId,
      audioLevel: Math.random() * 100, // Mock audio level
      confidence: 0.8 + Math.random() * 0.2 // Mock confidence
    };

    this.broadcastToRoom(
      message.sessionId || message.senderTeamId,
      voiceMessage,
      connectionId
    );
  }

  handleSessionStateChange(connectionId, message) {
    // Broadcast session state changes
    const stateMessage = {
      ...message,
      type: 'session_state_updated',
      changedBy: message.senderId,
      timestamp: Date.now()
    };

    this.broadcastToRoom(
      message.sessionId || message.senderTeamId,
      stateMessage
    );
  }

  handleJoinRoom(connectionId, message) {
    const roomKey = message.roomId;
    if (!this.rooms.has(roomKey)) {
      this.rooms.set(roomKey, new Set());
    }
    
    this.rooms.get(roomKey).add(connectionId);
    
    // Notify others in room
    this.broadcastToRoom(roomKey, {
      type: 'user_joined_room',
      userId: message.senderId,
      roomId: roomKey,
      timestamp: Date.now()
    }, connectionId);

    // Send room info to new joiner
    this.sendToConnection(connectionId, {
      type: 'room_joined',
      roomId: roomKey,
      participants: this.getRoomParticipants(roomKey),
      messageHistory: this.getRecentMessages(roomKey, 50)
    });
  }

  handleLeaveRoom(connectionId, message) {
    const roomKey = message.roomId;
    if (this.rooms.has(roomKey)) {
      this.rooms.get(roomKey).delete(connectionId);
      
      // Notify others in room
      this.broadcastToRoom(roomKey, {
        type: 'user_left_room',
        userId: message.senderId,
        roomId: roomKey,
        timestamp: Date.now()
      });
    }
  }

  handlePing(connectionId, message) {
    // Respond to ping with pong
    this.sendToConnection(connectionId, {
      type: 'pong',
      originalTimestamp: message.timestamp,
      serverTimestamp: Date.now()
    });
  }

  sendToConnection(connectionId, message) {
    const connection = this.connections.get(connectionId);
    if (connection && connection.ws.readyState === WebSocket.OPEN) {
      try {
        connection.ws.send(JSON.stringify(message));
      } catch (error) {
        console.error(`Failed to send message to ${connectionId}:`, error);
        this.removeConnection(connectionId);
      }
    }
  }

  broadcastToRoom(roomKey, message, excludeConnectionId = null) {
    const room = this.rooms.get(roomKey);
    if (!room) return;

    const broadcastMessage = {
      ...message,
      broadcasted: true,
      roomId: roomKey
    };

    for (const connectionId of room) {
      if (connectionId !== excludeConnectionId) {
        this.sendToConnection(connectionId, broadcastMessage);
      }
    }
  }

  broadcastUserPresence(teamId, userId, status) {
    if (!teamId) return;

    const presenceMessage = {
      type: 'user_presence_update',
      userId,
      status, // online, offline, away
      timestamp: Date.now()
    };

    this.broadcastToRoom(teamId, presenceMessage);
  }

  removeConnection(connectionId) {
    const connection = this.connections.get(connectionId);
    if (connection) {
      // Remove from rooms
      for (const [roomKey, room] of this.rooms) {
        if (room.has(connectionId)) {
          room.delete(connectionId);
          
          // Notify others in room
          this.broadcastToRoom(roomKey, {
            type: 'user_disconnected',
            userId: connection.userId,
            roomId: roomKey,
            timestamp: Date.now()
          });
        }
      }

      // Update user presence
      this.broadcastUserPresence(connection.teamId, connection.userId, 'offline');

      // Remove connection
      this.connections.delete(connectionId);
    }
  }

  cleanupInactiveConnections() {
    const now = Date.now();
    const timeout = 5 * 60 * 1000; // 5 minutes

    for (const [connectionId, connection] of this.connections) {
      if (now - connection.lastActivity > timeout) {
        console.log(`🧹 Cleaning up inactive connection: ${connectionId}`);
        connection.ws.terminate();
        this.removeConnection(connectionId);
      }
    }
  }

  getRoomParticipants(roomKey) {
    const room = this.rooms.get(roomKey);
    if (!room) return [];

    return Array.from(room).map(connectionId => {
      const connection = this.connections.get(connectionId);
      return connection ? {
        userId: connection.userId,
        connectedAt: connection.connectedAt,
        lastActivity: connection.lastActivity
      } : null;
    }).filter(Boolean);
  }

  getRecentMessages(roomKey, limit = 50) {
    const messages = this.messageHistory.get(roomKey);
    if (!messages) return [];

    return messages.slice(-limit);
  }

  getUserCursorColor(userId) {
    // Generate consistent color for user
    const colors = ['#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7', '#DDA0DD'];
    const hash = userId.split('').reduce((a, b) => {
      a = ((a << 5) - a) + b.charCodeAt(0);
      return a & a;
    }, 0);
    return colors[Math.abs(hash) % colors.length];
  }

  generateOperationId() {
    return `op_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  stop() {
    if (this.server) {
      console.log('🔌 Stopping mock WebSocket server...');
      
      // Close all connections
      for (const [_connectionId, connection] of this.connections) {
        connection.ws.close();
      }
      
      // Close server
      this.server.close(() => {
        console.log('✅ Mock WebSocket server stopped');
      });
    }
  }

  getStats() {
    return {
      activeConnections: this.connections.size,
      activeRooms: this.rooms.size,
      totalMessages: Array.from(this.messageHistory.values())
        .reduce((sum, messages) => sum + messages.length, 0)
    };
  }
}

// Start server if run directly
if (require.main === module) {
  const server = new MockWebSocketServer(3001);
  server.start();

  // Graceful shutdown
  process.on('SIGINT', () => {
    console.log('\n🛑 Received SIGINT, shutting down gracefully...');
    server.stop();
    process.exit(0);
  });

  process.on('SIGTERM', () => {
    console.log('\n🛑 Received SIGTERM, shutting down gracefully...');
    server.stop();
    process.exit(0);
  });
}

module.exports = MockWebSocketServer;