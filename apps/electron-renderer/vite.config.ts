import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  plugins: [react()],
  
  // Build configuration for Electron renderer
  build: {
    outDir: '../../public/build',
    emptyOutDir: false,
    rollupOptions: {
      input: {
        header: path.resolve(__dirname, 'src/header.html'),
        content: path.resolve(__dirname, 'src/content.html'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: '[name]-[hash].js',
        assetFileNames: (assetInfo) => {
          // Keep HTML files at root level, not in subdirectories
          if (assetInfo.name?.endsWith('.html')) {
            return '[name].[ext]';
          }
          return '[name].[ext]';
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