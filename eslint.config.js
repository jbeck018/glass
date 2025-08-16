/**
 * ESLint Configuration (Modern Flat Config)
 * Supports JavaScript, TypeScript, and React files
 * Configured for Electron, Node.js, and Browser environments
 */

const js = require('@eslint/js');
const typescript = require('@typescript-eslint/eslint-plugin');
const typescriptParser = require('@typescript-eslint/parser');

// Ensure we have all required TypeScript configs
if (!typescript.configs || !typescript.configs.recommended) {
  console.warn('TypeScript ESLint plugin configs not found, using basic rules');
}

// Common globals for all environments
const commonGlobals = {
  // Console and debugging
  console: 'readonly',
  
  // Timers (available in both Node.js and browsers)
  setTimeout: 'readonly',
  clearTimeout: 'readonly',
  setInterval: 'readonly',
  clearInterval: 'readonly',
  setImmediate: 'readonly',
  clearImmediate: 'readonly',
  
  // Error and performance
  Error: 'readonly',
  performance: 'readonly',
  
  // Jest globals
  describe: 'readonly',
  it: 'readonly',
  test: 'readonly',
  expect: 'readonly',
  jest: 'readonly',
  beforeEach: 'readonly',
  afterEach: 'readonly',
  beforeAll: 'readonly',
  afterAll: 'readonly',
  fail: 'readonly',
};

// Node.js specific globals
const nodeGlobals = {
  ...commonGlobals,
  // Node.js runtime
  process: 'readonly',
  global: 'readonly',
  Buffer: 'readonly',
  __dirname: 'readonly',
  __filename: 'readonly',
  exports: 'writable',
  module: 'writable',
  require: 'readonly',
  
  // Node.js modules and APIs that might be used globally
  URL: 'readonly',
  URLSearchParams: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
};

// Browser specific globals
const browserGlobals = {
  ...commonGlobals,
  // Window and document
  window: 'readonly',
  document: 'readonly',
  navigator: 'readonly',
  location: 'readonly',
  history: 'readonly',
  screen: 'readonly',
  
  // Web APIs
  fetch: 'readonly',
  Request: 'readonly',
  Response: 'readonly',
  Headers: 'readonly',
  URL: 'readonly',
  URLSearchParams: 'readonly',
  FormData: 'readonly',
  File: 'readonly',
  FileReader: 'readonly',
  FileList: 'readonly',
  Blob: 'readonly',
  ArrayBuffer: 'readonly',
  ReadableStream: 'readonly',
  WritableStream: 'readonly',
  TransformStream: 'readonly',
  
  // DOM types and elements
  Element: 'readonly',
  HTMLElement: 'readonly',
  HTMLDivElement: 'readonly',
  HTMLInputElement: 'readonly',
  HTMLButtonElement: 'readonly',
  HTMLFormElement: 'readonly',
  HTMLTextAreaElement: 'readonly',
  HTMLSelectElement: 'readonly',
  HTMLOptionElement: 'readonly',
  HTMLParagraphElement: 'readonly',
  HTMLHeadingElement: 'readonly',
  HTMLAnchorElement: 'readonly',
  HTMLImageElement: 'readonly',
  HTMLCanvasElement: 'readonly',
  HTMLVideoElement: 'readonly',
  HTMLAudioElement: 'readonly',
  Node: 'readonly',
  NodeList: 'readonly',
  HTMLCollection: 'readonly',
  
  // Events
  Event: 'readonly',
  EventTarget: 'readonly',
  CustomEvent: 'readonly',
  MouseEvent: 'readonly',
  KeyboardEvent: 'readonly',
  FocusEvent: 'readonly',
  InputEvent: 'readonly',
  SubmitEvent: 'readonly',
  
  // Storage
  localStorage: 'readonly',
  sessionStorage: 'readonly',
  
  // Crypto and encoding
  crypto: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
  atob: 'readonly',
  btoa: 'readonly',
  
  // WebSocket and communication
  WebSocket: 'readonly',
  MessageChannel: 'readonly',
  MessagePort: 'readonly',
  BroadcastChannel: 'readonly',
  
  // Observers
  MutationObserver: 'readonly',
  IntersectionObserver: 'readonly',
  ResizeObserver: 'readonly',
  PerformanceObserver: 'readonly',
  
  // Other APIs
  AbortController: 'readonly',
  AbortSignal: 'readonly',
  structuredClone: 'readonly',
};

// Electron specific globals
const electronGlobals = {
  ...nodeGlobals,
  ...browserGlobals,
  // Electron main process
  app: 'readonly',
  ipcMain: 'readonly',
  BrowserWindow: 'readonly',
  Menu: 'readonly',
  MenuItem: 'readonly',
  dialog: 'readonly',
  shell: 'readonly',
  nativeTheme: 'readonly',
  globalShortcut: 'readonly',
  powerMonitor: 'readonly',
  powerSaveBlocker: 'readonly',
  
  // Electron renderer process
  ipcRenderer: 'readonly',
  contextBridge: 'readonly',
  webFrame: 'readonly',
  
  // Electron common
  clipboard: 'readonly',
  crashReporter: 'readonly',
  nativeImage: 'readonly',
};

module.exports = [
  // Base configuration for all files
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'build/**',
      'public/build/**',
      '*.min.js',
      'coverage/**',
      '.next/**',
      'electron-builder-*.yml',
      'functions/node_modules/**',
      'mindstream_web/node_modules/**',
      'mindstream_web/.next/**',
      'mindstream_web/out/**',
      'packages/**/dist/**',
      'apps/**/dist/**',
      'data/**',
      'traildepot/**',
      'migrations/**',
      'supabase/**',
      'terraform/**',
    ],
  },
  
  // JavaScript files - Main/Node.js environment
  {
    files: [
      'src/**/*.js', 
      'src/**/*.mjs', 
      'src/**/*.cjs',
      'scripts/**/*.js',
      'tests/**/*.js',
      'jest.config.js',
      'babel.config.js',
      'build*.js',
      'compile*.js'
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: electronGlobals,
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
      'prefer-const': 'error',
      'no-var': 'error',
      'no-undef': 'error',
    },
  },
  
  // JavaScript files - Backend/Node.js environment (Express/Node servers)
  {
    files: [
      'mindstream_web/backend_node/**/*.js',
      'mindstream_web/middleware/**/*.js',
      'mindstream_web/routes/**/*.js'
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: nodeGlobals,
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
      'prefer-const': 'error',
      'no-var': 'error',
      'no-undef': 'error',
    },
  },
  
  // JavaScript files - Web/Browser environment (Next.js frontend)
  {
    files: [
      'mindstream_web/app/**/*.js', 
      'mindstream_web/app/**/*.jsx',
      'mindstream_web/components/**/*.js',
      'mindstream_web/components/**/*.jsx',
      'apps/electron-renderer/**/*.js',
      'apps/electron-renderer/**/*.jsx'
    ],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: browserGlobals,
      parserOptions: {
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
      'prefer-const': 'error',
      'no-var': 'error',
      'no-undef': 'error',
    },
  },
  
  // JavaScript files - Packages/Libraries
  {
    files: ['packages/**/*.js', 'packages/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: nodeGlobals,
    },
    rules: {
      ...js.configs.recommended.rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'off',
      'prefer-const': 'error',
      'no-var': 'error',
      'no-undef': 'error',
    },
  },
  
  // TypeScript files - Main/Electron environment
  {
    files: [
      'src/**/*.ts',
      'apps/electron-main/**/*.ts',
      'scripts/**/*.ts'
    ],
    languageOptions: {
      parser: typescriptParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: electronGlobals,
      parserOptions: {
        project: null, // Disable type-aware linting for performance
        ecmaFeatures: {
          jsx: false,
        },
      },
    },
    plugins: {
      '@typescript-eslint': typescript,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...(typescript.configs?.recommended?.rules || {}),
      
      // Override JavaScript rules for TypeScript
      'no-unused-vars': 'off',
      'no-undef': 'off', // TypeScript handles this
      '@typescript-eslint/no-unused-vars': ['error', { 
        argsIgnorePattern: '^_', 
        varsIgnorePattern: '^_',
        ignoreRestSiblings: true
      }],
      
      // TypeScript specific rules
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/no-require-imports': 'off', // Allow require() for Electron
      '@typescript-eslint/no-var-requires': 'off', // Allow require() for Electron
      
      // General rules
      'prefer-const': 'error',
      'no-var': 'error',
      'no-console': 'off',
    },
  },
  
  // TypeScript files - Web/Browser environment
  {
    files: [
      'mindstream_web/**/*.ts',
      'mindstream_web/**/*.tsx',
      'apps/electron-renderer/**/*.ts',
      'apps/electron-renderer/**/*.tsx',
      'apps/web-dashboard/**/*.ts',
      'apps/web-dashboard/**/*.tsx'
    ],
    languageOptions: {
      parser: typescriptParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: browserGlobals,
      parserOptions: {
        project: null, // Disable type-aware linting for performance
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    plugins: {
      '@typescript-eslint': typescript,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...(typescript.configs?.recommended?.rules || {}),
      
      // Override JavaScript rules for TypeScript
      'no-unused-vars': 'off',
      'no-undef': 'off', // TypeScript handles this
      '@typescript-eslint/no-unused-vars': ['error', { 
        argsIgnorePattern: '^_', 
        varsIgnorePattern: '^_',
        ignoreRestSiblings: true
      }],
      
      // TypeScript specific rules
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      '@typescript-eslint/no-require-imports': 'error', // Disallow require() in browser code
      
      // General rules
      'prefer-const': 'error',
      'no-var': 'error',
      'no-console': 'off',
    },
  },
  
  // TypeScript files - Packages/Libraries
  {
    files: ['packages/**/*.ts', 'packages/**/*.tsx'],
    languageOptions: {
      parser: typescriptParser,
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: nodeGlobals,
      parserOptions: {
        project: null, // Disable type-aware linting for performance
      },
    },
    plugins: {
      '@typescript-eslint': typescript,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...(typescript.configs?.recommended?.rules || {}),
      
      // Override JavaScript rules for TypeScript
      'no-unused-vars': 'off',
      'no-undef': 'off', // TypeScript handles this
      '@typescript-eslint/no-unused-vars': ['error', { 
        argsIgnorePattern: '^_', 
        varsIgnorePattern: '^_',
        ignoreRestSiblings: true
      }],
      
      // TypeScript specific rules
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/explicit-module-boundary-types': 'off',
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-non-null-assertion': 'warn',
      
      // General rules
      'prefer-const': 'error',
      'no-var': 'error',
      'no-console': 'off',
    },
  },
  
  // Test files specific configuration
  {
    files: [
      '**/*.test.{js,ts,jsx,tsx}', 
      '**/__tests__/**/*.{js,ts,jsx,tsx}', 
      '**/tests/**/*.{js,ts,jsx,tsx}',
      'jest.config.js',
      'jest.setup.js'
    ],
    languageOptions: {
      globals: {
        ...electronGlobals,
        // Additional Jest globals
        jest: 'readonly',
        describe: 'readonly',
        it: 'readonly',
        test: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        fail: 'readonly',
        pending: 'readonly',
        spyOn: 'readonly',
        xdescribe: 'readonly',
        xit: 'readonly',
        fit: 'readonly',
        fdescribe: 'readonly',
      },
    },
    rules: {
      // Allow console in tests
      'no-console': 'off',
      // Allow any in tests
      '@typescript-eslint/no-explicit-any': 'off',
      // Allow unused expressions in tests (for expect statements)
      'no-unused-expressions': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
      // Allow require() in tests
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-var-requires': 'off',
      // More lenient for tests
      '@typescript-eslint/no-non-null-assertion': 'off',
      'no-undef': 'off',
    },
  },
  
  // Configuration files
  {
    files: [
      '*.config.{js,ts}',
      '*.config.*.{js,ts}',
      'webpack.config.js',
      'rollup.config.js',
      'vite.config.ts',
      'next.config.js',
      'tailwind.config.js',
      'postcss.config.js',
      '**/tailwind.config.js',
      '**/postcss.config.js',
      '**/next.config.js',
      '**/vite.config.ts',
      'babel.config.js',
      'electron-builder*.yml',
      'notarize.js'
    ],
    languageOptions: {
      globals: nodeGlobals,
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      '@typescript-eslint/no-var-requires': 'off',
      'no-undef': 'off',
    },
  },
];