import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';

/**
 * Team Member Management Component
 * Handles inviting, removing, and managing team member roles
 * Includes permission checks and real-time updates
 */
export class TeamMemberManagement extends LitElement {
  static properties = {
    teamMembers: { type: Array, state: true },
    currentUser: { type: Object, state: true },
    isLoading: { type: Boolean, state: true },
    showInviteForm: { type: Boolean, state: true },
    inviteEmail: { type: String, state: true },
    inviteRole: { type: String, state: true },
    isInviting: { type: Boolean, state: true },
    editingMemberId: { type: String, state: true },
    canManageMembers: { type: Boolean, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        width: 100%;
      }

      .member-management {
        display: flex;
        flex-direction: column;
        gap: 16px;
      }

      .management-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
      }

      .member-count {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.6);
        margin-left: 8px;
      }

      .invite-section {
        padding: 16px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
      }

      .invite-form {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .form-row {
        display: flex;
        gap: 8px;
        align-items: flex-end;
      }

      .form-group {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
      }

      .form-label {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.7);
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .role-select {
        background: rgba(0, 0, 0, 0.2);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: white;
        border-radius: 4px;
        padding: 6px 10px;
        font-size: 11px;
        outline: none;
        cursor: pointer;
      }

      .role-select:focus {
        border-color: rgba(0, 122, 255, 0.6);
      }

      .role-select option {
        background: #1a1a1a;
        color: white;
      }

      .invite-actions {
        display: flex;
        gap: 8px;
      }

      .member-list {
        display: flex;
        flex-direction: column;
        gap: 4px;
      }

      .member-item {
        display: flex;
        align-items: center;
        padding: 12px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        transition: all 0.15s ease;
      }

      .member-item:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .member-item.current-user {
        border-color: rgba(0, 122, 255, 0.3);
        background: rgba(0, 122, 255, 0.05);
      }

      .member-avatar {
        width: 32px;
        height: 32px;
        border-radius: 50%;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 600;
        color: white;
        margin-right: 12px;
        flex-shrink: 0;
      }

      .member-info {
        flex: 1;
        min-width: 0;
      }

      .member-name {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin-bottom: 2px;
      }

      .member-email {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .member-role {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-left: 12px;
      }

      .role-badge {
        padding: 2px 8px;
        border-radius: 10px;
        font-size: 9px;
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }

      .role-badge.admin {
        background: rgba(255, 59, 48, 0.2);
        color: rgba(255, 59, 48, 0.9);
      }

      .role-badge.member {
        background: rgba(0, 122, 255, 0.2);
        color: rgba(0, 122, 255, 0.9);
      }

      .role-badge.viewer {
        background: rgba(108, 117, 125, 0.2);
        color: rgba(108, 117, 125, 0.9);
      }

      .member-actions {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-left: 8px;
      }

      .action-button {
        width: 24px;
        height: 24px;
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

      .action-button:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      .action-button.danger:hover {
        background: rgba(255, 59, 48, 0.2);
        color: rgba(255, 59, 48, 0.9);
      }

      .action-button:disabled {
        opacity: 0.3;
        cursor: not-allowed;
        pointer-events: none;
      }

      .member-status {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
        margin-top: 4px;
      }

      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: rgba(108, 117, 125, 0.5);
      }

      .status-dot.online {
        background: rgba(40, 167, 69, 0.8);
      }

      .status-dot.active {
        background: rgba(255, 193, 7, 0.8);
      }

      .invite-toggle-button {
        padding: 6px 12px;
        font-size: 11px;
      }

      .no-members {
        text-align: center;
        padding: 32px 16px;
        color: rgba(255, 255, 255, 0.5);
        font-size: 11px;
        line-height: 1.4;
      }

      .permission-message {
        text-align: center;
        padding: 24px 16px;
        color: rgba(255, 255, 255, 0.6);
        font-size: 11px;
        background: rgba(255, 193, 7, 0.1);
        border-radius: 6px;
        border: 1px solid rgba(255, 193, 7, 0.2);
      }

      .role-edit-dropdown {
        position: relative;
        z-index: 10;
      }

      .role-edit-select {
        background: rgba(20, 20, 20, 0.9);
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 4px;
        font-size: 10px;
        padding: 4px 6px;
      }

      /* Loading and error states */
      .loading-overlay {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.3);
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 6px;
      }

      .error-message {
        padding: 8px 12px;
        background: rgba(220, 53, 69, 0.1);
        border: 1px solid rgba(220, 53, 69, 0.3);
        border-radius: 4px;
        color: rgba(220, 53, 69, 0.9);
        font-size: 10px;
        margin-top: 8px;
      }
    `
  ];

  constructor() {
    super();
    this.teamMembers = [];
    this.currentUser = null;
    this.isLoading = false;
    this.showInviteForm = false;
    this.inviteEmail = '';
    this.inviteRole = 'member';
    this.isInviting = false;
    this.editingMemberId = null;
    this.canManageMembers = false;
    this.errorMessage = '';

    // Bind methods
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadTeamMembers();
    
    // Listen to team context updates
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
    teamContext.on('memberAdded', () => this.loadTeamMembers());
    teamContext.on('memberRemoved', () => this.loadTeamMembers());
    teamContext.on('memberUpdated', () => this.loadTeamMembers());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    teamContext.off('contextInitialized', this.handleTeamContextUpdate);
    teamContext.off('teamSwitched', this.handleTeamContextUpdate);
  }

  /**
   * Handle team context updates
   */
  handleTeamContextUpdate(data) {
    this.currentUser = data.user;
    this.canManageMembers = teamContext.canManageMembers();
    this.loadTeamMembers();
  }

  /**
   * Load team members
   */
  async loadTeamMembers() {
    if (!teamContext.currentTeam) {
      return;
    }

    this.isLoading = true;
    this.errorMessage = '';

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getTeamMembers(teamContext.currentTeam.id);
        if (result.success) {
          this.teamMembers = result.members || [];
        } else {
          this.errorMessage = result.error || 'Failed to load team members';
        }
      }
    } catch (error) {
      console.error('[TeamMemberManagement] Failed to load members:', error);
      this.errorMessage = 'Failed to load team members';
    }

    this.isLoading = false;
  }

  /**
   * Toggle invite form
   */
  toggleInviteForm() {
    this.showInviteForm = !this.showInviteForm;
    if (!this.showInviteForm) {
      this.inviteEmail = '';
      this.inviteRole = 'member';
      this.errorMessage = '';
    }
  }

  /**
   * Handle invite member
   */
  async handleInviteMember() {
    if (!this.inviteEmail.trim()) {
      return;
    }

    this.isInviting = true;
    this.errorMessage = '';

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.inviteTeamMember({
          teamId: teamContext.currentTeam.id,
          email: this.inviteEmail.trim(),
          role: this.inviteRole
        });

        if (result.success) {
          this.inviteEmail = '';
          this.showInviteForm = false;
          await this.loadTeamMembers();
          
          // Show success message
          this.dispatchEvent(new CustomEvent('member-invited', {
            detail: { email: this.inviteEmail.trim(), role: this.inviteRole },
            bubbles: true,
            composed: true
          }));
        } else {
          this.errorMessage = result.error || 'Failed to invite member';
        }
      }
    } catch (error) {
      console.error('[TeamMemberManagement] Failed to invite member:', error);
      this.errorMessage = 'Failed to invite member';
    }

    this.isInviting = false;
  }

  /**
   * Handle remove member
   */
  async handleRemoveMember(member) {
    if (!confirm(`Remove ${member.display_name || member.email} from the team?`)) {
      return;
    }

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.removeTeamMember({
          teamId: teamContext.currentTeam.id,
          userId: member.user_id
        });

        if (result.success) {
          await this.loadTeamMembers();
          
          this.dispatchEvent(new CustomEvent('member-removed', {
            detail: { member },
            bubbles: true,
            composed: true
          }));
        } else {
          this.errorMessage = result.error || 'Failed to remove member';
        }
      }
    } catch (error) {
      console.error('[TeamMemberManagement] Failed to remove member:', error);
      this.errorMessage = 'Failed to remove member';
    }
  }

  /**
   * Handle change member role
   */
  async handleChangeRole(member, newRole) {
    if (member.role === newRole) {
      this.editingMemberId = null;
      return;
    }

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.updateTeamMemberRole({
          teamId: teamContext.currentTeam.id,
          userId: member.user_id,
          role: newRole
        });

        if (result.success) {
          await this.loadTeamMembers();
          
          this.dispatchEvent(new CustomEvent('member-role-changed', {
            detail: { member, oldRole: member.role, newRole },
            bubbles: true,
            composed: true
          }));
        } else {
          this.errorMessage = result.error || 'Failed to update member role';
        }
      }
    } catch (error) {
      console.error('[TeamMemberManagement] Failed to change role:', error);
      this.errorMessage = 'Failed to update member role';
    }

    this.editingMemberId = null;
  }

  /**
   * Get member initials for avatar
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
   * Check if member can be managed
   */
  canManageMember(member) {
    // Can't manage self
    if (member.user_id === this.currentUser?.id) {
      return false;
    }

    // Only admins can manage other members
    return this.canManageMembers;
  }

  /**
   * Get formatted last active time
   */
  getLastActiveTime(member) {
    if (!member.last_active) {
      return 'Never';
    }

    const lastActive = new Date(member.last_active);
    const now = new Date();
    const diffMs = now - lastActive;
    const diffMins = Math.floor(diffMs / (1000 * 60));
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 5) return 'Online';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    
    return lastActive.toLocaleDateString();
  }

  render() {
    if (!teamContext.currentTeam) {
      return html`
        <div class="no-members">
          No team selected
        </div>
      `;
    }

    if (!this.canManageMembers && this.teamMembers.length === 0) {
      return html`
        <div class="permission-message">
          You don't have permission to view team members.
        </div>
      `;
    }

    return html`
      <div class="member-management glass-container">
        <div class="glass-header">
          <div>
            <h3 class="glass-title">Team Members</h3>
            <span class="member-count">${this.teamMembers.length} members</span>
          </div>
          ${this.canManageMembers ? html`
            <button 
              class="glass-button primary invite-toggle-button"
              @click=${this.toggleInviteForm}
            >
              ${this.showInviteForm ? 'Cancel' : '+ Invite Member'}
            </button>
          ` : ''}
        </div>

        <div class="glass-content">
          ${this.showInviteForm ? html`
            <div class="invite-section glass-fade-in">
              <div class="invite-form">
                <div class="form-row">
                  <div class="form-group">
                    <label class="form-label">Email Address</label>
                    <input 
                      type="email" 
                      class="glass-input"
                      placeholder="colleague@company.com"
                      .value=${this.inviteEmail}
                      @input=${(e) => this.inviteEmail = e.target.value}
                      @keydown=${(e) => e.key === 'Enter' && this.handleInviteMember()}
                      ?disabled=${this.isInviting}
                    >
                  </div>
                  <div class="form-group" style="min-width: 100px;">
                    <label class="form-label">Role</label>
                    <select 
                      class="role-select"
                      .value=${this.inviteRole}
                      @change=${(e) => this.inviteRole = e.target.value}
                      ?disabled=${this.isInviting}
                    >
                      <option value="viewer">Viewer</option>
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                </div>
                <div class="invite-actions">
                  <button 
                    class="glass-button primary"
                    @click=${this.handleInviteMember}
                    ?disabled=${!this.inviteEmail.trim() || this.isInviting}
                  >
                    ${this.isInviting ? 'Inviting...' : 'Send Invite'}
                  </button>
                  <button 
                    class="glass-button"
                    @click=${this.toggleInviteForm}
                    ?disabled=${this.isInviting}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          ` : ''}

          ${this.errorMessage ? html`
            <div class="error-message">${this.errorMessage}</div>
          ` : ''}

          <div class="member-list">
            ${this.isLoading ? html`
              <div class="glass-loading">
                <div class="glass-spinner"></div>
                Loading members...
              </div>
            ` : this.teamMembers.length === 0 ? html`
              <div class="no-members">
                No team members yet. Invite colleagues to start collaborating!
              </div>
            ` : this.teamMembers.map(member => html`
              <div class="member-item ${member.user_id === this.currentUser?.id ? 'current-user' : ''}">
                <div class="member-avatar">${this.getMemberInitials(member)}</div>
                
                <div class="member-info">
                  <div class="member-name">
                    ${member.display_name || member.email}
                    ${member.user_id === this.currentUser?.id ? ' (You)' : ''}
                  </div>
                  <div class="member-email">${member.email}</div>
                  <div class="member-status">
                    <div class="status-dot ${member.is_online ? 'online' : 'offline'}"></div>
                    Last active: ${this.getLastActiveTime(member)}
                  </div>
                </div>

                <div class="member-role">
                  ${this.editingMemberId === member.user_id ? html`
                    <div class="role-edit-dropdown">
                      <select 
                        class="role-edit-select"
                        .value=${member.role}
                        @change=${(e) => this.handleChangeRole(member, e.target.value)}
                        @blur=${() => this.editingMemberId = null}
                        @keydown=${(e) => e.key === 'Escape' && (this.editingMemberId = null)}
                      >
                        <option value="viewer">Viewer</option>
                        <option value="member">Member</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                  ` : html`
                    <span class="role-badge ${member.role}">${member.role}</span>
                  `}
                </div>

                ${this.canManageMember(member) ? html`
                  <div class="member-actions">
                    <button 
                      class="action-button"
                      title="Change role"
                      @click=${() => this.editingMemberId = member.user_id}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M12 20h9"></path>
                        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
                      </svg>
                    </button>
                    <button 
                      class="action-button danger"
                      title="Remove member"
                      @click=${() => this.handleRemoveMember(member)}
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M3 6h18"></path>
                        <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path>
                        <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path>
                        <line x1="10" y1="11" x2="10" y2="17"></line>
                        <line x1="14" y1="11" x2="14" y2="17"></line>
                      </svg>
                    </button>
                  </div>
                ` : ''}
              </div>
            `)}
          </div>
        </div>
      </div>
    `;
  }
}

customElements.define('team-member-management', TeamMemberManagement);