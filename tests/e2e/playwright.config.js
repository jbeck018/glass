/**
 * Playwright Configuration for MindStream Glass Team Management E2E Testing
 * Comprehensive configuration for all team management end-to-end tests
 */

const { defineConfig, devices } = require('@playwright/test');

module.exports = defineConfig({
  // Test directory - all E2E tests in current directory
  testDir: '.',
  
  // Test patterns
  testMatch: [
    'team-workflow-complete.test.js',
    'team-ui-integration.test.js', 
    'ask-listen-team-context.test.js',
    'realtime-collaboration-websocket.test.js',
    'team-data-isolation-permissions.test.js',
    'team-performance-benchmarks.test.js'
  ],
  
  // Run tests in files in parallel
  fullyParallel: true,
  
  // Fail the build on CI if you accidentally left test.only in the source code
  forbidOnly: !!process.env.CI,
  
  // Retry on CI only
  retries: process.env.CI ? 2 : 0,
  
  // Opt out of parallel tests on CI for stability
  workers: process.env.CI ? 2 : 4,
  
  // Reporter configuration
  reporter: [
    ['html', { outputFolder: 'test-results/html-report' }],
    ['json', { outputFile: 'test-results/team-e2e-results.json' }],
    ['junit', { outputFile: 'test-results/team-e2e-results.xml' }],
    ['line'], // Console output
    ...(process.env.CI ? [['github']] : []) // GitHub Actions annotations
  ],
  
  // Shared settings for all projects
  use: {
    // Base URL for the application
    baseURL: 'http://localhost:3000',
    
    // Browser context options
    contextOptions: {
      // Ignore HTTPS errors for local development
      ignoreHTTPSErrors: true,
      // Increased default timeouts for team operations
      timeout: 60000,
    },
    
    // Collect trace when retrying failed tests
    trace: 'retain-on-failure',
    
    // Take screenshot on failure
    screenshot: 'only-on-failure',
    
    // Record video on failure
    video: 'retain-on-failure',
    
    // Global timeout settings optimized for team operations
    actionTimeout: 15000,        // 15s for individual actions
    navigationTimeout: 30000,    // 30s for page loads
    
    // Extra HTTP headers
    extraHTTPHeaders: {
      'Accept-Language': 'en-US',
    },
  },

  // Configure projects for different browsers and scenarios
  projects: [
    // ===== CORE BROWSER TESTING =====
    {
      name: 'chromium-team-core',
      use: { 
        ...devices['Desktop Chrome'],
        viewport: { width: 1280, height: 720 }
      },
      testMatch: [
        'team-workflow-complete.test.js',
        'team-ui-integration.test.js'
      ]
    },
    
    {
      name: 'firefox-team-core',
      use: { 
        ...devices['Desktop Firefox'],
        viewport: { width: 1280, height: 720 }
      },
      testMatch: [
        'team-workflow-complete.test.js',
        'team-ui-integration.test.js'
      ]
    },
    
    {
      name: 'webkit-team-core',
      use: { 
        ...devices['Desktop Safari'],
        viewport: { width: 1280, height: 720 }
      },
      testMatch: [
        'team-workflow-complete.test.js',
        'team-ui-integration.test.js'
      ]
    },

    // ===== ELECTRON APP TESTING =====
    {
      name: 'electron-team-features',
      use: {
        ...devices['Desktop Chrome'],
        channel: 'chrome',
        launchOptions: {
          executablePath: require('electron'),
          args: [
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--no-sandbox',
            '--disable-web-security',
            '--allow-running-insecure-content',
            '--enable-logging',
            '--log-level=0'
          ],
        },
      },
      testMatch: [
        'ask-listen-team-context.test.js',
        'realtime-collaboration-websocket.test.js'
      ]
    },

    // ===== MOBILE AND RESPONSIVE TESTING =====
    {
      name: 'mobile-team-ui',
      use: { 
        ...devices['iPhone 13'],
        // Mobile-specific settings
        hasTouch: true,
        isMobile: true,
      },
      testMatch: [
        'team-ui-integration.test.js'
      ]
    },
    
    {
      name: 'tablet-team-ui',
      use: { 
        ...devices['iPad Pro'],
        hasTouch: true,
      },
      testMatch: [
        'team-ui-integration.test.js'
      ]
    },

    // ===== SECURITY AND ISOLATION TESTING =====
    {
      name: 'security-isolation',
      use: {
        ...devices['Desktop Chrome'],
        // Enhanced security context
        contextOptions: {
          ignoreHTTPSErrors: false,
          strictSelectors: true,
        },
        // Longer timeouts for security tests
        actionTimeout: 20000,
      },
      testMatch: [
        'team-data-isolation-permissions.test.js'
      ]
    },

    // ===== PERFORMANCE TESTING =====
    {
      name: 'performance-benchmarks',
      use: {
        ...devices['Desktop Chrome'],
        // Performance-optimized settings
        contextOptions: {
          reducedMotion: 'reduce',
        },
        // Performance test specific timeouts
        actionTimeout: 30000,
        navigationTimeout: 60000,
      },
      testMatch: [
        'team-performance-benchmarks.test.js'
      ]
    },

    // ===== REAL-TIME COLLABORATION TESTING =====
    {
      name: 'realtime-collaboration',
      use: {
        ...devices['Desktop Chrome'],
        // WebSocket and real-time optimized
        contextOptions: {
          // Allow WebSocket connections
          permissions: ['notifications'],
        },
        // Real-time specific timeouts
        actionTimeout: 25000,
      },
      testMatch: [
        'realtime-collaboration-websocket.test.js'
      ]
    },

    // ===== CROSS-BROWSER COMPATIBILITY =====
    {
      name: 'cross-browser-compatibility',
      use: {
        ...devices['Desktop Chrome'],
        // Test browser compatibility edge cases
        contextOptions: {
          userAgent: 'Mozilla/5.0 (compatible; TestBot/1.0)',
        },
      },
      testMatch: [
        'ask-listen-team-context.test.js'
      ]
    }
  ],

  // Global setup and teardown
  globalSetup: require.resolve('../helpers/global-setup.js'),
  globalTeardown: require.resolve('../helpers/global-teardown.js'),

  // Web server configuration for local testing
  webServer: [
    {
      command: 'npm run start',
      port: 3000,
      reuseExistingServer: !process.env.CI,
      timeout: 120000,
    },
    // Mock WebSocket server for real-time testing
    {
      command: 'node ../helpers/mock-websocket-server.js',
      port: 3001,
      reuseExistingServer: !process.env.CI,
      timeout: 30000,
    }
  ],

  // Test timeout configuration
  timeout: 120000, // 2 minutes for complex team operations
  
  // Expect timeout for assertions
  expect: {
    timeout: 15000, // 15 seconds for assertions
  },

  // Output directory for test artifacts
  outputDir: 'test-results/',
  
  // Test metadata
  metadata: {
    'test-type': 'team-management-e2e',
    'app': 'mindstream-glass',
    'version': process.env.npm_package_version || '1.0.0',
    'features': [
      'team-creation',
      'member-management', 
      'real-time-collaboration',
      'ask-listen-integration',
      'data-isolation',
      'performance-benchmarks'
    ],
    'test-environment': process.env.NODE_ENV || 'test',
    'ci': !!process.env.CI
  },

  // Test configuration based on environment
  ...(process.env.CI && {
    // CI-specific overrides
    workers: 2,
    retries: 3,
    reporter: [
      ['html', { outputFolder: 'test-results/html-report', open: 'never' }],
      ['json', { outputFile: 'test-results/team-e2e-results.json' }],
      ['junit', { outputFile: 'test-results/team-e2e-results.xml' }],
      ['github']
    ],
    use: {
      trace: 'retain-on-failure',
      video: 'retain-on-failure',
      screenshot: 'only-on-failure',
    }
  }),

  // Local development overrides
  ...(process.env.NODE_ENV === 'development' && {
    workers: 1,
    retries: 0,
    reporter: [['line'], ['html', { open: 'always' }]],
    use: {
      trace: 'on',
      video: 'on',
      screenshot: 'on',
      // Slower timeouts for debugging
      actionTimeout: 30000,
      navigationTimeout: 60000,
    }
  })
});