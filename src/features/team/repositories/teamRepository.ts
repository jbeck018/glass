import type {
  BaseRepository,
  TeamContextRepository,
  QueryOptions,
  PaginatedResult
} from '@mindstream/types';
import {
  createRepositoryError,
  createNotFoundError,
  createValidationError,
  createPermissionError,
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';
import type {
  Team,
  NewTeam,
  TeamUpdate,
  TeamMember,
  NewTeamMember,
  TeamMemberUpdate,
  TeamRole
} from '@mindstream/types';

import BaseSupabaseRepository from '../../common/repositories/supabase/baseRepository';

/**
 * Team member data for adding members
 */
interface TeamMemberData {
  team_id: string;
  user_id: string;
  role: TeamRole;
  permissions?: string;
  invited_by?: string | null;
  joined_at?: string;
  status?: string;
}

/**
 * Permission definition structure
 */
interface Permission {
  resource: string;
  actions: string[];
}

/**
 * Team creation data with creator
 */
interface TeamCreationData {
  name: string;
  slug?: string;
  description?: string;
  billing_plan?: string;
  settings?: Record<string, unknown>;
}

/**
 * User role information
 */
interface UserRoleInfo {
  role: TeamRole;
  permissions: Permission[] | string;
  joined_at: string;
  last_active: string | null;
}

/**
 * Team statistics
 */
interface TeamStats {
  member_count: number;
  session_count: number;
  knowledge_count: number;
  provider_count: number;
  recent_sessions: number;
  active_users: number;
}

/**
 * Team member with user details
 */
interface TeamMemberWithUser extends TeamMember {
  display_name: string;
  email: string;
  avatar_url?: string;
  user_active: boolean;
  invited_by_name?: string;
}

/**
 * User team information
 */
interface UserTeamInfo extends Team {
  role: TeamRole;
  permissions: Permission[] | string;
  joined_at: string;
  last_active: string | null;
  member_count: number;
}

/**
 * Search options for team search
 */
interface SearchOptions {
  limit?: number;
  offset?: number;
}

/**
 * Team Repository - Supabase Implementation with TypeScript
 * Handles team creation, management, and member operations
 */
class TeamRepository extends BaseSupabaseRepository<'teams', Team, NewTeam, TeamUpdate> {
  constructor() {
    super('teams', [], {
      autoTimestamps: true,
      softDeletes: false,
      userContext: false, // Teams are not user-scoped
      auditLog: true
    });
  }

  /**
   * Get database client for backward compatibility
   */
  get client() {
    return {
      query: async (sql: string, params: unknown[]) => {
        // Simple wrapper to maintain compatibility with existing code
        try {
          const result = await this.rawQuery<{ rows: unknown[] }>(sql, params);
          return result;
        } catch (error) {
          console.error('Query failed:', error);
          return { rows: [] };
        }
      },
      insert: async (table: string, data: unknown) => {
        try {
          if (table === 'team_members') {
            return await this.addTeamMemberDirect(data as TeamMemberData);
          }
          // For other tables, use a generic approach
          const { data: result, error } = await this.getClient()
            .from(table)
            .insert(data)
            .select()
            .single();
          
          if (error) throw error;
          return result;
        } catch (error) {
          console.error(`Insert into ${table} failed:`, error);
          throw error;
        }
      }
    };
  }

  /**
   * Direct team member addition for backward compatibility
   */
  async addTeamMemberDirect(memberData: TeamMemberData): Promise<TeamMember> {
    return withErrorHandling(async () => {
      const { data, error } = await this.getClient()
        .from('team_members')
        .insert(memberData)
        .select()
        .single();
      
      if (error) throw error;
      if (!data) throw createValidationError('Failed to add team member');
      
      return data as TeamMember;
    }, 'TeamRepository.addTeamMemberDirect');
  }

  /**
   * Create a new team with automatic admin membership for creator
   */
  async createTeam(teamData: TeamCreationData, creatorUserId: string): Promise<Team> {
    return withErrorHandling(async () => {
      const team = await this.create({
        name: teamData.name,
        slug: teamData.slug || await this.generateUniqueSlug(teamData.name),
        description: teamData.description || null,
        owner_id: creatorUserId,
        settings: JSON.stringify(teamData.settings || {
          session_sharing_default: 'private',
          ai_provider_sharing: true,
          knowledge_base_enabled: true,
          real_time_collaboration: true,
          data_retention_days: 365
        }),
        created_at: Date.now(),
        updated_at: Date.now(),
        status: 'active'
      });

      // Automatically add creator as team admin
      await this.addTeamMember(team.id, creatorUserId, 'admin', creatorUserId);

      return team;
    }, 'TeamRepository.createTeam');
  }

  /**
   * Generate unique slug for team
   */
  async generateUniqueSlug(name: string): Promise<string> {
    return withErrorHandling(async () => {
      let baseSlug = name.toLowerCase()
        .replace(/[^a-z0-9]/g, '-')
        .replace(/-+/g, '-')
        .replace(/^-|-$/g, '');

      let slug = baseSlug;
      let counter = 1;

      while (await this.slugExists(slug)) {
        slug = `${baseSlug}-${counter}`;
        counter++;
      }

      return slug;
    }, 'TeamRepository.generateUniqueSlug');
  }

  /**
   * Check if slug exists
   */
  async slugExists(slug: string): Promise<boolean> {
    try {
      const count = await this.count({ slug });
      return count > 0;
    } catch (error) {
      console.error('Failed to check slug existence:', error);
      return false;
    }
  }

  /**
   * Find team by slug
   */
  async findBySlug(slug: string): Promise<Team | null> {
    return withErrorHandling(async () => {
      const results = await this.find({ slug });
      return results.length > 0 ? results[0] : null;
    }, 'TeamRepository.findBySlug');
  }

  /**
   * Add member to team
   */
  async addTeamMember(
    teamId: string,
    userId: string,
    role: TeamRole = 'member',
    invitedBy: string | null = null
  ): Promise<TeamMember> {
    return withErrorHandling(async () => {
      const memberData: TeamMemberData = {
        team_id: teamId,
        user_id: userId,
        role: role,
        permissions: JSON.stringify(this.getDefaultPermissions(role)),
        invited_by: invitedBy,
        joined_at: new Date().toISOString(),
        status: 'active'
      };

      return await this.client.insert('team_members', memberData) as TeamMember;
    }, 'TeamRepository.addTeamMember');
  }

  /**
   * Get default permissions for role
   */
  getDefaultPermissions(role: TeamRole): Permission[] {
    const permissions: Record<TeamRole, Permission[]> = {
      owner: [
        { resource: 'sessions', actions: ['read', 'write', 'delete', 'share', 'admin'] },
        { resource: 'knowledge', actions: ['read', 'write', 'delete', 'share', 'admin'] },
        { resource: 'providers', actions: ['read', 'write', 'delete', 'share', 'admin'] },
        { resource: 'team', actions: ['read', 'write', 'delete', 'admin'] },
        { resource: 'billing', actions: ['read', 'write', 'admin'] }
      ],
      admin: [
        { resource: 'sessions', actions: ['read', 'write', 'delete', 'share', 'admin'] },
        { resource: 'knowledge', actions: ['read', 'write', 'delete', 'share', 'admin'] },
        { resource: 'providers', actions: ['read', 'write', 'delete', 'share', 'admin'] },
        { resource: 'team', actions: ['read', 'write', 'delete', 'admin'] },
        { resource: 'billing', actions: ['read', 'write', 'admin'] }
      ],
      member: [
        { resource: 'sessions', actions: ['read', 'write', 'share'] },
        { resource: 'knowledge', actions: ['read', 'write', 'share'] },
        { resource: 'providers', actions: ['read', 'write'] },
        { resource: 'team', actions: ['read'] }
      ],
      viewer: [
        { resource: 'sessions', actions: ['read'] },
        { resource: 'knowledge', actions: ['read'] },
        { resource: 'providers', actions: ['read'] },
        { resource: 'team', actions: ['read'] }
      ]
    };

    return permissions[role] || permissions.viewer;
  }

  /**
   * Remove member from team
   */
  async removeMember(teamId: string, userId: string): Promise<boolean> {
    return withErrorHandling(async () => {
      const { error } = await this.getClient()
        .from('team_members')
        .delete()
        .eq('team_id', teamId)
        .eq('user_id', userId);
      
      if (error) throw error;
      return true;
    }, 'TeamRepository.removeMember');
  }

  /**
   * Update member role
   */
  async updateMemberRole(teamId: string, userId: string, newRole: TeamRole): Promise<TeamMember | null> {
    return withErrorHandling(async () => {
      const permissions = this.getDefaultPermissions(newRole);
      const { data, error } = await this.getClient()
        .from('team_members')
        .update({
          role: newRole,
          permissions: JSON.stringify(permissions),
          updated_at: new Date().toISOString()
        })
        .eq('team_id', teamId)
        .eq('user_id', userId)
        .select()
        .single();
      
      if (error) throw error;
      return data as TeamMember | null;
    }, 'TeamRepository.updateMemberRole');
  }

  /**
   * Get team members with user details
   */
  async getTeamMembers(teamId: string): Promise<TeamMemberWithUser[]> {
    return withErrorHandling(async () => {
      const result = await this.client.query(`
        SELECT 
          tm.*,
          u.display_name,
          u.email,
          u.avatar_url,
          u.status as user_active,
          invited_by_user.display_name as invited_by_name
        FROM team_members tm
        JOIN users u ON tm.user_id = u.uid
        LEFT JOIN users invited_by_user ON tm.invited_by = invited_by_user.uid
        WHERE tm.team_id = $1
        ORDER BY tm.joined_at ASC
      `, [teamId]);

      return result.rows as TeamMemberWithUser[];
    }, 'TeamRepository.getTeamMembers');
  }

  /**
   * Get user's teams
   */
  async getUserTeams(userId: string): Promise<UserTeamInfo[]> {
    return withErrorHandling(async () => {
      const result = await this.client.query(`
        SELECT 
          t.*,
          tm.role,
          tm.permissions,
          tm.joined_at,
          tm.last_active_at,
          (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as member_count
        FROM teams t
        JOIN team_members tm ON t.id = tm.team_id
        WHERE tm.user_id = $1
        ORDER BY tm.last_active_at DESC, t.created_at DESC
      `, [userId]);

      return result.rows as UserTeamInfo[];
    }, 'TeamRepository.getUserTeams');
  }

  /**
   * Get user's role in team
   */
  async getUserRole(teamId: string, userId: string): Promise<UserRoleInfo | null> {
    return withErrorHandling(async () => {
      const { data, error } = await this.getClient()
        .from('team_members')
        .select('role, permissions, joined_at, last_active_at')
        .eq('team_id', teamId)
        .eq('user_id', userId)
        .single();
      
      if (error && error.code !== 'PGRST116') throw error;
      return data as UserRoleInfo | null;
    }, 'TeamRepository.getUserRole');
  }

  /**
   * Check if user has permission
   */
  async hasPermission(teamId: string, userId: string, resource: string, action: string): Promise<boolean> {
    return withErrorHandling(async () => {
      const userRole = await this.getUserRole(teamId, userId);
      if (!userRole) return false;

      let permissions: Permission[] = [];
      if (typeof userRole.permissions === 'string') {
        permissions = JSON.parse(userRole.permissions);
      } else {
        permissions = userRole.permissions as Permission[];
      }
      
      const resourcePermission = permissions.find(p => p.resource === resource);
      return resourcePermission ? resourcePermission.actions.includes(action) : false;
    }, 'TeamRepository.hasPermission');
  }

  /**
   * Update team settings
   */
  async updateTeamSettings(teamId: string, settings: Record<string, unknown>): Promise<Team | null> {
    return withErrorHandling(async () => {
      return await this.update(teamId, { 
        settings: JSON.stringify(settings),
        updated_at: Date.now()
      } as TeamUpdate);
    }, 'TeamRepository.updateTeamSettings');
  }

  /**
   * Update member last active timestamp
   */
  async updateMemberActivity(teamId: string, userId: string): Promise<void> {
    return withErrorHandling(async () => {
      const { error } = await this.getClient()
        .from('team_members')
        .update({ last_active_at: Date.now() })
        .eq('team_id', teamId)
        .eq('user_id', userId);
      
      if (error) throw error;
    }, 'TeamRepository.updateMemberActivity');
  }

  /**
   * Get team statistics
   */
  async getTeamStats(teamId: string): Promise<TeamStats> {
    return withErrorHandling(async () => {
      const stats = await this.client.query(`
        SELECT 
          (SELECT COUNT(*) FROM team_members WHERE team_id = $1) as member_count,
          (SELECT COUNT(*) FROM sessions WHERE team_id = $1) as session_count,
          (SELECT COUNT(*) FROM knowledge_entries WHERE team_id = $1) as knowledge_count,
          (SELECT COUNT(*) FROM ai_providers WHERE team_id = $1) as provider_count,
          (SELECT COUNT(*) FROM sessions WHERE team_id = $1 AND created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '7 days')) as recent_sessions,
          (SELECT COUNT(DISTINCT uid) FROM sessions WHERE team_id = $1 AND created_at >= EXTRACT(EPOCH FROM NOW() - INTERVAL '30 days')) as active_users
      `, [teamId]);

      return (stats.rows[0] || {
        member_count: 0,
        session_count: 0,
        knowledge_count: 0,
        provider_count: 0,
        recent_sessions: 0,
        active_users: 0
      }) as TeamStats;
    }, 'TeamRepository.getTeamStats');
  }

  /**
   * Search teams (for admin/discovery features)
   */
  async searchTeams(query: string, options: SearchOptions = {}): Promise<Team[]> {
    return withErrorHandling(async () => {
      const { limit = 10, offset = 0 } = options;

      const result = await this.client.query(`
        SELECT 
          t.*,
          (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as member_count
        FROM teams t
        WHERE t.name ILIKE $1 OR t.slug ILIKE $1
        ORDER BY t.created_at DESC
        LIMIT $2 OFFSET $3
      `, [`%${query}%`, limit, offset]);

      return result.rows as Team[];
    }, 'TeamRepository.searchTeams');
  }

  /**
   * Delete team and all related data
   */
  async deleteTeam(teamId: string): Promise<boolean> {
    return withErrorHandling(async () => {
      return await this.delete(teamId);
    }, 'TeamRepository.deleteTeam');
  }
}

export default TeamRepository;
export type {
  TeamMemberData,
  Permission,
  TeamCreationData,
  UserRoleInfo,
  TeamStats,
  TeamMemberWithUser,
  UserTeamInfo,
  SearchOptions
};