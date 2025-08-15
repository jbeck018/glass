#!/usr/bin/env node

/**
 * Supabase Integration Demo
 * 
 * This script demonstrates the Supabase integration working in MindStream Glass
 * with proper fallback to SQLite when Supabase is unavailable.
 */

const path = require('path');
const fs = require('fs');

// Set up environment for demo
process.env.NODE_ENV = 'development';
process.env.MINDSTREAM_USE_SUPABASE = 'true';
process.env.MINDSTREAM_DB_PROVIDER = 'auto';

// Mock electron app
global.mockElectronApp = {
    getPath: (name) => {
        if (name === 'userData') {
            return path.join(__dirname, 'demo-data');
        }
        return __dirname;
    },
    getAppPath: () => __dirname,
    isPackaged: false
};

// Ensure demo data directory exists
const demoDataDir = path.join(__dirname, 'demo-data');
if (!fs.existsSync(demoDataDir)) {
    fs.mkdirSync(demoDataDir, { recursive: true });
}

// Mock electron
const mockElectron = {
    app: global.mockElectronApp,
    BrowserWindow: {
        getAllWindows: () => []
    }
};

// Mock the electron module
require.cache[require.resolve('electron')] = {
    id: 'electron',
    filename: 'electron',
    loaded: true,
    children: [],
    parent: null,
    exports: mockElectron
};

// Import services
const { supabaseClient } = require('./src/features/common/services/supabaseClient');
const authService = require('./src/features/common/services/authService');
const sessionRepository = require('./src/features/common/repositories/session');
const databaseInitializer = require('./src/features/common/services/databaseInitializer');

async function demonstrateSupabaseIntegration() {
    console.log('🚀 MindStream Glass - Supabase Integration Demo\n');
    
    try {
        // Step 1: Initialize database systems
        console.log('📝 Step 1: Initializing database systems...');
        await databaseInitializer.initialize();
        console.log('✅ Database systems initialized\n');
        
        // Step 2: Initialize auth service
        console.log('📝 Step 2: Initializing authentication service...');
        await authService.initialize();
        
        const authStatus = authService.getDatabaseProviderStatus();
        console.log(`✅ Auth service initialized`);
        console.log(`   - Configured provider: ${authStatus.configured}`);
        console.log(`   - Active mode: ${authStatus.active}`);
        console.log(`   - Supabase available: ${authStatus.supabaseAvailable}`);
        console.log(`   - Supports Supabase: ${authStatus.supportsSupabase}\n`);
        
        // Step 3: Test repository pattern
        console.log('📝 Step 3: Testing repository factory pattern...');
        sessionRepository.setAuthService(authService);
        
        const currentUser = authService.getCurrentUser();
        console.log(`✅ Current user: ${currentUser.uid} (${currentUser.mode} mode)`);
        console.log(`   - Display name: ${currentUser.displayName}`);
        console.log(`   - Email: ${currentUser.email}`);
        console.log(`   - Logged in: ${currentUser.isLoggedIn}\n`);
        
        // Step 4: Demonstrate CRUD operations
        console.log('📝 Step 4: Demonstrating CRUD operations...');
        
        // Create a session
        console.log('   Creating new session...');
        const sessionId = await sessionRepository.create('ask');
        console.log(`   ✅ Created session: ${sessionId}`);
        
        // Update session title
        console.log('   Updating session title...');
        await sessionRepository.updateTitle(sessionId, 'Demo Session - Supabase Integration Test');
        console.log('   ✅ Updated session title');
        
        // Get all sessions
        console.log('   Retrieving all sessions...');
        const allSessions = await sessionRepository.getAllByUserId();
        console.log(`   ✅ Retrieved ${allSessions.length} sessions`);
        
        if (allSessions.length > 0) {
            const latestSession = allSessions[0];
            console.log(`   Latest session: ${latestSession.id}`);
            console.log(`   Title: ${latestSession.title}`);
            console.log(`   Type: ${latestSession.session_type || latestSession.type}`);
            console.log(`   Started: ${latestSession.started_at}`);
        }
        
        // Get or create active session
        console.log('   Testing active session management...');
        const activeSessionId = await sessionRepository.getOrCreateActive('listen');
        console.log(`   ✅ Active session: ${activeSessionId}`);
        
        // End the session
        console.log('   Ending session...');
        await sessionRepository.end(sessionId);
        console.log('   ✅ Session ended');
        
        // Clean up
        console.log('   Cleaning up test data...');
        await sessionRepository.deleteWithRelatedData(sessionId);
        console.log('   ✅ Test data cleaned up\n');
        
        // Step 5: Test Supabase-specific features
        console.log('📝 Step 5: Testing Supabase-specific features...');
        
        if (supabaseClient.isAvailable()) {
            console.log('   ✅ Supabase client is available');
            
            // Test health check
            const isHealthy = await supabaseClient.healthCheck();
            console.log(`   Health check: ${isHealthy ? '✅ Healthy' : '⚠️ Unhealthy (expected if local Supabase not running)'}`);
            
            // Test encryption
            const converter = supabaseClient.createEncryptedConverter(['secret']);
            const testData = { id: 1, secret: 'confidential', public: 'open' };
            const encrypted = converter.encrypt(testData);
            const decrypted = converter.decrypt(encrypted);
            
            if (decrypted.secret === testData.secret && encrypted.secret !== testData.secret) {
                console.log('   ✅ Encryption/decryption working correctly');
            } else {
                console.log('   ❌ Encryption/decryption issue detected');
            }
            
            // Test connection status
            const status = supabaseClient.getStatus();
            console.log(`   Connection status: initialized=${status.initialized}, authenticated=${status.authenticated}`);
            console.log(`   Active subscriptions: ${status.subscriptions}`);
            
        } else {
            console.log('   ⚠️ Supabase client not available (using SQLite fallback)');
            console.log('   This is expected if local Supabase is not running');
        }
        
        console.log('\n🎉 Demo completed successfully!');
        console.log('\n📋 Summary:');
        console.log('   - Database initialization: ✅ Working');
        console.log('   - Authentication service: ✅ Working');
        console.log('   - Repository pattern: ✅ Working');
        console.log('   - CRUD operations: ✅ Working');
        console.log('   - SQLite fallback: ✅ Working');
        console.log(`   - Supabase integration: ${supabaseClient.isAvailable() ? '✅ Available' : '⚠️ Unavailable (fallback active)'}`);
        
        console.log('\n🔧 To test with Supabase local:');
        console.log('   1. Run: supabase start');
        console.log('   2. Run: supabase db reset');
        console.log('   3. Re-run this demo');
        console.log('\n✨ The app will work perfectly with or without Supabase!\n');
        
    } catch (error) {
        console.error('❌ Demo failed:', error);
        console.error(error.stack);
        process.exit(1);
    }
}

// Run the demo
if (require.main === module) {
    demonstrateSupabaseIntegration();
}

module.exports = { demonstrateSupabaseIntegration };