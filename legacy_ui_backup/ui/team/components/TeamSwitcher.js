import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';
import { teamContext } from '../shared/teamContext.js';

/**
 * Team Switcher Component
 * Provides dropdown interface for switching between user's teams
 * Follows Glass UI design patterns with glass-bypass support
 */
export class TeamSwitcher extends LitElement {
  static properties = {
    currentTeam: { type: Object, state: true },
    availableTeams: { type: Array, state: true },
    isDropdownOpen: { type: Boolean, state: true },
    isLoading: { type: Boolean, state: true },
    compact: { type: Boolean },
    disabled: { type: Boolean }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: inline-block;
        position: relative;
      }

      .team-switcher {
        position: relative;
      }

      .current-team-button {
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 8px 12px;
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 6px;
        color: white;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.15s ease;
        outline: none;
        min-width: 140px;
        white-space: nowrap;
      }

      .current-team-button:hover:not(:disabled) {
        background: rgba(255, 255, 255, 0.15);
        border-color: rgba(255, 255, 255, 0.3);
      }

      .current-team-button:disabled {
        opacity: 0.5;
        cursor: not-allowed;
      }

      .current-team-button.open {
        border-color: rgba(0, 122, 255, 0.6);
        background: rgba(0, 122, 255, 0.1);
      }

      :host([compact]) .current-team-button {
        padding: 6px 8px;
        font-size: 11px;
        min-width: 100px;
      }

      .team-icon {
        width: 18px;
        height: 18px;
        border-radius: 4px;
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 10px;
        font-weight: 600;
        color: white;
        flex-shrink: 0;
      }

      :host([compact]) .team-icon {
        width: 16px;
        height: 16px;
        font-size: 9px;
      }

      .team-name {
        flex: 1;
        text-overflow: ellipsis;
        overflow: hidden;
      }

      .dropdown-arrow {
        width: 0;
        height: 0;
        border-left: 4px solid transparent;
        border-right: 4px solid transparent;
        border-top: 4px solid rgba(255, 255, 255, 0.7);
        transition: transform 0.15s ease;
      }

      .current-team-button.open .dropdown-arrow {
        transform: rotate(180deg);
      }

      .team-dropdown {
        position: absolute;
        top: calc(100% + 4px);
        left: 0;
        right: 0;
        z-index: 1000;
        background: rgba(20, 20, 20, 0.95);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 8px;
        backdrop-filter: blur(20px);
        box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4);
        overflow: hidden;
        max-height: 300px;
        overflow-y: auto;
      }

      .team-dropdown::-webkit-scrollbar {
        width: 4px;
      }

      .team-dropdown::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
      }

      .team-dropdown::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 2px;
      }

      .dropdown-header {
        padding: 8px 12px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        font-weight: 500;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .team-option {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        color: white;
        font-size: 12px;
        cursor: pointer;
        transition: background-color 0.15s ease;
        border: none;
        background: transparent;
        width: 100%;
        text-align: left;
      }

      .team-option:hover {
        background: rgba(255, 255, 255, 0.1);
      }

      .team-option.current {
        background: rgba(0, 122, 255, 0.2);
        color: rgba(255, 255, 255, 0.95);
      }

      .team-option .team-icon {
        width: 16px;
        height: 16px;
        font-size: 9px;
      }

      .team-details {
        flex: 1;
        min-width: 0;
      }

      .team-option-name {
        font-weight: 500;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
      }

      .team-option-meta {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        margin-top: 2px;
      }

      .current-indicator {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: rgba(0, 122, 255, 0.8);
        flex-shrink: 0;
      }

      .dropdown-actions {
        padding: 8px 12px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        display: flex;
        gap: 8px;
      }

      .create-team-button {
        flex: 1;
        padding: 6px 8px;
        background: rgba(0, 122, 255, 0.2);
        border: 1px solid rgba(0, 122, 255, 0.4);
        border-radius: 4px;
        color: white;
        font-size: 10px;
        font-weight: 500;
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .create-team-button:hover {
        background: rgba(0, 122, 255, 0.3);
        border-color: rgba(0, 122, 255, 0.6);
      }

      .loading-state {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        color: rgba(255, 255, 255, 0.6);
        font-size: 11px;
      }

      .no-teams-message {
        padding: 16px 12px;
        text-align: center;
        color: rgba(255, 255, 255, 0.6);
        font-size: 11px;
        line-height: 1.4;
      }

      /* Overlay to close dropdown */
      .dropdown-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        z-index: 999;
        background: transparent;
      }

      /* Glass bypass mode */
      :host-context(body.has-glass) .current-team-button,
      :host-context(body.has-glass) .team-dropdown,
      :host-context(body.has-glass) .team-option,
      :host-context(body.has-glass) .create-team-button {
        background: transparent !important;
        border: none !important;
        backdrop-filter: none !important;
        box-shadow: none !important;
      }

      :host-context(body.has-glass) .current-team-button:hover,
      :host-context(body.has-glass) .team-option:hover,
      :host-context(body.has-glass) .create-team-button:hover {
        background: transparent !important;
      }
    `
  ];

  constructor() {
    super();
    this.currentTeam = null;
    this.availableTeams = [];
    this.isDropdownOpen = false;
    this.isLoading = false;
    this.compact = false;
    this.disabled = false;

    // Bind methods
    this.handleTeamContextUpdate = this.handleTeamContextUpdate.bind(this);
    this.handleClickOutside = this.handleClickOutside.bind(this);
  }

  connectedCallback() {
    super.connectedCallback();
    this.loadTeams();
    
    // Listen to team context updates
    teamContext.on('contextInitialized', this.handleTeamContextUpdate);
    teamContext.on('teamSwitched', this.handleTeamContextUpdate);
    teamContext.on('contextRefreshed', this.handleTeamContextUpdate);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    
    // Clean up event listeners
    teamContext.off('contextInitialized', this.handleTeamContextUpdate);
    teamContext.off('teamSwitched', this.handleTeamContextUpdate);
    teamContext.off('contextRefreshed', this.handleTeamContextUpdate);
    
    // Remove click outside listener
    document.removeEventListener('click', this.handleClickOutside);
  }

  /**
   * Load available teams for current user
   */
  async loadTeams() {
    this.isLoading = true;
    
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.getUserTeams();
        if (result.success) {
          this.availableTeams = result.teams || [];
          
          // Set current team if not already set
          if (!this.currentTeam && this.availableTeams.length > 0) {
            this.currentTeam = this.availableTeams.find(t => t.is_current) || this.availableTeams[0];
          }
        }
      }
    } catch (error) {
      console.error('[TeamSwitcher] Failed to load teams:', error);
      this.availableTeams = [];
    }
    
    this.isLoading = false;
  }

  /**
   * Handle team context updates
   */
  handleTeamContextUpdate(data) {
    if (data.team) {
      this.currentTeam = data.team;
    }
    
    // Refresh team list
    this.loadTeams();
  }

  /**
   * Toggle dropdown open/closed
   */
  toggleDropdown() {
    if (this.disabled || this.isLoading) return;
    
    this.isDropdownOpen = !this.isDropdownOpen;
    
    if (this.isDropdownOpen) {
      // Add click outside listener
      setTimeout(() => {
        document.addEventListener('click', this.handleClickOutside);
      }, 0);
      
      // Refresh teams when opening
      this.loadTeams();
    } else {
      document.removeEventListener('click', this.handleClickOutside);
    }
  }

  /**
   * Handle click outside to close dropdown
   */
  handleClickOutside(event) {
    if (!this.shadowRoot.contains(event.target)) {
      this.closeDropdown();
    }
  }

  /**
   * Close dropdown
   */
  closeDropdown() {
    this.isDropdownOpen = false;
    document.removeEventListener('click', this.handleClickOutside);
  }

  /**
   * Handle team selection
   */
  async handleTeamSelect(team) {
    if (team.id === this.currentTeam?.id) {
      this.closeDropdown();
      return;
    }

    try {
      const success = await teamContext.switchTeam(team.id);
      if (success) {
        this.currentTeam = team;
        
        // Dispatch custom event
        this.dispatchEvent(new CustomEvent('team-switched', {
          detail: { team },
          bubbles: true,
          composed: true
        }));
      }
    } catch (error) {
      console.error('[TeamSwitcher] Failed to switch team:', error);
    }
    
    this.closeDropdown();
  }

  /**
   * Handle create new team
   */
  handleCreateTeam() {
    this.dispatchEvent(new CustomEvent('create-team', {
      bubbles: true,
      composed: true
    }));
    this.closeDropdown();
  }

  /**
   * Generate team icon initials
   */
  getTeamInitials(teamName) {
    if (!teamName) return 'T';
    const words = teamName.trim().split(/\s+/);
    if (words.length >= 2) {
      return (words[0][0] + words[1][0]).toUpperCase();
    }
    return teamName.substring(0, 2).toUpperCase();
  }

  /**
   * Get team member count display
   */
  getTeamMemberCount(team) {
    const count = team.member_count || 0;
    return count === 1 ? '1 member' : `${count} members`;
  }

  render() {
    const currentTeamName = this.currentTeam?.name || 'Select Team';
    const currentTeamInitials = this.getTeamInitials(currentTeamName);

    return html`
      <div class="team-switcher">
        <button 
          class="current-team-button glass-button ${this.isDropdownOpen ? 'open' : ''}"
          @click=${this.toggleDropdown}
          ?disabled=${this.disabled}
          title="Switch team"
        >
          <div class="team-icon">${currentTeamInitials}</div>
          <span class="team-name">${currentTeamName}</span>
          <div class="dropdown-arrow"></div>
        </button>

        ${this.isDropdownOpen ? html`
          <div class="dropdown-overlay" @click=${this.closeDropdown}></div>
          <div class="team-dropdown glass-fade-in">
            <div class="dropdown-header">Your Teams</div>
            
            ${this.isLoading ? html`
              <div class="loading-state">
                <div class="glass-spinner"></div>
                Loading teams...
              </div>
            ` : this.availableTeams.length === 0 ? html`
              <div class="no-teams-message">
                You're not a member of any teams yet.
              </div>
            ` : html`
              ${this.availableTeams.map(team => html`
                <button 
                  class="team-option ${team.id === this.currentTeam?.id ? 'current' : ''}"
                  @click=${() => this.handleTeamSelect(team)}
                >
                  <div class="team-icon">${this.getTeamInitials(team.name)}</div>
                  <div class="team-details">
                    <div class="team-option-name">${team.name}</div>
                    <div class="team-option-meta">${this.getTeamMemberCount(team)}</div>
                  </div>
                  ${team.id === this.currentTeam?.id ? html`
                    <div class="current-indicator"></div>
                  ` : ''}
                </button>
              `)}
            `}
            
            <div class="dropdown-actions">
              <button 
                class="create-team-button"
                @click=${this.handleCreateTeam}
              >
                + Create Team
              </button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }
}

customElements.define('team-switcher', TeamSwitcher);