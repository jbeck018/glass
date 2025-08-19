/**
 * Mock @electric-sql/pglite package for tests
 */

// Mock PGLite database instance
class MockPGLite {
  constructor(options = {}) {
    this.options = options;
    this.isReady = true;
    this.closed = false;
  }

  async query(sql, _params = []) {
    // Mock query response based on SQL
    if (sql.toLowerCase().includes('select')) {
      return {
        rows: [],
        rowCount: 0,
        fields: []
      };
    } else if (sql.toLowerCase().includes('insert')) {
      return {
        rows: [{ id: 'mock-id-123' }],
        rowCount: 1,
        fields: []
      };
    } else if (sql.toLowerCase().includes('update')) {
      return {
        rows: [],
        rowCount: 1,
        fields: []
      };
    } else if (sql.toLowerCase().includes('delete')) {
      return {
        rows: [],
        rowCount: 1,
        fields: []
      };
    }
    
    return {
      rows: [],
      rowCount: 0,
      fields: []
    };
  }

  async exec(_sql) {
    // Mock execution for DDL statements
    return {
      rows: [],
      rowCount: 0,
      fields: []
    };
  }

  async transaction(fn) {
    // Mock transaction - just execute the function
    return await fn(this);
  }

  async close() {
    this.closed = true;
    return Promise.resolve();
  }

  // SQL template literal support
  sql(strings, ...values) {
    const query = strings.reduce((acc, str, i) => {
      return acc + str + (values[i] || '');
    }, '');
    
    return this.query(query);
  }
}

// Mock PGLite types and options
const mockTypes = {
  UUID: 'uuid',
  TEXT: 'text',
  INTEGER: 'integer',
  BOOLEAN: 'boolean',
  TIMESTAMP: 'timestamp',
  JSON: 'json'
};

const mockOptions = {
  MEMORY: ':memory:',
  OPFS: 'opfs',
  IDB: 'idb'
};

module.exports = {
  PGlite: MockPGLite,
  types: mockTypes,
  options: mockOptions,
  
  // Default export as class
  default: MockPGLite
};