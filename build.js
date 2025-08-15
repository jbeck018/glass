const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * Legacy build script compatibility layer
 * This script delegates to the new workspace-based build system
 */

console.log('🔨 MindStream Glass Build System');
console.log('Using new workspace-based architecture...');

async function buildPackages() {
    console.log('📦 Building packages...');
    try {
        execSync('npm run build:packages', { stdio: 'inherit' });
        console.log('✅ Packages built successfully');
    } catch (error) {
        console.error('❌ Package build failed:', error.message);
        throw error;
    }
}

async function buildMain() {
    console.log('🔧 Building main process...');
    try {
        execSync('npm run build:main', { stdio: 'inherit' });
        console.log('✅ Main process built successfully');
    } catch (error) {
        console.error('❌ Main process build failed:', error.message);
        throw error;
    }
}

async function buildRenderer() {
    console.log('🖼️  Building renderer process...');
    try {
        execSync('npm run build:renderer', { stdio: 'inherit' });
        console.log('✅ Renderer built successfully');
    } catch (error) {
        console.error('❌ Renderer build failed:', error.message);
        throw error;
    }
}

async function watchMode() {
    console.log('👀 Starting watch mode...');
    console.log('This will start all development servers...');
    
    try {
        execSync('npm run dev', { stdio: 'inherit' });
    } catch (error) {
        console.error('❌ Watch mode failed:', error.message);
        process.exit(1);
    }
}

async function build() {
    try {
        console.log('Building all components...');
        
        // Build in dependency order
        await buildPackages();
        await buildMain();
        await buildRenderer();
        
        console.log('🎉 All builds successful!');
        
        // Verify output files exist
        const mainDist = path.join(__dirname, 'apps/electron-main/dist/index.js');
        const rendererDist = path.join(__dirname, 'public/build');
        
        if (!fs.existsSync(mainDist)) {
            console.warn('⚠️  Main process output not found at:', mainDist);
        }
        
        if (!fs.existsSync(rendererDist)) {
            console.warn('⚠️  Renderer process output not found at:', rendererDist);
        }
        
    } catch (error) {
        console.error('💥 Build failed:', error.message);
        process.exit(1);
    }
}

// Handle command line arguments
if (process.argv.includes('--watch')) {
    watchMode();
} else {
    build();
}