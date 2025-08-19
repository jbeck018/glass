/**
 * MindStream Glass Test Fixtures - Main Export Index
 * 
 * Comprehensive test infrastructure for database testing, performance validation,
 * edge case handling, and schema validation across SQLite, Supabase, and TrailBase.
 */

// Core test data generators
export {
  AdvancedTestDataGenerator,
  TestDatabaseConfig,
  TestDataOptions,
  TestEnvironmentMetadata,
  PerformanceTestConfig
} from './database-fixtures';

// Advanced database test infrastructure
export {
  AdvancedSQLiteTestDatabase
} from './advanced-test-database';

// Realistic production-like data seeders
export {
  BusinessDomains,
  RealisticScenarioGenerator,
  ProductionDataSeeder,
  type BusinessDomain,
  type TestScenario
} from './realistic-data-seeders';

// Performance test data generators
export {
  LargeDatasetGenerator,
  MemoryStressTestGenerator,
  QueryPerformanceTestGenerator,
  type ExtendedPerformanceConfig,
  type PerformanceMetrics
} from './performance-test-generators';

// Edge case and boundary testing
export {
  EdgeCaseGenerator,
  FuzzingTestGenerator,
  type EdgeCaseConfig,
  type EdgeCaseTestResult,
  type EdgeCaseCategory
} from './edge-case-generators';

// Test isolation and cleanup utilities
export {
  TestIsolationManager,
  MultiProcessCleanupCoordinator,
  type TestContext,
  type CleanupMetrics,
  type IsolationStrategy,
  type TestIsolationConfig,
  type CleanupScope
} from './test-isolation-utilities';

// Migration testing and schema validation
export {
  MigrationTestRunner,
  SchemaComparator,
  type SchemaValidationResult,
  type MigrationTestScenario,
  type MigrationState,
  type SchemaValidationError,
  type SchemaValidationWarning,
  type SchemaOptimizationSuggestion,
  type SchemaPerformanceMetrics
} from './migration-test-helpers';

// Re-export existing test utilities for backwards compatibility
export * from './database-setup';

/**
 * Pre-configured test suite factory for common scenarios
 */
export class TestSuiteFactory {
  /**
   * Create a complete test environment for unit testing
   */
  static async createUnitTestEnvironment(): Promise<{
    database: AdvancedSQLiteTestDatabase;
    isolationManager: TestIsolationManager;
    dataGenerator: AdvancedTestDataGenerator;
  }> {
    const { AdvancedSQLiteTestDatabase } = await import('./advanced-test-database');
    const { TestIsolationManager } = await import('./test-isolation-utilities');
    const { AdvancedTestDataGenerator } = await import('./database-fixtures');

    const database = new AdvancedSQLiteTestDatabase({
      name: 'unit_test_db',
      enableForeignKeys: true,
      enableWAL: true
    }, 'transaction');

    await database.setup();

    const isolationManager = new TestIsolationManager({
      strategy: 'transaction_rollback',
      scope: { retainSystemData: true },
      verifyCleanup: true
    });

    return {
      database,
      isolationManager,
      dataGenerator: AdvancedTestDataGenerator
    };
  }

  /**
   * Create a complete test environment for integration testing
   */
  static async createIntegrationTestEnvironment(): Promise<{
    database: AdvancedSQLiteTestDatabase;
    isolationManager: TestIsolationManager;
    scenarioGenerator: RealisticScenarioGenerator;
    migrationRunner: MigrationTestRunner;
  }> {
    const { AdvancedSQLiteTestDatabase } = await import('./advanced-test-database');
    const { TestIsolationManager } = await import('./test-isolation-utilities');
    const { RealisticScenarioGenerator } = await import('./realistic-data-seeders');
    const { MigrationTestRunner } = await import('./migration-test-helpers');

    const database = new AdvancedSQLiteTestDatabase({
      name: 'integration_test_db',
      enableForeignKeys: true,
      enableWAL: true
    }, 'database');

    await database.setup();

    const isolationManager = new TestIsolationManager({
      strategy: 'database_per_test',
      scope: { retainTestMetadata: true },
      verifyCleanup: true,
      enableMetrics: true
    });

    const migrationRunner = new MigrationTestRunner();
    await migrationRunner.initialize();

    return {
      database,
      isolationManager,
      scenarioGenerator: RealisticScenarioGenerator,
      migrationRunner
    };
  }

  /**
   * Create a complete test environment for performance testing
   */
  static async createPerformanceTestEnvironment(): Promise<{
    database: AdvancedSQLiteTestDatabase;
    performanceGenerator: LargeDatasetGenerator;
    isolationManager: TestIsolationManager;
  }> {
    const { AdvancedSQLiteTestDatabase } = await import('./advanced-test-database');
    const { LargeDatasetGenerator } = await import('./performance-test-generators');
    const { TestIsolationManager } = await import('./test-isolation-utilities');

    const database = new AdvancedSQLiteTestDatabase({
      name: 'performance_test_db',
      enableForeignKeys: true,
      enableWAL: true,
      pragmas: {
        cache_size: '-128000', // 128MB cache
        mmap_size: '536870912', // 512MB mmap
        synchronous: 'NORMAL'
      }
    }, 'none');

    await database.setup();

    const performanceGenerator = new LargeDatasetGenerator({
      recordCount: 10000,
      useWorkerThreads: true,
      maxMemoryUsage: 4096,
      progressReporting: true
    });

    const isolationManager = new TestIsolationManager({
      strategy: 'snapshot_restore',
      scope: { retainSystemData: false },
      verifyCleanup: false, // Skip verification for performance
      enableMetrics: true
    });

    return {
      database,
      performanceGenerator,
      isolationManager
    };
  }

  /**
   * Create a complete test environment for edge case testing
   */
  static async createEdgeCaseTestEnvironment(): Promise<{
    database: AdvancedSQLiteTestDatabase;
    edgeCaseGenerator: EdgeCaseGenerator;
    fuzzingGenerator: FuzzingTestGenerator;
    isolationManager: TestIsolationManager;
  }> {
    const { AdvancedSQLiteTestDatabase } = await import('./advanced-test-database');
    const { EdgeCaseGenerator, FuzzingTestGenerator } = await import('./edge-case-generators');
    const { TestIsolationManager } = await import('./test-isolation-utilities');

    const database = new AdvancedSQLiteTestDatabase({
      name: 'edge_case_test_db',
      enableForeignKeys: true,
      enableWAL: true
    }, 'schema');

    await database.setup();

    const edgeCaseGenerator = new EdgeCaseGenerator({
      categories: [
        'boundary_values',
        'unicode_handling',
        'null_values',
        'malformed_data',
        'security_injection'
      ],
      severity: 'high',
      includeRecoverable: true,
      includeUnrecoverable: false,
      recordCount: 500
    });

    const isolationManager = new TestIsolationManager({
      strategy: 'truncate_tables',
      scope: { 
        retainSystemData: true,
        cascadeDeletes: true
      },
      verifyCleanup: true,
      enableMetrics: true
    });

    return {
      database,
      edgeCaseGenerator,
      fuzzingGenerator: FuzzingTestGenerator,
      isolationManager
    };
  }

  /**
   * Create a test environment with production-like data
   */
  static async createProductionLikeTestEnvironment(domain?: BusinessDomain): Promise<{
    database: AdvancedSQLiteTestDatabase;
    dataSeeder: ProductionDataSeeder;
    scenario: TestScenario;
    isolationManager: TestIsolationManager;
  }> {
    const { AdvancedSQLiteTestDatabase } = await import('./advanced-test-database');
    const { ProductionDataSeeder, RealisticScenarioGenerator, BusinessDomains } = await import('./realistic-data-seeders');
    const { TestIsolationManager } = await import('./test-isolation-utilities');

    const database = new AdvancedSQLiteTestDatabase({
      name: 'production_like_test_db',
      enableForeignKeys: true,
      enableWAL: true
    }, 'database');

    await database.setup();

    const scenario = RealisticScenarioGenerator.generateBusinessScenario({
      domain: domain || BusinessDomains.TECH_STARTUP,
      complexityLevel: 'moderate',
      includeCollaboration: true,
      includeIntegrations: true
    });

    const dataSeeder = new ProductionDataSeeder(scenario);

    const isolationManager = new TestIsolationManager({
      strategy: 'delete_data',
      scope: { 
        retainSystemData: true,
        retainTestMetadata: true
      },
      verifyCleanup: true,
      enableMetrics: true
    });

    return {
      database,
      dataSeeder,
      scenario,
      isolationManager
    };
  }
}

/**
 * Utility class for test data validation
 */
export class TestDataValidator {
  /**
   * Validate test data integrity across all generators
   */
  static async validateTestDataIntegrity(testData: any): Promise<{
    isValid: boolean;
    errors: string[];
    warnings: string[];
    statistics: {
      recordCounts: Record<string, number>;
      referentialIntegrity: boolean;
      dataTypes: Record<string, string[]>;
    };
  }> {
    const errors: string[] = [];
    const warnings: string[] = [];
    const recordCounts: Record<string, number> = {};
    const dataTypes: Record<string, string[]> = {};

    // Validate record counts
    for (const [tableName, records] of Object.entries(testData)) {
      if (Array.isArray(records)) {
        recordCounts[tableName] = records.length;
        
        if (records.length === 0) {
          warnings.push(`Table '${tableName}' has no test data`);
        }

        // Validate data types
        if (records.length > 0) {
          const sampleRecord = records[0];
          dataTypes[tableName] = Object.keys(sampleRecord);
          
          // Check for required fields
          const requiredFields = this.getRequiredFields(tableName);
          for (const field of requiredFields) {
            if (!dataTypes[tableName].includes(field)) {
              errors.push(`Table '${tableName}' missing required field '${field}'`);
            }
          }
        }
      }
    }

    // Validate referential integrity
    const referentialIntegrity = this.validateReferentialIntegrity(testData);
    if (!referentialIntegrity) {
      errors.push('Referential integrity violations detected');
    }

    return {
      isValid: errors.length === 0,
      errors,
      warnings,
      statistics: {
        recordCounts,
        referentialIntegrity,
        dataTypes
      }
    };
  }

  /**
   * Get required fields for a table
   */
  private static getRequiredFields(tableName: string): string[] {
    const requiredFields = {
      users: ['uid', 'email', 'created_at'],
      teams: ['id', 'name', 'owner_id', 'created_at'],
      sessions: ['id', 'uid', 'session_type'],
      ai_messages: ['id', 'session_id', 'role'],
      transcripts: ['id', 'session_id', 'text'],
      summaries: ['session_id', 'text']
    };

    return requiredFields[tableName] || [];
  }

  /**
   * Validate referential integrity
   */
  private static validateReferentialIntegrity(testData: any): boolean {
    try {
      // Check user references
      const userIds = new Set(testData.users?.map(u => u.uid) || []);
      
      // Validate session user references
      for (const session of testData.sessions || []) {
        if (!userIds.has(session.uid)) {
          return false;
        }
      }

      // Validate team owner references
      for (const team of testData.teams || []) {
        if (!userIds.has(team.owner_id)) {
          return false;
        }
      }

      // Check session references
      const sessionIds = new Set(testData.sessions?.map(s => s.id) || []);
      
      // Validate message session references
      for (const message of testData.messages || []) {
        if (!sessionIds.has(message.session_id)) {
          return false;
        }
      }

      return true;
    } catch (error) {
      return false;
    }
  }
}

/**
 * Test metrics aggregator
 */
export class TestMetricsAggregator {
  private static metrics: any[] = [];

  /**
   * Record test metrics
   */
  static recordMetrics(testName: string, metrics: any): void {
    this.metrics.push({
      testName,
      timestamp: Date.now(),
      ...metrics
    });
  }

  /**
   * Get aggregated metrics summary
   */
  static getMetricsSummary(): {
    totalTests: number;
    averageExecutionTime: number;
    successRate: number;
    performanceMetrics: any;
  } {
    if (this.metrics.length === 0) {
      return {
        totalTests: 0,
        averageExecutionTime: 0,
        successRate: 0,
        performanceMetrics: {}
      };
    }

    const totalTests = this.metrics.length;
    const averageExecutionTime = this.metrics
      .reduce((sum, m) => sum + (m.executionTime || 0), 0) / totalTests;
    
    const successfulTests = this.metrics
      .filter(m => m.success !== false).length;
    const successRate = (successfulTests / totalTests) * 100;

    return {
      totalTests,
      averageExecutionTime: Math.round(averageExecutionTime),
      successRate: Math.round(successRate * 100) / 100,
      performanceMetrics: this.aggregatePerformanceMetrics()
    };
  }

  /**
   * Aggregate performance metrics
   */
  private static aggregatePerformanceMetrics(): any {
    const perfMetrics = this.metrics.filter(m => m.performance);
    
    if (perfMetrics.length === 0) return {};

    return {
      averageMemoryUsage: perfMetrics.reduce((sum, m) => sum + (m.performance.memoryUsed || 0), 0) / perfMetrics.length,
      averageRecordsPerSecond: perfMetrics.reduce((sum, m) => sum + (m.performance.recordsPerSecond || 0), 0) / perfMetrics.length,
      totalRecordsGenerated: perfMetrics.reduce((sum, m) => sum + (m.performance.recordsGenerated || 0), 0)
    };
  }

  /**
   * Export metrics report
   */
  static exportMetricsReport(): string {
    const summary = this.getMetricsSummary();
    
    return JSON.stringify({
      summary,
      detailedMetrics: this.metrics,
      generatedAt: new Date().toISOString()
    }, null, 2);
  }

  /**
   * Clear metrics history
   */
  static clearMetrics(): void {
    this.metrics = [];
  }
}

// Export utility classes
export { TestSuiteFactory, TestDataValidator, TestMetricsAggregator };