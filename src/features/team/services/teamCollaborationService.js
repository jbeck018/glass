/**
 * Team Collaboration Service
 * Manages real-time collaboration features including live sessions, notifications, and presence
 */

const authService = require('../../common/services/authService').default;
const { EventEmitter } = require('events');

// Gracefully handle teamRepository import
let teamRepository = null;
try {
    teamRepository = require('../repositories/teamRepository');
} catch (error) {
    console.warn('[TeamCollaborationService] teamRepository not available, using stub');
    teamRepository = {
        getUserRole: async () => null,
        hasPermission: async () => false,
        getTeamMembers: async () => [],
        findById: async () => null
    };
}

class TeamCollaborationService extends EventEmitter {
    constructor(teamRepo, sessionRepo, webSocketService) {
        super();
        
        // Use injected repositories or fallback to stubs
        this.teamRepo = teamRepo || teamRepository;
        this.sessionRepo = sessionRepo;
        this.webSocketService = webSocketService;
        
        this.activeSessions = new Map(); // sessionId -> session data
        this.userPresence = new Map(); // userId -> presence data
        this.sessionParticipants = new Map(); // sessionId -> Set of userIds
        this.typingStates = new Map(); // sessionId -> Map(userId -> typing state)
        this.collaborationCache = new Map();
        this.heartbeatInterval = 30000; // 30 seconds
        this.presenceTimeout = 60000; // 1 minute
        
        try {
            this.startHeartbeat();
        } catch (error) {
            console.warn('[TeamCollaborationService] Failed to start heartbeat:', error.message);
        }
    }

    /**
     * Start a collaborative session
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID starting the session
     * @param {Object} sessionData - Session configuration
     * @returns {Promise<Object>} Session details
     */
    async startCollaborativeSession(sessionId, teamId, userId, sessionData) {
        try {
            const user = await authService.getCurrentUser();
            if (!user || user.uid !== userId) {
                throw new Error('User not authenticated');
            }

            // Verify user is team member
            const userRole = await this.getUserTeamRole(teamId, userId);
            if (!userRole) {
                throw new Error('User is not a team member');
            }

            const session = {
                id: sessionId,
                teamId,
                creatorId: userId,
                type: sessionData.type || 'ask',
                title: sessionData.title || 'Collaborative Session',
                settings: {
                    allowComments: sessionData.allowComments !== false,
                    allowEditing: sessionData.allowEditing === true,
                    autoShare: sessionData.autoShare === true,
                    realTimeSync: sessionData.realTimeSync !== false,
                    ...sessionData.settings
                },
                status: 'active',
                startedAt: new Date().toISOString(),
                participants: [userId],
                metadata: sessionData.metadata || {}
            };

            // Store session
            this.activeSessions.set(sessionId, session);
            this.sessionParticipants.set(sessionId, new Set([userId]));

            // Store in database
            await this.storeCollaborativeSession(session);

            // Update user presence
            await this.updateUserPresence(userId, {
                status: 'active',
                currentSession: sessionId,
                teamId,
                activity: 'session_started'
            });

            // Notify team members
            this.notifyTeamMembers(teamId, 'session_started', {
                sessionId,
                creator: user.display_name,
                type: session.type,
                title: session.title
            });

            return session;
        } catch (error) {
            console.error('Failed to start collaborative session:', error);
            throw error;
        }
    }

    /**
     * Join a collaborative session
     * @param {string} sessionId - Session ID
     * @param {string} userId - User ID joining
     * @returns {Promise<Object>} Session details
     */
    async joinCollaborativeSession(sessionId, userId) {
        try {
            const user = await authService.getCurrentUser();
            if (!user || user.uid !== userId) {
                throw new Error('User not authenticated');
            }

            const session = this.activeSessions.get(sessionId);
            if (!session) {
                throw new Error('Session not found or no longer active');
            }

            // Verify user is team member
            const userRole = await this.getUserTeamRole(session.teamId, userId);
            if (!userRole) {
                throw new Error('User is not a team member');
            }

            // Add to participants
            if (!session.participants.includes(userId)) {
                session.participants.push(userId);
            }
            
            const participants = this.sessionParticipants.get(sessionId) || new Set();
            participants.add(userId);
            this.sessionParticipants.set(sessionId, participants);

            // Update user presence
            await this.updateUserPresence(userId, {
                status: 'active',
                currentSession: sessionId,
                teamId: session.teamId,
                activity: 'session_joined'
            });

            // Update session in database
            await this.updateSessionParticipants(sessionId, Array.from(participants));

            // Notify other participants
            this.notifySessionParticipants(sessionId, 'participant_joined', {
                userId,
                userName: user.display_name,
                participants: await this.getSessionParticipantDetails(sessionId)
            }, [userId]);

            return {
                ...session,
                currentParticipants: await this.getSessionParticipantDetails(sessionId)
            };
        } catch (error) {
            console.error('Failed to join collaborative session:', error);
            throw error;
        }
    }

    /**
     * Leave a collaborative session
     * @param {string} sessionId - Session ID
     * @param {string} userId - User ID leaving
     * @returns {Promise<boolean>} Success status
     */
    async leaveCollaborativeSession(sessionId, userId) {
        try {
            const session = this.activeSessions.get(sessionId);
            if (!session) {
                return true; // Session already gone
            }

            const participants = this.sessionParticipants.get(sessionId);
            if (participants) {
                participants.delete(userId);
                
                // Remove from session participants
                session.participants = session.participants.filter(id => id !== userId);
                
                // Update typing state
                const typingStates = this.typingStates.get(sessionId);
                if (typingStates) {
                    typingStates.delete(userId);
                }
            }

            // Update user presence
            await this.updateUserPresence(userId, {
                status: 'idle',
                currentSession: null,
                activity: 'session_left'
            });

            // If no participants left, end session
            if (participants && participants.size === 0) {
                await this.endCollaborativeSession(sessionId);
            } else {
                // Update session in database
                await this.updateSessionParticipants(sessionId, session.participants);
                
                // Notify remaining participants
                this.notifySessionParticipants(sessionId, 'participant_left', {
                    userId,
                    participants: await this.getSessionParticipantDetails(sessionId)
                });
            }

            return true;
        } catch (error) {
            console.error('Failed to leave collaborative session:', error);
            return false;
        }
    }

    /**
     * End a collaborative session
     * @param {string} sessionId - Session ID
     * @returns {Promise<boolean>} Success status
     */
    async endCollaborativeSession(sessionId) {
        try {
            const session = this.activeSessions.get(sessionId);
            if (!session) {
                return true; // Already ended
            }

            // Mark session as ended
            session.status = 'ended';
            session.endedAt = new Date().toISOString();

            // Update in database
            await teamRepository.client.query(`
                UPDATE collaboration_sessions 
                SET status = 'ended', ended_at = NOW(), last_activity_at = NOW()
                WHERE id = $1
            `, [sessionId]);

            // Notify all participants
            this.notifySessionParticipants(sessionId, 'session_ended', {
                sessionId,
                endedAt: session.endedAt,
                duration: this.calculateSessionDuration(session)
            });

            // Clean up
            this.activeSessions.delete(sessionId);
            this.sessionParticipants.delete(sessionId);
            this.typingStates.delete(sessionId);

            return true;
        } catch (error) {
            console.error('Failed to end collaborative session:', error);
            return false;
        }
    }

    /**
     * Update typing status in session
     * @param {string} sessionId - Session ID
     * @param {string} userId - User ID
     * @param {boolean} isTyping - Typing status
     * @returns {Promise<void>}
     */
    async updateTypingStatus(sessionId, userId, isTyping) {
        try {
            if (!this.sessionParticipants.get(sessionId)?.has(userId)) {
                return; // User not in session
            }

            let typingStates = this.typingStates.get(sessionId);
            if (!typingStates) {
                typingStates = new Map();
                this.typingStates.set(sessionId, typingStates);
            }

            const previousState = typingStates.get(userId);
            
            if (isTyping) {
                typingStates.set(userId, {
                    isTyping: true,
                    startedAt: Date.now(),
                    lastUpdated: Date.now()
                });
            } else {
                typingStates.delete(userId);
            }

            // Only notify if state changed
            if (previousState?.isTyping !== isTyping) {
                this.notifySessionParticipants(sessionId, 'typing_updated', {
                    userId,
                    isTyping,
                    typingUsers: this.getTypingUsers(sessionId)
                }, [userId]);
            }
        } catch (error) {
            console.error('Failed to update typing status:', error);
        }
    }

    /**
     * Share content in real-time
     * @param {string} sessionId - Session ID
     * @param {string} userId - User ID sharing
     * @param {Object} content - Content to share
     * @returns {Promise<void>}
     */
    async shareContent(sessionId, userId, content) {
        try {
            if (!this.sessionParticipants.get(sessionId)?.has(userId)) {
                throw new Error('User not in session');
            }

            const user = await authService.getCurrentUser();
            const shareData = {
                contentId: crypto.randomUUID?.() || `content_${Date.now()}`,
                sessionId,
                userId,
                userName: user?.display_name || 'Unknown',
                content,
                sharedAt: new Date().toISOString(),
                type: content.type || 'text'
            };

            // Store content share
            await this.storeSharedContent(shareData);

            // Notify participants
            this.notifySessionParticipants(sessionId, 'content_shared', shareData, [userId]);
        } catch (error) {
            console.error('Failed to share content:', error);
            throw error;
        }
    }

    /**
     * Add comment to shared content
     * @param {string} sessionId - Session ID
     * @param {string} contentId - Content ID
     * @param {string} userId - User ID commenting
     * @param {string} comment - Comment text
     * @returns {Promise<Object>} Comment data
     */
    async addComment(sessionId, contentId, userId, comment) {
        try {
            if (!this.sessionParticipants.get(sessionId)?.has(userId)) {
                throw new Error('User not in session');
            }

            const user = await authService.getCurrentUser();
            const commentData = {
                id: crypto.randomUUID?.() || `comment_${Date.now()}`,
                sessionId,
                contentId,
                userId,
                userName: user?.display_name || 'Unknown',
                comment,
                createdAt: new Date().toISOString()
            };

            // Store comment
            await this.storeComment(commentData);

            // Notify participants
            this.notifySessionParticipants(sessionId, 'comment_added', commentData, [userId]);

            return commentData;
        } catch (error) {
            console.error('Failed to add comment:', error);
            throw error;
        }
    }

    /**
     * Get real-time collaboration indicators
     * @param {string} sessionId - Session ID
     * @returns {Promise<Object>} Collaboration indicators
     */
    async getCollaborationIndicators(sessionId) {
        try {
            const session = this.activeSessions.get(sessionId);
            if (!session) {
                return {
                    isActive: false,
                    participants: [],
                    typingUsers: [],
                    recentActivity: []
                };
            }

            const participants = await this.getSessionParticipantDetails(sessionId);
            const typingUsers = this.getTypingUsers(sessionId);
            const recentActivity = await this.getRecentSessionActivity(sessionId);

            return {
                isActive: true,
                sessionId,
                participants,
                typingUsers,
                recentActivity,
                sessionStarted: session.startedAt,
                settings: session.settings
            };
        } catch (error) {
            console.error('Failed to get collaboration indicators:', error);
            return {
                isActive: false,
                participants: [],
                typingUsers: [],
                recentActivity: []
            };
        }
    }

    /**
     * Update user presence
     * @param {string} userId - User ID
     * @param {Object} presenceData - Presence data
     * @returns {Promise<void>}
     */
    async updateUserPresence(userId, presenceData) {
        try {
            const presence = {
                userId,
                status: presenceData.status || 'active',
                currentSession: presenceData.currentSession || null,
                teamId: presenceData.teamId || null,
                activity: presenceData.activity || 'unknown',
                lastSeen: new Date().toISOString(),
                metadata: presenceData.metadata || {}
            };

            this.userPresence.set(userId, presence);

            // Store in database for persistence
            await teamRepository.client.query(`
                INSERT INTO user_presence (user_id, status, current_session, team_id, activity, last_seen, metadata)
                VALUES ($1, $2, $3, $4, $5, $6, $7)
                ON CONFLICT (user_id) DO UPDATE SET
                    status = EXCLUDED.status,
                    current_session = EXCLUDED.current_session,
                    team_id = EXCLUDED.team_id,
                    activity = EXCLUDED.activity,
                    last_seen = EXCLUDED.last_seen,
                    metadata = EXCLUDED.metadata
            `, [
                presence.userId,
                presence.status,
                presence.currentSession,
                presence.teamId,
                presence.activity,
                presence.lastSeen,
                JSON.stringify(presence.metadata)
            ]);

            // Notify team members of presence change
            if (presence.teamId) {
                this.notifyTeamMembers(presence.teamId, 'presence_updated', presence);
            }
        } catch (error) {
            console.error('Failed to update user presence:', error);
        }
    }

    /**
     * Get team presence information
     * @param {string} teamId - Team ID
     * @returns {Promise<Array>} Team member presence
     */
    async getTeamPresence(teamId) {
        try {
            const teamMembers = await this.getTeamMembers(teamId);
            const presence = [];

            for (const member of teamMembers) {
                const userPresence = this.userPresence.get(member.id) || 
                    await this.getStoredPresence(member.id);
                
                if (userPresence) {
                    presence.push({
                        ...member,
                        presence: userPresence,
                        isOnline: this.isUserOnline(userPresence)
                    });
                }
            }

            return presence;
        } catch (error) {
            console.error('Failed to get team presence:', error);
            return [];
        }
    }

    // Private Methods

    async getUserTeamRole(teamId, userId) {
        try {
            const result = await teamRepository.client.query(`
                SELECT role FROM team_members 
                WHERE team_id = $1 AND user_id = $2 AND status = 'active'
            `, [teamId, userId]);

            return result.rows[0]?.role || null;
        } catch (error) {
            console.error('Failed to get user team role:', error);
            return null;
        }
    }

    async storeCollaborativeSession(session) {
        try {
            await teamRepository.client.query(`
                INSERT INTO collaboration_sessions (
                    id, team_id, creator_id, session_type, title, settings, 
                    status, started_at, participants, metadata
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
                ON CONFLICT (id) DO UPDATE SET
                    participants = EXCLUDED.participants,
                    last_activity_at = NOW()
            `, [
                session.id,
                session.teamId,
                session.creatorId,
                session.type,
                session.title,
                JSON.stringify(session.settings),
                session.status,
                session.startedAt,
                JSON.stringify(session.participants),
                JSON.stringify(session.metadata)
            ]);
        } catch (error) {
            console.error('Failed to store collaborative session:', error);
        }
    }

    async updateSessionParticipants(sessionId, participants) {
        try {
            await teamRepository.client.query(`
                UPDATE collaboration_sessions 
                SET participants = $2, last_activity_at = NOW()
                WHERE id = $1
            `, [sessionId, JSON.stringify(participants)]);
        } catch (error) {
            console.error('Failed to update session participants:', error);
        }
    }

    async getSessionParticipantDetails(sessionId) {
        try {
            const participants = this.sessionParticipants.get(sessionId);
            if (!participants) return [];

            const details = [];
            for (const userId of participants) {
                const user = await this.getUserDetails(userId);
                const presence = this.userPresence.get(userId);
                
                if (user) {
                    details.push({
                        id: userId,
                        name: user.display_name,
                        email: user.email,
                        presence: presence?.status || 'unknown',
                        joinedAt: presence?.lastSeen
                    });
                }
            }

            return details;
        } catch (error) {
            console.error('Failed to get session participant details:', error);
            return [];
        }
    }

    async getUserDetails(userId) {
        try {
            const result = await teamRepository.client.query(`
                SELECT uid, display_name, email FROM users WHERE uid = $1
            `, [userId]);

            return result.rows[0] || null;
        } catch (error) {
            console.error('Failed to get user details:', error);
            return null;
        }
    }

    getTypingUsers(sessionId) {
        const typingStates = this.typingStates.get(sessionId);
        if (!typingStates) return [];

        const now = Date.now();
        const typingUsers = [];

        for (const [userId, state] of typingStates.entries()) {
            // Consider typing state stale after 5 seconds
            if (state.isTyping && (now - state.lastUpdated) < 5000) {
                typingUsers.push(userId);
            }
        }

        return typingUsers;
    }

    async getRecentSessionActivity(sessionId, limit = 10) {
        try {
            const result = await teamRepository.client.query(`
                SELECT * FROM session_activity 
                WHERE session_id = $1 
                ORDER BY created_at DESC 
                LIMIT $2
            `, [sessionId, limit]);

            return result.rows.map(row => ({
                id: row.id,
                type: row.activity_type,
                userId: row.user_id,
                data: JSON.parse(row.activity_data || '{}'),
                createdAt: row.created_at
            }));
        } catch (error) {
            console.error('Failed to get recent session activity:', error);
            return [];
        }
    }

    async storeSharedContent(shareData) {
        try {
            await teamRepository.client.query(`
                INSERT INTO shared_content (
                    id, session_id, user_id, content, content_type, shared_at
                ) VALUES ($1, $2, $3, $4, $5, $6)
            `, [
                shareData.contentId,
                shareData.sessionId,
                shareData.userId,
                JSON.stringify(shareData.content),
                shareData.type,
                shareData.sharedAt
            ]);
        } catch (error) {
            console.error('Failed to store shared content:', error);
        }
    }

    async storeComment(commentData) {
        try {
            await teamRepository.client.query(`
                INSERT INTO content_comments (
                    id, session_id, content_id, user_id, comment, created_at
                ) VALUES ($1, $2, $3, $4, $5, $6)
            `, [
                commentData.id,
                commentData.sessionId,
                commentData.contentId,
                commentData.userId,
                commentData.comment,
                commentData.createdAt
            ]);
        } catch (error) {
            console.error('Failed to store comment:', error);
        }
    }

    async getStoredPresence(userId) {
        try {
            const result = await teamRepository.client.query(`
                SELECT * FROM user_presence WHERE user_id = $1
            `, [userId]);

            if (result.rows.length === 0) return null;

            const row = result.rows[0];
            return {
                userId: row.user_id,
                status: row.status,
                currentSession: row.current_session,
                teamId: row.team_id,
                activity: row.activity,
                lastSeen: row.last_seen,
                metadata: JSON.parse(row.metadata || '{}')
            };
        } catch (error) {
            console.error('Failed to get stored presence:', error);
            return null;
        }
    }

    async getTeamMembers(teamId) {
        try {
            const result = await teamRepository.client.query(`
                SELECT tm.user_id as id, u.display_name, u.email, tm.role
                FROM team_members tm
                JOIN users u ON tm.user_id = u.uid
                WHERE tm.team_id = $1 AND tm.status = 'active'
            `, [teamId]);

            return result.rows;
        } catch (error) {
            console.error('Failed to get team members:', error);
            return [];
        }
    }

    isUserOnline(presence) {
        const now = new Date();
        const lastSeen = new Date(presence.lastSeen);
        const timeDiff = now.getTime() - lastSeen.getTime();
        
        return timeDiff < this.presenceTimeout && presence.status === 'active';
    }

    calculateSessionDuration(session) {
        const start = new Date(session.startedAt);
        const end = new Date(session.endedAt || new Date());
        return Math.round((end.getTime() - start.getTime()) / 1000); // Duration in seconds
    }

    notifySessionParticipants(sessionId, event, data, excludeUsers = []) {
        const participants = this.sessionParticipants.get(sessionId);
        if (!participants) return;

        for (const userId of participants) {
            if (!excludeUsers.includes(userId)) {
                this.emit('session_event', {
                    sessionId,
                    userId,
                    event,
                    data
                });
            }
        }
    }

    notifyTeamMembers(teamId, event, data, excludeUsers = []) {
        this.emit('team_event', {
            teamId,
            event,
            data,
            excludeUsers
        });
    }

    startHeartbeat() {
        setInterval(() => {
            this.cleanupStalePresence();
            this.cleanupTypingStates();
        }, this.heartbeatInterval);
    }

    cleanupStalePresence() {
        const now = Date.now();
        
        for (const [userId, presence] of this.userPresence.entries()) {
            const lastSeen = new Date(presence.lastSeen).getTime();
            
            if (now - lastSeen > this.presenceTimeout) {
                this.userPresence.delete(userId);
                
                if (presence.teamId) {
                    this.notifyTeamMembers(presence.teamId, 'presence_updated', {
                        ...presence,
                        status: 'offline'
                    });
                }
            }
        }
    }

    cleanupTypingStates() {
        const now = Date.now();
        
        for (const [sessionId, typingStates] of this.typingStates.entries()) {
            let hasChanges = false;
            
            for (const [userId, state] of typingStates.entries()) {
                if (now - state.lastUpdated > 5000) { // 5 seconds timeout
                    typingStates.delete(userId);
                    hasChanges = true;
                }
            }
            
            if (hasChanges) {
                this.notifySessionParticipants(sessionId, 'typing_updated', {
                    typingUsers: this.getTypingUsers(sessionId)
                });
            }
        }
    }

    /**
     * Cleanup expired sessions - added for compatibility
     * @returns {Promise<void>}
     */
    async cleanupExpiredSessions() {
        try {
            console.log('[TeamCollaborationService] Cleaning up expired sessions...');
            
            const now = Date.now();
            const sessionTimeout = 24 * 60 * 60 * 1000; // 24 hours
            const expiredSessions = [];
            
            // Find expired sessions
            for (const [sessionId, session] of this.activeSessions.entries()) {
                const sessionAge = now - new Date(session.startedAt).getTime();
                if (sessionAge > sessionTimeout) {
                    expiredSessions.push(sessionId);
                }
            }
            
            // Clean up expired sessions
            for (const sessionId of expiredSessions) {
                this.activeSessions.delete(sessionId);
                this.sessionParticipants.delete(sessionId);
                this.typingStates.delete(sessionId);
                console.log(`[TeamCollaborationService] Cleaned up expired session: ${sessionId}`);
            }
            
            if (expiredSessions.length > 0) {
                console.log(`[TeamCollaborationService] Cleaned up ${expiredSessions.length} expired sessions`);
            }
        } catch (error) {
            console.warn('[TeamCollaborationService] Error during cleanup:', error.message);
        }
    }
}

module.exports = TeamCollaborationService;