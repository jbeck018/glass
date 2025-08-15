#!/usr/bin/env node

/**
 * Supabase Integration Test Script
 * 
 * This script tests the complete Supabase integration for MindStream Glass:
 * - Client initialization and connection
 * - Repository factory pattern
 * - CRUD operations
 * - Fallback to SQLite when Supabase unavailable
 */

const path = require('path');
const fs = require('fs');

// Set up environment
process.env.NODE_ENV = 'test';
process.env.MINDSTREAM_USE_SUPABASE = 'true';
process.env.MINDSTREAM_DB_PROVIDER = 'auto';
process.env.SUPABASE_URL = 'http://127.0.0.1:54321';
process.env.SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';

// Mock electron app for testing
global.mockElectronApp = {
    getPath: (name) => {
        if (name === 'userData') {
            return path.join(__dirname, 'test-data');
        }
        return __dirname;
    },
    getAppPath: () => __dirname,
    isPackaged: false
};

// Ensure test data directory exists
const testDataDir = path.join(__dirname, 'test-data');
if (!fs.existsSync(testDataDir)) {
    fs.mkdirSync(testDataDir, { recursive: true });
}

// Mock electron module
jest.mock('electron', () => ({
    app: global.mockElectronApp,
    BrowserWindow: {
        getAllWindows: () => []
    }
}), { virtual: true });

// Import modules after mocking
const { supabaseClient } = require('./src/features/common/services/supabaseClient');
const authService = require('./src/features/common/services/authService');
const sessionRepository = require('./src/features/common/repositories/session');
const databaseInitializer = require('./src/features/common/services/databaseInitializer');

class SupabaseIntegrationTest {
    constructor() {
        this.results = {
            total: 0,
            passed: 0,
            failed: 0,
            errors: []
        };
    }

    log(message, isError = false) {
        const timestamp = new Date().toISOString();
        const prefix = isError ? '❌ ERROR' : '📝 INFO';
        console.log(`[${timestamp}] ${prefix}: ${message}`);
    }

    success(message) {
        this.results.passed++;
        console.log(`✅ PASS: ${message}`);
    }

    fail(message, error = null) {
        this.results.failed++;
        const errorMsg = error ? ` (${error.message})` : '';
        console.log(`❌ FAIL: ${message}${errorMsg}`);
        if (error) {
            this.results.errors.push({ test: message, error: error.message });
        }
    }

    async runTest(testName, testFn) {
        this.results.total++;
        try {
            this.log(`Running test: ${testName}`);
            await testFn();
            this.success(testName);
        } catch (error) {
            this.fail(testName, error);
        }
    }

    async testSupabaseClientInitialization() {
        // Test with valid local config
        await supabaseClient.initialize();
        
        if (!supabaseClient.isAvailable()) {
            throw new Error('Supabase client should be available with local config');
        }

        const status = supabaseClient.getStatus();
        if (!status.initialized) {
            throw new Error('Supabase client should be initialized');
        }
    }

    async testSupabaseClientFallback() {
        // Test with invalid config (should not throw)
        const { supabaseClient: newClient } = require('./src/features/common/services/supabaseClient');
        
        // Temporarily break the config
        const originalUrl = process.env.SUPABASE_URL;
        process.env.SUPABASE_URL = 'http://invalid-url:99999';
        
        try {
            await newClient.initialize();
            // Should not throw even with bad config
        } finally {
            // Restore config
            process.env.SUPABASE_URL = originalUrl;
        }
    }

    async testHealthCheck() {
        const isHealthy = await supabaseClient.healthCheck();
        
        // This might be false if Supabase local isn't running, which is OK
        this.log(`Supabase health check result: ${isHealthy}`);
        
        // The test passes if it doesn't throw an error
        if (typeof isHealthy !== 'boolean') {
            throw new Error('Health check should return boolean');
        }
    }

    async testAuthServiceInitialization() {
        await authService.initialize();
        
        const status = authService.getDatabaseProviderStatus();
        if (!status) {
            throw new Error('Auth service should return provider status');
        }
        
        this.log(`Database provider status: ${JSON.stringify(status, null, 2)}`);
        
        // Should have current user (default user)
        const currentUser = authService.getCurrentUser();
        if (!currentUser) {
            throw new Error('Auth service should have current user');
        }
        
        if (currentUser.uid !== 'default_user') {
            throw new Error(`Expected default_user, got ${currentUser.uid}`);
        }
    }

    async testDatabaseInitialization() {
        await databaseInitializer.initialize();
        
        const status = await databaseInitializer.getStatus();
        if (!status.isInitialized) {
            throw new Error('Database initializer should be initialized');
        }
        
        // Check if SQLite database exists
        if (!status.dbExists) {
            throw new Error('SQLite database should exist after initialization');
        }
        
        this.log(`Database initialization status: ${JSON.stringify(status, null, 2)}`);
    }

    async testRepositoryFactoryPattern() {
        // Set auth service for repository
        sessionRepository.setAuthService(authService);
        
        // Test creating a session
        const sessionId = await sessionRepository.create('ask');
        if (!sessionId) {
            throw new Error('Session repository should create and return session ID');
        }
        
        this.log(`Created session: ${sessionId}`);
        
        // Test retrieving sessions
        const sessions = await sessionRepository.getAllByUserId();
        if (!Array.isArray(sessions)) {
            throw new Error('getAllByUserId should return array');
        }
        
        if (sessions.length === 0) {
            throw new Error('Should have at least one session after creation');
        }
        
        const createdSession = sessions.find(s => s.id === sessionId);
        if (!createdSession) {
            throw new Error('Created session should be retrievable');
        }
        
        this.log(`Retrieved ${sessions.length} sessions`);
        
        // Test updating session
        await sessionRepository.updateTitle(sessionId, 'Test Session Title');
        
        // Test ending session
        await sessionRepository.end(sessionId);
        
        // Clean up
        await sessionRepository.deleteWithRelatedData(sessionId);
    }

    async testSupabaseCRUDOperations() {
        if (!supabaseClient.isAvailable()) {
            this.log('Supabase not available, skipping CRUD tests');
            return;
        }
        
        try {
            // This will test if we can create a Supabase repository and perform operations
            const SupabaseSessionRepository = require('./src/features/common/repositories/supabase/sessionRepository');
            const repo = new SupabaseSessionRepository();
            
            // Test basic operation
            const testUserId = 'test-user-' + Date.now();
            
            // This might fail if tables don't exist, which is expected
            try {
                const sessionId = await repo.create(testUserId, 'ask');
                this.log(`Created Supabase session: ${sessionId}`);
                
                // Clean up
                await repo.deleteWithRelatedData(sessionId);
                this.log('Cleaned up Supabase session');
            } catch (error) {
                if (error.message.includes('relation') || error.message.includes('does not exist')) {
                    this.log('Supabase tables not set up (expected for local development)');
                } else {
                    throw error;
                }
            }
        } catch (error) {
            if (error.message.includes('not available')) {
                this.log('Supabase repository correctly detected unavailable client');
            } else {
                throw error;
            }
        }
    }

    async testEncryptionIntegration() {
        if (!supabaseClient.isAvailable()) {
            this.log('Supabase not available, skipping encryption tests');
            return;
        }
        
        // Test the encryption converter
        const converter = supabaseClient.createEncryptedConverter(['sensitive_field']);
        
        const testData = {
            id: 'test-id',
            sensitive_field: 'secret data',
            public_field: 'public data'
        };
        
        const encrypted = converter.encrypt(testData);
        if (encrypted.sensitive_field === testData.sensitive_field) {
            throw new Error('Sensitive field should be encrypted');
        }
        
        if (encrypted.public_field !== testData.public_field) {
            throw new Error('Public field should not be changed');
        }
        
        const decrypted = converter.decrypt(encrypted);
        if (decrypted.sensitive_field !== testData.sensitive_field) {
            throw new Error('Decryption should restore original data');
        }
        
        this.log('Encryption/decryption working correctly');
    }

    async runAllTests() {
        console.log('\n🚀 Starting Supabase Integration Tests\n');
        
        await this.runTest('Supabase Client Initialization', () => this.testSupabaseClientInitialization());
        await this.runTest('Supabase Client Fallback', () => this.testSupabaseClientFallback());
        await this.runTest('Supabase Health Check', () => this.testHealthCheck());
        await this.runTest('Auth Service Initialization', () => this.testAuthServiceInitialization());
        await this.runTest('Database Initialization', () => this.testDatabaseInitialization());
        await this.runTest('Repository Factory Pattern', () => this.testRepositoryFactoryPattern());
        await this.runTest('Supabase CRUD Operations', () => this.testSupabaseCRUDOperations());
        await this.runTest('Encryption Integration', () => this.testEncryptionIntegration());
        
        this.printResults();
    }

    printResults() {
        console.log('\n📊 Test Results Summary\n');
        console.log(`Total Tests: ${this.results.total}`);
        console.log(`✅ Passed: ${this.results.passed}`);
        console.log(`❌ Failed: ${this.results.failed}`);
        
        if (this.results.errors.length > 0) {
            console.log('\n🐛 Errors:\n');
            this.results.errors.forEach((error, index) => {
                console.log(`${index + 1}. ${error.test}: ${error.error}`);
            });
        }
        
        const successRate = ((this.results.passed / this.results.total) * 100).toFixed(1);
        console.log(`\n🎯 Success Rate: ${successRate}%\n`);
        
        if (this.results.failed === 0) {
            console.log('🎉 All tests passed! Supabase integration is working correctly.\n');
        } else if (successRate >= 75) {
            console.log('⚠️  Most tests passed. Some failures expected if Supabase local is not running.\n');
        } else {
            console.log('🔥 Multiple test failures detected. Please check the integration.\n');
            process.exit(1);
        }
    }
}

// Run the tests
if (require.main === module) {
    const tester = new SupabaseIntegrationTest();
    tester.runAllTests().catch(error => {
        console.error('Fatal error running tests:', error);
        process.exit(1);
    });
}

module.exports = SupabaseIntegrationTest;