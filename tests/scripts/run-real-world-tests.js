#!/usr/bin/env node

/**
 * Real-World Integration Test Runner
 * 
 * Executes comprehensive real-world integration tests for the MindStream Glass database layer.
 * These tests validate actual functionality without mocks.
 */

const { execSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const TEST_CATEGORIES = {
  'database': {
    file: 'database-real-world.test.ts',
    description: 'SQLite database operations with real data',
    requirements: ['SQLite database access'],
    estimatedTime: '2-3 minutes'
  },
  'supabase': {
    file: 'supabase-real-world.test.ts',
    description: 'Supabase integration with real connections',
    requirements: ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY'],
    estimatedTime: '3-5 minutes'
  },
  'auth': {
    file: 'auth-real-world.test.ts',
    description: 'Authentication flows with real services',
    requirements: ['Firebase/Supabase credentials (optional)'],
    estimatedTime: '2-3 minutes'
  },
  'repository': {
    file: 'repository-real-world.test.ts',
    description: 'Repository pattern with real database operations',
    requirements: ['SQLite database access'],
    estimatedTime: '3-4 minutes'
  },
  'migration': {
    file: 'migration-real-world.test.ts',
    description: 'Database migrations and schema changes',
    requirements: ['SQLite database access'],
    estimatedTime: '2-3 minutes'
  },
  'team': {
    file: 'team-collaboration-real-world.test.ts',
    description: 'Team collaboration features with real data',
    requirements: ['SQLite database access'],
    estimatedTime: '4-5 minutes'
  }
};

class TestRunner {
  constructor() {
    this.verbose = process.argv.includes('--verbose') || process.argv.includes('-v');
    this.category = this.getCategoryFromArgs();
    this.skipSetup = process.argv.includes('--skip-setup');
    this.continueOnError = process.argv.includes('--continue-on-error');
    this.generateReport = process.argv.includes('--report');
  }

  getCategoryFromArgs() {
    const categoryArg = process.argv.find(arg => arg.startsWith('--category='));
    if (categoryArg) {
      return categoryArg.split('=')[1];
    }
    
    // Check for direct category names
    for (const category of Object.keys(TEST_CATEGORIES)) {
      if (process.argv.includes(`--${category}`)) {
        return category;
      }
    }
    
    return null; // Run all tests
  }

  log(message, level = 'info') {
    const timestamp = new Date().toISOString();
    const prefix = {
      'info': '📋',
      'success': '✅',
      'warning': '⚠️',
      'error': '❌',
      'debug': '🔍'
    }[level] || 'ℹ️';
    
    console.log(`[${timestamp}] ${prefix} ${message}`);
  }

  checkEnvironment() {
    this.log('Checking environment and requirements...', 'info');
    
    const results = {
      node: this.checkNodeVersion(),
      dependencies: this.checkDependencies(),
      database: this.checkDatabaseAccess(),
      supabase: this.checkSupabaseCredentials(),
      firebase: this.checkFirebaseCredentials()
    };

    if (this.verbose) {
      this.log('Environment check results:', 'debug');
      console.log(JSON.stringify(results, null, 2));
    }

    return results;
  }

  checkNodeVersion() {
    try {
      const version = process.version;
      const majorVersion = parseInt(version.slice(1).split('.')[0]);
      
      if (majorVersion >= 16) {
        this.log(`Node.js version ${version} is supported`, 'success');
        return { supported: true, version };
      } else {
        this.log(`Node.js version ${version} may not be supported (minimum: 16.x)`, 'warning');
        return { supported: false, version, issue: 'Version too old' };
      }
    } catch (error) {
      return { supported: false, error: error.message };
    }
  }

  checkDependencies() {
    const requiredDeps = [
      '@jest/globals',
      'better-sqlite3',
      '@supabase/supabase-js'
    ];

    const results = {};
    const projectRoot = path.join(__dirname, '../..');
    
    try {
      const packageJson = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
      const allDeps = { ...packageJson.dependencies, ...packageJson.devDependencies };
      
      for (const dep of requiredDeps) {
        if (allDeps[dep]) {
          results[dep] = { installed: true, version: allDeps[dep] };
        } else {
          results[dep] = { installed: false, issue: 'Not found in package.json' };
        }
      }
    } catch (error) {
      return { error: 'Could not read package.json' };
    }

    const missingDeps = Object.entries(results).filter(([_, info]) => !info.installed);
    if (missingDeps.length > 0) {
      this.log(`Missing dependencies: ${missingDeps.map(([name]) => name).join(', ')}`, 'warning');
    } else {
      this.log('All required dependencies are available', 'success');
    }

    return results;
  }

  checkDatabaseAccess() {
    try {
      // Try to import better-sqlite3
      require('better-sqlite3');
      this.log('SQLite access is available', 'success');
      return { available: true };
    } catch (error) {
      this.log('SQLite access is not available: ' + error.message, 'warning');
      return { available: false, error: error.message };
    }
  }

  checkSupabaseCredentials() {
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (url && anonKey) {
      this.log('Supabase credentials are configured', 'success');
      return { 
        configured: true, 
        hasServiceKey: !!serviceKey,
        url: url ? `${url.substring(0, 20)}...` : null
      };
    } else {
      this.log('Supabase credentials not found (tests will run in mock mode)', 'warning');
      return { configured: false, issue: 'Missing SUPABASE_URL or SUPABASE_ANON_KEY' };
    }
  }

  checkFirebaseCredentials() {
    const apiKey = process.env.FIREBASE_API_KEY;
    const projectId = process.env.FIREBASE_PROJECT_ID;
    const credentials = process.env.GOOGLE_APPLICATION_CREDENTIALS;

    if (apiKey || projectId || credentials) {
      this.log('Firebase credentials are configured', 'success');
      return { configured: true, hasCredentials: !!credentials };
    } else {
      this.log('Firebase credentials not found (tests will run in mock mode)', 'warning');
      return { configured: false, issue: 'No Firebase credentials found' };
    }
  }

  async runTests() {
    const startTime = Date.now();
    this.log('Starting real-world integration tests...', 'info');

    const environment = this.checkEnvironment();
    
    if (!environment.database?.available) {
      this.log('Cannot run tests without SQLite access', 'error');
      process.exit(1);
    }

    const categoriesToRun = this.category ? [this.category] : Object.keys(TEST_CATEGORIES);
    const results = {};

    for (const category of categoriesToRun) {
      if (!TEST_CATEGORIES[category]) {
        this.log(`Unknown test category: ${category}`, 'error');
        continue;
      }

      this.log(`\n🧪 Running ${category} tests...`, 'info');
      this.log(`Description: ${TEST_CATEGORIES[category].description}`, 'info');
      this.log(`Estimated time: ${TEST_CATEGORIES[category].estimatedTime}`, 'info');

      try {
        const result = await this.runTestCategory(category);
        results[category] = result;
        
        if (result.success) {
          this.log(`${category} tests completed successfully`, 'success');
        } else {
          this.log(`${category} tests failed`, 'error');
          if (!this.continueOnError) {
            break;
          }
        }
      } catch (error) {
        this.log(`Error running ${category} tests: ${error.message}`, 'error');
        results[category] = { success: false, error: error.message };
        
        if (!this.continueOnError) {
          break;
        }
      }
    }

    const endTime = Date.now();
    const totalTime = Math.round((endTime - startTime) / 1000);

    this.log(`\n📊 Test Results Summary (${totalTime}s total)`, 'info');
    this.printResults(results);

    if (this.generateReport) {
      this.generateTestReport(results, environment);
    }

    const hasFailures = Object.values(results).some(r => !r.success);
    process.exit(hasFailures ? 1 : 0);
  }

  async runTestCategory(category) {
    const testFile = path.join(__dirname, '..', 'integration', TEST_CATEGORIES[category].file);
    
    if (!fs.existsSync(testFile)) {
      throw new Error(`Test file not found: ${testFile}`);
    }

    return new Promise((resolve) => {
      const args = [
        '--testMatch', `**/${TEST_CATEGORIES[category].file}`,
        '--verbose',
        '--detectOpenHandles',
        '--forceExit'
      ];

      if (this.verbose) {
        args.push('--verbose');
      }

      const jest = spawn('npx', ['jest', ...args], {
        stdio: this.verbose ? 'inherit' : 'pipe',
        env: { ...process.env, NODE_ENV: 'test' }
      });

      let stdout = '';
      let stderr = '';

      if (!this.verbose) {
        jest.stdout.on('data', (data) => {
          stdout += data.toString();
        });

        jest.stderr.on('data', (data) => {
          stderr += data.toString();
        });
      }

      jest.on('close', (code) => {
        const success = code === 0;
        
        if (!success && !this.verbose) {
          console.log('STDOUT:', stdout);
          console.log('STDERR:', stderr);
        }

        resolve({
          success,
          exitCode: code,
          stdout: stdout,
          stderr: stderr
        });
      });
    });
  }

  printResults(results) {
    for (const [category, result] of Object.entries(results)) {
      const status = result.success ? '✅ PASS' : '❌ FAIL';
      this.log(`  ${category}: ${status}`, result.success ? 'success' : 'error');
      
      if (!result.success && result.error) {
        this.log(`    Error: ${result.error}`, 'error');
      }
    }

    const total = Object.keys(results).length;
    const passed = Object.values(results).filter(r => r.success).length;
    const failed = total - passed;

    this.log(`\nTotal: ${total}, Passed: ${passed}, Failed: ${failed}`, 
      failed === 0 ? 'success' : 'error');
  }

  generateTestReport(results, environment) {
    const report = {
      timestamp: new Date().toISOString(),
      environment,
      results,
      summary: {
        total: Object.keys(results).length,
        passed: Object.values(results).filter(r => r.success).length,
        failed: Object.values(results).filter(r => !r.success).length
      },
      testCategories: TEST_CATEGORIES
    };

    const reportPath = path.join(__dirname, '..', 'reports', `real-world-tests-${Date.now()}.json`);
    
    try {
      fs.mkdirSync(path.dirname(reportPath), { recursive: true });
      fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
      this.log(`Test report generated: ${reportPath}`, 'success');
    } catch (error) {
      this.log(`Failed to generate report: ${error.message}`, 'error');
    }
  }

  printUsage() {
    console.log(`
Real-World Integration Test Runner

Usage: node run-real-world-tests.js [options]

Options:
  --category=<name>     Run specific test category (database, supabase, auth, repository, migration, team)
  --database           Run database tests only
  --supabase           Run Supabase tests only  
  --auth               Run authentication tests only
  --repository         Run repository tests only
  --migration          Run migration tests only
  --team               Run team collaboration tests only
  --verbose, -v        Show detailed test output
  --skip-setup         Skip environment checks
  --continue-on-error  Continue running tests even if some fail
  --report             Generate detailed test report
  --help, -h           Show this help message

Examples:
  node run-real-world-tests.js                    # Run all tests
  node run-real-world-tests.js --database         # Run only database tests
  node run-real-world-tests.js --verbose --report # Run all tests with detailed output and report
  node run-real-world-tests.js --supabase -v      # Run Supabase tests with verbose output

Environment Variables:
  SUPABASE_URL                  Supabase project URL
  SUPABASE_ANON_KEY            Supabase anonymous key
  SUPABASE_SERVICE_ROLE_KEY    Supabase service role key (for admin operations)
  FIREBASE_API_KEY             Firebase API key
  FIREBASE_PROJECT_ID          Firebase project ID
  GOOGLE_APPLICATION_CREDENTIALS  Path to Firebase service account JSON

Test Categories:
`);

    for (const [name, info] of Object.entries(TEST_CATEGORIES)) {
      console.log(`  ${name.padEnd(12)} ${info.description}`);
      console.log(`  ${' '.repeat(12)} Requirements: ${info.requirements.join(', ')}`);
      console.log(`  ${' '.repeat(12)} Estimated time: ${info.estimatedTime}\n`);
    }
  }
}

// Main execution
if (require.main === module) {
  const runner = new TestRunner();
  
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    runner.printUsage();
    process.exit(0);
  }

  runner.runTests().catch((error) => {
    console.error('Test runner failed:', error);
    process.exit(1);
  });
}

module.exports = TestRunner;