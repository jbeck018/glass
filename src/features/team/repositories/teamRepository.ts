/**
 * Team Repository - Supabase Implementation
 * Handles team creation, management, and member operations
 */

import BaseSupabaseRepository from '../../common/repositories/supabase/baseRepository';
import { Team, TeamMember, TeamStats, TeamPermission } from '@mindstream/types';

interface ClientResult {
    rows: any[];
}

interface DatabaseClient {
    query(sql: string, params?: any[]): Promise<ClientResult>;
    insert(table: string, data: any): Promise<any>;
}

interface TeamData {
    name: string;
    billing_plan?: string;
    settings?: Record<string, any>;
}

interface MemberData {
    team_id: string;
    user_id: string;
    role: string;
    permissions: string;
    invited_by: string | null;
    joined_at: string;
    status: string;
}

interface SearchOptions {
    limit?: number;
    offset?: number;
}

class TeamRepository extends BaseSupabaseRepository {
    public teamScoped: boolean;

    constructor() {
        super('teams', [], {
            autoTimestamps: true,
            softDeletes: false,
            userContext: false, // Teams are not user-scoped
            auditLog: true
        });
        this.teamScoped = false; // Teams are not team-scoped (root entities)
    }

    /**
     * Get database client for backward compatibility
     */
    get client(): DatabaseClient {
        return {
            query: async (sql: string, params?: any[]): Promise<ClientResult> => {
                // Simple wrapper to maintain compatibility with existing code
                try {
                    return await this.rawQuery(sql, params);
                } catch (error) {
                    console.error('Query failed:', error);
                    return { rows: [] };
                }
            },
            insert: async (table: string, data: any): Promise<any> => {
                try {
                    if (table === 'team_members') {
                        return await this.addTeamMemberDirect(data);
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
    async addTeamMemberDirect(memberData: MemberData): Promise<any> {
        try {
            const { data, error } = await this.getClient()
                .from('team_members')
                .insert(memberData)
                .select()
                .single();
            
            if (error) throw error;
            return data;
        } catch (error) {
            console.error('Failed to add team member:', error);
            throw error;
        }
    }

    /**
     * Create a new team
     * @param teamData - Team data
     * @param creatorUserId - User ID of team creator
     * @returns Created team
     */
    async createTeam(teamData: TeamData, creatorUserId: string): Promise<Team> {
        const team = await this.create({
            name: teamData.name,
            slug: await this.generateUniqueSlug(teamData.name),
            created_by: creatorUserId,
            billing_plan: teamData.billing_plan || 'starter',
            settings: teamData.settings || {
                session_sharing_default: 'private',
                ai_provider_sharing: true,
                knowledge_base_enabled: true,
                real_time_collaboration: true,
                data_retention_days: 365
            }
        });

        // Automatically add creator as team admin
        await this.addTeamMember(team.id, creatorUserId, 'admin', creatorUserId);

        return team;
    }

    /**
     * Generate unique slug for team
     * @param name - Team name
     * @returns Unique slug
     */
    async generateUniqueSlug(name: string): Promise<string> {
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
    }

    /**
     * Check if slug exists
     * @param {string} slug - Team slug
     * @returns {Promise<boolean>} Slug existence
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
     * @param {string} slug - Team slug
     * @returns {Promise<Object|null>} Team or null
     */
    async findBySlug(slug: string): Promise<Team | null> {
        try {
            const results = await this.find({ slug });
            return results.length > 0 ? results[0] : null;
        } catch (error) {
            console.error('Failed to find team by slug:', error);
            return null;
        }
    }

    /**
     * Add member to team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} role - Member role (admin, member, viewer)
     * @param {string} invitedBy - User ID who invited
     * @returns {Promise<Object>} Team member record
     */
    async addTeamMember(teamId: string, userId: string, role: string = 'member', invitedBy: string | null = null): Promise<TeamMember> {
        const memberData = {
            team_id: teamId,
            user_id: userId,
            role: role,
            permissions: JSON.stringify(this.getDefaultPermissions(role)),
            invited_by: invitedBy,
            joined_at: new Date().toISOString(),
            status: 'active'
        };

        try {
            return await this.client.insert('team_members', memberData);
        } catch (error) {
            console.error('Failed to add team member:', error);
            throw error;
        }
    }

    /**
     * Get default permissions for role
     * @param {string} role - User role
     * @returns {Array} Permission array
     */
    getDefaultPermissions(role: string): TeamPermission[] {
        const permissions = {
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
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID to remove
     * @returns {Promise<boolean>} Success status
     */
    async removeMember(teamId: string, userId: string): Promise<boolean> {
        try {
            const { error } = await this.getClient()
                .from('team_members')
                .delete()
                .eq('team_id', teamId)
                .eq('user_id', userId);
            
            if (error) throw error;
            return true;
        } catch (error) {
            console.error('Failed to remove team member:', error);
            return false;
        }
    }

    /**
     * Update member role
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} newRole - New role
     * @returns {Promise<Object|null>} Updated member record
     */
    async updateMemberRole(teamId: string, userId: string, newRole: string): Promise<TeamMember | null> {
        try {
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
            return data;
        } catch (error) {
            console.error('Failed to update member role:', error);
            return null;
        }
    }

    /**
     * Get team members with user details
     * @param {string} teamId - Team ID
     * @returns {Promise<Array>} Team members with user info
     */
    async getTeamMembers(teamId: string): Promise<any[]> {
        const result = await this.client.query(`
            SELECT 
                tm.*,
                u.display_name,
                u.email,
                u.avatar_url,
                u.is_active as user_active,
                invited_by_user.display_name as invited_by_name
            FROM team_members tm
            JOIN users u ON tm.user_id = u.id
            LEFT JOIN users invited_by_user ON tm.invited_by = invited_by_user.id
            WHERE tm.team_id = $1
            ORDER BY tm.joined_at ASC
        `, [teamId]);

        return result.rows;
    }

    /**
     * Get user's teams
     * @param {string} userId - User ID
     * @returns {Promise<Array>} User's teams
     */
    async getUserTeams(userId: string): Promise<any[]> {
        const result = await this.client.query(`
            SELECT 
                t.*,
                tm.role,
                tm.permissions,
                tm.joined_at,
                tm.last_active,
                (SELECT COUNT(*) FROM team_members WHERE team_id = t.id) as member_count
            FROM teams t
            JOIN team_members tm ON t.id = tm.team_id
            WHERE tm.user_id = $1
            ORDER BY tm.last_active DESC, t.created_at DESC
        `, [userId]);

        return result.rows;
    }

    /**
     * Get user's role in team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<Object|null>} User role info
     */
    async getUserRole(teamId: string, userId: string): Promise<any | null> {
        try {
            const { data, error } = await this.getClient()
                .from('team_members')
                .select('role, permissions, joined_at, last_active')
                .eq('team_id', teamId)
                .eq('user_id', userId)
                .single();
            
            if (error && error.code !== 'PGRST116') throw error;
            return data;
        } catch (error) {
            console.error('Failed to get user role:', error);
            return null;
        }
    }

    /**
     * Check if user has permission
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} resource - Resource type
     * @param {string} action - Action type
     * @returns {Promise<boolean>} Permission status
     */
    async hasPermission(teamId: string, userId: string, resource: string, action: string): Promise<boolean> {
        try {
            const userRole = await this.getUserRole(teamId, userId);
            if (!userRole) return false;

            let permissions = userRole.permissions || [];
            if (typeof permissions === 'string') {
                permissions = JSON.parse(permissions);
            }
            
            const resourcePermission = permissions.find(p => p.resource === resource);
            return resourcePermission && resourcePermission.actions.includes(action);
        } catch (error) {
            console.error('Failed to check permission:', error);
            return false;
        }
    }

    /**
     * Update team settings
     * @param {string} teamId - Team ID
     * @param {Object} settings - New settings
     * @returns {Promise<Object|null>} Updated team
     */
    async updateTeamSettings(teamId: string, settings: Record<string, any>): Promise<Team | null> {
        try {
            return await this.update(teamId, { settings });
        } catch (error) {
            console.error('Failed to update team settings:', error);
            return null;
        }
    }

    /**
     * Update member last active timestamp
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<void>}
     */
    async updateMemberActivity(teamId: string, userId: string): Promise<void> {
        try {
            const { error } = await this.getClient()
                .from('team_members')
                .update({ last_active: new Date().toISOString() })
                .eq('team_id', teamId)
                .eq('user_id', userId);
            
            if (error) throw error;
        } catch (error) {
            console.error('Failed to update member activity:', error);
        }
    }

    /**
     * Find team by ID
     * @param {string} teamId - Team ID
     * @returns {Promise<Team|null>} Team or null if not found
     */
    async findById(teamId: string): Promise<Team | null> {
        try {
            return await this.findByField('id', teamId);
        } catch (error) {
            console.error('Failed to find team by ID:', error);
            return null;
        }
    }

    /**
     * Update team
     * @param {string} teamId - Team ID
     * @param {Object} updateData - Data to update
     * @param {string} userId - User performing the update
     * @returns {Promise<Team>} Updated team
     */
    async updateTeam(teamId: string, updateData: Partial<Team>, userId: string): Promise<Team> {
        try {
            const updatedTeam = await this.update(teamId, updateData);
            if (!updatedTeam) {
                throw new Error('Failed to update team');
            }
            return updatedTeam;
        } catch (error) {
            console.error('Failed to update team:', error);
            throw error;
        }
    }

    /**
     * Get team statistics
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Team statistics
     */
    async getTeamStats(teamId: string): Promise<TeamStats> {
        const stats = await this.client.query(`
            SELECT 
                (SELECT COUNT(*) FROM team_members WHERE team_id = $1) as member_count,
                (SELECT COUNT(*) FROM sessions WHERE team_id = $1) as session_count,
                (SELECT COUNT(*) FROM knowledge_entries WHERE team_id = $1) as knowledge_count,
                (SELECT COUNT(*) FROM ai_providers WHERE team_id = $1) as provider_count,
                (SELECT COUNT(*) FROM sessions WHERE team_id = $1 AND created_at >= NOW() - INTERVAL '7 days') as recent_sessions,
                (SELECT COUNT(DISTINCT created_by) FROM sessions WHERE team_id = $1 AND created_at >= NOW() - INTERVAL '30 days') as active_users
        `, [teamId]);

        return stats.rows[0] || {};
    }

    /**
     * Search teams (for admin/discovery features)
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @returns {Promise<Array>} Search results
     */
    async searchTeams(query: string, options: SearchOptions = {}): Promise<any[]> {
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

        return result.rows;
    }

    /**
     * Delete team and all related data
     * @param {string} teamId - Team ID
     * @returns {Promise<boolean>} Success status
     */
    async deleteTeam(teamId: string): Promise<boolean> {
        try {
            return await this.delete(teamId);
        } catch (error) {
            console.error('Failed to delete team:', error);
            return false;
        }
    }
}

export default TeamRepository;