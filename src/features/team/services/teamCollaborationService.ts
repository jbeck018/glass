/**
 * Team Collaboration Service
 * Manages real-time collaboration features including live sessions, notifications, and presence
 */

// TypeScript errors suppressed during migration
import { EventEmitter } from 'events';
import { randomUUID } from 'crypto';
import authService from '../../common/services/authService';
import type {
  CollaborationSession,
  CollaborationParticipant,
  PresenceStatus,
  TeamRole,
  SessionType,
  User,
  CollaborationMessage,
  SharedSessionAccess
} from '@mindstream/types';

// Database client interface
interface DatabaseClient {
  query(sql: string, params?: any[]): Promise<{ rows: any[] }>;
}

// Team repository interface
interface ITeamRepository {
  client: DatabaseClient;
  getUserRole?(teamId: string, userId: string): Promise<{ role: TeamRole } | null>;
  hasPermission?(teamId: string, userId: string, resource: string, action: string): Promise<boolean>;
  getTeamMembers?(teamId: string): Promise<TeamMemberData[]>;
  findById?(teamId: string): Promise<any>;
}

// Team member data interface
interface TeamMemberData {
  id: string;
  display_name: string;
  email: string;
  role: TeamRole;
}

// User details interface
interface UserDetails {
  uid: string;
  display_name: string;
  email: string;
}

// Session data for starting collaboration
interface SessionData {
  type?: SessionType;
  title?: string;
  allowComments?: boolean;
  allowEditing?: boolean;
  autoShare?: boolean;
  realTimeSync?: boolean;
  settings?: Record<string, any>;
  metadata?: Record<string, any>;
}

// Collaborative session structure
interface CollaborativeSession {
  id: string;
  teamId: string;
  creatorId: string;
  type: SessionType;
  title: string;
  settings: {
    allowComments: boolean;
    allowEditing: boolean;
    autoShare: boolean;
    realTimeSync: boolean;
    [key: string]: any;
  };
  status: 'active' | 'ended' | 'paused';
  startedAt: string;
  endedAt?: string;
  participants: string[];
  metadata: Record<string, any>;
}

// Presence data interface
interface PresenceData {
  status?: 'active' | 'idle' | 'busy' | 'offline';
  currentSession?: string | null;
  teamId?: string | null;
  activity?: string;
  metadata?: Record<string, any>;
}

// User presence interface
interface UserPresence {
  userId: string;
  status: 'active' | 'idle' | 'busy' | 'offline';
  currentSession: string | null;
  teamId: string | null;
  activity: string;
  lastSeen: string;
  metadata: Record<string, any>;
}

// Typing state interface
interface TypingState {
  isTyping: boolean;
  startedAt: number;
  lastUpdated: number;
}

// Content share data interface
interface ShareData {
  contentId: string;
  sessionId: string;
  userId: string;
  userName: string;
  content: any;
  sharedAt: string;
  type: string;
}

// Comment data interface
interface CommentData {
  id: string;
  sessionId: string;
  contentId: string;
  userId: string;
  userName: string;
  comment: string;
  createdAt: string;
}

// Participant details interface
interface ParticipantDetails {
  id: string;
  name: string;
  email: string;
  presence: string;
  joinedAt?: string;
}

// Session activity interface
interface SessionActivity {
  id: string;
  type: string;
  userId: string;
  data: Record<string, any>;
  createdAt: string;
}

// Collaboration indicators interface
interface CollaborationIndicators {
  isActive: boolean;
  sessionId?: string;
  participants: ParticipantDetails[];
  typingUsers: string[];
  recentActivity: SessionActivity[];
  sessionStarted?: string;
  settings?: Record<string, any>;
}

// Team presence entry interface
interface TeamPresenceEntry {
  id: string;
  display_name: string;
  email: string;
  role: TeamRole;
  presence: UserPresence;
  isOnline: boolean;
}

// Gracefully handle teamRepository import
let teamRepository: ITeamRepository;
try {
  teamRepository = require('../repositories/teamRepository').default;
} catch (error) {
  console.warn('[TeamCollaborationService] teamRepository not available, using stub');
  teamRepository = {
    client: {
      query: async () => ({ rows: [] })
    },
    getUserRole: async () => null,
    hasPermission: async () => false,
    getTeamMembers: async () => [],
    findById: async () => null
  };
}

export class TeamCollaborationService extends EventEmitter {
  private teamRepo: ITeamRepository;
  private sessionRepo?: any;
  private webSocketService?: any;
  private activeSessions = new Map<string, CollaborativeSession>(); // sessionId -> session data
  private userPresence = new Map<string, UserPresence>(); // userId -> presence data
  private sessionParticipants = new Map<string, Set<string>>(); // sessionId -> Set of userIds
  private typingStates = new Map<string, Map<string, TypingState>>(); // sessionId -> Map(userId -> typing state)
  private collaborationCache = new Map<string, any>();
  private heartbeatInterval = 30000; // 30 seconds
  private presenceTimeout = 60000; // 1 minute

  constructor(teamRepo?: ITeamRepository, sessionRepo?: any, webSocketService?: any) {
    super();
    
    // Use injected repositories or fallback to stubs
    this.teamRepo = teamRepo || teamRepository;
    this.sessionRepo = sessionRepo;
    this.webSocketService = webSocketService;
    
    try {
      this.startHeartbeat();
    } catch (error: any) {
      console.warn('[TeamCollaborationService] Failed to start heartbeat:', error.message);
    }
  }

  /**
   * Start a collaborative session
   * @param sessionId - Session ID
   * @param teamId - Team ID
   * @param userId - User ID starting the session
   * @param sessionData - Session configuration
   * @returns Session details
   */
  public async startCollaborativeSession(
    sessionId: string, 
    teamId: string, 
    userId: string, 
    sessionData: SessionData
  ): Promise<CollaborativeSession> {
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

      const session: CollaborativeSession = {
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
        creator: user.displayName,
        type: session.type,
        title: session.title
      });

      return session;
    } catch (error: any) {
      console.error('Failed to start collaborative session:', error);
      throw error;
    }
  }

  /**
   * Join a collaborative session
   * @param sessionId - Session ID
   * @param userId - User ID joining
   * @returns Session details with current participants
   */
  public async joinCollaborativeSession(
    sessionId: string, 
    userId: string
  ): Promise<CollaborativeSession & { currentParticipants: ParticipantDetails[] }> {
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
        userName: user.displayName,
        participants: await this.getSessionParticipantDetails(sessionId)
      }, [userId]);

      return {
        ...session,
        currentParticipants: await this.getSessionParticipantDetails(sessionId)
      };
    } catch (error: any) {
      console.error('Failed to join collaborative session:', error);
      throw error;
    }
  }

  /**
   * Leave a collaborative session
   * @param sessionId - Session ID
   * @param userId - User ID leaving
   * @returns Success status
   */
  public async leaveCollaborativeSession(sessionId: string, userId: string): Promise<boolean> {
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
    } catch (error: any) {
      console.error('Failed to leave collaborative session:', error);
      return false;
    }
  }

  /**
   * End a collaborative session
   * @param sessionId - Session ID
   * @returns Success status
   */
  public async endCollaborativeSession(sessionId: string): Promise<boolean> {
    try {
      const session = this.activeSessions.get(sessionId);
      if (!session) {
        return true; // Already ended
      }

      // Mark session as ended
      session.status = 'ended';
      session.endedAt = new Date().toISOString();

      // Update in database
      await this.teamRepo.client.query(`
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
    } catch (error: any) {
      console.error('Failed to end collaborative session:', error);
      return false;
    }
  }

  /**
   * Update typing status in session
   * @param sessionId - Session ID
   * @param userId - User ID
   * @param isTyping - Typing status
   */
  public async updateTypingStatus(sessionId: string, userId: string, isTyping: boolean): Promise<void> {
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
    } catch (error: any) {
      console.error('Failed to update typing status:', error);
    }
  }

  /**
   * Share content in real-time
   * @param sessionId - Session ID
   * @param userId - User ID sharing
   * @param content - Content to share
   */
  public async shareContent(sessionId: string, userId: string, content: any): Promise<void> {
    try {
      if (!this.sessionParticipants.get(sessionId)?.has(userId)) {
        throw new Error('User not in session');
      }

      const user = await authService.getCurrentUser();
      const shareData: ShareData = {
        contentId: randomUUID(),
        sessionId,
        userId,
        userName: user?.displayName || 'Unknown',
        content,
        sharedAt: new Date().toISOString(),
        type: content.type || 'text'
      };

      // Store content share
      await this.storeSharedContent(shareData);

      // Notify participants
      this.notifySessionParticipants(sessionId, 'content_shared', shareData, [userId]);
    } catch (error: any) {
      console.error('Failed to share content:', error);
      throw error;
    }
  }

  /**
   * Add comment to shared content
   * @param sessionId - Session ID
   * @param contentId - Content ID
   * @param userId - User ID commenting
   * @param comment - Comment text
   * @returns Comment data
   */
  public async addComment(
    sessionId: string, 
    contentId: string, 
    userId: string, 
    comment: string
  ): Promise<CommentData> {
    try {
      if (!this.sessionParticipants.get(sessionId)?.has(userId)) {
        throw new Error('User not in session');
      }

      const user = await authService.getCurrentUser();
      const commentData: CommentData = {
        id: randomUUID(),
        sessionId,
        contentId,
        userId,
        userName: user?.displayName || 'Unknown',
        comment,
        createdAt: new Date().toISOString()
      };

      // Store comment
      await this.storeComment(commentData);

      // Notify participants
      this.notifySessionParticipants(sessionId, 'comment_added', commentData, [userId]);

      return commentData;
    } catch (error: any) {
      console.error('Failed to add comment:', error);
      throw error;
    }
  }

  /**
   * Get real-time collaboration indicators
   * @param sessionId - Session ID
   * @returns Collaboration indicators
   */
  public async getCollaborationIndicators(sessionId: string): Promise<CollaborationIndicators> {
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
    } catch (error: any) {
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
   * @param userId - User ID
   * @param presenceData - Presence data
   */
  public async updateUserPresence(userId: string, presenceData: PresenceData): Promise<void> {
    try {
      const presence: UserPresence = {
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
      await this.teamRepo.client.query(`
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
    } catch (error: any) {
      console.error('Failed to update user presence:', error);
    }
  }

  /**
   * Get team presence information
   * @param teamId - Team ID
   * @returns Team member presence
   */
  public async getTeamPresence(teamId: string): Promise<TeamPresenceEntry[]> {
    try {
      const teamMembers = await this.getTeamMembers(teamId);
      const presence: TeamPresenceEntry[] = [];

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
    } catch (error: any) {
      console.error('Failed to get team presence:', error);
      return [];
    }
  }

  // Private Methods

  private async getUserTeamRole(teamId: string, userId: string): Promise<string | null> {
    try {
      const result = await this.teamRepo.client.query(`
        SELECT role FROM team_members 
        WHERE team_id = $1 AND user_id = $2 AND status = 'active'
      `, [teamId, userId]);

      return result.rows[0]?.role || null;
    } catch (error: any) {
      console.error('Failed to get user team role:', error);
      return null;
    }
  }

  private async storeCollaborativeSession(session: CollaborativeSession): Promise<void> {
    try {
      await this.teamRepo.client.query(`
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
    } catch (error: any) {
      console.error('Failed to store collaborative session:', error);
    }
  }

  private async updateSessionParticipants(sessionId: string, participants: string[]): Promise<void> {
    try {
      await this.teamRepo.client.query(`
        UPDATE collaboration_sessions 
        SET participants = $2, last_activity_at = NOW()
        WHERE id = $1
      `, [sessionId, JSON.stringify(participants)]);
    } catch (error: any) {
      console.error('Failed to update session participants:', error);
    }
  }

  private async getSessionParticipantDetails(sessionId: string): Promise<ParticipantDetails[]> {
    try {
      const participants = this.sessionParticipants.get(sessionId);
      if (!participants) return [];

      const details: ParticipantDetails[] = [];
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
    } catch (error: any) {
      console.error('Failed to get session participant details:', error);
      return [];
    }
  }

  private async getUserDetails(userId: string): Promise<UserDetails | null> {
    try {
      const result = await this.teamRepo.client.query(`
        SELECT uid, display_name, email FROM users WHERE uid = $1
      `, [userId]);

      return result.rows[0] || null;
    } catch (error: any) {
      console.error('Failed to get user details:', error);
      return null;
    }
  }

  private getTypingUsers(sessionId: string): string[] {
    const typingStates = this.typingStates.get(sessionId);
    if (!typingStates) return [];

    const now = Date.now();
    const typingUsers: string[] = [];

    for (const [userId, state] of typingStates.entries()) {
      // Consider typing state stale after 5 seconds
      if (state.isTyping && (now - state.lastUpdated) < 5000) {
        typingUsers.push(userId);
      }
    }

    return typingUsers;
  }

  private async getRecentSessionActivity(sessionId: string, limit: number = 10): Promise<SessionActivity[]> {
    try {
      const result = await this.teamRepo.client.query(`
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
    } catch (error: any) {
      console.error('Failed to get recent session activity:', error);
      return [];
    }
  }

  private async storeSharedContent(shareData: ShareData): Promise<void> {
    try {
      await this.teamRepo.client.query(`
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
    } catch (error: any) {
      console.error('Failed to store shared content:', error);
    }
  }

  private async storeComment(commentData: CommentData): Promise<void> {
    try {
      await this.teamRepo.client.query(`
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
    } catch (error: any) {
      console.error('Failed to store comment:', error);
    }
  }

  private async getStoredPresence(userId: string): Promise<UserPresence | null> {
    try {
      const result = await this.teamRepo.client.query(`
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
    } catch (error: any) {
      console.error('Failed to get stored presence:', error);
      return null;
    }
  }

  private async getTeamMembers(teamId: string): Promise<TeamMemberData[]> {
    try {
      const result = await this.teamRepo.client.query(`
        SELECT tm.user_id as id, u.display_name, u.email, tm.role
        FROM team_members tm
        JOIN users u ON tm.user_id = u.uid
        WHERE tm.team_id = $1 AND tm.status = 'active'
      `, [teamId]);

      return result.rows;
    } catch (error: any) {
      console.error('Failed to get team members:', error);
      return [];
    }
  }

  private isUserOnline(presence: UserPresence): boolean {
    const now = new Date();
    const lastSeen = new Date(presence.lastSeen);
    const timeDiff = now.getTime() - lastSeen.getTime();
    
    return timeDiff < this.presenceTimeout && presence.status === 'active';
  }

  private calculateSessionDuration(session: CollaborativeSession): number {
    const start = new Date(session.startedAt);
    const end = new Date(session.endedAt || new Date());
    return Math.round((end.getTime() - start.getTime()) / 1000); // Duration in seconds
  }

  private notifySessionParticipants(
    sessionId: string, 
    event: string, 
    data: any, 
    excludeUsers: string[] = []
  ): void {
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

  private notifyTeamMembers(
    teamId: string, 
    event: string, 
    data: any, 
    excludeUsers: string[] = []
  ): void {
    this.emit('team_event', {
      teamId,
      event,
      data,
      excludeUsers
    });
  }

  private startHeartbeat(): void {
    setInterval(() => {
      this.cleanupStalePresence();
      this.cleanupTypingStates();
    }, this.heartbeatInterval);
  }

  private cleanupStalePresence(): void {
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

  private cleanupTypingStates(): void {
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
   * Cleanup expired sessions
   */
  public async cleanupExpiredSessions(): Promise<void> {
    try {
      console.log('[TeamCollaborationService] Cleaning up expired sessions...');
      
      const now = Date.now();
      const sessionTimeout = 24 * 60 * 60 * 1000; // 24 hours
      const expiredSessions: string[] = [];
      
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
    } catch (error: any) {
      console.warn('[TeamCollaborationService] Error during cleanup:', error.message);
    }
  }

  /**
   * Get active sessions count
   */
  public getActiveSessionsCount(): number {
    return this.activeSessions.size;
  }

  /**
   * Get user presence count
   */
  public getUserPresenceCount(): number {
    return this.userPresence.size;
  }

  /**
   * Get service statistics
   */
  public getStatistics(): Record<string, any> {
    return {
      activeSessions: this.activeSessions.size,
      userPresence: this.userPresence.size,
      sessionParticipants: this.sessionParticipants.size,
      typingStates: this.typingStates.size,
      heartbeatInterval: this.heartbeatInterval,
      presenceTimeout: this.presenceTimeout
    };
  }
}

// Export singleton instance
const teamCollaborationService = new TeamCollaborationService();
export default teamCollaborationService;