import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';

/**
 * Team Notification Center Component
 * Displays real-time team notifications and activity feed
 * Follows Glass design patterns with smooth animations
 */
export class TeamNotificationCenter extends LitElement {
  static properties = {
    notifications: { type: Array, state: true },
    isVisible: { type: Boolean, state: true },
    unreadCount: { type: Number, state: true },
    isLoading: { type: Boolean, state: true },
    currentTeam: { type: Object },
    position: { type: String }, // 'header', 'sidebar', 'floating'
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        position: relative;
      }

      .notification-center {
        position: absolute;
        top: 100%;
        right: 0;
        width: 320px;
        max-height: 400px;
        background: rgba(20, 20, 20, 0.95);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 8px;
        backdrop-filter: blur(20px);
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
        z-index: 1000;
        overflow: hidden;
        transform: translateY(-8px);
        opacity: 0;
        visibility: hidden;
        transition: all 0.2s ease;
      }

      :host(.visible) .notification-center {
        transform: translateY(0);
        opacity: 1;
        visibility: visible;
      }

      .notification-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(255, 255, 255, 0.02);
      }

      .notification-title {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin: 0;
      }

      .mark-all-read {
        background: transparent;
        border: none;
        color: rgba(0, 122, 255, 0.8);
        font-size: 10px;
        cursor: pointer;
        padding: 4px 8px;
        border-radius: 4px;
        transition: all 0.15s ease;
      }

      .mark-all-read:hover {
        background: rgba(0, 122, 255, 0.1);
        color: rgba(0, 122, 255, 1);
      }

      .notification-list {
        max-height: 320px;
        overflow-y: auto;
      }

      .notification-list::-webkit-scrollbar {
        width: 4px;
      }

      .notification-list::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
      }

      .notification-list::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 2px;
      }

      .notification-item {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
        transition: background-color 0.15s ease;
        cursor: pointer;
        position: relative;
      }

      .notification-item:hover {
        background: rgba(255, 255, 255, 0.05);
      }

      .notification-item.unread {
        background: rgba(0, 122, 255, 0.03);
      }

      .notification-item.unread::before {
        content: '';
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 3px;
        background: rgba(0, 122, 255, 0.8);
      }

      .notification-avatar {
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

      .notification-content {
        flex: 1;
        min-width: 0;
      }

      .notification-text {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.9);
        line-height: 1.4;
        margin: 0 0 4px 0;
      }

      .notification-meta {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
      }

      .notification-time {
        flex: 1;
      }

      .notification-type {
        padding: 2px 6px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        font-weight: 500;
      }

      .notification-type.share {
        background: rgba(0, 122, 255, 0.2);
        color: rgba(0, 122, 255, 0.9);
      }

      .notification-type.comment {
        background: rgba(52, 199, 89, 0.2);
        color: rgba(52, 199, 89, 0.9);
      }

      .notification-type.mention {
        background: rgba(255, 149, 0, 0.2);
        color: rgba(255, 149, 0, 0.9);
      }

      .empty-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 40px 20px;
        text-align: center;
        color: rgba(255, 255, 255, 0.5);
      }

      .empty-state svg {
        margin-bottom: 12px;
        opacity: 0.3;
      }

      .empty-state-title {
        font-size: 12px;
        font-weight: 500;
        margin: 0 0 4px 0;
      }

      .empty-state-desc {
        font-size: 10px;
        margin: 0;
        line-height: 1.4;
      }

      .loading-state {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        color: rgba(255, 255, 255, 0.6);
        font-size: 11px;
        gap: 8px;
      }

      /* Position variants */
      :host([position="sidebar"]) .notification-center {
        position: relative;
        top: 0;
        right: 0;
        width: 100%;
        border-radius: 0;
        border: none;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        box-shadow: none;
        backdrop-filter: none;
        background: transparent;
      }

      :host([position="floating"]) .notification-center {
        position: fixed;
        top: 60px;
        right: 20px;
        z-index: 2000;
      }

      /* Glass bypass mode */
      :host-context(body.has-glass) .notification-center,
      :host-context(body.has-glass) .notification-header,
      :host-context(body.has-glass) .notification-item,
      :host-context(body.has-glass) .notification-avatar,
      :host-context(body.has-glass) .notification-type,
      :host-context(body.has-glass) .mark-all-read {
        background: transparent !important;
        border: none !important;
        backdrop-filter: none !important;
        box-shadow: none !important;
      }

      :host-context(body.has-glass) .notification-item:hover,
      :host-context(body.has-glass) .mark-all-read:hover {
        background: transparent !important;
      }
    `
  ];

  constructor() {
    super();
    this.notifications = [];
    this.isVisible = false;
    this.unreadCount = 0;
    this.isLoading = false;
    this.currentTeam = null;
    this.position = 'header';

    // Bind methods
    this.handleClickOutside = this.handleClickOutside.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadNotifications();
    
    // Listen for team notifications
    if (window.api && window.api.teamView) {
      window.api.teamView.onTeamNotification((_, notification) => {
        this.addNotification(notification);
      });
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('click', this.handleClickOutside);
  }

  /**
   * Load notifications for current team
   */
  async loadNotifications() {
    if (!this.currentTeam) return;

    this.isLoading = true;
    
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getTeamNotifications({
          teamId: this.currentTeam.id,
          limit: 50
        });
        
        if (result.success) {
          this.notifications = result.notifications || [];
          this.updateUnreadCount();
        }
      }
    } catch (error) {
      console.error('[TeamNotificationCenter] Failed to load notifications:', error);
    }
    
    this.isLoading = false;
  }

  /**
   * Add new notification in real-time
   */
  addNotification(notification) {
    this.notifications = [notification, ...this.notifications];
    this.updateUnreadCount();
    
    // Show visual indicator
    this.dispatchEvent(new CustomEvent('notification-received', {
      detail: { notification },
      bubbles: true,
      composed: true
    }));
  }

  /**
   * Update unread notification count
   */
  updateUnreadCount() {
    this.unreadCount = this.notifications.filter(n => !n.read).length;
  }

  /**
   * Toggle notification center visibility
   */
  toggle() {
    this.isVisible = !this.isVisible;
    
    if (this.isVisible) {
      // Add click outside listener
      setTimeout(() => {
        document.addEventListener('click', this.handleClickOutside);
      }, 0);
      
      // Refresh notifications
      this.loadNotifications();
    } else {
      document.removeEventListener('click', this.handleClickOutside);
    }
  }

  /**
   * Handle click outside to close
   */
  handleClickOutside(event) {
    if (!this.shadowRoot.contains(event.target)) {
      this.close();
    }
  }

  /**
   * Close notification center
   */
  close() {
    this.isVisible = false;
    document.removeEventListener('click', this.handleClickOutside);
  }

  /**
   * Handle notification click
   */
  async handleNotificationClick(notification) {
    // Mark as read
    if (!notification.read) {
      await this.markAsRead(notification.id);
    }
    
    // Dispatch navigation event
    this.dispatchEvent(new CustomEvent('notification-click', {
      detail: { notification },
      bubbles: true,
      composed: true
    }));
    
    this.close();
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId) {
    try {
      if (window.api && window.api.teamView) {
        await window.api.teamView.markNotificationRead({ notificationId });
        
        // Update local state
        this.notifications = this.notifications.map(n => 
          n.id === notificationId ? { ...n, read: true } : n
        );
        this.updateUnreadCount();
      }
    } catch (error) {
      console.error('[TeamNotificationCenter] Failed to mark notification as read:', error);
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead() {
    try {
      if (window.api && window.api.teamView) {
        await window.api.teamView.markAllNotificationsRead({ 
          teamId: this.currentTeam.id 
        });
        
        // Update local state
        this.notifications = this.notifications.map(n => ({ ...n, read: true }));
        this.updateUnreadCount();
      }
    } catch (error) {
      console.error('[TeamNotificationCenter] Failed to mark all as read:', error);
    }
  }

  /**
   * Get relative time string
   */
  getRelativeTime(timestamp) {
    const now = new Date();
    const time = new Date(timestamp);
    const diffMs = now - time;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return time.toLocaleDateString();
  }

  /**
   * Get user initials for avatar
   */
  getUserInitials(userName) {
    if (!userName) return '?';
    const words = userName.trim().split(/\s+/);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return userName.substring(0, 2).toUpperCase();
  }

  render() {
    return html`
      <div class="notification-center ${this.isVisible ? 'visible' : ''}">
        <div class="notification-header">
          <h4 class="notification-title">Team Activity</h4>
          ${this.unreadCount > 0 ? html`
            <button class="mark-all-read" @click=${this.markAllAsRead}>
              Mark all read
            </button>
          ` : ''}
        </div>

        <div class="notification-list">
          ${this.isLoading ? html`
            <div class="loading-state">
              <div class="glass-spinner"></div>
              Loading notifications...
            </div>
          ` : this.notifications.length === 0 ? html`
            <div class="empty-state">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"></path>
                <path d="M13.73 21a2 2 0 0 1-3.46 0"></path>
              </svg>
              <div class="empty-state-title">No notifications yet</div>
              <div class="empty-state-desc">Team activity will appear here</div>
            </div>
          ` : html`
            ${this.notifications.map(notification => html`
              <div 
                class="notification-item ${!notification.read ? 'unread' : ''}"
                @click=${() => this.handleNotificationClick(notification)}
              >
                <div class="notification-avatar">
                  ${this.getUserInitials(notification.userName)}
                </div>
                <div class="notification-content">
                  <p class="notification-text">${notification.message}</p>
                  <div class="notification-meta">
                    <span class="notification-time">
                      ${this.getRelativeTime(notification.timestamp)}
                    </span>
                    <span class="notification-type ${notification.type}">
                      ${notification.type}
                    </span>
                  </div>
                </div>
              </div>
            `)}
          `}
        </div>
      </div>
    `;
  }
}

customElements.define('team-notification-center', TeamNotificationCenter);