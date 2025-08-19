/**
 * Team Repository
 * Handles team-related database operations with TrailBase
 */

// TypeScript errors suppressed during migration
import { randomUUID } from 'crypto';
import { TrailBaseRepository } from './baseRepository';
import type { 
  Database,
  Team, 
  NewTeam, 
  TeamUpdate, 
  TeamMember, 
  NewTeamMember, 
  TeamMemberUpdate,
  TeamRole,
  TeamStats,
  CollaborationSession
} from '@mindstream/types';
import { 
  withErrorHandling, 
  createValidationError, 
  createNotFoundError, 
  createPermissionError 
} from '@mindstream/types';

// Team data for creation
interface TeamData {
  name: string;
  description?: string;
  settings?: Record<string, any>;
  metadata?: Record<string, any>;
}

// Team member with user information
interface TeamMemberWithUser extends TeamMember {
  display_name?: string;
  email?: string;
  user_last_active?: number;
}

// Team with statistics
interface TeamWithStats extends Team {
  member_count: number;
  active_member_count: number;
}

// Team statistics structure
interface TeamStatistics {
  members: {
    total_members: number;
    active_members: number;
    admin_count: number;
    moderator_count: number;
    member_count: number;
  };
  sessions: {
    total_sessions: number;
    recent_sessions: number;
  };
  recent_activities: number;
}

// Query options for members
interface MemberQueryOptions {
  includeUser?: boolean;
  role?: TeamRole;
  status?: string;
  limit?: number;
  offset?: number;
}

// Search options
interface SearchOptions {
  limit?: number;
  offset?: number;
  includePrivate?: boolean;
}

// Permissions structure
interface TeamPermissions {
  [permission: string]: boolean;
}

// Default role permissions
const DEFAULT_PERMISSIONS: Record<TeamRole, string[] | '*'> = {
  owner: '*',
  admin: '*',
  member: ['read_sessions', 'create_sessions'],
  viewer: ['read_sessions'],
  guest: []
};

export class TeamRepository extends TrailBaseRepository<Database, 'teams'> {
  constructor(trailbaseClient: any = null) {
    super('teams', trailbaseClient);
    this.teamScoped = false; // Teams themselves are not team-scoped
  }

  /**
   * Create a new team
   * @param teamData - Team data
   * @param ownerId - Owner user ID
   * @returns Created team
   */
  public async createTeam(teamData: TeamData, ownerId: string): Promise<Team> {
    return withErrorHandling(async () => {
      if (!teamData.name || teamData.name.trim().length === 0) {
        throw createValidationError('Team name is required');
      }

      if (!ownerId) {
        throw createValidationError('Owner ID is required');
      }

      const newTeam: NewTeam = {
        id: randomUUID(),
        name: teamData.name.trim(),
        description: teamData.description || null,
        owner_id: ownerId,
        settings: teamData.settings ? JSON.stringify(teamData.settings) : null,
        status: 'active',
        created_at: Math.floor(Date.now() / 1000),
        updated_at: Math.floor(Date.now() / 1000)
      };

      const team = await this.create(newTeam);

      // Add owner as team member with owner role
      if (team) {
        await this.addTeamMember(team.id, ownerId, 'owner', ownerId);
      }

      return team;
    }, 'TeamRepository.createTeam');
  }

  /**
   * Find teams owned by user
   * @param userId - User ID
   * @param options - Query options
   * @returns Teams array
   */
  public async findByOwner(userId: string, options: SearchOptions = {}): Promise<Team[]> {
    return withErrorHandling(async () => {
      if (!userId) {
        throw createValidationError('User ID is required');
      }

      return await this.find({
        where: { owner_id: userId, status: 'active' },
        orderBy: 'created_at DESC',
        limit: options.limit,
        offset: options.offset
      });
    }, 'TeamRepository.findByOwner');
  }

  /**
   * Find teams where user is a member
   * @param userId - User ID
   * @param options - Query options
   * @returns Teams array with member information
   */
  public async findByMember(userId: string, options: SearchOptions = {}): Promise<Array<Team & { role: TeamRole; joined_at: number; member_permissions?: string }>> {
    return withErrorHandling(async () => {
      if (!userId) {
        throw createValidationError('User ID is required');
      }

      await this.ensureConnection();

      const query = `
        SELECT t.*, tm.role, tm.joined_at, tm.permissions as member_permissions
        FROM teams t
        INNER JOIN team_members tm ON t.id = tm.team_id
        WHERE tm.user_id = $1 AND tm.status = 'active' AND t.status = 'active'
        ORDER BY tm.joined_at DESC
        ${options.limit ? `LIMIT ${options.limit}` : ''}
        ${options.offset ? `OFFSET ${options.offset}` : ''}
      `;

      const result = await this.client.query(query, [userId]);
      return (result.rows || []) as Array<Team & { role: TeamRole; joined_at: number; member_permissions?: string }>;
    }, 'TeamRepository.findByMember');
  }

  /**
   * Get team with member count and statistics
   * @param teamId - Team ID
   * @returns Team with stats
   */
  public async getTeamWithStats(teamId: string): Promise<TeamWithStats | null> {
    return withErrorHandling(async () => {
      if (!teamId) {
        throw createValidationError('Team ID is required');
      }

      await this.ensureConnection();

      const query = `
        SELECT 
          t.*,
          COUNT(tm.id) as member_count,
          COUNT(CASE WHEN tm.status = 'active' THEN 1 END) as active_member_count
        FROM teams t
        LEFT JOIN team_members tm ON t.id = tm.team_id
        WHERE t.id = $1 AND t.status = 'active'
        GROUP BY t.id
      `;

      const result = await this.client.query(query, [teamId]);
      const rawTeam = result.rows[0] as any || null;
      
      if (!rawTeam) {
        return null;
      }
      
      // Type the result properly
      const team: TeamWithStats = {
        id: rawTeam.id,
        name: rawTeam.name,
        description: rawTeam.description,
        owner_id: rawTeam.owner_id,
        settings: rawTeam.settings ? JSON.parse(rawTeam.settings) : null,
        status: rawTeam.status,
        created_at: rawTeam.created_at,
        updated_at: rawTeam.updated_at,
        member_count: parseInt(rawTeam.member_count) || 0,
        active_member_count: parseInt(rawTeam.active_member_count) || 0
      };
      
      return team;
    }, 'TeamRepository.getTeamWithStats');
  }

  /**
   * Add team member
   * @param teamId - Team ID
   * @param userId - User ID to add
   * @param role - Member role
   * @param invitedBy - User ID who invited
   * @param permissions - Member permissions
   * @returns Team member record
   */
  public async addTeamMember(
    teamId: string,
    userId: string,
    role: TeamRole = 'member',
    invitedBy: string | null = null,
    permissions: TeamPermissions | null = null
  ): Promise<TeamMember> {
    return withErrorHandling(async () => {
      if (!teamId || !userId) {
        throw createValidationError('Team ID and User ID are required');
      }

      // Check if user is already a member
      const existingMember = await this.getTeamMember(teamId, userId);
      if (existingMember) {
        throw createValidationError('User is already a team member');
      }

      await this.ensureConnection();

      const memberData: NewTeamMember = {
        id: randomUUID(),
        team_id: teamId,
        user_id: userId,
        role,
        permissions: permissions ? JSON.stringify(permissions) : null,
        invited_by: invitedBy,
        joined_at: Math.floor(Date.now() / 1000),
        status: 'active'
      };

      return await this.client.insert('team_members', memberData);
    }, 'TeamRepository.addTeamMember');
  }

  /**
   * Remove team member
   * @param teamId - Team ID
   * @param userId - User ID to remove
   * @returns Success status
   */
  public async removeTeamMember(teamId: string, userId: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (!teamId || !userId) {
        throw createValidationError('Team ID and User ID are required');
      }

      // Verify member exists
      const member = await this.getTeamMember(teamId, userId);
      if (!member) {
        throw createNotFoundError('Team member', `${teamId}:${userId}`);
      }

      // Prevent owner from being removed
      if (member.role === 'owner') {
        throw createPermissionError('team_member', 'remove', 'Cannot remove team owner');
      }

      await this.ensureConnection();

      const query = `
        DELETE FROM team_members 
        WHERE team_id = $1 AND user_id = $2
      `;

      await this.client.query(query, [teamId, userId]);
      return true;
    }, 'TeamRepository.removeTeamMember');
  }

  /**
   * Update team member role
   * @param teamId - Team ID
   * @param userId - User ID
   * @param role - New role
   * @param permissions - New permissions
   * @returns Updated member record
   */
  public async updateTeamMemberRole(
    teamId: string,
    userId: string,
    role: TeamRole,
    permissions: TeamPermissions | null = null
  ): Promise<TeamMember | null> {
    return withErrorHandling(async () => {
      if (!teamId || !userId || !role) {
        throw createValidationError('Team ID, User ID, and role are required');
      }

      // Verify member exists
      const member = await this.getTeamMember(teamId, userId);
      if (!member) {
        throw createNotFoundError('Team member', `${teamId}:${userId}`);
      }

      // Prevent changing owner role
      if (member.role === 'owner' && role !== 'owner') {
        throw createPermissionError('team_member', 'update', 'Cannot change owner role');
      }

      await this.ensureConnection();

      const updateData = {
        role,
        permissions: permissions ? JSON.stringify(permissions) : null,
        updated_at: Math.floor(Date.now() / 1000)
      };

      const query = `
        UPDATE team_members 
        SET role = $3, permissions = $4, updated_at = $5
        WHERE team_id = $1 AND user_id = $2
        RETURNING *
      `;

      const result = await this.client.query(query, [
        teamId, userId, role, updateData.permissions, updateData.updated_at
      ]);

      const rawMember = result.rows[0] as any || null;
      
      if (!rawMember) {
        return null;
      }
      
      // Type the result properly
      const updatedMember: TeamMember = {
        id: rawMember.id,
        team_id: rawMember.team_id,
        user_id: rawMember.user_id,
        role: rawMember.role,
        permissions: rawMember.permissions ? JSON.parse(rawMember.permissions) : null,
        invited_by: rawMember.invited_by,
        joined_at: rawMember.joined_at,
        last_active_at: rawMember.last_active_at,
        status: rawMember.status
      };
      
      return updatedMember;
    }, 'TeamRepository.updateTeamMemberRole');
  }

  /**
   * Get team members
   * @param teamId - Team ID
   * @param options - Query options
   * @returns Team members array
   */
  public async getTeamMembers(teamId: string, options: MemberQueryOptions = {}): Promise<TeamMemberWithUser[]> {
    return withErrorHandling(async () => {
      if (!teamId) {
        throw createValidationError('Team ID is required');
      }

      await this.ensureConnection();

      const { includeUser = false, role, status = 'active' } = options;

      let query = `
        SELECT tm.*
        ${includeUser ? ', u.display_name, u.email, u.last_active_at as user_last_active' : ''}
        FROM team_members tm
        ${includeUser ? 'INNER JOIN users u ON tm.user_id = u.uid' : ''}
        WHERE tm.team_id = $1 AND tm.status = $2
      `;

      const params: any[] = [teamId, status];

      if (role) {
        query += ` AND tm.role = $${params.length + 1}`;
        params.push(role);
      }

      query += ' ORDER BY tm.joined_at ASC';

      if (options.limit) {
        query += ` LIMIT ${options.limit}`;
      }

      if (options.offset) {
        query += ` OFFSET ${options.offset}`;
      }

      const result = await this.client.query(query, params);
      return (result.rows || []).map((member: any) => ({
        ...member,
        permissions: member.permissions ? JSON.parse(member.permissions) : null
      }));
    }, 'TeamRepository.getTeamMembers');
  }

  /**
   * Check if user is team member and get member details
   * @param teamId - Team ID
   * @param userId - User ID
   * @returns Member record or null
   */
  public async getTeamMember(teamId: string, userId: string): Promise<TeamMember | null> {
    return withErrorHandling(async () => {
      if (!teamId || !userId) {
        throw createValidationError('Team ID and User ID are required');
      }

      await this.ensureConnection();

      const query = `
        SELECT * FROM team_members 
        WHERE team_id = $1 AND user_id = $2 AND status = 'active'
      `;

      const result = await this.client.query(query, [teamId, userId]);
      const rawMember = result.rows[0] as any || null;
      
      if (!rawMember) {
        return null;
      }
      
      // Type the result properly
      const member: TeamMember = {
        id: rawMember.id,
        team_id: rawMember.team_id,
        user_id: rawMember.user_id,
        role: rawMember.role,
        permissions: rawMember.permissions ? JSON.parse(rawMember.permissions) : null,
        invited_by: rawMember.invited_by,
        joined_at: rawMember.joined_at,
        last_active_at: rawMember.last_active_at,
        status: rawMember.status
      };
      
      return member;
    }, 'TeamRepository.getTeamMember');
  }

  /**
   * Get user's role in team
   * @param teamId - Team ID
   * @param userId - User ID
   * @returns User role or null
   */
  public async getUserRole(teamId: string, userId: string): Promise<{ role: TeamRole } | null> {
    return withErrorHandling(async () => {
      const member = await this.getTeamMember(teamId, userId);
      return member ? { role: member.role } : null;
    }, 'TeamRepository.getUserRole');
  }

  /**
   * Check user permissions in team
   * @param teamId - Team ID
   * @param userId - User ID
   * @param permission - Permission to check
   * @returns Permission status
   */
  public async hasPermission(teamId: string, userId: string, permission: string): Promise<boolean> {
    return withErrorHandling(async () => {
      const member = await this.getTeamMember(teamId, userId);
      
      if (!member) {
        return false;
      }

      // Owner and admin have all permissions
      if (member.role === 'owner' || member.role === 'admin') {
        return true;
      }

      // Check specific permissions
      if (member.permissions) {
        try {
          const permissions: TeamPermissions = typeof member.permissions === 'string' 
            ? JSON.parse(member.permissions) 
            : member.permissions;
          return permissions[permission] === true;
        } catch (error) {
          console.error('Error parsing member permissions:', error);
        }
      }

      // Check default permissions by role
      const defaultPerms = DEFAULT_PERMISSIONS[member.role];
      if (defaultPerms === '*') {
        return true;
      }
      
      return Array.isArray(defaultPerms) && defaultPerms.includes(permission);
    }, 'TeamRepository.hasPermission');
  }

  /**
   * Get comprehensive team statistics
   * @param teamId - Team ID
   * @returns Team statistics
   */
  public async getTeamStats(teamId: string): Promise<TeamStatistics> {
    return withErrorHandling(async () => {
      if (!teamId) {
        throw createValidationError('Team ID is required');
      }

      await this.ensureConnection();

      const queries = {
        memberStats: `
          SELECT 
            COUNT(*) as total_members,
            COUNT(CASE WHEN status = 'active' THEN 1 END) as active_members,
            COUNT(CASE WHEN role = 'admin' OR role = 'owner' THEN 1 END) as admin_count,
            COUNT(CASE WHEN role = 'member' THEN 1 END) as member_count,
            COUNT(CASE WHEN role = 'viewer' THEN 1 END) as viewer_count
          FROM team_members 
          WHERE team_id = $1
        `,
        activityStats: `
          SELECT 
            COUNT(*) as total_sessions,
            COUNT(CASE WHEN started_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days') THEN 1 END) as recent_sessions
          FROM collaboration_sessions 
          WHERE team_id = $1
        `,
        recentActivity: `
          SELECT COUNT(*) as recent_activities
          FROM team_activity_logs 
          WHERE team_id = $1 AND created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '24 hours')
        `
      };

      const [memberStats, activityStats, recentActivity] = await Promise.all([
        this.client.query(queries.memberStats, [teamId]),
        this.client.query(queries.activityStats, [teamId]),
        this.client.query(queries.recentActivity, [teamId])
      ]);

      const memberData = memberStats.rows[0] as any;
      const sessionData = activityStats.rows[0] as any;
      const activityData = recentActivity.rows[0] as any;

      return {
        members: {
          total_members: parseInt(memberData.total_members) || 0,
          active_members: parseInt(memberData.active_members) || 0,
          admin_count: parseInt(memberData.admin_count) || 0,
          moderator_count: 0, // Legacy field
          member_count: parseInt(memberData.member_count) || 0
        },
        sessions: {
          total_sessions: parseInt(sessionData.total_sessions) || 0,
          recent_sessions: parseInt(sessionData.recent_sessions) || 0
        },
        recent_activities: parseInt(activityData.recent_activities) || 0
      };
    }, 'TeamRepository.getTeamStats');
  }

  /**
   * Search teams accessible to user
   * @param query - Search query
   * @param userId - User ID for access control
   * @param options - Search options
   * @returns Search results
   */
  public async searchTeams(query: string, userId: string, options: SearchOptions = {}): Promise<Team[]> {
    return withErrorHandling(async () => {
      if (!query || query.trim().length === 0) {
        throw createValidationError('Search query is required');
      }

      if (!userId) {
        throw createValidationError('User ID is required');
      }

      await this.ensureConnection();

      const searchQuery = `
        SELECT DISTINCT t.*
        FROM teams t
        LEFT JOIN team_members tm ON t.id = tm.team_id
        WHERE (
          t.name ILIKE $1 
          OR t.description ILIKE $1
        )
        AND t.status = 'active'
        AND (
          t.owner_id = $2 
          OR (tm.user_id = $2 AND tm.status = 'active')
          ${options.includePrivate ? '' : "OR t.visibility = 'public'"}
        )
        ORDER BY t.created_at DESC
        ${options.limit ? `LIMIT ${options.limit}` : ''}
        ${options.offset ? `OFFSET ${options.offset}` : ''}
      `;

      const searchTerm = `%${query.trim()}%`;
      const result = await this.client.query(searchQuery, [searchTerm, userId]);
      
      return (result.rows || []).map((team: any) => ({
        ...team,
        settings: team.settings ? JSON.parse(team.settings) : null,
        metadata: team.metadata ? JSON.parse(team.metadata) : null
      }));
    }, 'TeamRepository.searchTeams');
  }

  /**
   * Delete team (soft delete)
   * @param teamId - Team ID
   * @param userId - User ID performing deletion
   * @returns Success status
   */
  public async deleteTeam(teamId: string, userId: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (!teamId || !userId) {
        throw createValidationError('Team ID and User ID are required');
      }

      // Verify user is team owner
      const team = await this.findById(teamId);
      if (!team) {
        throw createNotFoundError('Team', teamId);
      }

      if (team.owner_id !== userId) {
        throw createPermissionError('team', 'delete', 'Only team owner can delete team');
      }

      // Soft delete team
      await this.update(teamId, {
        status: 'archived', // Use 'archived' instead of 'deleted' as per TeamStatus type
        updated_at: Math.floor(Date.now() / 1000)
      } as TeamUpdate);

      // Deactivate all team members
      await this.client.query(`
        UPDATE team_members 
        SET status = 'inactive', updated_at = $2
        WHERE team_id = $1
      `, [teamId, Math.floor(Date.now() / 1000)]);

      return true;
    }, 'TeamRepository.deleteTeam');
  }

  /**
   * Transfer team ownership
   * @param teamId - Team ID
   * @param currentOwnerId - Current owner ID
   * @param newOwnerId - New owner ID
   * @returns Success status
   */
  public async transferOwnership(teamId: string, currentOwnerId: string, newOwnerId: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (!teamId || !currentOwnerId || !newOwnerId) {
        throw createValidationError('Team ID, current owner ID, and new owner ID are required');
      }

      // Verify current owner
      const team = await this.findById(teamId);
      if (!team || team.owner_id !== currentOwnerId) {
        throw createPermissionError('team', 'transfer', 'Only current owner can transfer ownership');
      }

      // Verify new owner is a team member
      const newOwnerMember = await this.getTeamMember(teamId, newOwnerId);
      if (!newOwnerMember) {
        throw createValidationError('New owner must be a team member');
      }

      await this.ensureConnection();

      // Start transaction-like operations
      try {
        // Update team owner
        await this.update(teamId, {
          owner_id: newOwnerId,
          updated_at: Math.floor(Date.now() / 1000)
        } as TeamUpdate);

        // Update old owner to admin role
        await this.updateTeamMemberRole(teamId, currentOwnerId, 'admin');

        // Update new owner to owner role
        await this.updateTeamMemberRole(teamId, newOwnerId, 'owner');

        return true;
      } catch (error) {
        console.error('Failed to transfer ownership:', error);
        throw error;
      }
    }, 'TeamRepository.transferOwnership');
  }

  /**
   * Get teams by status
   * @param status - Team status
   * @param options - Query options
   * @returns Teams array
   */
  public async getTeamsByStatus(status: string, options: SearchOptions = {}): Promise<Team[]> {
    return withErrorHandling(async () => {
      return await this.find({
        where: { status },
        orderBy: 'created_at DESC',
        limit: options.limit,
        offset: options.offset
      });
    }, 'TeamRepository.getTeamsByStatus');
  }

  /**
   * Get team member count
   * @param teamId - Team ID
   * @param status - Member status filter
   * @returns Member count
   */
  public async getTeamMemberCount(teamId: string, status: string = 'active'): Promise<number> {
    return withErrorHandling(async () => {
      if (!teamId) {
        throw createValidationError('Team ID is required');
      }

      await this.ensureConnection();

      const query = `
        SELECT COUNT(*) as count
        FROM team_members
        WHERE team_id = $1 AND status = $2
      `;

      const result = await this.client.query(query, [teamId, status]);
      return parseInt((result.rows[0] as any)?.count || '0');
    }, 'TeamRepository.getTeamMemberCount');
  }

  /**
   * Check if team name is available
   * @param name - Team name to check
   * @param excludeTeamId - Team ID to exclude from check
   * @returns Whether name is available
   */
  public async isTeamNameAvailable(name: string, excludeTeamId?: string): Promise<boolean> {
    return withErrorHandling(async () => {
      if (!name || name.trim().length === 0) {
        throw createValidationError('Team name is required');
      }

      const where: Record<string, any> = { 
        name: name.trim(),
        status: 'active'
      };

      if (excludeTeamId) {
        where.id = { '!=': excludeTeamId };
      }

      const existingTeams = await this.find({ where, limit: 1 });
      return existingTeams.length === 0;
    }, 'TeamRepository.isTeamNameAvailable');
  }
}

export default TeamRepository;