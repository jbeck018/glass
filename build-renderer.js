const esbuild = require('esbuild');
const path = require('path');
const fs = require('fs');

/**
 * Simple renderer build script using esbuild
 * This handles both the old UI components and new React components
 */

const baseConfig = {
    bundle: true,
    platform: 'browser',
    format: 'esm',
    loader: { 
        '.js': 'jsx',
        '.ts': 'tsx', 
        '.tsx': 'tsx',
        '.css': 'css'
    },
    sourcemap: true,
    external: ['electron'],
    define: {
        'process.env.NODE_ENV': `"${process.env.NODE_ENV || 'development'}"`,
        'global': 'globalThis'
    },
    jsx: 'automatic',
};

// Ensure output directory exists
const outputDir = path.join(__dirname, 'public/build');
if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

const entryPoints = [];

// Check if old UI components exist and add them
const oldHeaderPath = path.join(__dirname, 'src/ui/app/HeaderController.js');
const oldContentPath = path.join(__dirname, 'src/ui/app/PickleGlassApp.js');

if (fs.existsSync(oldHeaderPath)) {
    entryPoints.push({ in: oldHeaderPath, out: 'public/build/header' });
    console.log('📄 Found legacy HeaderController.js');
}

if (fs.existsSync(oldContentPath)) {
    entryPoints.push({ in: oldContentPath, out: 'public/build/content' });
    console.log('📄 Found legacy PickleGlassApp.js');
}

// Check if new React components exist and add them
const newHeaderPath = path.join(__dirname, 'apps/electron-renderer/src/header-main.tsx');
const newContentPath = path.join(__dirname, 'apps/electron-renderer/src/main.tsx');

if (fs.existsSync(newHeaderPath)) {
    entryPoints.push({ in: newHeaderPath, out: 'public/build/header-new' });
    console.log('⚛️  Found new React header-main.tsx');
}

if (fs.existsSync(newContentPath)) {
    entryPoints.push({ in: newContentPath, out: 'public/build/content-new' });
    console.log('⚛️  Found new React main.tsx');
}

if (entryPoints.length === 0) {
    console.error('❌ No renderer entry points found!');
    console.log('Looking for:');
    console.log('  - Legacy: src/ui/app/HeaderController.js, src/ui/app/PickleGlassApp.js');
    console.log('  - New: apps/electron-renderer/src/header-main.tsx, apps/electron-renderer/src/main.tsx');
    process.exit(1);
}

async function build() {
    try {
        console.log(`🔨 Building ${entryPoints.length} renderer entry points...`);
        
        const buildPromises = entryPoints.map(point => {
            console.log(`   Building: ${point.in} → ${point.out}.js`);
            return esbuild.build({
                ...baseConfig,
                entryPoints: [point.in],
                outfile: `${point.out}.js`,
            });
        });
        
        await Promise.all(buildPromises);
        console.log('✅ Renderer builds successful!');
        
        // List output files
        console.log('📦 Output files:');
        entryPoints.forEach(point => {
            const outputFile = `${point.out}.js`;
            if (fs.existsSync(outputFile)) {
                const stats = fs.statSync(outputFile);
                console.log(`   ${outputFile} (${Math.round(stats.size / 1024)}KB)`);
            }
        });
        
    } catch (error) {
        console.error('❌ Renderer build failed:', error);
        process.exit(1);
    }
}

async function watch() {
    try {
        console.log(`👀 Watching ${entryPoints.length} renderer entry points...`);
        
        const contexts = await Promise.all(entryPoints.map(point => {
            console.log(`   Watching: ${point.in} → ${point.out}.js`);
            return esbuild.context({
                ...baseConfig,
                entryPoints: [point.in],
                outfile: `${point.out}.js`,
            });
        }));
        
        console.log('🔄 Starting watch mode...');
        await Promise.all(contexts.map(context => context.watch()));
        
        console.log('✅ Watch mode active. Press Ctrl+C to stop.');
        
        // Keep the process running
        await new Promise(() => {});

    } catch (error) {
        console.error('❌ Watch mode failed:', error);
        process.exit(1);
    }
}

// Handle command line arguments
if (process.argv.includes('--watch')) {
    watch();
} else {
    build();
}