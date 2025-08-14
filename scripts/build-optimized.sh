#!/bin/bash

# Optimized Glass Build Script
# Targets 40MB bundle size with maximum compression

set -e

echo "🚀 Starting optimized Glass build process..."

# Clean previous builds
echo "🧹 Cleaning previous builds..."
rm -rf dist/
rm -rf mindstream_web/out/
rm -rf mindstream_web/.next/

# Install dependencies with production optimization
echo "📦 Installing optimized dependencies..."
npm ci --production=false
cd mindstream_web
npm ci --production=false
cd ..

# Build web application with optimizations
echo "🌐 Building optimized web application..."
cd mindstream_web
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

echo "✅ Optimized build complete!"