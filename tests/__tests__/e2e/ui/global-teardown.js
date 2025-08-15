/**
 * Global Teardown for Playwright UI Tests
 * Cleans up test environment and dependencies
 */

const fs = require('fs');
const path = require('path');
const { promisify } = require('util');

// Global teardown function
async function globalTeardown() {
  console.log('Starting global test cleanup...');
  
  try {
    // 1. Load setup state
    const setupState = await loadSetupState();
    
    // 2. Stop TrailBase test instance
    await stopTrailBaseTestMode(setupState);
    
    // 3. Cleanup test database
    await cleanupTestDatabase(setupState);
    
    // 4. Cleanup mock services
    await cleanupMockServices();
    
    // 5. Cleanup test data files
    await cleanupTestFiles();
    
    // 6. Generate test report
    await generateTestReport();
    
    console.log('Global teardown completed successfully');
    
  } catch (error) {
    console.error('Global teardown failed:', error);
    // Don't throw error to avoid failing the test suite
  }
}

async function loadSetupState() {
  console.log('Loading setup state...');
  
  const setupStatePath = path.join(__dirname, 'setup-state.json');
  
  if (fs.existsSync(setupStatePath)) {
    const setupState = JSON.parse(fs.readFileSync(setupStatePath, 'utf8'));
    console.log('Setup state loaded:', setupState);
    return setupState;
  }
  
  console.warn('No setup state found, using default cleanup');
  return {};
}

async function stopTrailBaseTestMode(setupState) {
  console.log('Stopping TrailBase test instance...');
  
  const trailbasePid = setupState.trailbasePid || process.env.TRAILBASE_TEST_PID;
  
  if (trailbasePid) {
    try {
      // Try to gracefully stop the process
      process.kill(trailbasePid, 'SIGTERM');
      
      // Wait a bit for graceful shutdown
      await new Promise(resolve => setTimeout(resolve, 2000));
      
      // Force kill if still running
      try {
        process.kill(trailbasePid, 'SIGKILL');
      } catch (error) {
        // Process might already be stopped
        console.log('TrailBase process already stopped');
      }
      
      console.log('TrailBase stopped successfully');
    } catch (error) {
      console.error('Error stopping TrailBase:', error.message);
    }
  } else {
    console.log('No TrailBase PID found to stop');
  }
}

async function cleanupTestDatabase(setupState) {
  console.log('Cleaning up test database...');
  
  const testDbPath = setupState.testDatabasePath || process.env.TEST_DATABASE_PATH;
  
  if (testDbPath && fs.existsSync(testDbPath)) {
    try {
      fs.unlinkSync(testDbPath);
      console.log('Test database removed:', testDbPath);
    } catch (error) {
      console.error('Error removing test database:', error.message);
    }
  }
  
  // Also cleanup any WAL and SHM files
  const dbDir = path.dirname(testDbPath || '');
  if (fs.existsSync(dbDir)) {
    const dbFiles = fs.readdirSync(dbDir).filter(file => 
      file.includes('test-pickleglass') && (file.endsWith('.db-wal') || file.endsWith('.db-shm'))
    );
    
    dbFiles.forEach(file => {
      try {
        fs.unlinkSync(path.join(dbDir, file));
        console.log('Cleaned up database file:', file);
      } catch (error) {
        console.error('Error cleaning up database file:', error.message);
      }
    });
  }
}

async function cleanupMockServices() {
  console.log('Cleaning up mock services...');
  
  // Stop any mock WebSocket servers
  if (global.mockWebSocketServer) {
    try {
      global.mockWebSocketServer.close();
      console.log('Mock WebSocket server stopped');
    } catch (error) {
      console.error('Error stopping WebSocket server:', error.message);
    }
  }
  
  // Cleanup mock API servers
  if (global.mockApiServer) {
    try {
      global.mockApiServer.close();
      console.log('Mock API server stopped');
    } catch (error) {
      console.error('Error stopping API server:', error.message);
    }
  }
  
  // Clear any global mocks
  delete global.mockWebSocketServer;
  delete global.mockApiServer;
}

async function cleanupTestFiles() {
  console.log('Cleaning up test files...');
  
  const filesToCleanup = [
    path.join(__dirname, 'setup-state.json'),
    path.join(__dirname, 'mock-config.json'),
    path.join(__dirname, 'test-data.json'),
  ];
  
  filesToCleanup.forEach(filePath => {
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
        console.log('Cleaned up file:', path.basename(filePath));
      } catch (error) {
        console.error('Error cleaning up file:', error.message);
      }
    }
  });
  
  // Cleanup any temporary test artifacts
  const testResultsDir = path.join(__dirname, '../../../test-results');
  if (fs.existsSync(testResultsDir)) {
    try {
      // Keep test results but cleanup temporary files
      const tempFiles = fs.readdirSync(testResultsDir).filter(file => 
        file.startsWith('temp-') || file.endsWith('.tmp')
      );
      
      tempFiles.forEach(file => {
        try {
          fs.unlinkSync(path.join(testResultsDir, file));
        } catch (error) {
          console.error('Error removing temp file:', error.message);
        }
      });
    } catch (error) {
      console.error('Error cleaning test results directory:', error.message);
    }
  }
}

async function generateTestReport() {
  console.log('Generating test report...');
  
  try {
    const testReport = {
      timestamp: new Date().toISOString(),
      testSuite: 'MindStream Glass Team Management E2E Tests',
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        testMode: process.env.NODE_ENV,
      },
      cleanup: {
        testDatabase: 'cleaned',
        trailbase: 'stopped',
        mockServices: 'stopped',
        testFiles: 'cleaned',
      },
      performance: {
        setupDuration: calculateSetupDuration(),
        peakMemoryUsage: process.memoryUsage().heapUsed,
      },
    };
    
    // Write test report
    const reportPath = path.join(__dirname, '../../../test-results/cleanup-report.json');
    const reportDir = path.dirname(reportPath);
    
    if (!fs.existsSync(reportDir)) {
      fs.mkdirSync(reportDir, { recursive: true });
    }
    
    fs.writeFileSync(reportPath, JSON.stringify(testReport, null, 2));
    
    console.log('Test report generated:', reportPath);
    console.log('Peak memory usage:', Math.round(testReport.performance.peakMemoryUsage / 1024 / 1024), 'MB');
    
  } catch (error) {
    console.error('Error generating test report:', error.message);
  }
}

function calculateSetupDuration() {
  try {
    const setupStatePath = path.join(__dirname, 'setup-state.json');
    if (fs.existsSync(setupStatePath)) {
      const setupState = JSON.parse(fs.readFileSync(setupStatePath, 'utf8'));
      const setupTime = new Date(setupState.setupTimestamp);
      const currentTime = new Date();
      return currentTime - setupTime;
    }
  } catch (error) {
    console.error('Error calculating setup duration:', error.message);
  }
  return null;
}

module.exports = globalTeardown;