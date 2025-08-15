/**
 * Team Context Service
 * Provides team context switching and management utilities throughout the application
 */

import type { Team, TeamMember } from '../config/schema';

// Event types for team context changes
export type TeamContextEvent = 'team-switched' | 'team-context-cleared';

// Team context event data interfaces
export interface TeamSwitchedData {
  previousTeamId: string | null;
  newTeamId: string;
  userId: string;
  timestamp: string;
}

export interface TeamContextClearedData {
  previousTeamId: string | null;
  userId: string;
  timestamp: string;
}

export type TeamContextEventData = TeamSwitchedData | TeamContextClearedData;

// Team context listener type
export type TeamContextListener = (event: TeamContextEvent, data: TeamContextEventData) => void;

// Team context information interface
export interface TeamContext {
  teamId: string;
  teamDetails?: Team | null;
  timestamp: string;
  error?: string;
}

// Data operation interface for context application
export interface DataOperation {
  [key: string]: any;
  teamId?: string;
  contextApplied?: boolean;
  timestamp?: string;
}

// Team services interface for dependency injection
export interface TeamServices {
  permissionService?: {
    hasPermission(teamId: string, userId: string, resource: string, action: string): Promise<boolean>;
  };
  teamService?: {
    getTeamDetails(teamId: string): Promise<Team | null>;
  };
}

// Global services interface
declare global {
  var teamServices: TeamServices | undefined;
}

// Session repository interface for contextual operations
export interface SessionRepository {
  getAllByUserId(userId: string): Promise<any[]>;
  create(type: string, options?: any): Promise<any>;
}

// Contextual session repository interface
export interface ContextualSessionRepository extends SessionRepository {
  getAllByUserId(userId: string): Promise<any[]>;
  create(type: string, options?: DataOperation): Promise<any>;
}

// Service statistics interface
export interface TeamContextStatistics {
  currentTeamId: string | null;
  isInTeamContext: boolean;
  listenerCount: number;
  timestamp: string;
}

/**
 * Team Context Service Class
 * Manages team context switching with comprehensive type safety
 */
export class TeamContextService {
  private currentTeamId: string | null = null;
  private readonly listeners: Set<TeamContextListener> = new Set();

  /**
   * Get current active team ID
   */
  getCurrentTeamId(): string | null {
    return this.currentTeamId;
  }

  /**
   * Switch to a different team context
   */
  async switchTeam(teamId: string, userId: string): Promise<boolean> {
    try {
      // Validate team access if team services are available
      if (global.teamServices?.permissionService) {
        const hasAccess = await global.teamServices.permissionService.hasPermission(
          teamId, 
          userId, 
          'team', 
          'read'
        );
        
        if (!hasAccess) {
          console.warn(`[TeamContext] User ${userId} does not have access to team ${teamId}`);
          return false;
        }
      }

      const previousTeamId = this.currentTeamId;
      this.currentTeamId = teamId;

      console.log(`[TeamContext] Switched from team ${previousTeamId} to ${teamId} for user ${userId}`);

      // Notify all listeners about team switch
      this.notifyListeners('team-switched', {
        previousTeamId,
        newTeamId: teamId,
        userId,
        timestamp: new Date().toISOString()
      });

      return true;
    } catch (error) {
      console.error('[TeamContext] Failed to switch team:', error);
      return false;
    }
  }

  /**
   * Clear team context (switch to personal context)
   */
  clearTeamContext(userId: string): void {
    const previousTeamId = this.currentTeamId;
    this.currentTeamId = null;

    console.log(`[TeamContext] Cleared team context for user ${userId}`);

    this.notifyListeners('team-context-cleared', {
      previousTeamId,
      userId,
      timestamp: new Date().toISOString()
    });
  }

  /**
   * Check if currently in a team context
   */
  isInTeamContext(): boolean {
    return this.currentTeamId !== null;
  }

  /**
   * Get team context information
   */
  async getTeamContext(): Promise<TeamContext | null> {
    if (!this.currentTeamId) {
      return null;
    }

    try {
      let teamDetails: Team | null = null;
      
      // Get team details if team services are available
      if (global.teamServices?.teamService) {
        teamDetails = await global.teamServices.teamService.getTeamDetails(this.currentTeamId);
      }

      return {
        teamId: this.currentTeamId,
        teamDetails,
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      console.error('[TeamContext] Failed to get team context:', error);
      return {
        teamId: this.currentTeamId,
        error: (error as Error).message,
        timestamp: new Date().toISOString()
      };
    }
  }

  /**
   * Add listener for team context changes
   */
  addListener(listener: TeamContextListener): void {
    this.listeners.add(listener);
  }

  /**
   * Remove listener for team context changes
   */
  removeListener(listener: TeamContextListener): void {
    this.listeners.delete(listener);
  }

  /**
   * Notify all listeners about context changes
   */
  private notifyListeners(event: TeamContextEvent, data: TeamContextEventData): void {
    for (const listener of this.listeners) {
      try {
        listener(event, data);
      } catch (error) {
        console.error('[TeamContext] Listener error:', error);
      }
    }
  }

  /**
   * Apply team context to data operations
   */
  applyTeamContext<T extends DataOperation>(operation: T): T & { teamId?: string; contextApplied: boolean; timestamp: string } {
    if (!this.currentTeamId) {
      return {
        ...operation,
        contextApplied: false,
        timestamp: new Date().toISOString()
      };
    }

    return {
      ...operation,
      teamId: this.currentTeamId,
      contextApplied: true,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Filter data by team context
   */
  filterByTeamContext<T extends Record<string, any>>(
    data: T[], 
    teamIdField: keyof T = 'teamId' as keyof T
  ): T[] {
    if (!Array.isArray(data) || !this.currentTeamId) {
      return data;
    }

    return data.filter(item => 
      item[teamIdField] === this.currentTeamId || 
      item[teamIdField] === null || 
      item[teamIdField] === undefined
    );
  }

  /**
   * Get context-aware session repository
   * Note: This method uses dynamic import to avoid circular dependencies
   */
  async getContextualSessionRepository(): Promise<ContextualSessionRepository> {
    try {
      // Dynamic import to avoid circular dependencies
      const sessionRepository = await import('../repositories/session') as any;
      
      return {
        ...sessionRepository.default,
        getAllByUserId: async (userId: string) => {
          const sessions = await sessionRepository.default.getAllByUserId(userId);
          return this.filterByTeamContext(sessions, 'team_id');
        },
        create: async (type: string, options: DataOperation = {}) => {
          const contextualOptions = this.applyTeamContext(options);
          return await sessionRepository.default.create(type, contextualOptions);
        }
      };
    } catch (error) {
      console.error('[TeamContext] Failed to get contextual session repository:', error);
      throw new Error('Failed to initialize contextual session repository');
    }
  }

  /**
   * Create team-aware query filters
   */
  createTeamFilter<T extends Record<string, any>>(
    baseFilter: Partial<T> = {},
    teamIdField: keyof T = 'teamId' as keyof T
  ): Partial<T> {
    if (!this.currentTeamId) {
      return baseFilter;
    }

    return {
      ...baseFilter,
      [teamIdField]: this.currentTeamId
    } as Partial<T>;
  }

  /**
   * Validate team context for operations
   */
  validateTeamContext(requiredTeamId?: string): boolean {
    if (requiredTeamId && this.currentTeamId !== requiredTeamId) {
      console.warn(`[TeamContext] Operation requires team ${requiredTeamId} but current context is ${this.currentTeamId}`);
      return false;
    }

    return true;
  }

  /**
   * Get team isolation scope for data operations
   */
  getIsolationScope(): { teamId: string | null; isIsolated: boolean } {
    return {
      teamId: this.currentTeamId,
      isIsolated: this.currentTeamId !== null
    };
  }

  /**
   * Reset team context service
   */
  reset(): void {
    this.currentTeamId = null;
    this.listeners.clear();
    console.log('[TeamContext] Service reset');
  }

  /**
   * Get service statistics
   */
  getStatistics(): TeamContextStatistics {
    return {
      currentTeamId: this.currentTeamId,
      isInTeamContext: this.isInTeamContext(),
      listenerCount: this.listeners.size,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Create a scoped context for temporary operations
   */
  async withTeamContext<T>(
    teamId: string, 
    userId: string, 
    operation: () => Promise<T>
  ): Promise<T> {
    const originalTeamId = this.currentTeamId;
    
    try {
      const switchResult = await this.switchTeam(teamId, userId);
      if (!switchResult) {
        throw new Error(`Failed to switch to team context: ${teamId}`);
      }

      return await operation();
    } finally {
      // Restore original context
      if (originalTeamId) {
        await this.switchTeam(originalTeamId, userId);
      } else {
        this.clearTeamContext(userId);
      }
    }
  }

  /**
   * Serialize current state for persistence or debugging
   */
  serialize(): { currentTeamId: string | null; timestamp: string } {
    return {
      currentTeamId: this.currentTeamId,
      timestamp: new Date().toISOString()
    };
  }

  /**
   * Restore state from serialized data
   */
  deserialize(data: { currentTeamId: string | null }): void {
    this.currentTeamId = data.currentTeamId;
    console.log(`[TeamContext] State restored - team: ${this.currentTeamId}`);
  }
}

// Create singleton instance with proper typing
const teamContextService = new TeamContextService();

export default teamContextService;

// Export types for external use
export type {
  TeamContext,
  TeamContextEvent,
  TeamContextEventData,
  TeamContextListener,
  TeamContextStatistics,
  TeamServices,
  DataOperation,
  ContextualSessionRepository
};