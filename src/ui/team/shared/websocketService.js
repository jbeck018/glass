/**
 * WebSocket service for real-time team collaboration features
 * Handles connections, reconnection, and message routing for team features
 */

class WebSocketService {
  constructor() {
    this.ws = null;
    this.isConnected = false;
    this.isConnecting = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.heartbeatInterval = null;
    this.heartbeatTimeout = null;
    this.eventListeners = new Map();
    this.pendingMessages = [];
    
    // Current user and team context
    this.userId = null;
    this.teamId = null;
    this.sessionRooms = new Set();
  }

  /**
   * Initialize WebSocket connection
   */
  async connect(userId, teamId) {
    if (this.isConnecting || this.isConnected) {
      return;
    }

    this.userId = userId;
    this.teamId = teamId;
    this.isConnecting = true;

    try {
      const wsUrl = await this.getWebSocketUrl();
      this.ws = new WebSocket(wsUrl);
      this.setupEventHandlers();
    } catch (error) {
      console.error('[WebSocket] Failed to establish connection:', error);
      this.isConnecting = false;
      this.scheduleReconnect();
    }
  }

  /**
   * Get WebSocket URL from main process
   */
  async getWebSocketUrl() {
    if (window.api && window.api.teamView) {
      const result = await window.api.teamView.getWebSocketUrl();
      return result.url || 'ws://localhost:8080/collaboration';
    }
    return 'ws://localhost:8080/collaboration';
  }

  /**
   * Setup WebSocket event handlers
   */
  setupEventHandlers() {
    this.ws.onopen = () => {
      console.log('[WebSocket] Connected successfully');
      this.isConnected = true;
      this.isConnecting = false;
      this.reconnectAttempts = 0;
      
      // Authenticate connection
      this.send({
        type: 'auth',
        data: {
          userId: this.userId,
          teamId: this.teamId,
          timestamp: Date.now()
        }
      });

      // Send any pending messages
      this.flushPendingMessages();
      
      // Start heartbeat
      this.startHeartbeat();
      
      // Notify listeners
      this.emit('connected');
    };

    this.ws.onclose = (event) => {
      console.log('[WebSocket] Connection closed:', event.code, event.reason);
      this.handleDisconnection();
    };

    this.ws.onerror = (error) => {
      console.error('[WebSocket] Error occurred:', error);
      this.handleDisconnection();
    };

    this.ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);
        this.handleMessage(message);
      } catch (error) {
        console.error('[WebSocket] Failed to parse message:', error);
      }
    };
  }

  /**
   * Handle incoming WebSocket messages
   */
  handleMessage(message) {
    const { type, data } = message;

    switch (type) {
      case 'pong':
        this.handleHeartbeatResponse();
        break;
      
      case 'session_invite':
        this.emit('sessionInvite', data);
        break;
      
      case 'session_joined':
        this.emit('sessionJoined', data);
        break;
      
      case 'session_left':
        this.emit('sessionLeft', data);
        break;
      
      case 'annotation_added':
        this.emit('annotationAdded', data);
        break;
      
      case 'note_added':
        this.emit('noteAdded', data);
        break;
      
      case 'note_updated':
        this.emit('noteUpdated', data);
        break;
      
      case 'collaborator_joined':
        this.emit('collaboratorJoined', data);
        break;
      
      case 'collaborator_left':
        this.emit('collaboratorLeft', data);
        break;
      
      case 'typing_indicator':
        this.emit('typingIndicator', data);
        break;
      
      case 'team_member_added':
        this.emit('teamMemberAdded', data);
        break;
      
      case 'team_member_removed':
        this.emit('teamMemberRemoved', data);
        break;
      
      case 'team_member_role_changed':
        this.emit('teamMemberRoleChanged', data);
        break;
      
      case 'provider_shared':
        this.emit('providerShared', data);
        break;
      
      case 'provider_status_changed':
        this.emit('providerStatusChanged', data);
        break;
      
      default:
        console.log('[WebSocket] Unknown message type:', type);
        this.emit('message', message);
    }
  }

  /**
   * Handle WebSocket disconnection
   */
  handleDisconnection() {
    this.isConnected = false;
    this.isConnecting = false;
    this.stopHeartbeat();
    
    // Clear session rooms
    this.sessionRooms.clear();
    
    // Notify listeners
    this.emit('disconnected');
    
    // Attempt reconnection
    this.scheduleReconnect();
  }

  /**
   * Schedule reconnection attempt
   */
  scheduleReconnect() {
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.error('[WebSocket] Max reconnection attempts reached');
      this.emit('reconnectFailed');
      return;
    }

    const delay = this.reconnectDelay * Math.pow(2, this.reconnectAttempts);
    console.log(`[WebSocket] Scheduling reconnection in ${delay}ms`);
    
    setTimeout(() => {
      this.reconnectAttempts++;
      this.connect(this.userId, this.teamId);
    }, delay);
  }

  /**
   * Start heartbeat mechanism
   */
  startHeartbeat() {
    this.heartbeatInterval = setInterval(() => {
      if (this.isConnected) {
        this.send({ type: 'ping', timestamp: Date.now() });
        
        // Set timeout for pong response
        this.heartbeatTimeout = setTimeout(() => {
          console.warn('[WebSocket] Heartbeat timeout, closing connection');
          this.ws.close();
        }, 5000);
      }
    }, 30000); // Send ping every 30 seconds
  }

  /**
   * Stop heartbeat mechanism
   */
  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
    }
    
    if (this.heartbeatTimeout) {
      clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
    }
  }

  /**
   * Handle heartbeat response
   */
  handleHeartbeatResponse() {
    if (this.heartbeatTimeout) {
      clearTimeout(this.heartbeatTimeout);
      this.heartbeatTimeout = null;
    }
  }

  /**
   * Send message to WebSocket server
   */
  send(message) {
    if (!this.isConnected) {
      // Queue message for when connection is restored
      this.pendingMessages.push(message);
      return false;
    }

    try {
      this.ws.send(JSON.stringify(message));
      return true;
    } catch (error) {
      console.error('[WebSocket] Failed to send message:', error);
      return false;
    }
  }

  /**
   * Flush pending messages
   */
  flushPendingMessages() {
    while (this.pendingMessages.length > 0) {
      const message = this.pendingMessages.shift();
      this.send(message);
    }
  }

  /**
   * Join a session room for real-time updates
   */
  joinSessionRoom(sessionId) {
    if (this.sessionRooms.has(sessionId)) {
      return; // Already joined
    }

    this.send({
      type: 'join_session',
      data: {
        sessionId,
        userId: this.userId,
        timestamp: Date.now()
      }
    });

    this.sessionRooms.add(sessionId);
  }

  /**
   * Leave a session room
   */
  leaveSessionRoom(sessionId) {
    if (!this.sessionRooms.has(sessionId)) {
      return; // Not in room
    }

    this.send({
      type: 'leave_session',
      data: {
        sessionId,
        userId: this.userId,
        timestamp: Date.now()
      }
    });

    this.sessionRooms.delete(sessionId);
  }

  /**
   * Share session with team members
   */
  shareSession(sessionId, participantIds) {
    this.send({
      type: 'share_session',
      data: {
        sessionId,
        participantIds,
        invitedBy: this.userId,
        timestamp: Date.now()
      }
    });
  }

  /**
   * Add annotation to session
   */
  addAnnotation(sessionId, annotation) {
    this.send({
      type: 'add_annotation',
      data: {
        sessionId,
        annotation: {
          ...annotation,
          createdBy: this.userId,
          timestamp: Date.now()
        }
      }
    });
  }

  /**
   * Add collaborative note
   */
  addNote(sessionId, note) {
    this.send({
      type: 'add_note',
      data: {
        sessionId,
        note: {
          ...note,
          createdBy: this.userId,
          timestamp: Date.now()
        }
      }
    });
  }

  /**
   * Send typing indicator
   */
  sendTypingIndicator(sessionId, isTyping) {
    this.send({
      type: 'typing_indicator',
      data: {
        sessionId,
        userId: this.userId,
        isTyping,
        timestamp: Date.now()
      }
    });
  }

  /**
   * Event listener management
   */
  on(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event).add(callback);
  }

  off(event, callback) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[WebSocket] Error in event listener for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Disconnect and cleanup
   */
  disconnect() {
    this.stopHeartbeat();
    
    if (this.ws) {
      this.ws.close(1000, 'Client disconnect');
      this.ws = null;
    }
    
    this.isConnected = false;
    this.isConnecting = false;
    this.sessionRooms.clear();
    this.pendingMessages.length = 0;
    this.eventListeners.clear();
  }

  /**
   * Get connection status
   */
  getStatus() {
    return {
      isConnected: this.isConnected,
      isConnecting: this.isConnecting,
      reconnectAttempts: this.reconnectAttempts,
      activeSessionRooms: Array.from(this.sessionRooms),
      pendingMessages: this.pendingMessages.length
    };
  }
}

// Singleton instance
export const websocketService = new WebSocketService();
export default websocketService;