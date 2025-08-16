/**
 * Mock @supabase/supabase-js package for tests
 */

// Mock Supabase auth
const mockAuth = {
  signIn: jest.fn(() => Promise.resolve({
    data: { user: null, session: null },
    error: null
  })),
  
  signUp: jest.fn(() => Promise.resolve({
    data: { user: null, session: null },
    error: null
  })),
  
  signOut: jest.fn(() => Promise.resolve({
    error: null
  })),
  
  getUser: jest.fn(() => Promise.resolve({
    data: { user: null },
    error: null
  })),
  
  getSession: jest.fn(() => Promise.resolve({
    data: { session: null },
    error: null
  })),
  
  onAuthStateChange: jest.fn((callback) => {
    // Return unsubscribe function
    return {
      data: {
        subscription: {
          unsubscribe: jest.fn()
        }
      }
    };
  })
};

// Mock Supabase database operations
const mockFrom = (table) => ({
  select: jest.fn(() => ({
    eq: jest.fn(() => ({
      single: jest.fn(() => Promise.resolve({
        data: null,
        error: null
      }))
    })),
    order: jest.fn(() => Promise.resolve({
      data: [],
      error: null
    })),
    limit: jest.fn(() => Promise.resolve({
      data: [],
      error: null
    }))
  })),
  
  insert: jest.fn(() => ({
    select: jest.fn(() => Promise.resolve({
      data: [{ id: 'mock-id-123' }],
      error: null
    }))
  })),
  
  update: jest.fn(() => ({
    eq: jest.fn(() => ({
      select: jest.fn(() => Promise.resolve({
        data: [{ id: 'mock-id-123' }],
        error: null
      }))
    }))
  })),
  
  delete: jest.fn(() => ({
    eq: jest.fn(() => Promise.resolve({
      data: [],
      error: null
    }))
  }))
});

// Mock Supabase client
const mockSupabaseClient = {
  auth: mockAuth,
  from: mockFrom,
  
  // Storage operations
  storage: {
    from: jest.fn(() => ({
      upload: jest.fn(() => Promise.resolve({
        data: { path: 'mock-path' },
        error: null
      })),
      download: jest.fn(() => Promise.resolve({
        data: new Blob(),
        error: null
      })),
      remove: jest.fn(() => Promise.resolve({
        data: [],
        error: null
      }))
    }))
  },
  
  // Real-time subscriptions
  channel: jest.fn(() => ({
    on: jest.fn(() => ({
      subscribe: jest.fn()
    })),
    unsubscribe: jest.fn()
  })),
  
  // RPC calls
  rpc: jest.fn(() => Promise.resolve({
    data: null,
    error: null
  }))
};

// Mock createClient function
const createClient = jest.fn(() => mockSupabaseClient);

module.exports = {
  createClient,
  
  // Export client for direct access in tests
  supabaseClient: mockSupabaseClient,
  
  // Auth helpers
  Auth: mockAuth,
  
  // Default export
  default: {
    createClient,
    client: mockSupabaseClient
  }
};