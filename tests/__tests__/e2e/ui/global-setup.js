/**
 * Global Setup for Playwright UI Tests
 * Sets up test environment and dependencies
 */

const { spawn } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');

// Global setup function
async function globalSetup() {
  console.log('Setting up global test environment...');
  
  try {
    // 1. Ensure test database is clean
    await setupTestDatabase();
    
    // 2. Start TrailBase in test mode
    await startTrailBaseTestMode();
    
    // 3. Setup mock services
    await setupMockServices();
    
    // 4. Prepare test data
    await prepareTestData();
    
    // 5. Setup environment variables
    setupEnvironmentVariables();
    
    console.log('Global setup completed successfully');
    
    // Store setup state for cleanup
    const setupState = {
      trailbasePid: process.env.TRAILBASE_TEST_PID,
      testDatabasePath: process.env.TEST_DATABASE_PATH,
      setupTimestamp: new Date().toISOString(),
    };
    
    fs.writeFileSync(
      path.join(__dirname, 'setup-state.json'),
      JSON.stringify(setupState, null, 2)
    );
    
  } catch (error) {
    console.error('Global setup failed:', error);
    throw error;
  }
}

async function setupTestDatabase() {
  console.log('Setting up test database...');
  
  const testDbPath = path.join(__dirname, '../../../../data/test-pickleglass.db');
  
  // Remove existing test database
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }
  
  // Copy schema from main database or create fresh
  const schemaPath = path.join(__dirname, '../../../../src/features/common/config/schema.js');
  if (fs.existsSync(schemaPath)) {
    // Run database migration for test database
    const { exec } = require('child_process');
    const execAsync = promisify(exec);
    
    try {
      await execAsync(`node -e "
        const { databaseInitializer } = require('../../../../src/features/common/services/databaseInitializer');
        databaseInitializer.initializeDatabase('${testDbPath}');
      "`);
    } catch (error) {
      console.warn('Database initialization warning:', error.message);
    }
  }
  
  process.env.TEST_DATABASE_PATH = testDbPath;
  console.log('Test database setup completed');
}

async function startTrailBaseTestMode() {
  console.log('Starting TrailBase in test mode...');
  
  return new Promise((resolve, reject) => {
    const trailbaseProcess = spawn('node', [
      path.join(__dirname, '../../../../traildepot/trailbase.js'),
      '--test-mode',
      '--port=3001',
    ], {
      detached: true,
      stdio: 'pipe',
    });
    
    trailbaseProcess.stdout.on('data', (data) => {
      console.log('TrailBase:', data.toString());
      if (data.toString().includes('Server listening')) {
        process.env.TRAILBASE_TEST_PID = trailbaseProcess.pid;
        resolve();
      }
    });
    
    trailbaseProcess.stderr.on('data', (data) => {
      console.error('TrailBase Error:', data.toString());
    });
    
    trailbaseProcess.on('error', (error) => {
      console.error('Failed to start TrailBase:', error);
      reject(error);
    });
    
    // Timeout after 30 seconds
    setTimeout(() => {
      reject(new Error('TrailBase startup timeout'));
    }, 30000);
  });
}

async function setupMockServices() {
  console.log('Setting up mock services...');
  
  // Create mock service configurations
  const mockConfig = {
    firebase: {
      enabled: false,
      mockMode: true,
    },
    websocket: {
      enabled: true,
      port: 3002,
      mockMode: true,
    },
    ai: {
      providers: {
        openai: { enabled: false, mockMode: true },
        anthropic: { enabled: false, mockMode: true },
        deepgram: { enabled: false, mockMode: true },
      },
    },
  };
  
  // Write mock config
  const mockConfigPath = path.join(__dirname, 'mock-config.json');
  fs.writeFileSync(mockConfigPath, JSON.stringify(mockConfig, null, 2));
  
  process.env.MOCK_CONFIG_PATH = mockConfigPath;
  console.log('Mock services setup completed');
}

async function prepareTestData() {
  console.log('Preparing test data...');
  
  // Create test users
  const testUsers = {
    admin: {
      id: 'test-admin-123',
      email: 'admin@test.com',
      name: 'Test Admin',
      role: 'admin',
    },
    member1: {
      id: 'test-member-456',
      email: 'member1@test.com',
      name: 'Test Member 1',
      role: 'member',
    },
    member2: {
      id: 'test-member-789',
      email: 'member2@test.com',
      name: 'Test Member 2',
      role: 'member',
    },
  };
  
  // Create test teams
  const testTeams = {
    alpha: {
      id: 'test-team-alpha',
      name: 'Team Alpha',
      description: 'Alpha team for testing',
      created_by: testUsers.admin.id,
    },
    beta: {
      id: 'test-team-beta',
      name: 'Team Beta',
      description: 'Beta team for testing',
      created_by: testUsers.admin.id,
    },
  };
  
  // Write test data files
  const testDataPath = path.join(__dirname, 'test-data.json');
  fs.writeFileSync(testDataPath, JSON.stringify({
    users: testUsers,
    teams: testTeams,
  }, null, 2));
  
  process.env.TEST_DATA_PATH = testDataPath;
  console.log('Test data preparation completed');
}

function setupEnvironmentVariables() {
  console.log('Setting up environment variables...');
  
  // Set test environment variables
  process.env.NODE_ENV = 'test';
  process.env.SKIP_FIREBASE_INIT = 'true';
  process.env.USE_MOCK_SERVICES = 'true';
  process.env.TEST_MODE = 'true';
  process.env.ELECTRON_DISABLE_SECURITY_WARNINGS = 'true';
  
  // Database configuration
  process.env.DATABASE_MODE = 'sqlite';
  process.env.TEST_DATABASE_URL = `sqlite:${process.env.TEST_DATABASE_PATH}`;
  
  // TrailBase configuration
  process.env.TRAILBASE_URL = 'http://localhost:3001';
  process.env.TRAILBASE_TEST_MODE = 'true';
  
  // Mock service URLs
  process.env.WEBSOCKET_URL = 'ws://localhost:3002';
  
  console.log('Environment variables setup completed');
}

module.exports = globalSetup;