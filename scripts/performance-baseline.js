#!/usr/bin/env node

/**
 * Glass Performance Baseline Measurement Script
 * Establishes current performance metrics for optimization tracking
 */

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

class PerformanceBaseline {
    constructor() {
        this.baseline = {
            timestamp: new Date().toISOString(),
            measurements: {}
        };
    }

    measureBundleSize() {
        try {
            // Measure main dependencies
            const nodeModulesSize = this.getFolderSize('node_modules');
            const webNodeModulesSize = this.getFolderSize('mindstream_web/node_modules');
            const nextBuildSize = this.getFolderSize('mindstream_web/out');
            
            this.baseline.measurements.bundleSize = {
                nodeModules: nodeModulesSize,
                webNodeModules: webNodeModulesSize,
                nextJsBuild: nextBuildSize,
                totalDependencies: nodeModulesSize + webNodeModulesSize,
                target: '40MB'
            };

            console.log('📦 Bundle Size Baseline:');
            console.log(`  Main node_modules: ${this.formatBytes(nodeModulesSize)}`);
            console.log(`  Web node_modules: ${this.formatBytes(webNodeModulesSize)}`);
            console.log(`  Next.js build: ${this.formatBytes(nextBuildSize)}`);
            console.log(`  Total dependencies: ${this.formatBytes(nodeModulesSize + webNodeModulesSize)}`);
            
        } catch (error) {
            console.error('Error measuring bundle size:', error);
        }
    }

    measureStartupTime() {
        try {
            const startupScript = `
                const start = Date.now();
                const { app } = require('electron');
                
                app.on('ready', () => {
                    const startupTime = Date.now() - start;
                    console.log('STARTUP_TIME:', startupTime);
                    app.quit();
                });
            `;
            
            // This would need to be run in actual Electron context
            this.baseline.measurements.startupTime = {
                current: 'TBD - requires Electron execution',
                target: '500ms'
            };
            
            console.log('⚡ Startup Time Baseline: Requires Electron execution context');
            
        } catch (error) {
            console.error('Error measuring startup time:', error);
        }
    }

    analyzeDependencies() {
        try {
            const packageJson = JSON.parse(fs.readFileSync('package.json', 'utf8'));
            const webPackageJson = JSON.parse(fs.readFileSync('mindstream_web/package.json', 'utf8'));
            
            const heavyDependencies = [
                'firebase', 'firebase-admin', '@anthropic-ai/sdk', 
                '@google/generative-ai', 'openai', 'electron', 'sharp'
            ];
            
            this.baseline.measurements.dependencies = {
                main: Object.keys(packageJson.dependencies || {}),
                web: Object.keys(webPackageJson.dependencies || {}),
                heavy: heavyDependencies.filter(dep => 
                    packageJson.dependencies?.[dep] || webPackageJson.dependencies?.[dep]
                ),
                optimization_candidates: [
                    'firebase (web and admin versions)',
                    'AI SDKs (multiple providers)',
                    'sharp (image processing)',
                    'electron dev dependencies in production'
                ]
            };
            
            console.log('🔍 Dependency Analysis:');
            console.log(`  Main dependencies: ${this.baseline.measurements.dependencies.main.length}`);
            console.log(`  Web dependencies: ${this.baseline.measurements.dependencies.web.length}`);
            console.log(`  Heavy packages: ${this.baseline.measurements.dependencies.heavy.join(', ')}`);
            
        } catch (error) {
            console.error('Error analyzing dependencies:', error);
        }
    }

    getFolderSize(folderPath) {
        try {
            if (!fs.existsSync(folderPath)) return 0;
            const stats = execSync(`du -sb "${folderPath}" 2>/dev/null || echo "0"`).toString().trim();
            return parseInt(stats.split('\t')[0] || '0');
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

    saveBaseline() {
        const baselineFile = 'performance-baseline.json';
        fs.writeFileSync(baselineFile, JSON.stringify(this.baseline, null, 2));
        console.log(`\n💾 Baseline saved to: ${baselineFile}`);
    }

    run() {
        console.log('🚀 Glass Performance Baseline Measurement\n');
        
        this.measureBundleSize();
        this.measureStartupTime();
        this.analyzeDependencies();
        this.saveBaseline();
        
        console.log('\n✅ Baseline measurement complete!');
        console.log('\n📋 Optimization Targets:');
        console.log('  • Bundle size: 80MB → 40MB (50% reduction)');
        console.log('  • Memory usage: 50% reduction');
        console.log('  • Startup time: <500ms');
    }
}

// Run if called directly
if (require.main === module) {
    const baseline = new PerformanceBaseline();
    baseline.run();
}

module.exports = PerformanceBaseline;