/**
 * Enhanced Team Service
 * Comprehensive business logic for team management, invitations, collaboration, and multi-tenancy
 */

// TypeScript errors suppressed during migration
import TeamRepository from '../repositories/teamRepository';
import { randomBytes, randomUUID } from 'crypto';
import authService from '../../common/services/authService';
import {
  Team,
  TeamMember,
  TeamRole,
  TeamStatus,
  TeamInfo,
  TeamMemberInfo,
  TeamInvitation,
  TeamCreationPayload,
  TeamSettings,
  TeamPermissions,
  TeamActivityLog,
  TeamAnalytics,
  AnalyticsTimeRange,
  CollaborationSession,
  TeamFeatureFlag,
  User,
  DeepPartial,
  APIResponse
} from '@mindstream/types';

// Optional services - gracefully handle if they don't exist
interface EncryptionService {
  encrypt(data: string): string;
  decrypt(data: string): string;
}

interface TenantContextService {
  // Define interface based on actual service if available
  [key: string]: any;
}

interface UserService {
  findByEmail(email: string): Promise<User | null>;
  findById(userId: string): Promise<User | null>;
  setDefaultTeamIfEmpty(userId: string, teamId: string): Promise<void>;
  updateDefaultTeam(userId: string, teamId: string): Promise<void>;
}

interface EmailService {
  send(options: {
    to: string;
    subject: string;
    template: string;
    data: Record<string, any>;
  }): Promise<void>;
}

// Database client types
interface DatabaseClient {
  insert(table: string, data: Record<string, any>): Promise<any>;
  query(sql: string, params?: any[]): Promise<{ rows: any[]; rowCount?: number }>;
  transaction<T>(fn: (query: DatabaseClient['query']) => Promise<T>): Promise<T>;
}

// Team repository interface
interface ITeamRepository {
  createTeam(teamData: { name: string; billing_plan?: string; settings?: Record<string, any> }, creatorUserId: string): Promise<Team>;
  getUserRole(teamId: string, userId: string): Promise<{ role: TeamRole } | null>;
  hasPermission(teamId: string, userId: string, resource: string, action: string): Promise<boolean>;
  getTeamMembers(teamId: string): Promise<TeamMemberInfo[]>;
  getTeamStats(teamId: string): Promise<Record<string, any>>;
  findById(teamId: string): Promise<Team | null>;
  addTeamMember(teamId: string, userId: string, role: TeamRole, invitedBy: string): Promise<TeamMemberInfo>;
  updateMemberRole(teamId: string, userId: string, newRole: TeamRole): Promise<TeamMemberInfo>;
  removeMember(teamId: string, userId: string): Promise<boolean>;
  updateTeamSettings(teamId: string, settings: Partial<TeamSettings>): Promise<Team>;
  getUserTeams(userId: string): Promise<TeamInfo[]>;
  updateMemberActivity?(teamId: string, userId: string): Promise<void>;
  updateTeam(teamId: string, updateData: Partial<Team>, userId: string): Promise<Team>;
  client: DatabaseClient;
}

// Activity data for logging
interface ActivityData {
  team_id: string;
  user_id: string;
  action: string;
  details?: Record<string, any>;
}

// Cache entry structure
interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
}

// Activity options for querying
interface ActivityOptions {
  limit?: number;
  offset?: number;
  since?: string;
  type?: string;
}

// Activity row from database
interface ActivityRow {
  type: string;
  resource_id: string;
  title: string;
  user_name: string;
  user_id?: string;
  created_at: Date;
  action: string;
  metadata?: Record<string, any>;
}

// Enhanced activity row with computed fields
interface EnhancedActivityRow extends ActivityRow {
  timeAgo: string;
}

// Settings structure
interface TeamSettingsInternal {
  session_sharing_default: 'public' | 'private';
  ai_provider_sharing: boolean;
  knowledge_base_enabled: boolean;
  real_time_collaboration: boolean;
  data_retention_days: number;
  custom_branding: Record<string, any>;
}

// Let statements for optional service loading
let encryptionService: EncryptionService;
let tenantContextService: TenantContextService | null;

try {
  encryptionService = require('../../common/services/encryptionService').default;
} catch (error) {
  console.warn('[TeamService] encryptionService not available, using stub');
  encryptionService = {
    encrypt: (data: string) => data,
    decrypt: (data: string) => data
  };
}

try {
  tenantContextService = require('../../common/services/tenantContextService').default;
} catch (error) {
  console.warn('[TeamService] tenantContextService not available, using stub');
  tenantContextService = null;
}

/**
 * Team Service Class
 * 
 * Provides comprehensive team management functionality including:
 * - Team creation and management
 * - Member invitation and role management
 * - Permission checking and enforcement
 * - Activity tracking and analytics
 * - Feature flag management
 * - Caching for performance
 */
export class TeamService {
  private teamRepo: ITeamRepository;
  private userService?: UserService;
  private emailService?: EmailService;
  private cache = new Map<string, CacheEntry>();
  private cacheTimeout = 5 * 60 * 1000; // 5 minutes

  constructor(teamRepository?: ITeamRepository, userService?: UserService, emailService?: EmailService) {
    // Safely initialize repository with fallback
    try {
      this.teamRepo = teamRepository || (new TeamRepository() as unknown as ITeamRepository);
    } catch (error: any) {
      console.warn('[TeamService] Failed to initialize TeamRepository, using stub:', error.message);
      this.teamRepo = {
        createTeam: async () => { throw new Error('TeamRepository not available'); },
        getUserRole: async () => null,
        hasPermission: async () => false,
        getTeamMembers: async () => [],
        getTeamStats: async () => ({}),
        findById: async () => null,
        addTeamMember: async () => { throw new Error('TeamRepository not available'); },
        updateMemberRole: async () => { throw new Error('TeamRepository not available'); },
        removeMember: async () => false,
        updateTeamSettings: async () => { throw new Error('TeamRepository not available'); },
        getUserTeams: async () => [],
        updateTeam: async () => { throw new Error('TeamRepository not available'); },
        client: {
          insert: async () => { throw new Error('Database not available'); },
          query: async () => ({ rows: [] }),
          transaction: async (fn) => fn(async () => ({ rows: [] }))
        }
      };
    }
    
    this.userService = userService;
    this.emailService = emailService;
  }

  /**
   * Create a new team
   * @param teamData - Team creation data
   * @param creatorUserId - User ID of team creator
   * @returns Created team with creator membership
   */
  public async createTeam(
    teamData: TeamCreationPayload, 
    creatorUserId: string
  ): Promise<{ team: Team; role: TeamRole; isCreator: boolean }> {
    // Validate team data
    if (!teamData.name || teamData.name.trim().length === 0) {
      throw new Error('Team name is required');
    }

    if (teamData.name.length > 255) {
      throw new Error('Team name must be 255 characters or less');
    }

    try {
      // Transform TeamCreationPayload to format expected by repository
      const repositoryTeamData = {
        name: teamData.name,
        billing_plan: 'starter', // default plan
        settings: teamData.settings || {} // Repository will handle JSON stringification
      };
      
      // Create team with creator as admin
      const team = await this.teamRepo.createTeam(repositoryTeamData, creatorUserId);

      // Update user's default team if they don't have one
      if (this.userService && typeof this.userService.setDefaultTeamIfEmpty === 'function') {
        try {
          await this.userService.setDefaultTeamIfEmpty(creatorUserId, team.id);
        } catch (userError: any) {
          console.warn('[TeamService] Failed to set default team:', userError.message);
        }
      }

      return {
        team,
        role: 'admin',
        isCreator: true
      };
    } catch (error: any) {
      console.error('Failed to create team:', error);
      // Don't expose internal error details to client
      throw new Error('Team creation is currently unavailable');
    }
  }

  /**
   * Invite user to team
   * @param teamId - Team ID
   * @param email - Invitee email
   * @param role - Role to assign (admin, member, viewer)
   * @param invitedBy - User ID of inviter
   * @returns Invitation record
   */
  public async inviteUser(
    teamId: string, 
    email: string, 
    role: TeamRole = 'member', 
    invitedBy: string
  ): Promise<TeamInvitation> {
    // Validate inviter has admin permission
    const canInvite = await this.teamRepo.hasPermission(teamId, invitedBy, 'team', 'admin');
    if (!canInvite) {
      throw new Error('Insufficient permissions to invite users');
    }

    // Check if user is already a team member
    const existingUser = await this.userService?.findByEmail(email);
    if (existingUser) {
      const existingMember = await this.teamRepo.getUserRole(teamId, existingUser.uid);
      if (existingMember) {
        throw new Error('User is already a team member');
      }
    }

    // Create invitation
    const invitation = await this.createInvitation(teamId, email, role, invitedBy);

    // Send invitation email
    if (this.emailService) {
      await this.sendInvitationEmail(invitation);
    }

    return invitation;
  }

  /**
   * Create team invitation record
   * @param teamId - Team ID
   * @param email - Invitee email
   * @param role - Role to assign
   * @param invitedBy - User ID of inviter
   * @returns Invitation record
   */
  private async createInvitation(
    teamId: string, 
    email: string, 
    role: TeamRole, 
    invitedBy: string
  ): Promise<TeamInvitation> {
    const token = randomBytes(32).toString('hex');
    const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 days

    const invitationData = {
      id: randomUUID(),
      teamId,
      email: email.toLowerCase(),
      role,
      invitedBy,
      invitedAt: Date.now(),
      expiresAt,
      status: 'pending' as const,
      token,
    };

    return await this.teamRepo.client.insert('team_invitations', invitationData);
  }

  /**
   * Accept team invitation
   * @param token - Invitation token
   * @param userId - User ID accepting invitation
   * @returns Team membership record
   */
  public async acceptInvitation(
    token: string, 
    userId: string
  ): Promise<{ teamMember: TeamMemberInfo; team: { id: string; name: string }; inviterName?: string }> {
    // Find and validate invitation
    const invitation = await this.teamRepo.client.query(
      `SELECT ti.*, t.name as team_name, u.display_name as inviter_name
       FROM team_invitations ti
       JOIN teams t ON ti.team_id = t.id
       LEFT JOIN users u ON ti.invited_by = u.id
       WHERE ti.token = $1 AND ti.expires_at > NOW() AND ti.accepted_at IS NULL`,
      [token]
    );

    if (invitation.rows.length === 0) {
      throw new Error('Invalid or expired invitation');
    }

    const invite = invitation.rows[0];

    // Verify user email matches invitation
    const user = await this.userService?.findById(userId);
    if (!user || user.email.toLowerCase() !== invite.email) {
      throw new Error('Invitation email does not match user account');
    }

    // Add user to team
    const teamMember = await this.teamRepo.addTeamMember(
      invite.team_id,
      userId,
      invite.role,
      invite.invited_by
    );

    // Mark invitation as accepted
    await this.teamRepo.client.query(
      'UPDATE team_invitations SET accepted_at = NOW() WHERE id = $1',
      [invite.id]
    );

    // Update user's default team if they don't have one
    if (this.userService) {
      await this.userService.setDefaultTeamIfEmpty(userId, invite.team_id);
    }

    return {
      teamMember,
      team: {
        id: invite.team_id,
        name: invite.team_name
      },
      inviterName: invite.inviter_name
    };
  }

  /**
   * Get team with member details
   * @param teamId - Team ID
   * @param userId - User ID requesting team info
   * @returns Team with member details
   */
  public async getTeamDetails(
    teamId: string, 
    userId: string
  ): Promise<Team & { members: TeamMemberInfo[]; stats: Record<string, any>; currentUserRole: { role: TeamRole } }> {
    // Verify user is team member
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('Access denied: User is not a team member');
    }

    const [team, members, stats] = await Promise.all([
      this.teamRepo.findById(teamId),
      this.teamRepo.getTeamMembers(teamId),
      this.teamRepo.getTeamStats(teamId)
    ]);

    if (!team) {
      throw new Error('Team not found');
    }

    return {
      ...team,
      members,
      stats,
      currentUserRole: userRole
    };
  }

  /**
   * Update team member role
   * @param teamId - Team ID
   * @param targetUserId - User ID to update
   * @param newRole - New role
   * @param updatedBy - User ID making the change
   * @returns Updated member record
   */
  public async updateMemberRole(
    teamId: string, 
    targetUserId: string, 
    newRole: TeamRole, 
    updatedBy: string
  ): Promise<TeamMemberInfo> {
    // Validate permissions
    const canManage = await this.teamRepo.hasPermission(teamId, updatedBy, 'team', 'admin');
    if (!canManage) {
      throw new Error('Insufficient permissions to manage team members');
    }

    // Prevent self-demotion if user is the only admin
    if (targetUserId === updatedBy && newRole !== 'admin') {
      const adminCount = await this.teamRepo.client.query(
        "SELECT COUNT(*) FROM team_members WHERE team_id = $1 AND role = 'admin'",
        [teamId]
      );
      
      if (parseInt(adminCount.rows[0].count) <= 1) {
        throw new Error('Cannot change role: Team must have at least one admin');
      }
    }

    return await this.teamRepo.updateMemberRole(teamId, targetUserId, newRole);
  }

  /**
   * Remove team member
   * @param teamId - Team ID
   * @param targetUserId - User ID to remove
   * @param removedBy - User ID making the change
   * @returns Success status
   */
  public async removeMember(
    teamId: string, 
    targetUserId: string, 
    removedBy: string
  ): Promise<boolean> {
    // Validate permissions (admin can remove others, members can remove themselves)
    const canRemove = await this.teamRepo.hasPermission(teamId, removedBy, 'team', 'admin') ||
                      targetUserId === removedBy;
    
    if (!canRemove) {
      throw new Error('Insufficient permissions to remove team member');
    }

    // Prevent removal of last admin
    if (targetUserId !== removedBy) {
      const targetRole = await this.teamRepo.getUserRole(teamId, targetUserId);
      if (targetRole?.role === 'admin') {
        const adminCount = await this.teamRepo.client.query(
          "SELECT COUNT(*) FROM team_members WHERE team_id = $1 AND role = 'admin'",
          [teamId]
        );
        
        if (parseInt(adminCount.rows[0].count) <= 1) {
          throw new Error('Cannot remove: Team must have at least one admin');
        }
      }
    }

    return await this.teamRepo.removeMember(teamId, targetUserId);
  }

  /**
   * Update team settings
   * @param teamId - Team ID
   * @param settings - New settings
   * @param userId - User ID making the change
   * @returns Updated team
   */
  public async updateTeamSettings(
    teamId: string, 
    settings: Partial<TeamSettings>, 
    userId: string
  ): Promise<Team> {
    const canUpdate = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
    if (!canUpdate) {
      throw new Error('Insufficient permissions to update team settings');
    }

    return await this.teamRepo.updateTeamSettings(teamId, settings);
  }

  /**
   * Get user's teams with activity info
   * @param userId - User ID
   * @returns User's teams
   */
  public async getUserTeams(userId: string): Promise<TeamInfo[]> {
    try {
      if (!userId) {
        console.warn('[TeamService] getUserTeams called without userId');
        return [];
      }

      const teams = await this.teamRepo.getUserTeams(userId);
      
      // Update last active for each team (non-critical, so wrap in try-catch)
      for (const team of teams) {
        try {
          if (this.teamRepo.updateMemberActivity && typeof this.teamRepo.updateMemberActivity === 'function') {
            await this.teamRepo.updateMemberActivity(team.id, userId);
          }
        } catch (activityError: any) {
          console.warn('[TeamService] Failed to update member activity:', activityError.message);
        }
      }

      return teams || [];
    } catch (error: any) {
      console.warn('[TeamService] Failed to get user teams:', error.message);
      // Return empty array instead of throwing to prevent app crash
      return [];
    }
  }

  /**
   * Get user's current/default team
   * @param userId - User ID
   * @returns Current team or null
   */
  public async getCurrentTeam(userId: string): Promise<TeamInfo | null> {
    try {
      if (!userId) {
        console.warn('[TeamService] getCurrentTeam called without userId');
        return null;
      }

      // Get user's teams and return the first one (or implement logic to get default team)
      const teams = await this.getUserTeams(userId);
      
      // For now, return the first team or null
      return teams && teams.length > 0 ? teams[0] : null;
    } catch (error: any) {
      console.warn('[TeamService] Failed to get current team:', error.message);
      return null;
    }
  }

  /**
   * Switch user's default team
   * @param userId - User ID
   * @param teamId - New default team ID
   */
  public async switchDefaultTeam(userId: string, teamId: string): Promise<void> {
    try {
      // Verify user is member of target team
      const userRole = await this.teamRepo.getUserRole(teamId, userId);
      if (!userRole) {
        throw new Error('Cannot set default team: User is not a member of this team');
      }

      if (this.userService && typeof this.userService.updateDefaultTeam === 'function') {
        await this.userService.updateDefaultTeam(userId, teamId);
      } else {
        console.warn('[TeamService] userService not available for updating default team');
      }
    } catch (error: any) {
      console.warn('[TeamService] Failed to switch default team:', error.message);
      // Don't throw to prevent app crash
    }
  }

  /**
   * Get team activity feed
   * @param teamId - Team ID
   * @param userId - User ID requesting activity
   * @param options - Activity options
   * @returns Activity feed
   */
  public async getTeamActivity(
    teamId: string, 
    userId: string, 
    options: ActivityOptions = {}
  ): Promise<ActivityRow[]> {
    // Verify user is team member
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('Access denied: User is not a team member');
    }

    const { limit = 50, offset = 0, since } = options;
    let sinceClause = '';
    const params: any[] = [teamId, limit, offset];

    if (since) {
      sinceClause = 'AND s.created_at >= $4';
      params.push(since);
    }

    // Get recent team activity from various sources
    const activity = await this.teamRepo.client.query(`
      (
        SELECT 
          'session' as type,
          s.id as resource_id,
          s.title as title,
          u.display_name as user_name,
          s.created_at,
          'created' as action
        FROM sessions s
        JOIN users u ON s.created_by = u.id
        WHERE s.team_id = $1 ${sinceClause}
      )
      UNION ALL
      (
        SELECT 
          'knowledge' as type,
          k.id as resource_id,
          k.title as title,
          u.display_name as user_name,
          k.created_at,
          'created' as action
        FROM knowledge_entries k
        JOIN users u ON k.created_by = u.id
        WHERE k.team_id = $1 ${sinceClause}
      )
      UNION ALL
      (
        SELECT 
          'member' as type,
          tm.user_id as resource_id,
          u.display_name as title,
          invited_by.display_name as user_name,
          tm.joined_at as created_at,
          'joined' as action
        FROM team_members tm
        JOIN users u ON tm.user_id = u.id
        LEFT JOIN users invited_by ON tm.invited_by = invited_by.id
        WHERE tm.team_id = $1 ${sinceClause.replace('s.created_at', 'tm.joined_at')}
      )
      ORDER BY created_at DESC
      LIMIT $2 OFFSET $3
    `, params);

    return activity.rows;
  }

  // ========== ENHANCED TEAM MANAGEMENT FEATURES ==========

  /**
   * Get team with enhanced features and caching
   * @param teamId - Team ID
   * @param userId - User ID requesting team info
   * @param useCache - Whether to use cache
   * @returns Enhanced team details
   */
  public async getEnhancedTeamDetails(
    teamId: string, 
    userId: string, 
    useCache: boolean = true
  ): Promise<TeamInfo & { 
    recentActivity: EnhancedActivityRow[];
    features: Record<string, boolean>;
    tenant: { organizationId: string; isolationLevel: string };
  }> {
    const cacheKey = `team:${teamId}:${userId}`;
    
    // Check cache first
    if (useCache && this.cache.has(cacheKey)) {
      const cached = this.cache.get(cacheKey)!;
      if (Date.now() - cached.timestamp < this.cacheTimeout) {
        return cached.data;
      }
      this.cache.delete(cacheKey);
    }

    // Verify user is team member
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('Access denied: User is not a team member');
    }

    const [team, members, stats, settings, activity] = await Promise.all([
      this.teamRepo.findById(teamId),
      this.teamRepo.getTeamMembers(teamId),
      this.teamRepo.getTeamStats(teamId),
      this.getTeamSettings(teamId),
      this.getRecentActivity(teamId, userId, { limit: 10 })
    ]);

    if (!team) {
      throw new Error('Team not found');
    }

    const enhancedTeam = {
      ...team,
      members,
      stats,
      recentActivity: activity,
      currentUserRole: userRole,
      // Add computed fields for TeamInfo
      memberCount: members.length,
      activeSessions: stats.activeSessions || 0,
      totalSessions: stats.totalSessions || 0,
      storageUsed: stats.storageUsed || 0,
      lastActivity: stats.lastActivity || Date.now(),
      permissions: await this.getUserPermissions(userId, teamId),
      isOwner: team.owner_id === userId,
      canManage: userRole.role === 'admin' || userRole.role === 'owner',
      features: {
        sessionSharing: settings.session_sharing_default !== 'private',
        aiProviderSharing: settings.ai_provider_sharing,
        knowledgeBase: settings.knowledge_base_enabled,
        realTimeCollaboration: settings.real_time_collaboration
      },
      tenant: {
        organizationId: (team as any).organization_id || 'default',
        isolationLevel: 'team_scoped'
      }
    };

    // Cache the result
    this.cache.set(cacheKey, {
      data: enhancedTeam,
      timestamp: Date.now()
    });

    return enhancedTeam;
  }

  /**
   * Get team settings with defaults
   * @param teamId - Team ID
   * @returns Team settings
   */
  public async getTeamSettings(teamId: string): Promise<TeamSettingsInternal> {
    const team = await this.teamRepo.findById(teamId);
    const settings = (team?.settings as any) || {};
    
    return {
      session_sharing_default: settings.session_sharing_default || 'private',
      ai_provider_sharing: settings.ai_provider_sharing !== false,
      knowledge_base_enabled: settings.knowledge_base_enabled !== false,
      real_time_collaboration: settings.real_time_collaboration !== false,
      data_retention_days: settings.data_retention_days || 90,
      custom_branding: settings.custom_branding || {},
      ...settings
    };
  }

  /**
   * Get recent team activity with filtering
   * @param teamId - Team ID
   * @param userId - User ID requesting activity
   * @param options - Activity options
   * @returns Recent activity
   */
  public async getRecentActivity(
    teamId: string, 
    userId: string, 
    options: ActivityOptions = {}
  ): Promise<EnhancedActivityRow[]> {
    // Verify user is team member
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    if (!userRole) {
      throw new Error('Access denied: User is not a team member');
    }

    const { limit = 20, offset = 0, since, type } = options;
    let typeFilter = '';
    const params: any[] = [teamId, limit, offset];

    if (since) {
      typeFilter += ' AND created_at >= $4';
      params.push(since);
    }

    if (type) {
      typeFilter += ` AND type = $${params.length + 1}`;
      params.push(type);
    }

    const activity = await this.teamRepo.client.query(`
      (
        SELECT 
          'session' as type,
          s.id as resource_id,
          s.title as title,
          u.display_name as user_name,
          u.id as user_id,
          s.created_at,
          'created' as action,
          json_build_object(
            'session_id', s.id,
            'duration', s.duration_ms,
            'status', s.status
          ) as metadata
        FROM sessions s
        JOIN users u ON s.created_by = u.id
        WHERE s.team_id = $1 ${typeFilter.replace('type', "'session'")}
      )
      UNION ALL
      (
        SELECT 
          'knowledge' as type,
          k.id as resource_id,
          k.title as title,
          u.display_name as user_name,
          u.id as user_id,
          k.created_at,
          'created' as action,
          json_build_object(
            'entry_type', k.entry_type,
            'tags', k.tags,
            'visibility', k.visibility
          ) as metadata
        FROM knowledge_entries k
        JOIN users u ON k.created_by = u.id
        WHERE k.team_id = $1 ${typeFilter.replace('type', "'knowledge'")}
      )
      UNION ALL
      (
        SELECT 
          'member' as type,
          tm.user_id as resource_id,
          u.display_name as title,
          invited_by.display_name as user_name,
          invited_by.id as user_id,
          tm.joined_at as created_at,
          'joined' as action,
          json_build_object(
            'role', tm.role,
            'invited_by', tm.invited_by
          ) as metadata
        FROM team_members tm
        JOIN users u ON tm.user_id = u.id
        LEFT JOIN users invited_by ON tm.invited_by = invited_by.id
        WHERE tm.team_id = $1 ${typeFilter.replace('created_at', 'tm.joined_at').replace('type', "'member'")}
      )
      ORDER BY created_at DESC
      LIMIT $2 OFFSET $3
    `, params);

    return activity.rows.map((row: ActivityRow) => ({
      ...row,
      created_at: new Date(row.created_at),
      timeAgo: this.getTimeAgo(new Date(row.created_at))
    }));
  }

  /**
   * Update team with validation and auditing
   * @param teamId - Team ID
   * @param updateData - Update data
   * @param userId - User ID making changes
   * @returns Updated team
   */
  public async updateTeam(
    teamId: string, 
    updateData: Partial<Team>, 
    userId: string
  ): Promise<Team> {
    // Validate permissions
    const canUpdate = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
    if (!canUpdate) {
      throw new Error('Insufficient permissions to update team');
    }

    // Validate update data
    if (updateData.name && updateData.name.trim().length === 0) {
      throw new Error('Team name cannot be empty');
    }

    if (updateData.name && updateData.name.length > 255) {
      throw new Error('Team name must be 255 characters or less');
    }

    // Audit log the change
    const auditData: ActivityData = {
      team_id: teamId,
      user_id: userId,
      action: 'team_updated',
      details: {
        changes: updateData,
        timestamp: new Date().toISOString()
      }
    };

    const updatedTeam = await this.teamRepo.updateTeam(teamId, updateData, userId);
    
    // Log audit event
    await this.logTeamActivity(auditData);
    
    // Clear cache
    this.clearTeamCache(teamId);
    
    return updatedTeam;
  }

  /**
   * Transfer team ownership
   * @param teamId - Team ID
   * @param currentOwnerId - Current owner user ID
   * @param newOwnerId - New owner user ID
   * @returns Transfer result
   */
  public async transferOwnership(
    teamId: string, 
    currentOwnerId: string, 
    newOwnerId: string
  ): Promise<{ success: boolean; newOwnerId: string }> {
    // Validate current owner
    const currentOwnerRole = await this.teamRepo.getUserRole(teamId, currentOwnerId);
    if (!currentOwnerRole || currentOwnerRole.role !== 'admin') {
      throw new Error('Only team admins can transfer ownership');
    }

    // Validate new owner is team member
    const newOwnerRole = await this.teamRepo.getUserRole(teamId, newOwnerId);
    if (!newOwnerRole) {
      throw new Error('New owner must be a team member');
    }

    // Perform transfer in transaction
    return await this.teamRepo.client.transaction(async (query) => {
      // Update new owner to admin
      await query(
        'UPDATE team_members SET role = $1, updated_at = NOW() WHERE team_id = $2 AND user_id = $3',
        ['admin', teamId, newOwnerId]
      );

      // Update team created_by
      await query(
        'UPDATE teams SET created_by = $1, updated_at = NOW() WHERE id = $2',
        [newOwnerId, teamId]
      );

      // Log the transfer
      await this.logTeamActivity({
        team_id: teamId,
        user_id: currentOwnerId,
        action: 'ownership_transferred',
        details: {
          from_user: currentOwnerId,
          to_user: newOwnerId,
          timestamp: new Date().toISOString()
        }
      });

      return { success: true, newOwnerId };
    });
  }

  /**
   * Archive team (soft delete)
   * @param teamId - Team ID
   * @param userId - User ID archiving team
   * @returns Archive result
   */
  public async archiveTeam(teamId: string, userId: string): Promise<Team> {
    // Validate permissions
    const canArchive = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
    if (!canArchive) {
      throw new Error('Insufficient permissions to archive team');
    }

    const archivedTeam = await this.teamRepo.updateTeam(teamId, {
      status: 'archived',
      updated_at: Date.now()
    } as any, userId);

    // Log the archive
    await this.logTeamActivity({
      team_id: teamId,
      user_id: userId,
      action: 'team_archived',
      details: { timestamp: new Date().toISOString() }
    });

    // Clear cache
    this.clearTeamCache(teamId);

    return archivedTeam;
  }

  /**
   * Restore archived team
   * @param teamId - Team ID
   * @param userId - User ID restoring team
   * @returns Restore result
   */
  public async restoreTeam(teamId: string, userId: string): Promise<Team> {
    // Validate permissions
    const canRestore = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
    if (!canRestore) {
      throw new Error('Insufficient permissions to restore team');
    }

    const restoredTeam = await this.teamRepo.updateTeam(teamId, {
      status: 'active',
      updated_at: Date.now()
    } as any, userId);

    // Log the restore
    await this.logTeamActivity({
      team_id: teamId,
      user_id: userId,
      action: 'team_restored',
      details: { timestamp: new Date().toISOString() }
    });

    // Clear cache
    this.clearTeamCache(teamId);

    return restoredTeam;
  }

  /**
   * Get team feature flags
   * @param teamId - Team ID
   * @returns Feature flags
   */
  public async getTeamFeatureFlags(teamId: string): Promise<Record<string, { enabled: boolean; config: Record<string, any> }>> {
    try {
      const flags = await this.teamRepo.client.query(
        'SELECT feature_name, is_enabled, config FROM team_feature_flags WHERE team_id = $1',
        [teamId]
      );

      const featureFlags: Record<string, { enabled: boolean; config: Record<string, any> }> = {};
      flags.rows.forEach((flag: any) => {
        featureFlags[flag.feature_name] = {
          enabled: flag.is_enabled,
          config: flag.config || {}
        };
      });

      // Add default flags if not set
      const defaultFlags = {
        'real_time_collaboration': { enabled: true, config: {} },
        'knowledge_base': { enabled: true, config: {} },
        'ai_provider_sharing': { enabled: true, config: {} },
        'session_sharing': { enabled: true, config: {} },
        'advanced_analytics': { enabled: false, config: {} }
      };

      return { ...defaultFlags, ...featureFlags };
    } catch (error: any) {
      console.error('Failed to get team feature flags:', error);
      return {};
    }
  }

  /**
   * Update team feature flag
   * @param teamId - Team ID
   * @param featureName - Feature name
   * @param enabled - Whether feature is enabled
   * @param config - Feature configuration
   * @param userId - User ID making change
   * @returns Update result
   */
  public async updateFeatureFlag(
    teamId: string, 
    featureName: string, 
    enabled: boolean, 
    config: Record<string, any> = {}, 
    userId: string
  ): Promise<{ success: boolean; feature: string; enabled: boolean; config: Record<string, any> }> {
    // Validate permissions
    const canUpdate = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
    if (!canUpdate) {
      throw new Error('Insufficient permissions to update feature flags');
    }

    await this.teamRepo.client.query(`
      INSERT INTO team_feature_flags (team_id, feature_name, is_enabled, config, updated_by, updated_at)
      VALUES ($1, $2, $3, $4, $5, NOW())
      ON CONFLICT (team_id, feature_name)
      DO UPDATE SET
        is_enabled = EXCLUDED.is_enabled,
        config = EXCLUDED.config,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()
    `, [teamId, featureName, enabled, JSON.stringify(config), userId]);

    // Log the change
    await this.logTeamActivity({
      team_id: teamId,
      user_id: userId,
      action: 'feature_flag_updated',
      details: {
        feature: featureName,
        enabled,
        config,
        timestamp: new Date().toISOString()
      }
    });

    return { success: true, feature: featureName, enabled, config };
  }

  /**
   * Get user permissions for a team
   * @param userId - User ID
   * @param teamId - Team ID
   * @returns User permissions
   */
  public async getUserPermissions(userId: string, teamId: string): Promise<TeamPermissions> {
    const userRole = await this.teamRepo.getUserRole(teamId, userId);
    
    if (!userRole) {
      // Return default permissions for non-members
      return {
        canManageTeam: false,
        canInviteMembers: false,
        canRemoveMembers: false,
        canChangeRoles: false,
        canDeleteTeam: false,
        canCreateSessions: false,
        canViewAllSessions: false,
        canShareSessions: false,
        canDeleteSessions: false,
        canExportSessions: false,
        canCreateNotes: false,
        canEditAllNotes: false,
        canDeleteAllNotes: false,
        canManageSummaries: false,
        canViewAnalytics: false,
        canExportAnalytics: false,
        canViewActivityLogs: false,
        canManageIntegrations: false,
        canConfigureIntegrations: false,
        canManageSettings: false,
        canManageBilling: false,
        canManageFeatureFlags: false,
        customPermissions: {}
      };
    }

    const isAdmin = userRole.role === 'admin' || userRole.role === 'owner';
    const isMember = userRole.role === 'member';
    const isViewer = userRole.role === 'viewer';

    return {
      // Team management
      canManageTeam: isAdmin,
      canInviteMembers: isAdmin,
      canRemoveMembers: isAdmin,
      canChangeRoles: isAdmin,
      canDeleteTeam: userRole.role === 'owner',
      
      // Session management
      canCreateSessions: isAdmin || isMember,
      canViewAllSessions: isAdmin,
      canShareSessions: isAdmin || isMember,
      canDeleteSessions: isAdmin,
      canExportSessions: isAdmin || isMember,
      
      // Content management
      canCreateNotes: isAdmin || isMember,
      canEditAllNotes: isAdmin,
      canDeleteAllNotes: isAdmin,
      canManageSummaries: isAdmin || isMember,
      
      // Analytics and reporting
      canViewAnalytics: isAdmin,
      canExportAnalytics: isAdmin,
      canViewActivityLogs: isAdmin,
      
      // Integration management
      canManageIntegrations: isAdmin,
      canConfigureIntegrations: isAdmin,
      
      // Settings and billing
      canManageSettings: isAdmin,
      canManageBilling: userRole.role === 'owner',
      canManageFeatureFlags: isAdmin,
      
      // Custom permissions
      customPermissions: {}
    };
  }

  // ========== UTILITY METHODS ==========

  /**
   * Log team activity for audit trail
   * @param activityData - Activity data
   * @private
   */
  private async logTeamActivity(activityData: ActivityData): Promise<void> {
    try {
      await this.teamRepo.client.query(`
        INSERT INTO team_activity_logs (id, team_id, user_id, action, details, created_at)
        VALUES ($1, $2, $3, $4, $5, NOW())
      `, [
        randomUUID(),
        activityData.team_id,
        activityData.user_id,
        activityData.action,
        JSON.stringify(activityData.details)
      ]);
    } catch (error: any) {
      console.error('Failed to log team activity:', error);
    }
  }

  /**
   * Clear team cache
   * @param teamId - Team ID
   * @private
   */
  private clearTeamCache(teamId: string): void {
    const keysToDelete: string[] = [];
    for (const key of this.cache.keys()) {
      if (key.startsWith(`team:${teamId}`)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => this.cache.delete(key));
  }

  /**
   * Get relative time string
   * @param date - Date to compare
   * @returns Relative time string
   * @private
   */
  private getTimeAgo(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'just now';
    if (diffMins === 1) return '1 minute ago';
    if (diffMins < 60) return `${diffMins} minutes ago`;
    if (diffHours === 1) return '1 hour ago';
    if (diffHours < 24) return `${diffHours} hours ago`;
    if (diffDays === 1) return '1 day ago';
    if (diffDays < 7) return `${diffDays} days ago`;
    
    return date.toLocaleDateString();
  }

  /**
   * Send invitation email
   * @param invitation - Invitation record
   * @private
   */
  private async sendInvitationEmail(invitation: TeamInvitation): Promise<void> {
    if (!this.emailService) return;

    const team = await this.teamRepo.findById(invitation.teamId);
    const inviter = await this.userService?.findById(invitation.invitedBy);

    const inviteUrl = `${process.env.APP_URL}/invite/accept?token=${invitation.id}`;

    await this.emailService.send({
      to: invitation.email,
      subject: `Invitation to join ${team?.name} on Glass`,
      template: 'team-invitation',
      data: {
        teamName: team?.name,
        inviterName: inviter?.display_name || 'Someone',
        role: invitation.role,
        inviteUrl,
        expiresAt: invitation.expiresAt
      }
    });
  }

  /**
   * Clean up expired invitations
   * @returns Number of cleaned up invitations
   */
  public async cleanupExpiredInvitations(): Promise<number> {
    const result = await this.teamRepo.client.query(
      'DELETE FROM team_invitations WHERE expires_at < NOW() AND accepted_at IS NULL'
    );

    console.log(`Cleaned up ${result.rowCount} expired invitations`);
    return result.rowCount || 0;
  }
}

// Export singleton instance
const teamService = new TeamService();
export default teamService;