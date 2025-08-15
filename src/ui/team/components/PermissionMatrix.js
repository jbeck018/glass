import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';

/**
 * Permission Matrix Component
 * Visual permission management interface for team roles and individual members
 * Provides granular control over permissions with intuitive visual feedback
 */
export class PermissionMatrix extends LitElement {
  static properties = {
    permissions: { type: Array, state: true },
    roles: { type: Array, state: true },
    members: { type: Array, state: true },
    currentUser: { type: Object, state: true },
    viewMode: { type: String, state: true },
    isLoading: { type: Boolean, state: true },
    isSaving: { type: Boolean, state: true },
    hasChanges: { type: Boolean, state: true },
    permissionMatrix: { type: Object, state: true },
    memberPermissions: { type: Object, state: true },
    selectedMember: { type: Object, state: true },
    showMemberOverride: { type: Boolean, state: true },
    canManagePermissions: { type: Boolean, state: true }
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

      .permission-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        background: rgba(20, 20, 20, 0.8);
        border-radius: 12px;
        outline: 0.5px rgba(255, 255, 255, 0.2) solid;
        outline-offset: -1px;
        overflow: hidden;
      }

      .permission-header {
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
        gap: 16px;
      }

      .permission-title {
        font-size: 16px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .view-toggle {
        display: flex;
        background: rgba(0, 0, 0, 0.3);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        overflow: hidden;
      }

      .view-option {
        padding: 6px 12px;
        font-size: 10px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.6);
        background: transparent;
        border: none;
        cursor: pointer;
        transition: all 0.15s ease;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }

      .view-option:hover {
        background: rgba(255, 255, 255, 0.05);
        color: rgba(255, 255, 255, 0.8);
      }

      .view-option.active {
        background: rgba(0, 122, 255, 0.3);
        color: rgba(0, 122, 255, 0.9);
      }

      .header-actions {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .save-status {
        font-size: 10px;
        color: rgba(255, 193, 7, 0.8);
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .save-status.saved {
        color: rgba(40, 167, 69, 0.8);
      }

      .permission-content {
        flex: 1;
        overflow: auto;
        padding: 20px;
      }

      .permission-content::-webkit-scrollbar {
        width: 6px;
        height: 6px;
      }

      .permission-content::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 3px;
      }

      .permission-content::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      .permission-content::-webkit-scrollbar-corner {
        background: transparent;
      }

      /* Role Matrix */
      .role-matrix {
        background: rgba(255, 255, 255, 0.03);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        overflow: hidden;
      }

      .matrix-header {
        padding: 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(0, 0, 0, 0.2);
      }

      .matrix-title {
        font-size: 14px;
        font-weight: 600;
        color: white;
        margin: 0 0 4px 0;
      }

      .matrix-description {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
        line-height: 1.4;
      }

      .matrix-grid {
        display: grid;
        grid-template-columns: 200px repeat(auto-fit, minmax(80px, 1fr));
        gap: 1px;
        background: rgba(255, 255, 255, 0.05);
      }

      .matrix-cell {
        background: rgba(20, 20, 20, 0.8);
        padding: 12px 8px;
        display: flex;
        align-items: center;
        justify-content: center;
        min-height: 40px;
        box-sizing: border-box;
      }

      .matrix-cell.header {
        background: rgba(0, 0, 0, 0.4);
        font-size: 10px;
        font-weight: 600;
        color: rgba(255, 255, 255, 0.8);
        text-transform: uppercase;
        letter-spacing: 0.3px;
        text-align: center;
      }

      .matrix-cell.permission-label {
        background: rgba(0, 0, 0, 0.2);
        justify-content: flex-start;
        text-align: left;
        padding: 12px 16px;
      }

      .permission-name {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin: 0 0 2px 0;
      }

      .permission-desc {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
        margin: 0;
        line-height: 1.2;
      }

      .permission-checkbox {
        width: 18px;
        height: 18px;
        background: rgba(255, 255, 255, 0.1);
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-radius: 4px;
        cursor: pointer;
        position: relative;
        transition: all 0.15s ease;
        display: flex;
        align-items: center;
        justify-content: center;
      }

      .permission-checkbox:hover {
        background: rgba(255, 255, 255, 0.15);
        border-color: rgba(255, 255, 255, 0.4);
      }

      .permission-checkbox.checked {
        background: rgba(0, 122, 255, 0.8);
        border-color: rgba(0, 122, 255, 0.8);
        color: white;
      }

      .permission-checkbox.partial {
        background: rgba(255, 193, 7, 0.8);
        border-color: rgba(255, 193, 7, 0.8);
        color: white;
      }

      .permission-checkbox.disabled {
        opacity: 0.3;
        cursor: not-allowed;
        pointer-events: none;
      }

      .permission-checkbox.checked::after {
        content: '✓';
        font-size: 10px;
        font-weight: bold;
      }

      .permission-checkbox.partial::after {
        content: '~';
        font-size: 12px;
        font-weight: bold;
      }

      /* Member View */
      .member-view {
        display: flex;
        gap: 20px;
        height: 100%;
      }

      .member-list {
        width: 280px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        overflow: hidden;
        flex-shrink: 0;
      }

      .member-list-header {
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(0, 0, 0, 0.2);
      }

      .member-list-title {
        font-size: 12px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .member-items {
        overflow-y: auto;
        max-height: calc(100% - 60px);
      }

      .member-items::-webkit-scrollbar {
        width: 4px;
      }

      .member-items::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
      }

      .member-items::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 2px;
      }

      .member-item {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 16px;
        cursor: pointer;
        transition: background-color 0.15s ease;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      }

      .member-item:hover {
        background: rgba(255, 255, 255, 0.05);
      }

      .member-item.selected {
        background: rgba(0, 122, 255, 0.15);
        border-color: rgba(0, 122, 255, 0.3);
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
        margin: 0 0 2px 0;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .member-role {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.6);
        text-transform: capitalize;
        margin: 0;
      }

      .override-indicator {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: rgba(255, 193, 7, 0.8);
        flex-shrink: 0;
      }

      .member-permissions {
        flex: 1;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        overflow: hidden;
        display: flex;
        flex-direction: column;
      }

      .member-permissions-header {
        padding: 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(0, 0, 0, 0.2);
      }

      .member-permissions-title {
        font-size: 14px;
        font-weight: 600;
        color: white;
        margin: 0 0 4px 0;
      }

      .member-permissions-subtitle {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
      }

      .member-permissions-content {
        flex: 1;
        padding: 16px;
        overflow-y: auto;
      }

      .permission-group {
        margin-bottom: 20px;
      }

      .permission-group:last-child {
        margin-bottom: 0;
      }

      .permission-group-title {
        font-size: 11px;
        font-weight: 600;
        color: rgba(255, 255, 255, 0.8);
        margin: 0 0 8px 0;
        text-transform: uppercase;
        letter-spacing: 0.3px;
      }

      .permission-list {
        display: flex;
        flex-direction: column;
        gap: 8px;
      }

      .permission-item {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 8px 12px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 4px;
        border: 1px solid rgba(255, 255, 255, 0.1);
      }

      .permission-item-info {
        flex: 1;
        margin-right: 12px;
      }

      .permission-item-name {
        font-size: 11px;
        font-weight: 500;
        color: white;
        margin: 0 0 2px 0;
      }

      .permission-item-desc {
        font-size: 9px;
        color: rgba(255, 255, 255, 0.5);
        margin: 0;
        line-height: 1.2;
      }

      .permission-item-control {
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .permission-source {
        font-size: 8px;
        color: rgba(255, 255, 255, 0.4);
        text-transform: uppercase;
        letter-spacing: 0.2px;
        padding: 2px 4px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 2px;
      }

      .permission-source.role {
        color: rgba(0, 122, 255, 0.8);
        background: rgba(0, 122, 255, 0.1);
      }

      .permission-source.override {
        color: rgba(255, 193, 7, 0.8);
        background: rgba(255, 193, 7, 0.1);
      }

      .reset-override-button {
        padding: 2px 6px;
        font-size: 8px;
        color: rgba(255, 59, 48, 0.8);
        background: rgba(255, 59, 48, 0.1);
        border: 1px solid rgba(255, 59, 48, 0.3);
        border-radius: 3px;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .reset-override-button:hover {
        background: rgba(255, 59, 48, 0.2);
      }

      .no-access {
        text-align: center;
        padding: 40px 20px;
        color: rgba(255, 255, 255, 0.6);
        font-size: 12px;
      }

      .no-access-icon {
        width: 48px;
        height: 48px;
        margin: 0 auto 16px;
        background: rgba(255, 193, 7, 0.2);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        color: rgba(255, 193, 7, 0.8);
      }

      .empty-selection {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
        color: rgba(255, 255, 255, 0.5);
        font-size: 12px;
        text-align: center;
      }

      @keyframes pulse {
        0%, 100% { opacity: 1; }
        50% { opacity: 0.5; }
      }
    `
  ];

  constructor() {
    super();
    this.permissions = [
      {
        id: 'create_sessions',
        name: 'Create Sessions',
        description: 'Start new recording sessions',
        category: 'sessions'
      },
      {
        id: 'view_sessions',
        name: 'View Sessions',
        description: 'Access session recordings and transcripts',
        category: 'sessions'
      },
      {
        id: 'edit_sessions',
        name: 'Edit Sessions',
        description: 'Modify session content and metadata',
        category: 'sessions'
      },
      {
        id: 'delete_sessions',
        name: 'Delete Sessions',
        description: 'Remove sessions permanently',
        category: 'sessions'
      },
      {
        id: 'share_sessions',
        name: 'Share Sessions',
        description: 'Share sessions with external users',
        category: 'sessions'
      },
      {
        id: 'invite_members',
        name: 'Invite Members',
        description: 'Send invitations to new team members',
        category: 'members'
      },
      {
        id: 'remove_members',
        name: 'Remove Members',
        description: 'Remove members from the team',
        category: 'members'
      },
      {
        id: 'change_roles',
        name: 'Change Roles',
        description: 'Modify member roles and permissions',
        category: 'members'
      },
      {
        id: 'view_analytics',
        name: 'View Analytics',
        description: 'Access team analytics and insights',
        category: 'data'
      },
      {
        id: 'export_data',
        name: 'Export Data',
        description: 'Export team data and content',
        category: 'data'
      },
      {
        id: 'manage_settings',
        name: 'Manage Settings',
        description: 'Configure team settings and preferences',
        category: 'administration'
      },
      {
        id: 'manage_integrations',
        name: 'Manage Integrations',
        description: 'Set up and configure integrations',
        category: 'administration'
      },
      {
        id: 'manage_billing',
        name: 'Manage Billing',
        description: 'Access billing and subscription settings',
        category: 'administration'
      }
    ];

    this.roles = [
      { id: 'viewer', name: 'Viewer', description: 'Read-only access' },
      { id: 'member', name: 'Member', description: 'Standard team member' },
      { id: 'admin', name: 'Admin', description: 'Full team administration' }
    ];

    this.members = [];
    this.currentUser = null;
    this.viewMode = 'roles';
    this.isLoading = false;
    this.isSaving = false;
    this.hasChanges = false;
    this.permissionMatrix = {};
    this.memberPermissions = {};
    this.selectedMember = null;
    this.showMemberOverride = false;
    this.canManagePermissions = false;

    // Bind methods
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadPermissions();
    
    // Listen to team context updates
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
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
    this.canManagePermissions = teamContext.hasPermission('manage_settings');
    this.loadPermissions();
  }

  /**
   * Load permissions data
   */
  async loadPermissions() {
    if (!teamContext.currentTeam || !this.canManagePermissions) {
      return;
    }

    this.isLoading = true;

    try {
      if (window.api && window.api.teamView) {
        const [roleResult, memberResult] = await Promise.all([
          window.api.teamView.getTeamRolePermissions(teamContext.currentTeam.id),
          window.api.teamView.getTeamMembers(teamContext.currentTeam.id)
        ]);

        if (roleResult.success) {
          this.permissionMatrix = roleResult.permissions || {};
        }

        if (memberResult.success) {
          this.members = memberResult.members || [];
          await this.loadMemberPermissions();
        }
      }
    } catch (error) {
      console.error('[PermissionMatrix] Failed to load permissions:', error);
    }

    this.isLoading = false;
  }

  /**
   * Load individual member permissions
   */
  async loadMemberPermissions() {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getMemberPermissions({
          teamId: teamContext.currentTeam.id,
          memberIds: this.members.map(m => m.user_id)
        });

        if (result.success) {
          this.memberPermissions = result.permissions || {};
        }
      }
    } catch (error) {
      console.error('[PermissionMatrix] Failed to load member permissions:', error);
    }
  }

  /**
   * Toggle role permission
   */
  async toggleRolePermission(roleId, permissionId) {
    if (!this.canManagePermissions) return;

    const currentValue = this.permissionMatrix[roleId]?.[permissionId] || false;
    
    if (!this.permissionMatrix[roleId]) {
      this.permissionMatrix[roleId] = {};
    }
    
    this.permissionMatrix[roleId][permissionId] = !currentValue;
    this.hasChanges = true;
    this.requestUpdate();
  }

  /**
   * Toggle member permission override
   */
  async toggleMemberPermission(memberId, permissionId) {
    if (!this.canManagePermissions) return;

    if (!this.memberPermissions[memberId]) {
      this.memberPermissions[memberId] = {};
    }

    const currentValue = this.memberPermissions[memberId][permissionId];
    
    // Cycle through: undefined -> true -> false -> undefined
    if (currentValue === undefined) {
      this.memberPermissions[memberId][permissionId] = true;
    } else if (currentValue === true) {
      this.memberPermissions[memberId][permissionId] = false;
    } else {
      delete this.memberPermissions[memberId][permissionId];
    }

    this.hasChanges = true;
    this.requestUpdate();
  }

  /**
   * Reset member permission override
   */
  resetMemberPermission(memberId, permissionId) {
    if (!this.canManagePermissions) return;

    if (this.memberPermissions[memberId]) {
      delete this.memberPermissions[memberId][permissionId];
      this.hasChanges = true;
      this.requestUpdate();
    }
  }

  /**
   * Save permissions
   */
  async savePermissions() {
    if (!this.hasChanges || !this.canManagePermissions) return;

    this.isSaving = true;

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.updateTeamPermissions({
          teamId: teamContext.currentTeam.id,
          rolePermissions: this.permissionMatrix,
          memberPermissions: this.memberPermissions
        });

        if (result.success) {
          this.hasChanges = false;
          
          // Show success briefly
          setTimeout(() => {
            this.hasChanges = false;
          }, 2000);
        } else {
          console.error('[PermissionMatrix] Failed to save permissions:', result.error);
        }
      }
    } catch (error) {
      console.error('[PermissionMatrix] Failed to save permissions:', error);
    }

    this.isSaving = false;
  }

  /**
   * Get effective permission for member
   */
  getEffectivePermission(member, permissionId) {
    // Check member override first
    const memberOverride = this.memberPermissions[member.user_id]?.[permissionId];
    if (memberOverride !== undefined) {
      return { value: memberOverride, source: 'override' };
    }

    // Fall back to role permission
    const rolePermission = this.permissionMatrix[member.role]?.[permissionId] || false;
    return { value: rolePermission, source: 'role' };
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
   * Group permissions by category
   */
  getPermissionsByCategory() {
    const categories = {};
    this.permissions.forEach(permission => {
      if (!categories[permission.category]) {
        categories[permission.category] = [];
      }
      categories[permission.category].push(permission);
    });
    return categories;
  }

  /**
   * Render role matrix view
   */
  renderRoleMatrix() {
    return html`
      <div class="role-matrix">
        <div class="matrix-header">
          <h3 class="matrix-title">Role Permissions</h3>
          <p class="matrix-description">
            Configure what each role can do in your team. Member-specific overrides can be set in the Members view.
          </p>
        </div>
        
        <div class="matrix-grid">
          <!-- Header row -->
          <div class="matrix-cell header">Permission</div>
          ${this.roles.map(role => html`
            <div class="matrix-cell header">${role.name}</div>
          `)}

          <!-- Permission rows -->
          ${this.permissions.map(permission => html`
            <div class="matrix-cell permission-label">
              <div>
                <div class="permission-name">${permission.name}</div>
                <div class="permission-desc">${permission.description}</div>
              </div>
            </div>
            ${this.roles.map(role => html`
              <div class="matrix-cell">
                <div 
                  class="permission-checkbox ${this.permissionMatrix[role.id]?.[permission.id] ? 'checked' : ''} ${!this.canManagePermissions ? 'disabled' : ''}"
                  @click=${() => this.toggleRolePermission(role.id, permission.id)}
                ></div>
              </div>
            `)}
          `)}
        </div>
      </div>
    `;
  }

  /**
   * Render member view
   */
  renderMemberView() {
    const permissionCategories = this.getPermissionsByCategory();

    return html`
      <div class="member-view">
        <div class="member-list">
          <div class="member-list-header">
            <h3 class="member-list-title">Team Members</h3>
          </div>
          <div class="member-items">
            ${this.members.map(member => {
              const hasOverrides = this.memberPermissions[member.user_id] && 
                                 Object.keys(this.memberPermissions[member.user_id]).length > 0;
              
              return html`
                <div 
                  class="member-item ${this.selectedMember?.user_id === member.user_id ? 'selected' : ''}"
                  @click=${() => this.selectedMember = member}
                >
                  <div class="member-avatar">${this.getMemberInitials(member)}</div>
                  <div class="member-info">
                    <div class="member-name">${member.display_name || member.email}</div>
                    <div class="member-role">${member.role}</div>
                  </div>
                  ${hasOverrides ? html`<div class="override-indicator" title="Has permission overrides"></div>` : ''}
                </div>
              `;
            })}
          </div>
        </div>

        <div class="member-permissions">
          ${this.selectedMember ? html`
            <div class="member-permissions-header">
              <h3 class="member-permissions-title">${this.selectedMember.display_name || this.selectedMember.email}</h3>
              <p class="member-permissions-subtitle">
                Role: ${this.selectedMember.role} • Override specific permissions as needed
              </p>
            </div>
            <div class="member-permissions-content">
              ${Object.entries(permissionCategories).map(([category, permissions]) => html`
                <div class="permission-group">
                  <h4 class="permission-group-title">${category.replace('_', ' ')}</h4>
                  <div class="permission-list">
                    ${permissions.map(permission => {
                      const effective = this.getEffectivePermission(this.selectedMember, permission.id);
                      const hasOverride = this.memberPermissions[this.selectedMember.user_id]?.[permission.id] !== undefined;
                      
                      return html`
                        <div class="permission-item">
                          <div class="permission-item-info">
                            <div class="permission-item-name">${permission.name}</div>
                            <div class="permission-item-desc">${permission.description}</div>
                          </div>
                          <div class="permission-item-control">
                            <div class="permission-source ${effective.source}">${effective.source}</div>
                            <div 
                              class="permission-checkbox ${effective.value ? 'checked' : ''} ${!this.canManagePermissions ? 'disabled' : ''}"
                              @click=${() => this.toggleMemberPermission(this.selectedMember.user_id, permission.id)}
                            ></div>
                            ${hasOverride ? html`
                              <button 
                                class="reset-override-button"
                                @click=${() => this.resetMemberPermission(this.selectedMember.user_id, permission.id)}
                                title="Reset to role default"
                              >
                                Reset
                              </button>
                            ` : ''}
                          </div>
                        </div>
                      `;
                    })}
                  </div>
                </div>
              `)}
            </div>
          ` : html`
            <div class="empty-selection">
              Select a team member to manage their permissions
            </div>
          `}
        </div>
      </div>
    `;
  }

  render() {
    if (!teamContext.currentTeam) {
      return html`
        <div class="no-access">
          <div class="no-access-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
              <circle cx="12" cy="16" r="1"></circle>
              <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
            </svg>
          </div>
          <div>No team selected</div>
        </div>
      `;
    }

    if (!this.canManagePermissions) {
      return html`
        <div class="no-access">
          <div class="no-access-icon">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M9 12l2 2 4-4"></path>
              <path d="M21 12c-1 0-3-1-3-3s2-3 3-3 3 1 3 3-2 3-3 3"></path>
              <path d="M3 12c1 0 3-1 3-3s-2-3-3-3-3 1-3 3 2 3 3 3"></path>
              <path d="M13 12c0 1-1 3-3 3s-3-2-3-3 1-3 3-3 3 2 3 3z"></path>
            </svg>
          </div>
          <div>You don't have permission to manage team permissions.</div>
        </div>
      `;
    }

    return html`
      <div class="permission-container">
        <div class="permission-header">
          <div class="header-left">
            <h2 class="permission-title">Permission Management</h2>
            <div class="view-toggle">
              <button 
                class="view-option ${this.viewMode === 'roles' ? 'active' : ''}"
                @click=${() => this.viewMode = 'roles'}
              >
                Roles
              </button>
              <button 
                class="view-option ${this.viewMode === 'members' ? 'active' : ''}"
                @click=${() => this.viewMode = 'members'}
              >
                Members
              </button>
            </div>
          </div>

          <div class="header-actions">
            ${this.hasChanges ? html`
              <div class="save-status ${this.isSaving ? '' : this.hasChanges ? '' : 'saved'}">
                ${this.isSaving ? html`
                  <div class="glass-spinner"></div>
                  Saving...
                ` : this.hasChanges ? html`
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="6" x2="12" y2="12"></line>
                    <line x1="16" y1="10" x2="12" y2="14"></line>
                    <line x1="8" y1="10" x2="12" y2="14"></line>
                  </svg>
                  Unsaved changes
                ` : html`
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polyline points="20,6 9,17 4,12"></polyline>
                  </svg>
                  Saved
                `}
              </div>
              <button 
                class="glass-button primary small"
                @click=${this.savePermissions}
                ?disabled=${this.isSaving}
              >
                ${this.isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            ` : ''}
          </div>
        </div>

        <div class="permission-content">
          ${this.isLoading ? html`
            <div class="glass-loading">
              <div class="glass-spinner"></div>
              Loading permissions...
            </div>
          ` : this.viewMode === 'roles' ? this.renderRoleMatrix() : this.renderMemberView()}
        </div>
      </div>
    `;
  }
}

customElements.define('permission-matrix', PermissionMatrix);