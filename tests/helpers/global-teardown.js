/**
 * Global Teardown for Team Management E2E Tests
 * Handles cleanup and final reporting
 */

async function globalTeardown(_config) {
  console.log('\n🏁 Team Management E2E Test Suite Complete');
  console.log('='.repeat(60));
  
  const testEndTime = Date.now();
  const totalTestDuration = testEndTime - (global.testStartTime || testEndTime);
  
  console.log(`⏱️  Total Test Duration: ${(totalTestDuration / 1000).toFixed(2)}s`);
  
  // Generate final performance report
  if (global.performanceMetrics) {
    const metrics = global.performanceMetrics;
    
    console.log('\n📊 Test Execution Summary:');
    console.log(`   Total Tests: ${metrics.globalStats.totalTests}`);
    console.log(`   Passed: ${metrics.globalStats.passedTests}`);
    console.log(`   Failed: ${metrics.globalStats.failedTests}`);
    console.log(`   Skipped: ${metrics.globalStats.skippedTests}`);
    
    const successRate = metrics.globalStats.totalTests > 0 
      ? (metrics.globalStats.passedTests / metrics.globalStats.totalTests * 100).toFixed(1)
      : 0;
    
    console.log(`   Success Rate: ${successRate}%`);
    
    // Performance metrics summary
    if (Object.keys(metrics.testSuites).length > 0) {
      console.log('\n🎯 Performance Summary by Test Suite:');
      
      for (const [suiteName, suiteMetrics] of Object.entries(metrics.testSuites)) {
        const avgDuration = suiteMetrics.totalDuration / suiteMetrics.testCount;
        console.log(`   ${suiteName}: ${avgDuration.toFixed(0)}ms avg (${suiteMetrics.testCount} tests)`);
      }
    }
  }
  
  // Save final test report
  const fs = require('fs');
  const path = require('path');
  
  try {
    const artifactsDir = path.join(process.cwd(), 'test-results');
    
    // Create comprehensive test report
    const finalReport = {
      endTime: new Date().toISOString(),
      duration: totalTestDuration,
      metrics: global.performanceMetrics || {},
      environment: {
        nodeVersion: process.version,
        platform: process.platform,
        arch: process.arch,
        ci: !!process.env.CI,
        testEnv: process.env.NODE_ENV
      }
    };
    
    // Read test run metadata if it exists
    const metadataPath = path.join(artifactsDir, 'test-run-metadata.json');
    if (fs.existsSync(metadataPath)) {
      const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
      finalReport.startTime = metadata.startTime;
      finalReport.config = metadata.config;
    }
    
    // Write final report
    fs.writeFileSync(
      path.join(artifactsDir, 'final-test-report.json'),
      JSON.stringify(finalReport, null, 2)
    );
    
    console.log('📄 Final test report saved to test-results/final-test-report.json');
    
    // Generate performance insights
    if (process.env.CI) {
      generatePerformanceInsights(finalReport);
    }
    
  } catch (error) {
    console.error('❌ Error generating final report:', error.message);
  }
  
  // Cleanup tasks
  console.log('\n🧹 Performing cleanup...');
  
  try {
    // Clear test environment variables
    delete process.env.SKIP_FIREBASE_INIT;
    delete process.env.MOCK_EXTERNAL_SERVICES;
    
    // Cleanup global state
    delete global.testStartTime;
    delete global.performanceMetrics;
    
    console.log('✅ Cleanup completed');
    
  } catch (error) {
    console.error('⚠️  Cleanup warning:', error.message);
  }
  
  // Final status
  if (global.performanceMetrics?.globalStats?.failedTests > 0) {
    console.log('\n❌ Some tests failed. Check the detailed reports for more information.');
  } else {
    console.log('\n✅ All tests completed successfully!');
  }
  
  console.log('='.repeat(60));
}

function generatePerformanceInsights(report) {
  console.log('\n🔍 Performance Insights:');
  
  const metrics = report.metrics;
  if (!metrics.testSuites || Object.keys(metrics.testSuites).length === 0) {
    console.log('   No performance data available');
    return;
  }
  
  // Find slowest test suite
  let slowestSuite = null;
  let slowestAvg = 0;
  
  for (const [suiteName, suiteMetrics] of Object.entries(metrics.testSuites)) {
    const avgDuration = suiteMetrics.totalDuration / suiteMetrics.testCount;
    if (avgDuration > slowestAvg) {
      slowestAvg = avgDuration;
      slowestSuite = suiteName;
    }
  }
  
  if (slowestSuite) {
    console.log(`   🐌 Slowest suite: ${slowestSuite} (${slowestAvg.toFixed(0)}ms avg)`);
    
    if (slowestAvg > 5000) {
      console.log('   💡 Consider optimizing slow test suite or running it separately');
    }
  }
  
  // Test distribution analysis
  const totalTests = metrics.globalStats.totalTests;
  if (totalTests > 0) {
    const failureRate = (metrics.globalStats.failedTests / totalTests * 100).toFixed(1);
    
    if (parseFloat(failureRate) > 5) {
      console.log(`   ⚠️  High failure rate: ${failureRate}% - investigate flaky tests`);
    } else if (parseFloat(failureRate) === 0) {
      console.log('   🎉 Perfect test run - no failures!');
    }
  }
  
  // Duration analysis
  const totalDuration = report.duration;
  if (totalDuration > 600000) { // 10 minutes
    console.log(`   ⏰ Long test run: ${(totalDuration / 60000).toFixed(1)} minutes`);
    console.log('   💡 Consider increasing parallelization or optimizing slow tests');
  }
  
  // CI-specific insights
  if (process.env.CI) {
    console.log('\n🤖 CI-Specific Insights:');
    console.log(`   Workers used: ${report.config?.workers || 'auto'}`);
    console.log(`   Retries configured: ${report.config?.retries || 0}`);
    
    // Save CI performance data for trend analysis
    const fs = require('fs');
    const path = require('path');
    
    const ciMetrics = {
      timestamp: report.endTime,
      duration: totalDuration,
      totalTests: totalTests,
      failureRate: parseFloat(failureRate) || 0,
      averageTestDuration: totalDuration / totalTests || 0
    };
    
    try {
      fs.writeFileSync(
        path.join(process.cwd(), 'test-results', 'ci-metrics.json'),
        JSON.stringify(ciMetrics, null, 2)
      );
    } catch (error) {
      console.warn('Failed to save CI metrics:', error.message);
    }
  }
}

module.exports = globalTeardown;