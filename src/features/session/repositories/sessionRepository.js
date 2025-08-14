/**
 * Session Repository - TrailBase Implementation
 * Team-scoped session management with collaboration features
 */

const TrailBaseRepository = require('../../common/repositories/trailbase/baseRepository');

class SessionRepository extends TrailBaseRepository {
    constructor(trailbaseClient) {
        super('sessions', trailbaseClient);
    }

    /**
     * Create a new session
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID creating the session
     * @param {Object} sessionData - Session data
     * @returns {Promise<Object>} Created session
     */
    async createSession(teamId, userId, sessionData = {}) {
        const session = await this.create({
            title: sessionData.title || 'New Session',
            session_type: sessionData.type || 'ask',
            status: 'active',
            visibility: sessionData.visibility || 'private',
            participants: sessionData.participants || [userId],
            collaboration_settings: sessionData.collaboration_settings || {
                real_time_editing: true,
                comments_enabled: true,
                annotations_enabled: true
            },
            sharing_permissions: sessionData.sharing_permissions || {
                can_view: [],
                can_edit: [],
                can_share: []
            },
            metadata: sessionData.metadata || {}
        }, teamId, userId);

        return session;
    }

    /**
     * Get session with collaboration details
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID requesting access
     * @returns {Promise<Object|null>} Session with collaboration info
     */
    async getSessionWithCollaboration(sessionId, teamId, userId) {
        // Check if user has access to this session
        const hasAccess = await this.validateSessionAccess(sessionId, teamId, userId);
        if (!hasAccess) {
            return null;
        }

        const result = await this.client.query(`
            SELECT 
                s.*,
                u.display_name as created_by_name,
                u.avatar_url as created_by_avatar
            FROM sessions s
            JOIN users u ON s.created_by = u.id
            WHERE s.id = $1 AND s.team_id = $2
        `, [sessionId, teamId]);

        if (result.rows.length === 0) {
            return null;
        }

        const session = result.rows[0];

        // Get participant details
        if (session.participants && session.participants.length > 0) {
            const participantResult = await this.client.query(`
                SELECT id, display_name, avatar_url, email
                FROM users
                WHERE id = ANY($1)
            `, [session.participants]);

            session.participant_details = participantResult.rows;
        }

        // Parse JSON fields
        session.collaboration_settings = typeof session.collaboration_settings === 'string' ?
            JSON.parse(session.collaboration_settings) : session.collaboration_settings;
        session.sharing_permissions = typeof session.sharing_permissions === 'string' ?
            JSON.parse(session.sharing_permissions) : session.sharing_permissions;
        session.metadata = typeof session.metadata === 'string' ?
            JSON.parse(session.metadata) : session.metadata;

        return session;
    }

    /**
     * Validate user access to session
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<boolean>} Access status
     */
    async validateSessionAccess(sessionId, teamId, userId) {
        const result = await this.client.query(`
            SELECT 
                s.created_by,
                s.visibility,
                s.participants,
                s.sharing_permissions
            FROM sessions s
            WHERE s.id = $1 AND s.team_id = $2
        `, [sessionId, teamId]);

        if (result.rows.length === 0) {
            return false;
        }

        const session = result.rows[0];

        // Creator always has access
        if (session.created_by === userId) {
            return true;
        }

        // Check team membership first
        const userRole = await this.client.query(
            'SELECT role FROM team_members WHERE team_id = $1 AND user_id = $2',
            [teamId, userId]
        );

        if (userRole.rows.length === 0) {
            return false; // Not a team member
        }

        // Check visibility and permissions
        if (session.visibility === 'team') {
            return true; // All team members can access team-visible sessions
        }

        if (session.visibility === 'shared') {
            // Check if user is in participants list
            if (session.participants && session.participants.includes(userId)) {
                return true;
            }

            // Check sharing permissions
            const sharingPerms = typeof session.sharing_permissions === 'string' ?
                JSON.parse(session.sharing_permissions) : session.sharing_permissions;
            
            if (sharingPerms.can_view && sharingPerms.can_view.includes(userId)) {
                return true;
            }
        }

        return false; // Private or no access
    }

    /**
     * Add participant to session
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID to add
     * @param {string} addedBy - User ID adding the participant
     * @returns {Promise<Object>} Updated session
     */
    async addParticipant(sessionId, teamId, userId, addedBy) {
        // Validate that addedBy has permission to add participants
        const hasPermission = await this.validateSessionAccess(sessionId, teamId, addedBy);
        if (!hasPermission) {
            throw new Error('Insufficient permissions to add participants');
        }

        // Add user to participants array if not already present
        const result = await this.client.query(`
            UPDATE sessions 
            SET 
                participants = CASE 
                    WHEN $3 = ANY(participants) THEN participants
                    ELSE array_append(participants, $3)
                END,
                updated_at = NOW()
            WHERE id = $1 AND team_id = $2
            RETURNING *
        `, [sessionId, teamId, userId]);

        if (result.rows.length === 0) {
            throw new Error('Session not found');
        }

        return result.rows[0];
    }

    /**
     * Remove participant from session
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID to remove
     * @param {string} removedBy - User ID removing the participant
     * @returns {Promise<Object>} Updated session
     */
    async removeParticipant(sessionId, teamId, userId, removedBy) {
        // Validate permissions (creator or self-removal)
        const session = await this.findById(sessionId, teamId);
        if (!session) {
            throw new Error('Session not found');
        }

        const canRemove = session.created_by === removedBy || userId === removedBy;
        if (!canRemove) {
            throw new Error('Insufficient permissions to remove participants');
        }

        const result = await this.client.query(`
            UPDATE sessions 
            SET 
                participants = array_remove(participants, $3),
                updated_at = NOW()
            WHERE id = $1 AND team_id = $2
            RETURNING *
        `, [sessionId, teamId, userId]);

        return result.rows[0];
    }

    /**
     * Update session visibility and sharing permissions
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID making the update
     * @param {Object} sharingData - Sharing configuration
     * @returns {Promise<Object>} Updated session
     */
    async updateSessionSharing(sessionId, teamId, userId, sharingData) {
        // Only session creator can update sharing settings
        const session = await this.findById(sessionId, teamId);
        if (!session || session.created_by !== userId) {
            throw new Error('Only session creator can update sharing settings');
        }

        const result = await this.client.query(`
            UPDATE sessions 
            SET 
                visibility = $3,
                sharing_permissions = $4,
                updated_at = NOW()
            WHERE id = $1 AND team_id = $2
            RETURNING *
        `, [
            sessionId, 
            teamId, 
            sharingData.visibility,
            JSON.stringify(sharingData.sharing_permissions || {})
        ]);

        return result.rows[0];
    }

    /**
     * Get user's accessible sessions in team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {Object} options - Query options
     * @returns {Promise<Array>} Accessible sessions
     */
    async getUserAccessibleSessions(teamId, userId, options = {}) {
        const { 
            limit = 50, 
            offset = 0, 
            status = null,
            session_type = null,
            search = null,
            orderBy = 'last_activity DESC'
        } = options;

        let whereConditions = ['s.team_id = $1'];
        let params = [teamId];
        let paramIndex = 2;

        // Build access conditions
        const accessConditions = [
            's.created_by = $' + paramIndex, // User's own sessions
            's.visibility = \'team\'', // Team-visible sessions
            `$${paramIndex} = ANY(s.participants)` // Sessions where user is participant
        ];
        params.push(userId);
        paramIndex++;

        whereConditions.push(`(${accessConditions.join(' OR ')})`);

        // Add filters
        if (status) {
            whereConditions.push(`s.status = $${paramIndex}`);
            params.push(status);
            paramIndex++;
        }

        if (session_type) {
            whereConditions.push(`s.session_type = $${paramIndex}`);
            params.push(session_type);
            paramIndex++;
        }

        if (search) {
            whereConditions.push(`s.title ILIKE $${paramIndex}`);
            params.push(`%${search}%`);
            paramIndex++;
        }

        const result = await this.client.query(`
            SELECT 
                s.*,
                u.display_name as created_by_name,
                u.avatar_url as created_by_avatar,
                (SELECT COUNT(*) FROM transcripts WHERE session_id = s.id) as transcript_count,
                (SELECT COUNT(*) FROM ai_messages WHERE session_id = s.id) as ai_message_count,
                array_length(s.participants, 1) as participant_count
            FROM sessions s
            JOIN users u ON s.created_by = u.id
            WHERE ${whereConditions.join(' AND ')}
            ORDER BY ${orderBy}
            LIMIT ${limit} OFFSET ${offset}
        `, params);

        return result.rows;
    }

    /**
     * Get active collaborative sessions for team
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<Array>} Active collaborative sessions
     */
    async getActiveCollaborativeSessions(teamId, userId) {
        const result = await this.client.query(`
            SELECT 
                s.*,
                u.display_name as created_by_name,
                array_length(s.participants, 1) as participant_count
            FROM sessions s
            JOIN users u ON s.created_by = u.id
            WHERE s.team_id = $1 
            AND s.status = 'active'
            AND array_length(s.participants, 1) > 1
            AND (
                s.created_by = $2 
                OR s.visibility = 'team' 
                OR $2 = ANY(s.participants)
            )
            ORDER BY s.last_activity DESC
            LIMIT 20
        `, [teamId, userId]);

        return result.rows;
    }

    /**
     * Update session activity timestamp
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @returns {Promise<void>}
     */
    async touchSession(sessionId, teamId) {
        await this.client.query(
            'UPDATE sessions SET last_activity = NOW() WHERE id = $1 AND team_id = $2',
            [sessionId, teamId]
        );
    }

    /**
     * End session
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID ending the session
     * @returns {Promise<Object>} Updated session
     */
    async endSession(sessionId, teamId, userId) {
        // Only creator can end session
        const session = await this.findById(sessionId, teamId);
        if (!session || session.created_by !== userId) {
            throw new Error('Only session creator can end the session');
        }

        const result = await this.client.query(`
            UPDATE sessions 
            SET 
                status = 'ended',
                ended_at = NOW(),
                updated_at = NOW()
            WHERE id = $1 AND team_id = $2
            RETURNING *
        `, [sessionId, teamId]);

        return result.rows[0];
    }

    /**
     * Get session statistics for team dashboard
     * @param {string} teamId - Team ID
     * @param {string} timeRange - Time range (24h, 7d, 30d)
     * @returns {Promise<Object>} Session statistics
     */
    async getSessionStats(teamId, timeRange = '30d') {
        const timeFilter = this.getTimeFilter(timeRange);

        const result = await this.client.query(`
            SELECT 
                COUNT(*) as total_sessions,
                COUNT(CASE WHEN status = 'active' THEN 1 END) as active_sessions,
                COUNT(CASE WHEN visibility != 'private' THEN 1 END) as shared_sessions,
                COUNT(CASE WHEN array_length(participants, 1) > 1 THEN 1 END) as collaborative_sessions,
                COUNT(DISTINCT created_by) as active_users,
                AVG(CASE WHEN ended_at IS NOT NULL 
                    THEN EXTRACT(EPOCH FROM (ended_at - started_at))/60 
                    ELSE NULL END)::int as avg_duration_minutes
            FROM sessions
            WHERE team_id = $1 AND created_at >= $2
        `, [teamId, timeFilter]);

        return result.rows[0];
    }

    /**
     * Get time filter for analytics
     * @param {string} timeRange - Time range string
     * @returns {Date} Filter date
     * @private
     */
    getTimeFilter(timeRange) {
        const now = new Date();
        switch (timeRange) {
            case '24h':
                return new Date(now.getTime() - 24 * 60 * 60 * 1000);
            case '7d':
                return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
            case '30d':
                return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            default:
                return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        }
    }

    /**
     * Search sessions by content
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} query - Search query
     * @param {Object} options - Search options
     * @returns {Promise<Array>} Search results
     */
    async searchSessions(teamId, userId, query, options = {}) {
        const { limit = 20, offset = 0 } = options;

        // Search in session titles and transcript content
        const result = await this.client.query(`
            SELECT DISTINCT
                s.*,
                u.display_name as created_by_name,
                ts_rank(to_tsvector('english', s.title), to_tsquery('english', $3)) as title_rank,
                (SELECT COUNT(*) FROM transcripts t 
                 WHERE t.session_id = s.id 
                 AND to_tsvector('english', t.content) @@ to_tsquery('english', $3)
                ) as transcript_matches
            FROM sessions s
            JOIN users u ON s.created_by = u.id
            LEFT JOIN transcripts t ON s.id = t.session_id
            WHERE s.team_id = $1
            AND (
                s.created_by = $2 
                OR s.visibility = 'team' 
                OR $2 = ANY(s.participants)
            )
            AND (
                to_tsvector('english', s.title) @@ to_tsquery('english', $3)
                OR to_tsvector('english', t.content) @@ to_tsquery('english', $3)
            )
            ORDER BY title_rank DESC, transcript_matches DESC
            LIMIT $4 OFFSET $5
        `, [teamId, userId, query, limit, offset]);

        return result.rows;
    }
}

module.exports = SessionRepository;