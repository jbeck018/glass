import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';

/**
 * Team Settings Panel Component
 * Comprehensive team configuration and management interface
 * Includes general settings, permissions, integrations, and danger zone
 */
export class TeamSettingsPanel extends LitElement {
  static properties = {
    activeTab: { type: String, state: true },
    teamSettings: { type: Object, state: true },
    isLoading: { type: Boolean, state: true },
    isSaving: { type: Boolean, state: true },
    hasChanges: { type: Boolean, state: true },
    validationErrors: { type: Object, state: true },
    confirmationDialog: { type: Object, state: true },
    currentUser: { type: Object, state: true },
    canManageSettings: { type: Boolean, state: true }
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

      .settings-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        background: rgba(20, 20, 20, 0.8);
        border-radius: 12px;
        outline: 0.5px rgba(255, 255, 255, 0.2) solid;
        outline-offset: -1px;
        overflow: hidden;
      }

      .settings-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 16px 20px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: linear-gradient(135deg, rgba(0, 122, 255, 0.05) 0%, rgba(88, 86, 214, 0.05) 100%);
      }

      .settings-title {
        font-size: 16px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .settings-actions {
        display: flex;
        gap: 8px;
        align-items: center;
      }

      .save-indicator {
        font-size: 10px;
        color: rgba(255, 193, 7, 0.8);
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .save-indicator.saved {
        color: rgba(40, 167, 69, 0.8);
      }

      .settings-body {
        display: flex;
        flex: 1;
        overflow: hidden;
      }

      .settings-tabs {
        width: 200px;
        background: rgba(0, 0, 0, 0.2);
        border-right: 1px solid rgba(255, 255, 255, 0.1);
        overflow-y: auto;
        flex-shrink: 0;
      }

      .settings-tabs::-webkit-scrollbar {
        width: 4px;
      }

      .settings-tabs::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
      }

      .settings-tabs::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 2px;
      }

      .tab-list {
        padding: 12px 0;
      }

      .tab-section {
        margin-bottom: 16px;
      }

      .tab-section-title {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.5);
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.5px;
        padding: 0 16px 8px;
        margin: 0;
      }

      .tab-item {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 16px;
        color: rgba(255, 255, 255, 0.7);
        font-size: 12px;
        cursor: pointer;
        transition: all 0.15s ease;
        border: none;
        background: transparent;
        width: 100%;
        text-align: left;
      }

      .tab-item:hover {
        background: rgba(255, 255, 255, 0.05);
        color: rgba(255, 255, 255, 0.9);
      }

      .tab-item.active {
        background: rgba(0, 122, 255, 0.15);
        color: rgba(0, 122, 255, 0.9);
        border-right: 2px solid rgba(0, 122, 255, 0.8);
      }

      .tab-icon {
        width: 16px;
        height: 16px;
        flex-shrink: 0;
      }

      .settings-content {
        flex: 1;
        overflow-y: auto;
        padding: 20px;
      }

      .settings-content::-webkit-scrollbar {
        width: 6px;
      }

      .settings-content::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 3px;
      }

      .settings-content::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      .content-section {
        margin-bottom: 32px;
      }

      .content-section:last-child {
        margin-bottom: 0;
      }

      .section-header {
        margin-bottom: 16px;
      }

      .section-title {
        font-size: 14px;
        font-weight: 600;
        color: white;
        margin: 0 0 4px 0;
      }

      .section-description {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
        line-height: 1.4;
      }

      .setting-group {
        background: rgba(255, 255, 255, 0.03);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        padding: 16px;
        margin-bottom: 16px;
      }

      .setting-item {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        margin-bottom: 16px;
      }

      .setting-item:last-child {
        margin-bottom: 0;
      }

      .setting-info {
        flex: 1;
        margin-right: 16px;
      }

      .setting-label {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin: 0 0 4px 0;
      }

      .setting-description {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
        line-height: 1.3;
      }

      .setting-control {
        flex-shrink: 0;
      }

      .setting-input {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: white;
        border-radius: 4px;
        padding: 8px 10px;
        font-size: 11px;
        outline: none;
        transition: border-color 0.15s ease;
        min-width: 200px;
      }

      .setting-input::placeholder {
        color: rgba(255, 255, 255, 0.4);
      }

      .setting-input:focus {
        border-color: rgba(0, 122, 255, 0.6);
        box-shadow: 0 0 0 2px rgba(0, 122, 255, 0.1);
      }

      .setting-input.error {
        border-color: rgba(255, 59, 48, 0.6);
      }

      .setting-textarea {
        min-height: 60px;
        resize: vertical;
        font-family: inherit;
      }

      .setting-select {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: white;
        border-radius: 4px;
        padding: 8px 10px;
        font-size: 11px;
        outline: none;
        cursor: pointer;
        min-width: 120px;
      }

      .setting-select:focus {
        border-color: rgba(0, 122, 255, 0.6);
      }

      .setting-select option {
        background: #1a1a1a;
        color: white;
      }

      .toggle-switch {
        position: relative;
        width: 44px;
        height: 24px;
        background: rgba(255, 255, 255, 0.2);
        border-radius: 12px;
        cursor: pointer;
        transition: background-color 0.15s ease;
      }

      .toggle-switch.enabled {
        background: rgba(0, 122, 255, 0.8);
      }

      .toggle-switch::after {
        content: '';
        position: absolute;
        top: 2px;
        left: 2px;
        width: 20px;
        height: 20px;
        background: white;
        border-radius: 50%;
        transition: transform 0.15s ease;
      }

      .toggle-switch.enabled::after {
        transform: translateX(20px);
      }

      .danger-zone {
        background: rgba(255, 59, 48, 0.05);
        border: 1px solid rgba(255, 59, 48, 0.2);
        border-radius: 8px;
        padding: 16px;
      }

      .danger-title {
        font-size: 13px;
        font-weight: 600;
        color: rgba(255, 59, 48, 0.9);
        margin: 0 0 8px 0;
        display: flex;
        align-items: center;
        gap: 8px;
      }

      .danger-description {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.7);
        margin: 0 0 16px 0;
        line-height: 1.4;
      }

      .danger-actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }

      .danger-button {
        padding: 6px 12px;
        font-size: 11px;
        font-weight: 500;
        border-radius: 4px;
        cursor: pointer;
        transition: all 0.15s ease;
        border: 1px solid rgba(255, 59, 48, 0.4);
        background: rgba(255, 59, 48, 0.1);
        color: rgba(255, 59, 48, 0.9);
        outline: none;
      }

      .danger-button:hover {
        background: rgba(255, 59, 48, 0.2);
        border-color: rgba(255, 59, 48, 0.6);
      }

      .error-message {
        font-size: 10px;
        color: rgba(255, 59, 48, 0.9);
        margin-top: 4px;
        display: flex;
        align-items: center;
        gap: 4px;
      }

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
        border-radius: 8px;
      }

      .confirmation-dialog {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.5);
        backdrop-filter: blur(8px);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 3000;
      }

      .dialog-content {
        background: rgba(20, 20, 20, 0.95);
        border-radius: 12px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        padding: 20px;
        max-width: 400px;
        width: 90%;
        backdrop-filter: blur(20px);
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
      }

      .dialog-title {
        font-size: 14px;
        font-weight: 600;
        color: white;
        margin: 0 0 8px 0;
      }

      .dialog-message {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.7);
        margin: 0 0 20px 0;
        line-height: 1.4;
      }

      .dialog-actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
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

      .permission-matrix {
        display: grid;
        grid-template-columns: 1fr repeat(3, 80px);
        gap: 8px;
        align-items: center;
        font-size: 10px;
      }

      .permission-header {
        font-weight: 600;
        color: rgba(255, 255, 255, 0.8);
        text-align: center;
        padding: 8px 4px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 4px;
      }

      .permission-row {
        display: contents;
      }

      .permission-label {
        color: rgba(255, 255, 255, 0.7);
        padding: 8px 0;
      }

      .permission-cell {
        text-align: center;
        padding: 4px;
      }

      .permission-checkbox {
        width: 14px;
        height: 14px;
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-radius: 2px;
        cursor: pointer;
        position: relative;
        transition: all 0.15s ease;
      }

      .permission-checkbox.checked {
        background: rgba(0, 122, 255, 0.8);
        border-color: rgba(0, 122, 255, 0.8);
      }

      .permission-checkbox.checked::after {
        content: '✓';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        color: white;
        font-size: 10px;
        font-weight: bold;
      }

      .integration-item {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 12px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        margin-bottom: 8px;
      }

      .integration-icon {
        width: 32px;
        height: 32px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }

      .integration-info {
        flex: 1;
      }

      .integration-name {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin: 0 0 2px 0;
      }

      .integration-description {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
      }

      .integration-status {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 10px;
        color: rgba(40, 167, 69, 0.8);
      }

      .integration-status.disconnected {
        color: rgba(108, 117, 125, 0.8);
      }

      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }
    `
  ];

  constructor() {
    super();
    this.activeTab = 'general';
    this.teamSettings = {};
    this.isLoading = false;
    this.isSaving = false;
    this.hasChanges = false;
    this.validationErrors = {};
    this.confirmationDialog = null;
    this.currentUser = null;
    this.canManageSettings = false;

    // Bind methods
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadTeamSettings();
    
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
    this.canManageSettings = teamContext.hasPermission('manage_settings');
    this.loadTeamSettings();
  }

  /**
   * Load team settings
   */
  async loadTeamSettings() {
    if (!teamContext.currentTeam || !this.canManageSettings) {
      return;
    }

    this.isLoading = true;

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getTeamSettings(teamContext.currentTeam.id);
        if (result.success) {
          this.teamSettings = result.settings || {};
        }
      }
    } catch (error) {
      console.error('[TeamSettingsPanel] Failed to load settings:', error);
    }

    this.isLoading = false;
  }

  /**
   * Handle setting change
   */
  handleSettingChange(path, value) {
    const keys = path.split('.');
    const newSettings = { ...this.teamSettings };
    
    let current = newSettings;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }
    current[keys[keys.length - 1]] = value;

    this.teamSettings = newSettings;
    this.hasChanges = true;

    // Clear validation error for this field
    if (this.validationErrors[path]) {
      this.validationErrors = { ...this.validationErrors };
      delete this.validationErrors[path];
    }
  }

  /**
   * Save settings
   */
  async saveSettings() {
    if (!this.hasChanges) return;

    this.isSaving = true;
    this.validationErrors = {};

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.updateTeamSettings({
          teamId: teamContext.currentTeam.id,
          settings: this.teamSettings
        });

        if (result.success) {
          this.hasChanges = false;
          
          // Show success briefly
          setTimeout(() => {
            this.hasChanges = false;
          }, 2000);
        } else {
          this.validationErrors.general = result.error || 'Failed to save settings';
        }
      }
    } catch (error) {
      console.error('[TeamSettingsPanel] Failed to save settings:', error);
      this.validationErrors.general = 'Failed to save settings';
    }

    this.isSaving = false;
  }

  /**
   * Show confirmation dialog
   */
  showConfirmation(title, message, action) {
    this.confirmationDialog = { title, message, action };
  }

  /**
   * Hide confirmation dialog
   */
  hideConfirmation() {
    this.confirmationDialog = null;
  }

  /**
   * Handle dangerous actions
   */
  async handleDangerousAction(action) {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.performTeamAction({
          teamId: teamContext.currentTeam.id,
          action
        });

        if (result.success) {
          this.hideConfirmation();
          
          // Dispatch event for parent components
          this.dispatchEvent(new CustomEvent('team-action-performed', {
            detail: { action, result },
            bubbles: true,
            composed: true
          }));
        } else {
          this.validationErrors.general = result.error || `Failed to ${action}`;
        }
      }
    } catch (error) {
      console.error(`[TeamSettingsPanel] Failed to ${action}:`, error);
      this.validationErrors.general = `Failed to ${action}`;
    }
  }

  /**
   * Render tab content
   */
  renderTabContent() {
    if (!this.canManageSettings) {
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
          <div>You don't have permission to manage team settings.</div>
        </div>
      `;
    }

    switch (this.activeTab) {
      case 'general':
        return this.renderGeneralSettings();
      case 'permissions':
        return this.renderPermissionSettings();
      case 'integrations':
        return this.renderIntegrationSettings();
      case 'advanced':
        return this.renderAdvancedSettings();
      case 'danger':
        return this.renderDangerZone();
      default:
        return html`<div>Invalid tab</div>`;
    }
  }

  /**
   * Render general settings
   */
  renderGeneralSettings() {
    return html`
      <div class="content-section">
        <div class="section-header">
          <h3 class="section-title">General Settings</h3>
          <p class="section-description">Basic team information and configuration</p>
        </div>

        <div class="setting-group">
          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Team Name</div>
              <div class="setting-description">The display name for your team</div>
            </div>
            <div class="setting-control">
              <input 
                type="text" 
                class="setting-input ${this.validationErrors['general.name'] ? 'error' : ''}"
                .value=${this.teamSettings.general?.name || ''}
                @input=${(e) => this.handleSettingChange('general.name', e.target.value)}
                placeholder="Enter team name"
              >
              ${this.validationErrors['general.name'] ? html`
                <div class="error-message">${this.validationErrors['general.name']}</div>
              ` : ''}
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Description</div>
              <div class="setting-description">A brief description of your team's purpose</div>
            </div>
            <div class="setting-control">
              <textarea 
                class="setting-input setting-textarea"
                .value=${this.teamSettings.general?.description || ''}
                @input=${(e) => this.handleSettingChange('general.description', e.target.value)}
                placeholder="Describe your team..."
              ></textarea>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Privacy Level</div>
              <div class="setting-description">Control who can discover and join your team</div>
            </div>
            <div class="setting-control">
              <select 
                class="setting-select"
                .value=${this.teamSettings.general?.privacy || 'private'}
                @change=${(e) => this.handleSettingChange('general.privacy', e.target.value)}
              >
                <option value="private">Private</option>
                <option value="internal">Internal</option>
                <option value="public">Public</option>
              </select>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Allow Member Invites</div>
              <div class="setting-description">Let team members invite others</div>
            </div>
            <div class="setting-control">
              <div 
                class="toggle-switch ${this.teamSettings.general?.allowMemberInvites ? 'enabled' : ''}"
                @click=${() => this.handleSettingChange('general.allowMemberInvites', !this.teamSettings.general?.allowMemberInvites)}
              ></div>
            </div>
          </div>
        </div>
      </div>

      <div class="content-section">
        <div class="section-header">
          <h3 class="section-title">Collaboration Settings</h3>
          <p class="section-description">Configure how team members work together</p>
        </div>

        <div class="setting-group">
          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Default Session Privacy</div>
              <div class="setting-description">Default privacy for new sessions</div>
            </div>
            <div class="setting-control">
              <select 
                class="setting-select"
                .value=${this.teamSettings.collaboration?.defaultSessionPrivacy || 'team'}
                @change=${(e) => this.handleSettingChange('collaboration.defaultSessionPrivacy', e.target.value)}
              >
                <option value="private">Private</option>
                <option value="team">Team Only</option>
                <option value="public">Public</option>
              </select>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Real-time Collaboration</div>
              <div class="setting-description">Enable live collaboration features</div>
            </div>
            <div class="setting-control">
              <div 
                class="toggle-switch ${this.teamSettings.collaboration?.realTimeEnabled ? 'enabled' : ''}"
                @click=${() => this.handleSettingChange('collaboration.realTimeEnabled', !this.teamSettings.collaboration?.realTimeEnabled)}
              ></div>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Auto-save Sessions</div>
              <div class="setting-description">Automatically save session content</div>
            </div>
            <div class="setting-control">
              <div 
                class="toggle-switch ${this.teamSettings.collaboration?.autoSave ? 'enabled' : ''}"
                @click=${() => this.handleSettingChange('collaboration.autoSave', !this.teamSettings.collaboration?.autoSave)}
              ></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Render permission settings
   */
  renderPermissionSettings() {
    const permissions = [
      { key: 'create_sessions', label: 'Create Sessions' },
      { key: 'manage_members', label: 'Manage Members' },
      { key: 'manage_settings', label: 'Manage Settings' },
      { key: 'view_analytics', label: 'View Analytics' },
      { key: 'export_data', label: 'Export Data' },
      { key: 'manage_integrations', label: 'Manage Integrations' }
    ];

    const roles = ['viewer', 'member', 'admin'];

    return html`
      <div class="content-section">
        <div class="section-header">
          <h3 class="section-title">Role Permissions</h3>
          <p class="section-description">Configure what each role can do in your team</p>
        </div>

        <div class="setting-group">
          <div class="permission-matrix">
            <div class="permission-header">Permission</div>
            ${roles.map(role => html`
              <div class="permission-header" style="text-transform: capitalize;">${role}</div>
            `)}

            ${permissions.map(permission => html`
              <div class="permission-row">
                <div class="permission-label">${permission.label}</div>
                ${roles.map(role => html`
                  <div class="permission-cell">
                    <div 
                      class="permission-checkbox ${this.teamSettings.permissions?.[role]?.[permission.key] ? 'checked' : ''}"
                      @click=${() => this.handleSettingChange(`permissions.${role}.${permission.key}`, !this.teamSettings.permissions?.[role]?.[permission.key])}
                    ></div>
                  </div>
                `)}
              </div>
            `)}
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Render integration settings
   */
  renderIntegrationSettings() {
    const integrations = [
      {
        id: 'slack',
        name: 'Slack',
        description: 'Send notifications to Slack channels',
        connected: this.teamSettings.integrations?.slack?.enabled || false
      },
      {
        id: 'discord',
        name: 'Discord',
        description: 'Post updates to Discord channels',
        connected: this.teamSettings.integrations?.discord?.enabled || false
      },
      {
        id: 'webhooks',
        name: 'Webhooks',
        description: 'Send data to custom endpoints',
        connected: this.teamSettings.integrations?.webhooks?.enabled || false
      }
    ];

    return html`
      <div class="content-section">
        <div class="section-header">
          <h3 class="section-title">Team Integrations</h3>
          <p class="section-description">Connect your team with external services</p>
        </div>

        <div class="setting-group">
          ${integrations.map(integration => html`
            <div class="integration-item">
              <div class="integration-icon">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
                </svg>
              </div>
              <div class="integration-info">
                <div class="integration-name">${integration.name}</div>
                <div class="integration-description">${integration.description}</div>
              </div>
              <div class="integration-status ${integration.connected ? 'connected' : 'disconnected'}">
                <div class="status-dot"></div>
                ${integration.connected ? 'Connected' : 'Disconnected'}
              </div>
              <div class="setting-control">
                <button 
                  class="glass-button ${integration.connected ? 'danger' : 'primary'} small"
                  @click=${() => this.handleSettingChange(`integrations.${integration.id}.enabled`, !integration.connected)}
                >
                  ${integration.connected ? 'Disconnect' : 'Connect'}
                </button>
              </div>
            </div>
          `)}
        </div>
      </div>
    `;
  }

  /**
   * Render advanced settings
   */
  renderAdvancedSettings() {
    return html`
      <div class="content-section">
        <div class="section-header">
          <h3 class="section-title">Advanced Settings</h3>
          <p class="section-description">Advanced configuration options</p>
        </div>

        <div class="setting-group">
          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Data Retention</div>
              <div class="setting-description">How long to keep team data</div>
            </div>
            <div class="setting-control">
              <select 
                class="setting-select"
                .value=${this.teamSettings.advanced?.dataRetention || '365'}
                @change=${(e) => this.handleSettingChange('advanced.dataRetention', e.target.value)}
              >
                <option value="30">30 days</option>
                <option value="90">90 days</option>
                <option value="365">1 year</option>
                <option value="forever">Forever</option>
              </select>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">API Access</div>
              <div class="setting-description">Allow API access to team data</div>
            </div>
            <div class="setting-control">
              <div 
                class="toggle-switch ${this.teamSettings.advanced?.apiAccess ? 'enabled' : ''}"
                @click=${() => this.handleSettingChange('advanced.apiAccess', !this.teamSettings.advanced?.apiAccess)}
              ></div>
            </div>
          </div>

          <div class="setting-item">
            <div class="setting-info">
              <div class="setting-label">Audit Logging</div>
              <div class="setting-description">Log all team actions for compliance</div>
            </div>
            <div class="setting-control">
              <div 
                class="toggle-switch ${this.teamSettings.advanced?.auditLogging ? 'enabled' : ''}"
                @click=${() => this.handleSettingChange('advanced.auditLogging', !this.teamSettings.advanced?.auditLogging)}
              ></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * Render danger zone
   */
  renderDangerZone() {
    return html`
      <div class="content-section">
        <div class="section-header">
          <h3 class="section-title">Danger Zone</h3>
          <p class="section-description">Irreversible actions that affect your team</p>
        </div>

        <div class="danger-zone">
          <div class="danger-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
              <line x1="12" y1="9" x2="12" y2="13"></line>
              <line x1="12" y1="17" x2="12.01" y2="17"></line>
            </svg>
            Delete Team
          </div>
          <div class="danger-description">
            Permanently delete this team and all associated data. This action cannot be undone.
          </div>
          <div class="danger-actions">
            <button 
              class="danger-button"
              @click=${() => this.showConfirmation(
                'Delete Team',
                'Are you sure you want to delete this team? All data will be permanently lost.',
                () => this.handleDangerousAction('delete')
              )}
            >
              Delete Team
            </button>
          </div>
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
              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
              <circle cx="9" cy="7" r="4"></circle>
              <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
              <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
            </svg>
          </div>
          <div>No team selected</div>
        </div>
      `;
    }

    return html`
      <div class="settings-container">
        <div class="settings-header">
          <h2 class="settings-title">Team Settings</h2>
          <div class="settings-actions">
            ${this.hasChanges ? html`
              <div class="save-indicator ${this.isSaving ? '' : this.hasChanges ? '' : 'saved'}">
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
                @click=${this.saveSettings}
                ?disabled=${this.isSaving}
              >
                ${this.isSaving ? 'Saving...' : 'Save Changes'}
              </button>
            ` : ''}
          </div>
        </div>

        <div class="settings-body">
          <div class="settings-tabs">
            <div class="tab-list">
              <div class="tab-section">
                <h4 class="tab-section-title">Settings</h4>
                <button 
                  class="tab-item ${this.activeTab === 'general' ? 'active' : ''}"
                  @click=${() => this.activeTab = 'general'}
                >
                  <svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="3"></circle>
                    <path d="M12 1v6m0 6v6m11-7h-6m-6 0H1m11-7a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM7 1a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm10 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"></path>
                  </svg>
                  General
                </button>
                <button 
                  class="tab-item ${this.activeTab === 'permissions' ? 'active' : ''}"
                  @click=${() => this.activeTab = 'permissions'}
                >
                  <svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <rect x="3" y="11" width="18" height="11" rx="2" ry="2"></rect>
                    <circle cx="12" cy="16" r="1"></circle>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                  Permissions
                </button>
                <button 
                  class="tab-item ${this.activeTab === 'integrations' ? 'active' : ''}"
                  @click=${() => this.activeTab = 'integrations'}
                >
                  <svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"></path>
                  </svg>
                  Integrations
                </button>
                <button 
                  class="tab-item ${this.activeTab === 'advanced' ? 'active' : ''}"
                  @click=${() => this.activeTab = 'advanced'}
                >
                  <svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <polygon points="12 2 15.09 8.26 22 9 17 14.74 18.18 21.02 12 17.77 5.82 21.02 7 14.74 2 9 8.91 8.26 12 2"></polygon>
                  </svg>
                  Advanced
                </button>
              </div>

              <div class="tab-section">
                <h4 class="tab-section-title">Danger Zone</h4>
                <button 
                  class="tab-item ${this.activeTab === 'danger' ? 'active' : ''}"
                  @click=${() => this.activeTab = 'danger'}
                >
                  <svg class="tab-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
                    <line x1="12" y1="9" x2="12" y2="13"></line>
                    <line x1="12" y1="17" x2="12.01" y2="17"></line>
                  </svg>
                  Delete Team
                </button>
              </div>
            </div>
          </div>

          <div class="settings-content">
            ${this.isLoading ? html`
              <div class="glass-loading">
                <div class="glass-spinner"></div>
                Loading settings...
              </div>
            ` : this.renderTabContent()}
          </div>
        </div>
      </div>

      ${this.confirmationDialog ? html`
        <div class="confirmation-dialog" @click=${this.hideConfirmation}>
          <div class="dialog-content" @click=${(e) => e.stopPropagation()}>
            <h3 class="dialog-title">${this.confirmationDialog.title}</h3>
            <p class="dialog-message">${this.confirmationDialog.message}</p>
            <div class="dialog-actions">
              <button class="glass-button" @click=${this.hideConfirmation}>
                Cancel
              </button>
              <button class="glass-button danger" @click=${this.confirmationDialog.action}>
                Confirm
              </button>
            </div>
          </div>
        </div>
      ` : ''}
    `;
  }
}

customElements.define('team-settings-panel', TeamSettingsPanel);