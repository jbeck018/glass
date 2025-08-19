/**
 * Test Environment Configuration System
 * 
 * Centralized configuration management for all test environments including
 * Supabase, database, authentication, and mock services.
 */

import { SupabaseTestEnvironment, checkSupabaseAvailability } from './supabase-test-environment';

export interface TestEnvironmentConfig {
  supabase: {
    enabled: boolean;
    preferLocal: boolean;
    skipIfUnavailable: boolean;
    requireAuth: boolean;
    requireStorage: boolean;
    requireRealtime: boolean;
  };
  database: {
    useMocks: boolean;
    seed: boolean;
    isolate: boolean;
  };
  auth: {
    useMocks: boolean;
    createTestUsers: boolean;
  };
  ci: {
    isCI: boolean;
    useMocksOnly: boolean;
    timeouts: {
      test: number;
      beforeAll: number;
      afterAll: number;
    };
  };
  logging: {
    verbose: boolean;
    showSetupInstructions: boolean;
    showSkipReasons: boolean;
  };
}

export class TestEnvironmentManager {
  private static instance: TestEnvironmentManager;
  private config: TestEnvironmentConfig;
  private supabaseEnv: SupabaseTestEnvironment;

  constructor() {
    this.config = this.loadConfiguration();
    this.supabaseEnv = SupabaseTestEnvironment.getInstance();
  }

  static getInstance(): TestEnvironmentManager {
    if (!TestEnvironmentManager.instance) {
      TestEnvironmentManager.instance = new TestEnvironmentManager();
    }
    return TestEnvironmentManager.instance;
  }

  private loadConfiguration(): TestEnvironmentConfig {
    const isCI = !!(
      process.env.CI ||
      process.env.GITHUB_ACTIONS ||
      process.env.JENKINS_URL ||
      process.env.BUILDKITE ||
      process.env.CIRCLECI
    );

    return {
      supabase: {
        enabled: process.env.DISABLE_SUPABASE_TESTS !== 'true',
        preferLocal: process.env.SUPABASE_PREFER_LOCAL !== 'false',
        skipIfUnavailable: process.env.REQUIRE_SUPABASE_TESTS !== 'true',
        requireAuth: process.env.SUPABASE_REQUIRE_AUTH === 'true',
        requireStorage: process.env.SUPABASE_REQUIRE_STORAGE === 'true',
        requireRealtime: process.env.SUPABASE_REQUIRE_REALTIME === 'true',
      },
      database: {
        useMocks: isCI || process.env.USE_DATABASE_MOCKS === 'true',
        seed: process.env.SEED_TEST_DATA !== 'false',
        isolate: process.env.ISOLATE_TEST_DATA !== 'false',
      },
      auth: {
        useMocks: isCI || process.env.USE_AUTH_MOCKS === 'true',
        createTestUsers: process.env.CREATE_TEST_USERS === 'true',
      },
      ci: {
        isCI,
        useMocksOnly: isCI && process.env.ALLOW_REAL_SERVICES_IN_CI !== 'true',
        timeouts: {
          test: parseInt(process.env.TEST_TIMEOUT || '30000'),
          beforeAll: parseInt(process.env.SETUP_TIMEOUT || '60000'),
          afterAll: parseInt(process.env.CLEANUP_TIMEOUT || '30000'),
        },
      },
      logging: {
        verbose: process.env.VERBOSE_TESTS === 'true',
        showSetupInstructions: process.env.SHOW_SETUP_INSTRUCTIONS !== 'false',
        showSkipReasons: process.env.SHOW_SKIP_REASONS !== 'false',
      },
    };
  }

  /**
   * Check if a specific test type should run
   */
  async shouldRunTest(testType: 'supabase' | 'database' | 'auth' | 'integration' | 'e2e'): Promise<{
    shouldRun: boolean;
    reason?: string;
    instructions?: string[];
  }> {
    switch (testType) {
      case 'supabase':
        return await this.shouldRunSupabaseTests();
      
      case 'database':
        return {
          shouldRun: !this.config.ci.useMocksOnly || !this.config.database.useMocks,
          reason: this.config.ci.useMocksOnly ? 'Running in CI with mocks only' : undefined,
        };
      
      case 'auth':
        return {
          shouldRun: !this.config.ci.useMocksOnly || !this.config.auth.useMocks,
          reason: this.config.ci.useMocksOnly ? 'Running in CI with mocks only' : undefined,
        };
      
      case 'integration':
      case 'e2e':
        return {
          shouldRun: !this.config.ci.useMocksOnly,
          reason: this.config.ci.useMocksOnly ? 'Integration tests disabled in CI' : undefined,
        };
      
      default:
        return { shouldRun: true };
    }
  }

  private async shouldRunSupabaseTests(): Promise<{
    shouldRun: boolean;
    reason?: string;
    instructions?: string[];
  }> {
    if (!this.config.supabase.enabled) {
      return {
        shouldRun: false,
        reason: 'Supabase tests disabled via DISABLE_SUPABASE_TESTS=true',
      };
    }

    if (this.config.ci.useMocksOnly) {
      return {
        shouldRun: false,
        reason: 'Running in CI with mocks only',
      };
    }

    const status = await checkSupabaseAvailability();
    
    if (!status.available) {
      if (this.config.supabase.skipIfUnavailable) {
        return {
          shouldRun: false,
          reason: 'Supabase not available and skipIfUnavailable=true',
          instructions: status.setupInstructions,
        };
      } else {
        throw new Error(`Supabase tests required but not available: ${status.warnings.join(', ')}`);
      }
    }

    // Check specific requirements
    if (this.config.supabase.requireAuth && !status.healthCheck.auth) {
      return {
        shouldRun: false,
        reason: 'Supabase auth required but not available',
      };
    }

    if (this.config.supabase.requireStorage && !status.healthCheck.storage) {
      return {
        shouldRun: false,
        reason: 'Supabase storage required but not available',
      };
    }

    if (this.config.supabase.requireRealtime && !status.healthCheck.realtime) {
      return {
        shouldRun: false,
        reason: 'Supabase realtime required but not available',
      };
    }

    return { shouldRun: true };
  }

  /**
   * Get test configuration for Jest
   */
  getJestConfiguration(): Partial<jest.Config> {
    return {
      testTimeout: this.config.ci.timeouts.test,
      verbose: this.config.logging.verbose,
      // Add environment variables for tests
      setupFilesAfterEnv: [
        '<rootDir>/tests/setup.ts',
        '<rootDir>/tests/utils/test-environment-setup.ts',
      ],
    };
  }

  /**
   * Get environment configuration for tests
   */
  getEnvironmentConfig() {
    return {
      ...this.config,
      supabaseAvailable: null, // Will be set during setup
    };
  }

  /**
   * Setup global test environment
   */
  async setupGlobalEnvironment(): Promise<void> {
    if (this.config.logging.verbose) {
      console.log('🔧 Setting up test environment...');
      console.log('📊 Configuration:', JSON.stringify(this.config, null, 2));
    }

    // Check Supabase availability
    if (this.config.supabase.enabled) {
      try {
        const supabaseCheck = await this.shouldRunSupabaseTests();
        if (this.config.logging.verbose) {
          console.log('🔌 Supabase check:', supabaseCheck);
        }
      } catch (error) {
        console.warn('⚠️ Supabase setup failed:', error.message);
      }
    }

    // Setup global test utilities
    global.testEnvironment = {
      config: this.config,
      shouldRunTest: this.shouldRunTest.bind(this),
      supabaseEnv: this.supabaseEnv,
    };
  }

  /**
   * Cleanup global test environment
   */
  async cleanupGlobalEnvironment(): Promise<void> {
    if (this.config.logging.verbose) {
      console.log('🧹 Cleaning up test environment...');
    }

    await this.supabaseEnv.cleanup();

    // Clean up global references
    delete global.testEnvironment;
  }

  /**
   * Print environment status
   */
  async printEnvironmentStatus(): Promise<void> {
    console.log('\n📋 Test Environment Status:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    
    console.log(`🌍 Environment: ${this.config.ci.isCI ? 'CI' : 'Local Development'}`);
    
    // Supabase status
    if (this.config.supabase.enabled) {
      const supabaseCheck = await this.shouldRunSupabaseTests();
      const status = await checkSupabaseAvailability();
      
      console.log(`\n🔌 Supabase: ${supabaseCheck.shouldRun ? '✅ Available' : '❌ Unavailable'}`);
      if (status.available) {
        console.log(`   URL: ${status.config.url}`);
        console.log(`   Local: ${status.config.isLocal ? 'Yes' : 'No'}`);
        console.log(`   Health: Connection(${status.healthCheck.connection ? '✅' : '❌'}) Auth(${status.healthCheck.auth ? '✅' : '❌'}) DB(${status.healthCheck.database ? '✅' : '❌'}) Storage(${status.healthCheck.storage ? '✅' : '❌'}) Realtime(${status.healthCheck.realtime ? '✅' : '❌'})`);
      } else {
        console.log(`   Reason: ${supabaseCheck.reason}`);
        if (supabaseCheck.instructions) {
          console.log('   Setup instructions:');
          supabaseCheck.instructions.forEach(instruction => console.log(`     ${instruction}`));
        }
      }
    } else {
      console.log('\n🔌 Supabase: ⏭️ Disabled');
    }

    // Database status
    console.log(`\n🗄️ Database: ${this.config.database.useMocks ? '🎭 Mocks' : '🔌 Real'}`);
    
    // Auth status
    console.log(`🔐 Auth: ${this.config.auth.useMocks ? '🎭 Mocks' : '🔌 Real'}`);
    
    // CI status
    if (this.config.ci.isCI) {
      console.log(`\n🤖 CI Mode: ${this.config.ci.useMocksOnly ? 'Mocks Only' : 'Mixed'}`);
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  }
}

/**
 * Global test utilities
 */
export const testEnvironment = TestEnvironmentManager.getInstance();

/**
 * Test decorator that checks environment before running
 */
export function environmentTest(
  testType: 'supabase' | 'database' | 'auth' | 'integration' | 'e2e',
  testName: string,
  testFn: () => Promise<void>
) {
  return async () => {
    const shouldRun = await testEnvironment.shouldRunTest(testType);
    
    if (!shouldRun.shouldRun) {
      console.warn(`\n🔶 Skipping ${testName} - ${shouldRun.reason}`);
      if (shouldRun.instructions && testEnvironment.getEnvironmentConfig().logging.showSetupInstructions) {
        console.warn('Setup instructions:');
        shouldRun.instructions.forEach(instruction => console.warn(`  ${instruction}`));
      }
      console.warn('');
      return;
    }

    await testFn();
  };
}

/**
 * Conditionally describe based on environment
 */
export function environmentDescribe(
  testType: 'supabase' | 'database' | 'auth' | 'integration' | 'e2e',
  name: string,
  fn: () => void
) {
  return describe(name, () => {
    let shouldRun = false;

    beforeAll(async () => {
      const result = await testEnvironment.shouldRunTest(testType);
      shouldRun = result.shouldRun;
      
      if (!shouldRun) {
        console.warn(`\n🔶 Skipping test suite "${name}" - ${result.reason}`);
        if (result.instructions && testEnvironment.getEnvironmentConfig().logging.showSetupInstructions) {
          console.warn('Setup instructions:');
          result.instructions.forEach(instruction => console.warn(`  ${instruction}`));
        }
        console.warn('');
      }
    });

    if (shouldRun) {
      fn();
    } else {
      test('tests skipped due to environment', () => {
        // This test will show as skipped in the output
      });
    }
  });
}