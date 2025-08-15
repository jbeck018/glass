import { html, css, LitElement } from '../../assets/lit-core-2.7.4.min.js';
import { glassBaseStyles, glassAnimations } from '../shared/glassStyles.js';

/**
 * Team Creation Wizard Component
 * Multi-step flow for creating new teams with validation and preview
 * Follows Glass design patterns with smooth transitions
 */
export class TeamCreationWizard extends LitElement {
  static properties = {
    currentStep: { type: Number, state: true },
    totalSteps: { type: Number, state: true },
    teamData: { type: Object, state: true },
    isCreating: { type: Boolean, state: true },
    validationErrors: { type: Object, state: true },
    isVisible: { type: Boolean, state: true },
    stepTransition: { type: String, state: true }
  };

  static styles = [
    glassBaseStyles,
    glassAnimations,
    css`
      :host {
        display: block;
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0, 0, 0, 0.4);
        backdrop-filter: blur(8px);
        z-index: 2000;
        opacity: 0;
        visibility: hidden;
        transition: all 0.2s ease;
      }

      :host(.visible) {
        opacity: 1;
        visibility: visible;
      }

      .wizard-overlay {
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
        height: 100%;
        box-sizing: border-box;
      }

      .wizard-container {
        width: 100%;
        max-width: 480px;
        max-height: 90vh;
        background: rgba(20, 20, 20, 0.95);
        border-radius: 16px;
        border: 1px solid rgba(255, 255, 255, 0.2);
        backdrop-filter: blur(20px);
        box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
        overflow: hidden;
        transform: scale(0.95);
        transition: transform 0.2s ease;
      }

      :host(.visible) .wizard-container {
        transform: scale(1);
      }

      .wizard-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 20px 24px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.1);
        background: linear-gradient(135deg, rgba(0, 122, 255, 0.1) 0%, rgba(88, 86, 214, 0.1) 100%);
      }

      .wizard-title {
        font-size: 16px;
        font-weight: 600;
        color: white;
        margin: 0;
      }

      .close-button {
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

      .close-button:hover {
        background: rgba(255, 255, 255, 0.2);
        color: white;
      }

      .progress-bar {
        height: 3px;
        background: rgba(255, 255, 255, 0.1);
        position: relative;
      }

      .progress-fill {
        height: 100%;
        background: linear-gradient(90deg, #007AFF 0%, #5856D6 100%);
        transition: width 0.3s ease;
        border-radius: 0 3px 3px 0;
      }

      .wizard-content {
        padding: 24px;
        overflow-y: auto;
        max-height: calc(90vh - 140px);
      }

      .wizard-content::-webkit-scrollbar {
        width: 6px;
      }

      .wizard-content::-webkit-scrollbar-track {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 3px;
      }

      .wizard-content::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.2);
        border-radius: 3px;
      }

      .step-container {
        opacity: 0;
        transform: translateX(20px);
        transition: all 0.3s ease;
      }

      .step-container.active {
        opacity: 1;
        transform: translateX(0);
      }

      .step-container.prev {
        transform: translateX(-20px);
      }

      .step-header {
        margin-bottom: 20px;
      }

      .step-title {
        font-size: 14px;
        font-weight: 600;
        color: white;
        margin: 0 0 4px 0;
      }

      .step-description {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
        line-height: 1.4;
      }

      .form-section {
        margin-bottom: 24px;
      }

      .form-section:last-child {
        margin-bottom: 0;
      }

      .section-title {
        font-size: 12px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.8);
        margin: 0 0 12px 0;
        text-transform: uppercase;
        letter-spacing: 0.5px;
      }

      .form-group {
        margin-bottom: 16px;
      }

      .form-label {
        display: block;
        font-size: 11px;
        color: rgba(255, 255, 255, 0.7);
        margin-bottom: 6px;
        font-weight: 500;
      }

      .required {
        color: rgba(255, 59, 48, 0.8);
      }

      .form-input {
        width: 100%;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.2);
        color: white;
        border-radius: 6px;
        padding: 10px 12px;
        font-size: 12px;
        outline: none;
        transition: all 0.15s ease;
        box-sizing: border-box;
      }

      .form-input::placeholder {
        color: rgba(255, 255, 255, 0.4);
      }

      .form-input:focus {
        border-color: rgba(0, 122, 255, 0.6);
        box-shadow: 0 0 0 3px rgba(0, 122, 255, 0.1);
      }

      .form-input.error {
        border-color: rgba(255, 59, 48, 0.6);
        box-shadow: 0 0 0 3px rgba(255, 59, 48, 0.1);
      }

      .form-textarea {
        min-height: 80px;
        resize: vertical;
        font-family: inherit;
      }

      .error-message {
        font-size: 10px;
        color: rgba(255, 59, 48, 0.9);
        margin-top: 4px;
        display: flex;
        align-items: center;
        gap: 4px;
      }

      .preview-section {
        background: rgba(255, 255, 255, 0.05);
        border-radius: 8px;
        padding: 16px;
        border: 1px solid rgba(255, 255, 255, 0.1);
      }

      .preview-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 8px 0;
        border-bottom: 1px solid rgba(255, 255, 255, 0.05);
      }

      .preview-item:last-child {
        border-bottom: none;
      }

      .preview-label {
        font-size: 11px;
        color: rgba(255, 255, 255, 0.6);
        font-weight: 500;
      }

      .preview-value {
        font-size: 11px;
        color: white;
        text-align: right;
        max-width: 60%;
        word-break: break-word;
      }

      .wizard-footer {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 20px 24px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
        background: rgba(0, 0, 0, 0.2);
      }

      .step-indicator {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 10px;
        color: rgba(255, 255, 255, 0.5);
      }

      .step-dots {
        display: flex;
        gap: 4px;
      }

      .step-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.3);
        transition: all 0.2s ease;
      }

      .step-dot.active {
        background: #007AFF;
        transform: scale(1.2);
      }

      .step-dot.completed {
        background: rgba(40, 167, 69, 0.8);
      }

      .wizard-actions {
        display: flex;
        gap: 8px;
      }

      .wizard-button {
        padding: 8px 16px;
        font-size: 11px;
        font-weight: 500;
        border-radius: 6px;
        cursor: pointer;
        transition: all 0.15s ease;
        border: 1px solid transparent;
        outline: none;
        display: flex;
        align-items: center;
        gap: 6px;
        min-width: 80px;
        justify-content: center;
      }

      .wizard-button.secondary {
        background: rgba(255, 255, 255, 0.1);
        color: rgba(255, 255, 255, 0.8);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .wizard-button.secondary:hover {
        background: rgba(255, 255, 255, 0.15);
        color: white;
      }

      .wizard-button.primary {
        background: linear-gradient(135deg, #007AFF 0%, #5856D6 100%);
        color: white;
        border-color: rgba(0, 122, 255, 0.3);
      }

      .wizard-button.primary:hover {
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0, 122, 255, 0.3);
      }

      .wizard-button:disabled {
        opacity: 0.4;
        cursor: not-allowed;
        pointer-events: none;
      }

      .loading-spinner {
        width: 12px;
        height: 12px;
        border: 1px solid rgba(255, 255, 255, 0.3);
        border-top: 1px solid white;
        border-radius: 50%;
        animation: spin 1s linear infinite;
      }

      @keyframes spin {
        0% { transform: rotate(0deg); }
        100% { transform: rotate(360deg); }
      }

      .icon-placeholder {
        width: 64px;
        height: 64px;
        background: linear-gradient(135deg, rgba(0, 122, 255, 0.2) 0%, rgba(88, 86, 214, 0.2) 100%);
        border-radius: 16px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 16px;
        border: 2px dashed rgba(255, 255, 255, 0.3);
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .icon-placeholder:hover {
        border-color: rgba(0, 122, 255, 0.6);
        background: linear-gradient(135deg, rgba(0, 122, 255, 0.3) 0%, rgba(88, 86, 214, 0.3) 100%);
      }

      .privacy-options {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .privacy-option {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px;
        background: rgba(255, 255, 255, 0.03);
        border-radius: 6px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        cursor: pointer;
        transition: all 0.15s ease;
      }

      .privacy-option:hover {
        background: rgba(255, 255, 255, 0.05);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .privacy-option.selected {
        background: rgba(0, 122, 255, 0.1);
        border-color: rgba(0, 122, 255, 0.4);
      }

      .privacy-radio {
        width: 16px;
        height: 16px;
        border-radius: 50%;
        border: 2px solid rgba(255, 255, 255, 0.3);
        position: relative;
        flex-shrink: 0;
        margin-top: 2px;
      }

      .privacy-option.selected .privacy-radio {
        border-color: #007AFF;
      }

      .privacy-option.selected .privacy-radio::after {
        content: '';
        position: absolute;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: #007AFF;
      }

      .privacy-content {
        flex: 1;
      }

      .privacy-title {
        font-size: 12px;
        font-weight: 500;
        color: white;
        margin: 0 0 4px 0;
      }

      .privacy-description {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        margin: 0;
        line-height: 1.3;
      }

      .success-animation {
        text-align: center;
        padding: 40px 20px;
      }

      .success-icon {
        width: 80px;
        height: 80px;
        margin: 0 auto 20px;
        background: linear-gradient(135deg, rgba(40, 167, 69, 0.2) 0%, rgba(25, 135, 84, 0.2) 100%);
        border-radius: 50%;
        display: flex;
        align-items: center;
        justify-content: center;
        animation: successPulse 2s ease-in-out infinite;
      }

      @keyframes successPulse {
        0%, 100% { transform: scale(1); }
        50% { transform: scale(1.05); }
      }

      .success-title {
        font-size: 16px;
        font-weight: 600;
        color: white;
        margin: 0 0 8px 0;
      }

      .success-message {
        font-size: 12px;
        color: rgba(255, 255, 255, 0.7);
        margin: 0;
        line-height: 1.4;
      }

      /* Onboarding features styling */
      .onboarding-features {
        display: flex;
        flex-direction: column;
        gap: 16px;
        margin-top: 20px;
      }

      .feature-item {
        display: flex;
        align-items: flex-start;
        gap: 12px;
        padding: 12px 16px;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 8px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        transition: all 0.15s ease;
      }

      .feature-item:hover {
        background: rgba(255, 255, 255, 0.08);
        border-color: rgba(255, 255, 255, 0.2);
      }

      .feature-icon {
        width: 32px;
        height: 32px;
        background: rgba(0, 122, 255, 0.2);
        border-radius: 6px;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        color: rgba(0, 122, 255, 0.9);
      }

      .feature-content {
        flex: 1;
        margin-top: 2px;
      }

      .feature-title {
        font-size: 12px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.9);
        margin-bottom: 4px;
      }

      .feature-desc {
        font-size: 10px;
        color: rgba(255, 255, 255, 0.6);
        line-height: 1.4;
      }
    `
  ];

  constructor() {
    super();
    this.currentStep = 1;
    this.totalSteps = 4;
    this.teamData = {
      name: '',
      description: '',
      privacy: 'private',
      icon: null
    };
    this.isCreating = false;
    this.validationErrors = {};
    this.isVisible = false;
    this.stepTransition = '';
  }

  /**
   * Show the wizard
   */
  show() {
    this.isVisible = true;
    this.classList.add('visible');
    this.resetWizard();
  }

  /**
   * Hide the wizard
   */
  hide() {
    this.isVisible = false;
    this.classList.remove('visible');
    setTimeout(() => this.resetWizard(), 200);
  }

  /**
   * Reset wizard to initial state
   */
  resetWizard() {
    this.currentStep = 1;
    this.teamData = {
      name: '',
      description: '',
      privacy: 'private',
      icon: null
    };
    this.validationErrors = {};
    this.isCreating = false;
  }

  /**
   * Go to next step
   */
  nextStep() {
    if (!this.validateCurrentStep()) {
      return;
    }

    if (this.currentStep < this.totalSteps) {
      this.stepTransition = 'forward';
      this.currentStep++;
    }
  }

  /**
   * Go to previous step
   */
  previousStep() {
    if (this.currentStep > 1) {
      this.stepTransition = 'back';
      this.currentStep--;
      this.validationErrors = {};
    }
  }

  /**
   * Validate current step
   */
  validateCurrentStep() {
    this.validationErrors = {};

    switch (this.currentStep) {
      case 1: // Basic Info
        if (!this.teamData.name.trim()) {
          this.validationErrors.name = 'Team name is required';
        } else if (this.teamData.name.trim().length < 2) {
          this.validationErrors.name = 'Team name must be at least 2 characters';
        } else if (this.teamData.name.trim().length > 50) {
          this.validationErrors.name = 'Team name must be less than 50 characters';
        }

        if (this.teamData.description && this.teamData.description.length > 200) {
          this.validationErrors.description = 'Description must be less than 200 characters';
        }
        break;

      case 2: // Privacy Settings
        if (!this.teamData.privacy) {
          this.validationErrors.privacy = 'Please select a privacy setting';
        }
        break;

      case 3: // Customization
        // Optional step, no validation required
        break;
    }

    return Object.keys(this.validationErrors).length === 0;
  }

  /**
   * Handle input changes
   */
  handleInputChange(field, value) {
    this.teamData = { ...this.teamData, [field]: value };
    
    // Clear validation error for this field
    if (this.validationErrors[field]) {
      this.validationErrors = { ...this.validationErrors };
      delete this.validationErrors[field];
    }
  }

  /**
   * Create the team
   */
  async createTeam() {
    if (!this.validateCurrentStep()) {
      return;
    }

    this.isCreating = true;

    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.createTeam({
          name: this.teamData.name.trim(),
          description: this.teamData.description.trim() || null,
          privacy: this.teamData.privacy,
          icon: this.teamData.icon
        });

        if (result.success) {
          this.currentStep = this.totalSteps; // Show success step
          
          // Dispatch success event
          this.dispatchEvent(new CustomEvent('team-created', {
            detail: { team: result.team },
            bubbles: true,
            composed: true
          }));

          // Auto-close after success
          setTimeout(() => {
            this.hide();
          }, 2000);
        } else {
          this.validationErrors.general = result.error || 'Failed to create team';
        }
      } else {
        this.validationErrors.general = 'Team creation service unavailable';
      }
    } catch (error) {
      console.error('[TeamCreationWizard] Failed to create team:', error);
      this.validationErrors.general = 'Failed to create team';
    }

    this.isCreating = false;
  }

  /**
   * Handle backdrop click
   */
  handleBackdropClick(e) {
    if (e.target === this) {
      this.hide();
    }
  }

  /**
   * Handle ESC key
   */
  handleKeyDown(e) {
    if (e.key === 'Escape' && this.isVisible) {
      this.hide();
    }
  }

  connectedCallback() {
    super.connectedCallback();
    document.addEventListener('keydown', this.handleKeyDown.bind(this));
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    document.removeEventListener('keydown', this.handleKeyDown.bind(this));
  }

  /**
   * Render step content
   */
  renderStepContent() {
    switch (this.currentStep) {
      case 1:
        return html`
          <div class="step-container active">
            <div class="step-header">
              <h3 class="step-title">Welcome to Team Collaboration</h3>
              <p class="step-description">Teams allow you to share insights, collaborate on sessions, and build collective knowledge with your colleagues.</p>
            </div>

            <div class="onboarding-features">
              <div class="feature-item">
                <div class="feature-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                    <circle cx="9" cy="7" r="4"></circle>
                    <path d="M23 21v-2a4 4 0 0 0-3-3.87"></path>
                    <path d="M16 3.13a4 4 0 0 1 0 7.75"></path>
                  </svg>
                </div>
                <div class="feature-content">
                  <div class="feature-title">Share Sessions</div>
                  <div class="feature-desc">Automatically share listening sessions and insights with your team</div>
                </div>
              </div>

              <div class="feature-item">
                <div class="feature-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path>
                  </svg>
                </div>
                <div class="feature-content">
                  <div class="feature-title">Real-time Discussion</div>
                  <div class="feature-desc">Discuss findings and collaborate on responses in real-time</div>
                </div>
              </div>

              <div class="feature-item">
                <div class="feature-icon">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M9 11H5a2 2 0 0 0-2 2v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5a2 2 0 0 0-2-2h-4"></path>
                    <polyline points="7,9 12,4 17,9"></polyline>
                    <line x1="12" y1="4" x2="12" y2="14"></line>
                  </svg>
                </div>
                <div class="feature-content">
                  <div class="feature-title">Knowledge Base</div>
                  <div class="feature-desc">Build a searchable repository of team insights and decisions</div>
                </div>
              </div>
            </div>
          </div>
        `;

      case 3:
        return html`
          <div class="step-container active">
            <div class="step-header">
              <h3 class="step-title">Create Your Team</h3>
              <p class="step-description">Give your team a name and description to get started</p>
            </div>

            <div class="form-section">
              <div class="form-group">
                <label class="form-label">Team Name <span class="required">*</span></label>
                <input 
                  type="text" 
                  class="form-input ${this.validationErrors.name ? 'error' : ''}"
                  placeholder="Enter team name"
                  .value=${this.teamData.name}
                  @input=${(e) => this.handleInputChange('name', e.target.value)}
                  @keydown=${(e) => e.key === 'Enter' && this.nextStep()}
                  maxlength="50"
                >
                ${this.validationErrors.name ? html`
                  <div class="error-message">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="15" y1="9" x2="9" y2="15"></line>
                      <line x1="9" y1="9" x2="15" y2="15"></line>
                    </svg>
                    ${this.validationErrors.name}
                  </div>
                ` : ''}
              </div>

              <div class="form-group">
                <label class="form-label">Description (Optional)</label>
                <textarea 
                  class="form-input form-textarea ${this.validationErrors.description ? 'error' : ''}"
                  placeholder="Describe what your team works on..."
                  .value=${this.teamData.description}
                  @input=${(e) => this.handleInputChange('description', e.target.value)}
                  maxlength="200"
                ></textarea>
                ${this.validationErrors.description ? html`
                  <div class="error-message">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <circle cx="12" cy="12" r="10"></circle>
                      <line x1="15" y1="9" x2="9" y2="15"></line>
                      <line x1="9" y1="9" x2="15" y2="15"></line>
                    </svg>
                    ${this.validationErrors.description}
                  </div>
                ` : ''}
                <div style="font-size: 10px; color: rgba(255, 255, 255, 0.4); margin-top: 4px;">
                  ${this.teamData.description.length}/200 characters
                </div>
              </div>
            </div>
          </div>
        `;

      case 4:
        return html`
          <div class="step-container active">
            <div class="step-header">
              <h3 class="step-title">Privacy Settings</h3>
              <p class="step-description">Choose who can access your team and its content</p>
            </div>

            <div class="form-section">
              <div class="privacy-options">
                <div class="privacy-option ${this.teamData.privacy === 'private' ? 'selected' : ''}"
                     @click=${() => this.handleInputChange('privacy', 'private')}>
                  <div class="privacy-radio"></div>
                  <div class="privacy-content">
                    <div class="privacy-title">Private Team</div>
                    <div class="privacy-description">Only invited members can access this team and its content</div>
                  </div>
                </div>

                <div class="privacy-option ${this.teamData.privacy === 'internal' ? 'selected' : ''}"
                     @click=${() => this.handleInputChange('privacy', 'internal')}>
                  <div class="privacy-radio"></div>
                  <div class="privacy-content">
                    <div class="privacy-title">Internal Team</div>
                    <div class="privacy-description">Anyone in your organization can discover and join this team</div>
                  </div>
                </div>

                <div class="privacy-option ${this.teamData.privacy === 'public' ? 'selected' : ''}"
                     @click=${() => this.handleInputChange('privacy', 'public')}>
                  <div class="privacy-radio"></div>
                  <div class="privacy-content">
                    <div class="privacy-title">Public Team</div>
                    <div class="privacy-description">Anyone can discover and request to join this team</div>
                  </div>
                </div>
              </div>

              ${this.validationErrors.privacy ? html`
                <div class="error-message" style="margin-top: 12px;">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="15" y1="9" x2="9" y2="15"></line>
                    <line x1="9" y1="9" x2="15" y2="15"></line>
                  </svg>
                  ${this.validationErrors.privacy}
                </div>
              ` : ''}
            </div>
          </div>
        `;

      case 5:
        return html`
          <div class="step-container active">
            <div class="step-header">
              <h3 class="step-title">Team Preview</h3>
              <p class="step-description">Review your team settings before creating</p>
            </div>

            <div class="form-section">
              <div class="preview-section">
                <div class="preview-item">
                  <span class="preview-label">Team Name</span>
                  <span class="preview-value">${this.teamData.name}</span>
                </div>
                <div class="preview-item">
                  <span class="preview-label">Description</span>
                  <span class="preview-value">${this.teamData.description || 'No description'}</span>
                </div>
                <div class="preview-item">
                  <span class="preview-label">Privacy</span>
                  <span class="preview-value" style="text-transform: capitalize;">${this.teamData.privacy}</span>
                </div>
                <div class="preview-item">
                  <span class="preview-label">Initial Members</span>
                  <span class="preview-value">You (Admin)</span>
                </div>
              </div>

              ${this.validationErrors.general ? html`
                <div class="error-message" style="margin-top: 12px;">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="15" y1="9" x2="9" y2="15"></line>
                    <line x1="9" y1="9" x2="15" y2="15"></line>
                  </svg>
                  ${this.validationErrors.general}
                </div>
              ` : ''}
            </div>
          </div>
        `;

      case 6:
        return html`
          <div class="step-container active">
            <div class="success-animation">
              <div class="success-icon">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="rgba(40, 167, 69, 0.9)" stroke-width="2">
                  <polyline points="20,6 9,17 4,12"></polyline>
                </svg>
              </div>
              <h3 class="success-title">Team Created Successfully!</h3>
              <p class="success-message">
                Your team "${this.teamData.name}" has been created. You can now invite members and start collaborating.
              </p>
            </div>
          </div>
        `;

      default:
        return html`<div>Invalid step</div>`;
    }
  }

  render() {
    return html`
      <div class="wizard-overlay" @click=${this.handleBackdropClick}>
        <div class="wizard-container" @click=${(e) => e.stopPropagation()}>
          <div class="wizard-header">
            <h2 class="wizard-title">Create New Team</h2>
            <button class="close-button" @click=${this.hide}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>

          <div class="progress-bar">
            <div class="progress-fill" style="width: ${(this.currentStep / this.totalSteps) * 100}%"></div>
          </div>

          <div class="wizard-content">
            ${this.renderStepContent()}
          </div>

          ${this.currentStep < this.totalSteps ? html`
            <div class="wizard-footer">
              <div class="step-indicator">
                <span>Step ${this.currentStep} of ${this.totalSteps - 1}</span>
                <div class="step-dots">
                  ${Array.from({ length: this.totalSteps - 1 }, (_, i) => html`
                    <div class="step-dot ${i + 1 === this.currentStep ? 'active' : ''} ${i + 1 < this.currentStep ? 'completed' : ''}"></div>
                  `)}
                </div>
              </div>

              <div class="wizard-actions">
                ${this.currentStep > 1 ? html`
                  <button class="wizard-button secondary" @click=${this.previousStep} ?disabled=${this.isCreating}>
                    Back
                  </button>
                ` : ''}

                ${this.currentStep < 3 ? html`
                  <button class="wizard-button primary" @click=${this.nextStep}>
                    Next
                  </button>
                ` : html`
                  <button class="wizard-button primary" @click=${this.createTeam} ?disabled=${this.isCreating}>
                    ${this.isCreating ? html`
                      <div class="loading-spinner"></div>
                      Creating...
                    ` : 'Create Team'}
                  </button>
                `}
              </div>
            </div>
          ` : ''}
        </div>
      </div>
    `;
  }
}

customElements.define('team-creation-wizard', TeamCreationWizard);