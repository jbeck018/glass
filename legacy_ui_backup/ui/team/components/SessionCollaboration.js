import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';
import { websocketService } from '../shared/websocketService.js';

/**
 * Session Collaboration Component
 * Shows real-time session participants, collaboration indicators, and sharing controls
 * Integrates with WebSocket for live updates
 */
export class SessionCollaboration extends LitElement {
  static properties = {
    sessionId: { type: String },
    participants: { type: Array, state: true },
    isLiveSession: { type: Boolean, state: true },
    canShare: { type: Boolean, state: true },
    currentUser: { type: Object, state: true },
    showParticipants: { type: Boolean, state: true },
    isConnected: { type: Boolean, state: true },
    typingIndicators: { type: Object, state: true },
    sessionOwner: { type: Object, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .collaboration-container {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .collaboration-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
      }

      .session-status {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .status-indicator {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: rgba(108, 117, 125, 0.5);
      }

      .status-indicator.live {
        background: rgba(40, 167, 69, 0.8);
        animation: pulse 2s infinite;
      }

      .status-indicator.shared {
        background: rgba(0, 122, 255, 0.8);
      }

      .session-info {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }

      .session-title {
        font-size: 11px;
        font-weight: 500;
        color: white;
      }

      .session-meta {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
      }

      .collaboration-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .share-button {
        padding: 4px 8px;
        font-size: 10px;
        border-radius: 4px;
      }

      .participants-section {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .participants-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        cursor: pointer;
        padding: 4px 0;
      }

      .participants-title {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 11px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.9);
      }

      .participant-count {
        background: rgba(0, 122, 255, 0.2);
        color: rgba(0, 122, 255, 0.9);
        padding: 1px 6px;
        border-radius: 8px;
        font-size: 9px;
        font-weight: 500;
      }

      .expand-arrow {
        width: 0;
        height: 0;
        border-left: 3px solid transparent;
        border-right: 3px solid transparent;
        border-top: 3px solid rgba(255, 255, 255, 0.6);
        transition: transform 0.15s ease;
      }

      .participants-header.expanded .expand-arrow {
        transform: rotate(180deg);
      }

      .participants-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
        max-height: 200px;
        overflow-y: auto;
      }

      .participants-list::-webkit-scrollbar {
        width: 4px;
      }

      .participants-list::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 2px;
      }

      .participants-list::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 2px;
      }

      .participant-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 8px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 4px;
        transition: background-color 0.15s ease;
        border: 1px solid transparent;
      }

      .participant-item:hover {
        background: rgba(255, 255, 255, 0.06);
        border-color: rgba(255, 255, 255, 0.1);
      }

      .participant-item.current-user {
        border-color: rgba(0, 122, 255, 0.3);
        background: rgba(0, 122, 255, 0.05);
      }

      .participant-item.owner {
        border-color: rgba(255, 193, 7, 0.3);
        background: rgba(255, 193, 7, 0.05);
      }

      .participant-avatar {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 9px;
        font-weight: 600;
        color: white;
        flex-shrink: 0;
        position: relative;
      }

      .presence-indicator {
        position: absolute;
        bottom: -1px;
        right: -1px;
        width: 6px;
        height: 6px;
        border-radius: 50%;
        border: 1px solid rgba(20, 20, 20, 0.8);
        background: rgba(108, 117, 125, 0.5);
      }

      .presence-indicator.online {
        background: rgba(40, 167, 69, 0.8);
      }

      .presence-indicator.viewing {
        background: rgba(0, 122, 255, 0.8);
      }

      .presence-indicator.typing {
        background: rgba(255, 193, 7, 0.8);
        animation: pulse 1s infinite;
      }

      .participant-info {
        flex: 1;
        min-width: 0;
      }

      .participant-name {
        font-size: 10px;
        font-weight: 500;
        color: white;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .participant-status {
        font-size: 8px;
        color: rgba(255, 255, 255, 0.5);
        margin-top: 1px;
      }

      .participant-role {
        font-size: 8px;
        padding: 1px 4px;
        border-radius: 6px;
        text-transform: uppercase;
        letter-spacing: 0.3px;
        font-weight: 500;
      }

      .participant-role.owner {
        background: rgba(255, 193, 7, 0.2);
        color: rgba(255, 193, 7, 0.9);
      }

      .participant-role.admin {
        background: rgba(255, 59, 48, 0.2);
        color: rgba(255, 59, 48, 0.9);
      }

      .participant-role.member {
        background: rgba(0, 122, 255, 0.2);
        color: rgba(0, 122, 255, 0.9);
      }

      .typing-indicators {
        padding: 4px 8px;
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
        font-style: italic;
        min-height: 16px;
      }

      .connection-status {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px 8px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 4px;
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
      }

      .connection-status.connected {
        color: rgba(40, 167, 69, 0.8);
      }

      .connection-status.disconnected {
        color: rgba(220, 53, 69, 0.8);
      }

      .no-participants {
        text-align: center;
        padding: 16px;
        color: rgba(255, 255, 255, 0.5);
        font-size: 10px;
        line-height: 1.4;
      }

      .offline-mode {
        text-align: center;
        padding: 12px;
        background: rgba(255, 193, 7, 0.1);
        border: 1px solid rgba(255, 193, 7, 0.2);
        border-radius: 4px;
        color: rgba(255, 193, 7, 0.9);
        font-size: 10px;
        line-height: 1.4;
      }

      /* Animations */
      @keyframes pulse {
        0%, 100% {
          opacity: 1;
        }
        50% {
          opacity: 0.5;
        }
      }

      .participant-item.joining {
        animation: slideIn 0.3s ease-out;
      }

      .participant-item.leaving {
        animation: slideOut 0.3s ease-out;
      }

      @keyframes slideIn {
        from {
          opacity: 0;
          transform: translateX(-20px);
        }
        to {
          opacity: 1;
          transform: translateX(0);
        }
      }

      @keyframes slideOut {
        from {
          opacity: 1;
          transform: translateX(0);
        }
        to {
          opacity: 0;
          transform: translateX(-20px);
        }
      }
    `
  ];

  constructor() {
    super();
    this.sessionId = null;
    this.participants = [];
    this.isLiveSession = false;
    this.canShare = false;
    this.currentUser = null;
    this.showParticipants = true;
    this.isConnected = false;
    this.typingIndicators = {};
    this.sessionOwner = null;

    // Bind methods
    this.handleWebSocketMessage = this.handleWebSocketMessage.bind(this);
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    
    // Initialize team context
    this.currentUser = teamContext.currentUser;
    this.canShare = teamContext.canShareSessions();
    
    // Listen to team context updates
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
    
    // Set up WebSocket listeners
    this.setupWebSocketListeners();
    
    // Check WebSocket connection
    this.isConnected = websocketService.isConnected;
    
    // Join session room if session ID is set
    if (this.sessionId) {
      this.joinSessionRoom();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    
    // Clean up team context listeners
    teamContext.off('contextInitialized', this.handleTeamContextUpdate);
    teamContext.off('teamSwitched', this.handleTeamContextUpdate);
    
    // Clean up WebSocket listeners
    this.cleanupWebSocketListeners();
    
    // Leave session room
    if (this.sessionId) {
      websocketService.leaveSessionRoom(this.sessionId);
    }
  }

  /**
   * Set up WebSocket event listeners
   */
  setupWebSocketListeners() {
    websocketService.on('connected', () => {
      this.isConnected = true;
      if (this.sessionId) {
        this.joinSessionRoom();
      }
    });
    
    websocketService.on('disconnected', () => {
      this.isConnected = false;
    });
    
    websocketService.on('sessionJoined', this.handleWebSocketMessage);
    websocketService.on('sessionLeft', this.handleWebSocketMessage);
    websocketService.on('collaboratorJoined', this.handleWebSocketMessage);
    websocketService.on('collaboratorLeft', this.handleWebSocketMessage);
    websocketService.on('typingIndicator', this.handleWebSocketMessage);
  }

  /**
   * Clean up WebSocket event listeners
   */
  cleanupWebSocketListeners() {
    websocketService.off('sessionJoined', this.handleWebSocketMessage);
    websocketService.off('sessionLeft', this.handleWebSocketMessage);
    websocketService.off('collaboratorJoined', this.handleWebSocketMessage);
    websocketService.off('collaboratorLeft', this.handleWebSocketMessage);
    websocketService.off('typingIndicator', this.handleWebSocketMessage);
  }

  /**
   * Handle WebSocket messages
   */
  handleWebSocketMessage(data) {
    if (data.sessionId !== this.sessionId) {
      return;
    }

    switch (data.type) {
      case 'collaborator_joined':
        this.addParticipant(data.user);
        break;
      
      case 'collaborator_left':
        this.removeParticipant(data.userId);
        break;
      
      case 'typing_indicator':
        this.updateTypingIndicator(data.userId, data.isTyping);
        break;
    }
  }

  /**
   * Handle team context updates
   */
  handleTeamContextUpdate(data) {
    this.currentUser = data.user;
    this.canShare = teamContext.canShareSessions();
  }

  /**
   * Join session room for real-time updates
   */
  joinSessionRoom() {
    if (this.sessionId && this.isConnected) {
      websocketService.joinSessionRoom(this.sessionId);
      this.loadSessionParticipants();
    }
  }

  /**
   * Load session participants
   */
  async loadSessionParticipants() {
    if (!this.sessionId) {
      return;
    }

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getSessionParticipants(this.sessionId);
        if (result.success) {
          this.participants = result.participants || [];
          this.sessionOwner = result.sessionOwner;
          this.isLiveSession = result.isLive || false;
        }
      }
    } catch (error) {
      console.error('[SessionCollaboration] Failed to load participants:', error);
    }
  }

  /**
   * Add participant to list
   */
  addParticipant(participant) {
    const exists = this.participants.find(p => p.user_id === participant.user_id);
    if (!exists) {
      this.participants = [...this.participants, { ...participant, joining: true }];
      
      // Remove joining animation after delay
      setTimeout(() => {
        this.participants = this.participants.map(p => 
          p.user_id === participant.user_id ? { ...p, joining: false } : p
        );
      }, 300);
    }
  }

  /**
   * Remove participant from list
   */
  removeParticipant(userId) {
    const participant = this.participants.find(p => p.user_id === userId);
    if (participant) {
      // Add leaving animation
      this.participants = this.participants.map(p => 
        p.user_id === userId ? { ...p, leaving: true } : p
      );
      
      // Remove after animation
      setTimeout(() => {
        this.participants = this.participants.filter(p => p.user_id !== userId);
      }, 300);
    }
  }

  /**
   * Update typing indicator
   */
  updateTypingIndicator(userId, isTyping) {
    if (isTyping) {
      this.typingIndicators = { ...this.typingIndicators, [userId]: Date.now() };
    } else {
      const updated = { ...this.typingIndicators };
      delete updated[userId];
      this.typingIndicators = updated;
    }
    
    // Auto-clear typing indicators after 3 seconds
    setTimeout(() => {
      const now = Date.now();
      const updated = {};
      Object.entries(this.typingIndicators).forEach(([id, timestamp]) => {
        if (now - timestamp < 3000) {
          updated[id] = timestamp;
        }
      });
      this.typingIndicators = updated;
    }, 3000);
  }

  /**
   * Toggle participants list visibility
   */
  toggleParticipants() {
    this.showParticipants = !this.showParticipants;
  }

  /**
   * Handle share session
   */
  handleShareSession() {
    this.dispatchEvent(new CustomEvent('share-session', {
      detail: { sessionId: this.sessionId },
      bubbles: true,
      composed: true
    }));
  }

  /**
   * Get participant initials
   */
  getParticipantInitials(participant) {
    const name = participant.display_name || participant.email || 'User';
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  }

  /**
   * Get participant presence status
   */
  getPresenceStatus(participant) {
    if (this.typingIndicators[participant.user_id]) {
      return 'typing';
    }
    if (participant.is_viewing) {
      return 'viewing';
    }
    if (participant.is_online) {
      return 'online';
    }
    return 'offline';
  }

  /**
   * Get participant role
   */
  getParticipantRole(participant) {
    if (this.sessionOwner && participant.user_id === this.sessionOwner.user_id) {
      return 'owner';
    }
    return participant.role || 'member';
  }

  /**
   * Format typing indicators
   */
  getTypingIndicatorText() {
    const typingUsers = Object.keys(this.typingIndicators)
      .map(userId => {
        const participant = this.participants.find(p => p.user_id === userId);
        return participant ? (participant.display_name || participant.email) : 'Someone';
      })
      .filter(name => name !== this.currentUser?.display_name && name !== this.currentUser?.email);
    
    if (typingUsers.length === 0) {
      return '';
    } else if (typingUsers.length === 1) {
      return `${typingUsers[0]} is typing...`;
    } else if (typingUsers.length === 2) {
      return `${typingUsers[0]} and ${typingUsers[1]} are typing...`;
    } else {
      return `${typingUsers[0]} and ${typingUsers.length - 1} others are typing...`;
    }
  }

  updated(changedProperties) {
    super.updated(changedProperties);
    
    // Join session room when sessionId changes
    if (changedProperties.has('sessionId') && this.sessionId) {
      this.joinSessionRoom();
    }
  }

  render() {
    if (!this.sessionId) {
      return html`
        <div class="offline-mode">
          No active session for collaboration
        </div>
      `;
    }

    const typingText = this.getTypingIndicatorText();

    return html`
      <div class="collaboration-container">
        <!-- Session Status Header -->
        <div class="collaboration-header">
          <div class="session-status">
            <div class="status-indicator ${this.isLiveSession ? 'live' : this.participants.length > 1 ? 'shared' : ''}"></div>
            <div class="session-info">
              <div class="session-title">
                ${this.isLiveSession ? 'Live Session' : this.participants.length > 1 ? 'Shared Session' : 'Private Session'}
              </div>
              <div class="session-meta">
                ${this.participants.length} participant${this.participants.length === 1 ? '' : 's'}
                ${this.sessionOwner ? ` • Owned by ${this.sessionOwner.display_name || this.sessionOwner.email}` : ''}
              </div>
            </div>
          </div>
          
          <div class="collaboration-actions">
            ${this.canShare && this.participants.length <= 1 ? html`
              <button 
                class="glass-button primary share-button"
                @click=${this.handleShareSession}
                title="Share session with team"
              >
                Share
              </button>
            ` : ''}
          </div>
        </div>

        <!-- Connection Status -->
        <div class="connection-status ${this.isConnected ? 'connected' : 'disconnected'}">
          <div class="status-indicator ${this.isConnected ? 'online' : 'offline'}"></div>
          ${this.isConnected ? 'Connected' : 'Disconnected'} • Real-time collaboration
        </div>

        <!-- Participants Section -->
        <div class="participants-section">
          <div 
            class="participants-header ${this.showParticipants ? 'expanded' : ''}"
            @click=${this.toggleParticipants}
          >
            <div class="participants-title">
              Participants
              <span class="participant-count">${this.participants.length}</span>
            </div>
            <div class="expand-arrow"></div>
          </div>

          ${this.showParticipants ? html`
            <div class="participants-list glass-fade-in">
              ${this.participants.length === 0 ? html`
                <div class="no-participants">
                  No other participants in this session
                </div>
              ` : this.participants.map(participant => html`
                <div 
                  class="participant-item 
                    ${participant.user_id === this.currentUser?.id ? 'current-user' : ''} 
                    ${this.getParticipantRole(participant) === 'owner' ? 'owner' : ''}
                    ${participant.joining ? 'joining' : ''}
                    ${participant.leaving ? 'leaving' : ''}"
                >
                  <div class="participant-avatar">
                    ${this.getParticipantInitials(participant)}
                    <div class="presence-indicator ${this.getPresenceStatus(participant)}"></div>
                  </div>
                  
                  <div class="participant-info">
                    <div class="participant-name">
                      ${participant.display_name || participant.email}
                      ${participant.user_id === this.currentUser?.id ? ' (You)' : ''}
                    </div>
                    <div class="participant-status">
                      ${participant.is_viewing ? 'Viewing session' : 
                        participant.is_online ? 'Online' : 'Offline'}
                    </div>
                  </div>
                  
                  <span class="participant-role ${this.getParticipantRole(participant)}">
                    ${this.getParticipantRole(participant)}
                  </span>
                </div>
              `)}
            </div>

            <!-- Typing Indicators -->
            <div class="typing-indicators">
              ${typingText}
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }
}

customElements.define('session-collaboration', SessionCollaboration);