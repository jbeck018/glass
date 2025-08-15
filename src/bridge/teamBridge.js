// src/bridge/teamBridge.js
const { ipcMain, BrowserWindow } = require('electron');
const authService = require('../features/common/services/authService').default;
const { performance } = require('perf_hooks');

// Services will be initialized from global context
let teamService = null;
let teamPermissionService = null;
let teamAnalyticsService = null;

// Function to get services from global context
function getTeamServices() {
    if (!global.teamServices) {
        throw new Error('Team services not initialized. Make sure team services are initialized before using bridges.');
    }
    
    if (!teamService) {
        teamService = global.teamServices.teamService;
        teamPermissionService = global.teamServices.permissionService;
        teamAnalyticsService = global.teamServices.analyticsService;
    }
    
    return { teamService, teamPermissionService, teamAnalyticsService };
}

/**
 * Team Bridge - IPC Bridge for Team Management Operations
 * Handles all team-related IPC communication between renderer and main process
 * Follows existing bridge patterns with comprehensive error handling and logging
 */
module.exports = {
  initialize() {
    console.log('[TeamBridge] Initializing team management IPC handlers...');
    
    // Initialize service references
    try {
        getTeamServices();
        console.log('[TeamBridge] Team services loaded successfully');
    } catch (error) {
        console.warn('[TeamBridge] Team services not yet available, will retry on first use:', error.message);
    }

    // ========== TEAM MANAGEMENT ==========

    /**
     * Create a new team
     * @param {Object} teamData - Team creation data
     * @returns {Promise<Object>} Created team result
     */
    ipcMain.handle('team:create', async (event, teamData) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:created', {
              team: result.team,
              creator: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team created successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[TeamBridge] Failed to create team:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get user's teams
     * @returns {Promise<Object>} User teams result
     */
    ipcMain.handle('team:get-user-teams', async (event) => {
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
        
        return { success: true, data: teams };
      } catch (error) {
        console.error('[TeamBridge] Failed to get user teams:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get team details
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Team details result
     */
    ipcMain.handle('team:get-details', async (event, teamId) => {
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
        
        return { success: true, data: teamDetails };
      } catch (error) {
        console.error('[TeamBridge] Failed to get team details:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Update team settings
     * @param {string} teamId - Team ID
     * @param {Object} updates - Team updates
     * @returns {Promise<Object>} Update result
     */
    ipcMain.handle('team:update', async (event, { teamId, updates }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update team');
        }

        if (!teamId || !updates) {
          throw new Error('Team ID and updates are required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check admin permission
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'team', 'admin'
        );
        
        if (!hasPermission) {
          throw new Error('Admin permissions required to update team');
        }

        const updatedTeam = await ts.updateTeam(teamId, updates, currentUserId);
        
        // Broadcast team update to all windows
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:updated', {
              team_id: teamId,
              updates: updates,
              updated_by: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team updated successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: updatedTeam };
      } catch (error) {
        console.error('[TeamBridge] Failed to update team:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Delete team
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Delete result
     */
    ipcMain.handle('team:delete', async (event, teamId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:deleted', {
              team_id: teamId,
              deleted_by: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team deleted successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true };
      } catch (error) {
        console.error('[TeamBridge] Failed to delete team:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== TEAM MEMBER MANAGEMENT ==========

    /**
     * Get team members
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Team members result
     */
    ipcMain.handle('team:get-members', async (event, teamId) => {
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
        
        return { success: true, data: members };
      } catch (error) {
        console.error('[TeamBridge] Failed to get team members:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Invite team member
     * @param {string} teamId - Team ID
     * @param {string} email - Invitee email
     * @param {string} role - Member role
     * @returns {Promise<Object>} Invitation result
     */
    ipcMain.handle('team:invite-member', async (event, { teamId, email, role = 'member' }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to invite members');
        }

        if (!teamId || !email) {
          throw new Error('Team ID and email are required');
        }

        // Validate email format
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
          throw new Error('Invalid email format');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check invitation permission
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'members', 'invite'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to invite members');
        }

        const invitation = await ts.inviteMember(teamId, email, role, currentUserId);
        
        // Broadcast invitation to all windows
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:member-invited', {
              team_id: teamId,
              invitation: invitation,
              invited_by: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Member invited successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: invitation };
      } catch (error) {
        console.error('[TeamBridge] Failed to invite member:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Update member role
     * @param {string} teamId - Team ID
     * @param {string} memberId - Member user ID
     * @param {string} newRole - New role
     * @returns {Promise<Object>} Update result
     */
    ipcMain.handle('team:update-member-role', async (event, { teamId, memberId, newRole }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update member role');
        }

        if (!teamId || !memberId || !newRole) {
          throw new Error('Team ID, member ID, and new role are required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check permission to modify roles
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'members', 'manage'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to modify member roles');
        }

        await ts.updateMemberRole(teamId, memberId, newRole, currentUserId);
        
        // Broadcast role update to all windows
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:member-role-updated', {
              team_id: teamId,
              member_id: memberId,
              new_role: newRole,
              updated_by: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Member role updated successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true };
      } catch (error) {
        console.error('[TeamBridge] Failed to update member role:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Remove team member
     * @param {string} teamId - Team ID
     * @param {string} memberId - Member user ID
     * @returns {Promise<Object>} Removal result
     */
    ipcMain.handle('team:remove-member', async (event, { teamId, memberId }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to remove member');
        }

        if (!teamId || !memberId) {
          throw new Error('Team ID and member ID are required');
        }

        const { teamService: ts, teamPermissionService: tps } = getTeamServices();
        
        // Check permission to remove members
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'members', 'remove'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to remove members');
        }

        await ts.removeMember(teamId, memberId, currentUserId);
        
        // Broadcast member removal to all windows
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:member-removed', {
              team_id: teamId,
              member_id: memberId,
              removed_by: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Member removed successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true };
      } catch (error) {
        console.error('[TeamBridge] Failed to remove member:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== INVITATIONS ==========

    /**
     * Get team invitations
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Invitations result
     */
    ipcMain.handle('team:get-invitations', async (event, teamId) => {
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
        
        return { success: true, data: invitations };
      } catch (error) {
        console.error('[TeamBridge] Failed to get invitations:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Accept team invitation
     * @param {string} invitationId - Invitation ID
     * @returns {Promise<Object>} Accept result
     */
    ipcMain.handle('team:accept-invitation', async (event, invitationId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:invitation-accepted', {
              invitation_id: invitationId,
              team_id: result.team_id,
              user_id: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Invitation accepted successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[TeamBridge] Failed to accept invitation:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Reject team invitation
     * @param {string} invitationId - Invitation ID
     * @returns {Promise<Object>} Reject result
     */
    ipcMain.handle('team:reject-invitation', async (event, invitationId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:invitation-rejected', {
              invitation_id: invitationId,
              user_id: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Invitation rejected successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[TeamBridge] Failed to reject invitation:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== PERMISSIONS ==========

    /**
     * Check user permission
     * @param {string} teamId - Team ID
     * @param {string} resource - Resource type
     * @param {string} action - Action type
     * @param {string} resourceId - Optional resource ID
     * @returns {Promise<Object>} Permission check result
     */
    ipcMain.handle('team:check-permission', async (event, { teamId, resource, action, resourceId }) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to check permissions');
        }

        if (!teamId || !resource || !action) {
          throw new Error('Team ID, resource, and action are required');
        }

        const { teamPermissionService: tps } = getTeamServices();
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, resource, action, resourceId
        );
        
        return { success: true, data: { has_permission: hasPermission } };
      } catch (error) {
        console.error('[TeamBridge] Failed to check permission:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get user's team permissions
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Permissions result
     */
    ipcMain.handle('team:get-user-permissions', async (event, teamId) => {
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
        
        return { success: true, data: permissions };
      } catch (error) {
        console.error('[TeamBridge] Failed to get user permissions:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== ANALYTICS ==========

    /**
     * Get team analytics
     * @param {string} teamId - Team ID
     * @param {Object} options - Analytics options
     * @returns {Promise<Object>} Analytics result
     */
    ipcMain.handle('team:get-analytics', async (event, { teamId, options = {} }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get analytics');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamAnalyticsService: tas, teamPermissionService: tps } = getTeamServices();
        
        // Check analytics permission
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'analytics', 'read'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to view analytics');
        }

        const analytics = await tas.getTeamAnalytics(teamId, options);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Retrieved team analytics in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: analytics };
      } catch (error) {
        console.error('[TeamBridge] Failed to get team analytics:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Track team activity
     * @param {string} teamId - Team ID
     * @param {Object} activity - Activity data
     * @returns {Promise<Object>} Track result
     */
    ipcMain.handle('team:track-activity', async (event, { teamId, activity }) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to track activity');
        }

        if (!teamId || !activity) {
          throw new Error('Team ID and activity data are required');
        }

        const { teamAnalyticsService: tas, teamPermissionService: tps } = getTeamServices();
        
        // Check if user is team member
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('User is not a member of this team');
        }

        await tas.trackActivity(teamId, currentUserId, activity);
        
        return { success: true };
      } catch (error) {
        console.error('[TeamBridge] Failed to track activity:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== TEAM SWITCHING ==========

    /**
     * Switch active team
     * @param {string} teamId - Team ID to switch to
     * @returns {Promise<Object>} Switch result
     */
    ipcMain.handle('team:switch', async (event, teamId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:switched', {
              team_id: teamId,
              user_id: currentUserId,
              team_data: result
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Team switched successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[TeamBridge] Failed to switch team:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get current active team
     * @returns {Promise<Object>} Current team result
     */
    ipcMain.handle('team:get-current', async (event) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get current team');
        }

        const { teamService: ts } = getTeamServices();
        const currentTeam = await ts.getCurrentTeam(currentUserId);
        
        return { success: true, data: currentTeam };
      } catch (error) {
        console.error('[TeamBridge] Failed to get current team:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== UTILITY HANDLERS ==========

    /**
     * Search teams
     * @param {string} query - Search query
     * @param {Object} filters - Search filters
     * @returns {Promise<Object>} Search result
     */
    ipcMain.handle('team:search', async (event, { query, filters = {} }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to search teams');
        }

        if (!query || typeof query !== 'string') {
          throw new Error('Search query is required');
        }

        const { teamService: ts } = getTeamServices();
        const results = await ts.searchTeams(query, filters, currentUserId);
        
        const duration = performance.now() - startTime;
        console.log(`[TeamBridge] Search completed in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: results };
      } catch (error) {
        console.error('[TeamBridge] Failed to search teams:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get team statistics
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Statistics result
     */
    ipcMain.handle('team:get-statistics', async (event, teamId) => {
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
        
        return { success: true, data: stats };
      } catch (error) {
        console.error('[TeamBridge] Failed to get team statistics:', error);
        return { success: false, error: error.message };
      }
    });

    // Setup event listeners for team service events
    if (teamService.on) {
      teamService.on('team-updated', (data) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:team-updated', data);
          }
        });
      });

      teamService.on('member-joined', (data) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:member-joined', data);
          }
        });
      });

      teamService.on('member-left', (data) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('team:member-left', data);
          }
        });
      });
    }

    console.log('[TeamBridge] Team management IPC handlers initialized successfully.');
  }
};