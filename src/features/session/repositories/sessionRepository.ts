/**
 * Session Repository - TrailBase Implementation
 * Team-scoped session management with collaboration features
 */

import type { 
  CollaborationSession, 
  NewCollaborationSession, 
  CollaborationSessionUpdate 
} from '@mindstream/types';

const TrailBaseRepository = require('../../common/repositories/trailbase/baseRepository').default;

interface SessionData {
  title?: string;
  type?: string;
  visibility?: string;
  participants?: string[];
  collaboration_settings?: {
    real_time_editing?: boolean;
    comments_enabled?: boolean;
    annotations_enabled?: boolean;
  };
}

interface SessionRepository {
  createSession(teamId: string, userId: string, sessionData?: SessionData): Promise<CollaborationSession>;
  getTeamSessions(teamId: string, userId: string, filters?: any): Promise<CollaborationSession[]>;
  getUserSessions(teamId: string, userId: string, filters?: any): Promise<CollaborationSession[]>;
  getActiveTeamSessions(teamId: string): Promise<CollaborationSession[]>;
  addParticipant(sessionId: string, userId: string, role?: string): Promise<CollaborationSession>;
  removeParticipant(sessionId: string, userId: string): Promise<CollaborationSession>;
  updateCollaborationSettings(sessionId: string, settings: any): Promise<CollaborationSession>;
  archiveSession(sessionId: string, userId: string): Promise<CollaborationSession>;
  getSessionActivity(sessionId: string, limit?: number): Promise<any[]>;
  endSession(sessionId: string, userId: string): Promise<CollaborationSession>;
}

class SessionRepositoryImpl extends TrailBaseRepository implements SessionRepository {
  constructor(trailbaseClient: any) {
    super('sessions', trailbaseClient);
  }

  /**
   * Create a new session
   */
  async createSession(teamId: string, userId: string, sessionData: SessionData = {}): Promise<CollaborationSession> {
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
      creator_id: userId,
      team_id: teamId,
      started_at: Date.now(),
      last_activity_at: Date.now()
    });

    // Log activity
    await this.logActivity(teamId, userId, 'session_created', {
      session_id: session.id,
      session_title: session.title
    });

    return session;
  }

  /**
   * Get all team sessions with permissions filtering
   */
  async getTeamSessions(teamId: string, userId: string, filters: any = {}): Promise<CollaborationSession[]> {
    const query = this.buildQuery({
      team_id: teamId,
      status: filters.status || ['active', 'archived'],
      ...filters
    });

    const sessions = await this.findMany(query);
    
    // Filter by user permissions (can view if participant or if public)
    return sessions.filter((session: any) => 
      session.visibility === 'public' || 
      session.participants.includes(userId) ||
      session.creator_id === userId
    );
  }

  /**
   * Get sessions where user is a participant
   */
  async getUserSessions(teamId: string, userId: string, filters: any = {}): Promise<CollaborationSession[]> {
    const query = this.buildQuery({
      team_id: teamId,
      participants: { contains: userId },
      status: filters.status || ['active', 'archived'],
      ...filters
    });

    return this.findMany(query);
  }

  /**
   * Get currently active team sessions
   */
  async getActiveTeamSessions(teamId: string): Promise<CollaborationSession[]> {
    return this.findMany({
      team_id: teamId,
      status: 'active',
      ended_at: null
    });
  }

  /**
   * Add participant to session
   */
  async addParticipant(sessionId: string, userId: string, role: string = 'member'): Promise<CollaborationSession> {
    const session = await this.findById(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const updatedParticipants = [...new Set([...session.participants, userId])];
    
    const updatedSession = await this.update(sessionId, {
      participants: updatedParticipants,
      last_activity_at: Date.now()
    });

    // Log activity
    await this.logActivity(session.team_id, userId, 'participant_added', {
      session_id: sessionId,
      user_id: userId,
      role
    });

    return updatedSession;
  }

  /**
   * Remove participant from session
   */
  async removeParticipant(sessionId: string, userId: string): Promise<CollaborationSession> {
    const session = await this.findById(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const updatedParticipants = session.participants.filter((id: string) => id !== userId);
    
    const updatedSession = await this.update(sessionId, {
      participants: updatedParticipants,
      last_activity_at: Date.now()
    });

    // Log activity
    await this.logActivity(session.team_id, userId, 'participant_removed', {
      session_id: sessionId,
      user_id: userId
    });

    return updatedSession;
  }

  /**
   * Update collaboration settings
   */
  async updateCollaborationSettings(sessionId: string, settings: any): Promise<CollaborationSession> {
    const session = await this.findById(sessionId);
    if (!session) {
      throw new Error('Session not found');
    }

    const updatedSettings = {
      ...session.collaboration_settings,
      ...settings
    };

    return this.update(sessionId, {
      collaboration_settings: updatedSettings,
      last_activity_at: Date.now()
    });
  }

  /**
   * Archive a session
   */
  async archiveSession(sessionId: string, userId: string): Promise<CollaborationSession> {
    const session = await this.update(sessionId, {
      status: 'archived',
      last_activity_at: Date.now()
    });

    // Log activity
    await this.logActivity(session.team_id, userId, 'session_archived', {
      session_id: sessionId
    });

    return session;
  }

  /**
   * Get session activity log
   */
  async getSessionActivity(sessionId: string, limit: number = 50): Promise<any[]> {
    // This would typically query a separate activity log table
    // For now, return empty array as placeholder
    return [];
  }

  /**
   * End a session
   */
  async endSession(sessionId: string, userId: string): Promise<CollaborationSession> {
    const session = await this.update(sessionId, {
      status: 'completed',
      ended_at: Date.now(),
      last_activity_at: Date.now()
    });

    // Log activity
    await this.logActivity(session.team_id, userId, 'session_ended', {
      session_id: sessionId
    });

    return session;
  }

  /**
   * Log activity (helper method)
   */
  private async logActivity(teamId: string, userId: string, action: string, metadata: any): Promise<void> {
    try {
      // This would log to team_activity_logs table
      console.log(`[SessionRepository] Activity: ${action}`, { teamId, userId, metadata });
    } catch (error) {
      console.error('[SessionRepository] Failed to log activity:', error);
    }
  }

  /**
   * Build query helper
   */
  private buildQuery(filters: any): any {
    const query: any = {};
    
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null) {
        query[key] = filters[key];
      }
    });

    return query;
  }
}

export default SessionRepositoryImpl;