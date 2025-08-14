#!/usr/bin/env node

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
        
        console.log('\n📦 Bundle Size Breakdown:');
        for (const [name, data] of Object.entries(this.analysis.breakdown)) {
            console.log(`  ${name}: ${data.size_human} (${data.percentage}%)`);
        }
        
        return this.analysis;
    }

    analyzeTopDependencies(limit = 10) {
        console.log(`\n🔍 Top ${limit} Dependencies by Size...`);
        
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
        
        console.log('\n📊 Largest Dependencies:');
        for (let i = 0; i < Math.min(limit, dependencies.length); i++) {
            const dep = dependencies[i];
            console.log(`  ${i + 1}. ${dep.name}: ${dep.human}`);
        }
        
        this.analysis.top_dependencies = dependencies.slice(0, limit);
    }

    generateOptimizationRecommendations() {
        console.log('\n💡 Optimization Recommendations:');
        
        const recommendations = [];
        
        // Check for large dependencies
        if (this.analysis.top_dependencies) {
            for (const dep of this.analysis.top_dependencies.slice(0, 5)) {
                if (dep.size > 50 * 1024 * 1024) { // 50MB
                    recommendations.push(`Consider externalizing ${dep.name} (currently ${dep.human})`);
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
            console.log(`  ${i + 1}. ${recommendations[i]}`);
        }
        
        this.analysis.recommendations = recommendations;
    }

    getFolderSize(folderPath) {
        try {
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

    run() {
        console.log('🚀 Glass Bundle Size Analysis\n');
        
        this.analyzeBundleSize();
        this.analyzeTopDependencies();
        this.generateOptimizationRecommendations();
        
        // Save analysis
        fs.writeFileSync('bundle-analysis.json', JSON.stringify(this.analysis, null, 2));
        
        console.log('\n💾 Analysis saved to: bundle-analysis.json');
        console.log('\n🎯 Target: 40MB total bundle size');
    }
}

if (require.main === module) {
    const analyzer = new BundleAnalyzer();
    analyzer.run();
}

module.exports = BundleAnalyzer;