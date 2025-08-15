const { onAuthStateChanged, signInWithCustomToken, signOut } = require('firebase/auth');
const { BrowserWindow, shell } = require('electron');
const { getFirebaseAuth } = require('./firebaseClient');
const { supabaseClient } = require('./supabaseClient');
const fetch = require('node-fetch');
const encryptionService = require('./encryptionService');
const migrationService = require('./migrationService');
const sessionRepository = require('../repositories/session');
const providerSettingsRepository = require('../repositories/providerSettings');
const permissionService = require('./permissionService');

async function getVirtualKeyByEmail(email, idToken) {
    if (!idToken) {
        throw new Error('Firebase ID token is required for virtual key request');
    }

    const resp = await fetch('https://serverless-api-sf3o.vercel.app/api/virtual_key', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
        redirect: 'follow',
    });

    const json = await resp.json().catch(() => ({}));
    if (!resp.ok) {
        console.error('[VK] API request failed:', json.message || 'Unknown error');
        throw new Error(json.message || `HTTP ${resp.status}: Virtual key request failed`);
    }

    const vKey = json?.data?.virtualKey || json?.data?.virtual_key || json?.data?.newVKey?.slug;

    if (!vKey) throw new Error('virtual key missing in response');
    return vKey;
}

class AuthService {
    constructor() {
        this.currentUserId = 'default_user';
        this.currentUserMode = 'local'; // 'local', 'firebase', or 'supabase'
        this.currentUser = null;
        this.isInitialized = false;
        this.databaseProvider = this.getDatabaseProvider();

        // This ensures the key is ready before any login/logout state change.
        this.initializationPromise = null;

        sessionRepository.setAuthService(this);
    }

    getDatabaseProvider() {
        return process.env.MINDSTREAM_DB_PROVIDER || 'auto';
    }

    async initialize() {
        if (this.isInitialized) return this.initializationPromise;

        this.initializationPromise = new Promise(async (resolve) => {
            // Initialize Supabase if configured
            if (this.databaseProvider === 'supabase' || process.env.MINDSTREAM_USE_SUPABASE === 'true') {
                try {
                    await supabaseClient.initialize();
                    
                    if (supabaseClient.isAvailable()) {
                        console.log('[AuthService] Supabase client initialized and available');
                        
                        // Set up Supabase auth state listener
                        supabaseClient.onAuthStateChange(async (user) => {
                            await this.handleSupabaseAuthStateChange(user, resolve);
                        });
                        
                        // Skip Firebase initialization if using Supabase exclusively
                        if (this.databaseProvider === 'supabase') {
                            return;
                        }
                    } else {
                        console.warn('[AuthService] Supabase client initialized but not available, continuing with Firebase');
                    }
                } catch (error) {
                    console.error('[AuthService] Failed to initialize Supabase:', error);
                    console.log('[AuthService] Continuing with Firebase fallback');
                }
            }

            // Initialize Firebase auth
            const auth = getFirebaseAuth();
            onAuthStateChanged(auth, async (user) => {
                const previousUser = this.currentUser;

                if (user) {
                    // User signed IN
                    console.log(`[AuthService] Firebase user signed in:`, user.uid);
                    this.currentUser = user;
                    this.currentUserId = user.uid;
                    this.currentUserMode = 'firebase';

                    // Clean up any zombie sessions from a previous run for this user.
                    await sessionRepository.endAllActiveSessions();

                    // ** Initialize encryption key for the logged-in user if permissions are already granted **
                    if (process.platform === 'darwin' && !(await permissionService.checkKeychainCompleted(this.currentUserId))) {
                        console.warn('[AuthService] Keychain permission not yet completed for this user. Deferring key initialization.');
                    } else {
                        await encryptionService.initializeKey(user.uid);
                    }

                    // ** Check for and run data migration for the user **
                    // No 'await' here, so it runs in the background without blocking startup.
                    migrationService.checkAndRunMigration(user);

                    // ***** CRITICAL: Wait for the virtual key and model state update to complete *****
                    try {
                        const idToken = await user.getIdToken(true);
                        const virtualKey = await getVirtualKeyByEmail(user.email, idToken);

                        if (global.modelStateService) {
                            // The model state service now writes directly to the DB, no in-memory state.
                            await global.modelStateService.setFirebaseVirtualKey(virtualKey);
                        }
                        console.log(`[AuthService] Virtual key for ${user.email} has been processed and state updated.`);

                    } catch (error) {
                        console.error('[AuthService] Failed to fetch or save virtual key:', error);
                        // This is not critical enough to halt the login, but we should log it.
                    }

                } else {
                    // User signed OUT
                    console.log(`[AuthService] No Firebase user.`);
                    if (previousUser) {
                        console.log(`[AuthService] Clearing API key for logged-out user: ${previousUser.uid}`);
                        if (global.modelStateService) {
                            // The model state service now writes directly to the DB.
                            await global.modelStateService.setFirebaseVirtualKey(null);
                        }
                    }
                    this.currentUser = null;
                    this.currentUserId = 'default_user';
                    this.currentUserMode = 'local';

                    // End active sessions for the local/default user as well.
                    await sessionRepository.endAllActiveSessions();

                    encryptionService.resetSessionKey();
                }
                this.broadcastUserState();
                
                if (!this.isInitialized) {
                    this.isInitialized = true;
                    console.log('[AuthService] Initialized and resolved initialization promise.');
                    resolve();
                }
            });
        });

        return this.initializationPromise;
    }

    async startFirebaseAuthFlow() {
        try {
            const webUrl = process.env.mindstream_WEB_URL || 'http://localhost:3000';
            const authUrl = `${webUrl}/login?mode=electron`;
            console.log(`[AuthService] Opening Firebase auth URL in browser: ${authUrl}`);
            await shell.openExternal(authUrl);
            return { success: true };
        } catch (error) {
            console.error('[AuthService] Failed to open Firebase auth URL:', error);
            return { success: false, error: error.message };
        }
    }

    async signInWithCustomToken(token) {
        const auth = getFirebaseAuth();
        try {
            const userCredential = await signInWithCustomToken(auth, token);
            console.log(`[AuthService] Successfully signed in with custom token for user:`, userCredential.user.uid);
            // onAuthStateChanged will handle the state update and broadcast
        } catch (error) {
            console.error('[AuthService] Error signing in with custom token:', error);
            throw error; // Re-throw to be handled by the caller
        }
    }

    async signOut() {
        const auth = getFirebaseAuth();
        try {
            // End all active sessions for the current user BEFORE signing out.
            await sessionRepository.endAllActiveSessions();

            await signOut(auth);
            console.log('[AuthService] User sign-out initiated successfully.');
            // onAuthStateChanged will handle the state update and broadcast,
            // which will also re-evaluate the API key status.
        } catch (error) {
            console.error('[AuthService] Error signing out:', error);
        }
    }

    async handleSupabaseAuthStateChange(user, resolve) {
        const previousUser = this.currentUser;

        if (user) {
            // User signed IN to Supabase
            console.log(`[AuthService] Supabase user signed in:`, user.uid);
            this.currentUser = user;
            this.currentUserId = user.uid;
            this.currentUserMode = 'supabase';

            // Clean up any zombie sessions from a previous run for this user.
            await sessionRepository.endAllActiveSessions();

            // Initialize encryption key for the logged-in user if permissions are already granted
            if (process.platform === 'darwin' && !(await permissionService.checkKeychainCompleted(this.currentUserId))) {
                console.warn('[AuthService] Keychain permission not yet completed for this user. Deferring key initialization.');
            } else {
                await encryptionService.initializeKey(user.uid);
            }

            // Note: Supabase doesn't use virtual keys like Firebase
            console.log(`[AuthService] Supabase user ${user.email} authenticated successfully.`);

        } else {
            // User signed OUT from Supabase
            console.log(`[AuthService] No Supabase user.`);
            if (previousUser) {
                console.log(`[AuthService] Clearing session for logged-out user: ${previousUser.uid}`);
            }
            this.currentUser = null;
            this.currentUserId = 'default_user';
            this.currentUserMode = 'local';

            // End active sessions for the local/default user as well.
            await sessionRepository.endAllActiveSessions();

            encryptionService.resetSessionKey();
        }
        
        this.broadcastUserState();
        
        if (!this.isInitialized) {
            this.isInitialized = true;
            console.log('[AuthService] Initialized with Supabase and resolved initialization promise.');
            resolve();
        }
    }
    
    broadcastUserState() {
        const userState = this.getCurrentUser();
        console.log('[AuthService] Broadcasting user state change:', userState);
        BrowserWindow.getAllWindows().forEach(win => {
            if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
                win.webContents.send('user-state-changed', userState);
            }
        });
    }

    getCurrentUserId() {
        return this.currentUserId;
    }

    getCurrentUser() {
        const isLoggedIn = !!((this.currentUserMode === 'firebase' || this.currentUserMode === 'supabase') && this.currentUser);

        if (isLoggedIn) {
            return {
                uid: this.currentUser.uid,
                email: this.currentUser.email,
                displayName: this.currentUser.displayName || this.currentUser.email,
                mode: this.currentUserMode,
                isLoggedIn: true,
                //////// before_modelStateService ////////
                // hasApiKey: this.hasApiKey // Always true for firebase users, but good practice
                //////// before_modelStateService ////////
            };
        }
        return {
            uid: this.currentUserId, // returns 'default_user'
            email: 'contact@mindstream.ai',
            displayName: 'Default User',
            mode: 'local',
            isLoggedIn: false,
            //////// before_modelStateService ////////
            // hasApiKey: this.hasApiKey
            //////// before_modelStateService ////////
        };
    }

    // Supabase Authentication Methods
    async startSupabaseAuthFlow() {
        try {
            const webUrl = process.env.mindstream_WEB_URL || 'http://localhost:3000';
            const authUrl = `${webUrl}/login?mode=electron&provider=supabase`;
            console.log(`[AuthService] Opening Supabase auth URL in browser: ${authUrl}`);
            await shell.openExternal(authUrl);
            return { success: true };
        } catch (error) {
            console.error('[AuthService] Failed to open Supabase auth URL:', error);
            return { success: false, error: error.message };
        }
    }

    async signInWithSupabaseEmail(email, password) {
        try {
            console.log(`[AuthService] Attempting Supabase sign in for email: ${email}`);
            const data = await supabaseClient.signInWithEmail(email, password);
            console.log(`[AuthService] Successfully signed in with Supabase for user:`, data.user?.id);
            return { success: true, user: data.user };
        } catch (error) {
            console.error('[AuthService] Error signing in with Supabase:', error);
            return { success: false, error: error.message };
        }
    }

    async signUpWithSupabaseEmail(email, password, metadata = {}) {
        try {
            console.log(`[AuthService] Attempting Supabase sign up for email: ${email}`);
            const data = await supabaseClient.signUpWithEmail(email, password, metadata);
            console.log(`[AuthService] Successfully signed up with Supabase for user:`, data.user?.id);
            return { success: true, user: data.user };
        } catch (error) {
            console.error('[AuthService] Error signing up with Supabase:', error);
            return { success: false, error: error.message };
        }
    }

    async signInWithSupabaseOAuth(provider, options = {}) {
        try {
            console.log(`[AuthService] Attempting Supabase OAuth sign in with provider: ${provider}`);
            const data = await supabaseClient.signInWithOAuth(provider, options);
            return { success: true, data };
        } catch (error) {
            console.error('[AuthService] Error signing in with Supabase OAuth:', error);
            return { success: false, error: error.message };
        }
    }

    async signOutSupabase() {
        try {
            // End all active sessions for the current user BEFORE signing out.
            await sessionRepository.endAllActiveSessions();

            await supabaseClient.signOut();
            console.log('[AuthService] Supabase user sign-out initiated successfully.');
            return { success: true };
        } catch (error) {
            console.error('[AuthService] Error signing out from Supabase:', error);
            return { success: false, error: error.message };
        }
    }

    // Universal sign out (works for both Firebase and Supabase)
    async universalSignOut() {
        if (this.currentUserMode === 'supabase') {
            return this.signOutSupabase();
        } else if (this.currentUserMode === 'firebase') {
            return this.signOut();
        } else {
            console.log('[AuthService] No user signed in to sign out.');
            return { success: true };
        }
    }

    // Get database provider status
    getDatabaseProviderStatus() {
        return {
            configured: this.databaseProvider,
            active: this.currentUserMode,
            supabaseInitialized: supabaseClient.getStatus().initialized,
            supabaseAvailable: supabaseClient.isAvailable(),
            supportsSupabase: !!process.env.SUPABASE_URL || !!process.env.MINDSTREAM_USE_SUPABASE
        };
    }
}

const authService = new AuthService();
module.exports = authService; 