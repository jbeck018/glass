import { BrowserWindow, shell } from 'electron';
import { supabaseClient, type MindStreamUser } from './supabaseClient';
import fetch from 'node-fetch';
import * as encryptionService from './encryptionService';
import * as migrationService from './migrationService';
import sessionRepository from '../repositories/session';
import providerSettingsRepository from '../repositories/providerSettings';
import permissionService from './permissionService';
import { User, DatabaseProviderStatus } from '@mindstream/types';

/**
 * Supported database provider types
 */
export type DatabaseProvider = 'auto' | 'local' | 'supabase';

/**
 * User mode indicating the authentication state
 */
export type UserMode = 'local' | 'supabase';

/**
 * Current user state with authentication info
 */
export interface CurrentUser {
  uid: string;
  email: string;
  displayName: string;
  mode: UserMode;
  isLoggedIn: boolean;
}

/**
 * Authentication response structure
 */
export interface AuthResponse {
  success: boolean;
  error?: string;
  user?: MindStreamUser;
  data?: any;
}

/**
 * Auth service interface for type safety
 */
export interface AuthServiceInterface {
  initialize(): Promise<void>;
  getCurrentUserId(): string;
  getCurrentUser(): CurrentUser;
  startSupabaseAuthFlow(): Promise<AuthResponse>;
  signInWithSupabaseEmail(email: string, password: string): Promise<AuthResponse>;
  signUpWithSupabaseEmail(email: string, password: string, metadata?: Record<string, any>): Promise<AuthResponse>;
  signInWithSupabaseOAuth(provider: string, options?: Record<string, any>): Promise<AuthResponse>;
  signOutSupabase(): Promise<AuthResponse>;
  universalSignOut(): Promise<AuthResponse>;
  getDatabaseProviderStatus(): DatabaseProviderStatus;
}


/**
 * Supabase user type
 */
// SupabaseUser interface removed - using MindStreamUser from supabaseClient instead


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
export class AuthService {
  private currentUserId: string = 'default_user';
  private currentUserMode: UserMode = 'local';
  private currentUser: MindStreamUser | null = null;
  private isInitialized: boolean = false;
  private databaseProvider: DatabaseProvider;
  private initializationPromise: Promise<void> | null = null;

  constructor() {
    this.databaseProvider = this.getDatabaseProvider();
    
    // Set auth service reference for session repository
    sessionRepository.setAuthService(this);
  }

  /**
   * Get the configured database provider
   */
  private getDatabaseProvider(): DatabaseProvider {
    return (process.env.MINDSTREAM_DB_PROVIDER as DatabaseProvider) || 'auto';
  }

  /**
   * Initialize the authentication service
   * Sets up auth state listeners and handles provider initialization
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized) return this.initializationPromise!;

    this.initializationPromise = new Promise(async (resolve) => {
      // Initialize Supabase 
      try {
        await supabaseClient.initialize();
        
        if (supabaseClient.isAvailable()) {
          console.log('[AuthService] Supabase client initialized and available');
          
          // Set up Supabase auth state listener
          supabaseClient.onAuthStateChange((user: MindStreamUser | null) => {
            this.handleSupabaseAuthStateChange(user, resolve).catch(console.error);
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
  private async handleSupabaseAuthStateChange(
    user: MindStreamUser | null, 
    resolve: () => void
  ): Promise<void> {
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
        console.log(`[AuthService] Clearing session for logged-out user: ${previousUser.uid || previousUser.id}`);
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

  /**
   * Broadcast user state changes to all renderer processes
   */
  private broadcastUserState(): void {
    const userState = this.getCurrentUser();
    console.log('[AuthService] Broadcasting user state change:', userState);
    BrowserWindow.getAllWindows().forEach(win => {
      if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
        win.webContents.send('user-state-changed', userState);
      }
    });
  }

  /**
   * Get current user ID
   */
  public getCurrentUserId(): string {
    return this.currentUserId;
  }

  /**
   * Get current user information
   */
  public getCurrentUser(): CurrentUser {
    const isLoggedIn = !!(this.currentUserMode === 'supabase' && this.currentUser);

    if (isLoggedIn) {
      const user = this.currentUser!;
      return {
        uid: user.uid || (user as any).id,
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
  public async startSupabaseAuthFlow(): Promise<AuthResponse> {
    try {
      const webUrl = process.env.mindstream_WEB_URL || 'http://localhost:3000';
      const authUrl = `${webUrl}/login?mode=electron&provider=supabase`;
      console.log(`[AuthService] Opening Supabase auth URL in browser: ${authUrl}`);
      await shell.openExternal(authUrl);
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Failed to open Supabase auth URL:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Sign in with Supabase email/password
   */
  public async signInWithSupabaseEmail(email: string, password: string): Promise<AuthResponse> {
    try {
      console.log(`[AuthService] Attempting Supabase sign in for email: ${email}`);
      const data = await supabaseClient.signInWithEmail(email, password);
      console.log(`[AuthService] Successfully signed in with Supabase for user:`, data.user?.id);
      return { success: true, user: data.user as unknown as MindStreamUser };
    } catch (error: any) {
      console.error('[AuthService] Error signing in with Supabase:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Sign up with Supabase email/password
   */
  public async signUpWithSupabaseEmail(
    email: string, 
    password: string, 
    metadata: Record<string, any> = {}
  ): Promise<AuthResponse> {
    try {
      console.log(`[AuthService] Attempting Supabase sign up for email: ${email}`);
      const data = await supabaseClient.signUpWithEmail(email, password, metadata);
      console.log(`[AuthService] Successfully signed up with Supabase for user:`, data.user?.id);
      return { success: true, user: data.user as unknown as MindStreamUser };
    } catch (error: any) {
      console.error('[AuthService] Error signing up with Supabase:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Sign in with Supabase OAuth provider
   */
  public async signInWithSupabaseOAuth(
    provider: string, 
    options: Record<string, any> = {}
  ): Promise<AuthResponse> {
    try {
      console.log(`[AuthService] Attempting Supabase OAuth sign in with provider: ${provider}`);
      const data = await supabaseClient.signInWithOAuth({
        provider: provider as any,
        redirectTo: options.redirectTo,
        scopes: options.scopes,
        queryParams: options.queryParams
      });
      return { success: true, data };
    } catch (error: any) {
      console.error('[AuthService] Error signing in with Supabase OAuth:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Sign out from Supabase
   */
  public async signOutSupabase(): Promise<AuthResponse> {
    try {
      // End all active sessions for the current user BEFORE signing out.
      await sessionRepository.endAllActiveSessions();

      await supabaseClient.signOut();
      console.log('[AuthService] Supabase user sign-out initiated successfully.');
      return { success: true };
    } catch (error: any) {
      console.error('[AuthService] Error signing out from Supabase:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Universal sign out (works for Supabase)
   */
  public async universalSignOut(): Promise<AuthResponse> {
    if (this.currentUserMode === 'supabase') {
      return this.signOutSupabase();
    } else {
      console.log('[AuthService] No user signed in to sign out.');
      return { success: true };
    }
  }

  /**
   * Get database provider status information
   */
  public getDatabaseProviderStatus(): DatabaseProviderStatus {
    return {
      configured: this.databaseProvider,
      active: this.currentUserMode,
      supabaseInitialized: supabaseClient.getStatus().initialized,
      supabaseAvailable: supabaseClient.isAvailable(),
      supportsSupabase: !!process.env.SUPABASE_URL || !!process.env.MINDSTREAM_USE_SUPABASE
    };
  }
}

// Create and export singleton instance
const authService: AuthServiceInterface = new AuthService();
export default authService;