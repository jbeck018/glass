/**
 * Playwright Configuration for MindStream Glass UI Testing
 * Configuration for end-to-end UI testing of team management features
 */

const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  // Test directory
  testDir: './ui',
  
  // Run tests in files in parallel
  fullyParallel: true,
  
  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,
  
  // Retry on CI only
  retries: process.env.CI ? 2 : 0,
  
  // Opt out of parallel tests on CI
  workers: process.env.CI ? 1 : undefined,
  
  // Reporter to use
  reporter: [
    ['html'],
    ['json', { outputFile: 'test-results/ui-test-results.json' }],
    ['junit', { outputFile: 'test-results/ui-test-results.xml' }],
  ],
  
  // Shared settings for all the projects below
  use: {
    // Base URL for the application
    baseURL: 'http://localhost:3000',
    
    // Browser context options
    contextOptions: {
      // Ignore HTTPS errors for local development
      ignoreHTTPSErrors: true,
    },
    
    // Collect trace when retrying the failed test
    trace: 'on-first-retry',
    
    // Take screenshot on failure
    screenshot: 'only-on-failure',
    
    // Record video on failure
    video: 'retain-on-failure',
    
    // Global timeout for each test
    actionTimeout: 10000,
    navigationTimeout: 30000,
  },

  // Configure projects for major browsers
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'firefox',
      use: { ...devices['Desktop Firefox'] },
    },
    {
      name: 'webkit',
      use: { ...devices['Desktop Safari'] },
    },
    {
      name: 'electron',
      use: {
        ...devices['Desktop Chrome'],
        // Configure for Electron app testing
        channel: 'chrome',
        launchOptions: {
          executablePath: require('electron'), // Use local Electron
          args: [
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--no-sandbox',
            '--disable-web-security',
            '--allow-running-insecure-content',
          ],
        },
      },
    },
  ],

  // Global setup and teardown
  globalSetup: require.resolve('./ui/global-setup.js'),
  globalTeardown: require.resolve('./ui/global-teardown.js'),

  // Run your local dev server before starting the tests
  webServer: {
    command: 'npm run start',
    port: 3000,
    reuseExistingServer: !process.env.CI,
    timeout: 120000,
  },

  // Test timeout
  timeout: 60000,
  
  // Expect timeout for assertions
  expect: {
    timeout: 10000,
  },

  // Output directory for test artifacts
  outputDir: 'test-results/',
  
  // Test metadata
  metadata: {
    'test-type': 'ui-e2e',
    'app': 'mindstream-glass',
    'features': 'team-management',
  },
});