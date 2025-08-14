import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';

/**
 * Team Dashboard Component
 * Displays team analytics, metrics, and overview information
 * Includes session stats, knowledge metrics, and member activity
 */
export class TeamDashboard extends LitElement {
  static properties = {
    teamStats: { type: Object, state: true },
    sessionMetrics: { type: Object, state: true },
    knowledgeMetrics: { type: Object, state: true },
    memberActivity: { type: Array, state: true },
    aiUsageMetrics: { type: Object, state: true },
    recentActivity: { type: Array, state: true },
    isLoading: { type: Boolean, state: true },
    dateRange: { type: String, state: true },
    hasAccess: { type: Boolean, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .dashboard-container {
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 16px;
        height: 100%;
        overflow-y: auto;
      }

      .dashboard-container::-webkit-scrollbar {
        width: 6px;
      }

      .dashboard-container::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 3px;
      }

      .dashboard-container::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      .dashboard-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-bottom: 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
      }

      .dashboard-title {
        font-size: 16px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .dashboard-controls {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .date-range-select {
        background: rgba(0, 0, 0, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: white;
        border-radius: 4px;
        padding: 4px 8px;
        font-size: 11px;
        outline: none;
        cursor: pointer;
      }

      .date-range-select:focus {
        border-color: rgba(0, 122, 255, 0.6);
      }

      .date-range-select option {
        background: #1a1a1a;
        color: white;
      }

      .refresh-button {
        width: 28px;
        height: 28px;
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

      .refresh-button:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      .refresh-button.loading {
        animation: spin 1s linear infinite;
      }

      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }

      .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: 12px;
      }

      .stat-card {
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.1);
        border-radius: 8px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        transition: all 0.15s ease;
      }

      .stat-card:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .stat-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
      }

      .stat-title {
        font-size: 11px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.7);
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .stat-icon {
        width: 16px;
        height: 16px;
        color: rgba(255, 255, 255, 0.5);
      }

      .stat-value {
        font-size: 24px;
        font-weight: 600;
        color: white;
        line-height: 1;
      }

      .stat-change {
        font-size: 10px;
        display: flex;
        align-items: center;
        gap: 4px;
        margin-top: 4px;
      }

      .stat-change.positive {
        color: rgba(40, 167, 69, 0.9);
      }

      .stat-change.negative {
        color: rgba(220, 53, 69, 0.9);
      }

      .stat-change.neutral {
        color: rgba(255, 255, 255, 0.5);
      }

      .metrics-section {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .section-title {
        font-size: 14px;
        font-weight: 500;
        color: white;
        margin: 0 0 8px 0;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .section-content {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .activity-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
        max-height: 200px;
        overflow-y: auto;
      }

      .activity-item {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 8px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.05);
      }

      .activity-avatar {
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

      .activity-content {
        flex: 1;
        min-width: 0;
      }

      .activity-text {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.9);
        line-height: 1.3;
        margin-bottom: 2px;
      }

      .activity-time {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
      }

      .member-stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
        gap: 8px;
      }

      .member-stat-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.05);
      }

      .member-stat-avatar {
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
      }

      .member-stat-info {
        flex: 1;
        min-width: 0;
      }

      .member-stat-name {
        font-size: 10px;
        font-weight: 500;
        color: white;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .member-stat-value {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
      }

      .usage-chart {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .usage-item {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 6px 0;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      }

      .usage-item:last-child {
        border-bottom: none;
      }

      .usage-label {
        flex: 1;
        font-size: 10px;
        color: rgba(255, 255, 255, 0.8);
      }

      .usage-value {
        font-size: 10px;
        font-weight: 500;
        color: white;
      }

      .usage-bar {
        flex: 2;
        height: 4px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 2px;
        overflow: hidden;
      }

      .usage-fill {
        height: 100%;
        background: rgba(0, 122, 255, 0.8);
        border-radius: 2px;
        transition: width 0.3s ease;
      }

      .no-data {
        text-align: center;
        padding: 32px 16px;
        color: rgba(255, 255, 255, 0.5);
        font-size: 11px;
        line-height: 1.4;
      }

      .no-access-message {
        text-align: center;
        padding: 24px 16px;
        background: rgba(255, 193, 7, 0.1);
        border: 1px solid rgba(255, 193, 7, 0.2);
        border-radius: 4px;
        color: rgba(255, 193, 7, 0.9);
        font-size: 11px;
        line-height: 1.4;
      }

      .loading-state {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 40px 16px;
        color: rgba(255, 255, 255, 0.6);
        font-size: 11px;
      }

      .loading-spinner {
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255, 255, 255, 0.2);
        border-top: 2px solid rgba(255, 255, 255, 0.8);
        border-radius: 50%;
        animation: spin 1s linear infinite;
        margin-right: 8px;
      }
    `
  ];

  constructor() {
    super();
    this.teamStats = {};
    this.sessionMetrics = {};
    this.knowledgeMetrics = {};
    this.memberActivity = [];
    this.aiUsageMetrics = {};
    this.recentActivity = [];
    this.isLoading = false;
    this.dateRange = '30d';
    this.hasAccess = false;

    // Bind methods
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    
    // Check access permissions (team admins and members can view dashboard)
    this.hasAccess = teamContext.isTeamAdmin() || teamContext.getUserRole() === 'member';
    
    // Listen to team context updates
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
    
    // Load initial data
    if (this.hasAccess && teamContext.currentTeam) {
      this.loadDashboardData();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    
    // Clean up event listeners
    teamContext.off('contextInitialized', this.handleTeamContextUpdate);
    teamContext.off('teamSwitched', this.handleTeamContextUpdate);
  }

  /**
   * Handle team context updates
   */
  handleTeamContextUpdate(data) {
    this.hasAccess = teamContext.isTeamAdmin() || teamContext.getUserRole() === 'member';
    
    if (this.hasAccess && data.team) {
      this.loadDashboardData();
    }
  }

  /**
   * Load all dashboard data
   */
  async loadDashboardData() {
    if (!teamContext.currentTeam) {
      return;
    }

    this.isLoading = true;

    try {
      await Promise.all([
        this.loadTeamStats(),
        this.loadSessionMetrics(),
        this.loadKnowledgeMetrics(),
        this.loadMemberActivity(),
        this.loadAiUsageMetrics(),
        this.loadRecentActivity()
      ]);
    } catch (error) {
      console.error('[TeamDashboard] Failed to load dashboard data:', error);
    }

    this.isLoading = false;
  }

  /**
   * Load team statistics
   */
  async loadTeamStats() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getTeamStats({
          teamId: teamContext.currentTeam.id,
          dateRange: this.dateRange
        });

        if (result.success) {
          this.teamStats = result.stats || {};
        }
      }
    } catch (error) {
      console.error('[TeamDashboard] Failed to load team stats:', error);
    }
  }

  /**
   * Load session metrics
   */
  async loadSessionMetrics() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getSessionMetrics({
          teamId: teamContext.currentTeam.id,
          dateRange: this.dateRange
        });

        if (result.success) {
          this.sessionMetrics = result.metrics || {};
        }
      }
    } catch (error) {
      console.error('[TeamDashboard] Failed to load session metrics:', error);
    }
  }

  /**
   * Load knowledge metrics
   */
  async loadKnowledgeMetrics() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getKnowledgeMetrics({
          teamId: teamContext.currentTeam.id,
          dateRange: this.dateRange
        });

        if (result.success) {
          this.knowledgeMetrics = result.metrics || {};
        }
      }
    } catch (error) {
      console.error('[TeamDashboard] Failed to load knowledge metrics:', error);
    }
  }

  /**
   * Load member activity
   */
  async loadMemberActivity() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getMemberActivity({
          teamId: teamContext.currentTeam.id,
          dateRange: this.dateRange
        });

        if (result.success) {
          this.memberActivity = result.activity || [];
        }
      }
    } catch (error) {
      console.error('[TeamDashboard] Failed to load member activity:', error);
    }
  }

  /**
   * Load AI usage metrics
   */
  async loadAiUsageMetrics() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getAiUsageMetrics({
          teamId: teamContext.currentTeam.id,
          dateRange: this.dateRange
        });

        if (result.success) {
          this.aiUsageMetrics = result.metrics || {};
        }
      }
    } catch (error) {
      console.error('[TeamDashboard] Failed to load AI usage metrics:', error);
    }
  }

  /**
   * Load recent activity
   */
  async loadRecentActivity() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getRecentActivity({
          teamId: teamContext.currentTeam.id,
          limit: 10
        });

        if (result.success) {
          this.recentActivity = result.activity || [];
        }
      }
    } catch (error) {
      console.error('[TeamDashboard] Failed to load recent activity:', error);
    }
  }

  /**
   * Handle date range change
   */
  handleDateRangeChange(event) {
    this.dateRange = event.target.value;
    this.loadDashboardData();
  }

  /**
   * Refresh dashboard data
   */
  async handleRefresh() {
    await this.loadDashboardData();
  }

  /**
   * Format number with units
   */
  formatNumber(num) {
    if (num >= 1000000) {
      return (num / 1000000).toFixed(1) + 'M';
    }
    if (num >= 1000) {
      return (num / 1000).toFixed(1) + 'K';
    }
    return num?.toString() || '0';
  }

  /**
   * Format percentage change
   */
  formatChange(change) {
    if (!change && change !== 0) return '';
    const sign = change >= 0 ? '+' : '';
    return `${sign}${change}%`;
  }

  /**
   * Get change class
   */
  getChangeClass(change) {
    if (!change && change !== 0) return 'neutral';
    return change >= 0 ? 'positive' : 'negative';
  }

  /**
   * Get user initials
   */
  getUserInitials(user) {
    const name = user.display_name || user.email || 'User';
    const parts = name.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  }

  /**
   * Format relative time
   */
  formatRelativeTime(timestamp) {
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffMins < 1440) return `${Math.floor(diffMins / 60)}h ago`;
    
    return date.toLocaleDateString();
  }

  render() {
    if (!this.hasAccess) {
      return html`
        <div class="no-access-message">
          You don't have permission to view the team dashboard.
        </div>
      `;
    }

    if (this.isLoading && !this.teamStats.totalSessions) {
      return html`
        <div class="loading-state">
          <div class="loading-spinner"></div>
          Loading dashboard...
        </div>
      `;
    }

    return html`
      <div class="dashboard-container">
        <!-- Dashboard Header -->
        <div class="dashboard-header">
          <h1 class="dashboard-title">Team Dashboard</h1>
          <div class="dashboard-controls">
            <select 
              class="date-range-select"
              .value=${this.dateRange}
              @change=${this.handleDateRangeChange}
            >
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
              <option value="90d">Last 3 months</option>
              <option value="1y">Last year</option>
            </select>
            <button 
              class="refresh-button ${this.isLoading ? 'loading' : ''}"
              @click=${this.handleRefresh}
              ?disabled=${this.isLoading}
              title="Refresh data"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="23 4 23 10 17 10"></polyline>
                <polyline points="1 20 1 14 7 14"></polyline>
                <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15"></path>
              </svg>
            </button>
          </div>
        </div>

        <!-- Stats Grid -->
        <div class="stats-grid">
          <div class="stat-card">
            <div class="stat-header">
              <span class="stat-title">Total Sessions</span>
              <svg class="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 16V8a2 2 0 00-1-1.73l-7-4a2 2 0 00-2 0l-7 4A2 2 0 003 8v8a2 2 0 001 1.73l7 4a2 2 0 002 0l7-4A2 2 0 0021 16z"></path>
                <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
                <line x1="12" y1="22.08" x2="12" y2="12"></line>
              </svg>
            </div>
            <div class="stat-value">${this.formatNumber(this.teamStats.totalSessions)}</div>
            ${this.teamStats.sessionsChange ? html`
              <div class="stat-change ${this.getChangeClass(this.teamStats.sessionsChange)}">
                ${this.formatChange(this.teamStats.sessionsChange)} from last period
              </div>
            ` : ''}
          </div>

          <div class="stat-card">
            <div class="stat-header">
              <span class="stat-title">Active Members</span>
              <svg class="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 00-3-3.87"></path>
                <path d="M16 3.13a4 4 0 010 7.75"></path>
              </svg>
            </div>
            <div class="stat-value">${this.formatNumber(this.teamStats.activeMembers)}</div>
            ${this.teamStats.membersChange ? html`
              <div class="stat-change ${this.getChangeClass(this.teamStats.membersChange)}">
                ${this.formatChange(this.teamStats.membersChange)} from last period
              </div>
            ` : ''}
          </div>

          <div class="stat-card">
            <div class="stat-header">
              <span class="stat-title">Knowledge Entries</span>
              <svg class="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M4 19.5A2.5 2.5 0 016.5 17H20"></path>
                <path d="M6.5 2H20v20H6.5A2.5 2.5 0 014 19.5v-15A2.5 2.5 0 016.5 2z"></path>
              </svg>
            </div>
            <div class="stat-value">${this.formatNumber(this.knowledgeMetrics.totalEntries)}</div>
            ${this.knowledgeMetrics.entriesChange ? html`
              <div class="stat-change ${this.getChangeClass(this.knowledgeMetrics.entriesChange)}">
                ${this.formatChange(this.knowledgeMetrics.entriesChange)} from last period
              </div>
            ` : ''}
          </div>

          <div class="stat-card">
            <div class="stat-header">
              <span class="stat-title">AI Interactions</span>
              <svg class="stat-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M12 1v6m0 6v6"></path>
                <path d="M21 12h-6m-6 0H3"></path>
              </svg>
            </div>
            <div class="stat-value">${this.formatNumber(this.aiUsageMetrics.totalInteractions)}</div>
            ${this.aiUsageMetrics.interactionsChange ? html`
              <div class="stat-change ${this.getChangeClass(this.aiUsageMetrics.interactionsChange)}">
                ${this.formatChange(this.aiUsageMetrics.interactionsChange)} from last period
              </div>
            ` : ''}
          </div>
        </div>

        <!-- Member Activity Section -->
        ${this.memberActivity.length > 0 ? html`
          <div class="metrics-section">
            <h2 class="section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2"></path>
                <circle cx="9" cy="7" r="4"></circle>
                <path d="M23 21v-2a4 4 0 00-3-3.87"></path>
                <path d="M16 3.13a4 4 0 010 7.75"></path>
              </svg>
              Top Contributors
            </h2>
            <div class="member-stats-grid">
              ${this.memberActivity.slice(0, 6).map(member => html`
                <div class="member-stat-item">
                  <div class="member-stat-avatar">${this.getUserInitials(member)}</div>
                  <div class="member-stat-info">
                    <div class="member-stat-name">${member.display_name || member.email}</div>
                    <div class="member-stat-value">${member.sessions} sessions</div>
                  </div>
                </div>
              `)}
            </div>
          </div>
        ` : ''}

        <!-- AI Usage Section -->
        ${this.aiUsageMetrics.providerBreakdown?.length > 0 ? html`
          <div class="metrics-section">
            <h2 class="section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="10"></circle>
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M12 1v6m0 6v6"></path>
                <path d="M21 12h-6m-6 0H3"></path>
              </svg>
              AI Provider Usage
            </h2>
            <div class="usage-chart">
              ${this.aiUsageMetrics.providerBreakdown.map(provider => {
                const maxUsage = Math.max(...this.aiUsageMetrics.providerBreakdown.map(p => p.requests));
                const percentage = maxUsage > 0 ? (provider.requests / maxUsage) * 100 : 0;
                
                return html`
                  <div class="usage-item">
                    <div class="usage-label">${provider.name}</div>
                    <div class="usage-bar">
                      <div class="usage-fill" style="width: ${percentage}%"></div>
                    </div>
                    <div class="usage-value">${provider.requests}</div>
                  </div>
                `;
              })}
            </div>
          </div>
        ` : ''}

        <!-- Recent Activity Section -->
        ${this.recentActivity.length > 0 ? html`
          <div class="metrics-section">
            <h2 class="section-title">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline>
              </svg>
              Recent Activity
            </h2>
            <div class="activity-list">
              ${this.recentActivity.map(activity => html`
                <div class="activity-item">
                  <div class="activity-avatar">${this.getUserInitials(activity.user)}</div>
                  <div class="activity-content">
                    <div class="activity-text">${activity.description}</div>
                    <div class="activity-time">${this.formatRelativeTime(activity.timestamp)}</div>
                  </div>
                </div>
              `)}
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }
}

customElements.define('team-dashboard', TeamDashboard);