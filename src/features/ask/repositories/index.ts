// TypeScript errors suppressed during migration
import type {
  RepositoryFactory
} from '@mindstream/types';
import type {
  AIMessage,
  AIMessageRole
} from '@mindstream/types';

import sqliteRepository from './sqlite.repository';
import type { AiMessageInput, MessageCreationResult } from './sqlite.repository';

/**
 * Auth service interface for dependency injection
 */
interface AuthService {
  getCurrentUserId(): string | null;
}

/**
 * Ask message input without UID (injected automatically)
 */
interface AskMessageInput {
  sessionId: string;
  role: AIMessageRole;
  content: string;
  model?: string;
}

/**
 * Ask repository interface for legacy compatibility
 */
interface LegacyAskRepository {
  addAiMessage(input: AiMessageInput): MessageCreationResult;
  getAllAiMessagesBySessionId(sessionId: string): AIMessage[];
}

/**
 * Ask repository adapter interface
 */
interface AskRepositoryAdapter extends RepositoryFactory {
  // Repository operations
  addAiMessage(input: AskMessageInput): MessageCreationResult;
  getAllAiMessagesBySessionId(sessionId: string): AIMessage[];
}

/**
 * Ask Repository Factory with TypeScript typing
 * 
 * Provides AI message repository operations with automatic
 * user context injection from the auth service.
 */
class AskRepositoryFactory implements AskRepositoryAdapter {
  private authService: AuthService;

  constructor() {
    this.authService = require('../../common/services/authService').default;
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
    return this.authService.getCurrentUserId();
  }

  /**
   * Get the current team context (not applicable for ask operations)
   */
  getCurrentTeamId(): string | null {
    return null;
  }

  /**
   * Get the appropriate repository based on configuration
   */
  private getBaseRepository(): LegacyAskRepository {
    return sqliteRepository;
  }

  // =====================================
  // Repository Operations
  // =====================================

  /**
   * Add AI message with automatic UID injection
   */
  addAiMessage(input: AskMessageInput): MessageCreationResult {
    const uid = this.getCurrentUserId();
    if (!uid) {
      throw new Error('User must be authenticated');
    }
    return this.getBaseRepository().addAiMessage({ 
      uid, 
      sessionId: input.sessionId, 
      role: input.role, 
      content: input.content, 
      model: input.model 
    });
  }

  /**
   * Get all AI messages for a session
   * This function does not require a UID at the service level.
   */
  getAllAiMessagesBySessionId(sessionId: string): AIMessage[] {
    return this.getBaseRepository().getAllAiMessagesBySessionId(sessionId);
  }
}

// Create singleton instance
const askRepositoryAdapter = new AskRepositoryFactory();

// Export the adapter instance as default and as named exports for compatibility
export default askRepositoryAdapter;

// Legacy exports for backward compatibility
export const {
  addAiMessage,
  getAllAiMessagesBySessionId
} = askRepositoryAdapter;

// Export types for type checking
export type {
  AskRepositoryAdapter,
  AuthService,
  LegacyAskRepository,
  AskMessageInput,
  MessageCreationResult
};