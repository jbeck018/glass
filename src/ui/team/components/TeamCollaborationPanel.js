import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';
import { websocketService } from '../shared/websocketService.js';

/**
 * Team Collaboration Panel Component
 * Real-time team collaboration interface with live activity, presence, and communication
 * Includes team activity feed, member presence, collaborative workspaces, and communication
 */
export class TeamCollaborationPanel extends LitElement {
  static properties = {
    activeMembers: { type: Array, state: true },
    recentActivity: { type: Array, state: true },
    activeWorkspaces: { type: Array, state: true },
    isConnected: { type: Boolean, state: true },
    currentView: { type: String, state: true },
    selectedWorkspace: { type: Object, state: true },
    teamPresence: { type: Object, state: true },
    notifications: { type: Array, state: true },
    isLoading: { type: Boolean, state: true },
    showNotifications: { type: Boolean, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        width: 100%;
        height: 100%;
      }

      .collaboration-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        background: rgba(20, 20, 20, 0.8);
        border-radius: 12px;
        outline: 0.5px rgba(255, 255, 255, 0.2) solid;
        outline-offset: -1px;
        overflow: hidden;
      }

      .collaboration-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px 20px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: linear-gradient(135deg, rgba(0, 122, 255, 0.05) 0%, rgba(88, 86, 214, 0.05) 100%);
      }

      .header-left {
        display: flex;
        align-items: center;
        gap: 12px;
      }

      .collaboration-title {
        font-size: 16px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .connection-status {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
      }

      .connection-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: rgba(108, 117, 125, 0.5);
      }

      .connection-dot.connected {
        background: rgba(40, 167, 69, 0.8);
        animation: pulse 2s infinite;
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .notification-button {
        position: relative;
        width: 28px;
        height: 28px;
        border: none;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        color: rgba(255, 255, 255, 0.7);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
      }

      .notification-button:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      .notification-button.has-notifications {
        color: rgba(255, 193, 7, 0.9);
      }

      .notification-badge {
        position: absolute;
        top: -2px;
        right: -2px;
        width: 12px;
        height: 12px;
        background: rgba(255, 59, 48, 0.9);
        border-radius: 50%;
        font-size: 8px;
        font-weight: 600;
        color: white;
        display: flex;
        align-items: center;
        justify-content: center;
        min-width: 12px;
      }

      .view-tabs {
        display: flex;
        background: rgba(0, 0, 0, 0.2);
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }

      .view-tab {
        flex: 1;
        padding: 12px 16px;
        font-size: 11px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.6);
        background: transparent;
        border: none;
        cursor: pointer;
        transition: all 0.15s ease;
        text-align: center;
      }

      .view-tab:hover {
        background: rgba(255, 255, 255, 0.05);
        color: rgba(255, 255, 255, 0.8);
      }

      .view-tab.active {
        background: rgba(0, 122, 255, 0.15);
        color: rgba(0, 122, 255, 0.9);
        border-bottom: 2px solid rgba(0, 122, 255, 0.8);
      }

      .collaboration-content {
        flex: 1;
        overflow-y: auto;
        padding: 16px;
      }

      .collaboration-content::-webkit-scrollbar {
        width: 6px;
      }

      .collaboration-content::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 3px;
      }

      .collaboration-content::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      /* Presence View */
      .presence-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
        gap: 12px;
        margin-bottom: 20px;
      }

      .member-presence-card {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 12px;
        transition: all 0.15s ease;
      }

      .member-presence-card:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .member-presence-card.online {
        border-color: rgba(40, 167, 69, 0.3);
        background: rgba(40, 167, 69, 0.05);
      }

      .member-header {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 8px;
      }

      .member-avatar {
        width: 24px;
        height: 24px;
        border-radius: 50%;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 10px;
        font-weight: 600;
        color: white;
        flex-shrink: 0;
      }

      .member-info {
        flex: 1;
        min-width: 0;
      }

      .member-name {
        font-size: 11px;
        font-weight: 500;
        color: white;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        margin: 0;
      }

      .member-status {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
      }

      .member-activity {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
        line-height: 1.3;
      }

      .presence-indicator {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: rgba(108, 117, 125, 0.5);
        margin-left: auto;
        flex-shrink: 0;
      }

      .presence-indicator.online {
        background: rgba(40, 167, 69, 0.8);
      }

      .presence-indicator.away {
        background: rgba(255, 193, 7, 0.8);
      }

      .presence-indicator.busy {
        background: rgba(255, 59, 48, 0.8);
      }

      /* Activity Feed */
      .activity-feed {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .activity-item {
        display: flex;
        align-items: flex-start;
        gap: 10px;
        padding: 10px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        transition: all 0.15s ease;
      }

      .activity-item:hover {
        background: rgba(255, 255, 255, 0.05);
      }

      .activity-icon {
        width: 20px;
        height: 20px;
        border-radius: 50%;
        background: rgba(0, 122, 255, 0.2);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        margin-top: 2px;
      }

      .activity-icon.session {
        background: rgba(40, 167, 69, 0.2);
        color: rgba(40, 167, 69, 0.9);
      }

      .activity-icon.member {
        background: rgba(0, 122, 255, 0.2);
        color: rgba(0, 122, 255, 0.9);
      }

      .activity-icon.document {
        background: rgba(255, 193, 7, 0.2);
        color: rgba(255, 193, 7, 0.9);
      }

      .activity-content {
        flex: 1;
        min-width: 0;
      }

      .activity-text {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.8);
        margin: 0 0 2px 0;
        line-height: 1.3;
      }

      .activity-meta {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
        margin: 0;
      }

      .activity-time {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.4);
        white-space: nowrap;
        margin-top: 2px;
      }

      /* Workspaces View */
      .workspaces-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
        gap: 12px;
      }

      .workspace-card {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 14px;
        cursor: pointer;
        transition: all 0.15s ease;
        position: relative;
      }

      .workspace-card:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.2);
        transform: translateY(-1px);
      }

      .workspace-card.active {
        border-color: rgba(0, 122, 255, 0.4);
        background: rgba(0, 122, 255, 0.05);
      }

      .workspace-header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 8px;
      }

      .workspace-title {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin: 0 0 4px 0;
      }

      .workspace-type {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
        text-transform: uppercase;
        letter-spacing: 0.3px;
        margin: 0;
      }

      .workspace-status {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 9px;
        color: rgba(40, 167, 69, 0.8);
      }

      .workspace-participants {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-top: 10px;
      }

      .participant-avatars {
        display: flex;
        margin-right: 6px;
      }

      .participant-avatar {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 8px;
        font-weight: 600;
        color: white;
        margin-left: -4px;
        border: 1px solid rgba(20, 20, 20, 0.8);
      }

      .participant-avatar:first-child {
        margin-left: 0;
      }

      .participant-count {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
      }

      .workspace-actions {
        position: absolute;
        top: 8px;
        right: 8px;
        opacity: 0;
        transition: opacity 0.15s ease;
      }

      .workspace-card:hover .workspace-actions {
        opacity: 1;
      }

      .workspace-action {
        width: 20px;
        height: 20px;
        border: none;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 4px;
        color: rgba(255, 255, 255, 0.7);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition: all 0.15s ease;
      }

      .workspace-action:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      /* Notifications Panel */
      .notifications-panel {
        position: absolute;
        top: 100%;
        right: 0;
        width: 300px;
        background: rgba(20, 20, 20, 0.95);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 8px;
        backdrop-filter: blur(20px);
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
        z-index: 1000;
        max-height: 400px;
        overflow-y: auto;
      }

      .notifications-header {
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .notifications-title {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin: 0;
      }

      .clear-notifications {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        background: none;
        border: none;
        cursor: pointer;
        padding: 2px 4px;
      }

      .clear-notifications:hover {
        color: rgba(255, 255, 255, 0.8);
      }

      .notification-item {
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        cursor: pointer;
        transition: background-color 0.15s ease;
      }

      .notification-item:hover {
        background: rgba(255, 255, 255, 0.05);
      }

      .notification-item.unread {
        background: rgba(0, 122, 255, 0.05);
        border-left: 2px solid rgba(0, 122, 255, 0.6);
      }

      .notification-content {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.8);
        margin: 0 0 4px 0;
        line-height: 1.3;
      }

      .notification-time {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
      }

      .empty-state {
        text-align: center;
        padding: 40px 20px;
        color: rgba(255, 255, 255, 0.5);
        font-size: 12px;
      }

      .empty-icon {
        width: 48px;
        height: 48px;
        margin: 0 auto 16px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: rgba(255, 255, 255, 0.3);
      }

      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
      }
    `
  ];

  constructor() {
    super();
    this.activeMembers = [];
    this.recentActivity = [];
    this.activeWorkspaces = [];
    this.isConnected = false;
    this.currentView = 'presence';
    this.selectedWorkspace = null;
    this.teamPresence = {};
    this.notifications = [];
    this.isLoading = false;
    this.showNotifications = false;

    // Bind methods
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
    this.handleWebSocketMessage = this.handleWebSocketMessage.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.initializeCollaboration();
    
    // Listen to team context and WebSocket updates
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
    websocketService.on('message', this.handleWebSocketMessage);
    websocketService.on('connected', () => this.isConnected = true);
    websocketService.on('disconnected', () => this.isConnected = false);

    // Click outside handler for notifications
    document.addEventListener('click', this.handleDocumentClick.bind(this));
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    teamContext.off('contextInitialized', this.handleTeamContextUpdate);
    teamContext.off('teamSwitched', this.handleTeamContextUpdate);
    websocketService.off('message', this.handleWebSocketMessage);
    document.removeEventListener('click', this.handleDocumentClick.bind(this));
  }

  /**
   * Handle team context updates
   */
  handleTeamContextUpdate(data) {
    this.initializeCollaboration();
  }

  /**
   * Initialize collaboration data
   */
  async initializeCollaboration() {
    if (!teamContext.currentTeam) {
      return;
    }

    this.isLoading = true;

    try {
      await Promise.all([
        this.loadActiveMembers(),
        this.loadRecentActivity(),
        this.loadActiveWorkspaces(),
        this.loadNotifications()
      ]);

      // Connect to team's WebSocket room
      if (websocketService.isConnected()) {
        websocketService.joinRoom(`team:${teamContext.currentTeam.id}`);
      }
    } catch (error) {
      console.error('[TeamCollaborationPanel] Failed to initialize:', error);
    }

    this.isLoading = false;
  }

  /**
   * Load active team members with presence
   */
  async loadActiveMembers() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getTeamPresence(teamContext.currentTeam.id);
        if (result.success) {
          this.activeMembers = result.members || [];
          this.teamPresence = result.presence || {};
        }
      }
    } catch (error) {
      console.error('[TeamCollaborationPanel] Failed to load active members:', error);
    }
  }

  /**
   * Load recent team activity
   */
  async loadRecentActivity() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getTeamActivity({
          teamId: teamContext.currentTeam.id,
          limit: 20
        });
        if (result.success) {
          this.recentActivity = result.activities || [];
        }
      }
    } catch (error) {
      console.error('[TeamCollaborationPanel] Failed to load activity:', error);
    }
  }

  /**
   * Load active workspaces/sessions
   */
  async loadActiveWorkspaces() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getActiveWorkspaces(teamContext.currentTeam.id);
        if (result.success) {
          this.activeWorkspaces = result.workspaces || [];
        }
      }
    } catch (error) {
      console.error('[TeamCollaborationPanel] Failed to load workspaces:', error);
    }
  }

  /**
   * Load team notifications
   */
  async loadNotifications() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getTeamNotifications({
          teamId: teamContext.currentTeam.id,
          limit: 10
        });
        if (result.success) {
          this.notifications = result.notifications || [];
        }
      }
    } catch (error) {
      console.error('[TeamCollaborationPanel] Failed to load notifications:', error);
    }
  }

  /**
   * Handle WebSocket messages
   */
  handleWebSocketMessage(data) {
    if (data.type === 'team_presence_update') {
      this.updateMemberPresence(data.userId, data.presence);
    } else if (data.type === 'team_activity') {
      this.addActivityItem(data.activity);
    } else if (data.type === 'workspace_update') {
      this.updateWorkspace(data.workspace);
    } else if (data.type === 'team_notification') {
      this.addNotification(data.notification);
    }
  }

  /**
   * Update member presence
   */
  updateMemberPresence(userId, presence) {
    this.teamPresence = { ...this.teamPresence, [userId]: presence };
    
    // Update member in activeMembers array
    this.activeMembers = this.activeMembers.map(member => 
      member.user_id === userId ? { ...member, presence } : member
    );
  }

  /**
   * Add new activity item
   */
  addActivityItem(activity) {
    this.recentActivity = [activity, ...this.recentActivity.slice(0, 19)];
  }

  /**
   * Update workspace
   */
  updateWorkspace(workspace) {
    const index = this.activeWorkspaces.findIndex(w => w.id === workspace.id);
    if (index >= 0) {
      this.activeWorkspaces[index] = workspace;
    } else {
      this.activeWorkspaces = [workspace, ...this.activeWorkspaces];
    }
    this.requestUpdate();
  }

  /**
   * Add notification
   */
  addNotification(notification) {
    this.notifications = [notification, ...this.notifications.slice(0, 9)];
  }

  /**
   * Toggle notifications panel
   */
  toggleNotifications() {
    this.showNotifications = !this.showNotifications;
  }

  /**
   * Handle document click for closing notifications
   */
  handleDocumentClick(e) {
    if (!this.shadowRoot.querySelector('.notification-button')?.contains(e.target) &&
        !this.shadowRoot.querySelector('.notifications-panel')?.contains(e.target)) {
      this.showNotifications = false;
    }
  }

  /**
   * Clear all notifications
   */
  async clearNotifications() {
    try {
      if (window.api && window.api.teamView) {
        await window.api.teamView.clearTeamNotifications(teamContext.currentTeam.id);
        this.notifications = [];
      }
    } catch (error) {
      console.error('[TeamCollaborationPanel] Failed to clear notifications:', error);
    }
  }

  /**
   * Join workspace
   */
  joinWorkspace(workspace) {
    this.selectedWorkspace = workspace;
    
    // Dispatch event for parent components
    this.dispatchEvent(new CustomEvent('workspace-joined', {
      detail: { workspace },
      bubbles: true,
      composed: true
    }));
  }

  /**
   * Get member initials
   */
  getMemberInitials(member) {
    const name = member.display_name || member.email;
    if (!name) return '?';
    
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  }

  /**
   * Format time ago
   */
  formatTimeAgo(timestamp) {
    const now = new Date();
    const time = new Date(timestamp);
    const diffMs = now - time;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return time.toLocaleDateString();
  }

  /**
   * Render presence view
   */
  renderPresenceView() {
    if (this.activeMembers.length === 0) {
      return html`
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </div>
          No team members online
        </div>
      `;
    }

    return html`
      <div class="presence-grid">
        ${this.activeMembers.map(member => {
          const presence = this.teamPresence[member.user_id] || { status: 'offline' };
          return html`
            <div class="member-presence-card ${presence.status === 'online' ? 'online' : ''}">
              <div class="member-header">
                <div class="member-avatar">${this.getMemberInitials(member)}</div>
                <div class="member-info">
                  <div class="member-name">${member.display_name || member.email}</div>
                  <div class="member-status">${presence.status || 'offline'}</div>
                </div>
                <div class="presence-indicator ${presence.status || 'offline'}"></div>
              </div>
              ${presence.activity ? html`
                <div class="member-activity">${presence.activity}</div>
              ` : ''}
            </div>
          `;
        })}
      </div>
    `;
  }

  /**
   * Render activity view
   */
  renderActivityView() {
    if (this.recentActivity.length === 0) {
      return html`
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="22,12 18,12 15,21 9,3 6,12 2,12"></polyline>
            </svg>
          </div>
          No recent activity
        </div>
      `;
    }

    return html`
      <div class="activity-feed">
        ${this.recentActivity.map(activity => html`
          <div class="activity-item">
            <div class="activity-icon ${activity.type}">
              ${activity.type === 'session' ? html`
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polygon points="10,8 16,12 10,16 10,8"></polygon>
                </svg>
              ` : activity.type === 'member' ? html`
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                  <circle cx="8.5" cy="7" r="4"></circle>
                  <line x1="20" y1="8" x2="20" y2="14"></line>
                  <line x1="23" y1="11" x2="17" y2="11"></line>
                </svg>
              ` : html`
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
                  <polyline points="14,2 14,8 20,8"></polyline>
                </svg>
              `}
            </div>
            <div class="activity-content">
              <div class="activity-text">${activity.description}</div>
              <div class="activity-meta">${activity.user_name}</div>
            </div>
            <div class="activity-time">${this.formatTimeAgo(activity.created_at)}</div>
          </div>
        `)}
      </div>
    `;
  }

  /**
   * Render workspaces view
   */
  renderWorkspacesView() {
    if (this.activeWorkspaces.length === 0) {
      return html`
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect>
              <line x1="9" y1="9" x2="15" y2="15"></line>
              <line x1="15" y1="9" x2="9" y2="15"></line>
            </svg>
          </div>
          No active workspaces
        </div>
      `;
    }

    return html`
      <div class="workspaces-grid">
        ${this.activeWorkspaces.map(workspace => html`
          <div class="workspace-card ${workspace.id === this.selectedWorkspace?.id ? 'active' : ''}"
               @click=${() => this.joinWorkspace(workspace)}>
            <div class="workspace-actions">
              <button class="workspace-action" title="Join workspace">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M9 11l3 3 8-8"></path>
                </svg>
              </button>
            </div>
            
            <div class="workspace-header">
              <div>
                <div class="workspace-title">${workspace.name}</div>
                <div class="workspace-type">${workspace.type}</div>
              </div>
              <div class="workspace-status">
                <div class="status-dot"></div>
                ${workspace.is_live ? 'Live' : 'Idle'}
              </div>
            </div>

            <div class="workspace-participants">
              <div class="participant-avatars">
                ${workspace.participants?.slice(0, 3).map(participant => html`
                  <div class="participant-avatar">${this.getMemberInitials(participant)}</div>
                `)}
              </div>
              <div class="participant-count">
                ${workspace.participants?.length || 0} ${workspace.participants?.length === 1 ? 'participant' : 'participants'}
              </div>
            </div>
          </div>
        `)}
      </div>
    `;
  }

  render() {
    if (!teamContext.currentTeam) {
      return html`
        <div class="empty-state">
          <div class="empty-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </div>
          No team selected
        </div>
      `;
    }

    return html`
      <div class="collaboration-container">
        <div class="collaboration-header">
          <div class="header-left">
            <h2 class="collaboration-title">Team Collaboration</h2>
            <div class="connection-status">
              <div class="connection-dot ${this.isConnected ? 'connected' : ''}"></div>
              ${this.isConnected ? 'Connected' : 'Disconnected'}
            </div>
          </div>
          
          <div class="header-actions">
            <div style="position: relative;">
              <button 
                class="notification-button ${this.notifications.length > 0 ? 'has-notifications' : ''}"
                @click=${this.toggleNotifications}
                title="Notifications"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                  <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
                </svg>
                ${this.notifications.length > 0 ? html`
                  <div class="notification-badge">${this.notifications.length > 9 ? '9+' : this.notifications.length}</div>
                ` : ''}
              </button>

              ${this.showNotifications ? html`
                <div class="notifications-panel glass-fade-in">
                  <div class="notifications-header">
                    <h3 class="notifications-title">Notifications</h3>
                    ${this.notifications.length > 0 ? html`
                      <button class="clear-notifications" @click=${this.clearNotifications}>
                        Clear all
                      </button>
                    ` : ''}
                  </div>
                  ${this.notifications.length === 0 ? html`
                    <div class="empty-state" style="padding: 20px;">
                      No notifications
                    </div>
                  ` : this.notifications.map(notification => html`
                    <div class="notification-item ${notification.read ? '' : 'unread'}">
                      <div class="notification-content">${notification.message}</div>
                      <div class="notification-time">${this.formatTimeAgo(notification.created_at)}</div>
                    </div>
                  `)}
                </div>
              ` : ''}
            </div>
          </div>
        </div>

        <div class="view-tabs">
          <button 
            class="view-tab ${this.currentView === 'presence' ? 'active' : ''}"
            @click=${() => this.currentView = 'presence'}
          >
            Presence
          </button>
          <button 
            class="view-tab ${this.currentView === 'activity' ? 'active' : ''}"
            @click=${() => this.currentView = 'activity'}
          >
            Activity
          </button>
          <button 
            class="view-tab ${this.currentView === 'workspaces' ? 'active' : ''}"
            @click=${() => this.currentView = 'workspaces'}
          >
            Workspaces
          </button>
        </div>

        <div class="collaboration-content">
          ${this.isLoading ? html`
            <div class="glass-loading">
              <div class="glass-spinner"></div>
              Loading collaboration data...
            </div>
          ` : this.currentView === 'presence' ? this.renderPresenceView() :
              this.currentView === 'activity' ? this.renderActivityView() :
              this.renderWorkspacesView()}
        </div>
      </div>
    `;
  }
}

customElements.define('team-collaboration-panel', TeamCollaborationPanel);