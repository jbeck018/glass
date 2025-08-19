const { notarize } = require('@electron/notarize');

/**
 * Electron Builder Configuration for MindStream Glass
 * Production-ready distribution setup with code signing and auto-updates
 */
module.exports = {
  appId: 'com.mindstream.glass',
  productName: 'MindStream Glass',
  copyright: 'Copyright © 2024 MindStream Team',
  
  // Main entry point
  main: 'src/loader.js',
  
  // Directories
  directories: {
    output: 'dist',
    buildResources: 'build-resources'
  },

  // Files to include in the build
  files: [
    'src/**/*',
    'package.json',
    'mindstream_web/out/**/*',
    'mindstream_web/backend_node/**/*',
    '!src/**/*.{ts,tsx}',
    '!src/**/test/**',
    '!src/**/*.test.{js,ts}',
    '!src/**/*.spec.{js,ts}',
    '!src/**/*.map',
    '!**/node_modules/.cache/**',
    '!**/node_modules/**/test/**',
    '!**/node_modules/**/tests/**',
    '!**/node_modules/**/*.md',
    '!**/node_modules/**/*.ts',
    '!**/node_modules/**/*.d.ts',
    '!**/node_modules/**/docs/**',
    '!**/node_modules/**/examples/**',
    '!**/node_modules/**/coverage/**',
    '!**/.git/**',
    '!**/.DS_Store',
    '!**/.env*',
    '!**/coverage/**',
    '!**/dist/**',
    '!**/docs/**',
    '!**/tests/**',
    '!**/terraform/**',
    '!**/scripts/**'
  ],

  // Extra resources
  extraResources: [
    {
      from: 'mindstream_web/out',
      to: 'web',
      filter: ['**/*', '!**/*.map']
    }
  ],

  // ASAR configuration
  asarUnpack: [
    '**/node_modules/sharp/**/*',
    '**/node_modules/better-sqlite3/**/*',
    '**/node_modules/@electric-sql/**/*',
    '**/node_modules/keytar/**/*'
  ],

  // Compression
  compression: 'maximum',

  // Build configurations per platform
  mac: {
    category: 'public.app-category.productivity',
    icon: 'build-resources/icon.icns',
    minimumSystemVersion: '11.0',
    hardenedRuntime: true,
    gatekeeperAssess: false,
    entitlements: 'build-resources/entitlements.mac.plist',
    entitlementsInherit: 'build-resources/entitlements.mac.plist',
    notarize: false, // Will be enabled via environment variables
    target: [
      {
        target: 'dmg',
        arch: ['universal']
      },
      {
        target: 'zip',
        arch: ['universal']
      }
    ]
  },

  dmg: {
    title: 'MindStream Glass ${version}',
    icon: 'build-resources/icon.icns',
    background: 'build-resources/dmg-background.png',
    window: {
      width: 540,
      height: 380
    },
    contents: [
      {
        x: 140,
        y: 220
      },
      {
        x: 400,
        y: 220,
        type: 'link',
        path: '/Applications'
      }
    ]
  },

  win: {
    icon: 'build-resources/icon.ico',
    publisherName: 'MindStream Team',
    requestedExecutionLevel: 'asInvoker',
    target: [
      {
        target: 'nsis',
        arch: ['x64']
      },
      {
        target: 'portable',
        arch: ['x64']
      },
      {
        target: 'msi',
        arch: ['x64']
      }
    ]
  },

  nsis: {
    oneClick: false,
    perMachine: false,
    allowToChangeInstallationDirectory: true,
    deleteAppDataOnUninstall: true,
    createDesktopShortcut: 'always',
    createStartMenuShortcut: true,
    shortcutName: 'MindStream Glass',
    installerIcon: 'build-resources/icon.ico',
    uninstallerIcon: 'build-resources/icon.ico',
    installerHeaderIcon: 'build-resources/icon.ico',
    include: 'build-resources/installer.nsh'
  },

  linux: {
    icon: 'build-resources/icon.png',
    category: 'Office',
    synopsis: 'AI-powered contextual assistant for real-time conversations',
    description: 'MindStream Glass provides intelligent, context-aware assistance during meetings, calls, and conversations using advanced AI technology.',
    desktop: {
      Name: 'MindStream Glass',
      Comment: 'AI-powered contextual assistant',
      Keywords: 'ai;assistant;productivity;meetings;conversations',
      StartupWMClass: 'mindstream-glass'
    },
    target: [
      {
        target: 'AppImage',
        arch: ['x64']
      },
      {
        target: 'deb',
        arch: ['x64']
      },
      {
        target: 'rpm',
        arch: ['x64']
      },
      {
        target: 'tar.gz',
        arch: ['x64']
      }
    ]
  },

  // Publishing configuration
  publish: [
    {
      provider: 'github',
      owner: 'mindstream-ai',
      repo: 'glass',
      releaseType: 'release'
    }
  ],

  // Auto-updater configuration
  electronUpdaterCompatibility: '>=2.16',

  // Protocol configuration
  protocols: [
    {
      name: 'MindStream Protocol',
      schemes: ['mindstream']
    }
  ],

  // Forge configuration for additional packaging
  forge: {
    packagerConfig: {
      name: 'MindStream Glass',
      executableName: 'mindstream-glass',
      icon: 'build-resources/icon',
      asar: true,
      prune: true,
      out: 'forge-dist',
      overwrite: true
    }
  },

  // Notarization hook for macOS
  afterSign: async (context) => {
    const { electronPlatformName, appOutDir } = context;
    
    if (electronPlatformName !== 'darwin') {
      return;
    }

    if (!process.env.APPLE_ID || !process.env.APPLE_APP_SPECIFIC_PASSWORD) {
      console.log('Skipping notarization: missing APPLE_ID or APPLE_APP_SPECIFIC_PASSWORD');
      return;
    }

    const appName = context.packager.appInfo.productFilename;
    console.log(`Notarizing ${appName}...`);

    try {
      await notarize({
        appBundleId: 'com.mindstream.glass',
        appPath: `${appOutDir}/${appName}.app`,
        appleId: process.env.APPLE_ID,
        appleIdPassword: process.env.APPLE_APP_SPECIFIC_PASSWORD,
        teamId: process.env.APPLE_TEAM_ID || undefined
      });
      console.log('Notarization completed successfully');
    } catch (error) {
      console.error('Notarization failed:', error);
      throw error;
    }
  }
};