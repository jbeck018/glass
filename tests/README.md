# MindStream Glass Test Suite

This directory contains comprehensive tests for the MindStream Glass team management system.

## Test Structure

```
tests/
├── setup.js                          # Global test setup and configuration
├── helpers/
│   └── teamTestHelpers.js            # Reusable test utilities and helpers
├── __tests__/
│   ├── integration/
│   │   └── teamWorkflows.test.js     # End-to-end workflow tests
│   └── performance/
│       └── teamPerformance.test.js   # Performance and benchmark tests
└── src/
    ├── features/team/__tests__/
    │   └── unit/
    │       ├── teamService.test.js    # TeamService business logic tests
    │       └── teamRepository.test.js # TeamRepository data access tests
    └── bridge/__tests__/
        └── unit/
            └── teamBridge.test.js     # IPC bridge communication tests
```

## Running Tests

### All Tests
```bash
npm test
```

### Test Categories
```bash
# Unit tests only
npm run test:unit

# Integration tests only  
npm run test:integration

# Performance tests only
npm run test:performance

# Team management tests only
npm run test:team

# End-to-end tests only
npm run test:e2e

# Security tests only
npm run test:security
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

## Test Coverage

The test suite provides comprehensive coverage for:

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