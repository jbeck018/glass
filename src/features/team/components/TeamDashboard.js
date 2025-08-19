/**
 * Team Dashboard Component
 * 
 * Provides a comprehensive overview of team activity, members, stats, and recent activity
 * with beautiful glassmorphism design.
 */

import React, { useState, useEffect, useCallback } from 'react';
import teamService from '../services/teamService';
import { ActivityFeed } from './ActivityFeed';
import { TeamMemberGrid } from './TeamMemberGrid';
import { TeamStats } from './TeamStats';
import { OnlineIndicator } from './OnlineIndicator';

export const TeamDashboard = ({ teamId, currentUserId }) => {
  const [teamData, setTeamData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [refreshing, setRefreshing] = useState(false);

  // Load team dashboard data
  const loadTeamData = useCallback(async () => {
    if (!teamId || !currentUserId) return;

    try {
      setError(null);
      const data = await teamService.getEnhancedTeamDetails(teamId, currentUserId);
      setTeamData(data);
    } catch (err) {
      console.error('Failed to load team data:', err);
      setError(err.message || 'Failed to load team dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [teamId, currentUserId]);

  // Refresh dashboard data
  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadTeamData();
  }, [loadTeamData]);

  // Initial load
  useEffect(() => {
    loadTeamData();
  }, [loadTeamData]);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    if (!teamId) return;

    const interval = setInterval(() => {
      if (!refreshing) {
        handleRefresh();
      }
    }, 30000);

    return () => clearInterval(interval);
  }, [teamId, refreshing, handleRefresh]);

  if (loading) {
    return (
      <div className="team-dashboard loading">
        <div className="glassmorphism-card">
          <div className="loading-spinner">
            <div className="spinner"></div>
            <p>Loading team dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="team-dashboard error">
        <div className="glassmorphism-card error-card">
          <div className="error-content">
            <div className="error-icon">⚠️</div>
            <h3>Unable to Load Team Dashboard</h3>
            <p>{error}</p>
            <button 
              className="retry-button"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              {refreshing ? 'Retrying...' : 'Try Again'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!teamData) {
    return (
      <div className="team-dashboard empty">
        <div className="glassmorphism-card">
          <div className="empty-state">
            <div className="empty-icon">👥</div>
            <h3>Team Not Found</h3>
            <p>The requested team could not be found or you don't have access to it.</p>
          </div>
        </div>
      </div>
    );
  }

  const {
    name,
    description,
    members = [],
    stats = {},
    recentActivity = [],
    permissions = {},
    isOwner = false,
    canManage = false
  } = teamData;

  return (
    <div className="team-dashboard">
      {/* Dashboard Header */}
      <div className="dashboard-header">
        <div className="glassmorphism-card header-card">
          <div className="team-info">
            <div className="team-avatar">
              <div className="avatar-circle">
                {name?.charAt(0)?.toUpperCase() || 'T'}
              </div>
              <OnlineIndicator 
                teamId={teamId} 
                showCount={true}
                className="team-online-indicator"
              />
            </div>
            <div className="team-details">
              <h1 className="team-name">{name}</h1>
              {description && (
                <p className="team-description">{description}</p>
              )}
              <div className="team-meta">
                <span className="member-count">
                  {members.length} {members.length === 1 ? 'member' : 'members'}
                </span>
                {isOwner && <span className="owner-badge">Owner</span>}
                {canManage && !isOwner && <span className="admin-badge">Admin</span>}
              </div>
            </div>
          </div>
          
          <div className="dashboard-actions">
            <button 
              className="refresh-button"
              onClick={handleRefresh}
              disabled={refreshing}
              title="Refresh dashboard"
            >
              <span className={`refresh-icon ${refreshing ? 'spinning' : ''}`}>🔄</span>
            </button>
            {canManage && (
              <button 
                className="manage-button"
                onClick={() => {
                  // Navigate to team settings
                  window.dispatchEvent(new CustomEvent('navigate-to-team-settings', {
                    detail: { teamId }
                  }));
                }}
              >
                ⚙️ Settings
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Dashboard Content */}
      <div className="dashboard-content">
        {/* Stats Overview */}
        <div className="stats-section">
          <TeamStats 
            stats={stats}
            teamId={teamId}
            className="dashboard-stats"
          />
        </div>

        {/* Team Members */}
        <div className="members-section">
          <div className="glassmorphism-card members-card">
            <div className="section-header">
              <h2>Team Members</h2>
              <span className="member-count-badge">
                {members.length}
              </span>
            </div>
            <TeamMemberGrid 
              members={members}
              teamId={teamId}
              currentUserId={currentUserId}
              permissions={permissions}
              className="dashboard-members"
            />
          </div>
        </div>

        {/* Recent Activity */}
        <div className="activity-section">
          <div className="glassmorphism-card activity-card">
            <div className="section-header">
              <h2>Recent Activity</h2>
              <span className="activity-count">
                {recentActivity.length} recent
              </span>
            </div>
            <ActivityFeed 
              activities={recentActivity}
              teamId={teamId}
              showTeamInfo={false}
              limit={10}
              className="dashboard-activity"
            />
          </div>
        </div>

        {/* Quick Actions */}
        {canManage && (
          <div className="quick-actions-section">
            <div className="glassmorphism-card actions-card">
              <h3>Quick Actions</h3>
              <div className="action-buttons">
                <button 
                  className="action-button invite-button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('open-invite-modal', {
                      detail: { teamId }
                    }));
                  }}
                >
                  <span className="action-icon">✉️</span>
                  <span>Invite Members</span>
                </button>
                
                <button 
                  className="action-button sessions-button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('navigate-to-shared-sessions', {
                      detail: { teamId }
                    }));
                  }}
                >
                  <span className="action-icon">🎯</span>
                  <span>Shared Sessions</span>
                </button>
                
                <button 
                  className="action-button analytics-button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('navigate-to-team-analytics', {
                      detail: { teamId }
                    }));
                  }}
                >
                  <span className="action-icon">📊</span>
                  <span>View Analytics</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        .team-dashboard {
          padding: 24px;
          max-width: 1400px;
          margin: 0 auto;
        }

        .glassmorphism-card {
          background: rgba(255, 255, 255, 0.1);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 16px;
          padding: 24px;
          box-shadow: 
            0 8px 32px 0 rgba(31, 38, 135, 0.37),
            inset 0 1px 0 rgba(255, 255, 255, 0.1);
        }

        .dashboard-header .header-card {
          margin-bottom: 32px;
        }

        .team-info {
          display: flex;
          align-items: flex-start;
          gap: 20px;
          margin-bottom: 16px;
        }

        .team-avatar {
          position: relative;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 8px;
        }

        .avatar-circle {
          width: 72px;
          height: 72px;
          border-radius: 50%;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 28px;
          font-weight: bold;
          color: white;
          text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
        }

        .team-details {
          flex: 1;
        }

        .team-name {
          font-size: 32px;
          font-weight: 700;
          margin: 0 0 8px 0;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .team-description {
          font-size: 16px;
          color: rgba(255, 255, 255, 0.8);
          margin: 0 0 12px 0;
          line-height: 1.5;
        }

        .team-meta {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 14px;
        }

        .member-count {
          color: rgba(255, 255, 255, 0.7);
        }

        .owner-badge,
        .admin-badge {
          padding: 4px 8px;
          border-radius: 6px;
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .owner-badge {
          background: linear-gradient(135deg, #ffd700 0%, #ffb347 100%);
          color: #8b4513;
        }

        .admin-badge {
          background: linear-gradient(135deg, #6a5acd 0%, #483d8b 100%);
          color: white;
        }

        .dashboard-actions {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-left: auto;
        }

        .refresh-button,
        .manage-button {
          padding: 8px 16px;
          border: none;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          cursor: pointer;
          transition: all 0.2s ease;
          font-size: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .refresh-button:hover,
        .manage-button:hover {
          background: rgba(255, 255, 255, 0.2);
          transform: translateY(-1px);
        }

        .refresh-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .refresh-icon.spinning {
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .dashboard-content {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 24px;
        }

        .stats-section {
          grid-column: 1 / -1;
        }

        .members-section {
          grid-column: 1;
        }

        .activity-section {
          grid-column: 2;
        }

        .quick-actions-section {
          grid-column: 1 / -1;
        }

        .section-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 20px;
        }

        .section-header h2 {
          font-size: 20px;
          font-weight: 600;
          margin: 0;
          color: white;
        }

        .member-count-badge,
        .activity-count {
          padding: 4px 12px;
          background: rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.8);
        }

        .action-buttons {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 16px;
        }

        .action-button {
          padding: 16px;
          border: none;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          cursor: pointer;
          transition: all 0.2s ease;
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 14px;
          font-weight: 500;
        }

        .action-button:hover {
          background: rgba(255, 255, 255, 0.2);
          transform: translateY(-2px);
        }

        .action-icon {
          font-size: 18px;
        }

        .loading-spinner {
          text-align: center;
          padding: 60px 20px;
        }

        .spinner {
          width: 32px;
          height: 32px;
          border: 3px solid rgba(255, 255, 255, 0.2);
          border-top: 3px solid #667eea;
          border-radius: 50%;
          animation: spin 1s linear infinite;
          margin: 0 auto 16px;
        }

        .error-card {
          border-color: rgba(239, 68, 68, 0.3) !important;
          background: rgba(239, 68, 68, 0.1) !important;
        }

        .error-content {
          text-align: center;
          padding: 40px 20px;
        }

        .error-icon {
          font-size: 48px;
          margin-bottom: 16px;
        }

        .error-content h3 {
          font-size: 20px;
          margin: 0 0 8px 0;
          color: #ef4444;
        }

        .error-content p {
          color: rgba(255, 255, 255, 0.8);
          margin: 0 0 20px 0;
        }

        .retry-button {
          padding: 12px 24px;
          border: none;
          border-radius: 8px;
          background: #ef4444;
          color: white;
          cursor: pointer;
          font-weight: 500;
          transition: all 0.2s ease;
        }

        .retry-button:hover:not(:disabled) {
          background: #dc2626;
          transform: translateY(-1px);
        }

        .retry-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .empty-state {
          text-align: center;
          padding: 60px 20px;
        }

        .empty-icon {
          font-size: 64px;
          margin-bottom: 20px;
          opacity: 0.6;
        }

        .empty-state h3 {
          font-size: 24px;
          margin: 0 0 12px 0;
          color: white;
        }

        .empty-state p {
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
        }

        /* Responsive Design */
        @media (max-width: 768px) {
          .team-dashboard {
            padding: 16px;
          }

          .dashboard-content {
            grid-template-columns: 1fr;
          }

          .members-section,
          .activity-section {
            grid-column: 1;
          }

          .team-info {
            flex-direction: column;
            align-items: center;
            text-align: center;
          }

          .team-name {
            font-size: 24px;
          }

          .action-buttons {
            grid-template-columns: 1fr;
          }
        }
      `}</style>
    </div>
  );
};

export default TeamDashboard;