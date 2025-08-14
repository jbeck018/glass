/** @type {import('next').NextConfig} */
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
                        test: /[\\/]node_modules[\\/]/,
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

module.exports = nextConfig;