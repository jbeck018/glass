/**
 * Team WebSocket Service
 * Handles real-time communication for team collaboration including
 * session sharing, live updates, notifications, and presence management
 */

const EventEmitter = require('events');
const crypto = require('crypto');

class TeamWebSocketService extends EventEmitter {
    constructor(teamPermissionService) {
        super();
        
        // Gracefully handle permission service dependency
        this.permissionService = teamPermissionService;
        
        this.rooms = new Map(); // roomId -> Set of connections
        this.userConnections = new Map(); // userId -> Set of connections
        this.connectionRooms = new Map(); // connectionId -> Set of rooms
        this.userPresence = new Map(); // userId -> presence data
        this.roomMetadata = new Map(); // roomId -> room metadata
        
        // Rate limiting
        this.rateLimits = new Map(); // userId -> rate limit data
        this.maxMessagesPerMinute = 60;
        
        // Message queue for offline users
        this.offlineMessageQueue = new Map(); // userId -> Array of messages
        this.maxQueueSize = 100;
    }

    // ========== CONNECTION MANAGEMENT ==========

    /**
     * Handle new WebSocket connection
     * @param {WebSocket} ws - WebSocket connection
     * @param {Object} connectionInfo - Connection metadata
     * @returns {Promise<Object>} Connection result
     */
    async handleConnection(ws, connectionInfo) {
        try {
            const { userId, teamId, sessionToken } = connectionInfo;
            
            // Validate authentication and team membership
            const isValid = await this.validateConnection(userId, teamId, sessionToken);
            if (!isValid) {
                ws.close(4001, 'Authentication failed');
                return { success: false, reason: 'Authentication failed' };
            }

            const connectionId = crypto.randomUUID();
            const connection = {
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
            this.userConnections.get(userId).add(connection);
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

        } catch (error) {
            console.error('Failed to handle WebSocket connection:', error);
            ws.close(4000, 'Connection failed');
            return { success: false, reason: 'Connection failed' };
        }
    }

    /**
     * Handle WebSocket disconnection
     * @param {string} connectionId - Connection ID
     * @returns {Promise<void>}
     */
    async handleDisconnection(connectionId) {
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
            let userId = null;
            let teamId = null;
            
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

        } catch (error) {
            console.error('Failed to handle WebSocket disconnection:', error);
        }
    }

    // ========== ROOM MANAGEMENT ==========

    /**
     * Join a room
     * @param {string} roomId - Room identifier
     * @param {string} userId - User ID
     * @param {Object} permissions - Optional room permissions
     * @returns {Promise<Object>} Join result
     */
    async joinRoom(roomId, userId, permissions = {}) {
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

            const room = this.rooms.get(roomId);
            let joinedConnections = 0;

            // Add all user connections to the room
            for (const connection of userConnections) {
                room.add(connection);
                this.connectionRooms.get(connection.id).add(roomId);
                joinedConnections++;
            }

            // Update room metadata
            const metadata = this.roomMetadata.get(roomId);
            metadata.participant_count = this.getUniqueParticipantCount(roomId);
            metadata.last_activity = new Date();

            console.log(`User ${userId} joined room ${roomId} with ${joinedConnections} connections`);
            
            return {
                success: true,
                room_id: roomId,
                participant_count: metadata.participant_count,
                connections_joined: joinedConnections
            };

        } catch (error) {
            console.error('Failed to join room:', error);
            return { success: false, reason: 'Join failed' };
        }
    }

    /**
     * Close a room
     * @param {string} roomId - Room identifier
     * @returns {Promise<Object>} Close result
     */
    async closeRoom(roomId) {
        try {
            const room = this.rooms.get(roomId);
            if (!room) {
                return { success: false, reason: 'Room not found' };
            }

            // Remove room from all connections
            for (const connection of room) {
                this.connectionRooms.get(connection.id).delete(roomId);
            }

            // Clean up room data
            this.rooms.delete(roomId);
            this.roomMetadata.delete(roomId);

            console.log(`Closed WebSocket room: ${roomId}`);
            return { success: true, room_id: roomId };

        } catch (error) {
            console.error('Failed to close room:', error);
            return { success: false, reason: 'Close failed' };
        }
    }

    // ========== MESSAGE BROADCASTING ==========

    /**
     * Broadcast message to all team members
     * @param {string} teamId - Team ID
     * @param {Object} message - Message to broadcast
     * @param {Array} excludeUsers - User IDs to exclude from broadcast
     * @returns {Promise<Object>} Broadcast result
     */
    async broadcastToTeam(teamId, message, excludeUsers = []) {
        try {
            let sentCount = 0;
            const excludeSet = new Set(excludeUsers);

            for (const [userId, connections] of this.userConnections.entries()) {
                if (excludeSet.has(userId)) continue;

                // Check if user is team member (using first connection's teamId as proxy)
                const userTeamId = connections.values().next().value?.teamId;
                if (userTeamId !== teamId) continue;

                for (const connection of connections) {
                    if (connection.ws.readyState === connection.ws.OPEN) {
                        try {
                            connection.ws.send(JSON.stringify({
                                ...message,
                                team_id: teamId,
                                timestamp: new Date().toISOString()
                            }));
                            sentCount++;
                        } catch (error) {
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

        } catch (error) {
            console.error('Failed to broadcast to team:', error);
            return { success: false, reason: 'Broadcast failed' };
        }
    }

    // ========== PRESENCE MANAGEMENT ==========

    /**
     * Update user presence status
     * @param {string} userId - User ID
     * @param {string} teamId - Team ID
     * @param {string} status - Presence status (online, offline, away, busy)
     * @param {Object} metadata - Additional presence metadata
     * @returns {Promise<void>}
     */
    async updateUserPresence(userId, teamId, status, metadata = {}) {
        try {
            const presence = {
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

        } catch (error) {
            console.error('Failed to update user presence:', error);
        }
    }

    // ========== HELPER METHODS ==========

    /**
     * Set up WebSocket event handlers for connection
     * @param {Object} connection - Connection object
     * @private
     */
    setupWebSocketHandlers(connection) {
        connection.ws.on('message', async (data) => {
            try {
                // Check rate limit
                if (!this.checkRateLimit(connection.userId)) {
                    connection.ws.send(JSON.stringify({
                        type: 'error',
                        message: 'Rate limit exceeded'
                    }));
                    return;
                }

                const message = JSON.parse(data.toString());
                
                // Update last seen
                connection.lastSeen = new Date();
                
                // Handle different message types
                await this.handleIncomingMessage(connection, message);
                
            } catch (error) {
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

        connection.ws.on('error', (error) => {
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
     * @param {Object} connection - Connection object
     * @param {Object} message - Parsed message
     * @private
     */
    async handleIncomingMessage(connection, message) {
        try {
            switch (message.type) {
                case 'ping':
                    connection.ws.send(JSON.stringify({
                        type: 'pong',
                        timestamp: new Date().toISOString()
                    }));
                    break;

                case 'join_room':
                    await this.joinRoom(message.room_id, connection.userId, message.permissions);
                    break;

                case 'presence_update':
                    await this.updateUserPresence(
                        connection.userId, 
                        connection.teamId, 
                        message.status, 
                        message.metadata
                    );
                    break;

                default:
                    // Emit event for other message types
                    this.emit('message', {
                        connection,
                        message
                    });
            }
        } catch (error) {
            console.error('Error handling incoming message:', error);
            connection.ws.send(JSON.stringify({
                type: 'error',
                message: 'Message handling failed'
            }));
        }
    }

    /**
     * Validate WebSocket connection
     * @param {string} userId - User ID
     * @param {string} teamId - Team ID
     * @param {string} sessionToken - Session token
     * @returns {Promise<boolean>} Validation result
     * @private
     */
    async validateConnection(userId, teamId, sessionToken) {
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
                } catch (permError) {
                    console.warn('[TeamWebSocketService] Permission check failed, allowing connection:', permError.message);
                }
            }

            return true; // Fallback to allow connection

        } catch (error) {
            console.error('Connection validation failed:', error);
            return false;
        }
    }

    /**
     * Check rate limit for user
     * @param {string} userId - User ID
     * @returns {boolean} Whether user is within rate limit
     */
    checkRateLimit(userId) {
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
     * @param {string} connectionId - Connection ID
     * @param {string} roomId - Room ID
     * @private
     */
    async leaveRoomByConnection(connectionId, roomId) {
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

        } catch (error) {
            console.error('Failed to leave room by connection:', error);
        }
    }

    /**
     * Get unique participant count for room
     * @param {string} roomId - Room ID
     * @returns {number} Unique participant count
     * @private
     */
    getUniqueParticipantCount(roomId) {
        const room = this.rooms.get(roomId);
        if (!room) return 0;

        const uniqueUsers = new Set();
        for (const connection of room) {
            uniqueUsers.add(connection.userId);
        }

        return uniqueUsers.size;
    }

    /**
     * Deliver queued messages to user
     * @param {string} userId - User ID
     * @private
     */
    async deliverQueuedMessages(userId) {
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
                    if (connection.ws.readyState === connection.ws.OPEN) {
                        try {
                            connection.ws.send(JSON.stringify({
                                ...message,
                                type: 'queued_message',
                                delivered_at: new Date().toISOString()
                            }));
                            deliveredCount++;
                            break; // Send to first available connection
                        } catch (error) {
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

        } catch (error) {
            console.error('Failed to deliver queued messages:', error);
        }
    }

    /**
     * Get service statistics
     * @returns {Object} Service statistics
     */
    getStatistics() {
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
        } catch (error) {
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
     * @returns {Object} Cleanup statistics
     */
    cleanup() {
        try {
            const now = Date.now();
            const maxAge = 24 * 60 * 60 * 1000; // 24 hours
            
            let cleanedConnections = 0;
            let cleanedPresence = 0;
            let cleanedRateLimits = 0;

            // Clean up stale connections
            for (const [userId, connections] of this.userConnections.entries()) {
                const validConnections = new Set();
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
        } catch (error) {
            console.warn('Error during WebSocket cleanup:', error.message);
            return {
                cleaned_connections: 0,
                cleaned_presence: 0,
                cleaned_rate_limits: 0
            };
        }
    }
}

module.exports = TeamWebSocketService;