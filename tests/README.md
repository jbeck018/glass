# MindStream Glass Test Suite

This directory contains comprehensive tests for the MindStream Glass database layer, including **real-world integration tests** that validate actual functionality without mocks.

## Test Structure

```
tests/
├── setup.ts                                    # Global test setup and configuration
├── fixtures/
│   └── database-setup.ts                      # Real database test fixtures and utilities
├── scripts/
│   └── run-real-world-tests.js               # Test runner for real-world integration tests
├── integration/                               # REAL-WORLD INTEGRATION TESTS (NO MOCKS)
│   ├── database-real-world.test.ts           # SQLite operations with real data
│   ├── supabase-real-world.test.ts           # Supabase integration with real connections
│   ├── auth-real-world.test.ts               # Authentication flows with real services
│   ├── repository-real-world.test.ts         # Repository pattern with real databases
│   ├── migration-real-world.test.ts          # Database migrations with real data
│   ├── team-collaboration-real-world.test.ts # Team features with real collaboration
│   ├── auth.test.ts                          # Legacy auth tests (partially mocked)
│   ├── database.test.ts                      # Legacy database tests (partially mocked)
│   ├── ipc.test.ts                           # IPC communication tests
│   └── team.test.ts                          # Legacy team tests
├── __tests__/
│   ├── integration/
│   │   └── teamWorkflows.test.ts             # End-to-end workflow tests
│   └── performance/
│       └── teamPerformance.test.ts           # Performance and benchmark tests
├── e2e/                                      # End-to-end tests
├── helpers/
│   └── teamTestHelpers.js                    # Reusable test utilities and helpers
└── mocks/                                    # Mock implementations (for legacy tests)
    ├── database.js
    ├── supabase.js
    └── electron.js
```

## 🚀 Running Tests

### Real-World Integration Tests (Recommended)

**These tests validate actual functionality with real databases and services - NO MOCKS!**

```bash
# Run all real-world integration tests
node tests/scripts/run-real-world-tests.js

# Run specific test categories
node tests/scripts/run-real-world-tests.js --database     # SQLite operations
node tests/scripts/run-real-world-tests.js --supabase    # Supabase integration  
node tests/scripts/run-real-world-tests.js --auth        # Authentication flows
node tests/scripts/run-real-world-tests.js --repository  # Repository pattern
node tests/scripts/run-real-world-tests.js --migration   # Database migrations
node tests/scripts/run-real-world-tests.js --team        # Team collaboration

# Advanced options
node tests/scripts/run-real-world-tests.js --verbose --report
node tests/scripts/run-real-world-tests.js --continue-on-error
```

### Legacy Test Suite

```bash
# All legacy tests
npm test

# Test Categories
npm run test:unit          # Unit tests only
npm run test:integration   # Legacy integration tests  
npm run test:performance   # Performance tests only
npm run test:team          # Team management tests only
npm run test:e2e           # End-to-end tests only
npm run test:security      # Security tests only
```

### Development
```bash
# Watch mode for development
npm run test:watch

# Coverage report
npm run test:coverage

# CI mode (for automated testing)
npm run test:ci
```

## 🎯 Real-World Integration Tests

### Test Philosophy: NO MOCKS, REAL FUNCTIONALITY

The real-world integration tests follow a "**No Mocks, Real Functionality**" approach to ensure features genuinely work in production-like scenarios:

- ✅ **Real Database Operations**: Tests use actual SQLite and Supabase connections
- ✅ **Real Data Persistence**: Validates data is actually stored and retrieved correctly  
- ✅ **Real Error Scenarios**: Tests network failures, corruption, and edge cases
- ✅ **Real Performance**: Measures actual performance under realistic loads
- ✅ **Real Integration**: Tests services working together, not in isolation

### Test Categories

#### 1. Database Integration (`database-real-world.test.ts`)
- Large dataset performance (1000+ users, 5000+ sessions)
- Concurrent operations and transaction safety
- Database corruption detection and recovery
- Edge cases and data variations
- Foreign key constraint enforcement

#### 2. Supabase Integration (`supabase-real-world.test.ts`)
- Real-time subscriptions with actual WebSocket connections
- Row Level Security (RLS) policy validation
- File storage operations (upload/download/signed URLs)
- Bulk operations performance testing
- Authentication flows with real Supabase auth

#### 3. Authentication (`auth-real-world.test.ts`)
- Firebase and Supabase authentication integration
- Multi-provider authentication switching
- Session persistence and token refresh
- Real encryption/decryption operations
- Authentication error recovery scenarios

#### 4. Repository Pattern (`repository-real-world.test.ts`)
- CRUD operations with complex real-world data
- Pagination and filtering with large datasets
- User-context operations and data isolation
- Transaction handling and rollback scenarios
- Performance under realistic loads

#### 5. Database Migrations (`migration-real-world.test.ts`)
- Schema creation and evolution over time
- Data migration between schema versions
- Migration rollback and recovery scenarios
- Large dataset migration performance
- Cross-database compatibility validation

#### 6. Team Collaboration (`team-collaboration-real-world.test.ts`)
- Team creation and management operations
- User invitation and role-based permissions
- Real-time collaboration with WebSocket connections
- Session sharing and team-based content management
- Data isolation between teams

### Environment Setup

For **Supabase tests**:
```bash
export SUPABASE_URL="https://your-project.supabase.co"
export SUPABASE_ANON_KEY="your-anon-key"
export SUPABASE_SERVICE_ROLE_KEY="your-service-role-key"  # Optional
```

For **Firebase tests** (optional):
```bash
export FIREBASE_API_KEY="your-api-key"
export FIREBASE_PROJECT_ID="your-project-id"
export GOOGLE_APPLICATION_CREDENTIALS="/path/to/service-account.json"
```

### What These Tests Validate

- **Data Persistence**: Ensures data is actually written to and read from databases
- **Performance**: Tests with 1000+ users, 5000+ sessions under realistic loads
- **Error Scenarios**: Network failures, database corruption, authentication failures
- **Integration**: Services working together, cross-database synchronization
- **Security**: Data isolation, permissions, sensitive data encryption

## Legacy Test Coverage

The legacy test suite provides coverage for:

### Core Components
- **TeamService**: All business logic methods with edge cases
- **TeamRepository**: Database operations and data access patterns
- **TeamBridge**: IPC communication between renderer and main processes

### Test Types
- **Unit Tests**: Individual component behavior and logic
- **Integration Tests**: Component interactions and workflows
- **Performance Tests**: Speed, memory usage, and scalability
- **Security Tests**: Authentication, authorization, and data isolation

### Coverage Areas
- ✅ Team creation and management
- ✅ Member invitation and role management
- ✅ Permission system validation
- ✅ Database operations and queries
- ✅ IPC communication patterns
- ✅ Error handling and recovery
- ✅ Performance optimization
- ✅ Multi-tenant data isolation
- ✅ Caching mechanisms
- ✅ Concurrent operation handling

## Test Configuration

### Jest Configuration
- Environment: Node.js
- Setup: `tests/setup.js`
- Coverage thresholds: 80% for most code, 90% for team management
- Timeout: 30 seconds for integration tests

### Mock Strategy
- Electron modules mocked for testing environment
- Database operations use mock clients
- WebSocket connections simulated
- Firebase/Firestore operations stubbed
- Keychain/credential storage mocked

## Test Helpers

### Utilities (`teamTestHelpers.js`)
- **Mock Services**: Pre-configured mock implementations
- **Test Data Generators**: Realistic test data creation
- **Assertion Helpers**: Validation utilities for common patterns
- **Performance Helpers**: Timing and benchmark utilities
- **Security Helpers**: Multi-tenant and permission testing

### Global Utilities (`setup.js`)
- **Mock Factories**: Consistent mock object creation
- **Test Constants**: Shared test values and configurations
- **Performance Measurement**: Built-in timing capabilities
- **Error Testing**: Utilities for exception testing

## Writing New Tests

### Unit Tests
```javascript
const { mockServices, testDataGenerators } = require('../../../tests/helpers/teamTestHelpers');

describe('YourComponent', () => {
  let yourService;
  let mockDependency;

  beforeEach(() => {
    mockDependency = mockServices.createMockDependency();
    yourService = new YourService(mockDependency);
  });

  it('should handle valid input', async () => {
    const testData = testDataGenerators.validInput();
    const result = await yourService.method(testData);
    expect(result).toBeDefined();
  });
});
```

### Integration Tests
```javascript
describe('Integration Workflow', () => {
  it('should complete end-to-end workflow', async () => {
    const { result, duration } = await performanceHelpers.measureOperation(
      async () => {
        // Execute workflow steps
        return workflowResult;
      },
      1000 // Max execution time
    );
    
    expect(result).toBeDefined();
    expect(duration).toBeLessThan(1000);
  });
});
```

### Performance Tests
```javascript
describe('Performance Requirements', () => {
  it('should meet performance targets', async () => {
    const { avgTimePerOperation } = await performanceHelpers.measureBulkOperation(
      (i) => service.operation(i),
      100, // Operation count
      50   // Max time per operation
    );
    
    expect(avgTimePerOperation).toBeLessThan(50);
  });
});
```

## Best Practices

### Test Organization
- Group related tests in describe blocks
- Use descriptive test names that explain the scenario
- Follow Arrange-Act-Assert pattern
- Clean up resources in afterEach/afterAll

### Mock Usage
- Use realistic mock data that matches production patterns
- Mock external dependencies but test internal logic
- Prefer dependency injection for easier testing
- Reset mocks between tests

### Performance Testing
- Set realistic performance targets based on user expectations
- Test both average case and edge cases
- Monitor memory usage for long-running operations
- Test concurrent operation handling

### Security Testing
- Verify proper authentication and authorization
- Test multi-tenant data isolation
- Validate input sanitization
- Check permission enforcement

## Troubleshooting

### Common Issues
1. **Tests timing out**: Increase timeout or optimize async operations
2. **Mock not working**: Ensure mocks are reset between tests
3. **Coverage not reaching threshold**: Add tests for uncovered branches
4. **Flaky tests**: Remove dependencies on timing or random values

### Debug Mode
```bash
# Run specific test file
npx jest src/features/team/__tests__/unit/teamService.test.js

# Run with verbose output
npx jest --verbose

# Run single test
npx jest --testNamePattern="should create team successfully"
```

## Contributing

When adding new features to the team management system:

1. Write tests first (TDD approach)
2. Ensure new tests follow existing patterns
3. Update test helpers for reusable functionality
4. Verify coverage meets project thresholds
5. Add performance tests for critical operations
6. Update this documentation for significant changes

## Performance Targets

- Team creation: < 200ms
- Member list retrieval: < 100ms  
- Permission checks: < 10ms
- Team search: < 120ms
- Database queries: < 150ms
- IPC operations: < 50ms

## Security Requirements

- All operations require valid authentication
- Multi-tenant data isolation enforced
- Permission system prevents unauthorized access
- Input validation prevents injection attacks
- Sensitive data properly encrypted in transit and at rest