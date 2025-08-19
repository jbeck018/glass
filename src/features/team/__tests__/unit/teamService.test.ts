/**
 * TeamService Unit Tests
 * Comprehensive tests for team management business logic
 */

// TypeScript errors suppressed during migration
import { TeamService } from '../../services/teamService';
import { mockServices, testDataGenerators, assertionHelpers, testUtils } from '../../../../../tests/helpers/teamTestHelpers';

// Type definitions for test objects
interface MockTeamRepository {
  createTeam: jest.Mock;
  getUserTeams: jest.Mock;
  getTeamDetails: jest.Mock;
  updateTeam: jest.Mock;
  archiveTeam: jest.Mock;
  hasPermission: jest.Mock;
  getUserRole: jest.Mock;
  findById: jest.Mock;
  getTeamMembers: jest.Mock;
  getTeamStats: jest.Mock;
  addTeamMember: jest.Mock;
  removeMember: jest.Mock;
  updateMemberRole: jest.Mock;
  updateTeamSettings: jest.Mock;
  updateMemberActivity: jest.Mock;
  client: {
    query: jest.Mock;
    transaction: jest.Mock;
  };
}

interface MockUserService {
  findByEmail: jest.Mock;
  findById: jest.Mock;
  setDefaultTeamIfEmpty: jest.Mock;
  updateDefaultTeam: jest.Mock;
}

interface MockEmailService {
  send: jest.Mock;
}

interface TeamCreationData {
  name: string;
  billing_plan?: string;
  settings?: Record<string, any>;
}

interface UpdateData {
  name?: string;
  [key: string]: any;
}

describe('TeamService', () => {
  let teamService: TeamService;
  let mockTeamRepo: MockTeamRepository;
  let mockUserService: MockUserService;
  let mockEmailService: MockEmailService;

  beforeEach(() => {
    mockTeamRepo = mockServices.createTeamRepository();
    mockUserService = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      setDefaultTeamIfEmpty: jest.fn(),
      updateDefaultTeam: jest.fn()
    };
    mockEmailService = {
      send: jest.fn()
    };
    
    teamService = new TeamService(mockTeamRepo, mockUserService, mockEmailService);
  });

  describe('createTeam', () => {
    it('should create a team successfully with valid data', async () => {
      const teamData: TeamCreationData = testDataGenerators.teamCreationData();
      const creatorUserId = 'user-123';
      const mockTeam = testUtils.createMockTeam();
      
      mockTeamRepo.createTeam.mockResolvedValue(mockTeam);
      mockUserService.setDefaultTeamIfEmpty.mockResolvedValue(undefined);

      const result = await teamService.createTeam(teamData, creatorUserId);

      expect(mockTeamRepo.createTeam).toHaveBeenCalledWith(teamData, creatorUserId);
      expect(mockUserService.setDefaultTeamIfEmpty).toHaveBeenCalledWith(creatorUserId, mockTeam.id);
      expect(result).toEqual({
        team: mockTeam,
        role: 'admin',
        isCreator: true
      });
    });

    it('should throw error when team name is empty', async () => {
      const teamData: TeamCreationData = { name: '' };
      const creatorUserId = 'user-123';

      await testUtils.expectErrorThrown(
        () => teamService.createTeam(teamData, creatorUserId),
        'Team name is required'
      );
    });

    it('should throw error when team name is too long', async () => {
      const teamData: TeamCreationData = { name: 'a'.repeat(256) };
      const creatorUserId = 'user-123';

      await testUtils.expectErrorThrown(
        () => teamService.createTeam(teamData, creatorUserId),
        'Team name must be 255 characters or less'
      );
    });

    it('should handle repository errors gracefully', async () => {
      const teamData: TeamCreationData = testDataGenerators.teamCreationData();
      const creatorUserId = 'user-123';
      
      mockTeamRepo.createTeam.mockRejectedValue(new Error('Database error'));

      await testUtils.expectErrorThrown(
        () => teamService.createTeam(teamData, creatorUserId),
        'Team creation failed: Database error'
      );
    });

    it('should work without user service', async () => {
      const teamServiceWithoutUser = new TeamService(mockTeamRepo, null, mockEmailService);
      const teamData: TeamCreationData = testDataGenerators.teamCreationData();
      const creatorUserId = 'user-123';
      const mockTeam = testUtils.createMockTeam();
      
      mockTeamRepo.createTeam.mockResolvedValue(mockTeam);

      const result = await teamServiceWithoutUser.createTeam(teamData, creatorUserId);

      expect(result.team).toEqual(mockTeam);
      expect(result.role).toBe('admin');
      expect(result.isCreator).toBe(true);
    });
  });

  describe('inviteUser', () => {
    it('should invite user successfully with admin permissions', async () => {
      const teamId = 'team-123';
      const email = 'invite@example.com';
      const role = 'member';
      const invitedBy = 'user-123';
      const mockInvitation = testUtils.createMockInvitation();

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockUserService.findByEmail.mockResolvedValue(null);
      teamService.createInvitation = jest.fn().mockResolvedValue(mockInvitation);
      teamService.sendInvitationEmail = jest.fn().mockResolvedValue(undefined);

      const result = await teamService.inviteUser(teamId, email, role, invitedBy);

      expect(mockTeamRepo.hasPermission).toHaveBeenCalledWith(teamId, invitedBy, 'team', 'admin');
      expect(teamService.createInvitation).toHaveBeenCalledWith(teamId, email, role, invitedBy);
      expect(teamService.sendInvitationEmail).toHaveBeenCalledWith(mockInvitation);
      expect(result).toEqual(mockInvitation);
    });

    it('should throw error when user lacks invitation permissions', async () => {
      const teamId = 'team-123';
      const email = 'invite@example.com';
      const role = 'member';
      const invitedBy = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(false);

      await testUtils.expectErrorThrown(
        () => teamService.inviteUser(teamId, email, role, invitedBy),
        'Insufficient permissions to invite users'
      );
    });

    it('should throw error when user is already a team member', async () => {
      const teamId = 'team-123';
      const email = 'existing@example.com';
      const role = 'member';
      const invitedBy = 'user-123';
      const existingUser = testUtils.createMockUser({ email });

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockUserService.findByEmail.mockResolvedValue(existingUser);
      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });

      await testUtils.expectErrorThrown(
        () => teamService.inviteUser(teamId, email, role, invitedBy),
        'User is already a team member'
      );
    });

    it('should default to member role when no role specified', async () => {
      const teamId = 'team-123';
      const email = 'invite@example.com';
      const invitedBy = 'user-123';
      const mockInvitation = testUtils.createMockInvitation();

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockUserService.findByEmail.mockResolvedValue(null);
      teamService.createInvitation = jest.fn().mockResolvedValue(mockInvitation);

      await teamService.inviteUser(teamId, email, undefined, invitedBy);

      expect(teamService.createInvitation).toHaveBeenCalledWith(teamId, email, 'member', invitedBy);
    });
  });

  describe('acceptInvitation', () => {
    it('should accept valid invitation successfully', async () => {
      const token = 'invitation-token-123';
      const userId = 'user-123';
      const mockUser = testUtils.createMockUser();
      const mockTeamMember = testUtils.createMockTeamMember();
      
      const invitationQuery = {
        rows: [{
          id: 'invitation-123',
          team_id: 'team-123',
          email: mockUser.email,
          role: 'member',
          invited_by: 'user-456',
          team_name: 'Test Team',
          inviter_name: 'Inviter User'
        }]
      };

      mockTeamRepo.client.query
        .mockResolvedValueOnce(invitationQuery) // Find invitation
        .mockResolvedValueOnce({ rowCount: 1 }); // Mark as accepted
      
      mockUserService.findById.mockResolvedValue(mockUser);
      mockTeamRepo.addTeamMember.mockResolvedValue(mockTeamMember);
      mockUserService.setDefaultTeamIfEmpty.mockResolvedValue(undefined);

      const result = await teamService.acceptInvitation(token, userId);

      expect(mockTeamRepo.client.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT ti.*, t.name as team_name'),
        [token]
      );
      expect(mockTeamRepo.addTeamMember).toHaveBeenCalledWith(
        'team-123', userId, 'member', 'user-456'
      );
      expect(result).toEqual({
        teamMember: mockTeamMember,
        team: {
          id: 'team-123',
          name: 'Test Team'
        },
        inviterName: 'Inviter User'
      });
    });

    it('should throw error for invalid or expired invitation', async () => {
      const token = 'invalid-token';
      const userId = 'user-123';

      mockTeamRepo.client.query.mockResolvedValue({ rows: [] });

      await testUtils.expectErrorThrown(
        () => teamService.acceptInvitation(token, userId),
        'Invalid or expired invitation'
      );
    });

    it('should throw error when email does not match user account', async () => {
      const token = 'invitation-token-123';
      const userId = 'user-123';
      const mockUser = testUtils.createMockUser({ email: 'different@example.com' });
      
      const invitationQuery = {
        rows: [{
          email: 'invite@example.com',
          team_id: 'team-123'
        }]
      };

      mockTeamRepo.client.query.mockResolvedValue(invitationQuery);
      mockUserService.findById.mockResolvedValue(mockUser);

      await testUtils.expectErrorThrown(
        () => teamService.acceptInvitation(token, userId),
        'Invitation email does not match user account'
      );
    });
  });

  describe('getTeamDetails', () => {
    it('should return team details for authorized user', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const mockTeam = testUtils.createMockTeam();
      const mockMembers = [testUtils.createMockTeamMember()];
      const mockStats = { member_count: 1, session_count: 5 };

      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
      mockTeamRepo.findById.mockResolvedValue(mockTeam);
      mockTeamRepo.getTeamMembers.mockResolvedValue(mockMembers);
      mockTeamRepo.getTeamStats.mockResolvedValue(mockStats);

      const result = await teamService.getTeamDetails(teamId, userId);

      expect(result).toEqual({
        ...mockTeam,
        members: mockMembers,
        stats: mockStats,
        currentUserRole: { role: 'member' }
      });
    });

    it('should throw error for unauthorized user', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';

      mockTeamRepo.getUserRole.mockResolvedValue(null);

      await testUtils.expectErrorThrown(
        () => teamService.getTeamDetails(teamId, userId),
        'Access denied: User is not a team member'
      );
    });

    it('should throw error when team not found', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';

      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
      mockTeamRepo.findById.mockResolvedValue(null);
      mockTeamRepo.getTeamMembers.mockResolvedValue([]);
      mockTeamRepo.getTeamStats.mockResolvedValue({});

      await testUtils.expectErrorThrown(
        () => teamService.getTeamDetails(teamId, userId),
        'Team not found'
      );
    });
  });

  describe('updateMemberRole', () => {
    it('should update member role with admin permissions', async () => {
      const teamId = 'team-123';
      const targetUserId = 'user-456';
      const newRole = 'admin';
      const updatedBy = 'user-123';
      const mockUpdatedMember = testUtils.createMockTeamMember({ role: newRole });

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockTeamRepo.client.query.mockResolvedValue({ rows: [{ count: '2' }] }); // Admin count check
      mockTeamRepo.updateMemberRole.mockResolvedValue(mockUpdatedMember);

      const result = await teamService.updateMemberRole(teamId, targetUserId, newRole, updatedBy);

      expect(mockTeamRepo.hasPermission).toHaveBeenCalledWith(teamId, updatedBy, 'team', 'admin');
      expect(mockTeamRepo.updateMemberRole).toHaveBeenCalledWith(teamId, targetUserId, newRole);
      expect(result).toEqual(mockUpdatedMember);
    });

    it('should throw error when user lacks admin permissions', async () => {
      const teamId = 'team-123';
      const targetUserId = 'user-456';
      const newRole = 'admin';
      const updatedBy = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(false);

      await testUtils.expectErrorThrown(
        () => teamService.updateMemberRole(teamId, targetUserId, newRole, updatedBy),
        'Insufficient permissions to manage team members'
      );
    });

    it('should prevent self-demotion when user is the only admin', async () => {
      const teamId = 'team-123';
      const targetUserId = 'user-123'; // Same as updatedBy
      const newRole = 'member';
      const updatedBy = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockTeamRepo.client.query.mockResolvedValue({ rows: [{ count: '1' }] }); // Only 1 admin

      await testUtils.expectErrorThrown(
        () => teamService.updateMemberRole(teamId, targetUserId, newRole, updatedBy),
        'Cannot change role: Team must have at least one admin'
      );
    });
  });

  describe('removeMember', () => {
    it('should allow admin to remove other members', async () => {
      const teamId = 'team-123';
      const targetUserId = 'user-456';
      const removedBy = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
      mockTeamRepo.removeMember.mockResolvedValue(true);

      const result = await teamService.removeMember(teamId, targetUserId, removedBy);

      expect(mockTeamRepo.removeMember).toHaveBeenCalledWith(teamId, targetUserId);
      expect(result).toBe(true);
    });

    it('should allow member to remove themselves', async () => {
      const teamId = 'team-123';
      const targetUserId = 'user-123'; // Same as removedBy
      const removedBy = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(false); // Not admin
      mockTeamRepo.removeMember.mockResolvedValue(true);

      const result = await teamService.removeMember(teamId, targetUserId, removedBy);

      expect(result).toBe(true);
    });

    it('should throw error when non-admin tries to remove others', async () => {
      const teamId = 'team-123';
      const targetUserId = 'user-456';
      const removedBy = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(false);

      await testUtils.expectErrorThrown(
        () => teamService.removeMember(teamId, targetUserId, removedBy),
        'Insufficient permissions to remove team member'
      );
    });

    it('should prevent removal of last admin', async () => {
      const teamId = 'team-123';
      const targetUserId = 'user-456';
      const removedBy = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'admin' });
      mockTeamRepo.client.query.mockResolvedValue({ rows: [{ count: '1' }] }); // Only 1 admin

      await testUtils.expectErrorThrown(
        () => teamService.removeMember(teamId, targetUserId, removedBy),
        'Cannot remove: Team must have at least one admin'
      );
    });
  });

  describe('updateTeamSettings', () => {
    it('should update team settings with admin permissions', async () => {
      const teamId = 'team-123';
      const settings = { session_sharing_default: 'team' };
      const userId = 'user-123';
      const mockUpdatedTeam = testUtils.createMockTeam({ settings });

      mockTeamRepo.hasPermission.mockResolvedValue(true);
      mockTeamRepo.updateTeamSettings.mockResolvedValue(mockUpdatedTeam);

      const result = await teamService.updateTeamSettings(teamId, settings, userId);

      expect(mockTeamRepo.hasPermission).toHaveBeenCalledWith(teamId, userId, 'team', 'admin');
      expect(mockTeamRepo.updateTeamSettings).toHaveBeenCalledWith(teamId, settings);
      expect(result).toEqual(mockUpdatedTeam);
    });

    it('should throw error when user lacks admin permissions', async () => {
      const teamId = 'team-123';
      const settings = { session_sharing_default: 'team' };
      const userId = 'user-123';

      mockTeamRepo.hasPermission.mockResolvedValue(false);

      await testUtils.expectErrorThrown(
        () => teamService.updateTeamSettings(teamId, settings, userId),
        'Insufficient permissions to update team settings'
      );
    });
  });

  describe('getUserTeams', () => {
    it('should return user teams and update activity', async () => {
      const userId = 'user-123';
      const mockTeams = [
        testUtils.createMockTeam({ id: 'team-1' }),
        testUtils.createMockTeam({ id: 'team-2' })
      ];

      mockTeamRepo.getUserTeams.mockResolvedValue(mockTeams);
      mockTeamRepo.updateMemberActivity.mockResolvedValue(undefined);

      const result = await teamService.getUserTeams(userId);

      expect(mockTeamRepo.getUserTeams).toHaveBeenCalledWith(userId);
      expect(mockTeamRepo.updateMemberActivity).toHaveBeenCalledTimes(2);
      expect(mockTeamRepo.updateMemberActivity).toHaveBeenCalledWith('team-1', userId);
      expect(mockTeamRepo.updateMemberActivity).toHaveBeenCalledWith('team-2', userId);
      expect(result).toEqual(mockTeams);
    });
  });

  describe('switchDefaultTeam', () => {
    it('should switch default team for team member', async () => {
      const userId = 'user-123';
      const teamId = 'team-123';

      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
      mockUserService.updateDefaultTeam.mockResolvedValue(undefined);

      await teamService.switchDefaultTeam(userId, teamId);

      expect(mockTeamRepo.getUserRole).toHaveBeenCalledWith(teamId, userId);
      expect(mockUserService.updateDefaultTeam).toHaveBeenCalledWith(userId, teamId);
    });

    it('should throw error when user is not team member', async () => {
      const userId = 'user-123';
      const teamId = 'team-123';

      mockTeamRepo.getUserRole.mockResolvedValue(null);

      await testUtils.expectErrorThrown(
        () => teamService.switchDefaultTeam(userId, teamId),
        'Cannot set default team: User is not a member of this team'
      );
    });

    it('should work without user service', async () => {
      const teamServiceWithoutUser = new TeamService(mockTeamRepo, null, mockEmailService);
      const userId = 'user-123';
      const teamId = 'team-123';

      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });

      // Should not throw error
      await teamServiceWithoutUser.switchDefaultTeam(userId, teamId);
    });
  });

  describe('getTeamActivity', () => {
    it('should return team activity for authorized user', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const options = { limit: 10, offset: 0 };
      const mockActivity = [
        { type: 'session', title: 'Test Session', created_at: new Date() }
      ];

      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
      mockTeamRepo.client.query.mockResolvedValue({ rows: mockActivity });

      const result = await teamService.getTeamActivity(teamId, userId, options);

      expect(mockTeamRepo.getUserRole).toHaveBeenCalledWith(teamId, userId);
      expect(mockTeamRepo.client.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [teamId, 50, 0]
      );
      expect(result).toEqual(mockActivity);
    });

    it('should throw error for unauthorized user', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';

      mockTeamRepo.getUserRole.mockResolvedValue(null);

      await testUtils.expectErrorThrown(
        () => teamService.getTeamActivity(teamId, userId),
        'Access denied: User is not a team member'
      );
    });

    it('should use default options when none provided', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';

      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
      mockTeamRepo.client.query.mockResolvedValue({ rows: [] });

      await teamService.getTeamActivity(teamId, userId);

      expect(mockTeamRepo.client.query).toHaveBeenCalledWith(
        expect.anything(),
        [teamId, 50, 0] // Default limit: 50, offset: 0
      );
    });

    it('should handle since parameter correctly', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const since = new Date();
      const options = { since };

      mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
      mockTeamRepo.client.query.mockResolvedValue({ rows: [] });

      await teamService.getTeamActivity(teamId, userId, options);

      expect(mockTeamRepo.client.query).toHaveBeenCalledWith(
        expect.stringContaining('AND s.created_at >= $4'),
        [teamId, 50, 0, since]
      );
    });
  });

  describe('cleanupExpiredInvitations', () => {
    it('should clean up expired invitations', async () => {
      const expectedCount = 5;
      
      mockTeamRepo.client.query.mockResolvedValue({ rowCount: expectedCount });

      const result = await teamService.cleanupExpiredInvitations();

      expect(mockTeamRepo.client.query).toHaveBeenCalledWith(
        'DELETE FROM team_invitations WHERE expires_at < NOW() AND accepted_at IS NULL'
      );
      expect(result).toBe(expectedCount);
    });
  });

  describe('Enhanced Team Management Features', () => {
    describe('getEnhancedTeamDetails', () => {
      it('should return enhanced team details with caching', async () => {
        const teamId = 'team-123';
        const userId = 'user-123';
        const mockTeam = testUtils.createMockTeam();
        const mockMembers = [testUtils.createMockTeamMember()];
        const mockStats = { member_count: 1 };

        mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
        mockTeamRepo.findById.mockResolvedValue(mockTeam);
        mockTeamRepo.getTeamMembers.mockResolvedValue(mockMembers);
        mockTeamRepo.getTeamStats.mockResolvedValue(mockStats);
        
        // Mock other enhanced methods
        teamService.getTeamSettings = jest.fn().mockResolvedValue({});
        teamService.getRecentActivity = jest.fn().mockResolvedValue([]);

        const result = await teamService.getEnhancedTeamDetails(teamId, userId);

        expect(result).toHaveProperty('features');
        expect(result).toHaveProperty('tenant');
        expect(result.features).toHaveProperty('sessionSharing');
        expect(result.tenant).toHaveProperty('organizationId');
        expect(result.tenant).toHaveProperty('isolationLevel');
      });

      it('should use cache on subsequent calls', async () => {
        const teamId = 'team-123';
        const userId = 'user-123';
        
        mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
        mockTeamRepo.findById.mockResolvedValue(testUtils.createMockTeam());
        mockTeamRepo.getTeamMembers.mockResolvedValue([]);
        mockTeamRepo.getTeamStats.mockResolvedValue({});
        
        teamService.getTeamSettings = jest.fn().mockResolvedValue({});
        teamService.getRecentActivity = jest.fn().mockResolvedValue([]);

        // First call
        await teamService.getEnhancedTeamDetails(teamId, userId);
        
        // Second call should use cache
        await teamService.getEnhancedTeamDetails(teamId, userId);

        // Repository methods should only be called once due to caching
        expect(mockTeamRepo.findById).toHaveBeenCalledTimes(1);
      });

      it('should skip cache when useCache is false', async () => {
        const teamId = 'team-123';
        const userId = 'user-123';
        
        mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });
        mockTeamRepo.findById.mockResolvedValue(testUtils.createMockTeam());
        mockTeamRepo.getTeamMembers.mockResolvedValue([]);
        mockTeamRepo.getTeamStats.mockResolvedValue({});
        
        teamService.getTeamSettings = jest.fn().mockResolvedValue({});
        teamService.getRecentActivity = jest.fn().mockResolvedValue([]);

        // Two calls with useCache = false
        await teamService.getEnhancedTeamDetails(teamId, userId, false);
        await teamService.getEnhancedTeamDetails(teamId, userId, false);

        // Repository methods should be called twice
        expect(mockTeamRepo.findById).toHaveBeenCalledTimes(2);
      });
    });

    describe('updateTeam', () => {
      it('should update team with validation and auditing', async () => {
        const teamId = 'team-123';
        const updateData: UpdateData = { name: 'Updated Team' };
        const userId = 'user-123';
        const mockUpdatedTeam = testUtils.createMockTeam(updateData);

        mockTeamRepo.hasPermission.mockResolvedValue(true);
        mockTeamRepo.updateTeam.mockResolvedValue(mockUpdatedTeam);
        teamService.logTeamActivity = jest.fn().mockResolvedValue(undefined);
        teamService.clearTeamCache = jest.fn();

        const result = await teamService.updateTeam(teamId, updateData, userId);

        expect(mockTeamRepo.hasPermission).toHaveBeenCalledWith(teamId, userId, 'team', 'admin');
        expect(mockTeamRepo.updateTeam).toHaveBeenCalledWith(teamId, updateData, userId);
        expect(teamService.logTeamActivity).toHaveBeenCalled();
        expect(teamService.clearTeamCache).toHaveBeenCalledWith(teamId);
        expect(result).toEqual(mockUpdatedTeam);
      });

      it('should validate team name is not empty', async () => {
        const teamId = 'team-123';
        const updateData: UpdateData = { name: '' };
        const userId = 'user-123';

        mockTeamRepo.hasPermission.mockResolvedValue(true);

        await testUtils.expectErrorThrown(
          () => teamService.updateTeam(teamId, updateData, userId),
          'Team name cannot be empty'
        );
      });

      it('should validate team name length', async () => {
        const teamId = 'team-123';
        const updateData: UpdateData = { name: 'a'.repeat(256) };
        const userId = 'user-123';

        mockTeamRepo.hasPermission.mockResolvedValue(true);

        await testUtils.expectErrorThrown(
          () => teamService.updateTeam(teamId, updateData, userId),
          'Team name must be 255 characters or less'
        );
      });
    });

    describe('archiveTeam', () => {
      it('should archive team with admin permissions', async () => {
        const teamId = 'team-123';
        const userId = 'user-123';
        const mockArchivedTeam = testUtils.createMockTeam({ is_archived: true });

        mockTeamRepo.hasPermission.mockResolvedValue(true);
        mockTeamRepo.updateTeam.mockResolvedValue(mockArchivedTeam);
        teamService.logTeamActivity = jest.fn().mockResolvedValue(undefined);
        teamService.clearTeamCache = jest.fn();

        const result = await teamService.archiveTeam(teamId, userId);

        expect(mockTeamRepo.hasPermission).toHaveBeenCalledWith(teamId, userId, 'team', 'admin');
        expect(mockTeamRepo.updateTeam).toHaveBeenCalledWith(
          teamId,
          expect.objectContaining({ is_archived: true }),
          userId
        );
        expect(result).toEqual(mockArchivedTeam);
      });

      it('should throw error when user lacks admin permissions', async () => {
        const teamId = 'team-123';
        const userId = 'user-123';

        mockTeamRepo.hasPermission.mockResolvedValue(false);

        await testUtils.expectErrorThrown(
          () => teamService.archiveTeam(teamId, userId),
          'Insufficient permissions to archive team'
        );
      });
    });

    describe('transferOwnership', () => {
      it('should transfer ownership between admins', async () => {
        const teamId = 'team-123';
        const currentOwnerId = 'user-123';
        const newOwnerId = 'user-456';

        mockTeamRepo.getUserRole
          .mockResolvedValueOnce({ role: 'admin' }) // Current owner
          .mockResolvedValueOnce({ role: 'member' }); // New owner

        mockTeamRepo.client.transaction.mockImplementation((callback: any) => {
          return callback(jest.fn().mockResolvedValue(undefined));
        });

        teamService.logTeamActivity = jest.fn().mockResolvedValue(undefined);

        const result = await teamService.transferOwnership(teamId, currentOwnerId, newOwnerId);

        expect(result).toEqual({ success: true, newOwnerId });
      });

      it('should throw error when current user is not admin', async () => {
        const teamId = 'team-123';
        const currentOwnerId = 'user-123';
        const newOwnerId = 'user-456';

        mockTeamRepo.getUserRole.mockResolvedValue({ role: 'member' });

        await testUtils.expectErrorThrown(
          () => teamService.transferOwnership(teamId, currentOwnerId, newOwnerId),
          'Only team admins can transfer ownership'
        );
      });

      it('should throw error when new owner is not team member', async () => {
        const teamId = 'team-123';
        const currentOwnerId = 'user-123';
        const newOwnerId = 'user-456';

        mockTeamRepo.getUserRole
          .mockResolvedValueOnce({ role: 'admin' }) // Current owner
          .mockResolvedValueOnce(null); // New owner not found

        await testUtils.expectErrorThrown(
          () => teamService.transferOwnership(teamId, currentOwnerId, newOwnerId),
          'New owner must be a team member'
        );
      });
    });
  });

  describe('Feature Flags', () => {
    describe('getTeamFeatureFlags', () => {
      it('should return team feature flags with defaults', async () => {
        const teamId = 'team-123';
        const mockFlags = {
          rows: [
            { feature_name: 'real_time_collaboration', is_enabled: false, config: {} }
          ]
        };

        mockTeamRepo.client.query.mockResolvedValue(mockFlags);

        const result = await teamService.getTeamFeatureFlags(teamId);

        expect(result).toHaveProperty('real_time_collaboration');
        expect(result.real_time_collaboration.enabled).toBe(false);
        expect(result).toHaveProperty('knowledge_base');
        expect(result.knowledge_base.enabled).toBe(true); // Default
      });

      it('should handle database errors gracefully', async () => {
        const teamId = 'team-123';

        mockTeamRepo.client.query.mockRejectedValue(new Error('Database error'));

        const result = await teamService.getTeamFeatureFlags(teamId);

        expect(result).toEqual({});
      });
    });

    describe('updateFeatureFlag', () => {
      it('should update feature flag with admin permissions', async () => {
        const teamId = 'team-123';
        const featureName = 'real_time_collaboration';
        const enabled = false;
        const config = { max_concurrent_users: 10 };
        const userId = 'user-123';

        mockTeamRepo.hasPermission.mockResolvedValue(true);
        mockTeamRepo.client.query.mockResolvedValue(undefined);
        teamService.logTeamActivity = jest.fn().mockResolvedValue(undefined);

        const result = await teamService.updateFeatureFlag(teamId, featureName, enabled, config, userId);

        expect(mockTeamRepo.hasPermission).toHaveBeenCalledWith(teamId, userId, 'team', 'admin');
        expect(mockTeamRepo.client.query).toHaveBeenCalledWith(
          expect.stringContaining('INSERT INTO team_feature_flags'),
          [teamId, featureName, enabled, JSON.stringify(config), userId]
        );
        expect(result).toEqual({
          success: true,
          feature: featureName,
          enabled,
          config
        });
      });

      it('should throw error when user lacks admin permissions', async () => {
        const teamId = 'team-123';
        const featureName = 'real_time_collaboration';
        const enabled = false;
        const userId = 'user-123';

        mockTeamRepo.hasPermission.mockResolvedValue(false);

        await testUtils.expectErrorThrown(
          () => teamService.updateFeatureFlag(teamId, featureName, enabled, {}, userId),
          'Insufficient permissions to update feature flags'
        );
      });
    });
  });

  describe('Utility Methods', () => {
    describe('getTimeAgo', () => {
      it('should return "just now" for recent dates', () => {
        const recentDate = new Date();
        const result = teamService.getTimeAgo(recentDate);
        expect(result).toBe('just now');
      });

      it('should return minutes for dates within an hour', () => {
        const date = new Date(Date.now() - 5 * 60 * 1000); // 5 minutes ago
        const result = teamService.getTimeAgo(date);
        expect(result).toBe('5 minutes ago');
      });

      it('should return hours for dates within a day', () => {
        const date = new Date(Date.now() - 3 * 60 * 60 * 1000); // 3 hours ago
        const result = teamService.getTimeAgo(date);
        expect(result).toBe('3 hours ago');
      });

      it('should return days for dates within a week', () => {
        const date = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000); // 2 days ago
        const result = teamService.getTimeAgo(date);
        expect(result).toBe('2 days ago');
      });

      it('should return formatted date for older dates', () => {
        const date = new Date('2023-01-01');
        const result = teamService.getTimeAgo(date);
        expect(result).toBe(date.toLocaleDateString());
      });
    });

    describe('clearTeamCache', () => {
      it('should clear cache entries for specific team', () => {
        const teamId = 'team-123';
        
        // Populate cache
        teamService.cache.set(`team:${teamId}:user1`, { data: 'test1' });
        teamService.cache.set(`team:${teamId}:user2`, { data: 'test2' });
        teamService.cache.set('team:other:user1', { data: 'other' });

        teamService.clearTeamCache(teamId);

        expect(teamService.cache.has(`team:${teamId}:user1`)).toBe(false);
        expect(teamService.cache.has(`team:${teamId}:user2`)).toBe(false);
        expect(teamService.cache.has('team:other:user1')).toBe(true);
      });
    });
  });
});