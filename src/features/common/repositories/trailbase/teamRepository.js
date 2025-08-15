/**
 * Team Repository
 * Handles team-related database operations with TrailBase
 */

const TrailBaseRepository = require('./baseRepository');

class TeamRepository extends TrailBaseRepository {
    constructor(trailbaseClient = null) {
        super('teams', trailbaseClient);
        this.teamScoped = false; // Teams themselves are not team-scoped
    }

    /**
     * Create a new team
     * @param {Object} teamData - Team data
     * @param {string} ownerId - Owner user ID
     * @returns {Promise<Object>} Created team
     */
    async createTeam(teamData, ownerId) {
        const team = await this.create({
            ...teamData,
            owner_id: ownerId,
            status: 'active'
        }, null, ownerId);

        // Add owner as team member with admin role
        if (team) {
            await this.addTeamMember(team.id, ownerId, 'admin', ownerId);
        }

        return team;
    }

    /**
     * Find teams owned by user
     * @param {string} userId - User ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Teams array
     */
    async findByOwner(userId, options = {}) {
        return await this.find({
            where: { owner_id: userId, status: 'active' },
            orderBy: 'created_at DESC',
            ...options
        });
    }

    /**
     * Find teams where user is a member
     * @param {string} userId - User ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Teams array
     */
    async findByMember(userId, options = {}) {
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
        return result.rows || [];
    }

    /**
     * Get team with member count
     * @param {string} teamId - Team ID
     * @returns {Promise<Object|null>} Team with stats
     */
    async getTeamWithStats(teamId) {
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
        return result.rows[0] || null;
    }

    /**
     * Add team member
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID to add
     * @param {string} role - Member role
     * @param {string} invitedBy - User ID who invited
     * @param {Object} permissions - Member permissions
     * @returns {Promise<Object>} Team member record
     */
    async addTeamMember(teamId, userId, role = 'member', invitedBy = null, permissions = null) {
        await this.ensureConnection();

        const memberData = {
            id: require('crypto').randomUUID(),
            team_id: teamId,
            user_id: userId,
            role,
            permissions: permissions ? JSON.stringify(permissions) : null,
            invited_by: invitedBy,
            joined_at: Math.floor(Date.now() / 1000),
            status: 'active'
        };

        return await this.client.insert('team_members', memberData);
    }

    /**
     * Remove team member
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID to remove
     * @returns {Promise<boolean>} Success status
     */
    async removeTeamMember(teamId, userId) {
        await this.ensureConnection();

        const query = `
            DELETE FROM team_members 
            WHERE team_id = $1 AND user_id = $2
        `;

        await this.client.query(query, [teamId, userId]);
        return true;
    }

    /**
     * Update team member role
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} role - New role
     * @param {Object} permissions - New permissions
     * @returns {Promise<Object|null>} Updated member record
     */
    async updateTeamMemberRole(teamId, userId, role, permissions = null) {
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

        return result.rows[0] || null;
    }

    /**
     * Get team members
     * @param {string} teamId - Team ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Team members array
     */
    async getTeamMembers(teamId, options = {}) {
        await this.ensureConnection();

        const { includeUser = false, role, status = 'active' } = options;

        let query = `
            SELECT tm.*
            ${includeUser ? ', u.display_name, u.email, u.last_active_at as user_last_active' : ''}
            FROM team_members tm
            ${includeUser ? 'INNER JOIN users u ON tm.user_id = u.uid' : ''}
            WHERE tm.team_id = $1 AND tm.status = $2
        `;

        const params = [teamId, status];

        if (role) {
            query += ` AND tm.role = $${params.length + 1}`;
            params.push(role);
        }

        query += ' ORDER BY tm.joined_at ASC';

        if (options.limit) {
            query += ` LIMIT ${options.limit}`;
        }

        const result = await this.client.query(query, params);
        return result.rows || [];
    }

    /**
     * Check if user is team member
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<Object|null>} Member record or null
     */
    async getTeamMember(teamId, userId) {
        await this.ensureConnection();

        const query = `
            SELECT * FROM team_members 
            WHERE team_id = $1 AND user_id = $2 AND status = 'active'
        `;

        const result = await this.client.query(query, [teamId, userId]);
        return result.rows[0] || null;
    }

    /**
     * Check user permissions in team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} permission - Permission to check
     * @returns {Promise<boolean>} Permission status
     */
    async hasPermission(teamId, userId, permission) {
        const member = await this.getTeamMember(teamId, userId);
        
        if (!member) {
            return false;
        }

        // Owner and admin have all permissions
        if (member.role === 'admin') {
            return true;
        }

        // Check specific permissions
        if (member.permissions) {
            try {
                const permissions = JSON.parse(member.permissions);
                return permissions[permission] === true;
            } catch (error) {
                console.error('Error parsing member permissions:', error);
            }
        }

        // Default permissions by role
        const defaultPermissions = {
            member: ['read_sessions', 'create_sessions'],
            moderator: ['read_sessions', 'create_sessions', 'edit_sessions', 'delete_own_sessions'],
            admin: '*' // All permissions
        };

        return defaultPermissions[member.role]?.includes(permission) || false;
    }

    /**
     * Get team statistics
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Team statistics
     */
    async getTeamStats(teamId) {
        await this.ensureConnection();

        const queries = {
            memberStats: `
                SELECT 
                    COUNT(*) as total_members,
                    COUNT(CASE WHEN status = 'active' THEN 1 END) as active_members,
                    COUNT(CASE WHEN role = 'admin' THEN 1 END) as admin_count,
                    COUNT(CASE WHEN role = 'moderator' THEN 1 END) as moderator_count,
                    COUNT(CASE WHEN role = 'member' THEN 1 END) as member_count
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

        return {
            members: memberStats.rows[0],
            sessions: activityStats.rows[0],
            recent_activities: parseInt(recentActivity.rows[0].recent_activities)
        };
    }

    /**
     * Search teams
     * @param {string} query - Search query
     * @param {string} userId - User ID for access control
     * @param {Object} options - Search options
     * @returns {Promise<Array>} Search results
     */
    async searchTeams(query, userId, options = {}) {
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
            )
            ORDER BY t.created_at DESC
            ${options.limit ? `LIMIT ${options.limit}` : ''}
        `;

        const searchTerm = `%${query}%`;
        const result = await this.client.query(searchQuery, [searchTerm, userId]);
        return result.rows || [];
    }

    /**
     * Delete team (soft delete)
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID performing deletion
     * @returns {Promise<boolean>} Success status
     */
    async deleteTeam(teamId, userId) {
        // Verify user is team owner
        const team = await this.findById(teamId);
        if (!team || team.owner_id !== userId) {
            throw new Error('Only team owner can delete team');
        }

        // Soft delete team
        await this.update(teamId, {
            status: 'deleted',
            deleted_at: Math.floor(Date.now() / 1000),
            deleted_by: userId
        });

        // Deactivate all team members
        await this.client.query(`
            UPDATE team_members 
            SET status = 'inactive', updated_at = $2
            WHERE team_id = $1
        `, [teamId, Math.floor(Date.now() / 1000)]);

        return true;
    }
}

module.exports = TeamRepository;