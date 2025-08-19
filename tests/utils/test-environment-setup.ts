/**
 * Test Environment Setup
 * 
 * This file is automatically loaded by Jest to setup the global test environment.
 * It configures Supabase, database connections, and mock services.
 */

import { testEnvironment } from './test-environment-config';

/**
 * Global setup - runs once before all tests
 */
beforeAll(async () => {
  // Setup the test environment
  await testEnvironment.setupGlobalEnvironment();
  
  // Print environment status in verbose mode
  if (testEnvironment.getEnvironmentConfig().logging.verbose) {
    await testEnvironment.printEnvironmentStatus();
  }
}, testEnvironment.getEnvironmentConfig().ci.timeouts.beforeAll);

/**
 * Global cleanup - runs once after all tests
 */
afterAll(async () => {
  await testEnvironment.cleanupGlobalEnvironment();
}, testEnvironment.getEnvironmentConfig().ci.timeouts.afterAll);

/**
 * Make test utilities available globally
 */
declare global {
  var testEnvironment: {
    config: any;
    shouldRunTest: (testType: string) => Promise<{ shouldRun: boolean; reason?: string; instructions?: string[] }>;
    supabaseEnv: any;
  };
}