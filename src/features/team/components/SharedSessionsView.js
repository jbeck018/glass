/**
 * Shared Sessions View Component
 * 
 * Displays team's shared AI sessions in a beautiful grid/list layout with glassmorphism design,
 * filtering, search, and collaboration features.
 */

import React, { useState, useEffect, useCallback } from 'react';
import teamService from '../services/teamService';
import { OnlineIndicator } from './OnlineIndicator';

export const SharedSessionsView = ({ 
  teamId, 
  currentUserId, 
  viewMode = 'grid',
  className = '' 
}) => {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterBy, setFilterBy] = useState('all');
  const [sortBy, setSortBy] = useState('recent');
  const [selectedSessions, setSelectedSessions] = useState(new Set());
  const [currentViewMode, setCurrentViewMode] = useState(viewMode);

  // Mock data for shared sessions (replace with actual service call)
  const mockSessions = [
    {
      id: 'session-1',
      title: 'AI Strategy Discussion',
      description: 'Exploring AI implementation strategies for our product roadmap',
      created_by: 'user-1',
      created_at: Date.now() - 3600000, // 1 hour ago
      updated_at: Date.now() - 1800000, // 30 min ago
      duration_ms: 2400000, // 40 minutes
      status: 'completed',
      type: 'chat',
      ai_provider: 'openai',
      model: 'gpt-4',
      message_count: 24,
      participants: [
        { user_id: 'user-1', display_name: 'Alice Johnson', joined_at: Date.now() - 3600000 },
        { user_id: 'user-2', display_name: 'Bob Smith', joined_at: Date.now() - 3000000 }
      ],
      shared_with: ['team'],
      permissions: {
        can_view: true,
        can_edit: false,
        can_comment: true,
        can_share: true
      },
      tags: ['strategy', 'ai', 'product'],
      summary: 'Discussed implementing AI features in the product, focusing on user experience and technical feasibility.',
      collaboration_active: false,
      view_count: 12,
      comment_count: 3,
      last_activity: Date.now() - 900000 // 15 min ago
    },
    {
      id: 'session-2',
      title: 'Customer Research Analysis',
      description: 'Analyzing customer feedback using AI insights',
      created_by: 'user-3',
      created_at: Date.now() - 86400000, // 1 day ago
      updated_at: Date.now() - 3600000, // 1 hour ago
      duration_ms: 3600000, // 60 minutes
      status: 'active',
      type: 'transcription',
      ai_provider: 'anthropic',
      model: 'claude-3',
      message_count: 18,
      participants: [
        { user_id: 'user-3', display_name: 'Carol Davis', joined_at: Date.now() - 86400000 },
        { user_id: 'user-1', display_name: 'Alice Johnson', joined_at: Date.now() - 7200000 },
        { user_id: 'user-4', display_name: 'David Wilson', joined_at: Date.now() - 5400000 }
      ],
      shared_with: ['team'],
      permissions: {
        can_view: true,
        can_edit: true,
        can_comment: true,
        can_share: false
      },
      tags: ['research', 'customer', 'analysis'],
      summary: 'Analyzed customer feedback patterns and identified key improvement areas.',
      collaboration_active: true,
      view_count: 8,
      comment_count: 5,
      last_activity: Date.now() - 300000 // 5 min ago
    },
    {
      id: 'session-3',
      title: 'Technical Architecture Review',
      description: 'Reviewing system architecture with AI assistance',
      created_by: 'user-2',
      created_at: Date.now() - 172800000, // 2 days ago
      updated_at: Date.now() - 7200000, // 2 hours ago
      duration_ms: 5400000, // 90 minutes
      status: 'completed',
      type: 'chat',
      ai_provider: 'google',
      model: 'gemini-pro',
      message_count: 31,
      participants: [
        { user_id: 'user-2', display_name: 'Bob Smith', joined_at: Date.now() - 172800000 },
        { user_id: 'user-5', display_name: 'Eva Brown', joined_at: Date.now() - 169200000 }
      ],
      shared_with: ['team'],
      permissions: {
        can_view: true,
        can_edit: false,
        can_comment: true,
        can_share: true
      },
      tags: ['architecture', 'technical', 'review'],
      summary: 'Comprehensive review of system architecture with recommendations for improvements.',
      collaboration_active: false,
      view_count: 15,
      comment_count: 7,
      last_activity: Date.now() - 7200000 // 2 hours ago
    }
  ];

  // Load shared sessions
  const loadSessions = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      // TODO: Replace with actual service call
      // const teamSessions = await teamService.getSharedSessions(teamId, currentUserId);
      
      // For now, use mock data
      await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate loading
      setSessions(mockSessions);
    } catch (err) {
      console.error('Failed to load shared sessions:', err);
      setError(err.message || 'Failed to load sessions');
    } finally {
      setLoading(false);
    }
  }, [teamId, currentUserId]);

  // Filter and sort sessions
  const filteredSessions = sessions
    .filter(session => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        return (
          session.title.toLowerCase().includes(query) ||
          session.description.toLowerCase().includes(query) ||
          session.tags.some(tag => tag.toLowerCase().includes(query)) ||
          session.participants.some(p => p.display_name.toLowerCase().includes(query))
        );
      }
      return true;
    })
    .filter(session => {
      // Status filter
      switch (filterBy) {
        case 'active':
          return session.status === 'active' || session.collaboration_active;
        case 'completed':
          return session.status === 'completed' && !session.collaboration_active;
        case 'mine':
          return session.created_by === currentUserId;
        case 'collaborative':
          return session.participants.length > 1;
        default:
          return true;
      }
    })
    .sort((a, b) => {
      switch (sortBy) {
        case 'recent':
          return b.last_activity - a.last_activity;
        case 'created':
          return b.created_at - a.created_at;
        case 'duration':
          return b.duration_ms - a.duration_ms;
        case 'title':
          return a.title.localeCompare(b.title);
        case 'activity':
          return b.view_count - a.view_count;
        default:
          return 0;
      }
    });

  // Load sessions on mount
  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // Format duration
  const formatDuration = (ms) => {
    const minutes = Math.floor(ms / 60000);
    const hours = Math.floor(minutes / 60);
    if (hours > 0) {
      return `${hours}h ${minutes % 60}m`;
    }
    return `${minutes}m`;
  };

  // Format time ago
  const formatTimeAgo = (timestamp) => {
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

  // Get AI provider icon
  const getProviderIcon = (provider) => {
    const icons = {
      openai: '🤖',
      anthropic: '🧠',
      google: '🔍',
      cohere: '💫',
      huggingface: '🤗'
    };
    return icons[provider] || '🤖';
  };

  // Handle session selection
  const toggleSessionSelection = (sessionId) => {
    setSelectedSessions(prev => {
      const newSet = new Set(prev);
      if (newSet.has(sessionId)) {
        newSet.delete(sessionId);
      } else {
        newSet.add(sessionId);
      }
      return newSet;
    });
  };

  // Handle session action
  const handleSessionAction = async (action, sessionId) => {
    try {
      switch (action) {
        case 'view':
          window.dispatchEvent(new CustomEvent('navigate-to-session', {
            detail: { sessionId, teamId }
          }));
          break;
        case 'collaborate':
          window.dispatchEvent(new CustomEvent('start-collaboration', {
            detail: { sessionId, teamId }
          }));
          break;
        case 'share':
          window.dispatchEvent(new CustomEvent('share-session', {
            detail: { sessionId, teamId }
          }));
          break;
        case 'duplicate':
          // TODO: Implement session duplication
          console.log('Duplicate session:', sessionId);
          break;
        case 'archive':
          // TODO: Implement session archiving
          console.log('Archive session:', sessionId);
          break;
      }
    } catch (error) {
      console.error('Session action failed:', error);
    }
  };

  if (loading) {
    return (
      <div className={`shared-sessions-view loading ${className}`}>
        <div className="loading-state">
          <div className="spinner"></div>
          <p>Loading shared sessions...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`shared-sessions-view error ${className}`}>
        <div className="error-state">
          <div className="error-icon">⚠️</div>
          <h3>Failed to Load Sessions</h3>
          <p>{error}</p>
          <button className="retry-button" onClick={loadSessions}>
            Try Again
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={`shared-sessions-view ${className}`}>
      {/* Header with Search and Filters */}
      <div className="sessions-header glassmorphism-card">
        <div className="header-title">
          <h2>Shared Sessions</h2>
          <span className="session-count">{filteredSessions.length} sessions</span>
        </div>
        
        <div className="header-controls">
          <div className="search-bar">
            <input
              type="text"
              placeholder="Search sessions, tags, or participants..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
            <span className="search-icon">🔍</span>
          </div>
          
          <select
            value={filterBy}
            onChange={(e) => setFilterBy(e.target.value)}
            className="filter-select"
          >
            <option value="all">All Sessions</option>
            <option value="active">Active</option>
            <option value="completed">Completed</option>
            <option value="mine">My Sessions</option>
            <option value="collaborative">Collaborative</option>
          </select>
          
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="sort-select"
          >
            <option value="recent">Recent Activity</option>
            <option value="created">Date Created</option>
            <option value="duration">Duration</option>
            <option value="title">Title</option>
            <option value="activity">Most Active</option>
          </select>
          
          <div className="view-toggle">
            <button
              className={`view-button ${currentViewMode === 'grid' ? 'active' : ''}`}
              onClick={() => setCurrentViewMode('grid')}
              title="Grid view"
            >
              ⊞
            </button>
            <button
              className={`view-button ${currentViewMode === 'list' ? 'active' : ''}`}
              onClick={() => setCurrentViewMode('list')}
              title="List view"
            >
              ☰
            </button>
          </div>
        </div>
      </div>

      {/* Sessions Content */}
      {filteredSessions.length === 0 ? (
        <div className="empty-state glassmorphism-card">
          <div className="empty-icon">🎯</div>
          <h3>No Shared Sessions</h3>
          <p>
            {searchQuery || filterBy !== 'all' 
              ? 'No sessions match your current filters.'
              : 'No sessions have been shared with the team yet.'
            }
          </p>
          {(searchQuery || filterBy !== 'all') && (
            <button 
              className="clear-filters-button"
              onClick={() => {
                setSearchQuery('');
                setFilterBy('all');
              }}
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className={`sessions-content ${currentViewMode}-view`}>
          {filteredSessions.map((session) => (
            <div 
              key={session.id} 
              className={`session-card glassmorphism-card ${session.collaboration_active ? 'active-collab' : ''}`}
            >
              {/* Session Header */}
              <div className="session-header">
                <div className="session-title-area">
                  <h3 className="session-title">{session.title}</h3>
                  <div className="session-meta">
                    <span className="provider-info">
                      {getProviderIcon(session.ai_provider)} {session.model}
                    </span>
                    <span className="session-type">{session.type}</span>
                    {session.collaboration_active && (
                      <span className="active-badge">🔴 Live</span>
                    )}
                  </div>
                </div>
                
                <div className="session-actions">
                  <button
                    className="action-button view-button"
                    onClick={() => handleSessionAction('view', session.id)}
                    title="View session"
                  >
                    👁️
                  </button>
                  
                  {session.permissions.can_edit && (
                    <button
                      className="action-button collaborate-button"
                      onClick={() => handleSessionAction('collaborate', session.id)}
                      title="Start collaboration"
                    >
                      🤝
                    </button>
                  )}
                  
                  {session.permissions.can_share && (
                    <button
                      className="action-button share-button"
                      onClick={() => handleSessionAction('share', session.id)}
                      title="Share session"
                    >
                      📤
                    </button>
                  )}
                  
                  <div className="dropdown-menu">
                    <button className="dropdown-trigger">⋯</button>
                    <div className="dropdown-content">
                      <button onClick={() => handleSessionAction('duplicate', session.id)}>
                        📋 Duplicate
                      </button>
                      <button onClick={() => handleSessionAction('archive', session.id)}>
                        📦 Archive
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Session Content */}
              <div className="session-content">
                <p className="session-description">{session.description}</p>
                
                <div className="session-tags">
                  {session.tags.map(tag => (
                    <span key={tag} className="tag">#{tag}</span>
                  ))}
                </div>
                
                {session.summary && (
                  <div className="session-summary">
                    <strong>Summary:</strong> {session.summary}
                  </div>
                )}
              </div>

              {/* Session Stats */}
              <div className="session-stats">
                <div className="stat-item">
                  <span className="stat-icon">⏱️</span>
                  <span className="stat-value">{formatDuration(session.duration_ms)}</span>
                </div>
                
                <div className="stat-item">
                  <span className="stat-icon">💬</span>
                  <span className="stat-value">{session.message_count}</span>
                </div>
                
                <div className="stat-item">
                  <span className="stat-icon">👁️</span>
                  <span className="stat-value">{session.view_count}</span>
                </div>
                
                <div className="stat-item">
                  <span className="stat-icon">💭</span>
                  <span className="stat-value">{session.comment_count}</span>
                </div>
              </div>

              {/* Participants */}
              <div className="session-participants">
                <div className="participants-label">Participants:</div>
                <div className="participants-list">
                  {session.participants.map(participant => (
                    <div key={participant.user_id} className="participant">
                      <div className="participant-avatar">
                        {participant.display_name.charAt(0).toUpperCase()}
                      </div>
                      <OnlineIndicator 
                        userId={participant.user_id}
                        teamId={teamId}
                        size="small"
                        className="participant-status"
                      />
                      <span className="participant-name">{participant.display_name}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Session Footer */}
              <div className="session-footer">
                <div className="footer-info">
                  <span>Created {formatTimeAgo(session.created_at)}</span>
                  <span>•</span>
                  <span>Updated {formatTimeAgo(session.last_activity)}</span>
                </div>
                
                <div className="footer-status">
                  <span className={`status-badge ${session.status}`}>
                    {session.status}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <style jsx>{`
        .shared-sessions-view {
          padding: 24px;
          display: flex;
          flex-direction: column;
          gap: 24px;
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

        .sessions-header {
          padding: 24px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 20px;
        }

        .header-title h2 {
          margin: 0 0 4px 0;
          font-size: 24px;
          color: white;
        }

        .session-count {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.7);
        }

        .header-controls {
          display: flex;
          align-items: center;
          gap: 16px;
          flex-wrap: wrap;
        }

        .search-bar {
          position: relative;
        }

        .search-input {
          padding: 12px 40px 12px 16px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          font-size: 14px;
          width: 280px;
        }

        .search-input::placeholder {
          color: rgba(255, 255, 255, 0.5);
        }

        .search-input:focus {
          outline: none;
          border-color: #667eea;
          background: rgba(255, 255, 255, 0.15);
        }

        .search-icon {
          position: absolute;
          right: 12px;
          top: 50%;
          transform: translateY(-50%);
          color: rgba(255, 255, 255, 0.6);
        }

        .filter-select,
        .sort-select {
          padding: 12px;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          font-size: 14px;
          cursor: pointer;
        }

        .filter-select:focus,
        .sort-select:focus {
          outline: none;
          border-color: #667eea;
        }

        .view-toggle {
          display: flex;
          border: 1px solid rgba(255, 255, 255, 0.2);
          border-radius: 8px;
          overflow: hidden;
        }

        .view-button {
          padding: 12px;
          border: none;
          background: rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.7);
          cursor: pointer;
          transition: all 0.2s ease;
        }

        .view-button:hover {
          background: rgba(255, 255, 255, 0.2);
          color: white;
        }

        .view-button.active {
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
        }

        .sessions-content.grid-view {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
          gap: 20px;
        }

        .sessions-content.list-view {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .session-card {
          padding: 24px;
          transition: all 0.2s ease;
          position: relative;
        }

        .session-card:hover {
          transform: translateY(-2px);
          box-shadow: 
            0 12px 40px 0 rgba(31, 38, 135, 0.5),
            inset 0 1px 0 rgba(255, 255, 255, 0.1);
        }

        .session-card.active-collab {
          border-color: #ef4444;
          animation: livePulse 2s infinite;
        }

        @keyframes livePulse {
          0%, 100% {
            border-color: rgba(239, 68, 68, 0.5);
          }
          50% {
            border-color: #ef4444;
          }
        }

        .session-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 16px;
        }

        .session-title {
          margin: 0 0 8px 0;
          font-size: 18px;
          color: white;
          font-weight: 600;
        }

        .session-meta {
          display: flex;
          align-items: center;
          gap: 12px;
          font-size: 12px;
        }

        .provider-info {
          color: rgba(255, 255, 255, 0.8);
        }

        .session-type {
          padding: 2px 8px;
          background: rgba(255, 255, 255, 0.1);
          border-radius: 4px;
          color: rgba(255, 255, 255, 0.8);
          text-transform: uppercase;
          font-weight: 500;
        }

        .active-badge {
          padding: 2px 8px;
          background: rgba(239, 68, 68, 0.2);
          border-radius: 4px;
          color: #ef4444;
          font-weight: 600;
          animation: blink 1.5s infinite;
        }

        @keyframes blink {
          0%, 50% { opacity: 1; }
          51%, 100% { opacity: 0.6; }
        }

        .session-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .action-button {
          padding: 8px;
          border: none;
          border-radius: 6px;
          background: rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.8);
          cursor: pointer;
          transition: all 0.2s ease;
          font-size: 14px;
        }

        .action-button:hover {
          background: rgba(255, 255, 255, 0.2);
          color: white;
        }

        .dropdown-menu {
          position: relative;
        }

        .dropdown-trigger {
          padding: 8px;
          border: none;
          border-radius: 6px;
          background: rgba(255, 255, 255, 0.1);
          color: rgba(255, 255, 255, 0.8);
          cursor: pointer;
          font-size: 16px;
        }

        .dropdown-trigger:hover {
          background: rgba(255, 255, 255, 0.2);
        }

        .dropdown-content {
          position: absolute;
          top: 100%;
          right: 0;
          background: rgba(0, 0, 0, 0.9);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          padding: 8px 0;
          min-width: 120px;
          z-index: 100;
          opacity: 0;
          visibility: hidden;
          transition: all 0.2s ease;
        }

        .dropdown-menu:hover .dropdown-content {
          opacity: 1;
          visibility: visible;
        }

        .dropdown-content button {
          width: 100%;
          padding: 8px 16px;
          border: none;
          background: none;
          color: white;
          text-align: left;
          cursor: pointer;
          font-size: 14px;
        }

        .dropdown-content button:hover {
          background: rgba(255, 255, 255, 0.1);
        }

        .session-content {
          margin-bottom: 16px;
        }

        .session-description {
          color: rgba(255, 255, 255, 0.8);
          margin: 0 0 12px 0;
          line-height: 1.5;
        }

        .session-tags {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          margin-bottom: 12px;
        }

        .tag {
          padding: 4px 8px;
          background: rgba(255, 255, 255, 0.1);
          border-radius: 4px;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.8);
        }

        .session-summary {
          padding: 12px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 8px;
          font-size: 14px;
          color: rgba(255, 255, 255, 0.9);
          line-height: 1.4;
        }

        .session-stats {
          display: flex;
          justify-content: space-around;
          padding: 16px 0;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
          border-bottom: 1px solid rgba(255, 255, 255, 0.1);
          margin-bottom: 16px;
        }

        .stat-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 4px;
        }

        .stat-icon {
          font-size: 16px;
        }

        .stat-value {
          font-size: 14px;
          font-weight: 600;
          color: white;
        }

        .session-participants {
          margin-bottom: 16px;
        }

        .participants-label {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.8);
          margin-bottom: 8px;
        }

        .participants-list {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .participant {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 6px 10px;
          background: rgba(255, 255, 255, 0.05);
          border-radius: 6px;
        }

        .participant-avatar {
          width: 24px;
          height: 24px;
          border-radius: 50%;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 10px;
          font-weight: bold;
          color: white;
        }

        .participant-name {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.9);
        }

        .session-footer {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 12px;
          color: rgba(255, 255, 255, 0.6);
        }

        .footer-info {
          display: flex;
          gap: 8px;
        }

        .status-badge {
          padding: 4px 8px;
          border-radius: 4px;
          font-weight: 500;
          text-transform: uppercase;
        }

        .status-badge.active {
          background: rgba(34, 197, 94, 0.2);
          color: #22c55e;
        }

        .status-badge.completed {
          background: rgba(156, 163, 175, 0.2);
          color: #9ca3af;
        }

        .loading-state,
        .error-state,
        .empty-state {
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

        .empty-icon,
        .error-icon {
          font-size: 48px;
          margin-bottom: 20px;
          opacity: 0.6;
        }

        .empty-state h3,
        .error-state h3 {
          font-size: 20px;
          color: white;
          margin: 0 0 12px 0;
        }

        .empty-state p,
        .error-state p {
          color: rgba(255, 255, 255, 0.7);
          margin: 0 0 20px 0;
        }

        .clear-filters-button,
        .retry-button {
          padding: 12px 24px;
          border: none;
          border-radius: 8px;
          background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          color: white;
          cursor: pointer;
          font-weight: 500;
          transition: all 0.2s ease;
        }

        .clear-filters-button:hover,
        .retry-button:hover {
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(102, 126, 234, 0.4);
        }

        /* Responsive Design */
        @media (max-width: 768px) {
          .shared-sessions-view {
            padding: 16px;
          }

          .sessions-header {
            flex-direction: column;
            align-items: stretch;
          }

          .header-controls {
            justify-content: center;
          }

          .search-input {
            width: 100%;
          }

          .sessions-content.grid-view {
            grid-template-columns: 1fr;
          }

          .session-stats {
            flex-wrap: wrap;
            gap: 16px;
          }

          .participants-list {
            justify-content: center;
          }
        }
      `}</style>
    </div>
  );
};

export default SharedSessionsView;