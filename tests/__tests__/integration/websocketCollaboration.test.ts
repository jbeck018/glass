import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Real-time Collaboration and WebSocket Testing Framework
 * Comprehensive tests for real-time features and WebSocket communication
 */

import WebSocket from 'ws';
import { EventEmitter } from 'events';
const { 
  mockServices, 
  testDataGenerators, 
  assertionHelpers, 
  performanceHelpers 
} = require('../../helpers/teamTestHelpers');

// Mock WebSocket Server for testing
class MockWebSocketServer extends EventEmitter {
  constructor(port = 3002) {
    super();
    this.port = port;
    this.clients = new Map();
    this.rooms = new Map();
    this.server = null;
  }

  async start() {
    return new Promise((resolve, reject) => {
      this.server = new WebSocket.Server({ port: this.port }, (error) => {
        if (error) {
          reject(error);
        } else {
          console.log(`Mock WebSocket server started on port ${this.port}`);
          resolve();
        }
      });

      this.server.on('connection', (ws, req) => {
        const clientId = this.generateClientId();
        this.clients.set(clientId, {
          ws,
          rooms: new Set(),
          metadata: {},
        });

        ws.on('message', (data) => {
          this.handleMessage(clientId, data);
        });

        ws.on('close', () => {
          this.handleDisconnection(clientId);
        });

        ws.on('error', (error) => {
          console.error('WebSocket error:', error);
        });

        // Send welcome message
        this.sendToClient(clientId, {
          type: 'connection_established',
          clientId,
        });
      });
    });
  }

  async stop() {
    if (this.server) {
      return new Promise((resolve) => {
        this.server.close(() => {
          console.log('Mock WebSocket server stopped');
          resolve();
        });
      });
    }
  }

  generateClientId() {
    return `client-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  }

  handleMessage(clientId, data) {
    try {
      const message = JSON.parse(data);
      
      switch (message.type) {
        case 'join_room':
          this.joinRoom(clientId, message.roomId, message.metadata);
          break;
        case 'leave_room':
          this.leaveRoom(clientId, message.roomId);
          break;
        case 'room_message':
          this.broadcastToRoom(message.roomId, message.data, clientId);
          break;
        case 'direct_message':
          this.sendDirectMessage(message.targetClientId, message.data);
          break;
        case 'ping':
          this.sendToClient(clientId, { type: 'pong', timestamp: Date.now() });
          break;
        default:
          console.warn('Unknown message type:', message.type);
      }
    } catch (error) {
      console.error('Error handling message:', error);
    }
  }

  joinRoom(clientId, roomId, metadata = {}) {
    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new Set());
    }
    
    this.rooms.get(roomId).add(clientId);
    this.clients.get(clientId).rooms.add(roomId);
    this.clients.get(clientId).metadata = { ...this.clients.get(clientId).metadata, ...metadata };

    // Notify room members
    this.broadcastToRoom(roomId, {
      type: 'user_joined',
      clientId,
      metadata,
    }, clientId);

    // Send current room state to new member
    this.sendToClient(clientId, {
      type: 'room_joined',
      roomId,
      members: Array.from(this.rooms.get(roomId)),
    });
  }

  leaveRoom(clientId, roomId) {
    if (this.rooms.has(roomId)) {
      this.rooms.get(roomId).delete(clientId);
      if (this.rooms.get(roomId).size === 0) {
        this.rooms.delete(roomId);
      }
    }
    
    if (this.clients.has(clientId)) {
      this.clients.get(clientId).rooms.delete(roomId);
    }

    // Notify remaining room members
    this.broadcastToRoom(roomId, {
      type: 'user_left',
      clientId,
    });
  }

  broadcastToRoom(roomId, data, excludeClientId = null) {
    if (!this.rooms.has(roomId)) return;

    const message = JSON.stringify({
      type: 'room_broadcast',
      roomId,
      data,
      timestamp: Date.now(),
    });

    this.rooms.get(roomId).forEach(clientId => {
      if (clientId !== excludeClientId && this.clients.has(clientId)) {
        this.clients.get(clientId).ws.send(message);
      }
    });
  }

  sendToClient(clientId, data) {
    if (this.clients.has(clientId)) {
      const client = this.clients.get(clientId);
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(JSON.stringify(data));
      }
    }
  }

  sendDirectMessage(targetClientId, data) {
    this.sendToClient(targetClientId, {
      type: 'direct_message',
      data,
      timestamp: Date.now(),
    });
  }

  handleDisconnection(clientId) {
    if (!this.clients.has(clientId)) return;

    const client = this.clients.get(clientId);
    
    // Leave all rooms
    client.rooms.forEach(roomId => {
      this.leaveRoom(clientId, roomId);
    });

    // Remove client
    this.clients.delete(clientId);
  }

  // Test utilities
  getClientsInRoom(roomId) {
    return this.rooms.has(roomId) ? Array.from(this.rooms.get(roomId)) : [];
  }

  getClientRooms(clientId) {
    return this.clients.has(clientId) ? Array.from(this.clients.get(clientId).rooms) : [];
  }

  simulateNetworkLatency(min = 10, max = 100) {
    const originalSend = this.sendToClient;
    this.sendToClient = (clientId, data) => {
      const delay = Math.random() * (max - min) + min;
      setTimeout(() => originalSend.call(this, clientId, data), delay);
    };
  }

  simulateConnectionDrop(clientId) {
    if (this.clients.has(clientId)) {
      this.clients.get(clientId).ws.terminate();
    }
  }
}

// WebSocket Client for testing
class TestWebSocketClient extends EventEmitter {
  constructor(url = 'ws://localhost:3002') {
    super();
    this.url = url;
    this.ws = null;
    this.clientId = null;
    this.connected = false;
    this.rooms = new Set();
  }

  async connect() {
    return new Promise((resolve, reject) => {
      this.ws = new WebSocket(this.url);

      this.ws.on('open', () => {
        this.connected = true;
        this.emit('connected');
        resolve();
      });

      this.ws.on('message', (data) => {
        try {
          const message = JSON.parse(data);
          this.handleMessage(message);
        } catch (error) {
          console.error('Error parsing message:', error);
        }
      });

      this.ws.on('close', () => {
        this.connected = false;
        this.emit('disconnected');
      });

      this.ws.on('error', (error) => {
        this.emit('error', error);
        reject(error);
      });

      // Timeout after 5 seconds
      setTimeout(() => {
        if (!this.connected) {
          reject(new Error('Connection timeout'));
        }
      }, 5000);
    });
  }

  handleMessage(message) {
    switch (message.type) {
      case 'connection_established':
        this.clientId = message.clientId;
        this.emit('clientId', message.clientId);
        break;
      case 'room_joined':
        this.rooms.add(message.roomId);
        this.emit('roomJoined', message);
        break;
      case 'room_broadcast':
        this.emit('roomMessage', message);
        break;
      case 'direct_message':
        this.emit('directMessage', message);
        break;
      case 'pong':
        this.emit('pong', message);
        break;
      default:
        this.emit('message', message);
    }
  }

  send(message) {
    if (this.connected && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message));
    } else {
      throw new Error('WebSocket not connected');
    }
  }

  joinRoom(roomId, metadata = {}) {
    this.send({
      type: 'join_room',
      roomId,
      metadata,
    });
  }

  leaveRoom(roomId) {
    this.send({
      type: 'leave_room',
      roomId,
    });
    this.rooms.delete(roomId);
  }

  sendToRoom(roomId, data) {
    this.send({
      type: 'room_message',
      roomId,
      data,
    });
  }

  sendDirectMessage(targetClientId, data) {
    this.send({
      type: 'direct_message',
      targetClientId,
      data,
    });
  }

  ping() {
    this.send({
      type: 'ping',
      timestamp: Date.now(),
    });
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
    }
  }
}

describe('Real-time Collaboration and WebSocket Tests', () => {
  let mockServer;
  let collaborationService;
  let websocketService;
  let testTeam;
  let testUsers;

  beforeAll(async () => {
    // Start mock WebSocket server
    mockServer = new MockWebSocketServer(3002);
    await mockServer.start();

    // Initialize services
    collaborationService = mockServices.createCollaborationService();
    websocketService = mockServices.createWebSocketService();

    // Create test data
    testUsers = {
      user1: testDataGenerators.createTestUser({ id: 'user-1', name: 'User 1' }),
      user2: testDataGenerators.createTestUser({ id: 'user-2', name: 'User 2' }),
      user3: testDataGenerators.createTestUser({ id: 'user-3', name: 'User 3' }),
    };

    testTeam = testDataGenerators.createTestTeam({
      id: 'test-team',
      name: 'Collaboration Test Team',
    });
  });

  afterAll(async () => {
    // Stop mock server
    if (mockServer) {
      await mockServer.stop();
    }
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('WebSocket Connection Management', () => {
    it('should establish WebSocket connections successfully', async () => {
      const client = new TestWebSocketClient();
      
      const connectPromise = client.connect();
      
      await expect(connectPromise).resolves.toBeUndefined();
      expect(client.connected).toBe(true);
      expect(client.clientId).toBeDefined();
      
      client.disconnect();
    });

    it('should handle multiple simultaneous connections', async () => {
      const clients = Array.from({ length: 5 }, () => new TestWebSocketClient());
      
      const workflow = async () => {
        // Connect all clients simultaneously
        const connectionPromises = clients.map(client => client.connect());
        await Promise.all(connectionPromises);
        
        // Verify all connected
        const connected = clients.every(client => client.connected);
        expect(connected).toBe(true);
        
        // Verify unique client IDs
        const clientIds = clients.map(client => client.clientId);
        const uniqueIds = new Set(clientIds);
        expect(uniqueIds.size).toBe(clients.length);
        
        return clients;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 3000);
      
      expect(result).toHaveLength(5);
      expect(duration).toBeLessThan(3000);
      
      // Cleanup
      clients.forEach(client => client.disconnect());
    });

    it('should handle connection failures gracefully', async () => {
      // Try to connect to non-existent server
      const client = new TestWebSocketClient('ws://localhost:9999');
      
      await expect(client.connect()).rejects.toThrow();
      expect(client.connected).toBe(false);
    });
  });

  describe('Room-based Collaboration', () => {
    it('should allow users to join and leave rooms', async () => {
      const client1 = new TestWebSocketClient();
      const client2 = new TestWebSocketClient();
      
      await client1.connect();
      await client2.connect();
      
      const roomId = `team-${testTeam.id}`;
      
      // Client 1 joins room
      const client1JoinPromise = new Promise(resolve => {
        client1.once('roomJoined', resolve);
      });
      
      client1.joinRoom(roomId, { userId: testUsers.user1.id });
      const joinEvent1 = await client1JoinPromise;
      
      expect(joinEvent1.roomId).toBe(roomId);
      expect(joinEvent1.members).toContain(client1.clientId);
      
      // Client 2 joins room and should see client 1
      const client2JoinPromise = new Promise(resolve => {
        client2.once('roomJoined', resolve);
      });
      
      const client1UserJoinedPromise = new Promise(resolve => {
        client1.once('roomMessage', (message) => {
          if (message.data.type === 'user_joined') {
            resolve(message);
          }
        });
      });
      
      client2.joinRoom(roomId, { userId: testUsers.user2.id });
      
      const [joinEvent2, userJoinedEvent] = await Promise.all([
        client2JoinPromise,
        client1UserJoinedPromise,
      ]);
      
      expect(joinEvent2.members).toHaveLength(2);
      expect(userJoinedEvent.data.clientId).toBe(client2.clientId);
      
      // Verify server state
      const roomMembers = mockServer.getClientsInRoom(roomId);
      expect(roomMembers).toHaveLength(2);
      
      client1.disconnect();
      client2.disconnect();
    });

    it('should broadcast messages to room members', async () => {
      const clients = [
        new TestWebSocketClient(),
        new TestWebSocketClient(),
        new TestWebSocketClient(),
      ];
      
      await Promise.all(clients.map(client => client.connect()));
      
      const roomId = `session-${Date.now()}`;
      
      // All clients join room
      await Promise.all(clients.map((client, i) => {
        const joinPromise = new Promise(resolve => {
          client.once('roomJoined', resolve);
        });
        client.joinRoom(roomId, { userId: `user-${i + 1}` });
        return joinPromise;
      }));
      
      // Set up message listeners
      const messagePromises = clients.slice(1).map(client => {
        return new Promise(resolve => {
          client.once('roomMessage', resolve);
        });
      });
      
      // Client 1 sends message to room
      const testMessage = {
        type: 'collaborative_edit',
        content: 'Hello team!',
        timestamp: Date.now(),
      };
      
      clients[0].sendToRoom(roomId, testMessage);
      
      // Verify other clients receive message
      const receivedMessages = await Promise.all(messagePromises);
      
      receivedMessages.forEach(message => {
        expect(message.data).toEqual(testMessage);
        expect(message.roomId).toBe(roomId);
      });
      
      clients.forEach(client => client.disconnect());
    });
  });

  describe('Collaborative Document Editing', () => {
    it('should handle real-time collaborative notes editing', async () => {
      const workflow = async () => {
        const editor1 = new TestWebSocketClient();
        const editor2 = new TestWebSocketClient();
        
        await Promise.all([editor1.connect(), editor2.connect()]);
        
        const sessionId = 'collaborative-session-123';
        const roomId = `session-${sessionId}`;
        
        // Both editors join session
        await Promise.all([
          new Promise(resolve => {
            editor1.once('roomJoined', resolve);
            editor1.joinRoom(roomId, { 
              userId: testUsers.user1.id, 
              role: 'editor' 
            });
          }),
          new Promise(resolve => {
            editor2.once('roomJoined', resolve);
            editor2.joinRoom(roomId, { 
              userId: testUsers.user2.id, 
              role: 'editor' 
            });
          }),
        ]);
        
        // Editor 1 makes text edit
        const edit1Promise = new Promise(resolve => {
          editor2.once('roomMessage', resolve);
        });
        
        const textEdit = {
          type: 'text_edit',
          operation: 'insert',
          position: 0,
          content: 'Meeting notes: ',
          userId: testUsers.user1.id,
          timestamp: Date.now(),
        };
        
        editor1.sendToRoom(roomId, textEdit);
        const receivedEdit = await edit1Promise;
        
        expect(receivedEdit.data).toEqual(textEdit);
        
        // Editor 2 makes another edit
        const edit2Promise = new Promise(resolve => {
          editor1.once('roomMessage', resolve);
        });
        
        const textEdit2 = {
          type: 'text_edit',
          operation: 'insert',
          position: 15,
          content: 'Q4 planning discussion',
          userId: testUsers.user2.id,
          timestamp: Date.now(),
        };
        
        editor2.sendToRoom(roomId, textEdit2);
        const receivedEdit2 = await edit2Promise;
        
        expect(receivedEdit2.data).toEqual(textEdit2);
        
        editor1.disconnect();
        editor2.disconnect();
        
        return { edit1: receivedEdit, edit2: receivedEdit2 };
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 3000);
      
      expect(result.edit1.data.content).toBe('Meeting notes: ');
      expect(result.edit2.data.content).toBe('Q4 planning discussion');
      expect(duration).toBeLessThan(3000);
    });

    it('should handle cursor position synchronization', async () => {
      const client1 = new TestWebSocketClient();
      const client2 = new TestWebSocketClient();
      
      await Promise.all([client1.connect(), client2.connect()]);
      
      const roomId = 'cursor-sync-room';
      
      // Join room
      await Promise.all([
        new Promise(resolve => {
          client1.once('roomJoined', resolve);
          client1.joinRoom(roomId);
        }),
        new Promise(resolve => {
          client2.once('roomJoined', resolve);
          client2.joinRoom(roomId);
        }),
      ]);
      
      // Set up cursor position listener
      const cursorPromise = new Promise(resolve => {
        client2.once('roomMessage', resolve);
      });
      
      // Client 1 updates cursor position
      const cursorUpdate = {
        type: 'cursor_position',
        userId: testUsers.user1.id,
        line: 5,
        column: 12,
        timestamp: Date.now(),
      };
      
      client1.sendToRoom(roomId, cursorUpdate);
      const receivedCursor = await cursorPromise;
      
      expect(receivedCursor.data).toEqual(cursorUpdate);
      
      client1.disconnect();
      client2.disconnect();
    });

    it('should handle conflict resolution in concurrent edits', async () => {
      const client1 = new TestWebSocketClient();
      const client2 = new TestWebSocketClient();
      
      await Promise.all([client1.connect(), client2.connect()]);
      
      const roomId = 'conflict-resolution-room';
      
      // Join room
      await Promise.all([
        new Promise(resolve => {
          client1.once('roomJoined', resolve);
          client1.joinRoom(roomId);
        }),
        new Promise(resolve => {
          client2.once('roomJoined', resolve);
          client2.joinRoom(roomId);
        }),
      ]);
      
      // Simulate concurrent edits at same position
      const messagePromises = [
        new Promise(resolve => {
          client2.once('roomMessage', resolve);
        }),
        new Promise(resolve => {
          client1.once('roomMessage', resolve);
        }),
      ];
      
      // Both clients edit at position 0 simultaneously
      const edit1 = {
        type: 'text_edit',
        operation: 'insert',
        position: 0,
        content: 'Client 1 edit',
        userId: testUsers.user1.id,
        timestamp: Date.now(),
        editId: 'edit-1',
      };
      
      const edit2 = {
        type: 'text_edit',
        operation: 'insert',
        position: 0,
        content: 'Client 2 edit',
        userId: testUsers.user2.id,
        timestamp: Date.now() + 1, // Slightly later
        editId: 'edit-2',
      };
      
      // Send edits simultaneously
      client1.sendToRoom(roomId, edit1);
      client2.sendToRoom(roomId, edit2);
      
      const [received1, received2] = await Promise.all(messagePromises);
      
      // Both edits should be received
      expect(received1.data.editId).toBeDefined();
      expect(received2.data.editId).toBeDefined();
      
      client1.disconnect();
      client2.disconnect();
    });
  });

  describe('Connection Reliability', () => {
    it('should handle network disconnections and reconnections', async () => {
      const client = new TestWebSocketClient();
      
      await client.connect();
      const originalClientId = client.clientId;
      
      // Simulate network disconnection
      const disconnectPromise = new Promise(resolve => {
        client.once('disconnected', resolve);
      });
      
      mockServer.simulateConnectionDrop(originalClientId);
      await disconnectPromise;
      
      expect(client.connected).toBe(false);
      
      // Reconnect
      await client.connect();
      
      expect(client.connected).toBe(true);
      expect(client.clientId).toBeDefined();
      expect(client.clientId).not.toBe(originalClientId); // New client ID
      
      client.disconnect();
    });

    it('should handle high network latency', async () => {
      // Simulate network latency
      mockServer.simulateNetworkLatency(50, 200);
      
      const client1 = new TestWebSocketClient();
      const client2 = new TestWebSocketClient();
      
      await Promise.all([client1.connect(), client2.connect()]);
      
      const roomId = 'latency-test-room';
      
      // Join room
      await Promise.all([
        new Promise(resolve => {
          client1.once('roomJoined', resolve);
          client1.joinRoom(roomId);
        }),
        new Promise(resolve => {
          client2.once('roomJoined', resolve);
          client2.joinRoom(roomId);
        }),
      ]);
      
      // Measure message delivery time
      const startTime = Date.now();
      
      const messagePromise = new Promise(resolve => {
        client2.once('roomMessage', (message) => {
          const endTime = Date.now();
          resolve({
            message,
            latency: endTime - startTime,
          });
        });
      });
      
      client1.sendToRoom(roomId, {
        type: 'test_message',
        content: 'Latency test',
        timestamp: startTime,
      });
      
      const { latency } = await messagePromise;
      
      // Should handle latency gracefully (message still delivered)
      expect(latency).toBeGreaterThan(50); // At least minimum simulated latency
      expect(latency).toBeLessThan(1000); // But reasonable upper bound
      
      client1.disconnect();
      client2.disconnect();
    });

    it('should implement heartbeat mechanism', async () => {
      const client = new TestWebSocketClient();
      
      await client.connect();
      
      // Send ping
      const pongPromise = new Promise(resolve => {
        client.once('pong', resolve);
      });
      
      const pingTime = Date.now();
      client.ping();
      
      const pongMessage = await pongPromise;
      const pongTime = Date.now();
      
      expect(pongMessage.timestamp).toBeDefined();
      expect(pongTime - pingTime).toBeLessThan(100); // Should be fast
      
      client.disconnect();
    });
  });

  describe('Team Collaboration Features', () => {
    it('should support team-based collaborative sessions', async () => {
      const teamMembers = [
        new TestWebSocketClient(),
        new TestWebSocketClient(),
        new TestWebSocketClient(),
      ];
      
      await Promise.all(teamMembers.map(client => client.connect()));
      
      const teamRoomId = `team-${testTeam.id}`;
      
      // All team members join team room
      await Promise.all(teamMembers.map((client, i) => {
        const joinPromise = new Promise(resolve => {
          client.once('roomJoined', resolve);
        });
        client.joinRoom(teamRoomId, {
          userId: Object.values(testUsers)[i].id,
          teamRole: i === 0 ? 'admin' : 'member',
        });
        return joinPromise;
      }));
      
      // Test team announcement
      const announcementPromises = teamMembers.slice(1).map(client => {
        return new Promise(resolve => {
          client.once('roomMessage', resolve);
        });
      });
      
      const announcement = {
        type: 'team_announcement',
        message: 'Welcome to the team collaboration session!',
        sender: testUsers.user1.id,
        timestamp: Date.now(),
      };
      
      teamMembers[0].sendToRoom(teamRoomId, announcement);
      
      const receivedAnnouncements = await Promise.all(announcementPromises);
      
      receivedAnnouncements.forEach(msg => {
        expect(msg.data.type).toBe('team_announcement');
        expect(msg.data.message).toBe(announcement.message);
      });
      
      teamMembers.forEach(client => client.disconnect());
    });

    it('should handle session state synchronization', async () => {
      const host = new TestWebSocketClient();
      const participant = new TestWebSocketClient();
      
      await Promise.all([host.connect(), participant.connect()]);
      
      const sessionRoomId = 'session-sync-123';
      
      // Host starts session
      await new Promise(resolve => {
        host.once('roomJoined', resolve);
        host.joinRoom(sessionRoomId, {
          userId: testUsers.user1.id,
          role: 'host',
        });
      });
      
      // Participant joins
      const participantJoinPromise = new Promise(resolve => {
        participant.once('roomJoined', resolve);
      });
      
      const hostNotificationPromise = new Promise(resolve => {
        host.once('roomMessage', (message) => {
          if (message.data.type === 'user_joined') {
            resolve(message);
          }
        });
      });
      
      participant.joinRoom(sessionRoomId, {
        userId: testUsers.user2.id,
        role: 'participant',
      });
      
      await Promise.all([participantJoinPromise, hostNotificationPromise]);
      
      // Host updates session state
      const statePromise = new Promise(resolve => {
        participant.once('roomMessage', resolve);
      });
      
      const stateUpdate = {
        type: 'session_state_update',
        state: {
          recording: true,
          transcription: true,
          participants: 2,
        },
        timestamp: Date.now(),
      };
      
      host.sendToRoom(sessionRoomId, stateUpdate);
      const receivedState = await statePromise;
      
      expect(receivedState.data.state).toEqual(stateUpdate.state);
      
      host.disconnect();
      participant.disconnect();
    });
  });

  describe('Performance and Scale Testing', () => {
    it('should handle large number of concurrent connections', async () => {
      const connectionCount = 50;
      const clients = Array.from({ length: connectionCount }, () => new TestWebSocketClient());
      
      const workflow = async () => {
        // Connect all clients
        const connectionPromises = clients.map(client => client.connect());
        await Promise.all(connectionPromises);
        
        // Verify all connected
        expect(clients.every(client => client.connected)).toBe(true);
        
        // All join same room
        const roomId = 'scale-test-room';
        const joinPromises = clients.map(client => {
          return new Promise(resolve => {
            client.once('roomJoined', resolve);
            client.joinRoom(roomId, { userId: `user-${client.clientId}` });
          });
        });
        
        await Promise.all(joinPromises);
        
        // Verify room membership
        const roomMembers = mockServer.getClientsInRoom(roomId);
        expect(roomMembers).toHaveLength(connectionCount);
        
        return clients;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 10000);
      
      expect(result).toHaveLength(connectionCount);
      expect(duration).toBeLessThan(10000);
      
      // Cleanup
      clients.forEach(client => client.disconnect());
    });

    it('should handle high message throughput', async () => {
      const senderCount = 5;
      const messagesPerSender = 20;
      
      const senders = Array.from({ length: senderCount }, () => new TestWebSocketClient());
      const receiver = new TestWebSocketClient();
      
      await Promise.all([...senders, receiver].map(client => client.connect()));
      
      const roomId = 'throughput-test-room';
      
      // All join room
      await Promise.all([...senders, receiver].map(client => {
        return new Promise(resolve => {
          client.once('roomJoined', resolve);
          client.joinRoom(roomId, { userId: `user-${client.clientId}` });
        });
      }));
      
      // Set up message collection
      const receivedMessages = [];
      receiver.on('roomMessage', (message) => {
        receivedMessages.push(message);
      });
      
      const workflow = async () => {
        // Send messages from all senders
        const sendPromises = [];
        
        senders.forEach((sender, senderIndex) => {
          for (let i = 0; i < messagesPerSender; i++) {
            sendPromises.push(
              new Promise(resolve => {
                setTimeout(() => {
                  sender.sendToRoom(roomId, {
                    type: 'throughput_test',
                    senderId: senderIndex,
                    messageId: i,
                    content: `Message ${i} from sender ${senderIndex}`,
                  });
                  resolve();
                }, Math.random() * 100); // Random delay up to 100ms
              })
            );
          }
        });
        
        await Promise.all(sendPromises);
        
        // Wait for all messages to be received
        const expectedMessageCount = senderCount * messagesPerSender;
        await new Promise(resolve => {
          const checkMessages = () => {
            if (receivedMessages.length >= expectedMessageCount) {
              resolve();
            } else {
              setTimeout(checkMessages, 50);
            }
          };
          checkMessages();
        });
        
        return receivedMessages;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 15000);
      
      expect(result).toHaveLength(senderCount * messagesPerSender);
      expect(duration).toBeLessThan(15000);
      
      // Cleanup
      [...senders, receiver].forEach(client => client.disconnect());
    });
  });
});