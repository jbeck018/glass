/**
 * Enhanced Team Service
 * Comprehensive business logic for team management, invitations, collaboration, and multi-tenancy
 */

const TeamRepository = require('../repositories/teamRepository');
const crypto = require('crypto');
const authService = require('../../common/services/authService');

// Optional services - gracefully handle if they don't exist
let encryptionService, tenantContextService;
try {
    encryptionService = require('../../common/services/encryptionService');
} catch (error) {
    console.warn('[TeamService] encryptionService not available, using stub');
    encryptionService = {
        encrypt: (data) => data,
        decrypt: (data) => data
    };
}

try {
    tenantContextService = require('../../common/services/tenantContextService');
} catch (error) {
    console.warn('[TeamService] tenantContextService not available, using stub');
    tenantContextService = null;
}

class TeamService {
    constructor(teamRepository, userService, emailService) {
        // Safely initialize repository with fallback
        try {
            this.teamRepo = teamRepository || new TeamRepository();
        } catch (error) {
            console.warn('[TeamService] Failed to initialize TeamRepository, using stub:', error.message);
            this.teamRepo = {
                createTeam: async () => { throw new Error('TeamRepository not available'); },
                getUserRole: async () => null,
                hasPermission: async () => false,
                getTeamMembers: async () => [],
                getTeamStats: async () => ({}),
                findById: async () => null,
                client: {
                    insert: async () => { throw new Error('Database not available'); },
                    query: async () => ({ rows: [] })
                }
            };
        }
        
        this.userService = userService;
        this.emailService = emailService;
        this.cache = new Map(); // Simple in-memory cache for performance
        this.cacheTimeout = 5 * 60 * 1000; // 5 minutes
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
            if (this.userService && typeof this.userService.setDefaultTeamIfEmpty === 'function') {
                try {
                    await this.userService.setDefaultTeamIfEmpty(creatorUserId, team.id);
                } catch (userError) {
                    console.warn('[TeamService] Failed to set default team:', userError.message);
                }
            }

            return {
                team,
                role: 'admin',
                isCreator: true
            };
        } catch (error) {
            console.error('Failed to create team:', error);
            // Don't expose internal error details to client
            throw new Error('Team creation is currently unavailable');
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
                } catch (activityError) {
                    console.warn('[TeamService] Failed to update member activity:', activityError.message);
                }
            }

            return teams || [];
        } catch (error) {
            console.warn('[TeamService] Failed to get user teams:', error.message);
            // Return empty array instead of throwing to prevent app crash
            return [];
        }
    }

    /**
     * Get user's current/default team
     * @param {string} userId - User ID
     * @returns {Promise<Object|null>} Current team or null
     */
    async getCurrentTeam(userId) {
        try {
            if (!userId) {
                console.warn('[TeamService] getCurrentTeam called without userId');
                return null;
            }

            // Get user's teams and return the first one (or implement logic to get default team)
            const teams = await this.getUserTeams(userId);
            
            // For now, return the first team or null
            return teams && teams.length > 0 ? teams[0] : null;
        } catch (error) {
            console.warn('[TeamService] Failed to get current team:', error.message);
            return null;
        }
    }

    /**
     * Switch user's default team
     * @param {string} userId - User ID
     * @param {string} teamId - New default team ID
     * @returns {Promise<void>}
     */
    async switchDefaultTeam(userId, teamId) {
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
        } catch (error) {
            console.warn('[TeamService] Failed to switch default team:', error.message);
            // Don't throw to prevent app crash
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

    // ========== ENHANCED TEAM MANAGEMENT FEATURES ==========

    /**
     * Get team with enhanced features and caching
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID requesting team info
     * @param {boolean} useCache - Whether to use cache
     * @returns {Promise<Object>} Enhanced team details
     */
    async getEnhancedTeamDetails(teamId, userId, useCache = true) {
        const cacheKey = `team:${teamId}:${userId}`;
        
        // Check cache first
        if (useCache && this.cache.has(cacheKey)) {
            const cached = this.cache.get(cacheKey);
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
            settings,
            recentActivity: activity,
            currentUserRole: userRole,
            features: {
                sessionSharing: settings.session_sharing_default !== 'private',
                aiProviderSharing: settings.ai_provider_sharing,
                knowledgeBase: settings.knowledge_base_enabled,
                realTimeCollaboration: settings.real_time_collaboration
            },
            tenant: {
                organizationId: team.organization_id || 'default',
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
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Team settings
     */
    async getTeamSettings(teamId) {
        const team = await this.teamRepo.findById(teamId);
        
        return {
            session_sharing_default: team.settings?.session_sharing_default || 'private',
            ai_provider_sharing: team.settings?.ai_provider_sharing !== false,
            knowledge_base_enabled: team.settings?.knowledge_base_enabled !== false,
            real_time_collaboration: team.settings?.real_time_collaboration !== false,
            data_retention_days: team.settings?.data_retention_days || 90,
            custom_branding: team.settings?.custom_branding || {},
            ...(team.settings || {})
        };
    }

    /**
     * Get recent team activity with filtering
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID requesting activity
     * @param {Object} options - Activity options
     * @returns {Promise<Array>} Recent activity
     */
    async getRecentActivity(teamId, userId, options = {}) {
        // Verify user is team member
        const userRole = await this.teamRepo.getUserRole(teamId, userId);
        if (!userRole) {
            throw new Error('Access denied: User is not a team member');
        }

        const { limit = 20, offset = 0, since, type } = options;
        let typeFilter = '';
        let params = [teamId, limit, offset];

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

        return activity.rows.map(row => ({
            ...row,
            created_at: new Date(row.created_at),
            timeAgo: this.getTimeAgo(new Date(row.created_at))
        }));
    }

    /**
     * Update team with validation and auditing
     * @param {string} teamId - Team ID
     * @param {Object} updateData - Update data
     * @param {string} userId - User ID making changes
     * @returns {Promise<Object>} Updated team
     */
    async updateTeam(teamId, updateData, userId) {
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
        const auditData = {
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
     * @param {string} teamId - Team ID
     * @param {string} currentOwnerId - Current owner user ID
     * @param {string} newOwnerId - New owner user ID
     * @returns {Promise<Object>} Transfer result
     */
    async transferOwnership(teamId, currentOwnerId, newOwnerId) {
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
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID archiving team
     * @returns {Promise<Object>} Archive result
     */
    async archiveTeam(teamId, userId) {
        // Validate permissions
        const canArchive = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
        if (!canArchive) {
            throw new Error('Insufficient permissions to archive team');
        }

        const archivedTeam = await this.teamRepo.updateTeam(teamId, {
            is_archived: true,
            archived_at: new Date(),
            archived_by: userId
        }, userId);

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
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID restoring team
     * @returns {Promise<Object>} Restore result
     */
    async restoreTeam(teamId, userId) {
        // Validate permissions
        const canRestore = await this.teamRepo.hasPermission(teamId, userId, 'team', 'admin');
        if (!canRestore) {
            throw new Error('Insufficient permissions to restore team');
        }

        const restoredTeam = await this.teamRepo.updateTeam(teamId, {
            is_archived: false,
            archived_at: null,
            archived_by: null,
            restored_at: new Date(),
            restored_by: userId
        }, userId);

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
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Feature flags
     */
    async getTeamFeatureFlags(teamId) {
        try {
            const flags = await this.teamRepo.client.query(
                'SELECT feature_name, is_enabled, config FROM team_feature_flags WHERE team_id = $1',
                [teamId]
            );

            const featureFlags = {};
            flags.rows.forEach(flag => {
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
        } catch (error) {
            console.error('Failed to get team feature flags:', error);
            return {};
        }
    }

    /**
     * Update team feature flag
     * @param {string} teamId - Team ID
     * @param {string} featureName - Feature name
     * @param {boolean} enabled - Whether feature is enabled
     * @param {Object} config - Feature configuration
     * @param {string} userId - User ID making change
     * @returns {Promise<Object>} Update result
     */
    async updateFeatureFlag(teamId, featureName, enabled, config = {}, userId) {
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

    // ========== UTILITY METHODS ==========

    /**
     * Log team activity for audit trail
     * @param {Object} activityData - Activity data
     * @private
     */
    async logTeamActivity(activityData) {
        try {
            await this.teamRepo.client.query(`
                INSERT INTO team_activity_logs (id, team_id, user_id, action, details, created_at)
                VALUES ($1, $2, $3, $4, $5, NOW())
            `, [
                crypto.randomUUID(),
                activityData.team_id,
                activityData.user_id,
                activityData.action,
                JSON.stringify(activityData.details)
            ]);
        } catch (error) {
            console.error('Failed to log team activity:', error);
        }
    }

    /**
     * Clear team cache
     * @param {string} teamId - Team ID
     * @private
     */
    clearTeamCache(teamId) {
        const keysToDelete = [];
        for (const key of this.cache.keys()) {
            if (key.startsWith(`team:${teamId}`)) {
                keysToDelete.push(key);
            }
        }
        keysToDelete.forEach(key => this.cache.delete(key));
    }

    /**
     * Get relative time string
     * @param {Date} date - Date to compare
     * @returns {string} Relative time string
     * @private
     */
    getTimeAgo(date) {
        const now = new Date();
        const diffMs = now - date;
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
}

module.exports = TeamService;