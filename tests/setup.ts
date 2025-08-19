/**
 * Jest Test Setup File
 * Global test configuration and utilities for MindStream Glass
 */

import { jest } from '@jest/globals';

// Mock Electron modules for testing
jest.mock('electron', () => ({
  ipcMain: {
    handle: jest.fn(),
    on: jest.fn(),
    removeAllListeners: jest.fn()
  },
  BrowserWindow: {
    getAllWindows: jest.fn(() => []),
    getFocusedWindow: jest.fn()
  },
  app: {
    getPath: jest.fn(),
    quit: jest.fn()
  }
}));

// Mock better-sqlite3 for database tests
jest.mock('better-sqlite3', () => {
  const mockDatabase = {
    prepare: jest.fn(() => ({
      run: jest.fn(() => ({ changes: 1, lastInsertRowid: 1 })),
      get: jest.fn(() => null),
      all: jest.fn(() => []),
      finalize: jest.fn()
    })),
    exec: jest.fn(),
    close: jest.fn(),
    transaction: jest.fn((fn) => fn),
    pragma: jest.fn()
  };
  
  return jest.fn((path, options = {}) => {
    // Handle readonly option properly
    if (typeof options === 'object' && 'readonly' in options) {
      if (typeof options.readonly !== 'boolean') {
        throw new TypeError('Expected the "readonly" option to be a boolean');
      }
    }
    return mockDatabase;
  });
});

// Mock WebSocket for collaboration tests
global.WebSocket = jest.fn(() => ({
  send: jest.fn(),
  close: jest.fn(),
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  readyState: 1, // OPEN
  CONNECTING: 0,
  OPEN: 1,
  CLOSING: 2,
  CLOSED: 3
}));

// Mock Firebase modules
jest.mock('firebase/app', () => ({
  initializeApp: jest.fn(),
  getApps: jest.fn(() => []),
  getApp: jest.fn()
}));

jest.mock('firebase/auth', () => ({
  getAuth: jest.fn(),
  signInWithEmailAndPassword: jest.fn(),
  signOut: jest.fn(),
  onAuthStateChanged: jest.fn(),
  createUserWithEmailAndPassword: jest.fn()
}));

jest.mock('firebase/firestore', () => ({
  getFirestore: jest.fn(),
  doc: jest.fn(),
  getDoc: jest.fn(),
  setDoc: jest.fn(),
  updateDoc: jest.fn(),
  deleteDoc: jest.fn(),
  collection: jest.fn(),
  query: jest.fn(),
  where: jest.fn(),
  orderBy: jest.fn(),
  limit: jest.fn(),
  getDocs: jest.fn()
}));

// Mock keytar for secure storage tests
jest.mock('keytar', () => ({
  setPassword: jest.fn(),
  getPassword: jest.fn(),
  deletePassword: jest.fn(),
  findCredentials: jest.fn()
}));

// Mock crypto module for consistent UUIDs in tests
jest.mock('crypto', () => ({
  ...jest.requireActual('crypto'),
  randomUUID: jest.fn(() => 'test-uuid-12345'),
  randomBytes: jest.fn(() => Buffer.from('test-random-bytes'))
}));

// Mock PGLite for new database architecture
jest.mock('@electric-sql/pglite', () => {
  const MockPGLite = jest.fn().mockImplementation(() => ({
    query: jest.fn(() => Promise.resolve({ rows: [], rowCount: 0 })),
    exec: jest.fn(() => Promise.resolve()),
    transaction: jest.fn(async (fn) => fn()),
    close: jest.fn(() => Promise.resolve()),
    sql: jest.fn(() => ({ rows: [], rowCount: 0 }))
  }));
  
  return { PGlite: MockPGLite, default: MockPGLite };
});

// Mock Supabase client
jest.mock('@supabase/supabase-js', () => ({
  createClient: jest.fn(() => ({
    auth: {
      signIn: jest.fn(() => Promise.resolve({ data: null, error: null })),
      signOut: jest.fn(() => Promise.resolve({ error: null })),
      getUser: jest.fn(() => Promise.resolve({ data: { user: null }, error: null })),
      onAuthStateChange: jest.fn(() => ({ data: { subscription: { unsubscribe: jest.fn() } } }))
    },
    from: jest.fn(() => ({
      select: jest.fn(() => ({
        eq: jest.fn(() => Promise.resolve({ data: [], error: null }))
      })),
      insert: jest.fn(() => Promise.resolve({ data: [], error: null })),
      update: jest.fn(() => Promise.resolve({ data: [], error: null })),
      delete: jest.fn(() => Promise.resolve({ data: [], error: null }))
    }))
  }))
}));

// Mock WebSocket Server for tests
jest.mock('ws', () => ({
  Server: jest.fn().mockImplementation((options, callback) => {
    // Simulate successful server start
    setTimeout(() => callback && callback(), 0);
    
    return {
      on: jest.fn(),
      close: jest.fn((callback) => callback && callback()),
      clients: new Set()
    };
  }),
  WebSocket: jest.fn().mockImplementation(() => ({
    on: jest.fn(),
    send: jest.fn(),
    close: jest.fn(),
    readyState: 1
  }))
}));

// Global test timeout
jest.setTimeout(30000);

// Mock timers to prevent timeout issues with setInterval/setTimeout
// Use real timers by default but allow tests to use fake timers when needed
jest.useRealTimers();

// Track active OfflineSyncQueue instances for cleanup
global.activeQueues = new Set();

// Global test utilities
global.testUtils = {
  // Helper to create mock user
  createMockUser: (overrides = {}) => ({
    id: 'user-123',
    email: 'test@example.com',
    display_name: 'Test User',
    is_active: true,
    created_at: new Date(),
    ...overrides
  }),
  
  // Helper to create mock team
  createMockTeam: (overrides = {}) => ({
    id: 'team-123',
    name: 'Test Team',
    slug: 'test-team',
    created_by: 'user-123',
    billing_plan: 'starter',
    settings: {
      session_sharing_default: 'private',
      ai_provider_sharing: true,
      knowledge_base_enabled: true,
      real_time_collaboration: true
    },
    created_at: new Date(),
    ...overrides
  }),
  
  // Helper to create mock team member
  createMockTeamMember: (overrides = {}) => ({
    id: 'member-123',
    team_id: 'team-123',
    user_id: 'user-123',
    role: 'member',
    permissions: [
      { resource: 'sessions', actions: ['read', 'write'] },
      { resource: 'team', actions: ['read'] }
    ],
    joined_at: new Date(),
    last_active: new Date(),
    ...overrides
  }),
  
  // Helper to create mock invitation
  createMockInvitation: (overrides = {}) => ({
    id: 'invitation-123',
    team_id: 'team-123',
    email: 'invite@example.com',
    role: 'member',
    invited_by: 'user-123',
    token: 'invitation-token-123',
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    created_at: new Date(),
    ...overrides
  }),
  
  // Helper to create mock database client
  createMockDatabaseClient: () => ({
    query: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    transaction: jest.fn(),
    close: jest.fn()
  }),
  
  // Helper to wait for async operations
  wait: (ms = 0) => new Promise(resolve => setTimeout(resolve, ms)),
  
  // Helper to assert error thrown
  expectErrorThrown: async (fn, expectedMessage) => {
    try {
      await fn();
      throw new Error('Expected function to throw an error');
    } catch (error) {
      expect(error.message).toContain(expectedMessage);
    }
  },
  
  // Helper to create mock IPC event
  createMockIpcEvent: () => ({
    sender: {
      send: jest.fn(),
      webContents: {
        send: jest.fn()
      }
    }
  }),
  
  // Helper for performance testing
  measurePerformance: async (fn, expectedMaxTime = 1000) => {
    const start = Date.now();
    const result = await fn();
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(expectedMaxTime);
    return { result, duration };
  }
};

// Global test constants
global.testConstants = {
  VALID_TEAM_ID: 'team-123',
  VALID_USER_ID: 'user-123', 
  VALID_EMAIL: 'test@example.com',
  INVALID_ID: 'invalid-id',
  ROLES: {
    ADMIN: 'admin',
    MEMBER: 'member', 
    VIEWER: 'viewer'
  },
  PERMISSIONS: {
    RESOURCES: ['sessions', 'knowledge', 'providers', 'team', 'billing'],
    ACTIONS: ['read', 'write', 'delete', 'share', 'admin']
  }
};

// Console suppression for cleaner test output
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;

beforeEach(() => {
  // Reset all mocks before each test
  jest.clearAllMocks();
  
  // Suppress console output unless explicitly testing it
  console.error = jest.fn();
  console.warn = jest.fn();
});

afterEach(async () => {
  // Clean up any active OfflineSyncQueue instances
  if (global.activeQueues && global.activeQueues.size > 0) {
    const cleanupPromises = Array.from(global.activeQueues).map(async (queue) => {
      try {
        await queue.cleanup();
      } catch {
        // Silently handle cleanup errors in tests
      }
    });
    await Promise.all(cleanupPromises);
    global.activeQueues.clear();
  }
  
  // Clear any remaining timers
  jest.clearAllTimers();
  
  // Restore console methods
  console.error = originalConsoleError;
  console.warn = originalConsoleWarn;
});

// Clean up after all tests
afterAll(async () => {
  // Close any open handles
  if (global.mockDatabase) {
    global.mockDatabase.close();
  }
  
  // Wait for any pending operations
  await new Promise(resolve => setTimeout(resolve, 100));
});