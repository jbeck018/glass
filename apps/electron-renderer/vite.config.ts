import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  
  // Build configuration for Electron renderer
  build: {
    outDir: '../../public/build',
    emptyOutDir: false,
    target: 'esnext',
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: true,
        drop_debugger: true,
        pure_funcs: ['console.log', 'console.debug'],
      },
      mangle: {
        safari10: true,
      },
    },
    rollupOptions: {
      input: {
        header: path.resolve(__dirname, 'src/header.html'),
        content: path.resolve(__dirname, 'src/content.html'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: (chunkInfo) => {
          // Create shared chunks for common dependencies
          if (chunkInfo.facadeModuleId) {
            if (chunkInfo.facadeModuleId.includes('react')) {
              return 'shared-react-[hash].js';
            }
            if (chunkInfo.facadeModuleId.includes('@tanstack')) {
              return 'shared-tanstack-[hash].js';
            }
            if (chunkInfo.facadeModuleId.includes('@radix-ui')) {
              return 'shared-radix-[hash].js';
            }
          }
          return 'shared-[name]-[hash].js';
        },
        assetFileNames: (assetInfo) => {
          // Keep HTML files at root level, not in subdirectories
          if (assetInfo.name?.endsWith('.html')) {
            return '[name].[ext]';
          }
          return '[name].[ext]';
        },
        manualChunks: {
          // Split vendor dependencies into separate chunks
          'vendor-react': ['react', 'react-dom'],
          'vendor-tanstack': ['@tanstack/react-query', '@tanstack/react-query-devtools'],
          'vendor-radix': [
            '@radix-ui/react-dialog',
            '@radix-ui/react-dropdown-menu', 
            '@radix-ui/react-popover',
            '@radix-ui/react-select',
            '@radix-ui/react-separator',
            '@radix-ui/react-slot',
            '@radix-ui/react-switch',
            '@radix-ui/react-tabs',
            '@radix-ui/react-tooltip'
          ],
          'vendor-utils': ['clsx', 'class-variance-authority', 'tailwind-merge'],
        },
      },
      external: ['electron'],
    },
  },

  // Development server configuration
  server: {
    port: 5173,
    host: true,
  },

  // Path resolution for imports
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@/components': path.resolve(__dirname, 'src/components'),
      '@/hooks': path.resolve(__dirname, 'src/hooks'),
      '@/store': path.resolve(__dirname, 'src/store'),
      '@/styles': path.resolve(__dirname, 'src/styles'),
      '@/types': path.resolve(__dirname, 'src/types'),
    },
  },

  // Optimize dependencies
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'valtio',
      '@tanstack/react-query',
      '@tanstack/react-virtual',
    ],
    exclude: [
      // Exclude development-only dependencies from pre-bundling
      '@tanstack/react-query-devtools'
    ],
  },

  // Enable experimental features for better tree shaking
  experimental: {
    renderBuiltUrl(filename, { hostType }) {
      if (hostType === 'js') {
        return { js: `/${filename}` };
      } else {
        return { relative: true };
      }
    },
  },

  // Define global variables for Electron environment
  define: {
    global: 'globalThis',
  },

  // CSS configuration
  css: {
    postcss: './postcss.config.js',
  },
});