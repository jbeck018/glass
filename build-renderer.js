const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

/**
 * Renderer build script for React components only
 * Consolidates on React architecture, removing Lit/Web Components
 * Uses Vite from the React app to build directly to public/build
 */

const reactAppPath = path.join(__dirname, 'apps/electron-renderer');
const outputDir = path.join(__dirname, 'public/build');

console.log('⚛️  Building React components with Vite...');

// Check if React app structure exists
const requiredFiles = [
    'src/header.html',
    'src/content.html',
    'src/header-main.tsx',
    'src/main.tsx'
];

for (const file of requiredFiles) {
    const filePath = path.join(reactAppPath, file);
    if (!fs.existsSync(filePath)) {
        console.error(`❌ Required file not found: ${file}`);
        process.exit(1);
    }
}

console.log('✅ Found all required React components');

// Build using Vite (configured to output directly to public/build)
try {
    console.log('🔨 Building with Vite...');
    execSync('npm run build', {
        cwd: reactAppPath,
        stdio: 'inherit',
        env: { ...process.env, NODE_ENV: process.env.NODE_ENV || 'production' }
    });
    
    console.log('✅ React components built successfully!');
    
    // Fix HTML file locations (move from src/ subdirectory to root)
    const srcDir = path.join(outputDir, 'src');
    if (fs.existsSync(srcDir)) {
        const htmlFiles = fs.readdirSync(srcDir).filter(f => f.endsWith('.html'));
        console.log('📦 Moving HTML files to root...');
        
        htmlFiles.forEach(file => {
            const srcPath = path.join(srcDir, file);
            const destPath = path.join(outputDir, file);
            fs.copyFileSync(srcPath, destPath);
            console.log(`  📄 Moved ${file} to root`);
        });
        
        // Clean up src directory
        fs.rmSync(srcDir, { recursive: true, force: true });
    }
    
    // List what was built
    if (fs.existsSync(outputDir)) {
        const files = fs.readdirSync(outputDir);
        const jsFiles = files.filter(f => f.endsWith('.js'));
        const htmlFiles = files.filter(f => f.endsWith('.html'));
        const cssFiles = files.filter(f => f.endsWith('.css'));
        
        console.log('📦 Final built files:');
        htmlFiles.forEach(file => console.log(`  📄 ${file}`));
        jsFiles.forEach(file => {
            const stats = fs.statSync(path.join(outputDir, file));
            console.log(`  ⚛️  ${file} (${Math.round(stats.size / 1024)}KB)`);
        });
        cssFiles.forEach(file => console.log(`  🎨 ${file}`));
    }
    
} catch (error) {
    console.error('❌ Build failed:', error.message);
    process.exit(1);
}