/**
 * Global Setup for Team Management E2E Tests
 * Handles test environment initialization and cleanup
 */

const { chromium } = require('@playwright/test');

async function globalSetup(config) {
  console.log('\n🚀 Starting MindStream Glass Team Management E2E Test Suite');
  console.log('='.repeat(60));
  
  // Environment validation
  const requiredEnvVars = ['NODE_ENV'];
  const missingEnvVars = requiredEnvVars.filter(envVar => !process.env[envVar]);
  
  if (missingEnvVars.length > 0) {
    console.warn(`⚠️  Missing environment variables: ${missingEnvVars.join(', ')}`);
  }

  // Set test environment defaults
  process.env.NODE_ENV = process.env.NODE_ENV || 'test';
  process.env.SKIP_FIREBASE_INIT = 'true';
  process.env.MOCK_EXTERNAL_SERVICES = 'true';
  
  console.log(`📋 Test Environment: ${process.env.NODE_ENV}`);
  console.log(`🏗️  CI Mode: ${process.env.CI ? 'Enabled' : 'Disabled'}`);
  console.log(`🔧 Workers: ${config.workers || 'Auto'}`);
  console.log(`🔄 Retries: ${config.retries || 0}`);
  
  // Browser setup for shared state if needed
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  
  try {
    // Pre-warm application if running locally
    if (!process.env.CI) {
      console.log('🔥 Pre-warming application...');
      await page.goto('http://localhost:3000', { waitUntil: 'networkidle' });
      console.log('✅ Application pre-warmed successfully');
    }
    
    // Initialize test database/storage if needed
    console.log('📊 Initializing test storage...');
    await page.evaluate(() => {
      // Clear any existing localStorage/sessionStorage
      localStorage.clear();
      sessionStorage.clear();
      
      // Set up test environment flags
      localStorage.setItem('test-mode', 'true');
      localStorage.setItem('mock-services', 'true');
    });
    
    console.log('✅ Test storage initialized');
    
  } catch (error) {
    console.error('❌ Global setup failed:', error.message);
    throw error;
  } finally {
    await browser.close();
  }
  
  // Setup performance monitoring
  console.log('📈 Setting up performance monitoring...');
  global.testStartTime = Date.now();
  global.performanceMetrics = {
    testSuites: {},
    globalStats: {
      totalTests: 0,
      passedTests: 0,
      failedTests: 0,
      skippedTests: 0
    }
  };
  
  // Setup test artifacts directory
  const fs = require('fs');
  const path = require('path');
  
  const artifactsDir = path.join(process.cwd(), 'test-results');
  if (!fs.existsSync(artifactsDir)) {
    fs.mkdirSync(artifactsDir, { recursive: true });
    console.log('📁 Created test artifacts directory');
  }
  
  // Create test run metadata
  const testRunMetadata = {
    startTime: new Date().toISOString(),
    environment: process.env.NODE_ENV,
    ci: !!process.env.CI,
    nodeVersion: process.version,
    platform: process.platform,
    arch: process.arch,
    config: {
      workers: config.workers,
      retries: config.retries,
      timeout: config.timeout
    }
  };
  
  fs.writeFileSync(
    path.join(artifactsDir, 'test-run-metadata.json'),
    JSON.stringify(testRunMetadata, null, 2)
  );
  
  console.log('✅ Global setup completed successfully');
  console.log('='.repeat(60));
  
  // Return global state if needed
  return {
    testStartTime: global.testStartTime,
    performanceMetrics: global.performanceMetrics
  };
}

module.exports = globalSetup;