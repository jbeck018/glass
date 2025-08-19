/**
 * TeamBridge Unit Tests  
 * Comprehensive tests for team management IPC communication
 */

import { ipcMain, BrowserWindow, IpcMainInvokeEvent } from 'electron';
import teamBridge from '../../teamBridge';
import teamService from '../../../features/team/services/teamService';
import teamPermissionService from '../../../features/team/services/teamPermissionService';
import teamAnalyticsService from '../../../features/team/services/teamAnalyticsService';
import authService from '../../../features/common/services/authService';
import { testDataGenerators, assertionHelpers, testUtils } from '../../../../tests/helpers/teamTestHelpers';

// Type definitions for test objects
interface MockEvent extends Partial<IpcMainInvokeEvent> {
  returnValue?: any;
}

interface MockWindow {
  webContents: {
    send: jest.Mock;
  };
  isDestroyed: jest.Mock<boolean, []>;
}

// Mock all dependencies
jest.mock('../../../features/team/services/teamService');
jest.mock('../../../features/team/services/teamPermissionService');
jest.mock('../../../features/team/services/teamAnalyticsService');
jest.mock('../../../features/common/services/authService');

describe('TeamBridge', () => {
  let mockEvent: MockEvent;
  let mockWindow: MockWindow;

  beforeEach(() => {
    // Reset all mocks
    jest.clearAllMocks();
    
    // Create mock IPC event
    mockEvent = testUtils.createMockIpcEvent();
    
    // Create mock window
    mockWindow = {
      webContents: {
        send: jest.fn()
      },
      isDestroyed: jest.fn(() => false)
    };
    
    // Mock BrowserWindow.getAllWindows
    (BrowserWindow.getAllWindows as jest.Mock).mockReturnValue([mockWindow]);
    
    // Mock authService.getCurrentUserId
    (authService.getCurrentUserId as jest.Mock).mockReturnValue('user-123');
    
    // Initialize the bridge
    teamBridge.initialize();
  });

  describe('Initialization', () => {
    it('should register all IPC handlers', () => {
      expect(ipcMain.handle).toHaveBeenCalledWith('team:create', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:get-user-teams', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:get-details', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:update', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:delete', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:invite-member', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:accept-invitation', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:check-permission', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:get-analytics', expect.any(Function));
      expect(ipcMain.handle).toHaveBeenCalledWith('team:switch', expect.any(Function));
    });
  });

  describe('Team Management Handlers', () => {
    describe('team:create', () => {
      it('should create team successfully', async () => {
        const teamData = testDataGenerators.teamCreationData();
        const mockResult = {
          team: testUtils.createMockTeam(),
          role: 'admin' as const,
          isCreator: true
        };
        
        (teamService.createTeam as jest.Mock).mockResolvedValue(mockResult);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
        const result = await handler(mockEvent, teamData);
        
        expect(authService.getCurrentUserId).toHaveBeenCalled();
        expect(teamService.createTeam).toHaveBeenCalledWith(teamData, 'user-123');
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockResult);
        expect(mockWindow.webContents.send).toHaveBeenCalledWith('team:created', {
          team: mockResult.team,
          creator: 'user-123'
        });
      });

      it('should return error when user not authenticated', async () => {
        (authService.getCurrentUserId as jest.Mock).mockReturnValue(null);
        const teamData = testDataGenerators.teamCreationData();
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
        const result = await handler(mockEvent, teamData);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Authentication required to create team');
        expect(teamService.createTeam).not.toHaveBeenCalled();
      });

      it('should return error when team data is invalid', async () => {
        const invalidData = null;
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
        const result = await handler(mockEvent, invalidData);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Invalid team data provided');
      });

      it('should handle service errors gracefully', async () => {
        const teamData = testDataGenerators.teamCreationData();
        (teamService.createTeam as jest.Mock).mockRejectedValue(new Error('Service error'));
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
        const result = await handler(mockEvent, teamData);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Service error');
      });

      it('should not send broadcast to destroyed windows', async () => {
        const teamData = testDataGenerators.teamCreationData();
        const mockResult = { team: testUtils.createMockTeam() };
        
        (teamService.createTeam as jest.Mock).mockResolvedValue(mockResult);
        mockWindow.isDestroyed.mockReturnValue(true);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
        await handler(mockEvent, teamData);
        
        expect(mockWindow.webContents.send).not.toHaveBeenCalled();
      });
    });

    describe('team:get-user-teams', () => {
      it('should return user teams successfully', async () => {
        const mockTeams = [testUtils.createMockTeam(), testUtils.createMockTeam()];
        (teamService.getUserTeams as jest.Mock).mockResolvedValue(mockTeams);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-user-teams')[1];
        const result = await handler(mockEvent);
        
        expect(authService.getCurrentUserId).toHaveBeenCalled();
        expect(teamService.getUserTeams).toHaveBeenCalledWith('user-123');
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockTeams);
      });

      it('should return error when user not authenticated', async () => {
        (authService.getCurrentUserId as jest.Mock).mockReturnValue(null);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-user-teams')[1];
        const result = await handler(mockEvent);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Authentication required to get teams');
      });
    });

    describe('team:get-details', () => {
      it('should return team details with proper permissions', async () => {
        const teamId = 'team-123';
        const mockTeamDetails = {
          ...testUtils.createMockTeam(),
          members: [testUtils.createMockTeamMember()],
          stats: { member_count: 1 }
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.getTeamDetails as jest.Mock).mockResolvedValue(mockTeamDetails);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-details')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          teamId, 'user-123', 'team', 'read'
        );
        expect(teamService.getTeamDetails).toHaveBeenCalledWith(teamId);
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockTeamDetails);
      });

      it('should return error when user lacks permissions', async () => {
        const teamId = 'team-123';
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-details')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Insufficient permissions to access team details');
        expect(teamService.getTeamDetails).not.toHaveBeenCalled();
      });

      it('should return error when teamId is invalid', async () => {
        const invalidTeamId = null;
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-details')[1];
        const result = await handler(mockEvent, invalidTeamId);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Valid team ID is required');
      });
    });

    describe('team:update', () => {
      it('should update team with admin permissions', async () => {
        const teamId = 'team-123';
        const updates = { name: 'Updated Team' };
        const mockUpdatedTeam = testUtils.createMockTeam(updates);
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.updateTeam as jest.Mock).mockResolvedValue(mockUpdatedTeam);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:update')[1];
        const result = await handler(mockEvent, { teamId, updates });
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          teamId, 'user-123', 'team', 'admin'
        );
        expect(teamService.updateTeam).toHaveBeenCalledWith(teamId, updates, 'user-123');
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockUpdatedTeam);
        expect(mockWindow.webContents.send).toHaveBeenCalledWith('team:updated', {
          team_id: teamId,
          updates: updates,
          updated_by: 'user-123'
        });
      });

      it('should return error when user lacks admin permissions', async () => {
        const teamId = 'team-123';
        const updates = { name: 'Updated Team' };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:update')[1];
        const result = await handler(mockEvent, { teamId, updates });
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Admin permissions required to update team');
      });

      it('should return error when required parameters missing', async () => {
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:update')[1];
        const result = await handler(mockEvent, { teamId: 'team-123' }); // missing updates
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Team ID and updates are required');
      });
    });

    describe('team:delete', () => {
      it('should delete team with proper permissions', async () => {
        const teamId = 'team-123';
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.deleteTeam as jest.Mock).mockResolvedValue(undefined);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:delete')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          teamId, 'user-123', 'team', 'delete'
        );
        expect(teamService.deleteTeam).toHaveBeenCalledWith(teamId, 'user-123');
        expect(result.success).toBe(true);
        expect(mockWindow.webContents.send).toHaveBeenCalledWith('team:deleted', {
          team_id: teamId,
          deleted_by: 'user-123'
        });
      });

      it('should return error when user lacks delete permissions', async () => {
        const teamId = 'team-123';
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:delete')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Only team owners can delete teams');
      });
    });
  });

  describe('Member Management Handlers', () => {
    describe('team:invite-member', () => {
      it('should invite member with valid email and permissions', async () => {
        const params = {
          teamId: 'team-123',
          email: 'invite@example.com',
          role: 'member'
        };
        const mockInvitation = testUtils.createMockInvitation();
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.inviteMember as jest.Mock).mockResolvedValue(mockInvitation);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:invite-member')[1];
        const result = await handler(mockEvent, params);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          params.teamId, 'user-123', 'members', 'invite'
        );
        expect(teamService.inviteMember).toHaveBeenCalledWith(
          params.teamId, params.email, params.role, 'user-123'
        );
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockInvitation);
      });

      it('should return error for invalid email format', async () => {
        const params = {
          teamId: 'team-123',
          email: 'invalid-email',
          role: 'member'
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:invite-member')[1];
        const result = await handler(mockEvent, params);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Invalid email format');
        expect(teamService.inviteMember).not.toHaveBeenCalled();
      });

      it('should default to member role when not specified', async () => {
        const params = {
          teamId: 'team-123',
          email: 'invite@example.com'
          // role not specified
        };
        const mockInvitation = testUtils.createMockInvitation();
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.inviteMember as jest.Mock).mockResolvedValue(mockInvitation);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:invite-member')[1];
        await handler(mockEvent, params);
        
        expect(teamService.inviteMember).toHaveBeenCalledWith(
          params.teamId, params.email, 'member', 'user-123'
        );
      });

      it('should return error when user lacks invite permissions', async () => {
        const params = {
          teamId: 'team-123',
          email: 'invite@example.com',
          role: 'member'
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:invite-member')[1];
        const result = await handler(mockEvent, params);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Insufficient permissions to invite members');
      });
    });

    describe('team:update-member-role', () => {
      it('should update member role with proper permissions', async () => {
        const params = {
          teamId: 'team-123',
          memberId: 'user-456',
          newRole: 'admin'
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.updateMemberRole as jest.Mock).mockResolvedValue(undefined);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:update-member-role')[1];
        const result = await handler(mockEvent, params);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          params.teamId, 'user-123', 'members', 'manage'
        );
        expect(teamService.updateMemberRole).toHaveBeenCalledWith(
          params.teamId, params.memberId, params.newRole, 'user-123'
        );
        expect(result.success).toBe(true);
        expect(mockWindow.webContents.send).toHaveBeenCalledWith('team:member-role-updated', {
          team_id: params.teamId,
          member_id: params.memberId,
          new_role: params.newRole,
          updated_by: 'user-123'
        });
      });

      it('should return error when required parameters missing', async () => {
        const params = {
          teamId: 'team-123',
          memberId: 'user-456'
          // newRole missing
        };
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:update-member-role')[1];
        const result = await handler(mockEvent, params);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Team ID, member ID, and new role are required');
      });
    });

    describe('team:remove-member', () => {
      it('should remove member with proper permissions', async () => {
        const params = {
          teamId: 'team-123',
          memberId: 'user-456'
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.removeMember as jest.Mock).mockResolvedValue(undefined);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:remove-member')[1];
        const result = await handler(mockEvent, params);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          params.teamId, 'user-123', 'members', 'remove'
        );
        expect(teamService.removeMember).toHaveBeenCalledWith(
          params.teamId, params.memberId, 'user-123'
        );
        expect(result.success).toBe(true);
        expect(mockWindow.webContents.send).toHaveBeenCalledWith('team:member-removed', {
          team_id: params.teamId,
          member_id: params.memberId,
          removed_by: 'user-123'
        });
      });
    });
  });

  describe('Permission Handlers', () => {
    describe('team:check-permission', () => {
      it('should check permission successfully', async () => {
        const params = {
          teamId: 'team-123',
          resource: 'sessions',
          action: 'read',
          resourceId: 'session-456'
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:check-permission')[1];
        const result = await handler(mockEvent, params);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          params.teamId, 'user-123', params.resource, params.action, params.resourceId
        );
        expect(result.success).toBe(true);
        expect(result.data).toEqual({ has_permission: true });
      });

      it('should return error when required parameters missing', async () => {
        const params = {
          teamId: 'team-123',
          resource: 'sessions'
          // action missing
        };
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:check-permission')[1];
        const result = await handler(mockEvent, params);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Team ID, resource, and action are required');
      });
    });

    describe('team:get-user-permissions', () => {
      it('should return user permissions', async () => {
        const teamId = 'team-123';
        const mockPermissions = [
          { resource: 'sessions', actions: ['read', 'write'] }
        ];
        
        (teamPermissionService.getUserPermissions as jest.Mock).mockResolvedValue(mockPermissions);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-user-permissions')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(teamPermissionService.getUserPermissions).toHaveBeenCalledWith(teamId, 'user-123');
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockPermissions);
      });
    });
  });

  describe('Analytics Handlers', () => {
    describe('team:get-analytics', () => {
      it('should return analytics with proper permissions', async () => {
        const params = {
          teamId: 'team-123',
          options: { period: '30d' }
        };
        const mockAnalytics = { sessions: 42, users: 5 };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamAnalyticsService.getTeamAnalytics as jest.Mock).mockResolvedValue(mockAnalytics);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-analytics')[1];
        const result = await handler(mockEvent, params);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          params.teamId, 'user-123', 'analytics', 'read'
        );
        expect(teamAnalyticsService.getTeamAnalytics).toHaveBeenCalledWith(
          params.teamId, params.options
        );
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockAnalytics);
      });

      it('should return error when user lacks analytics permissions', async () => {
        const params = { teamId: 'team-123' };
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-analytics')[1];
        const result = await handler(mockEvent, params);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Insufficient permissions to view analytics');
      });

      it('should use empty options when none provided', async () => {
        const params = { teamId: 'team-123' };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamAnalyticsService.getTeamAnalytics as jest.Mock).mockResolvedValue({});
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-analytics')[1];
        await handler(mockEvent, params);
        
        expect(teamAnalyticsService.getTeamAnalytics).toHaveBeenCalledWith(
          params.teamId, {}
        );
      });
    });

    describe('team:track-activity', () => {
      it('should track activity for team members', async () => {
        const params = {
          teamId: 'team-123',
          activity: testDataGenerators.activityData()
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamAnalyticsService.trackActivity as jest.Mock).mockResolvedValue(undefined);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:track-activity')[1];
        const result = await handler(mockEvent, params);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          params.teamId, 'user-123', 'team', 'read'
        );
        expect(teamAnalyticsService.trackActivity).toHaveBeenCalledWith(
          params.teamId, 'user-123', params.activity
        );
        expect(result.success).toBe(true);
      });

      it('should return error when user is not team member', async () => {
        const params = {
          teamId: 'team-123',
          activity: testDataGenerators.activityData()
        };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:track-activity')[1];
        const result = await handler(mockEvent, params);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('User is not a member of this team');
      });
    });
  });

  describe('Team Switching Handlers', () => {
    describe('team:switch', () => {
      it('should switch team for authorized user', async () => {
        const teamId = 'team-123';
        const mockResult = testUtils.createMockTeam();
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.switchActiveTeam as jest.Mock).mockResolvedValue(mockResult);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:switch')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          teamId, 'user-123', 'team', 'read'
        );
        expect(teamService.switchActiveTeam).toHaveBeenCalledWith(teamId, 'user-123');
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockResult);
        expect(mockWindow.webContents.send).toHaveBeenCalledWith('team:switched', {
          team_id: teamId,
          user_id: 'user-123',
          team_data: mockResult
        });
      });

      it('should return error when user is not team member', async () => {
        const teamId = 'team-123';
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:switch')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('User is not a member of this team');
      });
    });

    describe('team:get-current', () => {
      it('should return current team', async () => {
        const mockCurrentTeam = testUtils.createMockTeam();
        (teamService.getCurrentTeam as jest.Mock).mockResolvedValue(mockCurrentTeam);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-current')[1];
        const result = await handler(mockEvent);
        
        expect(teamService.getCurrentTeam).toHaveBeenCalledWith('user-123');
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockCurrentTeam);
      });
    });
  });

  describe('Utility Handlers', () => {
    describe('team:search', () => {
      it('should search teams with query and filters', async () => {
        const params = {
          query: 'test',
          filters: { type: 'public' }
        };
        const mockResults = [testUtils.createMockTeam()];
        
        (teamService.searchTeams as jest.Mock).mockResolvedValue(mockResults);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:search')[1];
        const result = await handler(mockEvent, params);
        
        expect(teamService.searchTeams).toHaveBeenCalledWith(
          params.query, params.filters, 'user-123'
        );
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockResults);
      });

      it('should return error for invalid query', async () => {
        const params = { query: null };
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:search')[1];
        const result = await handler(mockEvent, params);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Search query is required');
      });

      it('should use empty filters when none provided', async () => {
        const params = { query: 'test' };
        
        (teamService.searchTeams as jest.Mock).mockResolvedValue([]);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:search')[1];
        await handler(mockEvent, params);
        
        expect(teamService.searchTeams).toHaveBeenCalledWith(
          params.query, {}, 'user-123'
        );
      });
    });

    describe('team:get-statistics', () => {
      it('should return team statistics with access permissions', async () => {
        const teamId = 'team-123';
        const mockStats = { member_count: 5, session_count: 42 };
        
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(true);
        (teamService.getTeamStatistics as jest.Mock).mockResolvedValue(mockStats);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-statistics')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(teamPermissionService.hasPermission).toHaveBeenCalledWith(
          teamId, 'user-123', 'team', 'read'
        );
        expect(teamService.getTeamStatistics).toHaveBeenCalledWith(teamId);
        expect(result.success).toBe(true);
        expect(result.data).toEqual(mockStats);
      });

      it('should return error when user lacks access permissions', async () => {
        const teamId = 'team-123';
        (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
        
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-statistics')[1];
        const result = await handler(mockEvent, teamId);
        
        expect(result.success).toBe(false);
        expect(result.error).toBe('Insufficient permissions to view team statistics');
      });
    });
  });

  describe('Error Handling', () => {
    it('should handle service errors consistently', async () => {
      const teamData = testDataGenerators.teamCreationData();
      (teamService.createTeam as jest.Mock).mockRejectedValue(new Error('Service unavailable'));
      
      const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
      const result = await handler(mockEvent, teamData);
      
      assertionHelpers.assertValidIpcResponse(result);
      expect(result.success).toBe(false);
      expect(result.error).toBe('Service unavailable');
    });

    it('should handle authentication errors consistently', async () => {
      (authService.getCurrentUserId as jest.Mock).mockReturnValue(null);
      
      const handlers = [
        'team:create',
        'team:get-user-teams', 
        'team:get-details',
        'team:update',
        'team:delete'
      ];
      
      for (const handlerName of handlers) {
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === handlerName)[1];
        const result = await handler(mockEvent, 'test-param');
        
        expect(result.success).toBe(false);
        expect(result.error).toContain('Authentication required');
      }
    });

    it('should handle permission errors consistently', async () => {
      (teamPermissionService.hasPermission as jest.Mock).mockResolvedValue(false);
      
      const permissionRequiredHandlers = [
        { name: 'team:get-details', param: 'team-123' },
        { name: 'team:update', param: { teamId: 'team-123', updates: {} } },
        { name: 'team:delete', param: 'team-123' }
      ];
      
      for (const { name, param } of permissionRequiredHandlers) {
        const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === name)[1];
        const result = await handler(mockEvent, param);
        
        expect(result.success).toBe(false);
        expect(result.error).toContain('permissions');
      }
    });
  });

  describe('Performance Considerations', () => {
    it('should complete operations within reasonable time', async () => {
      const teamData = testDataGenerators.teamCreationData();
      (teamService.createTeam as jest.Mock).mockResolvedValue(testUtils.createMockTeam());
      
      const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
      
      const { result, duration } = await testUtils.measurePerformance(
        () => handler(mockEvent, teamData),
        2000 // 2 second max
      );
      
      expect(result.success).toBe(true);
      expect(duration).toBeLessThan(2000);
    });

    it('should handle concurrent requests', async () => {
      (teamService.getUserTeams as jest.Mock).mockResolvedValue([]);
      
      const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:get-user-teams')[1];
      
      // Simulate concurrent requests
      const promises = Array.from({ length: 10 }, () => handler(mockEvent));
      const results = await Promise.all(promises);
      
      // All should succeed
      results.forEach(result => {
        expect(result.success).toBe(true);
      });
      
      // Service should be called for each request
      expect(teamService.getUserTeams).toHaveBeenCalledTimes(10);
    });
  });

  describe('Event Broadcasting', () => {
    it('should broadcast to multiple windows', async () => {
      const secondWindow: MockWindow = {
        webContents: { send: jest.fn() },
        isDestroyed: jest.fn(() => false)
      };
      
      (BrowserWindow.getAllWindows as jest.Mock).mockReturnValue([mockWindow, secondWindow]);
      
      const teamData = testDataGenerators.teamCreationData();
      (teamService.createTeam as jest.Mock).mockResolvedValue({ team: testUtils.createMockTeam() });
      
      const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
      await handler(mockEvent, teamData);
      
      expect(mockWindow.webContents.send).toHaveBeenCalled();
      expect(secondWindow.webContents.send).toHaveBeenCalled();
    });

    it('should skip destroyed windows during broadcast', async () => {
      const destroyedWindow: MockWindow = {
        webContents: { send: jest.fn() },
        isDestroyed: jest.fn(() => true)
      };
      
      (BrowserWindow.getAllWindows as jest.Mock).mockReturnValue([mockWindow, destroyedWindow]);
      
      const teamData = testDataGenerators.teamCreationData();
      (teamService.createTeam as jest.Mock).mockResolvedValue({ team: testUtils.createMockTeam() });
      
      const handler = (ipcMain.handle as jest.Mock).mock.calls.find((call: any[]) => call[0] === 'team:create')[1];
      await handler(mockEvent, teamData);
      
      expect(mockWindow.webContents.send).toHaveBeenCalled();
      expect(destroyedWindow.webContents.send).not.toHaveBeenCalled();
    });
  });
});