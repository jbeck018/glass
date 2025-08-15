import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import './TeamCreationWizard.js';
import './TeamSettingsPanel.js';
import './TeamCollaborationPanel.js';
import './PermissionMatrix.js';
import './TeamMemberManagement.js';
import './TeamDashboard.js';

/**
 * Team Management Demo Component
 * Demonstrates all team management UI components in a single interface
 * Perfect for testing and showcasing the complete Glass team management system
 */
export class TeamManagementDemo extends LitElement {
  static properties = {
    currentView: { type: String, state: true },
    showWizard: { type: Boolean, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        width: 100%;
        height: 100vh;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        position: relative;
      }

      .demo-container {
        display: flex;
        flex-direction: column;
        height: 100%;
        max-width: 1400px;
        margin: 0 auto;
        padding: 20px;
        box-sizing: border-box;
      }

      .demo-header {
        display: flex;
        justify-content: between;
        align-items: center;
        margin-bottom: 20px;
        background: rgba(20, 20, 20, 0.8);
        border-radius: 12px;
        padding: 16px 20px;
        outline: 0.5px rgba(255, 255, 255, 0.2) solid;
        outline-offset: -1px;
      }

      .demo-title {
        font-size: 20px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .demo-subtitle {
        font-size: 12px;
        color: rgba(255, 255, 255, 0.7);
        margin: 4px 0 0 0;
      }

      .demo-actions {
        display: flex;
        gap: 8px;
        align-items: center;
      }

      .view-tabs {
        display: flex;
        background: rgba(0, 0, 0, 0.3);
        border-radius: 8px;
        padding: 4px;
        gap: 2px;
      }

      .view-tab {
        padding: 8px 16px;
        font-size: 11px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.6);
        background: transparent;
        border: none;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.15s ease;
        white-space: nowrap;
      }

      .view-tab:hover {
        background: rgba(255, 255, 255, 0.05);
        color: rgba(255, 255, 255, 0.8);
      }

      .view-tab.active {
        background: rgba(0, 122, 255, 0.3);
        color: rgba(0, 122, 255, 0.9);
      }

      .demo-content {
        flex: 1;
        display: flex;
        gap: 20px;
        min-height: 0;
      }

      .main-content {
        flex: 1;
        background: transparent;
        border-radius: 12px;
        overflow: hidden;
        min-width: 0;
      }

      .sidebar {
        width: 300px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        flex-shrink: 0;
      }

      .sidebar-panel {
        background: rgba(20, 20, 20, 0.8);
        border-radius: 12px;
        outline: 0.5px rgba(255, 255, 255, 0.2) solid;
        outline-offset: -1px;
        overflow: hidden;
      }

      .panel-header {
        padding: 12px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(0, 0, 0, 0.2);
      }

      .panel-title {
        font-size: 12px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .panel-content {
        padding: 16px;
        max-height: 200px;
        overflow-y: auto;
        font-size: 11px;
        color: rgba(255, 255, 255, 0.7);
        line-height: 1.4;
      }

      .component-info {
        margin-bottom: 12px;
      }

      .component-name {
        font-weight: 500;
        color: rgba(0, 122, 255, 0.9);
        margin-bottom: 4px;
      }

      .feature-list {
        list-style: none;
        padding: 0;
        margin: 8px 0;
      }

      .feature-list li {
        padding: 2px 0;
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
      }

      .feature-list li::before {
        content: '•';
        color: rgba(0, 122, 255, 0.6);
        margin-right: 6px;
      }

      .status-indicator {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 10px;
        color: rgba(40, 167, 69, 0.8);
      }

      .status-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: currentColor;
      }

      .hidden {
        display: none !important;
      }

      /* Responsive adjustments */
      @media (max-width: 1200px) {
        .demo-content {
          flex-direction: column;
        }
        
        .sidebar {
          width: 100%;
          flex-direction: row;
          overflow-x: auto;
        }
        
        .sidebar-panel {
          min-width: 250px;
          flex-shrink: 0;
        }
      }

      @media (max-width: 768px) {
        .demo-container {
          padding: 10px;
        }
        
        .demo-header {
          flex-direction: column;
          gap: 12px;
          align-items: flex-start;
        }
        
        .view-tabs {
          flex-wrap: wrap;
        }
        
        .sidebar {
          flex-direction: column;
        }
        
        .sidebar-panel {
          min-width: auto;
        }
      }
    `
  ];

  constructor() {
    super();
    this.currentView = 'dashboard';
    this.showWizard = false;
  }

  /**
   * Show team creation wizard
   */
  showTeamCreationWizard() {
    this.showWizard = true;
    const wizard = this.shadowRoot.querySelector('team-creation-wizard');
    if (wizard) {
      wizard.show();
    }
  }

  /**
   * Handle wizard events
   */
  handleWizardEvent(event) {
    console.log('[TeamManagementDemo] Wizard event:', event.type, event.detail);
    
    if (event.type === 'team-created') {
      // Switch to member management after team creation
      this.currentView = 'members';
    }
  }

  /**
   * Handle other component events
   */
  handleComponentEvent(event) {
    console.log('[TeamManagementDemo] Component event:', event.type, event.detail);
  }

  /**
   * Render current view
   */
  renderCurrentView() {
    switch (this.currentView) {
      case 'dashboard':
        return html`<team-dashboard @component-event=${this.handleComponentEvent}></team-dashboard>`;
      case 'members':
        return html`<team-member-management @member-invited=${this.handleComponentEvent} @member-removed=${this.handleComponentEvent}></team-member-management>`;
      case 'collaboration':
        return html`<team-collaboration-panel @workspace-joined=${this.handleComponentEvent}></team-collaboration-panel>`;
      case 'settings':
        return html`<team-settings-panel @team-action-performed=${this.handleComponentEvent}></team-settings-panel>`;
      case 'permissions':
        return html`<permission-matrix></permission-matrix>`;
      default:
        return html`<div>Select a view from the tabs above</div>`;
    }
  }

  render() {
    return html`
      <div class="demo-container">
        <div class="demo-header">
          <div>
            <h1 class="demo-title">Glass Team Management Demo</h1>
            <p class="demo-subtitle">Complete team collaboration UI components with Glass design system</p>
          </div>
          
          <div class="demo-actions">
            <div class="view-tabs">
              <button 
                class="view-tab ${this.currentView === 'dashboard' ? 'active' : ''}"
                @click=${() => this.currentView = 'dashboard'}
              >
                Dashboard
              </button>
              <button 
                class="view-tab ${this.currentView === 'members' ? 'active' : ''}"
                @click=${() => this.currentView = 'members'}
              >
                Members
              </button>
              <button 
                class="view-tab ${this.currentView === 'collaboration' ? 'active' : ''}"
                @click=${() => this.currentView = 'collaboration'}
              >
                Collaboration
              </button>
              <button 
                class="view-tab ${this.currentView === 'settings' ? 'active' : ''}"
                @click=${() => this.currentView = 'settings'}
              >
                Settings
              </button>
              <button 
                class="view-tab ${this.currentView === 'permissions' ? 'active' : ''}"
                @click=${() => this.currentView = 'permissions'}
              >
                Permissions
              </button>
            </div>
            
            <button 
              class="glass-button primary"
              @click=${this.showTeamCreationWizard}
            >
              + Create Team
            </button>
          </div>
        </div>

        <div class="demo-content">
          <div class="main-content">
            ${this.renderCurrentView()}
          </div>

          <div class="sidebar">
            <div class="sidebar-panel">
              <div class="panel-header">
                <h3 class="panel-title">Component Overview</h3>
              </div>
              <div class="panel-content">
                <div class="component-info">
                  <div class="component-name">Current: ${this.currentView.charAt(0).toUpperCase() + this.currentView.slice(1)}</div>
                  <div class="status-indicator">
                    <div class="status-dot"></div>
                    Component loaded and active
                  </div>
                </div>
                
                ${this.currentView === 'dashboard' ? html`
                  <ul class="feature-list">
                    <li>Team analytics and metrics</li>
                    <li>Session statistics</li>
                    <li>Member activity overview</li>
                    <li>AI usage tracking</li>
                    <li>Real-time updates</li>
                  </ul>
                ` : this.currentView === 'members' ? html`
                  <ul class="feature-list">
                    <li>Invite team members</li>
                    <li>Manage member roles</li>
                    <li>View member activity</li>
                    <li>Remove members</li>
                    <li>Real-time presence</li>
                  </ul>
                ` : this.currentView === 'collaboration' ? html`
                  <ul class="feature-list">
                    <li>Live member presence</li>
                    <li>Activity feed</li>
                    <li>Active workspaces</li>
                    <li>Real-time notifications</li>
                    <li>WebSocket integration</li>
                  </ul>
                ` : this.currentView === 'settings' ? html`
                  <ul class="feature-list">
                    <li>Team configuration</li>
                    <li>Privacy settings</li>
                    <li>Integration management</li>
                    <li>Advanced options</li>
                    <li>Danger zone actions</li>
                  </ul>
                ` : html`
                  <ul class="feature-list">
                    <li>Role-based permissions</li>
                    <li>Member overrides</li>
                    <li>Visual permission matrix</li>
                    <li>Granular control</li>
                    <li>Real-time updates</li>
                  </ul>
                `}
              </div>
            </div>

            <div class="sidebar-panel">
              <div class="panel-header">
                <h3 class="panel-title">Design Features</h3>
              </div>
              <div class="panel-content">
                <ul class="feature-list">
                  <li>Glass UI design system</li>
                  <li>Pixel-perfect implementation</li>
                  <li>Smooth animations & transitions</li>
                  <li>Responsive design</li>
                  <li>Accessibility compliant</li>
                  <li>Glass-bypass mode support</li>
                  <li>LitElement architecture</li>
                  <li>Modern JavaScript (ES2020+)</li>
                  <li>Error states & loading indicators</li>
                  <li>Cross-browser compatibility</li>
                </ul>
              </div>
            </div>

            <div class="sidebar-panel">
              <div class="panel-header">
                <h3 class="panel-title">Available Components</h3>
              </div>
              <div class="panel-content">
                <div class="component-info">
                  <div class="component-name">TeamCreationWizard</div>
                  Multi-step team creation flow
                </div>
                <div class="component-info">
                  <div class="component-name">TeamMemberManagement</div>
                  Member invitations and role management
                </div>
                <div class="component-info">
                  <div class="component-name">TeamCollaborationPanel</div>
                  Real-time collaboration interface
                </div>
                <div class="component-info">
                  <div class="component-name">TeamSettingsPanel</div>
                  Comprehensive team configuration
                </div>
                <div class="component-info">
                  <div class="component-name">PermissionMatrix</div>
                  Visual permission management
                </div>
                <div class="component-info">
                  <div class="component-name">TeamDashboard</div>
                  Analytics and team overview
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Team Creation Wizard (Modal) -->
      <team-creation-wizard
        @team-created=${this.handleWizardEvent}
        @wizard-closed=${() => this.showWizard = false}
      ></team-creation-wizard>
    `;
  }
}

customElements.define('team-management-demo', TeamManagementDemo);