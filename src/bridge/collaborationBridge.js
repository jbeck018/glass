// src/bridge/collaborationBridge.js
const { ipcMain, BrowserWindow } = require('electron');
const authService = require('../features/common/services/authService').default;
const { performance } = require('perf_hooks');
const EventEmitter = require('events');

// Services will be initialized from global context
let teamCollaborationService = null;
let teamWebSocketService = null;
let teamPermissionService = null;

// Function to get services from global context
function getTeamServices() {
    if (!global.teamServices) {
        throw new Error('Team services not initialized. Make sure team services are initialized before using bridges.');
    }
    
    if (!teamCollaborationService) {
        teamCollaborationService = global.teamServices.collaborationService;
        teamWebSocketService = global.teamServices.webSocketService;
        teamPermissionService = global.teamServices.permissionService;
    }
    
    return { teamCollaborationService, teamWebSocketService, teamPermissionService };
}

/**
 * Collaboration Bridge - IPC Bridge for Real-time Team Collaboration
 * Handles WebSocket connections, session sharing, live updates, and collaborative features
 * Follows existing bridge patterns with comprehensive error handling and performance monitoring
 */
module.exports = {
  // Internal event emitter for handling WebSocket events
  events: new EventEmitter(),

  initialize() {
    console.log('[CollaborationBridge] Initializing collaboration IPC handlers...');
    
    // Initialize service references
    try {
        getTeamServices();
        console.log('[CollaborationBridge] Team services loaded successfully');
    } catch (error) {
        console.warn('[CollaborationBridge] Team services not yet available, will retry on first use:', error.message);
    }

    // ========== SESSION COLLABORATION ==========

    /**
     * Share session with team members in real-time
     * @param {string} sessionId - Session ID to share
     * @param {string} teamId - Team ID
     * @param {Array} participantIds - Array of user IDs to invite
     * @param {Object} permissions - Collaboration permissions
     * @returns {Promise<Object>} Sharing result
     */
    ipcMain.handle('collaboration:share-session', async (event, { sessionId, teamId, participantIds, permissions = {} }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to share session');
        }

        if (!sessionId || !teamId || !Array.isArray(participantIds)) {
          throw new Error('Session ID, team ID, and participant IDs are required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const result = await tcs.shareSessionLive(
          sessionId, teamId, currentUserId, participantIds, permissions
        );
        
        // Broadcast session sharing to all participants
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:session-shared', {
              session_id: sessionId,
              team_id: teamId,
              collaboration_id: result.collaboration_id,
              participants: participantIds,
              shared_by: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Session shared successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to share session:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Join live session collaboration
     * @param {string} collaborationId - Collaboration ID
     * @returns {Promise<Object>} Join result
     */
    ipcMain.handle('collaboration:join-session', async (event, collaborationId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:participant-joined', {
              collaboration_id: collaborationId,
              user_id: currentUserId,
              session_id: result.session_id
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Joined collaboration successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to join collaboration:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Leave live session collaboration
     * @param {string} collaborationId - Collaboration ID
     * @returns {Promise<Object>} Leave result
     */
    ipcMain.handle('collaboration:leave-session', async (event, collaborationId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:participant-left', {
              collaboration_id: collaborationId,
              user_id: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Left collaboration successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to leave collaboration:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get active collaboration sessions
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Active sessions result
     */
    ipcMain.handle('collaboration:get-active-sessions', async (event, teamId) => {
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
        
        return { success: true, data: sessions };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get active sessions:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== COLLABORATIVE NOTES ==========

    /**
     * Create collaborative note
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @param {Object} noteData - Note data
     * @returns {Promise<Object>} Creation result
     */
    ipcMain.handle('collaboration:create-note', async (event, { sessionId, teamId, noteData }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to create note');
        }

        if (!sessionId || !teamId || !noteData) {
          throw new Error('Session ID, team ID, and note data are required');
        }

        const { teamCollaborationService: tcs, teamPermissionService: tps } = getTeamServices();
        
        // Check session access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'sessions', 'read', sessionId
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to create notes for this session');
        }

        const note = await tcs.createCollaborativeNote(
          sessionId, teamId, currentUserId, noteData
        );
        
        // Broadcast note creation to all session participants
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:note-created', {
              session_id: sessionId,
              team_id: teamId,
              note: note,
              created_by: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Note created successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: note };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to create note:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Update collaborative note
     * @param {string} noteId - Note ID
     * @param {Object} updates - Note updates
     * @returns {Promise<Object>} Update result
     */
    ipcMain.handle('collaboration:update-note', async (event, { noteId, updates }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update note');
        }

        if (!noteId || !updates) {
          throw new Error('Note ID and updates are required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const updatedNote = await tcs.updateCollaborativeNote(
          noteId, currentUserId, updates
        );
        
        // Broadcast note update to all session participants
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:note-updated', {
              note_id: noteId,
              updates: updates,
              updated_by: currentUserId,
              timestamp: new Date().toISOString()
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Note updated successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: updatedNote };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to update note:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get collaborative notes for session
     * @param {string} sessionId - Session ID
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Notes result
     */
    ipcMain.handle('collaboration:get-session-notes', async (event, { sessionId, teamId }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to get notes');
        }

        if (!sessionId || !teamId) {
          throw new Error('Session ID and team ID are required');
        }

        const { teamCollaborationService: tcs, teamPermissionService: tps } = getTeamServices();
        
        // Check session access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'sessions', 'read', sessionId
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to view session notes');
        }

        const notes = await tcs.getSessionNotes(sessionId, teamId);
        
        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Retrieved ${notes.length} notes in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: notes };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get session notes:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== WEBSOCKET MANAGEMENT ==========

    /**
     * Establish WebSocket connection for real-time collaboration
     * @param {Object} connectionInfo - Connection metadata
     * @returns {Promise<Object>} Connection result
     */
    ipcMain.handle('collaboration:connect-websocket', async (event, connectionInfo) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to establish WebSocket connection');
        }

        // Create mock WebSocket connection for IPC bridge
        // In a real implementation, this would integrate with a WebSocket server
        const mockWs = {
          readyState: 1, // OPEN
          send: (data) => {
            // Broadcast to all windows
            BrowserWindow.getAllWindows().forEach(win => {
              if (win && !win.isDestroyed()) {
                win.webContents.send('collaboration:websocket-message', JSON.parse(data));
              }
            });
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
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to connect WebSocket:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Join collaboration room
     * @param {string} roomId - Room identifier
     * @param {Object} permissions - Room permissions
     * @returns {Promise<Object>} Join result
     */
    ipcMain.handle('collaboration:join-room', async (event, { roomId, permissions = {} }) => {
      const startTime = performance.now();
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to join room');
        }

        if (!roomId) {
          throw new Error('Room ID is required');
        }

        const { teamWebSocketService: tws } = getTeamServices();
        const result = await tws.joinRoom(roomId, currentUserId, permissions);
        
        // Broadcast room join to all windows
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:room-joined', {
              room_id: roomId,
              user_id: currentUserId,
              participant_count: result.participant_count
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Joined room successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to join room:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Leave collaboration room
     * @param {string} roomId - Room identifier
     * @returns {Promise<Object>} Leave result
     */
    ipcMain.handle('collaboration:leave-room', async (event, roomId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:room-left', {
              room_id: roomId,
              user_id: currentUserId
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Left room successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to leave room:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Send message to collaboration room
     * @param {string} roomId - Room identifier
     * @param {Object} message - Message to send
     * @returns {Promise<Object>} Send result
     */
    ipcMain.handle('collaboration:send-room-message', async (event, { roomId, message }) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to send message');
        }

        if (!roomId || !message) {
          throw new Error('Room ID and message are required');
        }

        const { teamWebSocketService: tws } = getTeamServices();
        const result = await tws.broadcastToRoom(roomId, {
          type: 'room_message',
          data: message,
          from_user: currentUserId
        }, [currentUserId]);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to send room message:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Broadcast message to team
     * @param {string} teamId - Team ID
     * @param {Object} message - Message to broadcast
     * @param {Array} excludeUsers - Users to exclude from broadcast
     * @returns {Promise<Object>} Broadcast result
     */
    ipcMain.handle('collaboration:broadcast-to-team', async (event, { teamId, message, excludeUsers = [] }) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to broadcast message');
        }

        if (!teamId || !message) {
          throw new Error('Team ID and message are required');
        }

        const { teamWebSocketService: tws, teamPermissionService: tps } = getTeamServices();
        
        // Check team access permission
        const hasAccess = await tps.hasPermission(
          teamId, currentUserId, 'team', 'read'
        );
        
        if (!hasAccess) {
          throw new Error('Insufficient permissions to broadcast to team');
        }

        const result = await tws.broadcastToTeam(teamId, {
          type: 'team_message',
          data: message,
          from_user: currentUserId
        }, excludeUsers);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to broadcast to team:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== PRESENCE MANAGEMENT ==========

    /**
     * Update user presence status
     * @param {string} teamId - Team ID
     * @param {string} status - Presence status
     * @param {Object} metadata - Additional presence metadata
     * @returns {Promise<Object>} Update result
     */
    ipcMain.handle('collaboration:update-presence', async (event, { teamId, status, metadata = {} }) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to update presence');
        }

        if (!teamId || !status) {
          throw new Error('Team ID and status are required');
        }

        const { teamWebSocketService: tws } = getTeamServices();
        await tws.updateUserPresence(currentUserId, teamId, status, metadata);
        
        // Broadcast presence update to all windows
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:presence-updated', {
              user_id: currentUserId,
              team_id: teamId,
              status: status,
              metadata: metadata,
              timestamp: new Date().toISOString()
            });
          }
        });
        
        return { success: true };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to update presence:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Get team member presence status
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Presence result
     */
    ipcMain.handle('collaboration:get-team-presence', async (event, teamId) => {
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
        
        return { success: true, data: presence };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get team presence:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== COLLABORATION STATISTICS ==========

    /**
     * Get collaboration statistics
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Statistics result
     */
    ipcMain.handle('collaboration:get-statistics', async (event, teamId) => {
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
        
        return { success: true, data: combinedStats };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get collaboration statistics:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== SESSION MANAGEMENT ==========

    /**
     * Get user's collaboration sessions
     * @param {string} teamId - Team ID
     * @returns {Promise<Object>} Sessions result
     */
    ipcMain.handle('collaboration:get-user-sessions', async (event, teamId) => {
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
        
        return { success: true, data: sessions };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to get user sessions:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * End collaboration session
     * @param {string} collaborationId - Collaboration ID
     * @returns {Promise<Object>} End result
     */
    ipcMain.handle('collaboration:end-session', async (event, collaborationId) => {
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
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:session-ended', {
              collaboration_id: collaborationId,
              ended_by: currentUserId,
              timestamp: new Date().toISOString()
            });
          }
        });

        const duration = performance.now() - startTime;
        console.log(`[CollaborationBridge] Session ended successfully in ${duration.toFixed(2)}ms`);
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to end session:', error);
        return { success: false, error: error.message };
      }
    });

    // ========== REAL-TIME SYNC ==========

    /**
     * Sync session data in real-time
     * @param {string} sessionId - Session ID
     * @param {Object} syncData - Data to sync
     * @returns {Promise<Object>} Sync result
     */
    ipcMain.handle('collaboration:sync-session-data', async (event, { sessionId, syncData }) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        if (!currentUserId) {
          throw new Error('Authentication required to sync data');
        }

        if (!sessionId || !syncData) {
          throw new Error('Session ID and sync data are required');
        }

        const { teamCollaborationService: tcs } = getTeamServices();
        const result = await tcs.syncSessionData(sessionId, currentUserId, syncData);
        
        // Broadcast sync update to all session participants
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:session-synced', {
              session_id: sessionId,
              sync_data: syncData,
              synced_by: currentUserId,
              timestamp: new Date().toISOString()
            });
          }
        });
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to sync session data:', error);
        return { success: false, error: error.message };
      }
    });

    // Setup event listeners for collaboration service events
    if (teamCollaborationService.on) {
      teamCollaborationService.on('collaboration-started', (data) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:collaboration-started', data);
          }
        });
      });

      teamCollaborationService.on('participant-joined', (data) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:participant-joined', data);
          }
        });
      });

      teamCollaborationService.on('participant-left', (data) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:participant-left', data);
          }
        });
      });

      teamCollaborationService.on('session-updated', (data) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:session-updated', data);
          }
        });
      });
    }

    // Setup event listeners for WebSocket service events
    if (teamWebSocketService.on) {
      teamWebSocketService.on('presence_changed', (presence) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:presence-changed', presence);
          }
        });
      });

      teamWebSocketService.on('message', ({ connection, message }) => {
        BrowserWindow.getAllWindows().forEach(win => {
          if (win && !win.isDestroyed()) {
            win.webContents.send('collaboration:websocket-message', {
              from: connection.userId,
              message: message,
              timestamp: new Date().toISOString()
            });
          }
        });
      });
    }

    // ========== ERROR HANDLING & MONITORING ==========

    /**
     * Handle collaboration errors
     * @param {Object} errorData - Error information
     * @returns {Promise<Object>} Error handling result
     */
    ipcMain.handle('collaboration:handle-error', async (event, errorData) => {
      try {
        const currentUserId = authService.getCurrentUserId();
        
        console.error('[CollaborationBridge] Collaboration error reported:', {
          user_id: currentUserId,
          error_data: errorData,
          timestamp: new Date().toISOString()
        });

        // Log error for monitoring and analytics
        // In production, this would integrate with error tracking services
        
        return { success: true, logged: true };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to handle error:', error);
        return { success: false, error: error.message };
      }
    });

    /**
     * Cleanup expired collaboration data
     * @returns {Promise<Object>} Cleanup result
     */
    ipcMain.handle('collaboration:cleanup', async (event) => {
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
        
        return { success: true, data: result };
      } catch (error) {
        console.error('[CollaborationBridge] Failed to cleanup:', error);
        return { success: false, error: error.message };
      }
    });

    console.log('[CollaborationBridge] Collaboration IPC handlers initialized successfully.');
  }
};