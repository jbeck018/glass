/**
 * Team Bridge - IPC Bridge for Team Management Operations
 * Handles all team-related IPC communication between renderer and main process
 * Type-safe implementation with comprehensive error handling and performance monitoring
 */

import { ipcMain, BrowserWindow, IpcMainInvokeEvent } from 'electron';
import type {
  IPCChannelName,
  IPCChannelArgs,
  IPCChannelReturn,
  TeamCreationData,
  TeamUpdateData,
  MemberInviteData,
  MemberRoleUpdateData,
  MemberRemovalData,
  PermissionCheckData,
  ActivityTrackingData,
  AnalyticsData,
  TeamSearchData,
  Team,
  TeamMember,
  User
} from '../../packages/types/src/ipc/channels';

const authService = require('../features/common/services/authService').default;
const { performance } = require('perf_hooks');

/**
 * Team service interface types
 */
interface TeamService {
  createTeam(teamData: TeamCreationData, userId: string): Promise<{ team: Team }>;
  getUserTeams(userId: string): Promise<Team[]>;
  getTeamDetails(teamId: string): Promise<Team | null>;
  updateTeam(teamId: string, updates: Partial<Team>, userId: string): Promise<Team>;
  deleteTeam(teamId: string, userId: string): Promise<void>;
  getTeamMembers(teamId: string): Promise<TeamMember[]>;
  inviteMember(teamId: string, email: string, role: string, inviterId: string): Promise<unknown>;
  updateMemberRole(teamId: string, memberId: string, newRole: string, updaterId: string): Promise<void>;
  removeMember(teamId: string, memberId: string, removerId: string): Promise<void>;
  getTeamInvitations(teamId: string): Promise<unknown[]>;
  acceptInvitation(invitationId: string, userId: string): Promise<{ team_id: string }>;
  rejectInvitation(invitationId: string, userId: string): Promise<unknown>;
  switchActiveTeam(teamId: string, userId: string): Promise<Team>;
  getCurrentTeam(userId: string): Promise<Team | null>;
  searchTeams(query: string, filters: Record<string, unknown>, userId: string): Promise<Team[]>;
  getTeamStatistics(teamId: string): Promise<Record<string, unknown>>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
}

interface TeamPermissionService {
  hasPermission(teamId: string, userId: string, resource: string, action: string, resourceId?: string): Promise<boolean>;
  getUserPermissions(teamId: string, userId: string): Promise<Record<string, boolean>>;
}

interface TeamAnalyticsService {
  getTeamAnalytics(teamId: string, options: Record<string, unknown>): Promise<Record<string, unknown>>;
  trackActivity(teamId: string, userId: string, activity: Record<string, unknown>): Promise<void>;
}

interface TeamServices {
  teamService: TeamService;
  permissionService: TeamPermissionService;
  analyticsService: TeamAnalyticsService;
}

// Services will be initialized from global context
let teamService: TeamService | null = null;
let teamPermissionService: TeamPermissionService | null = null;
let teamAnalyticsService: TeamAnalyticsService | null = null;

/**
 * Function to get services from global context
 */
function getTeamServices(): TeamServices {
  if (!(global as any).teamServices) {
    throw new Error('Team services not initialized. Make sure team services are initialized before using bridges.');
  }
  
  if (!teamService) {
    const services = (global as any).teamServices;
    teamService = services.teamService;
    teamPermissionService = services.permissionService;
    teamAnalyticsService = services.analyticsService;
  }
  
  if (!teamService || !teamPermissionService || !teamAnalyticsService) {
    throw new Error('Required team services not available');
  }
  
  return { 
    teamService, 
    teamPermissionService, 
    teamAnalyticsService 
  };
}

/**
 * Type-safe IPC handler registration for team operations
 */
type TeamIPCHandler<T extends IPCChannelName> = (
  event: IpcMainInvokeEvent,
  ...args: IPCChannelArgs<T>
) => Promise<IPCChannelReturn<T>> | IPCChannelReturn<T>;

/**
 * Register a type-safe team IPC handler
 */
function registerTeamHandler<T extends IPCChannelName>(
  channel: T,
  handler: TeamIPCHandler<T>
): void {
  ipcMain.handle(channel, handler);
}

/**
 * Broadcast team event to all renderer windows
 */
function broadcastTeamEvent(channel: string, data: unknown): void {
  BrowserWindow.getAllWindows().forEach(win => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, data);
    }
  });
}

/**
 * Team Bridge Interface
 */
interface ITeamBridge {
  initialize(): Promise<void>;
  isInitialized(): boolean;
  getStatus(): Record<string, unknown>;
}

/**
 * Team Bridge Implementation
 */
class TeamBridge implements ITeamBridge {
  private initialized = false;

  /**
   * Initialize team management IPC handlers
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      console.warn('[TeamBridge] Already initialized');
      return;
    }

    console.log('[TeamBridge] Initializing team management IPC handlers...');
    
    // Initialize service references
    try {
      getTeamServices();
      console.log('[TeamBridge] Team services loaded successfully');
    } catch (error) {
      console.warn('[TeamBridge] Team services not yet available, will retry on first use:', (error as Error).message);
    }

    try {
      this.registerTeamManagementHandlers();
      this.registerMemberManagementHandlers();
      this.registerInvitationHandlers();
      this.registerPermissionHandlers();
      this.registerAnalyticsHandlers();
      this.registerUtilityHandlers();
      this.setupEventListeners();

      this.initialized = true;
      console.log('[TeamBridge] Team management IPC handlers initialized successfully.');
    } catch (error) {
      console.error('[TeamBridge] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Register team management IPC handlers
   */
  private registerTeamManagementHandlers(): void {
    // Create team
    registerTeamHandler('team:create', async (event, teamData) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to create team');
        }

        // Validate input data
        if (!teamData || typeof teamData !== 'object') {
          throw new Error('Invalid team data provided');
        }

        const { teamService: ts } = getTeamServices();
        const result = await ts.createTeam(teamData, currentUserId);
        
        // Broadcast team creation to all windows
        broadcastTeamEvent('team:created', {
          team: result.team,
          creator: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team created successfully in ${duration.toFixed(2)}ms`);
        
        return result.team;
      } catch (error) {
        console.error('[TeamBridge] Failed to create team:', error);
        throw error;
      }
    });

    // Get user teams
    registerTeamHandler('team:get-user-teams', async (event) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get teams');
        }

        const { teamService: ts } = getTeamServices();
        const teams = await ts.getUserTeams(currentUserId);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Retrieved ${teams.length} teams in ${duration.toFixed(2)}ms`);
        
        return teams;
      } catch (error) {
        console.error('[TeamBridge] Failed to get user teams:', error);
        throw error;
      }
    });

    // Get team details
    registerTeamHandler('team:get-details', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get team details');
        }

        if (!teamId || typeof teamId !== 'string') {
          throw new Error('Valid team ID is required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to access team details');
        }

        const teamDetails = await ts.getTeamDetails(teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Retrieved team details in ${duration.toFixed(2)}ms`);
        
        return teamDetails;
      } catch (error) {
        console.error('[TeamBridge] Failed to get team details:', error);
        throw error;
      }
    });

    // Update team
    registerTeamHandler('team:update', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update team');
        }

        if (!data.teamId || !data.updates) {
          throw new Error('Team ID and updates are required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check admin permission
        const hasPermission = await tps.hasPermission(
          data.teamId, currentUserId, 'team', 'admin'
        );
        
        if (!hasPermission) {
          throw new Error('Admin permissions required to update team');
        }

        const updatedTeam = await ts.updateTeam(data.teamId, data.updates, currentUserId);
        
        // Broadcast team update to all windows
        broadcastTeamEvent('team:updated', {
          team_id: data.teamId,
          updates: data.updates,
          updated_by: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team updated successfully in ${duration.toFixed(2)}ms`);
        
        return updatedTeam;
      } catch (error) {
        console.error('[TeamBridge] Failed to update team:', error);
        throw error;
      }
    });

    // Delete team
    registerTeamHandler('team:delete', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to delete team');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check ownership or admin permission
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'team', 'delete'
        );
        
        if (!hasPermission) {
          throw new Error('Only team owners can delete teams');
        }

        await ts.deleteTeam(teamId, currentUserId);
        
        // Broadcast team deletion to all windows
        broadcastTeamEvent('team:deleted', {
          team_id: teamId,
          deleted_by: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team deleted successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[TeamBridge] Failed to delete team:', error);
        throw error;
      }
    });
  }

  /**
   * Register member management IPC handlers
   */
  private registerMemberManagementHandlers(): void {
    // Get team members
    registerTeamHandler('team:get-members', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get team members');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to view team members');
        }

        const members = await ts.getTeamMembers(teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Retrieved ${members.length} team members in ${duration.toFixed(2)}ms`);
        
        return members;
      } catch (error) {
        console.error('[TeamBridge] Failed to get team members:', error);
        throw error;
      }
    });

    // Invite member
    registerTeamHandler('team:invite-member', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to invite members');
        }

        if (!data.teamId || !data.email) {
          throw new Error('Team ID and email are required');
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(data.email)) {
          throw new Error('Invalid email format');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check invitation permission
        const hasPermission = await tps.hasPermission(
          data.teamId, currentUserId, 'members', 'invite'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to invite members');
        }

        const invitation = await ts.inviteMember(data.teamId, data.email, data.role, currentUserId);
        
        // Broadcast invitation to all windows
        broadcastTeamEvent('team:member-invited', {
          team_id: data.teamId,
          invitation: invitation,
          invited_by: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Member invited successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[TeamBridge] Failed to invite member:', error);
        throw error;
      }
    });

    // Update member role
    registerTeamHandler('team:update-member-role', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update member role');
        }

        if (!data.teamId || !data.memberId || !data.newRole) {
          throw new Error('Team ID, member ID, and new role are required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check permission to modify roles
        const hasPermission = await tps.hasPermission(
          data.teamId, currentUserId, 'members', 'manage'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to modify member roles');
        }

        await ts.updateMemberRole(data.teamId, data.memberId, data.newRole, currentUserId);
        
        // Broadcast role update to all windows
        broadcastTeamEvent('team:member-role-updated', {
          team_id: data.teamId,
          member_id: data.memberId,
          new_role: data.newRole,
          updated_by: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Member role updated successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[TeamBridge] Failed to update member role:', error);
        throw error;
      }
    });

    // Remove member
    registerTeamHandler('team:remove-member', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to remove member');
        }

        if (!data.teamId || !data.memberId) {
          throw new Error('Team ID and member ID are required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check permission to remove members
        const hasPermission = await tps.hasPermission(
          data.teamId, currentUserId, 'members', 'remove'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to remove members');
        }

        await ts.removeMember(data.teamId, data.memberId, currentUserId);
        
        // Broadcast member removal to all windows
        broadcastTeamEvent('team:member-removed', {
          team_id: data.teamId,
          member_id: data.memberId,
          removed_by: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Member removed successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[TeamBridge] Failed to remove member:', error);
        throw error;
      }
    });
  }

  /**
   * Register invitation management IPC handlers
   */
  private registerInvitationHandlers(): void {
    // Get team invitations
    registerTeamHandler('team:get-invitations', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get invitations');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check permission to view invitations
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'members', 'read'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to view invitations');
        }

        const invitations = await ts.getTeamInvitations(teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Retrieved ${invitations.length} invitations in ${duration.toFixed(2)}ms`);
        
        return invitations;
      } catch (error) {
        console.error('[TeamBridge] Failed to get invitations:', error);
        throw error;
      }
    });

    // Accept invitation
    registerTeamHandler('team:accept-invitation', async (event, invitationId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to accept invitation');
        }

        if (!invitationId) {
          throw new Error('Invitation ID is required');
        }

        const { teamService: ts } = getTeamServices();
        const result = await ts.acceptInvitation(invitationId, currentUserId);
        
        // Broadcast invitation acceptance to all windows
        broadcastTeamEvent('team:invitation-accepted', {
          invitation_id: invitationId,
          team_id: result.team_id,
          user_id: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Invitation accepted successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[TeamBridge] Failed to accept invitation:', error);
        throw error;
      }
    });

    // Reject invitation
    registerTeamHandler('team:reject-invitation', async (event, invitationId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to reject invitation');
        }

        if (!invitationId) {
          throw new Error('Invitation ID is required');
        }

        const { teamService: ts } = getTeamServices();
        const result = await ts.rejectInvitation(invitationId, currentUserId);
        
        // Broadcast invitation rejection to all windows
        broadcastTeamEvent('team:invitation-rejected', {
          invitation_id: invitationId,
          user_id: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Invitation rejected successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[TeamBridge] Failed to reject invitation:', error);
        throw error;
      }
    });
  }

  /**
   * Register permission management IPC handlers
   */
  private registerPermissionHandlers(): void {
    // Check permission
    registerTeamHandler('team:check-permission', async (event, data) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to check permissions');
        }

        if (!data.teamId || !data.resource || !data.action) {
          throw new Error('Team ID, resource, and action are required');
        }

        const { teamPermissionService: tps } = getTeamServices();
        const hasPermission = await tps.hasPermission(
          data.teamId, currentUserId, data.resource, data.action, data.resourceId
        );
        
        return hasPermission;
      } catch (error) {
        console.error('[TeamBridge] Failed to check permission:', error);
        throw error;
      }
    });

    // Get user permissions
    registerTeamHandler('team:get-user-permissions', async (event, teamId) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get permissions');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamPermissionService: tps } = getTeamServices();
        const permissions = await tps.getUserPermissions(teamId, currentUserId);
        
        return permissions;
      } catch (error) {
        console.error('[TeamBridge] Failed to get user permissions:', error);
        throw error;
      }
    });
  }

  /**
   * Register analytics IPC handlers
   */
  private registerAnalyticsHandlers(): void {
    // Get analytics
    registerTeamHandler('team:get-analytics', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get analytics');
        }

        if (!data.teamId) {
          throw new Error('Team ID is required');
        }

        const { teamAnalyticsService: tas, teamPermissionService: tps } = getTeamServices();
        
        // Check analytics permission
        const hasPermission = await tps.hasPermission(
          data.teamId, currentUserId, 'analytics', 'read'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to view analytics');
        }

        const analytics = await tas.getTeamAnalytics(data.teamId, data.options);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Retrieved team analytics in ${duration.toFixed(2)}ms`);
        
        return analytics;
      } catch (error) {
        console.error('[TeamBridge] Failed to get team analytics:', error);
        throw error;
      }
    });

    // Track activity
    registerTeamHandler('team:track-activity', async (event, data) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to track activity');
        }

        if (!data.teamId || !data.activity) {
          throw new Error('Team ID and activity data are required');
        }

        const { teamAnalyticsService: tas, teamPermissionService: tps } = getTeamServices();
        
        // Check if user is team member
        const hasAccess = await tps.hasPermission(
          data.teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('User is not a member of this team');
        }

        await tas.trackActivity(data.teamId, currentUserId, data.activity);
      } catch (error) {
        console.error('[TeamBridge] Failed to track activity:', error);
        throw error;
      }
    });
  }

  /**
   * Register utility IPC handlers
   */
  private registerUtilityHandlers(): void {
    // Switch team
    registerTeamHandler('team:switch', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to switch teams');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Verify user is member of target team
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('User is not a member of this team');
        }

        const result = await ts.switchActiveTeam(teamId, currentUserId);
        
        // Broadcast team switch to all windows
        broadcastTeamEvent('team:switched', {
          team_id: teamId,
          user_id: currentUserId,
          team_data: result
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team switched successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[TeamBridge] Failed to switch team:', error);
        throw error;
      }
    });

    // Get current team
    registerTeamHandler('team:get-current', async (event) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get current team');
        }

        const { teamService: ts } = getTeamServices();
        const currentTeam = await ts.getCurrentTeam(currentUserId);
        
        return currentTeam;
      } catch (error) {
        console.error('[TeamBridge] Failed to get current team:', error);
        throw error;
      }
    });

    // Search teams
    registerTeamHandler('team:search', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to search teams');
        }

        if (!data.query || typeof data.query !== 'string') {
          throw new Error('Search query is required');
        }

        const { teamService: ts } = getTeamServices();
        const results = await ts.searchTeams(data.query, data.filters || {}, currentUserId);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Search completed in ${duration.toFixed(2)}ms`);
        
        return results;
      } catch (error) {
        console.error('[TeamBridge] Failed to search teams:', error);
        throw error;
      }
    });

    // Get statistics
    registerTeamHandler('team:get-statistics', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get statistics');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to view team statistics');
        }

        const stats = await ts.getTeamStatistics(teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Retrieved team statistics in ${duration.toFixed(2)}ms`);
        
        return stats;
      } catch (error) {
        console.error('[TeamBridge] Failed to get team statistics:', error);
        throw error;
      }
    });
  }

  /**
   * Setup event listeners for team service events
   */
  private setupEventListeners(): void {
    try {
      const { teamService: ts } = getTeamServices();
      
      if (ts && ts.on) {
        ts.on('team-updated', (data: unknown) => {
          broadcastTeamEvent('team:team-updated', data);
        });

        ts.on('member-joined', (data: unknown) => {
          broadcastTeamEvent('team:member-joined', data);
        });

        ts.on('member-left', (data: unknown) => {
          broadcastTeamEvent('team:member-left', data);
        });
      }
    } catch (error) {
      console.warn('[TeamBridge] Could not setup team service event listeners:', (error as Error).message);
    }
  }

  /**
   * Check if the bridge is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get bridge status information
   */
  getStatus(): Record<string, unknown> {
    return {
      initialized: this.initialized,
      services_available: {
        team: !!teamService,
        permission: !!teamPermissionService,
        analytics: !!teamAnalyticsService
      },
      global_services: !!(global as any).teamServices
    };
  }
}

// Create and export singleton instance
const teamBridge = new TeamBridge();

export default teamBridge;
export { TeamBridge, type ITeamBridge };

// Legacy CommonJS export for backward compatibility
module.exports = teamBridge;