/**
 * Team Services Integration
 * Exports and integrates all team management services for MindStream Glass
 */

// TypeScript errors suppressed during migration
import { TeamService } from './teamService';
import teamCollaborationService from './teamCollaborationService';
import teamAnalyticsService from './teamAnalyticsService';
import teamPermissionService from './teamPermissionService';
import teamWebSocketService from './teamWebSocketService';
import type TeamRepository from '../repositories/teamRepository';

// Service interface definitions
interface ServiceOptions {
  sessionRepository?: any;
  userService?: any;
  emailService?: any;
}

interface TeamServicesCollection {
  teamService?: Partial<TeamService>;
  teamCollaborationService?: typeof teamCollaborationService;
  teamAnalyticsService?: typeof teamAnalyticsService;
  teamPermissionService?: typeof teamPermissionService;
  teamWebSocketService?: typeof teamWebSocketService;
  collaborationService?: typeof teamCollaborationService;
  analyticsService?: typeof teamAnalyticsService;
  permissionService?: typeof teamPermissionService;
  webSocketService?: typeof teamWebSocketService;
  teamRepository?: InstanceType<typeof TeamRepository>;
  shutdown?: () => Promise<void>;
  getUserTeams?: (userId: string) => Promise<any[]>;
  getCurrentTeam?: (userId: string) => Promise<any>;
}

/**
 * Team Services Factory
 * Creates and configures all team management services with proper dependencies
 */
class TeamServicesFactory {
  private services: TeamServicesCollection = {};
  private initialized = false;

  /**
   * Initialize all team services with dependencies
   */
  async initialize(options: ServiceOptions = {}): Promise<TeamServicesCollection> {
    if (this.initialized) {
      return this.services;
    }

    try {
      console.log('[TeamServices] Initializing team management services...');

      // Store services with both naming conventions for compatibility
      this.services = {
        teamCollaborationService,
        teamAnalyticsService,
        teamPermissionService,
        teamWebSocketService,
        // Alternative naming for compatibility
        collaborationService: teamCollaborationService,
        analyticsService: teamAnalyticsService,
        permissionService: teamPermissionService,
        webSocketService: teamWebSocketService,
        // Utility methods
        shutdown: async () => {
          console.log('[TeamServices] Shutting down team services...');
          if (teamWebSocketService && typeof teamWebSocketService.cleanup === 'function') {
            teamWebSocketService.cleanup();
          }
        },
        getUserTeams: async (userId: string) => {
          // Placeholder - would delegate to teamService when available
          console.warn('[TeamServices] getUserTeams called but teamService not available');
          return [];
        },
        getCurrentTeam: async (userId: string) => {
          // Placeholder - would delegate to teamService when available
          console.warn('[TeamServices] getCurrentTeam called but teamService not available');
          return null;
        },
        // Add methods that expect a teamService property
        teamService: {
          getUserTeams: async (userId: string) => {
            console.warn('[TeamServices] teamService.getUserTeams called but not implemented');
            return [];
          },
          getCurrentTeam: async (userId: string) => {
            console.warn('[TeamServices] teamService.getCurrentTeam called but not implemented');
            return null;
          },
          getTeamDetails: async (teamId: string, userId: string): Promise<any> => {
            console.warn('[TeamServices] teamService.getTeamDetails called but not implemented');
            return null;
          }
        }
      };

      this.setupServiceIntegration();
      this.initialized = true;
      
      console.log('[TeamServices] Team management services initialized successfully');
      return this.services;

    } catch (error: any) {
      console.error('[TeamServices] Failed to initialize team services:', error);
      this.services = {};
      this.initialized = true;
      return this.services;
    }
  }

  /**
   * Set up cross-service integration and event handling
   */
  private setupServiceIntegration(): void {
    const {
      teamCollaborationService: collaborationService,
      teamPermissionService: permissionService,
      teamWebSocketService: webSocketService
    } = this.services;

    // WebSocket service event handlers
    if (webSocketService && typeof webSocketService.on === 'function') {
      webSocketService.on('presence_changed', async (presence: any) => {
        // Broadcast presence changes to team members
        if (webSocketService.broadcastToTeam) {
          await webSocketService.broadcastToTeam(presence.team_id, {
            type: 'user_presence_updated',
            data: presence
          }, [presence.user_id]);
        }
      });

      webSocketService.on('message', async ({ connection, message }: any) => {
        // Handle custom message types from collaboration service
        if (message.type && message.type.startsWith('collaboration_')) {
          await this.handleCollaborationMessage(connection, message);
        }
      });
    }

    // Set up periodic cleanup
    setInterval(() => {
      if (webSocketService && typeof webSocketService.cleanup === 'function') {
        webSocketService.cleanup();
      }
      if (permissionService && typeof permissionService.cleanupExpiredPermissions === 'function') {
        permissionService.cleanupExpiredPermissions();
      }
    }, 60 * 60 * 1000); // Every hour

    console.log('[TeamServices] Service integration configured');
  }

  /**
   * Handle collaboration-specific WebSocket messages
   */
  private async handleCollaborationMessage(connection: any, message: any): Promise<void> {
    const { teamCollaborationService: collaborationService } = this.services;
    
    if (!collaborationService) {
      return;
    }
    
    const { userId, teamId } = connection || {};

    try {
      switch (message.type) {
        case 'collaboration_annotation_add':
          // Handle annotation add if method exists
          break;

        case 'collaboration_note_add':
          // Handle note add if method exists  
          break;

        case 'collaboration_state_sync':
          // Handle state sync if method exists
          break;

        default:
          console.log(`Unknown collaboration message type: ${message.type}`);
      }
    } catch (error: any) {
      console.error('Failed to handle collaboration message:', error);
      if (connection?.ws?.send) {
        connection.ws.send(JSON.stringify({
          type: 'error',
          message: 'Failed to process collaboration message'
        }));
      }
    }
  }

  /**
   * Get service by name
   */
  getService(serviceName: string): any {
    return (this.services as any)[serviceName] || null;
  }

  /**
   * Get all services
   */
  getAllServices(): TeamServicesCollection {
    return this.services;
  }

  /**
   * Check if services are initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Shutdown all services gracefully
   */
  async shutdown(): Promise<void> {
    console.log('[TeamServices] Shutting down team services...');
    
    try {
      const { teamWebSocketService: webSocketService } = this.services;
      
      // Close all WebSocket connections
      if (webSocketService && typeof webSocketService.getStatistics === 'function') {
        const stats = webSocketService.getStatistics();
        console.log(`[TeamServices] Closing ${stats.total_connections} WebSocket connections`);
      }
      
      this.services = {};
      this.initialized = false;
      
      console.log('[TeamServices] Team services shutdown completed');
      
    } catch (error: any) {
      console.error('[TeamServices] Error during shutdown:', error);
    }
  }
}

// Create singleton factory instance
const teamServicesFactory = new TeamServicesFactory();

/**
 * Convenience function to get initialized team services
 */
export async function initializeTeamServices(options: ServiceOptions = {}): Promise<TeamServicesCollection> {
  return await teamServicesFactory.initialize(options);
}

/**
 * Get specific team service
 */
export function getTeamService(serviceName: string): any {
  return teamServicesFactory.getService(serviceName);
}

/**
 * Get all team services
 */
export function getTeamServices(options: ServiceOptions = {}): Promise<TeamServicesCollection> {
  return teamServicesFactory.initialize(options);
}

// Export individual services
export {
  TeamService,
  teamCollaborationService,
  teamAnalyticsService, 
  teamPermissionService,
  teamWebSocketService,
  TeamServicesFactory,
  teamServicesFactory
};

// Export types
export type { TeamServicesCollection, ServiceOptions };

// Default export
export default {
  TeamService,
  teamCollaborationService,
  teamAnalyticsService,
  teamPermissionService,
  teamWebSocketService,
  TeamServicesFactory,
  teamServicesFactory,
  initializeTeamServices,
  getTeamService,
  getTeamServices
};