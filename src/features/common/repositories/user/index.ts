import type {
  RepositoryFactory
} from '@mindstream/types';
import type {
  User,
  UserUpdate
} from '@mindstream/types';
import {
  createValidationError
} from '@mindstream/types';

import sqliteRepository from './sqlite.repository';
import type { UserOperationResult, UserInput } from './sqlite.repository';

/**
 * Auth service interface for dependency injection
 */
interface AuthService {
  getCurrentUserId(): string | null;
}

/**
 * User repository interface for legacy compatibility
 */
interface LegacyUserRepository {
  findOrCreate(user: UserInput): User;
  getById(uid: string): User | null;
  update(data: { uid: string; displayName: string }): UserOperationResult;
  setMigrationComplete(uid: string): UserOperationResult;
  deleteById(uid: string): UserOperationResult;
}

/**
 * User repository adapter interface
 */
interface UserRepositoryAdapter extends RepositoryFactory {
  // Repository operations
  findOrCreate(user: UserInput): User;
  getById(): User | null;
  update(updateData: Omit<{ uid: string; displayName: string }, 'uid'>): UserOperationResult;
  deleteById(): UserOperationResult;
}

/**
 * User Repository Factory with TypeScript typing
 * 
 * Provides user-specific repository operations with automatic
 * user context injection from the auth service.
 */
class UserRepositoryFactory implements UserRepositoryAdapter {
  private authService: AuthService | null = null;

  /**
   * Get auth service instance
   */
  private getAuthService(): AuthService {
    if (!this.authService) {
      this.authService = require('../../services/authService').default;
    }
    return this.authService;
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated(): boolean {
    return Boolean(this.getCurrentUserId());
  }

  /**
   * Get the current user ID
   */
  getCurrentUserId(): string | null {
    return this.getAuthService().getCurrentUserId();
  }

  /**
   * Get the current team context (not applicable for base user operations)
   */
  getCurrentTeamId(): string | null {
    return null;
  }

  /**
   * Get the appropriate repository based on configuration
   */
  private getBaseRepository(): LegacyUserRepository {
    return sqliteRepository;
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
   * Find or create user (upsert operation)
   * This function receives the full user object, which includes the uid. No need to inject.
   */
  findOrCreate(user: UserInput): User {
    return this.getBaseRepository().findOrCreate(user);
  }

  /**
   * Get current user by ID
   */
  getById(): User | null {
    const uid = this.ensureAuthenticated();
    return this.getBaseRepository().getById(uid);
  }

  /**
   * Update current user
   */
  update(updateData: Omit<{ uid: string; displayName: string }, 'uid'>): UserOperationResult {
    const uid = this.ensureAuthenticated();
    return this.getBaseRepository().update({ uid, ...updateData });
  }

  /**
   * Delete current user
   */
  deleteById(): UserOperationResult {
    const uid = this.ensureAuthenticated();
    return this.getBaseRepository().deleteById(uid);
  }

  /**
   * Mark migration as complete for current user
   */
  setMigrationComplete(): UserOperationResult {
    const uid = this.ensureAuthenticated();
    return this.getBaseRepository().setMigrationComplete(uid);
  }
}

// Create singleton instance
const userRepositoryAdapter = new UserRepositoryFactory();

// Export the adapter instance as default and as named exports for compatibility
export default userRepositoryAdapter;

// Legacy exports for backward compatibility
export const {
  findOrCreate,
  getById,
  update,
  deleteById
} = userRepositoryAdapter;

// Export types for type checking
export type {
  UserRepositoryAdapter,
  AuthService,
  LegacyUserRepository,
  UserOperationResult,
  UserInput
};