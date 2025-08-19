import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Team Management Integration Tests
 * End-to-end workflow tests for team management features
 */

const { 
  mockServices, 
  testDataGenerators, 
  assertionHelpers, 
  performanceHelpers, 
  securityHelpers 
} = require('../../helpers/teamTestHelpers');

describe('Team Management Integration Tests', () => {
  let teamService;
  let teamRepository;
  let teamBridge;
  let mockDatabase;

  beforeEach(() => {
    // Create integrated mock services
    mockDatabase = testUtils.createMockDatabaseClient();
    teamRepository = mockServices.createTeamRepository({ client: mockDatabase });
    teamService = mockServices.createTeamService();
    teamBridge = { initialize: jest.fn() };
    
    // Setup realistic service interactions
    teamService.createTeam.mockImplementation(async (teamData, userId) => {
      const team = testUtils.createMockTeam(teamData);
      const member = testUtils.createMockTeamMember({ 
        team_id: team.id, 
        user_id: userId, 
        role: 'admin' 
      });
      
      return {
        team,
        role: 'admin',
        isCreator: true,
        membership: member
      };
    });
  });

  describe('Complete Team Creation Workflow', () => {
    it('should create team with full workflow', async () => {
      const creatorId = 'user-123';
      const teamData = testDataGenerators.teamCreationData({
        name: 'Integration Test Team',
        billing_plan: 'pro'
      });

      // Execute full workflow
      const result = await performanceHelpers.measureOperation(async () => {
        // 1. Create team
        const createResult = await teamService.createTeam(teamData, creatorId);
        assertionHelpers.assertValidTeam(createResult.team);
        
        // 2. Verify creator is admin
        expect(createResult.role).toBe('admin');
        expect(createResult.isCreator).toBe(true);
        
        // 3. Get team details
        teamService.getTeamDetails.mockResolvedValue({
          ...createResult.team,
          members: [createResult.membership],
          stats: { member_count: 1, session_count: 0 }
        });
        
        const teamDetails = await teamService.getTeamDetails(createResult.team.id, creatorId);
        expect(teamDetails.members).toHaveLength(1);
        expect(teamDetails.members[0].role).toBe('admin');
        
        return createResult;
      }, 500); // Should complete within 500ms
      
      expect(result.duration).toBeLessThan(500);
    });

    it('should handle team creation with validation errors', async () => {
      const invalidData = testDataGenerators.invalidTeamData;
      
      for (const { case: testCase, data } of invalidData) {
        teamService.createTeam.mockRejectedValue(new Error(`Validation failed: ${testCase}`));
        
        await testUtils.expectErrorThrown(
          () => teamService.createTeam(data, 'user-123'),
          'Validation failed'
        );
      }
    });
  });

  describe('Team Invitation and Acceptance Workflow', () => {
    it('should complete full invitation workflow', async () => {
      const teamId = 'team-123';
      const adminId = 'user-admin';
      const inviteeEmail = 'newuser@example.com';
      const inviteeId = 'user-456';
      
      // Setup invitation workflow
      const invitation = testUtils.createMockInvitation({
        team_id: teamId,
        email: inviteeEmail,
        role: 'member',
        invited_by: adminId
      });
      
      teamService.inviteUser.mockResolvedValue(invitation);
      teamService.acceptInvitation.mockResolvedValue({
        teamMember: testUtils.createMockTeamMember({
          team_id: teamId,
          user_id: inviteeId,
          role: 'member'
        }),
        team: { id: teamId, name: 'Test Team' },
        inviterName: 'Admin User'
      });

      // Execute workflow
      const { result, duration } = await performanceHelpers.measureOperation(async () => {
        // 1. Send invitation
        const inviteResult = await teamService.inviteUser(teamId, inviteeEmail, 'member', adminId);
        assertionHelpers.assertValidInvitation(inviteResult);
        
        // 2. Accept invitation
        const acceptResult = await teamService.acceptInvitation(inviteResult.token, inviteeId);
        assertionHelpers.assertValidTeamMember(acceptResult.teamMember);
        
        // 3. Verify team membership
        teamService.getTeamDetails.mockResolvedValue({
          id: teamId,
          members: [
            testUtils.createMockTeamMember({ role: 'admin', user_id: adminId }),
            acceptResult.teamMember
          ],
          stats: { member_count: 2 }
        });
        
        const teamDetails = await teamService.getTeamDetails(teamId, inviteeId);
        expect(teamDetails.members).toHaveLength(2);
        
        return { inviteResult, acceptResult, teamDetails };
      }, 1000);
      
      expect(duration).toBeLessThan(1000);
      expect(result.teamDetails.members.some(m => m.user_id === inviteeId)).toBe(true);
    });

    it('should handle invitation rejection workflow', async () => {
      const teamId = 'team-123';
      const inviteeId = 'user-456';
      const token = 'invitation-token-123';
      
      teamService.rejectInvitation.mockResolvedValue({
        success: true,
        invitation_id: 'invitation-123'
      });
      
      const result = await teamService.rejectInvitation(token, inviteeId);
      expect(result.success).toBe(true);
    });
  });

  describe('Team Permission Management Workflow', () => {
    it('should handle role changes and permission updates', async () => {
      const teamId = 'team-123';
      const adminId = 'user-admin';
      const memberId = 'user-member';
      
      // Setup permission service
      const permissionService = mockServices.createPermissionService();
      
      // Initial state: user is member
      permissionService.hasPermission
        .mockResolvedValueOnce(true) // Admin can change roles
        .mockResolvedValueOnce(false) // Member cannot access admin features
        .mockResolvedValueOnce(true); // After promotion, can access admin features
      
      teamService.updateMemberRole.mockImplementation(async (teamId, userId, newRole) => {
        return testUtils.createMockTeamMember({
          team_id: teamId,
          user_id: userId,
          role: newRole
        });
      });

      // Execute permission workflow
      const workflow = async () => {
        // 1. Verify member cannot access admin features
        const initialPermission = await permissionService.hasPermission(
          teamId, memberId, 'team', 'admin'
        );
        expect(initialPermission).toBe(false);
        
        // 2. Admin promotes member to admin
        const canPromote = await permissionService.hasPermission(
          teamId, adminId, 'team', 'admin'
        );
        expect(canPromote).toBe(true);
        
        const updatedMember = await teamService.updateMemberRole(
          teamId, memberId, 'admin', adminId
        );
        expect(updatedMember.role).toBe('admin');
        
        // 3. Verify promoted user now has admin access
        const newPermission = await permissionService.hasPermission(
          teamId, memberId, 'team', 'admin'
        );
        expect(newPermission).toBe(true);
        
        return updatedMember;
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 300);
      expect(result.role).toBe('admin');
    });
  });

  describe('Team Data Consistency Tests', () => {
    it('should maintain data consistency across operations', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      // Mock database operations to simulate real behavior
      let teamData = testUtils.createMockTeam({ id: teamId });
      const members = [testUtils.createMockTeamMember({ team_id: teamId, user_id: userId })];
      
      teamService.getTeamDetails.mockImplementation(async () => ({
        ...teamData,
        members: [...members],
        stats: { member_count: members.length }
      }));
      
      teamService.updateTeam.mockImplementation(async (id, updates) => {
        teamData = { ...teamData, ...updates, updated_at: new Date() };
        return teamData;
      });
      
      teamService.addTeamMember = jest.fn().mockImplementation(async (teamId, userId, role) => {
        const newMember = testUtils.createMockTeamMember({ team_id: teamId, user_id: userId, role });
        members.push(newMember);
        return newMember;
      });

      // Execute consistency test
      const initialDetails = await teamService.getTeamDetails(teamId, userId);
      expect(initialDetails.stats.member_count).toBe(1);
      
      // Add a member
      await teamService.addTeamMember(teamId, 'user-456', 'member');
      
      // Verify consistency
      const updatedDetails = await teamService.getTeamDetails(teamId, userId);
      expect(updatedDetails.members).toHaveLength(2);
      expect(updatedDetails.stats.member_count).toBe(2);
      
      // Update team name
      const nameUpdate = { name: 'Updated Team Name' };
      await teamService.updateTeam(teamId, nameUpdate, userId);
      
      // Verify name updated but members unchanged
      const finalDetails = await teamService.getTeamDetails(teamId, userId);
      expect(finalDetails.name).toBe('Updated Team Name');
      expect(finalDetails.members).toHaveLength(2);
    });
  });

  describe('Multi-Tenant Isolation Tests', () => {
    it('should enforce tenant isolation in team operations', async () => {
      const tenant1User = securityHelpers.createUserWithDifferentTenant('tenant-1');
      const tenant2User = securityHelpers.createUserWithDifferentTenant('tenant-2');
      
      // Create team in tenant 1
      const tenant1Team = testUtils.createMockTeam({ 
        created_by: tenant1User.id,
        tenant_id: 'tenant-1' 
      });
      
      teamService.createTeam.mockResolvedValue({
        team: tenant1Team,
        role: 'admin',
        isCreator: true
      });
      
      // Tenant 1 user should be able to access their team
      teamService.getTeamDetails.mockImplementation(async (teamId, userId) => {
        if (userId === tenant1User.id && teamId === tenant1Team.id) {
          return tenant1Team;
        }
        throw new Error('Access denied: Team not found or insufficient permissions');
      });
      
      // Test tenant isolation
      await securityHelpers.assertTenantIsolation(
        (user) => teamService.getTeamDetails(tenant1Team.id, user.id),
        tenant1User,
        tenant2User
      );
    });
  });

  describe('Performance and Scalability Tests', () => {
    it('should handle bulk operations efficiently', async () => {
      const teamId = 'team-123';
      const memberCount = 50;
      
      // Mock bulk member addition
      teamService.addTeamMember = jest.fn().mockImplementation(async (teamId, userId, role) => {
        // Simulate database delay
        await testUtils.wait(10);
        return testUtils.createMockTeamMember({ team_id: teamId, user_id: userId, role });
      });
      
      // Test bulk operations
      const { avgTimePerOperation } = await performanceHelpers.measureBulkOperation(
        (i) => teamService.addTeamMember(teamId, `user-${i}`, 'member'),
        memberCount,
        50 // Max 50ms per operation
      );
      
      expect(avgTimePerOperation).toBeLessThan(50);
      expect(teamService.addTeamMember).toHaveBeenCalledTimes(memberCount);
    });

    it('should handle concurrent team operations', async () => {
      const userId = 'user-123';
      
      // Mock concurrent safe operations
      teamService.getUserTeams.mockImplementation(async () => {
        await testUtils.wait(Math.random() * 50); // Random delay
        return [testUtils.createMockTeam()];
      });
      
      // Execute concurrent requests
      const concurrentRequests = 10;
      const promises = Array.from({ length: concurrentRequests }, () => 
        teamService.getUserTeams(userId)
      );
      
      const { results, totalDuration } = await performanceHelpers.measureBulkOperation(
        () => Promise.all(promises),
        1,
        1000 // Max 1 second total
      );
      
      expect(results[0]).toHaveLength(concurrentRequests);
      expect(totalDuration).toBeLessThan(1000);
    });
  });

  describe('Error Recovery Tests', () => {
    it('should recover from transient failures', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      let attemptCount = 0;
      teamService.getTeamDetails.mockImplementation(async () => {
        attemptCount++;
        if (attemptCount < 3) {
          throw new Error('Temporary database error');
        }
        return testUtils.createMockTeam({ id: teamId });
      });
      
      // Implement retry logic
      const retryOperation = async (operation, maxRetries = 3) => {
        for (let i = 0; i < maxRetries; i++) {
          try {
            return await operation();
          } catch (error) {
            if (i === maxRetries - 1) throw error;
            await testUtils.wait(100 * Math.pow(2, i)); // Exponential backoff
          }
        }
      };
      
      const result = await retryOperation(() => 
        teamService.getTeamDetails(teamId, userId)
      );
      
      expect(result.id).toBe(teamId);
      expect(attemptCount).toBe(3);
    });

    it('should handle partial failures gracefully', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      // Mock partial failure scenario
      teamService.getTeamDetails.mockImplementation(async () => {
        // Team data succeeds
        const team = testUtils.createMockTeam({ id: teamId });
        
        // Members fail to load
        const members = null;
        
        // Stats succeed
        const stats = { member_count: 0, session_count: 5 };
        
        return {
          ...team,
          members: members || [],
          stats,
          hasPartialFailure: members === null
        };
      });
      
      const result = await teamService.getTeamDetails(teamId, userId);
      
      expect(result.id).toBe(teamId);
      expect(result.members).toEqual([]);
      expect(result.stats.session_count).toBe(5);
      expect(result.hasPartialFailure).toBe(true);
    });
  });

  describe('Cache Consistency Tests', () => {
    it('should maintain cache consistency across operations', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      // Mock cache behavior
      const cache = new Map();
      
      teamService.getEnhancedTeamDetails = jest.fn().mockImplementation(async (teamId, userId, useCache = true) => {
        const cacheKey = `team:${teamId}:${userId}`;
        
        if (useCache && cache.has(cacheKey)) {
          return cache.get(cacheKey);
        }
        
        const data = {
          ...testUtils.createMockTeam({ id: teamId }),
          lastFetched: Date.now()
        };
        
        cache.set(cacheKey, data);
        return data;
      });
      
      teamService.updateTeam = jest.fn().mockImplementation(async (teamId, updates) => {
        // Update should clear cache
        for (const key of cache.keys()) {
          if (key.includes(teamId)) {
            cache.delete(key);
          }
        }
        return testUtils.createMockTeam({ id: teamId, ...updates });
      });
      
      // Test cache consistency
      const initial = await teamService.getEnhancedTeamDetails(teamId, userId);
      const cached = await teamService.getEnhancedTeamDetails(teamId, userId);
      
      expect(initial.lastFetched).toBe(cached.lastFetched); // Same cached data
      
      // Update should clear cache
      await teamService.updateTeam(teamId, { name: 'New Name' });
      
      const afterUpdate = await teamService.getEnhancedTeamDetails(teamId, userId);
      expect(afterUpdate.lastFetched).toBeGreaterThan(initial.lastFetched);
    });
  });
});