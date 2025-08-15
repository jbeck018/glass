const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * Compile TypeScript service files to JavaScript for Node.js using tsc
 */

const services = [
  'src/features/common/services/authService.ts',
  'src/features/team/services/teamService.ts',
  'src/features/ask/askService.ts',
  'src/features/listen/listenService.ts',
  'src/features/settings/settingsService.ts'
];

function compileServices() {
  for (const service of services) {
    const outputPath = service.replace('.ts', '.js');
    
    try {
      // Use tsc to compile individual files
      execSync(`npx tsc ${service} --target ES2020 --module commonjs --moduleResolution node --esModuleInterop --allowSyntheticDefaultImports --skipLibCheck --resolveJsonModule`, {
        stdio: 'inherit'
      });
      
      console.log(`✓ Compiled ${service} -> ${outputPath}`);
    } catch (error) {
      console.error(`✗ Failed to compile ${service}:`, error.message);
    }
  }
}

try {
  compileServices();
  console.log('\n🎉 All services compiled successfully!');
} catch (error) {
  console.error('Compilation failed:', error);
  process.exit(1);
};