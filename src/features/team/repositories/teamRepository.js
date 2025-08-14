/**
 * Team Repository - TrailBase Implementation
 * Handles team creation, management, and member operations
 */

const TrailBaseRepository = require('../../common/repositories/trailbase/baseRepository');

class TeamRepository extends TrailBaseRepository {
    constructor(trailbaseClient) {
        super('teams', trailbaseClient);
        this.teamScoped = false; // Teams are not team-scoped (root entities)
    }

    /**
     * Create a new team
     * @param {Object} teamData - Team data
     * @param {string} creatorUserId - User ID of team creator
     * @returns {Promise<Object>} Created team
     */
    async createTeam(teamData, creatorUserId) {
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
     * @param {string} name - Team name
     * @returns {Promise<string>} Unique slug
     */
    async generateUniqueSlug(name) {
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
    async slugExists(slug) {
        const result = await this.client.query(
            'SELECT id FROM teams WHERE slug = $1 LIMIT 1',
            [slug]
        );
        return result.rows.length > 0;
    }

    /**
     * Find team by slug
     * @param {string} slug - Team slug
     * @returns {Promise<Object|null>} Team or null
     */
    async findBySlug(slug) {
        const result = await this.client.query(
            'SELECT * FROM teams WHERE slug = $1 LIMIT 1',
            [slug]
        );
        return result.rows[0] || null;
    }

    /**
     * Add member to team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} role - Member role (admin, member, viewer)
     * @param {string} invitedBy - User ID who invited
     * @returns {Promise<Object>} Team member record
     */
    async addTeamMember(teamId, userId, role = 'member', invitedBy = null) {
        const memberData = {
            team_id: teamId,
            user_id: userId,
            role: role,
            permissions: this.getDefaultPermissions(role),
            invited_by: invitedBy
        };

        return await this.client.insert('team_members', memberData);
    }

    /**
     * Get default permissions for role
     * @param {string} role - User role
     * @returns {Array} Permission array
     */
    getDefaultPermissions(role) {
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
    async removeMember(teamId, userId) {
        const result = await this.client.query(
            'DELETE FROM team_members WHERE team_id = $1 AND user_id = $2',
            [teamId, userId]
        );
        return result.rowCount > 0;
    }

    /**
     * Update member role
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} newRole - New role
     * @returns {Promise<Object|null>} Updated member record
     */
    async updateMemberRole(teamId, userId, newRole) {
        const permissions = this.getDefaultPermissions(newRole);
        
        const result = await this.client.query(
            `UPDATE team_members 
             SET role = $3, permissions = $4, updated_at = NOW()
             WHERE team_id = $1 AND user_id = $2
             RETURNING *`,
            [teamId, userId, newRole, JSON.stringify(permissions)]
        );

        return result.rows[0] || null;
    }

    /**
     * Get team members with user details
     * @param {string} teamId - Team ID
     * @returns {Promise<Array>} Team members with user info
     */
    async getTeamMembers(teamId) {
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
    async getUserTeams(userId) {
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
    async getUserRole(teamId, userId) {
        const result = await this.client.query(`
            SELECT role, permissions, joined_at, last_active
            FROM team_members
            WHERE team_id = $1 AND user_id = $2
        `, [teamId, userId]);

        return result.rows[0] || null;
    }

    /**
     * Check if user has permission
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} resource - Resource type
     * @param {string} action - Action type
     * @returns {Promise<boolean>} Permission status
     */
    async hasPermission(teamId, userId, resource, action) {
        const userRole = await this.getUserRole(teamId, userId);
        if (!userRole) return false;

        const permissions = userRole.permissions || [];
        const resourcePermission = permissions.find(p => p.resource === resource);
        
        return resourcePermission && resourcePermission.actions.includes(action);
    }

    /**
     * Update team settings
     * @param {string} teamId - Team ID
     * @param {Object} settings - New settings
     * @returns {Promise<Object|null>} Updated team
     */
    async updateTeamSettings(teamId, settings) {
        const result = await this.client.query(
            'UPDATE teams SET settings = $2, updated_at = NOW() WHERE id = $1 RETURNING *',
            [teamId, JSON.stringify(settings)]
        );

        return result.rows[0] || null;
    }

    /**
     * Update member last active timestamp
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<void>}
     */
    async updateMemberActivity(teamId, userId) {
        await this.client.query(
            'UPDATE team_members SET last_active = NOW() WHERE team_id = $1 AND user_id = $2',
            [teamId, userId]
        );
    }

    /**
     * Get team statistics
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Team statistics
     */
    async getTeamStats(teamId) {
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
    async searchTeams(query, options = {}) {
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
    async deleteTeam(teamId) {
        // This will cascade delete all team-related data due to foreign key constraints
        const result = await this.client.query(
            'DELETE FROM teams WHERE id = $1',
            [teamId]
        );

        return result.rowCount > 0;
    }
}

module.exports = TeamRepository;