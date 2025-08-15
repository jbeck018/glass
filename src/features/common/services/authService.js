"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const electron_1 = require("electron");
const supabaseClient_1 = require("./supabaseClient");
const encryptionService = __importStar(require("./encryptionService"));
const migrationService = __importStar(require("./migrationService"));
const session_1 = __importDefault(require("../repositories/session"));
const permissionService = __importStar(require("./permissionService"));

/**
 * Authentication Service
 *
 * Handles user authentication with support for:
 * - Supabase Authentication 
 * - Local/offline mode
 *
 * Features:
 * - Supabase authentication
 * - Session management and cleanup
 * - Encryption key initialization
 * - Database migration handling
 */
class AuthService {
    constructor() {
        this.currentUserId = 'default_user';
        this.currentUserMode = 'local';
        this.currentUser = null;
        this.isInitialized = false;
        this.initializationPromise = null;
        this.databaseProvider = this.getDatabaseProvider();
        // Set auth service reference for session repository
        session_1.default.setAuthService(this);
    }
    /**
     * Get the configured database provider
     */
    getDatabaseProvider() {
        return process.env.MINDSTREAM_DB_PROVIDER || 'auto';
    }
    /**
     * Initialize the authentication service
     * Sets up auth state listeners and handles provider initialization
     */
    async initialize() {
        if (this.isInitialized)
            return this.initializationPromise;
        this.initializationPromise = new Promise(async (resolve) => {
            // Initialize Supabase 
            try {
                await supabaseClient_1.supabaseClient.initialize();
                
                if (supabaseClient_1.supabaseClient.isAvailable()) {
                    console.log('[AuthService] Supabase client initialized and available');
                    
                    // Set up Supabase auth state listener
                    supabaseClient_1.supabaseClient.onAuthStateChange(async (user) => {
                        await this.handleSupabaseAuthStateChange(user, resolve);
                    });
                } else {
                    console.warn('[AuthService] Supabase client initialized but not available');
                    // Initialize without authentication
                    this.isInitialized = true;
                    resolve();
                }
            } catch (error) {
                console.error('[AuthService] Failed to initialize Supabase:', error);
                // Initialize without authentication
                this.isInitialized = true;
                resolve();
            }
        });
        return this.initializationPromise;
    }

    /**
     * Handle Supabase authentication state changes
     */
    async handleSupabaseAuthStateChange(user, resolve) {
        const previousUser = this.currentUser;
        if (user) {
            // User signed IN to Supabase
            console.log(`[AuthService] Supabase user signed in:`, user.uid);
            this.currentUser = user;
            this.currentUserId = user.uid;
            this.currentUserMode = 'supabase';
            // Clean up any zombie sessions from a previous run for this user.
            await session_1.default.endAllActiveSessions();
            // Initialize encryption key for the logged-in user if permissions are already granted
            if (process.platform === 'darwin' && !(await permissionService.checkKeychainCompleted(this.currentUserId))) {
                console.warn('[AuthService] Keychain permission not yet completed for this user. Deferring key initialization.');
            }
            else {
                await encryptionService.initializeKey(user.uid);
            }
            // Note: Supabase doesn't use virtual keys like Firebase
            console.log(`[AuthService] Supabase user ${user.email} authenticated successfully.`);
        }
        else {
            // User signed OUT from Supabase
            console.log(`[AuthService] No Supabase user.`);
            if (previousUser) {
                console.log(`[AuthService] Clearing session for logged-out user: ${previousUser.uid || previousUser.id}`);
            }
            this.currentUser = null;
            this.currentUserId = 'default_user';
            this.currentUserMode = 'local';
            // End active sessions for the local/default user as well.
            await session_1.default.endAllActiveSessions();
            encryptionService.resetSessionKey();
        }
        this.broadcastUserState();
        if (!this.isInitialized) {
            this.isInitialized = true;
            console.log('[AuthService] Initialized with Supabase and resolved initialization promise.');
            resolve();
        }
    }
    /**
     * Broadcast user state changes to all renderer processes
     */
    broadcastUserState() {
        const userState = this.getCurrentUser();
        console.log('[AuthService] Broadcasting user state change:', userState);
        electron_1.BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
                win.webContents.send('user-state-changed', userState);
            }
        });
    }
    /**
     * Get current user ID
     */
    getCurrentUserId() {
        return this.currentUserId;
    }
    /**
     * Get current user information
     */
    getCurrentUser() {
        const isLoggedIn = !!(this.currentUserMode === 'supabase' && this.currentUser);
        if (isLoggedIn) {
            const user = this.currentUser;
            return {
                uid: user.uid || user.id,
                email: user.email || '',
                displayName: user.displayName || user.email || '',
                mode: this.currentUserMode,
                isLoggedIn: true,
            };
        }
        return {
            uid: this.currentUserId, // returns 'default_user'
            email: 'contact@mindstream.ai',
            displayName: 'Default User',
            mode: 'local',
            isLoggedIn: false,
        };
    }
    // ============================================================================
    // Supabase Authentication Methods
    // ============================================================================
    /**
     * Start Supabase authentication flow in external browser
     */
    async startSupabaseAuthFlow() {
        try {
            const webUrl = process.env.mindstream_WEB_URL || 'http://localhost:3000';
            const authUrl = `${webUrl}/login?mode=electron&provider=supabase`;
            console.log(`[AuthService] Opening Supabase auth URL in browser: ${authUrl}`);
            await electron_1.shell.openExternal(authUrl);
            return { success: true };
        }
        catch (error) {
            console.error('[AuthService] Failed to open Supabase auth URL:', error);
            return { success: false, error: error.message };
        }
    }
    /**
     * Sign in with Supabase email/password
     */
    async signInWithSupabaseEmail(email, password) {
        try {
            console.log(`[AuthService] Attempting Supabase sign in for email: ${email}`);
            const data = await supabaseClient_1.supabaseClient.signInWithEmail(email, password);
            console.log(`[AuthService] Successfully signed in with Supabase for user:`, data.user?.id);
            return { success: true, user: data.user };
        }
        catch (error) {
            console.error('[AuthService] Error signing in with Supabase:', error);
            return { success: false, error: error.message };
        }
    }
    /**
     * Sign up with Supabase email/password
     */
    async signUpWithSupabaseEmail(email, password, metadata = {}) {
        try {
            console.log(`[AuthService] Attempting Supabase sign up for email: ${email}`);
            const data = await supabaseClient_1.supabaseClient.signUpWithEmail(email, password, metadata);
            console.log(`[AuthService] Successfully signed up with Supabase for user:`, data.user?.id);
            return { success: true, user: data.user };
        }
        catch (error) {
            console.error('[AuthService] Error signing up with Supabase:', error);
            return { success: false, error: error.message };
        }
    }
    /**
     * Sign in with Supabase OAuth provider
     */
    async signInWithSupabaseOAuth(provider, options = {}) {
        try {
            console.log(`[AuthService] Attempting Supabase OAuth sign in with provider: ${provider}`);
            const data = await supabaseClient_1.supabaseClient.signInWithOAuth(provider, options);
            return { success: true, data };
        }
        catch (error) {
            console.error('[AuthService] Error signing in with Supabase OAuth:', error);
            return { success: false, error: error.message };
        }
    }
    /**
     * Sign out from Supabase
     */
    async signOutSupabase() {
        try {
            // End all active sessions for the current user BEFORE signing out.
            await session_1.default.endAllActiveSessions();
            await supabaseClient_1.supabaseClient.signOut();
            console.log('[AuthService] Supabase user sign-out initiated successfully.');
            return { success: true };
        }
        catch (error) {
            console.error('[AuthService] Error signing out from Supabase:', error);
            return { success: false, error: error.message };
        }
    }
    /**
     * Universal sign out (works for Supabase)
     */
    async universalSignOut() {
        if (this.currentUserMode === 'supabase') {
            return this.signOutSupabase();
        }
        else {
            console.log('[AuthService] No user signed in to sign out.');
            return { success: true };
        }
    }
    /**
     * Get database provider status information
     */
    getDatabaseProviderStatus() {
        return {
            configured: this.databaseProvider,
            active: this.currentUserMode,
            supabaseInitialized: supabaseClient_1.supabaseClient.getStatus().initialized,
            supabaseAvailable: supabaseClient_1.supabaseClient.isAvailable(),
            supportsSupabase: !!process.env.SUPABASE_URL || !!process.env.MINDSTREAM_USE_SUPABASE
        };
    }
}
exports.AuthService = AuthService;
// Create and export singleton instance
const authService = new AuthService();
exports.default = authService;