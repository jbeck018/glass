/**
 * Mock @mindstream/database package for tests
 */

// Mock database client
const mockDatabaseClient = {
  query: jest.fn(),
  insert: jest.fn(),
  update: jest.fn(),
  delete: jest.fn(),
  transaction: jest.fn((fn) => fn(mockDatabaseClient)),
  close: jest.fn(),
  migrate: jest.fn(),
  raw: jest.fn()
};

// Mock PGLite database
const mockPGLiteDatabase = {
  query: jest.fn(() => Promise.resolve({ rows: [], rowCount: 0 })),
  exec: jest.fn(() => Promise.resolve()),
  transaction: jest.fn(async (fn) => fn(mockPGLiteDatabase)),
  close: jest.fn(() => Promise.resolve()),
  migrate: jest.fn(() => Promise.resolve()),
  sql: jest.fn(() => ({ rows: [], rowCount: 0 }))
};

// Mock database manager
const mockDatabaseManager = {
  getClient: jest.fn(() => mockDatabaseClient),
  getPGLiteClient: jest.fn(() => mockPGLiteDatabase),
  migrate: jest.fn(() => Promise.resolve()),
  close: jest.fn(() => Promise.resolve()),
  isConnected: jest.fn(() => true)
};

// Mock schema definitions
const mockSchemas = {
  users: {
    id: 'uuid',
    email: 'text',
    display_name: 'text',
    created_at: 'timestamp'
  },
  teams: {
    id: 'uuid', 
    name: 'text',
    slug: 'text',
    created_by: 'uuid',
    created_at: 'timestamp'
  },
  sessions: {
    id: 'uuid',
    user_id: 'uuid',
    team_id: 'uuid',
    title: 'text',
    created_at: 'timestamp'
  }
};

// Mock repository factory
const mockRepositoryFactory = {
  createUserRepository: jest.fn(() => ({
    findById: jest.fn(),
    findByEmail: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn()
  })),
  
  createTeamRepository: jest.fn(() => ({
    findById: jest.fn(),
    findBySlug: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    getMembers: jest.fn(),
    addMember: jest.fn(),
    removeMember: jest.fn()
  })),
  
  createSessionRepository: jest.fn(() => ({
    findById: jest.fn(),
    findByUser: jest.fn(),
    findByTeam: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn()
  }))
};

module.exports = {
  // Database clients
  DatabaseClient: jest.fn(() => mockDatabaseClient),
  PGLiteClient: jest.fn(() => mockPGLiteDatabase),
  DatabaseManager: jest.fn(() => mockDatabaseManager),
  
  // Schemas
  schemas: mockSchemas,
  
  // Repository factory
  RepositoryFactory: mockRepositoryFactory,
  
  // Utilities
  createConnection: jest.fn(() => Promise.resolve(mockDatabaseClient)),
  createPGLiteConnection: jest.fn(() => Promise.resolve(mockPGLiteDatabase)),
  migrate: jest.fn(() => Promise.resolve()),
  
  // Default export
  default: {
    client: mockDatabaseClient,
    manager: mockDatabaseManager,
    schemas: mockSchemas
  }
};