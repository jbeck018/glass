/**
 * TeamRepository Unit Tests
 * Comprehensive tests for team data access layer
 */

// TypeScript errors suppressed during migration
import TeamRepository from '../../repositories/teamRepository';
import { mockDatabaseResponses, testDataGenerators, assertionHelpers, testUtils } from '../../../../../tests/helpers/teamTestHelpers';

// Type definitions for test objects
interface MockClient {
  query: jest.Mock;
  insert: jest.Mock;
  update: jest.Mock;
  delete: jest.Mock;
  transaction: jest.Mock;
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

describe('TeamRepository', () => {
  let teamRepo: TeamRepository;
  let mockClient: MockClient;

  beforeEach(() => {
    mockClient = {
      query: jest.fn(),
      insert: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      transaction: jest.fn()
    };
    
    teamRepo = new TeamRepository(mockClient);
  });

  describe('createTeam', () => {
    it('should create team with proper data structure', async () => {
      const teamData: TeamCreationData = testDataGenerators.teamCreationData();
      const creatorUserId = 'user-123';
      const mockTeam = testUtils.createMockTeam();
      
      // Mock the create method and addTeamMember
      teamRepo.create = jest.fn().mockResolvedValue(mockTeam);
      teamRepo.addTeamMember = jest.fn().mockResolvedValue(testUtils.createMockTeamMember());
      teamRepo.generateUniqueSlug = jest.fn().mockResolvedValue('test-team');

      const result = await teamRepo.createTeam(teamData, creatorUserId);

      expect(teamRepo.generateUniqueSlug).toHaveBeenCalledWith(teamData.name);
      expect(teamRepo.create).toHaveBeenCalledWith({
        name: teamData.name,
        slug: 'test-team',
        created_by: creatorUserId,
        billing_plan: teamData.billing_plan || 'starter',
        settings: expect.objectContaining({
          session_sharing_default: 'private',
          ai_provider_sharing: true,
          knowledge_base_enabled: true,
          real_time_collaboration: true
        })
      });
      expect(teamRepo.addTeamMember).toHaveBeenCalledWith(mockTeam.id, creatorUserId, 'admin', creatorUserId);
      expect(result).toEqual(mockTeam);
    });

    it('should use default settings when none provided', async () => {
      const teamData: TeamCreationData = { name: 'Test Team' };
      const creatorUserId = 'user-123';
      const mockTeam = testUtils.createMockTeam();
      
      teamRepo.create = jest.fn().mockResolvedValue(mockTeam);
      teamRepo.addTeamMember = jest.fn().mockResolvedValue(testUtils.createMockTeamMember());
      teamRepo.generateUniqueSlug = jest.fn().mockResolvedValue('test-team');

      await teamRepo.createTeam(teamData, creatorUserId);

      expect(teamRepo.create).toHaveBeenCalledWith(
        expect.objectContaining({
          billing_plan: 'starter',
          settings: expect.objectContaining({
            session_sharing_default: 'private',
            ai_provider_sharing: true,
            knowledge_base_enabled: true,
            real_time_collaboration: true,
            data_retention_days: 365
          })
        })
      );
    });
  });

  describe('generateUniqueSlug', () => {
    it('should generate slug from team name', async () => {
      const name = 'My Awesome Team!';
      
      mockClient.query.mockResolvedValue({ rows: [] }); // Slug doesn't exist

      const result = await teamRepo.generateUniqueSlug(name);

      expect(result).toBe('my-awesome-team');
      expect(mockClient.query).toHaveBeenCalledWith(
        'SELECT id FROM teams WHERE slug = $1 LIMIT 1',
        ['my-awesome-team']
      );
    });

    it('should append counter when slug exists', async () => {
      const name = 'Test Team';
      
      mockClient.query
        .mockResolvedValueOnce({ rows: [{ id: 'existing' }] }) // 'test-team' exists
        .mockResolvedValueOnce({ rows: [{ id: 'existing' }] }) // 'test-team-1' exists
        .mockResolvedValueOnce({ rows: [] }); // 'test-team-2' doesn't exist

      const result = await teamRepo.generateUniqueSlug(name);

      expect(result).toBe('test-team-2');
      expect(mockClient.query).toHaveBeenCalledTimes(3);
    });

    it('should handle special characters and spaces', async () => {
      const name = 'Team @#$% with 123 Numbers!';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.generateUniqueSlug(name);

      expect(result).toBe('team-with-123-numbers');
    });

    it('should handle empty or invalid names', async () => {
      const name = '!@#$%^&*()';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.generateUniqueSlug(name);

      expect(result).toBe('');
    });
  });

  describe('slugExists', () => {
    it('should return true when slug exists', async () => {
      const slug = 'existing-team';
      
      mockClient.query.mockResolvedValue({ rows: [{ id: 'team-123' }] });

      const result = await teamRepo.slugExists(slug);

      expect(result).toBe(true);
      expect(mockClient.query).toHaveBeenCalledWith(
        'SELECT id FROM teams WHERE slug = $1 LIMIT 1',
        [slug]
      );
    });

    it('should return false when slug does not exist', async () => {
      const slug = 'new-team';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.slugExists(slug);

      expect(result).toBe(false);
    });
  });

  describe('findBySlug', () => {
    it('should return team when slug exists', async () => {
      const slug = 'test-team';
      const mockTeam = testUtils.createMockTeam({ slug });
      
      mockClient.query.mockResolvedValue({ rows: [mockTeam] });

      const result = await teamRepo.findBySlug(slug);

      expect(result).toEqual(mockTeam);
      expect(mockClient.query).toHaveBeenCalledWith(
        'SELECT * FROM teams WHERE slug = $1 LIMIT 1',
        [slug]
      );
    });

    it('should return null when slug does not exist', async () => {
      const slug = 'nonexistent-team';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.findBySlug(slug);

      expect(result).toBe(null);
    });
  });

  describe('addTeamMember', () => {
    it('should add team member with default permissions', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const role = 'member';
      const invitedBy = 'user-456';
      const mockMember = testUtils.createMockTeamMember();
      
      mockClient.insert.mockResolvedValue(mockMember);

      const result = await teamRepo.addTeamMember(teamId, userId, role, invitedBy);

      expect(mockClient.insert).toHaveBeenCalledWith('team_members', {
        team_id: teamId,
        user_id: userId,
        role: role,
        permissions: expect.arrayContaining([
          expect.objectContaining({
            resource: 'sessions',
            actions: expect.arrayContaining(['read', 'write'])
          })
        ]),
        invited_by: invitedBy
      });
      expect(result).toEqual(mockMember);
    });

    it('should use member role as default', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const mockMember = testUtils.createMockTeamMember();
      
      mockClient.insert.mockResolvedValue(mockMember);

      await teamRepo.addTeamMember(teamId, userId);

      expect(mockClient.insert).toHaveBeenCalledWith('team_members', 
        expect.objectContaining({
          role: 'member'
        })
      );
    });

    it('should set null invitedBy when not provided', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const mockMember = testUtils.createMockTeamMember();
      
      mockClient.insert.mockResolvedValue(mockMember);

      await teamRepo.addTeamMember(teamId, userId);

      expect(mockClient.insert).toHaveBeenCalledWith('team_members', 
        expect.objectContaining({
          invited_by: null
        })
      );
    });
  });

  describe('getDefaultPermissions', () => {
    it('should return admin permissions for admin role', () => {
      const permissions = teamRepo.getDefaultPermissions('admin');

      expect(permissions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            resource: 'sessions',
            actions: expect.arrayContaining(['read', 'write', 'delete', 'share', 'admin'])
          }),
          expect.objectContaining({
            resource: 'team',
            actions: expect.arrayContaining(['read', 'write', 'delete', 'admin'])
          }),
          expect.objectContaining({
            resource: 'billing',
            actions: expect.arrayContaining(['read', 'write', 'admin'])
          })
        ])
      );
    });

    it('should return member permissions for member role', () => {
      const permissions = teamRepo.getDefaultPermissions('member');

      expect(permissions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            resource: 'sessions',
            actions: expect.arrayContaining(['read', 'write', 'share'])
          }),
          expect.objectContaining({
            resource: 'team',
            actions: ['read']
          })
        ])
      );
      
      // Should not have admin actions
      const teamPermission = permissions.find(p => p.resource === 'team');
      expect(teamPermission?.actions).not.toContain('admin');
    });

    it('should return viewer permissions for viewer role', () => {
      const permissions = teamRepo.getDefaultPermissions('viewer');

      expect(permissions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            resource: 'sessions',
            actions: ['read']
          }),
          expect.objectContaining({
            resource: 'team',
            actions: ['read']
          })
        ])
      );
    });

    it('should return viewer permissions for unknown role', () => {
      const permissions = teamRepo.getDefaultPermissions('unknown');

      expect(permissions).toEqual(teamRepo.getDefaultPermissions('viewer'));
    });
  });

  describe('removeMember', () => {
    it('should remove team member successfully', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      mockClient.query.mockResolvedValue({ rowCount: 1 });

      const result = await teamRepo.removeMember(teamId, userId);

      expect(mockClient.query).toHaveBeenCalledWith(
        'DELETE FROM team_members WHERE team_id = $1 AND user_id = $2',
        [teamId, userId]
      );
      expect(result).toBe(true);
    });

    it('should return false when member not found', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      mockClient.query.mockResolvedValue({ rowCount: 0 });

      const result = await teamRepo.removeMember(teamId, userId);

      expect(result).toBe(false);
    });
  });

  describe('updateMemberRole', () => {
    it('should update member role and permissions', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const newRole = 'admin';
      const mockUpdatedMember = testUtils.createMockTeamMember({ role: newRole });
      
      mockClient.query.mockResolvedValue({ rows: [mockUpdatedMember] });

      const result = await teamRepo.updateMemberRole(teamId, userId, newRole);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('UPDATE team_members'),
        [teamId, userId, newRole, expect.any(String)] // JSON stringified permissions
      );
      expect(result).toEqual(mockUpdatedMember);
    });

    it('should return null when member not found', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const newRole = 'admin';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.updateMemberRole(teamId, userId, newRole);

      expect(result).toBe(null);
    });
  });

  describe('getTeamMembers', () => {
    it('should return team members with user details', async () => {
      const teamId = 'team-123';
      const mockMembers = mockDatabaseResponses.teamMembers(teamId, 3);
      
      mockClient.query.mockResolvedValue(mockMembers);

      const result = await teamRepo.getTeamMembers(teamId);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [teamId]
      );
      expect(result).toEqual(mockMembers.rows);
      expect(result).toHaveLength(3);
      
      // Verify structure
      result.forEach(member => {
        assertionHelpers.assertValidTeamMember(member);
        expect(member).toHaveProperty('display_name');
        expect(member).toHaveProperty('email');
      });
    });
  });

  describe('getUserTeams', () => {
    it('should return user teams with member info', async () => {
      const userId = 'user-123';
      const mockTeams = mockDatabaseResponses.userTeams(userId, 2);
      
      mockClient.query.mockResolvedValue(mockTeams);

      const result = await teamRepo.getUserTeams(userId);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [userId]
      );
      expect(result).toEqual(mockTeams.rows);
      expect(result).toHaveLength(2);
      
      // Verify structure
      result.forEach(team => {
        expect(team).toHaveProperty('role');
        expect(team).toHaveProperty('member_count');
        expect(team).toHaveProperty('joined_at');
      });
    });
  });

  describe('getUserRole', () => {
    it('should return user role in team', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const mockRole = {
        role: 'admin',
        permissions: [],
        joined_at: new Date(),
        last_active: new Date()
      };
      
      mockClient.query.mockResolvedValue({ rows: [mockRole] });

      const result = await teamRepo.getUserRole(teamId, userId);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT role, permissions'),
        [teamId, userId]
      );
      expect(result).toEqual(mockRole);
    });

    it('should return null when user is not team member', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.getUserRole(teamId, userId);

      expect(result).toBe(null);
    });
  });

  describe('hasPermission', () => {
    it('should return true when user has permission', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const resource = 'sessions';
      const action = 'read';
      
      const mockRole = {
        permissions: [
          { resource: 'sessions', actions: ['read', 'write'] }
        ]
      };
      
      teamRepo.getUserRole = jest.fn().mockResolvedValue(mockRole);

      const result = await teamRepo.hasPermission(teamId, userId, resource, action);

      expect(result).toBe(true);
    });

    it('should return false when user lacks permission', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const resource = 'sessions';
      const action = 'admin';
      
      const mockRole = {
        permissions: [
          { resource: 'sessions', actions: ['read', 'write'] }
        ]
      };
      
      teamRepo.getUserRole = jest.fn().mockResolvedValue(mockRole);

      const result = await teamRepo.hasPermission(teamId, userId, resource, action);

      expect(result).toBe(false);
    });

    it('should return false when user is not team member', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const resource = 'sessions';
      const action = 'read';
      
      teamRepo.getUserRole = jest.fn().mockResolvedValue(null);

      const result = await teamRepo.hasPermission(teamId, userId, resource, action);

      expect(result).toBe(false);
    });

    it('should return false when resource permission not found', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      const resource = 'billing';
      const action = 'read';
      
      const mockRole = {
        permissions: [
          { resource: 'sessions', actions: ['read', 'write'] }
        ]
      };
      
      teamRepo.getUserRole = jest.fn().mockResolvedValue(mockRole);

      const result = await teamRepo.hasPermission(teamId, userId, resource, action);

      expect(result).toBe(false);
    });
  });

  describe('updateTeamSettings', () => {
    it('should update team settings', async () => {
      const teamId = 'team-123';
      const settings = { session_sharing_default: 'team' };
      const mockUpdatedTeam = testUtils.createMockTeam({ settings });
      
      mockClient.query.mockResolvedValue({ rows: [mockUpdatedTeam] });

      const result = await teamRepo.updateTeamSettings(teamId, settings);

      expect(mockClient.query).toHaveBeenCalledWith(
        'UPDATE teams SET settings = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
        [teamId, JSON.stringify(settings)]
      );
      expect(result).toEqual(mockUpdatedTeam);
    });

    it('should return null when team not found', async () => {
      const teamId = 'team-123';
      const settings = { session_sharing_default: 'team' };
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.updateTeamSettings(teamId, settings);

      expect(result).toBe(null);
    });
  });

  describe('updateMemberActivity', () => {
    it('should update member last active timestamp', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      mockClient.query.mockResolvedValue(undefined);

      await teamRepo.updateMemberActivity(teamId, userId);

      expect(mockClient.query).toHaveBeenCalledWith(
        'UPDATE team_members SET last_active = NOW() WHERE team_id = $1 AND user_id = $2',
        [teamId, userId]
      );
    });
  });

  describe('getTeamStats', () => {
    it('should return comprehensive team statistics', async () => {
      const teamId = 'team-123';
      const mockStats = mockDatabaseResponses.teamStats(teamId);
      
      mockClient.query.mockResolvedValue(mockStats);

      const result = await teamRepo.getTeamStats(teamId);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('SELECT'),
        [teamId]
      );
      expect(result).toEqual(mockStats.rows[0]);
      expect(result).toHaveProperty('member_count');
      expect(result).toHaveProperty('session_count');
      expect(result).toHaveProperty('knowledge_count');
      expect(result).toHaveProperty('provider_count');
      expect(result).toHaveProperty('recent_sessions');
      expect(result).toHaveProperty('active_users');
    });

    it('should return empty object when no stats found', async () => {
      const teamId = 'team-123';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      const result = await teamRepo.getTeamStats(teamId);

      expect(result).toEqual({});
    });
  });

  describe('searchTeams', () => {
    it('should search teams by name and slug', async () => {
      const query = 'test';
      const options = { limit: 5, offset: 10 };
      const mockResults = {
        rows: [
          testUtils.createMockTeam({ name: 'Test Team 1' }),
          testUtils.createMockTeam({ name: 'Test Team 2' })
        ]
      };
      
      mockClient.query.mockResolvedValue(mockResults);

      const result = await teamRepo.searchTeams(query, options);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.stringContaining('WHERE t.name ILIKE $1 OR t.slug ILIKE $1'),
        [`%${query}%`, options.limit, options.offset]
      );
      expect(result).toEqual(mockResults.rows);
    });

    it('should use default options when none provided', async () => {
      const query = 'test';
      const mockResults = { rows: [] };
      
      mockClient.query.mockResolvedValue(mockResults);

      await teamRepo.searchTeams(query);

      expect(mockClient.query).toHaveBeenCalledWith(
        expect.anything(),
        [`%${query}%`, 10, 0] // Default limit: 10, offset: 0
      );
    });
  });

  describe('deleteTeam', () => {
    it('should delete team successfully', async () => {
      const teamId = 'team-123';
      
      mockClient.query.mockResolvedValue({ rowCount: 1 });

      const result = await teamRepo.deleteTeam(teamId);

      expect(mockClient.query).toHaveBeenCalledWith(
        'DELETE FROM teams WHERE id = $1',
        [teamId]
      );
      expect(result).toBe(true);
    });

    it('should return false when team not found', async () => {
      const teamId = 'team-123';
      
      mockClient.query.mockResolvedValue({ rowCount: 0 });

      const result = await teamRepo.deleteTeam(teamId);

      expect(result).toBe(false);
    });
  });

  describe('Error Handling', () => {
    it('should handle database connection errors', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      mockClient.query.mockRejectedValue(new Error('Connection failed'));

      await expect(teamRepo.getUserRole(teamId, userId)).rejects.toThrow('Connection failed');
    });

    it('should handle malformed query responses', async () => {
      const teamId = 'team-123';
      
      mockClient.query.mockResolvedValue(null); // Malformed response

      await expect(teamRepo.getTeamStats(teamId)).rejects.toThrow();
    });

    it('should handle permission JSON parsing errors', async () => {
      const teamId = 'team-123';
      const userId = 'user-123';
      
      const mockRole = {
        permissions: 'invalid-json'
      };
      
      teamRepo.getUserRole = jest.fn().mockResolvedValue(mockRole);

      // Should handle gracefully and return false
      const result = await teamRepo.hasPermission(teamId, userId, 'sessions', 'read');
      expect(result).toBe(false);
    });
  });

  describe('Performance Considerations', () => {
    it('should use parameterized queries to prevent SQL injection', async () => {
      const teamId = "'; DROP TABLE teams; --";
      const userId = 'user-123';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      await teamRepo.getUserRole(teamId, userId);

      // Verify parameterized query was used
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.any(String),
        [teamId, userId]
      );
    });

    it('should limit query results appropriately', async () => {
      const query = 'test';
      
      mockClient.query.mockResolvedValue({ rows: [] });

      await teamRepo.searchTeams(query, { limit: 1000 });

      // Should use the provided limit
      expect(mockClient.query).toHaveBeenCalledWith(
        expect.anything(),
        [expect.any(String), 1000, expect.any(Number)]
      );
    });
  });
});