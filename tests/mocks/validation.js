/**
 * Mock @mindstream/validation package for tests
 * Provides basic validation schemas without requiring built package
 */

const mockSchemas = {
  // User validation schemas
  userSchema: {
    parse: jest.fn((data) => data),
    safeParse: jest.fn((data) => ({ success: true, data })),
    optional: jest.fn(() => mockSchemas.userSchema)
  },
  
  // Team validation schemas
  teamSchema: {
    parse: jest.fn((data) => data),
    safeParse: jest.fn((data) => ({ success: true, data })),
    optional: jest.fn(() => mockSchemas.teamSchema)
  },
  
  // Session validation schemas
  sessionSchema: {
    parse: jest.fn((data) => data),
    safeParse: jest.fn((data) => ({ success: true, data })),
    optional: jest.fn(() => mockSchemas.sessionSchema)
  },
  
  // IPC validation schemas
  ipcRequestSchema: {
    parse: jest.fn((data) => data),
    safeParse: jest.fn((data) => ({ success: true, data })),
    optional: jest.fn(() => mockSchemas.ipcRequestSchema)
  },
  
  ipcResponseSchema: {
    parse: jest.fn((data) => data),
    safeParse: jest.fn((data) => ({ success: true, data })),
    optional: jest.fn(() => mockSchemas.ipcResponseSchema)
  },
  
  // Database validation schemas
  databaseConfigSchema: {
    parse: jest.fn((data) => data),
    safeParse: jest.fn((data) => ({ success: true, data })),
    optional: jest.fn(() => mockSchemas.databaseConfigSchema)
  }
};

// Create a generic schema factory
const createMockSchema = () => ({
  parse: jest.fn((data) => data),
  safeParse: jest.fn((data) => ({ success: true, data })),
  optional: jest.fn(() => createMockSchema()),
  nullable: jest.fn(() => createMockSchema()),
  array: jest.fn(() => createMockSchema()),
  object: jest.fn(() => createMockSchema()),
  string: jest.fn(() => createMockSchema()),
  number: jest.fn(() => createMockSchema()),
  boolean: jest.fn(() => createMockSchema()),
  date: jest.fn(() => createMockSchema()),
  uuid: jest.fn(() => createMockSchema()),
  email: jest.fn(() => createMockSchema()),
  refine: jest.fn(() => createMockSchema()),
  transform: jest.fn(() => createMockSchema())
});

module.exports = {
  // Export individual schemas
  ...mockSchemas,
  
  // Export schema factory
  createSchema: createMockSchema,
  
  // Export validation utilities
  validateData: jest.fn((schema, data) => ({ success: true, data })),
  validateRequest: jest.fn((data) => ({ success: true, data })),
  validateResponse: jest.fn((data) => ({ success: true, data })),
  
  // Export common validation functions
  isValidUUID: jest.fn(() => true),
  isValidEmail: jest.fn(() => true),
  sanitizeInput: jest.fn((input) => input),
  
  // Default export
  default: mockSchemas
};