/**
 * Collaboration Bridge - IPC Bridge for Real-time Team Collaboration
 * Handles WebSocket connections, session sharing, live updates, and collaborative features
 * Type-safe implementation with comprehensive error handling and performance monitoring
 */

import { ipcMain, BrowserWindow, IpcMainInvokeEvent } from 'electron';
import { EventEmitter } from 'events';
import type {
  IPCChannelName,
  IPCChannelArgs,
  IPCChannelReturn,
  SessionShareData,
  NoteCreationData,
  NoteUpdateData,
  SessionNotesQuery,
  WebSocketConnectionInfo,
  RoomJoinData,
  RoomMessageData,
  TeamBroadcastData,
  PresenceUpdateData,
  SessionSyncData,
  CollaborationSession
} from '../../packages/types/src/ipc/channels';

const authService = require('../features/common/services/authService').default;
const { performance } = require('perf_hooks');

/**
 * Collaboration service interface types
 */
interface TeamCollaborationService {
  shareSessionLive(
    sessionId: string,
    teamId: string,
    userId: string,
    participantIds: string[],
    permissions: Record<string, boolean>
  ): Promise<{ collaboration_id: string; session_id: string }>;
  joinLiveSession(collaborationId: string, userId: string): Promise<{ session_id: string }>;
  leaveLiveSession(collaborationId: string, userId: string): Promise<unknown>;
  getActiveCollaborations(teamId: string): Promise<CollaborationSession[]>;
  createCollaborativeNote(
    sessionId: string,
    teamId: string,
    userId: string,
    noteData: Record<string, unknown>
  ): Promise<{ id: string; content: string; created_at: number }>;
  updateCollaborativeNote(
    noteId: string,
    userId: string,
    updates: Record<string, unknown>
  ): Promise<unknown>;
  getSessionNotes(sessionId: string, teamId: string): Promise<unknown[]>;
  endCollaboration(collaborationId: string, userId: string): Promise<unknown>;
  getUserCollaborationSessions(teamId: string, userId: string): Promise<CollaborationSession[]>;
  syncSessionData(
    sessionId: string,
    userId: string,
    syncData: Record<string, unknown>
  ): Promise<unknown>;
  getCollaborationStatistics(teamId: string): Promise<Record<string, unknown>>;
  cleanupExpiredSessions(): Promise<unknown>;
  on?(event: string, listener: (...args: unknown[]) => void): void;
}

interface TeamWebSocketService {
  handleConnection(
    ws: MockWebSocket,
    connectionInfo: Record<string, unknown>
  ): Promise<unknown>;
  joinRoom(roomId: string, userId: string, permissions: Record<string, boolean>): Promise<{ participant_count: number }>;
  leaveRoom(roomId: string, userId: string): Promise<unknown>;
  broadcastToRoom(
    roomId: string,
    message: Record<string, unknown>,
    excludeUsers: string[]
  ): Promise<unknown>;
  broadcastToTeam(
    teamId: string,
    message: Record<string, unknown>,
    excludeUsers: string[]
  ): Promise<unknown>;
  updateUserPresence(
    userId: string,
    teamId: string,
    status: string,
    metadata: Record<string, unknown>
  ): Promise<void>;
  getTeamPresence(teamId: string): Promise<Record<string, { status: string; metadata?: Record<string, unknown> }>>;
  getStatistics(): Record<string, unknown>;
  cleanup(): unknown;
  on?(event: string, listener: (...args: unknown[]) => void): void;
}

interface TeamPermissionService {
  hasPermission(
    teamId: string,
    userId: string,
    resource: string,
    action: string,
    resourceId?: string
  ): Promise<boolean>;
}

interface TeamServices {
  collaborationService: TeamCollaborationService;
  webSocketService: TeamWebSocketService;
  permissionService: TeamPermissionService;
}

/**
 * Mock WebSocket interface for IPC bridge
 */
interface MockWebSocket {
  readyState: number;
  send(data: string): void;
  close(): void;
}

// Services will be initialized from global context
let teamCollaborationService: TeamCollaborationService | null = null;
let teamWebSocketService: TeamWebSocketService | null = null;
let teamPermissionService: TeamPermissionService | null = null;

/**
 * Function to get services from global context
 */
function getTeamServices(): TeamServices {
  if (!(global as any).teamServices) {
    throw new Error('Team services not initialized. Make sure team services are initialized before using bridges.');
  }
  
  if (!teamCollaborationService) {
    const services = (global as any).teamServices;
    teamCollaborationService = services.collaborationService;
    teamWebSocketService = services.webSocketService;
    teamPermissionService = services.permissionService;
  }
  
  if (!teamCollaborationService || !teamWebSocketService || !teamPermissionService) {
    throw new Error('Required collaboration services not available');
  }
  
  return {
    teamCollaborationService,
    teamWebSocketService,
    teamPermissionService
  };
}

/**
 * Type-safe IPC handler registration for collaboration operations
 */
type CollaborationIPCHandler<T extends IPCChannelName> = (
  event: IpcMainInvokeEvent,
  ...args: IPCChannelArgs<T>
) => Promise<IPCChannelReturn<T>> | IPCChannelReturn<T>;

/**
 * Register a type-safe collaboration IPC handler
 */
function registerCollaborationHandler<T extends IPCChannelName>(
  channel: T,
  handler: CollaborationIPCHandler<T>
): void {
  ipcMain.handle(channel, handler);
}

/**
 * Broadcast collaboration event to all renderer windows
 */
function broadcastCollaborationEvent(channel: string, data: unknown): void {
  BrowserWindow.getAllWindows().forEach(win => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, data);
    }
  });
}

/**
 * Collaboration Bridge Interface
 */
interface ICollaborationBridge {
  events: EventEmitter;
  initialize(): Promise<void>;
  isInitialized(): boolean;
  getStatus(): Record<string, unknown>;
}

/**
 * Collaboration Bridge Implementation
 */
class CollaborationBridge implements ICollaborationBridge {
  public readonly events: EventEmitter;
  private initialized = false;

  constructor() {
    this.events = new EventEmitter();
  }

  /**
   * Initialize collaboration IPC handlers
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      console.warn('[CollaborationBridge] Already initialized');
      return;
    }

    console.log('[CollaborationBridge] Initializing collaboration IPC handlers...');
    
    // Initialize service references
    try {
      getTeamServices();
      console.log('[CollaborationBridge] Team services loaded successfully');
    } catch (error) {
      console.warn('[CollaborationBridge] Team services not yet available, will retry on first use:', (error as Error).message);
    }

    try {
      this.registerSessionCollaborationHandlers();
      this.registerCollaborativeNotesHandlers();
      this.registerWebSocketHandlers();
      this.registerPresenceHandlers();
      this.registerStatisticsHandlers();
      this.registerSessionManagementHandlers();
      this.registerUtilityHandlers();
      this.setupEventListeners();

      this.initialized = true;
      console.log('[CollaborationBridge] Collaboration IPC handlers initialized successfully.');
    } catch (error) {
      console.error('[CollaborationBridge] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Register session collaboration IPC handlers
   */
  private registerSessionCollaborationHandlers(): void {
    // Share session
    registerCollaborationHandler('collaboration:share-session', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to share session');
        }

        if (!data.sessionId || !data.teamId || !Array.isArray(data.participantIds)) {
          throw new Error('Session ID, team ID, and participant IDs are required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const result = await tcs.shareSessionLive(
          data.sessionId, data.teamId, currentUserId, data.participantIds, data.permissions || {}
        );
        
        // Broadcast session sharing to all participants
        broadcastCollaborationEvent('collaboration:session-shared', {
          session_id: data.sessionId,
          team_id: data.teamId,
          collaboration_id: result.collaboration_id,
          participants: data.participantIds,
          shared_by: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Session shared successfully in ${duration.toFixed(2)}ms`);
        
        return result;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to share session:', error);
        throw error;
      }
    });

    // Join session
    registerCollaborationHandler('collaboration:join-session', async (event, collaborationId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to join collaboration');
        }

        if (!collaborationId) {
          throw new Error('Collaboration ID is required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const result = await tcs.joinLiveSession(collaborationId, currentUserId);
        
        // Broadcast participant join to all session participants
        broadcastCollaborationEvent('collaboration:participant-joined', {
          collaboration_id: collaborationId,
          user_id: currentUserId,
          session_id: result.session_id
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Joined collaboration successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[CollaborationBridge] Failed to join collaboration:', error);
        throw error;
      }
    });

    // Leave session
    registerCollaborationHandler('collaboration:leave-session', async (event, collaborationId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to leave collaboration');
        }

        if (!collaborationId) {
          throw new Error('Collaboration ID is required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const result = await tcs.leaveLiveSession(collaborationId, currentUserId);
        
        // Broadcast participant leave to all session participants
        broadcastCollaborationEvent('collaboration:participant-left', {
          collaboration_id: collaborationId,
          user_id: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Left collaboration successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[CollaborationBridge] Failed to leave collaboration:', error);
        throw error;
      }
    });

    // Get active sessions
    registerCollaborationHandler('collaboration:get-active-sessions', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get active sessions');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamCollaborationService: tcs, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to view team sessions');
        }

        const sessions = await tcs.getActiveCollaborations(teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Retrieved ${sessions.length} active sessions in ${duration.toFixed(2)}ms`);
        
        return sessions;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get active sessions:', error);
        throw error;
      }
    });
  }

  /**
   * Register collaborative notes IPC handlers
   */
  private registerCollaborativeNotesHandlers(): void {
    // Create note
    registerCollaborationHandler('collaboration:create-note', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to create note');
        }

        if (!data.sessionId || !data.teamId || !data.noteData) {
          throw new Error('Session ID, team ID, and note data are required');
        }

        const { teamCollaborationService: tcs, teamPermissionService: tps } = getTeamServices();
        
        // Check session access permission
        const hasAccess = await tps.hasPermission(
          data.teamId, currentUserId, 'sessions', 'read', data.sessionId
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to create notes for this session');
        }

        const note = await tcs.createCollaborativeNote(
          data.sessionId, data.teamId, currentUserId, data.noteData
        );
        
        // Broadcast note creation to all session participants
        broadcastCollaborationEvent('collaboration:note-created', {
          session_id: data.sessionId,
          team_id: data.teamId,
          note: note,
          created_by: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Note created successfully in ${duration.toFixed(2)}ms`);
        
        return note;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to create note:', error);
        throw error;
      }
    });

    // Update note
    registerCollaborationHandler('collaboration:update-note', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update note');
        }

        if (!data.noteId || !data.updates) {
          throw new Error('Note ID and updates are required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const updatedNote = await tcs.updateCollaborativeNote(
          data.noteId, currentUserId, data.updates
        );
        
        // Broadcast note update to all session participants
        broadcastCollaborationEvent('collaboration:note-updated', {
          note_id: data.noteId,
          updates: data.updates,
          updated_by: currentUserId,
          timestamp: new Date().toISOString()
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Note updated successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[CollaborationBridge] Failed to update note:', error);
        throw error;
      }
    });

    // Get session notes
    registerCollaborationHandler('collaboration:get-session-notes', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get notes');
        }

        if (!data.sessionId || !data.teamId) {
          throw new Error('Session ID and team ID are required');
        }

        const { teamCollaborationService: tcs, teamPermissionService: tps } = getTeamServices();
        
        // Check session access permission
        const hasAccess = await tps.hasPermission(
          data.teamId, currentUserId, 'sessions', 'read', data.sessionId
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to view session notes');
        }

        const notes = await tcs.getSessionNotes(data.sessionId, data.teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Retrieved ${notes.length} notes in ${duration.toFixed(2)}ms`);
        
        return notes;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get session notes:', error);
        throw error;
      }
    });
  }

  /**
   * Register WebSocket management IPC handlers
   */
  private registerWebSocketHandlers(): void {
    // Connect WebSocket
    registerCollaborationHandler('collaboration:connect-websocket', async (event, connectionInfo) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to establish WebSocket connection');
        }

        // Create mock WebSocket connection for IPC bridge
        const mockWs: MockWebSocket = {
          readyState: 1, // OPEN
          send: (data: string) => {
            // Broadcast to all windows
            broadcastCollaborationEvent('collaboration:websocket-message', JSON.parse(data));
          },
          close: () => {}
        };

        const { teamWebSocketService: tws } = getTeamServices();
        const result = await tws.handleConnection(mockWs, {
          ...connectionInfo,
          userId: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] WebSocket connected successfully in ${duration.toFixed(2)}ms`);
        
        return result;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to connect WebSocket:', error);
        throw error;
      }
    });

    // Join room
    registerCollaborationHandler('collaboration:join-room', async (event, data) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to join room');
        }

        if (!data.roomId) {
          throw new Error('Room ID is required');
        }

        const { teamWebSocketService: tws } = getTeamServices();
        const result = await tws.joinRoom(data.roomId, currentUserId, data.permissions || {});
        
        // Broadcast room join to all windows
        broadcastCollaborationEvent('collaboration:room-joined', {
          room_id: data.roomId,
          user_id: currentUserId,
          participant_count: result.participant_count
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Joined room successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[CollaborationBridge] Failed to join room:', error);
        throw error;
      }
    });

    // Leave room
    registerCollaborationHandler('collaboration:leave-room', async (event, roomId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to leave room');
        }

        if (!roomId) {
          throw new Error('Room ID is required');
        }

        const { teamWebSocketService: tws } = getTeamServices();
        const result = await tws.leaveRoom(roomId, currentUserId);
        
        // Broadcast room leave to all windows
        broadcastCollaborationEvent('collaboration:room-left', {
          room_id: roomId,
          user_id: currentUserId
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Left room successfully in ${duration.toFixed(2)}ms`);
      } catch (error) {
        console.error('[CollaborationBridge] Failed to leave room:', error);
        throw error;
      }
    });

    // Send room message
    registerCollaborationHandler('collaboration:send-room-message', async (event, data) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to send message');
        }

        if (!data.roomId || !data.message) {
          throw new Error('Room ID and message are required');
        }

        const { teamWebSocketService: tws } = getTeamServices();
        const result = await tws.broadcastToRoom(data.roomId, {
          type: 'room_message',
          content: data.message.content,
          from_user: currentUserId
        }, [currentUserId]);
        
        return result;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to send room message:', error);
        throw error;
      }
    });

    // Broadcast to team
    registerCollaborationHandler('collaboration:broadcast-to-team', async (event, data) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to broadcast message');
        }

        if (!data.teamId || !data.message) {
          throw new Error('Team ID and message are required');
        }

        const { teamWebSocketService: tws, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          data.teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to broadcast to team');
        }

        const result = await tws.broadcastToTeam(data.teamId, {
          type: 'team_message',
          content: data.message.content,
          from_user: currentUserId
        }, data.excludeUsers || []);
        
        return result;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to broadcast to team:', error);
        throw error;
      }
    });
  }

  /**
   * Register presence management IPC handlers
   */
  private registerPresenceHandlers(): void {
    // Update presence
    registerCollaborationHandler('collaboration:update-presence', async (event, data) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update presence');
        }

        if (!data.teamId || !data.status) {
          throw new Error('Team ID and status are required');
        }

        const { teamWebSocketService: tws } = getTeamServices();
        await tws.updateUserPresence(currentUserId, data.teamId, data.status, data.metadata || {});
        
        // Broadcast presence update to all windows
        broadcastCollaborationEvent('collaboration:presence-updated', {
          user_id: currentUserId,
          team_id: data.teamId,
          status: data.status,
          metadata: data.metadata,
          timestamp: new Date().toISOString()
        });
      } catch (error) {
        console.error('[CollaborationBridge] Failed to update presence:', error);
        throw error;
      }
    });

    // Get team presence
    registerCollaborationHandler('collaboration:get-team-presence', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get team presence');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamWebSocketService: tws, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to view team presence');
        }

        const presence = await tws.getTeamPresence(teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Retrieved team presence in ${duration.toFixed(2)}ms`);
        
        return presence;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get team presence:', error);
        throw error;
      }
    });
  }

  /**
   * Register statistics IPC handlers
   */
  private registerStatisticsHandlers(): void {
    // Get statistics
    registerCollaborationHandler('collaboration:get-statistics', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get statistics');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamWebSocketService: tws, teamCollaborationService: tcs, teamPermissionService: tps } = getTeamServices();
        
        // Check analytics permission
        const hasPermission = await tps.hasPermission(
          teamId, currentUserId, 'analytics', 'read'
        );
        
        if (!hasPermission) {
          throw new Error('Insufficient permissions to view collaboration statistics');
        }

        const wsStats = tws.getStatistics();
        const collabStats = await tcs.getCollaborationStatistics(teamId);
        
        const combinedStats = {
          websocket: wsStats,
          collaboration: collabStats,
          generated_at: new Date().toISOString()
        };

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Retrieved collaboration statistics in ${duration.toFixed(2)}ms`);
        
        return combinedStats;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get collaboration statistics:', error);
        throw error;
      }
    });
  }

  /**
   * Register session management IPC handlers
   */
  private registerSessionManagementHandlers(): void {
    // Get user sessions
    registerCollaborationHandler('collaboration:get-user-sessions', async (event, teamId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get sessions');
        }

        if (!teamId) {
          throw new Error('Team ID is required');
        }

        const { teamCollaborationService: tcs, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to view team sessions');
        }

        const sessions = await tcs.getUserCollaborationSessions(teamId, currentUserId);
        
        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Retrieved ${sessions.length} user sessions in ${duration.toFixed(2)}ms`);
        
        return sessions;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get user sessions:', error);
        throw error;
      }
    });

    // End session
    registerCollaborationHandler('collaboration:end-session', async (event, collaborationId) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to end session');
        }

        if (!collaborationId) {
          throw new Error('Collaboration ID is required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const result = await tcs.endCollaboration(collaborationId, currentUserId);
        
        // Broadcast session end to all participants
        broadcastCollaborationEvent('collaboration:session-ended', {
          collaboration_id: collaborationId,
          ended_by: currentUserId,
          timestamp: new Date().toISOString()
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Session ended successfully in ${duration.toFixed(2)}ms`);
        
        return result;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to end session:', error);
        throw error;
      }
    });

    // Sync session data
    registerCollaborationHandler('collaboration:sync-session-data', async (event, data) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to sync data');
        }

        if (!data.sessionId || !data.syncData) {
          throw new Error('Session ID and sync data are required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const result = await tcs.syncSessionData(data.sessionId, currentUserId, data.syncData);
        
        // Broadcast sync update to all session participants
        broadcastCollaborationEvent('collaboration:session-synced', {
          session_id: data.sessionId,
          sync_data: data.syncData,
          synced_by: currentUserId,
          timestamp: new Date().toISOString()
        });
        
        return result;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to sync session data:', error);
        throw error;
      }
    });
  }

  /**
   * Register utility IPC handlers
   */
  private registerUtilityHandlers(): void {
    // Handle errors
    registerCollaborationHandler('collaboration:handle-error', async (event, errorData) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        
        console.error('[CollaborationBridge] Collaboration error reported:', {
          user_id: currentUserId,
          error_data: errorData,
          timestamp: new Date().toISOString()
        });

        // Log error for monitoring and analytics
        return { logged: true };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to handle error:', error);
        throw error;
      }
    });

    // Cleanup
    registerCollaborationHandler('collaboration:cleanup', async (event) => {
      const startTime = performance.now();
      try {
        const { teamWebSocketService: tws, teamCollaborationService: tcs } = getTeamServices();
        const wsCleanup = tws.cleanup();
        const collabCleanup = await tcs.cleanupExpiredSessions();
        
        const result = {
          websocket_cleanup: wsCleanup,
          collaboration_cleanup: collabCleanup,
          timestamp: new Date().toISOString()
        };

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Cleanup completed in ${duration.toFixed(2)}ms`);
        
        return result;
      } catch (error) {
        console.error('[CollaborationBridge] Failed to cleanup:', error);
        throw error;
      }
    });
  }

  /**
   * Setup event listeners for collaboration service events
   */
  private setupEventListeners(): void {
    try {
      const { teamCollaborationService: tcs, teamWebSocketService: tws } = getTeamServices();
      
      // Collaboration service events
      if (tcs && tcs.on) {
        tcs.on('collaboration-started', (data: unknown) => {
          broadcastCollaborationEvent('collaboration:collaboration-started', data);
        });

        tcs.on('participant-joined', (data: unknown) => {
          broadcastCollaborationEvent('collaboration:participant-joined', data);
        });

        tcs.on('participant-left', (data: unknown) => {
          broadcastCollaborationEvent('collaboration:participant-left', data);
        });

        tcs.on('session-updated', (data: unknown) => {
          broadcastCollaborationEvent('collaboration:session-updated', data);
        });
      }

      // WebSocket service events
      if (tws && tws.on) {
        tws.on('presence_changed', (presence: unknown) => {
          broadcastCollaborationEvent('collaboration:presence-changed', presence);
        });

        tws.on('message', ({ connection, message }: { connection: { userId: string }; message: unknown }) => {
          broadcastCollaborationEvent('collaboration:websocket-message', {
            from: connection.userId,
            message: message,
            timestamp: new Date().toISOString()
          });
        });
      }
    } catch (error) {
      console.warn('[CollaborationBridge] Could not setup event listeners:', (error as Error).message);
    }
  }

  /**
   * Check if the bridge is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get bridge status information
   */
  getStatus(): Record<string, unknown> {
    return {
      initialized: this.initialized,
      services_available: {
        collaboration: !!teamCollaborationService,
        websocket: !!teamWebSocketService,
        permission: !!teamPermissionService
      },
      global_services: !!(global as any).teamServices,
      event_listeners: this.events.listenerCount('*')
    };
  }
}

// Create and export singleton instance
const collaborationBridge = new CollaborationBridge();

export default collaborationBridge;
export { CollaborationBridge, type ICollaborationBridge };

// Legacy CommonJS export for backward compatibility
module.exports = collaborationBridge;