/**
 * Mock @mindstream/ipc package for tests
 */

// Mock IPC channels
const mockChannels = {
  // User management channels
  'user:create': jest.fn(),
  'user:get': jest.fn(),
  'user:update': jest.fn(),
  'user:delete': jest.fn(),
  
  // Team management channels
  'team:create': jest.fn(),
  'team:get': jest.fn(),
  'team:update': jest.fn(),
  'team:delete': jest.fn(),
  'team:members': jest.fn(),
  'team:invite': jest.fn(),
  
  // Session management channels
  'session:create': jest.fn(),
  'session:get': jest.fn(),
  'session:update': jest.fn(),
  'session:delete': jest.fn(),
  'session:list': jest.fn(),
  
  // AI channels
  'ai:chat': jest.fn(),
  'ai:providers': jest.fn(),
  'ai:models': jest.fn(),
  
  // Database channels
  'db:query': jest.fn(),
  'db:migrate': jest.fn(),
  'db:status': jest.fn()
};

// Mock IPC registry
const mockIpcRegistry = {
  register: jest.fn(),
  unregister: jest.fn(),
  getChannels: jest.fn(() => Object.keys(mockChannels)),
  getHandler: jest.fn((channel) => mockChannels[channel]),
  setHandler: jest.fn((channel, handler) => {
    mockChannels[channel] = handler;
  })
};

// Mock IPC client
const mockIpcClient = {
  invoke: jest.fn((channel, ...args) => {
    const handler = mockChannels[channel];
    if (handler) {
      return Promise.resolve(handler(...args));
    }
    return Promise.resolve(null);
  }),
  
  send: jest.fn(),
  on: jest.fn(),
  once: jest.fn(),
  removeAllListeners: jest.fn()
};

// Mock IPC bridge
const mockIpcBridge = {
  registerHandlers: jest.fn(),
  unregisterHandlers: jest.fn(),
  handleRequest: jest.fn(),
  sendEvent: jest.fn(),
  on: jest.fn(),
  off: jest.fn()
};

// Mock channel definitions
const mockChannelDefinitions = {
  USER_CHANNELS: [
    'user:create',
    'user:get', 
    'user:update',
    'user:delete'
  ],
  
  TEAM_CHANNELS: [
    'team:create',
    'team:get',
    'team:update', 
    'team:delete',
    'team:members',
    'team:invite'
  ],
  
  SESSION_CHANNELS: [
    'session:create',
    'session:get',
    'session:update',
    'session:delete',
    'session:list'
  ],
  
  AI_CHANNELS: [
    'ai:chat',
    'ai:providers',
    'ai:models'
  ],
  
  DATABASE_CHANNELS: [
    'db:query',
    'db:migrate',
    'db:status'
  ]
};

module.exports = {
  // IPC components
  IpcRegistry: jest.fn(() => mockIpcRegistry),
  IpcClient: jest.fn(() => mockIpcClient),
  IpcBridge: jest.fn(() => mockIpcBridge),
  
  // Channel definitions
  channels: mockChannels,
  channelDefinitions: mockChannelDefinitions,
  
  // Utilities
  createChannel: jest.fn((name, handler) => {
    mockChannels[name] = handler;
    return { name, handler };
  }),
  
  registerChannel: jest.fn((name, handler) => {
    mockChannels[name] = handler;
  }),
  
  unregisterChannel: jest.fn((name) => {
    delete mockChannels[name];
  }),
  
  // Default export
  default: {
    registry: mockIpcRegistry,
    client: mockIpcClient,
    bridge: mockIpcBridge,
    channels: mockChannels
  }
};