import type {
  RepositoryFactory,
  UserContextRepository,
  QueryOptions,
  PaginatedResult
} from '@mindstream/types';
import type {
  Session,
  NewSession,
  SessionUpdate,
  SessionType
} from '@mindstream/types';
import {
  createValidationError,
  withErrorHandling
} from '@mindstream/types';

import sqliteRepository from './sqlite.repository';
import type { SessionOperationResult } from './sqlite.repository';
import pgliteRepository from './pglite.repository';

const SupabaseSessionRepository = require('../supabase/sessionRepository');
const { supabaseClient } = require('../../services/supabaseClient');
const { cloudSyncService } = require('../../services/cloudSyncService');
const { offlineSyncQueue } = require('../../services/offlineSyncQueue');
const databaseConfigManager = require('../../services/databaseConfigManager');

/**
 * Database provider constants
 */
const DB_PROVIDERS = {
  PGLITE: 'pglite',
  SQLITE: 'sqlite',
  SUPABASE: 'supabase'
} as const;

type DatabaseProvider = typeof DB_PROVIDERS[keyof typeof DB_PROVIDERS];

/**
 * Auth service interface for dependency injection
 */
interface AuthService {
  getCurrentUser(): { isLoggedIn: boolean } | null;
  getCurrentUserId(): string | null;
}

/**
 * Session repository interface for legacy compatibility
 */
interface LegacySessionRepository {
  getById(id: string): Session | null;
  create(uid: string, type?: SessionType): string;
  getAllByUserId(uid: string): Session[];
  updateTitle(id: string, title: string): SessionOperationResult;
  deleteWithRelatedData(id: string): SessionOperationResult;
  end(id: string): SessionOperationResult;
  updateType(id: string, type: SessionType): SessionOperationResult;
  touch(id: string): SessionOperationResult;
  getOrCreateActive(uid: string, requestedType?: SessionType): string;
  endAllActiveSessions(uid: string): SessionOperationResult;
}

/**
 * Session repository adapter interface
 */
interface SessionRepositoryAdapter extends RepositoryFactory {
  // Repository operations
  getById(id: string): Session | null;
  create(type?: SessionType): string;
  getAllByUserId(): Session[];
  updateTitle(id: string, title: string): SessionOperationResult;
  deleteWithRelatedData(id: string): SessionOperationResult;
  end(id: string): SessionOperationResult;
  updateType(id: string, type: SessionType): SessionOperationResult;
  touch(id: string): SessionOperationResult;
  getOrCreateActive(requestedType?: SessionType): string;
  endAllActiveSessions(): SessionOperationResult;
  
  // Factory methods
  setAuthService(service: AuthService): void;
}

/**
 * Session Repository Factory with TypeScript typing
 * 
 * Provides intelligent routing between SQLite and Supabase repositories
 * based on authentication state and configuration.
 */
class SessionRepositoryFactory implements SessionRepositoryAdapter {
  private authService: AuthService | null = null;
  private supabaseRepository: LegacySessionRepository | null = null;

  /**
   * Set the auth service for user context
   */
  setAuthService(service: AuthService): void {
    this.authService = service;
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return Boolean(this.authService?.getCurrentUser()?.isLoggedIn);
  }

  /**
   * Get the current user ID
   */
  getCurrentUserId(): string | null {
    return this.authService?.getCurrentUserId() || null;
  }

  /**
   * Get the current team context (not applicable for sessions)
   */
  getCurrentTeamId(): string | null {
    return null;
  }

  /**
   * Get configured database provider
   */
  private getConfiguredProvider(): DatabaseProvider | 'auto' {
    // Check environment variable for database provider preference
    // This allows switching between providers during migration
    const provider = process.env.MINDSTREAM_DB_PROVIDER || 'auto';
    
    if (provider === DB_PROVIDERS.SUPABASE) {
      return DB_PROVIDERS.SUPABASE;
    } else if (provider === DB_PROVIDERS.SQLITE) {
      return DB_PROVIDERS.SQLITE;
    }
    
    // Auto-detection based on auth state
    return 'auto';
  }

  /**
   * Get the appropriate repository based on configuration and auth state
   */
  private getBaseRepository(): LegacySessionRepository {
    const configuredProvider = this.getConfiguredProvider();
    
    // Check if PGLite is configured as the primary provider
    if (configuredProvider === DB_PROVIDERS.PGLITE || 
        (!configuredProvider || configuredProvider === 'auto')) {
      // Use PGLite as the default since it's now the optimized primary database
      const usePGLite = databaseConfigManager.getConfig('provider') === 'pglite' || 
                       !databaseConfigManager.getConfig('useSQLiteFallback');
      
      if (usePGLite) {
        console.log('[SessionRepository] Using optimized PGLite repository');
        return pgliteRepository;
      }
    }
    
    // If explicitly configured, use that provider
    if (configuredProvider === DB_PROVIDERS.SUPABASE) {
      // Check if Supabase is actually available
      if (!supabaseClient.isAvailable()) {
        console.warn('[SessionRepository] Supabase configured but not available, falling back to PGLite');
        return pgliteRepository;
      }
      
      if (!this.supabaseRepository) {
        this.supabaseRepository = new SupabaseSessionRepository();
      }
      return this.supabaseRepository;
    } else if (configuredProvider === DB_PROVIDERS.SQLITE) {
      return sqliteRepository;
    }
    
    // Auto-detection logic with PGLite preference
    if (!this.authService) {
      // Default to PGLite for better performance
      return pgliteRepository;
    }
    
    const user = this.authService.getCurrentUser();
    if (user && user.isLoggedIn) {
      // During migration period, check if we should use Supabase
      const useSupabase = process.env.MINDSTREAM_USE_SUPABASE === 'true' || 
                         process.env.MINDSTREAM_MIGRATION_PHASE === 'supabase';
      
      if (useSupabase) {
        // Check if Supabase is actually available
        if (!supabaseClient.isAvailable()) {
          console.warn('[SessionRepository] Supabase migration enabled but Supabase not available, using PGLite');
          return pgliteRepository;
        }
        
        if (!this.supabaseRepository) {
          this.supabaseRepository = new SupabaseSessionRepository();
        }
        return this.supabaseRepository;
      } else {
        // Default to PGLite for logged-in users
        return pgliteRepository;
      }
    }
    
    // Final fallback to PGLite
    return pgliteRepository;
  }

  /**
   * Ensure user is authenticated for operations that require it
   */
  private ensureAuthenticated(): string {
    const uid = this.getCurrentUserId();
    if (!uid) {
      throw createValidationError('User must be authenticated for this operation');
    }
    return uid;
  }

  // =====================================
  // Repository Operations
  // =====================================

  /**
   * Get session by ID
   */
  getById(id: string): Session | null {
    return this.getBaseRepository().getById(id);
  }

  /**
   * Create a new session for the current user
   */
  create(type: SessionType = 'ask'): string {
    const uid = this.ensureAuthenticated();
    const sessionId = this.getBaseRepository().create(uid, type);
    
    // Queue sync operation if using cloud sync
    if (process.env.MINDSTREAM_USE_SUPABASE === 'true' && supabaseClient.isAvailable()) {
      try {
        const sessionData = this.getById(sessionId);
        if (sessionData) {
          offlineSyncQueue.addOperation('sessions', 'INSERT', sessionData, uid, { priority: 'high' });
        }
      } catch (error) {
        console.warn('[SessionRepository] Failed to queue sync operation:', error);
      }
    }
    
    return sessionId;
  }

  /**
   * Get all sessions for the current user
   */
  getAllByUserId(): Session[] {
    const uid = this.ensureAuthenticated();
    return this.getBaseRepository().getAllByUserId(uid);
  }

  /**
   * Update session title
   */
  updateTitle(id: string, title: string): SessionOperationResult {
    const result = this.getBaseRepository().updateTitle(id, title);
    
    // Queue sync operation if using cloud sync
    if (process.env.MINDSTREAM_USE_SUPABASE === 'true' && supabaseClient.isAvailable()) {
      try {
        const uid = this.getCurrentUserId();
        if (uid) {
          const sessionData = this.getById(id);
          if (sessionData) {
            offlineSyncQueue.addOperation('sessions', 'UPDATE', sessionData, uid, { priority: 'normal' });
          }
        }
      } catch (error) {
        console.warn('[SessionRepository] Failed to queue sync operation:', error);
      }
    }
    
    return result;
  }

  /**
   * Delete session with all related data
   */
  deleteWithRelatedData(id: string): SessionOperationResult {
    return this.getBaseRepository().deleteWithRelatedData(id);
  }

  /**
   * End a session
   */
  end(id: string): SessionOperationResult {
    return this.getBaseRepository().end(id);
  }

  /**
   * Update session type
   */
  updateType(id: string, type: SessionType): SessionOperationResult {
    return this.getBaseRepository().updateType(id, type);
  }

  /**
   * Touch session (update timestamp)
   */
  touch(id: string): SessionOperationResult {
    return this.getBaseRepository().touch(id);
  }

  /**
   * Get or create active session for the current user
   */
  getOrCreateActive(requestedType: SessionType = 'ask'): string {
    const uid = this.ensureAuthenticated();
    return this.getBaseRepository().getOrCreateActive(uid, requestedType);
  }

  /**
   * End all active sessions for the current user
   */
  endAllActiveSessions(): SessionOperationResult {
    const uid = this.ensureAuthenticated();
    return this.getBaseRepository().endAllActiveSessions(uid);
  }
}

// Create singleton instance
const sessionRepositoryAdapter = new SessionRepositoryFactory();

// Export the adapter instance as default
export default sessionRepositoryAdapter;

// Export types for type checking
export type {
  SessionRepositoryAdapter,
  AuthService,
  LegacySessionRepository,
  SessionOperationResult
};