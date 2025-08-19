/**
 * Enhanced Mock @supabase/supabase-js package for tests
 * 
 * Provides realistic mock implementations for comprehensive testing
 * without requiring actual Supabase credentials.
 */

const { jest } = require('@jest/globals');
const { randomUUID } = require('crypto');

// In-memory storage for mock data
const mockStorage = new Map();
const mockUsers = new Map();
const mockSessions = new Map();
const mockFiles = new Map();

// Mock Supabase auth with realistic behavior
const mockAuth = {
  signInWithPassword: jest.fn(({ email, password }) => {
    if (email === 'test@example.com' && password === 'password123') {
      const user = {
        id: 'user-123',
        email: email,
        email_confirmed_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        app_metadata: {},
        user_metadata: {}
      };
      const session = {
        access_token: 'mock-access-token',
        refresh_token: 'mock-refresh-token',
        expires_in: 3600,
        token_type: 'bearer',
        user: user
      };
      mockUsers.set(user.id, user);
      mockSessions.set('current', session);
      return Promise.resolve({
        data: { user, session },
        error: null
      });
    }
    return Promise.resolve({
      data: { user: null, session: null },
      error: { message: 'Invalid credentials' }
    });
  }),
  
  signUp: jest.fn(({ email, password, options = {} }) => {
    const userId = randomUUID();
    const user = {
      id: userId,
      email: email,
      email_confirmed_at: options.emailConfirm === false ? null : new Date().toISOString(),
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      app_metadata: {},
      user_metadata: options.data || {}
    };
    mockUsers.set(userId, user);
    
    return Promise.resolve({
      data: { user, session: null },
      error: null
    });
  }),
  
  signOut: jest.fn(() => {
    mockSessions.delete('current');
    return Promise.resolve({
      error: null
    });
  }),
  
  getUser: jest.fn(() => {
    const session = mockSessions.get('current');
    return Promise.resolve({
      data: { user: session?.user || null },
      error: null
    });
  }),
  
  getSession: jest.fn(() => {
    const session = mockSessions.get('current');
    return Promise.resolve({
      data: { session: session || null },
      error: null
    });
  }),
  
  onAuthStateChange: jest.fn((callback) => {
    // Simulate immediate auth state
    setTimeout(() => {
      const session = mockSessions.get('current');
      if (callback) {
        callback('SIGNED_IN', session || null);
      }
    }, 0);
    
    return {
      data: {
        subscription: {
          unsubscribe: jest.fn()
        }
      }
    };
  }),

  // Admin methods for testing
  admin: {
    createUser: jest.fn(({ email, password, email_confirm = true }) => {
      const userId = randomUUID();
      const user = {
        id: userId,
        email: email,
        email_confirmed_at: email_confirm ? new Date().toISOString() : null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        app_metadata: {},
        user_metadata: {}
      };
      mockUsers.set(userId, user);
      
      return Promise.resolve({
        data: { user },
        error: null
      });
    }),

    deleteUser: jest.fn((userId) => {
      const deleted = mockUsers.delete(userId);
      return Promise.resolve({
        data: deleted ? { user: { id: userId } } : null,
        error: deleted ? null : { message: 'User not found' }
      });
    }),

    getUserById: jest.fn((userId) => {
      const user = mockUsers.get(userId);
      return Promise.resolve({
        data: user ? { user } : { user: null },
        error: user ? null : { message: 'User not found' }
      });
    })
  }
};

// Mock Supabase database operations with realistic behavior
const mockFrom = (tableName) => {
  // Get or create table storage
  if (!mockStorage.has(tableName)) {
    mockStorage.set(tableName, new Map());
  }
  const tableData = mockStorage.get(tableName);

  const createQueryBuilder = (initialData = Array.from(tableData.values())) => {
    let currentData = initialData;
    
    const queryBuilder = {
      select: jest.fn((columns = '*') => {
        const builder = createQueryBuilder(currentData);
        builder._select = columns;
        return builder;
      }),
      
      insert: jest.fn((data) => {
        const records = Array.isArray(data) ? data : [data];
        const insertedRecords = records.map(record => {
          const id = record.id || randomUUID();
          const newRecord = { ...record, id, created_at: new Date().toISOString() };
          tableData.set(id, newRecord);
          return newRecord;
        });
        
        return {
          select: jest.fn(() => Promise.resolve({
            data: insertedRecords,
            error: null
          })),
          single: jest.fn(() => Promise.resolve({
            data: insertedRecords[0] || null,
            error: null
          }))
        };
      }),
      
      update: jest.fn((updateData) => {
        return {
          eq: jest.fn((column, value) => {
            const updatedRecords = [];
            for (const [id, record] of tableData.entries()) {
              if (record[column] === value) {
                const updatedRecord = { ...record, ...updateData, updated_at: new Date().toISOString() };
                tableData.set(id, updatedRecord);
                updatedRecords.push(updatedRecord);
              }
            }
            
            return {
              select: jest.fn(() => Promise.resolve({
                data: updatedRecords,
                error: null
              })),
              single: jest.fn(() => Promise.resolve({
                data: updatedRecords[0] || null,
                error: null
              }))
            };
          }),
          
          in: jest.fn((column, values) => {
            const updatedRecords = [];
            for (const [id, record] of tableData.entries()) {
              if (values.includes(record[column])) {
                const updatedRecord = { ...record, ...updateData, updated_at: new Date().toISOString() };
                tableData.set(id, updatedRecord);
                updatedRecords.push(updatedRecord);
              }
            }
            
            return Promise.resolve({
              data: updatedRecords,
              error: null
            });
          })
        };
      }),
      
      delete: jest.fn(() => ({
        eq: jest.fn((column, value) => {
          const deletedRecords = [];
          for (const [id, record] of tableData.entries()) {
            if (record[column] === value) {
              deletedRecords.push(record);
              tableData.delete(id);
            }
          }
          
          return Promise.resolve({
            data: deletedRecords,
            error: null
          });
        }),
        
        in: jest.fn((column, values) => {
          const deletedRecords = [];
          for (const [id, record] of tableData.entries()) {
            if (values.includes(record[column])) {
              deletedRecords.push(record);
              tableData.delete(id);
            }
          }
          
          return Promise.resolve({
            data: deletedRecords,
            error: null
          });
        })
      })),
      
      eq: jest.fn((column, value) => {
        currentData = currentData.filter(record => record[column] === value);
        return createQueryBuilder(currentData);
      }),
      
      neq: jest.fn((column, value) => {
        currentData = currentData.filter(record => record[column] !== value);
        return createQueryBuilder(currentData);
      }),
      
      in: jest.fn((column, values) => {
        currentData = currentData.filter(record => values.includes(record[column]));
        return createQueryBuilder(currentData);
      }),
      
      order: jest.fn((column, options = {}) => {
        const ascending = options.ascending !== false;
        currentData = [...currentData].sort((a, b) => {
          if (ascending) {
            return a[column] > b[column] ? 1 : -1;
          } else {
            return a[column] < b[column] ? 1 : -1;
          }
        });
        return createQueryBuilder(currentData);
      }),
      
      limit: jest.fn((count) => {
        currentData = currentData.slice(0, count);
        return createQueryBuilder(currentData);
      }),
      
      range: jest.fn((from, to) => {
        currentData = currentData.slice(from, to + 1);
        return createQueryBuilder(currentData);
      }),
      
      single: jest.fn(() => Promise.resolve({
        data: currentData[0] || null,
        error: currentData.length > 1 ? { message: 'Multiple rows returned' } : null
      })),
      
      maybeSingle: jest.fn(() => Promise.resolve({
        data: currentData[0] || null,
        error: null
      })),
      
      // Default resolution for queries
      then: jest.fn((resolve) => {
        const result = {
          data: currentData,
          error: null,
          count: currentData.length
        };
        return Promise.resolve(result).then(resolve);
      })
    };
    
    return queryBuilder;
  };
  
  return createQueryBuilder();
};

// Enhanced mock storage operations
const mockStorage = {
  from: jest.fn((bucketName) => {
    if (!mockFiles.has(bucketName)) {
      mockFiles.set(bucketName, new Map());
    }
    const bucketFiles = mockFiles.get(bucketName);

    return {
      upload: jest.fn((path, file, options = {}) => {
        const fileData = {
          path: path,
          size: file.size || Buffer.byteLength(file),
          type: options.contentType || 'application/octet-stream',
          lastModified: new Date().toISOString(),
          data: file
        };
        bucketFiles.set(path, fileData);
        
        return Promise.resolve({
          data: { path: path },
          error: null
        });
      }),
      
      download: jest.fn((path) => {
        const file = bucketFiles.get(path);
        if (!file) {
          return Promise.resolve({
            data: null,
            error: { message: 'File not found' }
          });
        }
        
        const blob = new Blob([file.data], { type: file.type });
        blob.text = () => Promise.resolve(file.data.toString());
        
        return Promise.resolve({
          data: blob,
          error: null
        });
      }),
      
      remove: jest.fn((paths) => {
        const pathArray = Array.isArray(paths) ? paths : [paths];
        const removedFiles = [];
        
        pathArray.forEach(path => {
          if (bucketFiles.has(path)) {
            removedFiles.push({ name: path });
            bucketFiles.delete(path);
          }
        });
        
        return Promise.resolve({
          data: removedFiles,
          error: null
        });
      }),
      
      list: jest.fn((prefix = '', options = {}) => {
        const files = Array.from(bucketFiles.entries())
          .filter(([path]) => path.startsWith(prefix))
          .map(([path, fileData]) => ({
            name: path,
            id: randomUUID(),
            updated_at: fileData.lastModified,
            created_at: fileData.lastModified,
            last_accessed_at: fileData.lastModified,
            metadata: {
              size: fileData.size,
              mimetype: fileData.type
            }
          }));
        
        const limit = options.limit || files.length;
        const offset = options.offset || 0;
        
        return Promise.resolve({
          data: files.slice(offset, offset + limit),
          error: null
        });
      }),
      
      createSignedUrl: jest.fn((path, expiresIn) => {
        if (!bucketFiles.has(path)) {
          return Promise.resolve({
            data: null,
            error: { message: 'File not found' }
          });
        }
        
        const signedUrl = `https://mock-signed-url.supabase.co/${bucketName}/${path}?token=mock-token&expires=${Date.now() + expiresIn * 1000}`;
        
        return Promise.resolve({
          data: { signedUrl },
          error: null
        });
      }),
      
      getPublicUrl: jest.fn((path) => {
        return {
          data: {
            publicUrl: `https://mock-public-url.supabase.co/${bucketName}/${path}`
          }
        };
      })
    };
  }),
  
  listBuckets: jest.fn(() => {
    const buckets = Array.from(mockFiles.keys()).map(name => ({
      id: randomUUID(),
      name: name,
      owner: 'mock-owner',
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      public: false
    }));
    
    return Promise.resolve({
      data: buckets,
      error: null
    });
  }),
  
  createBucket: jest.fn((name, options = {}) => {
    if (!mockFiles.has(name)) {
      mockFiles.set(name, new Map());
      return Promise.resolve({
        data: { name },
        error: null
      });
    }
    
    return Promise.resolve({
      data: null,
      error: { message: 'Bucket already exists' }
    });
  }),
  
  deleteBucket: jest.fn((name) => {
    const deleted = mockFiles.delete(name);
    return Promise.resolve({
      data: deleted ? { message: 'Successfully deleted' } : null,
      error: deleted ? null : { message: 'Bucket not found' }
    });
  })
};

// Mock real-time channels
const mockChannels = new Map();

// Mock Supabase client with enhanced functionality
const mockSupabaseClient = {
  auth: mockAuth,
  from: mockFrom,
  storage: mockStorage,
  
  // Enhanced real-time subscriptions
  channel: jest.fn((channelName, options = {}) => {
    if (!mockChannels.has(channelName)) {
      const channel = {
        topic: channelName,
        subscribers: new Set(),
        
        on: jest.fn((type, filter, callback) => {
          const subscription = { type, filter, callback };
          channel.subscribers.add(subscription);
          
          return {
            subscribe: jest.fn((status) => {
              // Simulate successful subscription
              setTimeout(() => {
                if (typeof status === 'function') {
                  status('SUBSCRIBED');
                } else if (status && typeof status.next === 'function') {
                  status.next('SUBSCRIBED');
                }
              }, 0);
              
              return {
                unsubscribe: jest.fn(() => {
                  channel.subscribers.delete(subscription);
                })
              };
            })
          };
        }),
        
        unsubscribe: jest.fn(() => {
          mockChannels.delete(channelName);
          return Promise.resolve({ status: 'ok' });
        }),
        
        // Simulate triggering events for testing
        _trigger: (type, payload) => {
          channel.subscribers.forEach(sub => {
            if (sub.type === type || sub.type === '*') {
              if (sub.callback) {
                sub.callback(payload);
              }
            }
          });
        }
      };
      
      mockChannels.set(channelName, channel);
    }
    
    return mockChannels.get(channelName);
  }),
  
  // RPC calls with mock execution
  rpc: jest.fn((functionName, params = {}) => {
    // Mock some common RPC functions
    switch (functionName) {
      case 'get_user_teams':
        return Promise.resolve({
          data: [
            { id: 'team-1', name: 'Test Team 1', role: 'admin' },
            { id: 'team-2', name: 'Test Team 2', role: 'member' }
          ],
          error: null
        });
      
      case 'create_team_invitation':
        return Promise.resolve({
          data: { id: randomUUID(), token: 'invitation-token-123' },
          error: null
        });
      
      default:
        return Promise.resolve({
          data: null,
          error: null
        });
    }
  }),
  
  // Client configuration
  supabaseUrl: 'https://mock-project.supabase.co',
  supabaseKey: 'mock-anon-key',
  
  // Utility methods for testing
  _reset: () => {
    mockStorage.clear();
    mockUsers.clear();
    mockSessions.clear();
    mockFiles.clear();
    mockChannels.clear();
  },
  
  _seedData: (tableName, data) => {
    if (!mockStorage.has(tableName)) {
      mockStorage.set(tableName, new Map());
    }
    const table = mockStorage.get(tableName);
    
    if (Array.isArray(data)) {
      data.forEach(record => {
        const id = record.id || randomUUID();
        table.set(id, { ...record, id });
      });
    } else {
      const id = data.id || randomUUID();
      table.set(id, { ...data, id });
    }
  },
  
  _getTableData: (tableName) => {
    if (!mockStorage.has(tableName)) {
      return [];
    }
    return Array.from(mockStorage.get(tableName).values());
  }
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