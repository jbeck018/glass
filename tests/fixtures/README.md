# MindStream Glass Test Fixtures Documentation

Comprehensive test infrastructure for database testing, performance validation, edge case handling, and schema validation across SQLite, Supabase, and TrailBase databases.

## Overview

This test fixtures library provides a complete testing ecosystem for the MindStream Glass application, offering:

- **Advanced Database Test Infrastructure**: Multi-database support with isolation strategies
- **Realistic Production Data**: Business domain-specific test scenarios
- **Performance Testing**: Large dataset generation and stress testing
- **Edge Case Validation**: Boundary conditions, Unicode, security, and error scenarios
- **Migration Testing**: Schema validation and migration rollback testing
- **Test Isolation**: Multiple isolation strategies for reliable test execution

## Quick Start

### Basic Setup

```typescript
import { TestSuiteFactory } from './fixtures';

// Create a unit test environment
const { database, isolationManager, dataGenerator } = 
  await TestSuiteFactory.createUnitTestEnvironment();

// Initialize test context
const context = await isolationManager.initializeTestContext('my-test');

// Generate test data
const testData = await dataGenerator.generateRealisticUser();

// Clean up after test
await isolationManager.cleanupTestContext(context);
```

### Integration Testing

```typescript
import { TestSuiteFactory, BusinessDomains } from './fixtures';

// Create integration test environment
const { database, isolationManager, scenarioGenerator, migrationRunner } = 
  await TestSuiteFactory.createIntegrationTestEnvironment();

// Generate business scenario
const scenario = scenarioGenerator.generateBusinessScenario({
  domain: BusinessDomains.TECH_STARTUP,
  complexityLevel: 'moderate',
  includeCollaboration: true
});

// Run migration tests
await migrationRunner.applyAllMigrations();
const validation = await migrationRunner.validateSchema();
```

## Core Components

### 1. Advanced Database Test Infrastructure

#### AdvancedSQLiteTestDatabase

Provides enhanced SQLite testing with transaction management, performance monitoring, and advanced features.

```typescript
import { AdvancedSQLiteTestDatabase } from './fixtures';

const db = new AdvancedSQLiteTestDatabase({
  name: 'test_database',
  enableForeignKeys: true,
  enableWAL: true,
  pragmas: {
    cache_size: '-64000',
    synchronous: 'NORMAL'
  }
}, 'transaction');

await db.setup();

// Use nested transactions
const transaction = db.beginTransaction('test_transaction');
// ... perform database operations
db.commitTransaction(transaction);

// Get performance metrics
const stats = db.getDetailedStatistics();
```

#### Test Isolation Strategies

Multiple isolation strategies for different testing needs:

```typescript
import { TestIsolationManager } from './fixtures';

// Database per test (highest isolation)
const isolationManager = new TestIsolationManager({
  strategy: 'database_per_test',
  scope: { retainSystemData: true },
  verifyCleanup: true
});

// Transaction rollback (fastest)
const fastIsolation = new TestIsolationManager({
  strategy: 'transaction_rollback',
  scope: { retainTestMetadata: true }
});

// Schema per test (balanced)
const schemaIsolation = new TestIsolationManager({
  strategy: 'schema_per_test',
  scope: { cascadeDeletes: true }
});
```

### 2. Realistic Production Data

#### Business Domain Scenarios

Generate realistic test data based on business domains:

```typescript
import { BusinessDomains, ProductionDataSeeder } from './fixtures';

// Available domains
const domains = [
  BusinessDomains.TECH_STARTUP,
  BusinessDomains.CONSULTING_FIRM,
  BusinessDomains.DESIGN_AGENCY,
  BusinessDomains.ENTERPRISE_CORP,
  BusinessDomains.RESEARCH_LAB
];

// Generate scenario for tech startup
const scenario = RealisticScenarioGenerator.generateBusinessScenario({
  domain: BusinessDomains.TECH_STARTUP,
  userCount: 25,
  teamCount: 3,
  complexityLevel: 'complex',
  includeCollaboration: true,
  includeIntegrations: true
});

// Seed with realistic data
const seeder = new ProductionDataSeeder(scenario);
const data = await seeder.generateData();
```

#### Generated Data Includes

- **Users**: Realistic names, emails, roles, and activity patterns
- **Teams**: Business-appropriate team structures and settings
- **Sessions**: Work session patterns based on business domain
- **Messages**: Context-appropriate AI conversations
- **Transcripts**: Realistic meeting transcriptions
- **Integrations**: Domain-specific third-party integrations
- **Activity Logs**: Audit trails and user activity patterns

### 3. Performance Testing

#### Large Dataset Generation

Generate large datasets for performance testing:

```typescript
import { LargeDatasetGenerator } from './fixtures';

const generator = new LargeDatasetGenerator({
  recordCount: 100000,
  useWorkerThreads: true,
  concurrentWorkers: 4,
  maxMemoryUsage: 2048, // 2GB
  progressReporting: true,
  targetThroughput: 1000 // records/second
});

const { data, metrics, warnings } = await generator.generateLargeDataset();

console.log(`Generated ${metrics.generation.recordsGenerated} records`);
console.log(`Performance: ${metrics.generation.recordsPerSecond} records/sec`);
```

#### Memory Stress Testing

Test memory limits and garbage collection:

```typescript
import { MemoryStressTestGenerator } from './fixtures';

const { data, actualMemoryMB, objectCount } = 
  await MemoryStressTestGenerator.generateMemoryStressData(1024); // 1GB target

console.log(`Generated ${objectCount} objects using ${actualMemoryMB}MB`);
```

#### Query Performance Testing

Benchmark database queries:

```typescript
import { QueryPerformanceTestGenerator } from './fixtures';

const testQueries = QueryPerformanceTestGenerator.generateQueryTestData();

// Benchmark a query
const benchmark = db.benchmarkQuery(
  'SELECT * FROM users WHERE status = "active"',
  100 // iterations
);

console.log(`Average query time: ${benchmark.averageTime}ms`);
```

### 4. Edge Case Testing

#### Comprehensive Edge Cases

Test boundary conditions, Unicode, security, and error scenarios:

```typescript
import { EdgeCaseGenerator } from './fixtures';

const generator = new EdgeCaseGenerator({
  categories: [
    'boundary_values',
    'unicode_handling',
    'null_values',
    'malformed_data',
    'security_injection',
    'timing_edge_cases'
  ],
  severity: 'high',
  includeRecoverable: true,
  recordCount: 500
});

const { testData, testResults, summary } = 
  await generator.generateEdgeCaseTestSuite();

console.log(`Generated ${summary.totalTests} edge case tests`);
console.log(`High risk tests: ${summary.riskDistribution.high}`);
```

#### Fuzzing Tests

Generate random data for robustness testing:

```typescript
import { FuzzingTestGenerator } from './fixtures';

const { testCases, categories } = 
  FuzzingTestGenerator.generateFuzzingData(1000);

// Test database with random data
for (const testCase of testCases) {
  try {
    // Attempt to insert random data
    // Should gracefully handle or reject invalid data
  } catch (error) {
    // Expected for most random data
  }
}
```

### 5. Migration Testing

#### Schema Validation

Validate database schema integrity:

```typescript
import { MigrationTestRunner } from './fixtures';

const runner = new MigrationTestRunner(
  'migrations',    // Migration directory
  'schema',        // Schema directory
  'test-data'      // Test data directory
);

await runner.initialize();

// Apply all migrations
await runner.applyAllMigrations();

// Validate current schema
const validation = await runner.validateSchema();

if (!validation.isValid) {
  console.log('Schema validation errors:');
  validation.errors.forEach(error => {
    console.log(`- ${error.description}`);
  });
}

// Export validation report
const report = runner.exportValidationReport(validation);
```

#### Migration Testing Scenarios

Test migration paths and rollbacks:

```typescript
import { MigrationTestScenario } from './fixtures';

const scenario: MigrationTestScenario = {
  name: 'Add team collaboration features',
  description: 'Test migration from v1.0 to v2.0 with team features',
  fromVersion: '001',
  toVersion: '002',
  dataSetup: async () => {
    // Setup test data for migration
    return { users: [...], teams: [...] };
  },
  dataValidation: async (before, after) => {
    // Validate data integrity after migration
    return before.users.length === after.users.length;
  },
  expectedChanges: {
    tables: { 
      added: ['teams', 'team_members'],
      modified: ['users']
    },
    indexes: { 
      added: ['idx_team_members_team_id', 'idx_users_team_id'] 
    }
  },
  rollbackTest: true,
  performanceTest: true
};

const result = await runner.testMigrationScenario(scenario);
```

## Test Environment Factories

Pre-configured environments for different testing needs:

### Unit Testing Environment

```typescript
const { database, isolationManager, dataGenerator } = 
  await TestSuiteFactory.createUnitTestEnvironment();

// Features:
// - Fast transaction-based isolation
// - Small test datasets
// - Quick setup/teardown
```

### Integration Testing Environment

```typescript
const { database, isolationManager, scenarioGenerator, migrationRunner } = 
  await TestSuiteFactory.createIntegrationTestEnvironment();

// Features:
// - Database per test isolation
// - Realistic business scenarios
// - Migration testing
// - Comprehensive validation
```

### Performance Testing Environment

```typescript
const { database, performanceGenerator, isolationManager } = 
  await TestSuiteFactory.createPerformanceTestEnvironment();

// Features:
// - Optimized database configuration
// - Large dataset generation
// - Performance metrics collection
// - Snapshot-based isolation
```

### Edge Case Testing Environment

```typescript
const { database, edgeCaseGenerator, fuzzingGenerator, isolationManager } = 
  await TestSuiteFactory.createEdgeCaseTestEnvironment();

// Features:
// - Comprehensive edge case coverage
// - Security injection testing
// - Unicode and encoding tests
// - Boundary condition validation
```

### Production-Like Testing Environment

```typescript
const { database, dataSeeder, scenario, isolationManager } = 
  await TestSuiteFactory.createProductionLikeTestEnvironment(
    BusinessDomains.ENTERPRISE_CORP
  );

// Features:
// - Industry-specific test data
// - Complex business workflows
// - Realistic user patterns
// - Production-scale scenarios
```

## Data Validation and Metrics

### Test Data Validation

Validate test data integrity:

```typescript
import { TestDataValidator } from './fixtures';

const validation = await TestDataValidator.validateTestDataIntegrity(testData);

if (!validation.isValid) {
  console.log('Validation errors:', validation.errors);
}

console.log('Statistics:', validation.statistics);
```

### Metrics Collection

Track test performance and success rates:

```typescript
import { TestMetricsAggregator } from './fixtures';

// Record test metrics
TestMetricsAggregator.recordMetrics('user-creation-test', {
  executionTime: 150,
  success: true,
  performance: {
    memoryUsed: 45,
    recordsGenerated: 100
  }
});

// Get summary
const summary = TestMetricsAggregator.getMetricsSummary();
console.log(`Success rate: ${summary.successRate}%`);

// Export detailed report
const report = TestMetricsAggregator.exportMetricsReport();
```

## Best Practices

### 1. Test Isolation

Always use appropriate isolation strategies:

```typescript
// For unit tests - fast, transaction-based
const unitContext = await isolationManager.initializeTestContext('unit-test');

// For integration tests - complete isolation
const integrationContext = await isolationManager.initializeTestContext('integration-test');

// Always clean up
await isolationManager.cleanupTestContext(context);
```

### 2. Realistic Test Data

Use business domain scenarios for meaningful tests:

```typescript
// Instead of generic test data
const user = { uid: '123', email: 'test@test.com' };

// Use realistic business data
const scenario = RealisticScenarioGenerator.generateBusinessScenario({
  domain: BusinessDomains.TECH_STARTUP,
  complexityLevel: 'moderate'
});
const seeder = new ProductionDataSeeder(scenario);
const data = await seeder.generateData();
```

### 3. Performance Testing

Monitor performance during tests:

```typescript
const startTime = performance.now();

// Perform database operations
await database.seedComprehensiveData({
  userCount: 1000,
  sessionCount: 5000
});

const executionTime = performance.now() - startTime;
const stats = database.getDetailedStatistics();

// Record metrics
TestMetricsAggregator.recordMetrics('data-seeding', {
  executionTime,
  recordsGenerated: stats.tableCounts.users + stats.tableCounts.sessions
});
```

### 4. Edge Case Coverage

Include comprehensive edge case testing:

```typescript
// Test boundary values
const edgeCases = await edgeCaseGenerator.generateEdgeCaseTestSuite();

// Test Unicode and internationalization
const unicodeData = edgeCases.testData.filter(test => 
  test.category === 'unicode_handling'
);

// Test security scenarios
const securityTests = edgeCases.testData.filter(test => 
  test.category === 'security_injection'
);
```

### 5. Migration Safety

Always test migrations with rollback scenarios:

```typescript
const migrationScenario = {
  name: 'Critical schema update',
  fromVersion: '005',
  toVersion: '006',
  rollbackTest: true, // Always enable rollback testing
  dataValidation: async (before, after) => {
    // Comprehensive data integrity validation
    return validateDataIntegrity(before, after);
  }
};

const result = await runner.testMigrationScenario(migrationScenario);
```

## Error Handling

The test fixtures include comprehensive error handling:

```typescript
try {
  const context = await isolationManager.initializeTestContext('error-test');
  
  // Test operations that might fail
  await database.simulateCorruption('partial');
  
} catch (error) {
  // Graceful error handling
  console.error('Test failed:', error.message);
  
  // Emergency cleanup if needed
  await isolationManager.emergencyCleanup();
}
```

## Configuration Options

### Database Configuration

```typescript
const dbConfig = {
  name: 'custom_test_db',
  enableForeignKeys: true,
  enableWAL: true,
  pragmas: {
    cache_size: '-128000',      // 128MB cache
    mmap_size: '536870912',     // 512MB mmap
    synchronous: 'NORMAL',
    journal_mode: 'WAL',
    temp_store: 'MEMORY'
  },
  initTimeout: 10000,
  isolationLevel: 'serializable'
};
```

### Performance Configuration

```typescript
const perfConfig = {
  recordCount: 50000,
  batchSize: 1000,
  concurrentWorkers: 4,
  useWorkerThreads: true,
  maxMemoryUsage: 2048,
  memoryGrowthLimit: 100,
  maxGenerationTime: 300,
  targetThroughput: 1000
};
```

### Edge Case Configuration

```typescript
const edgeConfig = {
  categories: [
    'boundary_values',
    'unicode_handling',
    'security_injection'
  ],
  severity: 'high',
  includeRecoverable: true,
  includeUnrecoverable: false,
  recordCount: 1000
};
```

## Troubleshooting

### Common Issues

1. **Memory Issues**: Reduce `recordCount` or enable `useWorkerThreads`
2. **Timeout Errors**: Increase `timeoutMs` in isolation config
3. **Foreign Key Violations**: Ensure `enableForeignKeys: true` is set
4. **Cleanup Failures**: Use `emergencyCleanup()` to force cleanup

### Debugging

Enable detailed logging:

```typescript
const database = new AdvancedSQLiteTestDatabase(config, 'database');
database.enableDebugLogging = true;

const isolationManager = new TestIsolationManager({
  ...config,
  enableMetrics: true,
  verifyCleanup: true
});
```

### Performance Tuning

For large datasets, optimize configuration:

```typescript
const optimizedConfig = {
  useWorkerThreads: true,
  concurrentWorkers: Math.min(8, os.cpus().length),
  batchSize: 5000,
  maxMemoryUsage: Math.floor(os.totalmem() / 1024 / 1024 * 0.5) // 50% of RAM
};
```

## Contributing

When adding new test fixtures:

1. Follow the established patterns for data generation
2. Include comprehensive error handling
3. Add performance metrics where appropriate
4. Provide realistic test scenarios
5. Document configuration options
6. Include edge case coverage

## Examples

See the `tests/` directory for comprehensive examples of using these fixtures in real test scenarios.