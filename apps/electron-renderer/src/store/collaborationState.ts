import { proxy, subscribe } from 'valtio';
import { subscribeKey } from 'valtio/utils';

export interface CollaborationMessage {
  id: string;
  type: 'user_joined' | 'user_left' | 'note_created' | 'note_updated' | 'session_shared' | 'session_ended' | 'transcript_update';
  userId: string;
  userName: string;
  timestamp: number;
  data?: Record<string, unknown>;
}

export interface ActiveSession {
  id: string;
  name: string;
  teamId: string;
  ownerId: string;
  participants: string[];
  isActive: boolean;
  startedAt: number;
  endedAt?: number;
}

export interface CollaborativeNote {
  id: string;
  sessionId: string;
  teamId: string;
  title: string;
  content: string;
  authorId: string;
  createdAt: number;
  updatedAt: number;
  metadata?: Record<string, unknown>;
}

export interface OnlineUser {
  id: string;
  name: string;
  email: string;
  avatar?: string;
  status: 'online' | 'away' | 'busy' | 'offline';
  lastSeen: number;
  currentSession?: string;
}

export interface CollaborationState {
  // Connection status
  isConnected: boolean;
  connectionStatus: 'connecting' | 'connected' | 'disconnected' | 'reconnecting';
  lastConnectionAttempt: number;
  
  // Active sessions
  activeSessions: ActiveSession[];
  currentSessionId: string | null;
  
  // Real-time messages
  messages: CollaborationMessage[];
  unreadMessageCount: number;
  
  // Collaborative notes
  notes: CollaborativeNote[];
  activeNoteId: string | null;
  
  // Online users
  onlineUsers: OnlineUser[];
  
  // Real-time updates
  isReceivingUpdates: boolean;
  lastUpdateTimestamp: number;
  
  // UI state
  showNotificationPanel: boolean;
  showActiveUsers: boolean;
  notificationPermission: NotificationPermission;
  
  // WebSocket state
  websocketUrl: string | null;
  reconnectAttempts: number;
  maxReconnectAttempts: number;
  reconnectDelay: number;
}

// Default state
export const collaborationState = proxy<CollaborationState>({
  // Connection status
  isConnected: false,
  connectionStatus: 'disconnected',
  lastConnectionAttempt: 0,
  
  // Active sessions
  activeSessions: [],
  currentSessionId: null,
  
  // Real-time messages
  messages: [],
  unreadMessageCount: 0,
  
  // Collaborative notes
  notes: [],
  activeNoteId: null,
  
  // Online users
  onlineUsers: [],
  
  // Real-time updates
  isReceivingUpdates: false,
  lastUpdateTimestamp: 0,
  
  // UI state
  showNotificationPanel: false,
  showActiveUsers: false,
  notificationPermission: 'default',
  
  // WebSocket state
  websocketUrl: null,
  reconnectAttempts: 0,
  maxReconnectAttempts: 5,
  reconnectDelay: 1000,
});

// Actions for collaboration state
export const collaborationActions = {
  // Connection management
  setConnectionStatus: (status: CollaborationState['connectionStatus']) => {
    collaborationState.connectionStatus = status;
    collaborationState.isConnected = status === 'connected';
    collaborationState.lastConnectionAttempt = Date.now();
  },
  
  setWebSocketUrl: (url: string) => {
    collaborationState.websocketUrl = url;
  },
  
  incrementReconnectAttempts: () => {
    collaborationState.reconnectAttempts += 1;
  },
  
  resetReconnectAttempts: () => {
    collaborationState.reconnectAttempts = 0;
  },
  
  // Session management
  setActiveSessions: (sessions: ActiveSession[]) => {
    collaborationState.activeSessions = sessions;
  },
  
  addActiveSession: (session: ActiveSession) => {
    const existingIndex = collaborationState.activeSessions.findIndex(s => s.id === session.id);
    if (existingIndex >= 0) {
      collaborationState.activeSessions[existingIndex] = session;
    } else {
      collaborationState.activeSessions.push(session);
    }
  },
  
  removeActiveSession: (sessionId: string) => {
    const index = collaborationState.activeSessions.findIndex(s => s.id === sessionId);
    if (index >= 0) {
      collaborationState.activeSessions.splice(index, 1);
    }
  },
  
  setCurrentSession: (sessionId: string | null) => {
    collaborationState.currentSessionId = sessionId;
  },
  
  // Message management
  addMessage: (message: CollaborationMessage) => {
    collaborationState.messages.push(message);
    collaborationState.unreadMessageCount += 1;
    collaborationState.lastUpdateTimestamp = Date.now();
    
    // Keep only last 100 messages for performance
    if (collaborationState.messages.length > 100) {
      collaborationState.messages.splice(0, collaborationState.messages.length - 100);
    }
  },
  
  markMessagesAsRead: () => {
    collaborationState.unreadMessageCount = 0;
  },
  
  clearMessages: () => {
    collaborationState.messages = [];
    collaborationState.unreadMessageCount = 0;
  },
  
  // Notes management
  setNotes: (notes: CollaborativeNote[]) => {
    collaborationState.notes = notes;
  },
  
  addNote: (note: CollaborativeNote) => {
    const existingIndex = collaborationState.notes.findIndex(n => n.id === note.id);
    if (existingIndex >= 0) {
      collaborationState.notes[existingIndex] = note;
    } else {
      collaborationState.notes.push(note);
    }
  },
  
  updateNote: (noteId: string, updates: Partial<CollaborativeNote>) => {
    const noteIndex = collaborationState.notes.findIndex(n => n.id === noteId);
    if (noteIndex >= 0) {
      Object.assign(collaborationState.notes[noteIndex], updates);
    }
  },
  
  removeNote: (noteId: string) => {
    const index = collaborationState.notes.findIndex(n => n.id === noteId);
    if (index >= 0) {
      collaborationState.notes.splice(index, 1);
    }
  },
  
  setActiveNote: (noteId: string | null) => {
    collaborationState.activeNoteId = noteId;
  },
  
  // Online users management
  setOnlineUsers: (users: OnlineUser[]) => {
    collaborationState.onlineUsers = users;
  },
  
  updateUserStatus: (userId: string, status: OnlineUser['status']) => {
    const userIndex = collaborationState.onlineUsers.findIndex(u => u.id === userId);
    if (userIndex >= 0) {
      collaborationState.onlineUsers[userIndex].status = status;
      collaborationState.onlineUsers[userIndex].lastSeen = Date.now();
    }
  },
  
  addOnlineUser: (user: OnlineUser) => {
    const existingIndex = collaborationState.onlineUsers.findIndex(u => u.id === user.id);
    if (existingIndex >= 0) {
      collaborationState.onlineUsers[existingIndex] = user;
    } else {
      collaborationState.onlineUsers.push(user);
    }
  },
  
  removeOnlineUser: (userId: string) => {
    const index = collaborationState.onlineUsers.findIndex(u => u.id === userId);
    if (index >= 0) {
      collaborationState.onlineUsers.splice(index, 1);
    }
  },
  
  // Real-time updates
  setReceivingUpdates: (receiving: boolean) => {
    collaborationState.isReceivingUpdates = receiving;
    if (receiving) {
      collaborationState.lastUpdateTimestamp = Date.now();
    }
  },
  
  // UI state management
  setShowNotificationPanel: (show: boolean) => {
    collaborationState.showNotificationPanel = show;
  },
  
  setShowActiveUsers: (show: boolean) => {
    collaborationState.showActiveUsers = show;
  },
  
  setNotificationPermission: (permission: NotificationPermission) => {
    collaborationState.notificationPermission = permission;
  },
  
  // User joins/leaves session
  handleUserJoinedSession: (sessionId: string, user: OnlineUser) => {
    collaborationActions.addMessage({
      id: `join_${user.id}_${Date.now()}`,
      type: 'user_joined',
      userId: user.id,
      userName: user.name,
      timestamp: Date.now(),
      data: { sessionId }
    });
    
    collaborationActions.addOnlineUser({
      ...user,
      currentSession: sessionId,
      status: 'online'
    });
  },
  
  handleUserLeftSession: (sessionId: string, user: OnlineUser) => {
    collaborationActions.addMessage({
      id: `leave_${user.id}_${Date.now()}`,
      type: 'user_left',
      userId: user.id,
      userName: user.name,
      timestamp: Date.now(),
      data: { sessionId }
    });
    
    const userIndex = collaborationState.onlineUsers.findIndex(u => u.id === user.id);
    if (userIndex >= 0) {
      collaborationState.onlineUsers[userIndex].currentSession = undefined;
    }
  },
  
  // Session events
  handleSessionShared: (session: ActiveSession) => {
    collaborationActions.addActiveSession(session);
    collaborationActions.addMessage({
      id: `session_shared_${session.id}_${Date.now()}`,
      type: 'session_shared',
      userId: session.ownerId,
      userName: 'System',
      timestamp: Date.now(),
      data: { sessionId: session.id, sessionName: session.name }
    });
  },
  
  handleSessionEnded: (sessionId: string) => {
    collaborationActions.removeActiveSession(sessionId);
    collaborationActions.addMessage({
      id: `session_ended_${sessionId}_${Date.now()}`,
      type: 'session_ended',
      userId: 'system',
      userName: 'System',
      timestamp: Date.now(),
      data: { sessionId }
    });
  },
  
  // Note events
  handleNoteCreated: (note: CollaborativeNote, authorName: string) => {
    collaborationActions.addNote(note);
    collaborationActions.addMessage({
      id: `note_created_${note.id}_${Date.now()}`,
      type: 'note_created',
      userId: note.authorId,
      userName: authorName,
      timestamp: Date.now(),
      data: { noteId: note.id, noteTitle: note.title }
    });
  },
  
  handleNoteUpdated: (note: CollaborativeNote, authorName: string) => {
    collaborationActions.updateNote(note.id, note);
    collaborationActions.addMessage({
      id: `note_updated_${note.id}_${Date.now()}`,
      type: 'note_updated',
      userId: note.authorId,
      userName: authorName,
      timestamp: Date.now(),
      data: { noteId: note.id, noteTitle: note.title }
    });
  },
  
  // Reset state
  reset: () => {
    collaborationState.isConnected = false;
    collaborationState.connectionStatus = 'disconnected';
    collaborationState.lastConnectionAttempt = 0;
    collaborationState.activeSessions = [];
    collaborationState.currentSessionId = null;
    collaborationState.messages = [];
    collaborationState.unreadMessageCount = 0;
    collaborationState.notes = [];
    collaborationState.activeNoteId = null;
    collaborationState.onlineUsers = [];
    collaborationState.isReceivingUpdates = false;
    collaborationState.lastUpdateTimestamp = 0;
    collaborationState.showNotificationPanel = false;
    collaborationState.showActiveUsers = false;
    collaborationState.websocketUrl = null;
    collaborationState.reconnectAttempts = 0;
  },
};

// Subscribe to state changes for debugging in development
if (process.env.NODE_ENV === 'development') {
  subscribe(collaborationState, () => {
    console.log('[CollaborationState] State updated:', collaborationState);
  });
  
  // Subscribe to connection status changes
  subscribeKey(collaborationState, 'connectionStatus', (status) => {
    console.log('[CollaborationState] Connection status changed:', status);
  });
  
  // Subscribe to message updates for notifications
  subscribeKey(collaborationState, 'unreadMessageCount', (count) => {
    if (count > 0 && collaborationState.notificationPermission === 'granted') {
      // Could trigger native notifications here
      console.log(`[CollaborationState] ${count} unread messages`);
    }
  });
}

export default collaborationState;