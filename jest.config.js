/**
 * Jest Configuration for MindStream Glass
 * Comprehensive test configuration for Electron app with team management tests
 */

module.exports = {
  // Test environment setup
  testEnvironment: 'node',
  
  // Test file patterns
  testMatch: [
    '**/__tests__/**/*.{js,ts}',
    '**/tests/integration/**/*.test.{js,ts}',
    '**/tests/e2e/**/*.test.{js,ts}',
    '**/?(*.)+(spec|test).{js,ts}'
  ],
  
  // Files to ignore during testing
  testPathIgnorePatterns: [
    '/node_modules/',
    '/dist/',
    '/build/',
    '/public/build/',
    '/mindstream_web/node_modules/',
    '/mindstream_web/out/',
    '/mindstream_web/.next/'
  ],
  
  // Module directories
  moduleDirectories: [
    'node_modules',
    'src'
  ],
  
  // Setup files
  setupFilesAfterEnv: [
    '<rootDir>/tests/setup.js'
  ],
  
  // Module name mapping for better imports
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    '^@features/(.*)$': '<rootDir>/src/features/$1',
    '^@ui/(.*)$': '<rootDir>/src/ui/$1',
    '^@bridge/(.*)$': '<rootDir>/src/bridge/$1',
    '^@tests/(.*)$': '<rootDir>/tests/$1',
    '^@mindstream/types$': '<rootDir>/packages/types/src/index',
    '^@mindstream/types/(.*)$': '<rootDir>/packages/types/src/$1',
    '^@mindstream/validation$': '<rootDir>/packages/validation/src/index',
    '^@mindstream/validation/(.*)$': '<rootDir>/packages/validation/src/$1',
    '^@mindstream/ipc$': '<rootDir>/packages/ipc/src/index',
    '^@mindstream/ipc/(.*)$': '<rootDir>/packages/ipc/src/$1',
    '^@mindstream/database$': '<rootDir>/packages/database/src/index',
    '^@mindstream/database/(.*)$': '<rootDir>/packages/database/src/$1'
  },
  
  // Coverage configuration
  collectCoverage: true,
  coverageDirectory: 'coverage',
  coverageReporters: [
    'text',
    'text-summary', 
    'html',
    'lcov',
    'json'
  ],
  
  // Coverage collection patterns
  collectCoverageFrom: [
    'src/**/*.{js,ts}',
    'packages/**/src/**/*.{js,ts}',
    '!src/index.js',
    '!src/preload.js',
    '!src/ui/assets/**',
    '!src/**/__tests__/**',
    '!src/**/*.test.{js,ts}',
    '!src/**/*.spec.{js,ts}',
    '!packages/**/*.test.{js,ts}',
    '!packages/**/*.spec.{js,ts}',
    '!packages/**/dist/**'
  ],
  
  // Coverage thresholds
  coverageThreshold: {
    global: {
      branches: 80,
      functions: 80,
      lines: 80,
      statements: 80
    },
    // Higher thresholds for critical team management components
    'src/features/team/**/*.js': {
      branches: 90,
      functions: 90,
      lines: 90,
      statements: 90
    },
    'src/bridge/teamBridge.js': {
      branches: 85,
      functions: 85,
      lines: 85,
      statements: 85
    }
  },
  
  // Test timeout (30 seconds for integration tests)
  testTimeout: 30000,
  
  // Globals available in tests
  globals: {
    'NODE_ENV': 'test',
    'ts-jest': {
      useESM: false,
      tsconfig: {
        module: 'commonjs',
        target: 'es2022',
        moduleResolution: 'node'
      }
    }
  },
  
  // Transform configuration
  transform: {
    '^.+\\.js$': 'babel-jest',
    '^.+\\.ts$': 'ts-jest'
  },
  
  // ts-jest configuration
  preset: 'ts-jest/presets/js-with-babel',
  
  // Type checking configuration
  extensionsToTreatAsEsm: ['.ts'],
  
  // Ignore transformation for specific patterns
  transformIgnorePatterns: [
    'node_modules/(?!(.*\\.mjs$))'
  ],
  
  // Clear mocks between tests
  clearMocks: true,
  
  // Reset modules between tests
  resetModules: true,
  
  // Verbose output for detailed test results
  verbose: true,
  
  // Fail fast on first test failure (can be disabled for CI)
  bail: false,
  
  // Force exit after tests complete
  forceExit: true,
  
  // Detect open handles that prevent Jest from exiting
  detectOpenHandles: true,
  
  // Max worker processes for parallel test execution
  maxWorkers: '50%',
  
  // Test suites organization
  projects: [
    {
      displayName: 'Unit Tests',
      testMatch: ['**/__tests__/unit/**/*.test.js', '**/*.unit.test.js']
    },
    {
      displayName: 'Integration Tests', 
      testMatch: [
        '**/__tests__/integration/**/*.test.js', 
        '**/tests/integration/**/*.test.js',
        '**/*.integration.test.js'
      ]
    },
    {
      displayName: 'E2E Tests',
      testMatch: [
        '**/__tests__/e2e/**/*.test.js',
        '**/tests/e2e/**/*.test.js', 
        '**/*.e2e.test.js'
      ]
    }
  ]
};