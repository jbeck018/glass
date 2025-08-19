/**
 * Team Settings Component
 * 
 * Comprehensive team settings panel with beautiful glassmorphism design
 * for configuring team preferences, permissions, and advanced options.
 */

import React, { useState, useEffect, useCallback } from 'react';
import teamService from '../services/teamService';

export const TeamSettings = ({ teamId, currentUserId, onClose, className = '' }) => {
  const [settings, setSettings] = useState({
    privacy: 'private',
    features: {
      realTimeCollaboration: true,
      sessionSharing: true,
      knowledgeBase: true,
      integrations: false,
      analytics: true,
      aiAssistant: true
    },
    limits: {
      maxMembers: 10,
      maxSessions: 100,
      storageLimit: 1024, // MB
      apiCallsPerMonth: 10000
    },
    retention: {
      sessions: 90,
      transcripts: 30,
      activityLogs: 365
    },
    notifications: {
      email: true,
      desktop: true,
      slack: false
    },
    security: {
      requireTwoFactor: false,
      sessionTimeout: 60,
      ipWhitelist: [],
      ssoEnabled: false
    }
  });

  const [originalSettings, setOriginalSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [hasChanges, setHasChanges] = useState(false);
  const [activeTab, setActiveTab] = useState('general');

  // Load team settings
  const loadSettings = useCallback(async () => {
    if (!teamId) return;

    setLoading(true);
    setError(null);

    try {
      const teamData = await teamService.getEnhancedTeamDetails(teamId, currentUserId);
      const currentSettings = await teamService.getTeamSettings(teamId);
      
      // Map settings to component format
      const mappedSettings = {
        privacy: teamData.privacy || 'private',
        features: {
          realTimeCollaboration: currentSettings.real_time_collaboration !== false,
          sessionSharing: currentSettings.session_sharing_default !== 'private',
          knowledgeBase: currentSettings.knowledge_base_enabled !== false,
          integrations: false,
          analytics: true,
          aiAssistant: currentSettings.ai_provider_sharing !== false
        },
        limits: {
          maxMembers: 50,
          maxSessions: 1000,
          storageLimit: currentSettings.storage_limit || 5120,
          apiCallsPerMonth: 50000
        },
        retention: {
          sessions: currentSettings.data_retention_days || 90,
          transcripts: currentSettings.data_retention_days || 90,
          activityLogs: 365
        },
        notifications: {
          email: true,
          desktop: true,
          slack: false
        },
        security: {
          requireTwoFactor: false,
          sessionTimeout: currentSettings.session_timeout || 120,
          ipWhitelist: [],
          ssoEnabled: false
        }
      };

      setSettings(mappedSettings);
      setOriginalSettings(mappedSettings);
    } catch (err) {
      console.error('Failed to load team settings:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [teamId, currentUserId]);

  // Save settings
  const handleSave = useCallback(async () => {
    setSaving(true);
    setError(null);

    try {
      // Convert settings to service format
      const serviceSettings = {
        session_sharing_default: settings.features.sessionSharing ? 'public' : 'private',
        ai_provider_sharing: settings.features.aiAssistant,
        knowledge_base_enabled: settings.features.knowledgeBase,
        real_time_collaboration: settings.features.realTimeCollaboration,
        data_retention_days: settings.retention.sessions,
        session_timeout: settings.security.sessionTimeout,
        storage_limit: settings.limits.storageLimit
      };

      await teamService.updateTeamSettings(teamId, serviceSettings, currentUserId);
      setOriginalSettings(settings);
      setHasChanges(false);
    } catch (err) {
      console.error('Failed to save settings:', err);
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }, [settings, teamId, currentUserId]);

  // Reset to original settings
  const handleReset = () => {
    if (originalSettings) {
      setSettings(originalSettings);
      setHasChanges(false);
    }
  };

  // Update setting value
  const updateSetting = (path, value) => {
    const pathArray = path.split('.');
    
    setSettings(prev => {
      const newSettings = { ...prev };
      let current = newSettings;
      
      for (let i = 0; i < pathArray.length - 1; i++) {
        current[pathArray[i]] = { ...current[pathArray[i]] };
        current = current[pathArray[i]];
      }
      
      current[pathArray[pathArray.length - 1]] = value;
      return newSettings;
    });
    
    setHasChanges(true);
  };

  // Load settings on mount
  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  // Tab configuration
  const tabs = [
    { id: 'general', label: 'General', icon: '⚙️' },
    { id: 'features', label: 'Features', icon: '🎛️' },
    { id: 'limits', label: 'Limits', icon: '📊' },
    { id: 'security', label: 'Security', icon: '🔒' },
    { id: 'notifications', label: 'Notifications', icon: '🔔' },
    { id: 'retention', label: 'Data Retention', icon: '📅' }
  ];

  if (loading) {
    return (
      <div className={`team-settings loading ${className}`}>
        <div className="settings-modal glassmorphism-card">
          <div className="loading-state">
            <div className="spinner"></div>
            <p>Loading team settings...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`team-settings ${className}`}>
      <div className="settings-overlay" onClick={onClose}>
        <div className="settings-modal glassmorphism-card" onClick={e => e.stopPropagation()}>
          {/* Header */}
          <div className="settings-header">
            <h2>Team Settings</h2>
            <button className="close-button" onClick={onClose}>✕</button>
          </div>

          {/* Error Display */}
          {error && (
            <div className="error-banner">
              <span className="error-icon">⚠️</span>
              <span>{error}</span>
            </div>
          )}

          {/* Navigation Tabs */}
          <div className="settings-nav">
            {tabs.map(tab => (
              <button
                key={tab.id}
                className={`nav-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <span className="tab-icon">{tab.icon}</span>
                <span className="tab-label">{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Settings Content */}
          <div className="settings-content">
            {/* General Settings */}
            {activeTab === 'general' && (
              <div className="settings-section">
                <h3>General Settings</h3>
                
                <div className="setting-group">
                  <label className="setting-label">Team Privacy</label>
                  <div className="radio-group">
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="privacy"
                        value="public"
                        checked={settings.privacy === 'public'}
                        onChange={(e) => updateSetting('privacy', e.target.value)}
                      />
                      <span className="radio-custom"></span>
                      <div className="radio-content">
                        <strong>Public</strong>
                        <span>Team is visible to everyone</span>
                      </div>
                    </label>
                    
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="privacy"
                        value="private"
                        checked={settings.privacy === 'private'}
                        onChange={(e) => updateSetting('privacy', e.target.value)}
                      />
                      <span className="radio-custom"></span>
                      <div className="radio-content">
                        <strong>Private</strong>
                        <span>Team is only visible to members</span>
                      </div>
                    </label>
                    
                    <label className="radio-option">
                      <input
                        type="radio"
                        name="privacy"
                        value="invite-only"
                        checked={settings.privacy === 'invite-only'}
                        onChange={(e) => updateSetting('privacy', e.target.value)}
                      />
                      <span className="radio-custom"></span>
                      <div className="radio-content">
                        <strong>Invite Only</strong>
                        <span>Members can only join by invitation</span>
                      </div>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Features Settings */}
            {activeTab === 'features' && (
              <div className="settings-section">
                <h3>Feature Settings</h3>
                
                <div className="toggle-group">
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Real-time Collaboration</strong>
                      <span>Enable live collaborative editing and presence</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.features.realTimeCollaboration}
                        onChange={(e) => updateSetting('features.realTimeCollaboration', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                  
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Session Sharing</strong>
                      <span>Allow members to share AI sessions with team</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.features.sessionSharing}
                        onChange={(e) => updateSetting('features.sessionSharing', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                  
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Knowledge Base</strong>
                      <span>Enable shared team knowledge repository</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.features.knowledgeBase}
                        onChange={(e) => updateSetting('features.knowledgeBase', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                  
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>AI Assistant</strong>
                      <span>Enable AI provider sharing and assistance</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.features.aiAssistant}
                        onChange={(e) => updateSetting('features.aiAssistant', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                  
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Analytics</strong>
                      <span>Track team performance and usage metrics</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.features.analytics}
                        onChange={(e) => updateSetting('features.analytics', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Limits Settings */}
            {activeTab === 'limits' && (
              <div className="settings-section">
                <h3>Usage Limits</h3>
                
                <div className="input-group">
                  <div className="input-item">
                    <label className="input-label">Maximum Members</label>
                    <input
                      type="number"
                      value={settings.limits.maxMembers}
                      onChange={(e) => updateSetting('limits.maxMembers', parseInt(e.target.value))}
                      min="1"
                      max="100"
                      className="number-input"
                    />
                    <span className="input-help">Maximum number of team members</span>
                  </div>
                  
                  <div className="input-item">
                    <label className="input-label">Storage Limit (MB)</label>
                    <input
                      type="number"
                      value={settings.limits.storageLimit}
                      onChange={(e) => updateSetting('limits.storageLimit', parseInt(e.target.value))}
                      min="100"
                      max="10240"
                      step="100"
                      className="number-input"
                    />
                    <span className="input-help">Maximum storage for team data</span>
                  </div>
                  
                  <div className="input-item">
                    <label className="input-label">Monthly API Calls</label>
                    <input
                      type="number"
                      value={settings.limits.apiCallsPerMonth}
                      onChange={(e) => updateSetting('limits.apiCallsPerMonth', parseInt(e.target.value))}
                      min="1000"
                      max="100000"
                      step="1000"
                      className="number-input"
                    />
                    <span className="input-help">API calls limit per month</span>
                  </div>
                </div>
              </div>
            )}

            {/* Security Settings */}
            {activeTab === 'security' && (
              <div className="settings-section">
                <h3>Security Settings</h3>
                
                <div className="toggle-group">
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Require Two-Factor Authentication</strong>
                      <span>Force all team members to use 2FA</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.security.requireTwoFactor}
                        onChange={(e) => updateSetting('security.requireTwoFactor', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                  
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Single Sign-On (SSO)</strong>
                      <span>Enable SSO authentication for team</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.security.ssoEnabled}
                        onChange={(e) => updateSetting('security.ssoEnabled', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                </div>
                
                <div className="input-group">
                  <div className="input-item">
                    <label className="input-label">Session Timeout (minutes)</label>
                    <input
                      type="number"
                      value={settings.security.sessionTimeout}
                      onChange={(e) => updateSetting('security.sessionTimeout', parseInt(e.target.value))}
                      min="15"
                      max="480"
                      step="15"
                      className="number-input"
                    />
                    <span className="input-help">Automatic logout after inactivity</span>
                  </div>
                </div>
              </div>
            )}

            {/* Notifications Settings */}
            {activeTab === 'notifications' && (
              <div className="settings-section">
                <h3>Notification Settings</h3>
                
                <div className="toggle-group">
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Email Notifications</strong>
                      <span>Send notifications via email</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.notifications.email}
                        onChange={(e) => updateSetting('notifications.email', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                  
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Desktop Notifications</strong>
                      <span>Show browser/app notifications</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.notifications.desktop}
                        onChange={(e) => updateSetting('notifications.desktop', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                  
                  <div className="toggle-item">
                    <div className="toggle-content">
                      <strong>Slack Integration</strong>
                      <span>Send notifications to Slack</span>
                    </div>
                    <label className="toggle-switch">
                      <input
                        type="checkbox"
                        checked={settings.notifications.slack}
                        onChange={(e) => updateSetting('notifications.slack', e.target.checked)}
                      />
                      <span className="toggle-slider"></span>
                    </label>
                  </div>
                </div>
              </div>
            )}

            {/* Data Retention Settings */}
            {activeTab === 'retention' && (
              <div className="settings-section">
                <h3>Data Retention</h3>
                
                <div className="input-group">
                  <div className="input-item">
                    <label className="input-label">Session Data (days)</label>
                    <input
                      type="number"
                      value={settings.retention.sessions}
                      onChange={(e) => updateSetting('retention.sessions', parseInt(e.target.value))}
                      min="7"
                      max="365"
                      className="number-input"
                    />
                    <span className="input-help">How long to keep session data</span>
                  </div>
                  
                  <div className="input-item">
                    <label className="input-label">Transcript Data (days)</label>
                    <input
                      type="number"
                      value={settings.retention.transcripts}
                      onChange={(e) => updateSetting('retention.transcripts', parseInt(e.target.value))}
                      min="7"
                      max="365"
                      className="number-input"
                    />
                    <span className="input-help">How long to keep transcripts</span>
                  </div>
                  
                  <div className="input-item">
                    <label className="input-label">Activity Logs (days)</label>
                    <input
                      type="number"
                      value={settings.retention.activityLogs}
                      onChange={(e) => updateSetting('retention.activityLogs', parseInt(e.target.value))}
                      min="30"
                      max="730"
                      className="number-input"
                    />
                    <span className="input-help">How long to keep activity logs</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <div className="settings-footer">
            <div className="footer-info">
              {hasChanges && (
                <span className="changes-indicator">
                  ⚠️ You have unsaved changes
                </span>
              )}
            </div>
            
            <div className="footer-actions">
              <button 
                className="cancel-button"
                onClick={onClose}
                disabled={saving}
              >
                Cancel
              </button>
              
              {hasChanges && (
                <button 
                  className="reset-button"
                  onClick={handleReset}
                  disabled={saving}
                >
                  Reset
                </button>
              )}
              
              <button 
                className="save-button"
                onClick={handleSave}
                disabled={saving || !hasChanges}
              >
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .team-settings {
          position: fixed;
          inset: 0;
          z-index: 1000;
        }

        .settings-overlay {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }

        .glassmorphism-card {
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 16px;
          box-shadow: 
            0 8px 32px 0 rgba(31, 38, 135, 0.37),
            inset 0 1px 0 rgba(255, 255, 255, 0.1);
        }

        .settings-modal {
          width: 100%;
          max-width: 800px;
          max-height: 90vh;
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }

        .loading-state {
          padding: 60px 40px;
          text-align: center;
        }

        .spinner {
          width: 32px;
          height: 32px;
          border: 3px solid rgba(255, 255, 255, 0.2);
          border-top: 3px solid #667eea;
          border-radius: 50%;
          animation: spin 1s linear infinite;
          margin: 0 auto 20px;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .settings-header {
          padding: 24px 32px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .settings-header h2 {
          margin: 0;
          font-size: 24px;
          color: white;
        }

        .close-button {
          border: none;
          background: none;
          color: rgba(255, 255, 255, 0.7);
          cursor: pointer;
          font-size: 20px;
          padding: 4px;
          border-radius: 4px;
          transition: all 0.2s ease;
        }

        .close-button:hover {
          color: white;
          background: rgba(255, 255, 255, 0.1);
        }

        .error-banner {
          padding: 16px 32px;
          background: rgba(239, 68, 68, 0.1);
          border-bottom: 1px solid rgba(239, 68, 68, 0.2);
          color: #ef4444;
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
        }

        .settings-nav {
          padding: 16px 32px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          gap: 8px;
          overflow-x: auto;
        }

        .nav-tab {
          padding: 8px 16px;
          border: none;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.05);
          color: rgba(255, 255, 255, 0.7);
          cursor: pointer;
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 14px;
          white-space: nowrap;
          transition: all 0.2s ease;
        }

        .nav-tab:hover {
          background: rgba(255, 255, 255, 0.1);
          color: white;
        }

        .nav-tab.active {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
        }

        .tab-icon {
          font-size: 16px;
        }

        .settings-content {
          padding: 32px;
          flex: 1;
          overflow-y: auto;
        }

        .settings-section h3 {
          margin: 0 0 24px 0;
          font-size: 18px;
          color: white;
        }

        .setting-group,
        .toggle-group,
        .input-group {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .setting-label {
          font-size: 14px;
          font-weight: 600;
          color: white;
          margin-bottom: 12px;
          display: block;
        }

        .radio-group {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .radio-option {
          display: flex;
          align-items: center;
          gap: 12px;
          padding: 16px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .radio-option:hover {
          background: rgba(255, 255, 255, 0.1);
        }

        .radio-option input[type="radio"] {
          display: none;
        }

        .radio-custom {
          width: 20px;
          height: 20px;
          border: 2px solid rgba(255, 255, 255, 0.3);
          border-radius: 50%;
          position: relative;
          transition: all 0.2s ease;
        }

        .radio-option input[type="radio"]:checked + .radio-custom {
          border-color: #667eea;
        }

        .radio-option input[type="radio"]:checked + .radio-custom::after {
          content: '';
          position: absolute;
          top: 50%;
          left: 50%;
          transform: translate(-50%, -50%);
          width: 10px;
          height: 10px;
          background: #667eea;
          border-radius: 50%;
        }

        .radio-content {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .radio-content strong {
          color: white;
          font-size: 14px;
        }

        .radio-content span {
          color: rgba(255, 255, 255, 0.7);
          font-size: 12px;
        }

        .toggle-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 16px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 8px;
        }

        .toggle-content {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .toggle-content strong {
          color: white;
          font-size: 14px;
        }

        .toggle-content span {
          color: rgba(255, 255, 255, 0.7);
          font-size: 12px;
        }

        .toggle-switch {
          position: relative;
          width: 44px;
          height: 24px;
          cursor: pointer;
        }

        .toggle-switch input {
          display: none;
        }

        .toggle-slider {
          position: absolute;
          inset: 0;
          background: rgba(255, 255, 255, 0.2);
          border-radius: 12px;
          transition: all 0.2s ease;
        }

        .toggle-slider::before {
          content: '';
          position: absolute;
          top: 2px;
          left: 2px;
          width: 20px;
          height: 20px;
          background: white;
          border-radius: 50%;
          transition: all 0.2s ease;
        }

        .toggle-switch input:checked + .toggle-slider {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        }

        .toggle-switch input:checked + .toggle-slider::before {
          transform: translateX(20px);
        }

        .input-item {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .input-label {
          font-size: 14px;
          font-weight: 600;
          color: white;
        }

        .number-input {
          padding: 12px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          font-size: 14px;
          width: 200px;
        }

        .number-input:focus {
          outline: none;
          border-color: #667eea;
          background: rgba(255, 255, 255, 0.15);
        }

        .input-help {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.6);
        }

        .settings-footer {
          padding: 24px 32px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          display: flex;
          align-items: center;
          justify-content: space-between;
        }

        .changes-indicator {
          font-size: 14px;
          color: #f59e0b;
        }

        .footer-actions {
          display: flex;
          gap: 12px;
        }

        .cancel-button,
        .reset-button,
        .save-button {
          padding: 12px 24px;
          border: none;
          border-radius: 8px;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .cancel-button {
          background: rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.8);
        }

        .cancel-button:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.2);
        }

        .reset-button {
          background: rgba(239, 68, 68, 0.2);
          color: #ef4444;
        }

        .reset-button:hover:not(:disabled) {
          background: rgba(239, 68, 68, 0.3);
        }

        .save-button {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
        }

        .save-button:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
        }

        .save-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        /* Responsive Design */
        @media (max-width: 768px) {
          .settings-modal {
            max-width: 100%;
            max-height: 100vh;
            border-radius: 0;
          }

          .settings-header,
          .settings-nav,
          .settings-content,
          .settings-footer {
            padding-left: 20px;
            padding-right: 20px;
          }

          .footer-actions {
            flex-direction: column;
          }

          .number-input {
            width: 100%;
          }
        }
      `}</style>
    </div>
  );
};

export default TeamSettings;