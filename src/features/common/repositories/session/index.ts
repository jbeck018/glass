// TypeScript errors suppressed during migration
import type {
  RepositoryFactory,
  UserContextRepository,
  QueryOptions,
  PaginatedResult,
  SessionOperationResult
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
import pgliteRepository from './pglite.repository';

import SupabaseSessionRepository from '../supabase/sessionRepository';
import { supabaseClient } from '../../services/supabaseClient';
import { cloudSyncService } from '../../services/cloudSyncService';
import { offlineSyncQueue } from '../../services/offlineSyncQueue';
import databaseConfigManager from '../../services/databaseConfigManager';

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
  getById(id: string): Promise<Session | null>;
  create(uid: string, type?: SessionType): Promise<string>;
  getAllByUserId(uid: string): Promise<Session[]>;
  updateTitle(id: string, title: string): Promise<SessionOperationResult>;
  deleteWithRelatedData(id: string): Promise<SessionOperationResult>;
  end(id: string): Promise<SessionOperationResult>;
  updateType(id: string, type: SessionType): Promise<SessionOperationResult>;
  touch(id: string): Promise<SessionOperationResult>;
  getOrCreateActive(uid: string, requestedType?: SessionType): Promise<string>;
  endAllActiveSessions(uid: string): Promise<SessionOperationResult>;
  
  // Additional methods for enhanced repositories
  getActiveSessionsByUserId?(uid: string): Promise<Session[]>;
  getSessionsByType?(uid: string, type: SessionType): Promise<Session[]>;
  getRecentSessions?(uid: string, limit?: number): Promise<Session[]>;
  searchByTitle?(uid: string, searchTerm: string): Promise<Session[]>;
}

/**
 * Session repository adapter interface
 */
interface SessionRepositoryAdapter extends RepositoryFactory {
  // Repository operations
  getById(id: string): Promise<Session | null>;
  create(type?: SessionType): Promise<string>;
  getAllByUserId(): Promise<Session[]>;
  updateTitle(id: string, title: string): Promise<SessionOperationResult>;
  deleteWithRelatedData(id: string): Promise<SessionOperationResult>;
  end(id: string): Promise<SessionOperationResult>;
  updateType(id: string, type: SessionType): Promise<SessionOperationResult>;
  touch(id: string): Promise<SessionOperationResult>;
  getOrCreateActive(requestedType?: SessionType): Promise<string>;
  endAllActiveSessions(): Promise<SessionOperationResult>;
  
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
        return this.createLegacyAdapter(pgliteRepository);
      }
    }
    
    // If explicitly configured, use that provider
    if (configuredProvider === DB_PROVIDERS.SUPABASE) {
      // Check if Supabase is actually available
      if (!supabaseClient.isAvailable()) {
        console.warn('[SessionRepository] Supabase configured but not available, falling back to PGLite');
        return this.createLegacyAdapter(pgliteRepository);
      }
      
      if (!this.supabaseRepository) {
        this.supabaseRepository = this.createSupabaseLegacyAdapter(new SupabaseSessionRepository());
      }
      return this.supabaseRepository;
    } else if (configuredProvider === DB_PROVIDERS.SQLITE) {
      return this.createLegacyAdapter(sqliteRepository);
    }
    
    // Auto-detection logic with PGLite preference
    if (!this.authService) {
      // Default to PGLite for better performance
      return this.createLegacyAdapter(pgliteRepository);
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
          return this.createLegacyAdapter(pgliteRepository);
        }
        
        if (!this.supabaseRepository) {
          this.supabaseRepository = this.createSupabaseLegacyAdapter(new SupabaseSessionRepository());
        }
        return this.supabaseRepository;
      } else {
        // Default to PGLite for logged-in users
        return this.createLegacyAdapter(pgliteRepository);
      }
    }
    
    // Final fallback to PGLite
    return this.createLegacyAdapter(pgliteRepository);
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
  async getById(id: string): Promise<Session | null> {
    return await this.getBaseRepository().getById(id);
  }

  /**
   * Create a new session for the current user
   */
  async create(type: SessionType = 'ask'): Promise<string> {
    const uid = this.ensureAuthenticated();
    const sessionId = await this.getBaseRepository().create(uid, type);
    
    // Queue sync operation if using cloud sync
    if (process.env.MINDSTREAM_USE_SUPABASE === 'true' && supabaseClient.isAvailable()) {
      try {
        const sessionData = await this.getById(sessionId);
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
  async getAllByUserId(): Promise<Session[]> {
    const uid = this.ensureAuthenticated();
    return await this.getBaseRepository().getAllByUserId(uid);
  }

  /**
   * Update session title
   */
  async updateTitle(id: string, title: string): Promise<SessionOperationResult> {
    const result = await this.getBaseRepository().updateTitle(id, title);
    
    // Queue sync operation if using cloud sync
    if (process.env.MINDSTREAM_USE_SUPABASE === 'true' && supabaseClient.isAvailable()) {
      try {
        const uid = this.getCurrentUserId();
        if (uid) {
          const sessionData = await this.getById(id);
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
  async deleteWithRelatedData(id: string): Promise<SessionOperationResult> {
    return await this.getBaseRepository().deleteWithRelatedData(id);
  }

  /**
   * End a session
   */
  async end(id: string): Promise<SessionOperationResult> {
    return await this.getBaseRepository().end(id);
  }

  /**
   * Update session type
   */
  async updateType(id: string, type: SessionType): Promise<SessionOperationResult> {
    return await this.getBaseRepository().updateType(id, type);
  }

  /**
   * Touch session (update timestamp)
   */
  async touch(id: string): Promise<SessionOperationResult> {
    return await this.getBaseRepository().touch(id);
  }

  /**
   * Get or create active session for the current user
   */
  async getOrCreateActive(requestedType: SessionType = 'ask'): Promise<string> {
    const uid = this.ensureAuthenticated();
    return await this.getBaseRepository().getOrCreateActive(uid, requestedType);
  }

  /**
   * End all active sessions for the current user
   */
  async endAllActiveSessions(): Promise<SessionOperationResult> {
    const uid = this.ensureAuthenticated();
    return await this.getBaseRepository().endAllActiveSessions(uid);
  }

  /**
   * Create a legacy adapter that converts RepositoryOperationResult to SessionOperationResult
   */
  private createLegacyAdapter(repository: any): LegacySessionRepository {
    return {
      getById: (id: string) => repository.getById(id),
      create: (uid: string, type?: SessionType) => repository.create(uid, type),
      getAllByUserId: (uid: string) => repository.getAllByUserId(uid),
      updateTitle: async (id: string, title: string): Promise<SessionOperationResult> => {
        const result = await repository.updateTitle(id, title);
        return { ...result, changes: result.success ? 1 : 0 };
      },
      deleteWithRelatedData: async (id: string): Promise<SessionOperationResult> => {
        const result = await repository.deleteWithRelatedData(id);
        return { ...result, changes: result.success ? 1 : 0 };
      },
      end: async (id: string): Promise<SessionOperationResult> => {
        const result = await repository.end(id);
        return { ...result, changes: result.success ? 1 : 0 };
      },
      updateType: async (id: string, type: SessionType): Promise<SessionOperationResult> => {
        const result = await repository.updateType(id, type);
        return { ...result, changes: result.success ? 1 : 0 };
      },
      touch: async (id: string): Promise<SessionOperationResult> => {
        const result = await repository.touch(id);
        return { ...result, changes: result.success ? 1 : 0 };
      },
      getOrCreateActive: (uid: string, requestedType?: SessionType) => repository.getOrCreateActive(uid, requestedType),
      endAllActiveSessions: async (uid: string): Promise<SessionOperationResult> => {
        const result = await repository.endAllActiveSessions(uid);
        return { ...result, changes: result.success ? 1 : 0 };
      }
    };
  }

  /**
   * Create legacy adapter for Supabase repository
   * Converts Session objects to string IDs for backward compatibility
   */
  private createSupabaseLegacyAdapter(repository: SupabaseSessionRepository): LegacySessionRepository {
    return {
      getById: (id: string) => repository.getById(id),
      create: async (uid: string, type?: SessionType) => {
        // Use createSession which returns string ID directly
        return await repository.createSession(uid, type || 'ask');
      },
      getAllByUserId: (uid: string) => repository.getAllByUserId(uid),
      updateTitle: (id: string, title: string) => repository.updateTitle(id, title),
      deleteWithRelatedData: (id: string) => repository.deleteWithRelatedData(id),
      end: (id: string) => repository.end(id),
      updateType: (id: string, type: SessionType) => repository.updateType(id, type),
      touch: (id: string) => repository.touch(id),
      getOrCreateActive: (uid: string, requestedType?: SessionType) => repository.getOrCreateActive(uid, requestedType),
      endAllActiveSessions: (uid: string) => repository.endAllActiveSessions(uid)
    };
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