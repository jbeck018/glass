#!/usr/bin/env node

/**
 * Glass Optimization Validation Script
 * Validates that all optimizations are properly implemented
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

console.log('🔍 Glass Optimization Validation\n');

let score = 0;
let total = 0;

function checkFile(filePath, description) {
  total++;
  if (fs.existsSync(filePath)) {
    console.log(`✅ ${description}`);
    score++;
    return true;
  } else {
    console.log(`❌ ${description} - File not found: ${filePath}`);
    return false;
  }
}

function checkConfig(filePath, property, description) {
  total++;
  try {
    const content = fs.readFileSync(filePath, 'utf8');
    if (content.includes(property)) {
      console.log(`✅ ${description}`);
      score++;
      return true;
    } else {
      console.log(`⚠️  ${description} - Property not found: ${property}`);
      return false;
    }
  } catch (error) {
    console.log(`❌ ${description} - Error reading file: ${error.message}`);
    return false;
  }
}

function measureSize(dirPath, description) {
  try {
    const sizeOutput = execSync(`du -sh "${dirPath}" 2>/dev/null || echo "0"`, { encoding: 'utf8' });
    const size = sizeOutput.trim().split('\t')[0];
    console.log(`📦 ${description}: ${size}`);
    return size;
  } catch (error) {
    console.log(`⚠️  Could not measure ${description}`);
    return '0';
  }
}

console.log('📁 File Structure Validation:\n');

// Check optimization files
checkFile('scripts/build-optimized.sh', 'Optimized build script');
checkFile('scripts/bundle-analyzer.js', 'Bundle analyzer');
checkFile('scripts/performance-baseline.js', 'Performance baseline');
checkFile('src/features/common/services/tenantSQLiteClient.js', 'Tenant SQLite client');
checkFile('src/features/common/services/tenantContextService.js', 'Tenant context service');

console.log('\n⚙️  Configuration Validation:\n');

// Check electron-builder optimizations
checkConfig('electron-builder.yml', 'compression: "maximum"', 'Maximum compression enabled');
checkConfig('electron-builder.yml', 'asarUnpack', 'Selective ASAR unpacking');
checkConfig('electron-builder.yml', '!**/node_modules/**/*.md', 'Excluding unnecessary files');

// Check Next.js optimizations
const nextConfigPath = 'mindstream_web/next.config.js';
if (fs.existsSync(nextConfigPath)) {
  checkConfig(nextConfigPath, 'output: "export"', 'Next.js static export');
  checkConfig(nextConfigPath, 'generateBuildId', 'Custom build ID generation');
}

console.log('\n📊 Size Measurements:\n');

// Measure current sizes
measureSize('node_modules', 'Main node_modules');
measureSize('mindstream_web/node_modules', 'Web node_modules');
measureSize('mindstream_web/out', 'Next.js build');
measureSize('dist', 'Distribution (if built)');

console.log('\n🔒 Tenant Isolation Validation:\n');

// Test tenant isolation
try {
  const TenantSQLiteClient = require('../src/features/common/services/tenantSQLiteClient.js');
  console.log('✅ Tenant SQLite client loads successfully');
  score++;
  total++;
  
  // Test tenant context
  const tenantService = require('../src/features/common/services/tenantContextService.js');
  console.log('✅ Tenant context service loads successfully');
  score++;
  total++;
  
  // Verify multi-tenant support
  const testOrgInfo = {
    organizationId: 'test-org-123',
    organizationName: 'Test Organization',
    user: { id: 'test-user', email: 'test@example.com' }
  };
  tenantService.setCurrentTenant(testOrgInfo);
  const currentOrgId = tenantService.getCurrentOrganizationId();
  if (currentOrgId === testOrgInfo.organizationId) {
    console.log('✅ Tenant context switching works');
    score++;
  } else {
    console.log('❌ Tenant context switching failed');
  }
  total++;
  
} catch (error) {
  console.log(`❌ Tenant isolation validation failed: ${error.message}`);
}

console.log('\n🎯 Performance Targets:\n');

// Load and display targets
try {
  const baseline = fs.existsSync('performance-baseline.json') 
    ? JSON.parse(fs.readFileSync('performance-baseline.json', 'utf8'))
    : {};
  
  console.log('Bundle Size Target: 80MB → 40MB (50% reduction)');
  console.log('Memory Usage Target: 50% reduction');
  console.log('Startup Time Target: <500ms');
  
  if (baseline.timestamp) {
    console.log(`\nLast baseline: ${new Date(baseline.timestamp).toLocaleString()}`);
  }
} catch (error) {
  console.log('⚠️  Could not load performance baseline');
}

console.log('\n📈 Validation Summary:\n');

const percentage = Math.round((score / total) * 100);
console.log(`Score: ${score}/${total} (${percentage}%)`);

if (percentage >= 80) {
  console.log('✅ Optimizations are properly implemented!');
  process.exit(0);
} else if (percentage >= 60) {
  console.log('⚠️  Some optimizations need attention');
  process.exit(0);
} else {
  console.log('❌ Optimizations need significant work');
  process.exit(1);
}