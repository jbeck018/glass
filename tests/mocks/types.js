/**
 * Mock @mindstream/types package for tests
 */

// Mock user types
const mockUserTypes = {
  User: {
    id: 'string',
    email: 'string',
    display_name: 'string',
    is_active: 'boolean',
    created_at: 'Date'
  },
  
  UserRole: 'admin' | 'member' | 'viewer',
  
  CreateUserData: {
    email: 'string',
    display_name: 'string',
    password: 'string'
  }
};

// Mock team types
const mockTeamTypes = {
  Team: {
    id: 'string',
    name: 'string',
    slug: 'string',
    created_by: 'string',
    billing_plan: 'string',
    settings: 'object',
    created_at: 'Date'
  },
  
  TeamMember: {
    id: 'string',
    team_id: 'string',
    user_id: 'string',
    role: 'string',
    permissions: 'array',
    joined_at: 'Date'
  },
  
  TeamSettings: {
    session_sharing_default: 'string',
    ai_provider_sharing: 'boolean',
    knowledge_base_enabled: 'boolean',
    real_time_collaboration: 'boolean'
  }
};

// Mock session types
const mockSessionTypes = {
  Session: {
    id: 'string',
    user_id: 'string',
    team_id: 'string',
    title: 'string',
    created_at: 'Date',
    updated_at: 'Date'
  },
  
  SessionStatus: 'active' | 'paused' | 'completed',
  
  CreateSessionData: {
    title: 'string',
    team_id: 'string'
  }
};

// Mock database types
const mockDatabaseTypes = {
  DatabaseConfig: {
    type: 'string',
    connection: 'object',
    migrations: 'array'
  },
  
  DatabaseConnection: {
    host: 'string',
    port: 'number',
    database: 'string',
    username: 'string',
    password: 'string'
  }
};

// Mock IPC types
const mockIPCTypes = {
  IPCChannel: 'string',
  IPCRequest: {
    channel: 'string',
    data: 'any',
    requestId: 'string'
  },
  IPCResponse: {
    requestId: 'string',
    success: 'boolean',
    data: 'any',
    error: 'string'
  }
};

module.exports = {
  // User types
  ...mockUserTypes,
  
  // Team types
  ...mockTeamTypes,
  
  // Session types
  ...mockSessionTypes,
  
  // Database types
  ...mockDatabaseTypes,
  
  // IPC types
  ...mockIPCTypes,
  
  // Type utilities
  createMockUser: (overrides = {}) => ({
    id: 'user-123',
    email: 'test@example.com',
    display_name: 'Test User',
    is_active: true,
    created_at: new Date(),
    ...overrides
  }),
  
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
  
  createMockSession: (overrides = {}) => ({
    id: 'session-123',
    user_id: 'user-123',
    team_id: 'team-123',
    title: 'Test Session',
    created_at: new Date(),
    updated_at: new Date(),
    ...overrides
  }),
  
  // Default export
  default: {
    user: mockUserTypes,
    team: mockTeamTypes,
    session: mockSessionTypes,
    database: mockDatabaseTypes,
    ipc: mockIPCTypes
  }
};