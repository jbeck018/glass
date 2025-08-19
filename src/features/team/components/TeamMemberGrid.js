/**
 * Team Member Grid Component
 * 
 * Displays team members in a beautiful grid layout with member management capabilities
 * including invite, remove, and role change features.
 */

import React, { useState, useCallback } from 'react';
import teamService from '../services/teamService';
import { OnlineIndicator } from './OnlineIndicator';

export const TeamMemberGrid = ({ 
  members = [], 
  teamId, 
  currentUserId, 
  permissions = {}, 
  onMemberUpdate,
  className = '' 
}) => {
  const [actionLoading, setActionLoading] = useState({});
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteForm, setInviteForm] = useState({
    email: '',
    role: 'member',
    message: ''
  });
  const [inviteLoading, setInviteLoading] = useState(false);

  // Handle role change
  const handleRoleChange = useCallback(async (memberId, newRole) => {
    if (!permissions.canChangeRoles || memberId === currentUserId) return;

    setActionLoading(prev => ({ ...prev, [memberId]: 'role' }));
    
    try {
      await teamService.updateMemberRole(teamId, memberId, newRole, currentUserId);
      onMemberUpdate?.();
    } catch (error) {
      console.error('Failed to update member role:', error);
      alert('Failed to update member role: ' + error.message);
    } finally {
      setActionLoading(prev => ({ ...prev, [memberId]: null }));
    }
  }, [teamId, currentUserId, permissions.canChangeRoles, onMemberUpdate]);

  // Handle member removal
  const handleRemoveMember = useCallback(async (memberId, memberName) => {
    if (!permissions.canRemoveMembers) return;

    const isCurrentUser = memberId === currentUserId;
    const confirmMessage = isCurrentUser 
      ? 'Are you sure you want to leave this team?'
      : `Are you sure you want to remove ${memberName} from this team?`;

    if (!confirm(confirmMessage)) return;

    setActionLoading(prev => ({ ...prev, [memberId]: 'remove' }));
    
    try {
      await teamService.removeMember(teamId, memberId, currentUserId);
      onMemberUpdate?.();
    } catch (error) {
      console.error('Failed to remove member:', error);
      alert('Failed to remove member: ' + error.message);
    } finally {
      setActionLoading(prev => ({ ...prev, [memberId]: null }));
    }
  }, [teamId, currentUserId, permissions.canRemoveMembers, onMemberUpdate]);

  // Handle member invitation
  const handleInviteMember = useCallback(async (e) => {
    e.preventDefault();
    if (!permissions.canInviteMembers) return;

    setInviteLoading(true);
    
    try {
      await teamService.inviteUser(
        teamId,
        inviteForm.email.trim(),
        inviteForm.role,
        currentUserId
      );
      
      setInviteForm({ email: '', role: 'member', message: '' });
      setShowInviteModal(false);
      onMemberUpdate?.();
      alert('Invitation sent successfully!');
    } catch (error) {
      console.error('Failed to invite member:', error);
      alert('Failed to send invitation: ' + error.message);
    } finally {
      setInviteLoading(false);
    }
  }, [teamId, currentUserId, inviteForm, permissions.canInviteMembers, onMemberUpdate]);

  // Get role badge color
  const getRoleBadgeColor = (role) => {
    switch (role) {
      case 'owner': return '#ffd700';
      case 'admin': return '#6a5acd';
      case 'member': return '#4a90e2';
      case 'viewer': return '#8e8e93';
      default: return '#8e8e93';
    }
  };

  // Format last activity
  const formatLastActivity = (timestamp) => {
    if (!timestamp) return 'Never';
    
    const now = Date.now();
    const diff = now - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return new Date(timestamp).toLocaleDateString();
  };

  return (
    <div className={`team-member-grid ${className}`}>
      {/* Members Grid */}
      <div className="members-grid">
        {members.map((member) => {
          const isCurrentUser = member.user_id === currentUserId;
          const canModify = permissions.canChangeRoles && !isCurrentUser;
          const canRemove = permissions.canRemoveMembers;
          const loading = actionLoading[member.user_id];

          return (
            <div key={member.user_id} className="member-card glassmorphism-card">
              <div className="member-header">
                <div className="member-avatar">
                  <div className="avatar-circle">
                    {member.user?.display_name?.charAt(0)?.toUpperCase() || 'U'}
                  </div>
                  <OnlineIndicator 
                    userId={member.user_id}
                    teamId={teamId}
                    size="small"
                    className="member-status"
                  />
                </div>
                
                <div className="member-info">
                  <h3 className="member-name">
                    {member.user?.display_name || 'Unknown User'}
                    {isCurrentUser && <span className="you-badge">You</span>}
                  </h3>
                  <p className="member-email">{member.user?.email}</p>
                </div>
              </div>

              <div className="member-details">
                <div className="member-stats">
                  <div className="stat">
                    <span className="stat-label">Sessions</span>
                    <span className="stat-value">{member.sessionCount || 0}</span>
                  </div>
                  <div className="stat">
                    <span className="stat-label">Last Active</span>
                    <span className="stat-value">
                      {formatLastActivity(member.user?.last_active_at)}
                    </span>
                  </div>
                </div>

                <div className="member-role-section">
                  <div 
                    className="role-badge" 
                    style={{ backgroundColor: getRoleBadgeColor(member.role) }}
                  >
                    {member.role}
                  </div>
                  
                  {canModify && !loading && (
                    <select 
                      className="role-selector"
                      value={member.role}
                      onChange={(e) => handleRoleChange(member.user_id, e.target.value)}
                    >
                      <option value="member">Member</option>
                      <option value="admin">Admin</option>
                      <option value="viewer">Viewer</option>
                    </select>
                  )}
                </div>
              </div>

              <div className="member-actions">
                {canRemove && (
                  <button
                    className={`remove-button ${isCurrentUser ? 'leave-button' : ''}`}
                    onClick={() => handleRemoveMember(member.user_id, member.user?.display_name)}
                    disabled={loading}
                    title={isCurrentUser ? 'Leave team' : 'Remove member'}
                  >
                    {loading === 'remove' ? (
                      <span className="loading-dot">⏳</span>
                    ) : (
                      <span>{isCurrentUser ? '🚪' : '❌'}</span>
                    )}
                  </button>
                )}
              </div>

              {loading && (
                <div className="member-loading-overlay">
                  <div className="loading-spinner">
                    <div className="spinner"></div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Add Member Card */}
        {permissions.canInviteMembers && (
          <div className="add-member-card glassmorphism-card">
            <button 
              className="add-member-button"
              onClick={() => setShowInviteModal(true)}
            >
              <div className="add-icon">➕</div>
              <span>Invite Member</span>
            </button>
          </div>
        )}
      </div>

      {/* Invite Modal */}
      {showInviteModal && (
        <div className="modal-overlay" onClick={() => setShowInviteModal(false)}>
          <div className="invite-modal glassmorphism-card" onClick={e => e.stopPropagation()}>
            <div className="modal-header">
              <h2>Invite Team Member</h2>
              <button 
                className="close-button"
                onClick={() => setShowInviteModal(false)}
              >
                ✕
              </button>
            </div>
            
            <form onSubmit={handleInviteMember} className="invite-form">
              <div className="form-group">
                <label htmlFor="email">Email Address</label>
                <input
                  id="email"
                  type="email"
                  value={inviteForm.email}
                  onChange={(e) => setInviteForm(prev => ({ ...prev, email: e.target.value }))}
                  placeholder="colleague@example.com"
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="role">Role</label>
                <select
                  id="role"
                  value={inviteForm.role}
                  onChange={(e) => setInviteForm(prev => ({ ...prev, role: e.target.value }))}
                >
                  <option value="viewer">Viewer - Can view shared content</option>
                  <option value="member">Member - Can create and collaborate</option>
                  <option value="admin">Admin - Can manage team settings</option>
                </select>
              </div>

              <div className="form-group">
                <label htmlFor="message">Personal Message (Optional)</label>
                <textarea
                  id="message"
                  value={inviteForm.message}
                  onChange={(e) => setInviteForm(prev => ({ ...prev, message: e.target.value }))}
                  placeholder="Add a personal note to the invitation..."
                  rows={3}
                />
              </div>

              <div className="modal-actions">
                <button 
                  type="button" 
                  className="cancel-button"
                  onClick={() => setShowInviteModal(false)}
                  disabled={inviteLoading}
                >
                  Cancel
                </button>
                <button 
                  type="submit" 
                  className="invite-submit-button"
                  disabled={inviteLoading || !inviteForm.email.trim()}
                >
                  {inviteLoading ? 'Sending...' : 'Send Invitation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx>{`
        .team-member-grid {
          width: 100%;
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

        .members-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
          gap: 20px;
        }

        .member-card {
          padding: 20px;
          position: relative;
          transition: all 0.2s ease;
        }

        .member-card:hover {
          transform: translateY(-2px);
          box-shadow: 
            0 12px 40px 0 rgba(31, 38, 135, 0.5),
            inset 0 1px 0 rgba(255, 255, 255, 0.1);
        }

        .member-header {
          display: flex;
          align-items: center;
          gap: 16px;
          margin-bottom: 16px;
        }

        .member-avatar {
          position: relative;
        }

        .avatar-circle {
          width: 48px;
          height: 48px;
          border-radius: 50%;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 18px;
          font-weight: bold;
          color: white;
          text-shadow: 0 2px 4px rgba(0, 0, 0, 0.3);
        }

        .member-info {
          flex: 1;
          min-width: 0;
        }

        .member-name {
          font-size: 16px;
          font-weight: 600;
          margin: 0 0 4px 0;
          color: white;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .you-badge {
          padding: 2px 6px;
          background: rgba(255, 255, 255, 0.2);
          border-radius: 4px;
          font-size: 10px;
          font-weight: 500;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .member-email {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .member-details {
          margin-bottom: 16px;
        }

        .member-stats {
          display: flex;
          justify-content: space-between;
          margin-bottom: 12px;
        }

        .stat {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 2px;
        }

        .stat-label {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.6);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .stat-value {
          font-size: 14px;
          font-weight: 600;
          color: white;
        }

        .member-role-section {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
        }

        .role-badge {
          padding: 4px 12px;
          border-radius: 6px;
          color: white;
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          text-shadow: 0 1px 2px rgba(0, 0, 0, 0.3);
        }

        .role-selector {
          padding: 4px 8px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 4px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          font-size: 12px;
          cursor: pointer;
        }

        .role-selector:focus {
          outline: none;
          border-color: rgba(255, 255, 255, 0.4);
        }

        .member-actions {
          display: flex;
          justify-content: flex-end;
        }

        .remove-button {
          padding: 6px;
          border: none;
          border-radius: 6px;
          background: rgba(239, 68, 68, 0.2);
          color: #ef4444;
          cursor: pointer;
          transition: all 0.2s ease;
          font-size: 14px;
        }

        .remove-button:hover {
          background: rgba(239, 68, 68, 0.3);
        }

        .remove-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .leave-button {
          background: rgba(245, 158, 11, 0.2);
          color: #f59e0b;
        }

        .leave-button:hover {
          background: rgba(245, 158, 11, 0.3);
        }

        .member-loading-overlay {
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.5);
          border-radius: 16px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .loading-spinner .spinner {
          width: 24px;
          height: 24px;
          border: 2px solid rgba(255, 255, 255, 0.2);
          border-top: 2px solid #667eea;
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        .add-member-card {
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          min-height: 200px;
        }

        .add-member-button {
          border: none;
          background: none;
          color: rgba(255, 255, 255, 0.7);
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 12px;
          padding: 20px;
          width: 100%;
          height: 100%;
          transition: all 0.2s ease;
        }

        .add-member-button:hover {
          color: white;
          background: rgba(255, 255, 255, 0.05);
        }

        .add-icon {
          font-size: 32px;
          opacity: 0.8;
        }

        .modal-overlay {
          position: fixed;
          inset: 0;
          background: rgba(0, 0, 0, 0.6);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 1000;
          padding: 20px;
        }

        .invite-modal {
          padding: 32px;
          max-width: 500px;
          width: 100%;
          max-height: 90vh;
          overflow-y: auto;
        }

        .modal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 24px;
        }

        .modal-header h2 {
          margin: 0;
          font-size: 24px;
          color: white;
        }

        .close-button {
          border: none;
          background: none;
          color: rgba(255, 255, 255, 0.7);
          cursor: pointer;
          font-size: 24px;
          padding: 4px;
        }

        .close-button:hover {
          color: white;
        }

        .invite-form {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        .form-group {
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .form-group label {
          font-size: 14px;
          font-weight: 500;
          color: white;
        }

        .form-group input,
        .form-group select,
        .form-group textarea {
          padding: 12px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          font-size: 14px;
        }

        .form-group input::placeholder,
        .form-group textarea::placeholder {
          color: rgba(255, 255, 255, 0.5);
        }

        .form-group input:focus,
        .form-group select:focus,
        .form-group textarea:focus {
          outline: none;
          border-color: #667eea;
          background: rgba(255, 255, 255, 0.15);
        }

        .modal-actions {
          display: flex;
          gap: 12px;
          justify-content: flex-end;
        }

        .cancel-button,
        .invite-submit-button {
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

        .invite-submit-button {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
        }

        .invite-submit-button:hover:not(:disabled) {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
        }

        .invite-submit-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        /* Responsive Design */
        @media (max-width: 768px) {
          .members-grid {
            grid-template-columns: 1fr;
          }

          .member-stats {
            flex-direction: column;
            gap: 8px;
          }

          .stat {
            flex-direction: row;
            justify-content: space-between;
          }

          .invite-modal {
            padding: 24px;
            margin: 10px;
          }

          .modal-actions {
            flex-direction: column;
          }
        }
      `}</style>
    </div>
  );
};

export default TeamMemberGrid;