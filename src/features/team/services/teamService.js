/**
 * Team Service
 * Business logic for team management, invitations, and collaboration
 */

const TeamRepository = require('../repositories/teamRepository');
const crypto = require('crypto');

class TeamService {
    constructor(teamRepository, userService, emailService) {
        this.teamRepo = teamRepository || new TeamRepository();
        this.userService = userService;
        this.emailService = emailService;
    }

    /**
     * Create a new team
     * @param {Object} teamData - Team creation data
     * @param {string} creatorUserId - User ID of team creator
     * @returns {Promise<Object>} Created team with creator membership
     */
    async createTeam(teamData, creatorUserId) {
        // Validate team data
        if (!teamData.name || teamData.name.trim().length === 0) {
            throw new Error('Team name is required');
        }

        if (teamData.name.length > 255) {
            throw new Error('Team name must be 255 characters or less');
        }

        try {
            // Create team with creator as admin
            const team = await this.teamRepo.createTeam(teamData, creatorUserId);

            // Update user's default team if they don't have one
            if (this.userService) {
                await this.userService.setDefaultTeamIfEmpty(creatorUserId, team.id);
            }

            return {
                team,
                role: 'admin',
                isCreator: true
            };
        } catch (error) {
            console.error('Failed to create team:', error);
            throw new Error(`Team creation failed: ${error.message}`);
        }
    }

    /**
     * Invite user to team
     * @param {string} teamId - Team ID
     * @param {string} email - Invitee email
     * @param {string} role - Role to assign (admin, member, viewer)
     * @param {string} invitedBy - User ID of inviter
     * @returns {Promise<Object>} Invitation record
     */
    async inviteUser(teamId, email, role = 'member', invitedBy) {
        // Validate inviter has admin permission
        const canInvite = await this.teamRepo.hasPermission(teamId, invitedBy, 'team', 'admin');
        if (!canInvite) {
            throw new Error('Insufficient permissions to invite users');
        }

        // Check if user is already a team member
        const existingUser = await this.userService?.findByEmail(email);
        if (existingUser) {
            const existingMember = await this.teamRepo.getUserRole(teamId, existingUser.id);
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
     * @param {string} teamId - Team ID
     * @param {string} email - Invitee email
     * @param {string} role - Role to assign
     * @param {string} invitedBy - User ID of inviter
     * @returns {Promise<Object>} Invitation record
     */
    async createInvitation(teamId, email, role, invitedBy) {
        const token = crypto.randomBytes(32).toString('hex');
        const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

        const invitationData = {
            team_id: teamId,
            email: email.toLowerCase(),
            role,
            invited_by: invitedBy,
            token,
            expires_at: expiresAt
        };

        return await this.teamRepo.client.insert('team_invitations', invitationData);
    }

    /**
     * Accept team invitation
     * @param {string} token - Invitation token
     * @param {string} userId - User ID accepting invitation
     * @returns {Promise<Object>} Team membership record
     */
    async acceptInvitation(token, userId) {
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
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID requesting team info
     * @returns {Promise<Object>} Team with member details
     */
    async getTeamDetails(teamId, userId) {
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
     * @param {string} teamId - Team ID
     * @param {string} targetUserId - User ID to update
     * @param {string} newRole - New role
     * @param {string} updatedBy - User ID making the change
     * @returns {Promise<Object>} Updated member record
     */
    async updateMemberRole(teamId, targetUserId, newRole, updatedBy) {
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
     * @param {string} teamId - Team ID
     * @param {string} targetUserId - User ID to remove
     * @param {string} removedBy - User ID making the change
     * @returns {Promise<boolean>} Success status
     */
    async removeMember(teamId, targetUserId, removedBy) {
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
     * @param {string} teamId - Team ID
     * @param {Object} settings - New settings
     * @param {string} userId - User ID making the change
     * @returns {Promise<Object>} Updated team
     */
    async updateTeamSettings(teamId, settings, userId) {
        const canUpdate = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
        if (!canUpdate) {
            throw new Error('Insufficient permissions to update team settings');
        }

        return await this.teamRepo.updateTeamSettings(teamId, settings);
    }

    /**
     * Get user's teams with activity info
     * @param {string} userId - User ID
     * @returns {Promise<Array>} User's teams
     */
    async getUserTeams(userId) {
        const teams = await this.teamRepo.getUserTeams(userId);
        
        // Update last active for each team
        for (const team of teams) {
            await this.teamRepo.updateMemberActivity(team.id, userId);
        }

        return teams;
    }

    /**
     * Switch user's default team
     * @param {string} userId - User ID
     * @param {string} teamId - New default team ID
     * @returns {Promise<void>}
     */
    async switchDefaultTeam(userId, teamId) {
        // Verify user is member of target team
        const userRole = await this.teamRepo.getUserRole(teamId, userId);
        if (!userRole) {
            throw new Error('Cannot set default team: User is not a member of this team');
        }

        if (this.userService) {
            await this.userService.updateDefaultTeam(userId, teamId);
        }
    }

    /**
     * Get team activity feed
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID requesting activity
     * @param {Object} options - Activity options
     * @returns {Promise<Array>} Activity feed
     */
    async getTeamActivity(teamId, userId, options = {}) {
        // Verify user is team member
        const userRole = await this.teamRepo.getUserRole(teamId, userId);
        if (!userRole) {
            throw new Error('Access denied: User is not a team member');
        }

        const { limit = 50, offset = 0, since } = options;
        let sinceClause = '';
        let params = [teamId, limit, offset];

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

    /**
     * Send invitation email
     * @param {Object} invitation - Invitation record
     * @private
     */
    async sendInvitationEmail(invitation) {
        if (!this.emailService) return;

        const team = await this.teamRepo.findById(invitation.team_id);
        const inviter = await this.userService?.findById(invitation.invited_by);

        const inviteUrl = `${process.env.APP_URL}/invite/accept?token=${invitation.token}`;

        await this.emailService.send({
            to: invitation.email,
            subject: `Invitation to join ${team.name} on Glass`,
            template: 'team-invitation',
            data: {
                teamName: team.name,
                inviterName: inviter?.display_name || 'Someone',
                role: invitation.role,
                inviteUrl,
                expiresAt: invitation.expires_at
            }
        });
    }

    /**
     * Clean up expired invitations
     * @returns {Promise<number>} Number of cleaned up invitations
     */
    async cleanupExpiredInvitations() {
        const result = await this.teamRepo.client.query(
            'DELETE FROM team_invitations WHERE expires_at < NOW() AND accepted_at IS NULL'
        );

        console.log(`Cleaned up ${result.rowCount} expired invitations`);
        return result.rowCount;
    }
}

module.exports = TeamService;