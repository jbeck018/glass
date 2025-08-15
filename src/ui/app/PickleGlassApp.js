import { html, css, LitElement } from '../assets/lit-core-2.7.4.min.js';
import { SettingsView } from '../settings/SettingsView.js';
import { ListenView } from '../listen/ListenView.js';
import { AskView } from '../ask/AskView.js';
import { ShortcutSettingsView } from '../settings/ShortCutSettingsView.js';

import '../listen/audioCore/renderer.js';
import '../team/components/TeamCollaborationPanel.js';
import '../team/components/TeamCreationWizard.js';
import '../team/components/TeamDashboard.js';
import { glassResponsiveStyles } from '../team/shared/glassStyles.js';

export class MindStreamApp extends LitElement {
    static styles = [
        glassResponsiveStyles,
        css`
        :host {
            display: block;
            width: 100%;
            height: 100%;
            color: var(--text-color);
            background: transparent;
            border-radius: 7px;
        }

        listen-view {
            display: block;
            width: 100%;
            height: 100%;
        }

        ask-view, settings-view, history-view, help-view, setup-view, 
        team-collaboration-panel, team-creation-wizard, team-dashboard {
            display: block;
            width: 100%;
            height: 100%;
        }

        .app-container {
            display: flex;
            flex-direction: row;
            height: 100%;
            width: 100%;
        }

        .main-content {
            flex: 1;
            display: flex;
            flex-direction: column;
            height: 100%;
        }

        .team-sidebar {
            width: 280px;
            height: 100%;
            background: rgba(0, 0, 0, 0.4);
            border-radius: 12px 0 0 12px;
            border-right: 1px solid rgba(255, 255, 255, 0.1);
            overflow: hidden;
        }

        .team-mode-enabled .main-content {
            border-radius: 0 12px 12px 0;
        }

        .team-mode-disabled .team-sidebar {
            display: none;
        }

        `
    ];

    static properties = {
        currentView: { type: String },
        statusText: { type: String },
        startTime: { type: Number },
        currentResponseIndex: { type: Number },
        isMainViewVisible: { type: Boolean },
        selectedProfile: { type: String },
        selectedLanguage: { type: String },
        selectedScreenshotInterval: { type: String },
        selectedImageQuality: { type: String },
        isClickThrough: { type: Boolean, state: true },
        layoutMode: { type: String },
        _viewInstances: { type: Object, state: true },
        _isClickThrough: { state: true },
        structuredData: { type: Object },
        teamMode: { type: Boolean, state: true },
        currentTeam: { type: Object, state: true },
        showTeamCreationWizard: { type: Boolean, state: true },
        teamSidebarCollapsed: { type: Boolean, state: true },
    };

    constructor() {
        super();
        const urlParams = new URLSearchParams(window.location.search);
        this.currentView = urlParams.get('view') || 'listen';
        this.currentResponseIndex = -1;
        this.selectedProfile = localStorage.getItem('selectedProfile') || 'interview';
        
        // Language format migration for legacy users
        let lang = localStorage.getItem('selectedLanguage') || 'en';
        if (lang.includes('-')) {
            const newLang = lang.split('-')[0];
            console.warn(`[Migration] Correcting language format from "${lang}" to "${newLang}".`);
            localStorage.setItem('selectedLanguage', newLang);
            lang = newLang;
        }
        this.selectedLanguage = lang;

        this.selectedScreenshotInterval = localStorage.getItem('selectedScreenshotInterval') || '5';
        this.selectedImageQuality = localStorage.getItem('selectedImageQuality') || 'medium';
        this._isClickThrough = false;
        
        // Team-related properties
        this.teamMode = false;
        this.currentTeam = null;
        this.showTeamCreationWizard = false;
        this.teamSidebarCollapsed = false;

    }

    connectedCallback() {
        super.connectedCallback();
        
        if (window.api) {
            window.api.mindStreamApp.onClickThroughToggled((_, isEnabled) => {
                this._isClickThrough = isEnabled;
            });

            // Team-related event listeners
            if (window.api.teamView) {
                window.api.teamView.onTeamStateChanged((_, teamData) => {
                    this.teamMode = teamData.isInTeamMode;
                    this.currentTeam = teamData.currentTeam;
                });

                window.api.teamView.onShowTeamCreationWizard(() => {
                    this.showTeamCreationWizard = true;
                });
            }
        }
    }

    disconnectedCallback() {
        super.disconnectedCallback();
        if (window.api) {
            window.api.mindStreamApp.removeAllClickThroughListeners();
        }
    }

    updated(changedProperties) {
        if (changedProperties.has('currentView')) {
            const viewContainer = this.shadowRoot?.querySelector('.view-container');
            if (viewContainer) {
                viewContainer.classList.add('entering');
                requestAnimationFrame(() => {
                    viewContainer.classList.remove('entering');
                });
            }
        }

        // Only update localStorage when these specific properties change
        if (changedProperties.has('selectedProfile')) {
            localStorage.setItem('selectedProfile', this.selectedProfile);
        }
        if (changedProperties.has('selectedLanguage')) {
            localStorage.setItem('selectedLanguage', this.selectedLanguage);
        }
        if (changedProperties.has('selectedScreenshotInterval')) {
            localStorage.setItem('selectedScreenshotInterval', this.selectedScreenshotInterval);
        }
        if (changedProperties.has('selectedImageQuality')) {
            localStorage.setItem('selectedImageQuality', this.selectedImageQuality);
        }
        if (changedProperties.has('layoutMode')) {
            this.updateLayoutMode();
        }
    }

    async handleClose() {
        if (window.api) {
            await window.api.common.quitApplication();
        }
    }

    handleTeamCreationComplete(e) {
        this.showTeamCreationWizard = false;
        if (e.detail.team) {
            this.currentTeam = e.detail.team;
            this.teamMode = true;
        }
    }

    handleTeamCreationCancel() {
        this.showTeamCreationWizard = false;
    }

    toggleTeamSidebar() {
        this.teamSidebarCollapsed = !this.teamSidebarCollapsed;
    }




    render() {
        // Show team creation wizard if needed
        if (this.showTeamCreationWizard) {
            return html`<team-creation-wizard
                @team-created=${this.handleTeamCreationComplete}
                @creation-cancelled=${this.handleTeamCreationCancel}
            ></team-creation-wizard>`;
        }

        // Team-enabled layout
        if (this.teamMode && this.currentTeam) {
            return html`
                <div class="app-container team-mode-enabled">
                    ${!this.teamSidebarCollapsed ? html`
                        <div class="team-sidebar">
                            <team-collaboration-panel
                                .currentTeam=${this.currentTeam}
                                .currentView=${this.currentView}
                                @toggle-sidebar=${this.toggleTeamSidebar}
                            ></team-collaboration-panel>
                        </div>
                    ` : ''}
                    <div class="main-content">
                        ${this.renderMainView()}
                    </div>
                </div>
            `;
        }

        // Standard layout
        return html`
            <div class="app-container team-mode-disabled">
                <div class="main-content">
                    ${this.renderMainView()}
                </div>
            </div>
        `;
    }

    renderMainView() {
        switch (this.currentView) {
            case 'listen':
                return html`<listen-view
                    .currentResponseIndex=${this.currentResponseIndex}
                    .selectedProfile=${this.selectedProfile}
                    .structuredData=${this.structuredData}
                    .teamMode=${this.teamMode}
                    .currentTeam=${this.currentTeam}
                    @response-index-changed=${e => (this.currentResponseIndex = e.detail.index)}
                ></listen-view>`;
            case 'ask':
                return html`<ask-view
                    .teamMode=${this.teamMode}
                    .currentTeam=${this.currentTeam}
                ></ask-view>`;
            case 'settings':
                return html`<settings-view
                    .selectedProfile=${this.selectedProfile}
                    .selectedLanguage=${this.selectedLanguage}
                    .teamMode=${this.teamMode}
                    .currentTeam=${this.currentTeam}
                    .onProfileChange=${profile => (this.selectedProfile = profile)}
                    .onLanguageChange=${lang => (this.selectedLanguage = lang)}
                ></settings-view>`;
            case 'shortcut-settings':
                return html`<shortcut-settings-view></shortcut-settings-view>`;
            case 'team-dashboard':
                return html`<team-dashboard
                    .currentTeam=${this.currentTeam}
                ></team-dashboard>`;
            case 'history':
                return html`<history-view></history-view>`;
            case 'help':
                return html`<help-view></help-view>`;
            case 'setup':
                return html`<setup-view></setup-view>`;
            default:
                return html`<div>Unknown view: ${this.currentView}</div>`;
        }
    }
}

customElements.define('mindstream-app', MindStreamApp);
