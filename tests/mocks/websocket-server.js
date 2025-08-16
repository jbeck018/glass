/**
 * Simple Mock WebSocket Server for tests
 * Avoids the complex server startup that was causing timeouts
 */

class MockWebSocketServer {
  constructor(port = 3002) {
    this.port = port;
    this.clients = new Map();
    this.rooms = new Map();
    this.isRunning = false;
  }

  async start() {
    // Simulate server startup without actual network operations
    this.isRunning = true;
    return Promise.resolve();
  }

  async stop() {
    this.isRunning = false;
    this.clients.clear();
    this.rooms.clear();
    return Promise.resolve();
  }

  // Simulate client connection
  simulateConnection(clientId = `client-${Date.now()}`) {
    const mockClient = {
      id: clientId,
      send: jest.fn(),
      close: jest.fn(),
      on: jest.fn(),
      rooms: new Set()
    };
    
    this.clients.set(clientId, mockClient);
    return mockClient;
  }

  // Simulate client disconnection
  simulateDisconnection(clientId) {
    const client = this.clients.get(clientId);
    if (client) {
      // Remove from all rooms
      client.rooms.forEach(roomId => {
        this.leaveRoom(clientId, roomId);
      });
      this.clients.delete(clientId);
    }
  }

  // Room management
  joinRoom(clientId, roomId) {
    const client = this.clients.get(clientId);
    if (!client) return false;

    if (!this.rooms.has(roomId)) {
      this.rooms.set(roomId, new Set());
    }
    
    this.rooms.get(roomId).add(clientId);
    client.rooms.add(roomId);
    return true;
  }

  leaveRoom(clientId, roomId) {
    const client = this.clients.get(clientId);
    if (!client) return false;

    if (this.rooms.has(roomId)) {
      this.rooms.get(roomId).delete(clientId);
      if (this.rooms.get(roomId).size === 0) {
        this.rooms.delete(roomId);
      }
    }
    
    client.rooms.delete(roomId);
    return true;
  }

  // Message broadcasting
  broadcastToRoom(roomId, message, excludeClientId = null) {
    const roomClients = this.rooms.get(roomId);
    if (!roomClients) return 0;

    let sentCount = 0;
    roomClients.forEach(clientId => {
      if (clientId !== excludeClientId) {
        const client = this.clients.get(clientId);
        if (client) {
          client.send(JSON.stringify(message));
          sentCount++;
        }
      }
    });

    return sentCount;
  }

  // Get server stats
  getStats() {
    return {
      isRunning: this.isRunning,
      clientCount: this.clients.size,
      roomCount: this.rooms.size,
      port: this.port
    };
  }
}

module.exports = MockWebSocketServer;