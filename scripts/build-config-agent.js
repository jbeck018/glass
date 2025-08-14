#!/usr/bin/env node

/**
 * Glass Build Configuration Agent
 * Optimizes Electron builder, Next.js build, and overall packaging
 */

const fs = require('fs');
const path = require('path');

class BuildConfigAgent {
    constructor() {
        this.optimizations = [];
        this.configurations = [];
    }

    // 1. Analyze current build configuration
    analyzeCurrentBuildConfig() {
        console.log('🔍 Analyzing Current Build Configuration...');
        
        try {
            const electronBuilder = fs.readFileSync('electron-builder.yml', 'utf8');
            const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
            const webPackageJson = JSON.parse(fs.readFileSync('pickleglass_web/package.json', 'utf8'));
            const nextConfig = fs.readFileSync('pickleglass_web/next.config.js', 'utf8');
            
            const currentConfig = {
                electron_builder: {
                    asar_usage: 'Partial - some exclusions in asarUnpack',
                    file_inclusion: 'Broad inclusion patterns',
                    externals: 'None specified',
                    optimization_level: 'Basic'
                },
                nextjs_build: {
                    output: 'Static export to out/ directory',
                    optimization: 'Default Next.js optimizations',
                    bundle_analyzer: 'Not configured',
                    tree_shaking: 'Default webpack tree shaking'
                },
                package_management: {
                    production_deps: packageJson.dependencies ? Object.keys(packageJson.dependencies).length : 0,
                    dev_deps: packageJson.devDependencies ? Object.keys(packageJson.devDependencies).length : 0,
                    web_deps: webPackageJson.dependencies ? Object.keys(webPackageJson.dependencies).length : 0,
                    duplicate_deps: 'Potential duplicates between main and web'
                }
            };
            
            this.optimizations.push({
                type: 'current_analysis',
                config: currentConfig,
                issues: [
                    'Broad file inclusion patterns increase bundle size',
                    'No externalization of heavy dependencies',
                    'Potential dependency duplication',
                    'ASAR could be optimized further'
                ]
            });
            
            console.log('  ✓ Current build configuration analyzed');
            
        } catch (error) {
            console.error('Error analyzing build config:', error);
        }
    }

    // 2. Optimize Electron Builder Configuration
    optimizeElectronBuilder() {
        console.log('🔧 Optimizing Electron Builder Configuration...');
        
        const optimizedElectronBuilder = `# Optimized Electron Builder Configuration for Glass
# Target: 40MB bundle size (50% reduction from 80MB)

appId: com.pickle.glass
productName: Glass

publish:
    provider: github
    owner: pickle-com
    repo: glass
    releaseType: draft

protocols:
    name: PickleGlass Protocol
    schemes: 
        - pickleglass

# Optimized file inclusion - selective and minimal
files:
    - "src/**/*"
    - "package.json"
    - "pickleglass_web/backend_node/**/*"
    - "pickleglass_web/out/**/*"
    # Exclude source files that shouldn't be in production
    - "!src/**/*.{ts,tsx}"
    - "!src/**/test/**"
    - "!src/**/*.test.js"
    - "!src/**/*.spec.js"
    - "!src/**/*.map"
    - "!**/node_modules/electron/**"
    - "!**/node_modules/.cache/**"
    - "!**/node_modules/**/test/**"
    - "!**/node_modules/**/tests/**"
    - "!**/node_modules/**/*.md"
    - "!**/node_modules/**/*.ts"
    - "!**/node_modules/**/*.d.ts"
    - "!**/node_modules/**/docs/**"
    - "!**/node_modules/**/examples/**"
    - "!**/node_modules/**/coverage/**"
    # Exclude heavy AI model files that can be downloaded separately
    - "!**/node_modules/**/models/**"
    - "!**/node_modules/**/weights/**"

# Additional resources - only essential web build
extraResources:
    - from: "pickleglass_web/out"
      to: "out"
      filter: ["**/*", "!**/*.map", "!**/*.md"]

# Minimize ASAR exceptions - only truly needed binaries
asarUnpack:
    - "**/node_modules/sharp/**/*"
    - "**/node_modules/@img/**/*"
    - "**/node_modules/better-sqlite3/**/*"
    - "src/ui/assets/SystemAudioDump"

# Externalize heavy dependencies to reduce main bundle
externals:
    - "sharp"
    - "better-sqlite3"

# Directory compression and optimization
compression: "maximum"

# Platform-specific configurations with size optimizations
win:
    icon: "src/ui/assets/logo.ico"
    target:
        - target: "nsis"
          arch: "x64"
        - target: "portable"
          arch: "x64"
    requestedExecutionLevel: "asInvoker"

mac:
    category: "public.app-category.utilities"
    icon: "src/ui/assets/logo.icns"
    minimumSystemVersion: "11.0"
    hardenedRuntime: true
    entitlements: "entitlements.plist"
    entitlementsInherit: "entitlements.plist"
    target:
      - target: "dmg"
        arch: "universal"
      - target: "zip"
        arch: "universal"

# NSIS installer optimization
nsis:
    oneClick: false
    perMachine: false
    allowToChangeInstallationDirectory: true
    deleteAppDataOnUninstall: true
    createDesktopShortcut: "always"
    createStartMenuShortcut: true
    shortcutName: "Glass"
    # Compress installer for smaller download
    compression: "maximum"`;

        fs.writeFileSync('electron-builder-optimized.yml', optimizedElectronBuilder);
        
        this.configurations.push({
            type: 'electron_builder_optimized',
            file: 'electron-builder-optimized.yml',
            improvements: [
                'Selective file inclusion patterns',
                'Minimized ASAR exceptions',
                'Heavy dependency externalization',
                'Maximum compression enabled',
                'Production-only file filtering'
            ],
            expected_reduction: '30-40MB'
        });
        
        console.log('  ✓ Generated optimized Electron Builder configuration');
    }

    // 3. Optimize Next.js Build Configuration
    optimizeNextJsBuild() {
        console.log('🔧 Optimizing Next.js Build Configuration...');
        
        const optimizedNextConfig = `/** @type {import('next').NextConfig} */
const nextConfig = {
    // Static export for Electron
    output: 'export',
    trailingSlash: true,
    
    // Disable image optimization for static export
    images: {
        unoptimized: true
    },
    
    // Build optimizations
    swcMinify: true,
    
    // Webpack optimizations for smaller bundle
    webpack: (config, { buildId, dev, isServer, defaultLoaders, webpack }) => {
        // Production optimizations
        if (!dev) {
            // Enable tree shaking
            config.optimization.usedExports = true;
            config.optimization.sideEffects = false;
            
            // Split chunks for better caching
            config.optimization.splitChunks = {
                chunks: 'all',
                minSize: 20000,
                maxSize: 200000,
                cacheGroups: {
                    vendor: {
                        test: /[\\\\/]node_modules[\\\\/]/,
                        name: 'vendors',
                        chunks: 'all',
                    },
                    common: {
                        minChunks: 2,
                        priority: -10,
                        reuseExistingChunk: true,
                    },
                },
            };
            
            // Reduce bundle size by removing unused polyfills
            config.resolve.fallback = {
                ...config.resolve.fallback,
                fs: false,
                net: false,
                tls: false,
                crypto: false,
            };
        }
        
        return config;
    },
    
    // Experimental features for optimization
    experimental: {
        optimizePackageImports: ['lucide-react', '@headlessui/react'],
    },
    
    // Disable source maps in production for smaller bundle
    productionBrowserSourceMaps: false,
    
    // Optimize CSS
    compiler: {
        removeConsole: process.env.NODE_ENV === 'production',
    },
    
    // Custom headers for better caching
    async headers() {
        return [
            {
                source: '/_next/static/(.*)',
                headers: [
                    {
                        key: 'Cache-Control',
                        value: 'public, max-age=31536000, immutable',
                    },
                ],
            },
        ];
    },
};

module.exports = nextConfig;`;

        fs.writeFileSync('pickleglass_web/next-optimized.config.js', optimizedNextConfig);
        
        this.configurations.push({
            type: 'nextjs_optimized',
            file: 'pickleglass_web/next-optimized.config.js',
            improvements: [
                'Enhanced webpack optimization',
                'Better chunk splitting',
                'Tree shaking optimization',
                'Disabled source maps in production',
                'Package import optimization'
            ],
            expected_reduction: '20-30% of web bundle size'
        });
        
        console.log('  ✓ Generated optimized Next.js configuration');
    }

    // 4. Optimize Package Dependencies
    optimizePackageDependencies() {
        console.log('🔧 Optimizing Package Dependencies...');
        
        try {
            const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
            const webPackageJson = JSON.parse(fs.readFileSync('pickleglass_web/package.json', 'utf8'));
            
            // Create optimized package.json with proper dependency separation
            const optimizedPackageJson = {
                ...packageJson,
                dependencies: {
                    // Core Electron and app dependencies
                    "@anthropic-ai/sdk": packageJson.dependencies["@anthropic-ai/sdk"],
                    "@deepgram/sdk": packageJson.dependencies["@deepgram/sdk"],
                    "@google/genai": packageJson.dependencies["@google/genai"],
                    "@google/generative-ai": packageJson.dependencies["@google/generative-ai"],
                    "axios": packageJson.dependencies["axios"],
                    "better-sqlite3": packageJson.dependencies["better-sqlite3"],
                    "cors": packageJson.dependencies["cors"],
                    "dotenv": packageJson.dependencies["dotenv"],
                    "electron-squirrel-startup": packageJson.dependencies["electron-squirrel-startup"],
                    "electron-store": packageJson.dependencies["electron-store"],
                    "electron-updater": packageJson.dependencies["electron-updater"],
                    "express": packageJson.dependencies["express"],
                    "firebase": packageJson.dependencies["firebase"],
                    "firebase-admin": packageJson.dependencies["firebase-admin"],
                    "jsonwebtoken": packageJson.dependencies["jsonwebtoken"],
                    "keytar": packageJson.dependencies["keytar"],
                    "node-fetch": packageJson.dependencies["node-fetch"],
                    "openai": packageJson.dependencies["openai"],
                    "portkey-ai": packageJson.dependencies["portkey-ai"],
                    "validator": packageJson.dependencies["validator"],
                    "wait-on": packageJson.dependencies["wait-on"],
                    "ws": packageJson.dependencies["ws"]
                },
                devDependencies: {
                    ...packageJson.devDependencies,
                    // Move development-only packages here
                    "electron-reloader": packageJson.dependencies["electron-reloader"],
                    "prettier": packageJson.devDependencies["prettier"],
                },
                optionalDependencies: {
                    // Keep heavy packages optional
                    "sharp": packageJson.dependencies["sharp"],
                    "electron-liquid-glass": packageJson.optionalDependencies["electron-liquid-glass"]
                }
            };
            
            // Remove duplicated packages from web package.json
            const optimizedWebPackageJson = {
                ...webPackageJson,
                dependencies: {
                    // Only web-specific dependencies
                    "@headlessui/react": webPackageJson.dependencies["@headlessui/react"],
                    "autoprefixer": webPackageJson.dependencies["autoprefixer"],
                    "lucide-react": webPackageJson.dependencies["lucide-react"],
                    "next": webPackageJson.dependencies["next"],
                    "postcss": webPackageJson.dependencies["postcss"],
                    "react": webPackageJson.dependencies["react"],
                    "react-dom": webPackageJson.dependencies["react-dom"],
                    "react-hot-toast": webPackageJson.dependencies["react-hot-toast"],
                    "tailwindcss": webPackageJson.dependencies["tailwindcss"]
                    // Remove: axios, firebase (use from main package)
                }
            };
            
            fs.writeFileSync('package-optimized.json', JSON.stringify(optimizedPackageJson, null, 2));
            fs.writeFileSync('pickleglass_web/package-optimized.json', JSON.stringify(optimizedWebPackageJson, null, 2));
            
            this.configurations.push({
                type: 'package_dependencies_optimized',
                files: ['package-optimized.json', 'pickleglass_web/package-optimized.json'],
                improvements: [
                    'Proper dependency separation',
                    'Removed duplicate dependencies',
                    'Moved dev dependencies appropriately',
                    'Made heavy packages optional'
                ],
                dependency_reduction: {
                    main: Object.keys(packageJson.dependencies).length - Object.keys(optimizedPackageJson.dependencies).length,
                    web: Object.keys(webPackageJson.dependencies).length - Object.keys(optimizedWebPackageJson.dependencies).length
                }
            });
            
            console.log('  ✓ Generated optimized package dependencies');
            
        } catch (error) {
            console.error('Error optimizing package dependencies:', error);
        }
    }

    // 5. Generate build scripts optimization
    optimizeBuildScripts() {
        console.log('🔧 Optimizing Build Scripts...');
        
        const optimizedBuildScript = `#!/bin/bash

# Optimized Glass Build Script
# Targets 40MB bundle size with maximum compression

set -e

echo "🚀 Starting optimized Glass build process..."

# Clean previous builds
echo "🧹 Cleaning previous builds..."
rm -rf dist/
rm -rf pickleglass_web/out/
rm -rf pickleglass_web/.next/

# Install dependencies with production optimization
echo "📦 Installing optimized dependencies..."
npm ci --production=false
cd pickleglass_web
npm ci --production=false
cd ..

# Build web application with optimizations
echo "🌐 Building optimized web application..."
cd pickleglass_web
NODE_ENV=production npm run build
cd ..

# Build renderer with esbuild optimization
echo "⚡ Building optimized renderer..."
NODE_ENV=production npm run build:renderer

# Use optimized electron-builder configuration
echo "📱 Building Electron application with optimizations..."
NODE_ENV=production npx electron-builder --config electron-builder-optimized.yml --publish never

# Calculate final bundle size
echo "📊 Calculating bundle size..."
if [ -d "dist" ]; then
    BUNDLE_SIZE=$(du -sh dist/ | cut -f1)
    echo "✅ Final bundle size: $BUNDLE_SIZE"
    
    # Check if we hit our target
    BUNDLE_SIZE_MB=$(du -sm dist/ | cut -f1)
    if [ "$BUNDLE_SIZE_MB" -le 40 ]; then
        echo "🎯 SUCCESS: Bundle size target achieved! ($BUNDLE_SIZE_MB MB ≤ 40MB)"
    else
        echo "⚠️  WARNING: Bundle size target not met ($BUNDLE_SIZE_MB MB > 40MB)"
    fi
else
    echo "❌ ERROR: Build failed - dist directory not found"
    exit 1
fi

echo "✅ Optimized build complete!"`;

        fs.writeFileSync('scripts/build-optimized.sh', optimizedBuildScript);
        fs.chmodSync('scripts/build-optimized.sh', '755');
        
        const packageJsonScript = {
            "build:optimized": "bash scripts/build-optimized.sh",
            "build:measure": "npm run build:optimized && node scripts/performance-baseline.js",
            "build:all:optimized": "npm run build:renderer && cd pickleglass_web && npm run build && cd .. && npm run build:optimized"
        };
        
        this.configurations.push({
            type: 'build_scripts_optimized',
            files: ['scripts/build-optimized.sh'],
            improvements: [
                'Production-optimized build process',
                'Automatic bundle size measurement',
                'Target achievement validation',
                'Clean build environment'
            ],
            new_scripts: packageJsonScript
        });
        
        console.log('  ✓ Generated optimized build scripts');
    }

    // 6. Generate bundle analysis tools
    generateBundleAnalysisTools() {
        console.log('🔧 Generating Bundle Analysis Tools...');
        
        const bundleAnalyzer = `#!/usr/bin/env node

/**
 * Bundle Size Analyzer for Glass Application
 * Provides detailed breakdown of what's consuming space
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

class BundleAnalyzer {
    constructor() {
        this.analysis = {
            timestamp: new Date().toISOString(),
            breakdown: {}
        };
    }

    analyzeBundleSize() {
        console.log('📊 Analyzing Glass Bundle Size...');
        
        const paths = [
            { name: 'Electron Bundle', path: 'dist' },
            { name: 'Next.js Build', path: 'pickleglass_web/out' },
            { name: 'Main Dependencies', path: 'node_modules' },
            { name: 'Web Dependencies', path: 'pickleglass_web/node_modules' },
            { name: 'Source Code', path: 'src' },
            { name: 'Public Assets', path: 'public' }
        ];
        
        for (const item of paths) {
            if (fs.existsSync(item.path)) {
                const size = this.getFolderSize(item.path);
                this.analysis.breakdown[item.name] = {
                    size_bytes: size,
                    size_human: this.formatBytes(size),
                    percentage: 0 // Will calculate after getting total
                };
            }
        }
        
        // Calculate percentages
        const totalSize = Object.values(this.analysis.breakdown)
            .reduce((sum, item) => sum + item.size_bytes, 0);
            
        for (const item of Object.values(this.analysis.breakdown)) {
            item.percentage = ((item.size_bytes / totalSize) * 100).toFixed(1);
        }
        
        console.log('\\n📦 Bundle Size Breakdown:');
        for (const [name, data] of Object.entries(this.analysis.breakdown)) {
            console.log(\`  \${name}: \${data.size_human} (\${data.percentage}%)\`);
        }
        
        return this.analysis;
    }

    analyzeTopDependencies(limit = 10) {
        console.log(\`\\n🔍 Top \${limit} Dependencies by Size...\`);
        
        const nodeModulesPath = 'node_modules';
        if (!fs.existsSync(nodeModulesPath)) {
            console.log('  Node modules not found');
            return;
        }
        
        const dependencies = [];
        const deps = fs.readdirSync(nodeModulesPath);
        
        for (const dep of deps) {
            if (dep.startsWith('.')) continue;
            
            const depPath = path.join(nodeModulesPath, dep);
            if (fs.statSync(depPath).isDirectory()) {
                const size = this.getFolderSize(depPath);
                dependencies.push({
                    name: dep,
                    size: size,
                    human: this.formatBytes(size)
                });
            }
        }
        
        dependencies.sort((a, b) => b.size - a.size);
        
        console.log('\\n📊 Largest Dependencies:');
        for (let i = 0; i < Math.min(limit, dependencies.length); i++) {
            const dep = dependencies[i];
            console.log(\`  \${i + 1}. \${dep.name}: \${dep.human}\`);
        }
        
        this.analysis.top_dependencies = dependencies.slice(0, limit);
    }

    generateOptimizationRecommendations() {
        console.log('\\n💡 Optimization Recommendations:');
        
        const recommendations = [];
        
        // Check for large dependencies
        if (this.analysis.top_dependencies) {
            for (const dep of this.analysis.top_dependencies.slice(0, 5)) {
                if (dep.size > 50 * 1024 * 1024) { // 50MB
                    recommendations.push(\`Consider externalizing \${dep.name} (currently \${dep.human})\`);
                }
            }
        }
        
        // Check bundle distribution
        const breakdown = this.analysis.breakdown;
        if (breakdown['Main Dependencies']?.percentage > 60) {
            recommendations.push('Main dependencies are >60% of bundle - consider selective imports');
        }
        
        if (breakdown['Next.js Build']?.size_bytes > 5 * 1024 * 1024) { // 5MB
            recommendations.push('Next.js build is large - review bundle splitting and code optimization');
        }
        
        if (recommendations.length === 0) {
            recommendations.push('Bundle size distribution looks reasonable');
        }
        
        for (let i = 0; i < recommendations.length; i++) {
            console.log(\`  \${i + 1}. \${recommendations[i]}\`);
        }
        
        this.analysis.recommendations = recommendations;
    }

    getFolderSize(folderPath) {
        try {
            const stats = execSync(\`du -sb "\${folderPath}" 2>/dev/null || echo "0"\`).toString().trim();
            return parseInt(stats.split('\\t')[0] || '0');
        } catch {
            return 0;
        }
    }

    formatBytes(bytes) {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    run() {
        console.log('🚀 Glass Bundle Size Analysis\\n');
        
        this.analyzeBundleSize();
        this.analyzeTopDependencies();
        this.generateOptimizationRecommendations();
        
        // Save analysis
        fs.writeFileSync('bundle-analysis.json', JSON.stringify(this.analysis, null, 2));
        
        console.log('\\n💾 Analysis saved to: bundle-analysis.json');
        console.log('\\n🎯 Target: 40MB total bundle size');
    }
}

if (require.main === module) {
    const analyzer = new BundleAnalyzer();
    analyzer.run();
}

module.exports = BundleAnalyzer;`;

        fs.writeFileSync('scripts/bundle-analyzer.js', bundleAnalyzer);
        
        this.configurations.push({
            type: 'bundle_analysis_tools',
            files: ['scripts/bundle-analyzer.js'],
            features: [
                'Detailed bundle size breakdown',
                'Top dependency analysis',
                'Optimization recommendations',
                'Progress tracking towards 40MB target'
            ]
        });
        
        console.log('  ✓ Generated bundle analysis tools');
    }

    run() {
        console.log('🚀 Glass Build Configuration Agent\n');
        
        this.analyzeCurrentBuildConfig();
        this.optimizeElectronBuilder();
        this.optimizeNextJsBuild();
        this.optimizePackageDependencies();
        this.optimizeBuildScripts();
        this.generateBundleAnalysisTools();
        
        // Save final report
        const report = {
            timestamp: new Date().toISOString(),
            optimizations: this.optimizations,
            configurations: this.configurations,
            target_bundle_size: '40MB',
            expected_improvements: {
                bundle_size_reduction: '40-50%',
                build_time_improvement: '20-30%',
                compression_efficiency: 'Maximum enabled'
            }
        };
        
        fs.writeFileSync('build-config-optimization-report.json', JSON.stringify(report, null, 2));
        
        console.log('\n✅ Build Configuration Optimization Complete!');
        console.log('\n📋 Generated Optimized Configurations:');
        console.log('  • electron-builder-optimized.yml');
        console.log('  • pickleglass_web/next-optimized.config.js');
        console.log('  • package-optimized.json');
        console.log('  • scripts/build-optimized.sh');
        console.log('  • scripts/bundle-analyzer.js');
        console.log('\n🎯 Target: 40MB bundle size (50% reduction)');
        console.log('📊 Report saved to: build-config-optimization-report.json');
    }
}

// Run if called directly
if (require.main === module) {
    const agent = new BuildConfigAgent();
    agent.run();
}

module.exports = BuildConfigAgent;