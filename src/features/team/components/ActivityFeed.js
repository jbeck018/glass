/**
 * Activity Feed Component
 * 
 * Displays recent team activities in a beautiful timeline format with glassmorphism design
 * and real-time updates.
 */

import React, { useState, useEffect, useCallback } from 'react';
import teamService from '../services/teamService';

export const ActivityFeed = ({ 
  activities = [], 
  teamId, 
  showTeamInfo = false,
  limit = 20,
  autoRefresh = true,
  className = '' 
}) => {
  const [feedActivities, setFeedActivities] = useState(activities);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [offset, setOffset] = useState(0);

  // Load activities from service if teamId is provided
  const loadActivities = useCallback(async (reset = false) => {
    if (!teamId) return;

    setLoading(true);
    setError(null);

    try {
      const currentUserId = window.currentUserId; // Assume this is available globally
      const options = {
        limit,
        offset: reset ? 0 : offset
      };

      const newActivities = await teamService.getRecentActivity(teamId, currentUserId, options);
      
      if (reset) {
        setFeedActivities(newActivities);
        setOffset(newActivities.length);
      } else {
        setFeedActivities(prev => [...prev, ...newActivities]);
        setOffset(prev => prev + newActivities.length);
      }

      setHasMore(newActivities.length === limit);
    } catch (err) {
      console.error('Failed to load activities:', err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [teamId, limit, offset]);

  // Initial load or when activities prop changes
  useEffect(() => {
    if (activities.length > 0) {
      setFeedActivities(activities);
    } else if (teamId) {
      loadActivities(true);
    }
  }, [activities, teamId, loadActivities]);

  // Auto-refresh setup
  useEffect(() => {
    if (!autoRefresh || !teamId) return;

    const interval = setInterval(() => {
      loadActivities(true);
    }, 30000); // Refresh every 30 seconds

    return () => clearInterval(interval);
  }, [autoRefresh, teamId, loadActivities]);

  // Load more activities
  const handleLoadMore = () => {
    if (!loading && hasMore) {
      loadActivities();
    }
  };

  // Get activity icon
  const getActivityIcon = (type, action) => {
    const iconMap = {
      session: {
        created: '🎯',
        started: '▶️',
        ended: '⏹️',
        shared: '📤',
        edited: '✏️'
      },
      knowledge: {
        created: '📚',
        updated: '📝',
        shared: '🔗',
        deleted: '🗑️'
      },
      member: {
        joined: '👋',
        left: '👋',
        invited: '✉️',
        role_changed: '👑',
        removed: '❌'
      },
      team: {
        created: '🎉',
        updated: '⚙️',
        archived: '📦',
        restored: '🔄'
      },
      collaboration: {
        started: '🤝',
        joined: '➕',
        left: '➖',
        comment: '💬',
        edit: '✍️'
      }
    };

    return iconMap[type]?.[action] || '📋';
  };

  // Get activity color
  const getActivityColor = (type) => {
    const colorMap = {
      session: '#667eea',
      knowledge: '#43e97b',
      member: '#4facfe',
      team: '#f093fb',
      collaboration: '#fa709a'
    };

    return colorMap[type] || '#8e8e93';
  };

  // Format activity message
  const formatActivityMessage = (activity) => {
    const { type, action, title, user_name } = activity;
    
    const messageTemplates = {
      session: {
        created: `${user_name} created session "${title}"`,
        started: `${user_name} started session "${title}"`,
        ended: `${user_name} ended session "${title}"`,
        shared: `${user_name} shared session "${title}"`,
        edited: `${user_name} edited session "${title}"`
      },
      knowledge: {
        created: `${user_name} created knowledge entry "${title}"`,
        updated: `${user_name} updated knowledge entry "${title}"`,
        shared: `${user_name} shared knowledge entry "${title}"`,
        deleted: `${user_name} deleted knowledge entry "${title}"`
      },
      member: {
        joined: `${title} joined the team`,
        left: `${title} left the team`,
        invited: `${user_name} invited ${title} to the team`,
        role_changed: `${user_name} changed ${title}'s role`,
        removed: `${user_name} removed ${title} from the team`
      },
      team: {
        created: `${user_name} created the team`,
        updated: `${user_name} updated team settings`,
        archived: `${user_name} archived the team`,
        restored: `${user_name} restored the team`
      },
      collaboration: {
        started: `${user_name} started collaborating on "${title}"`,
        joined: `${user_name} joined collaboration on "${title}"`,
        left: `${user_name} left collaboration on "${title}"`,
        comment: `${user_name} commented on "${title}"`,
        edit: `${user_name} edited "${title}"`
      }
    };

    return messageTemplates[type]?.[action] || `${user_name} performed ${action} on ${title}`;
  };

  // Format time ago
  const formatTimeAgo = (timestamp) => {
    const now = Date.now();
    const activityTime = new Date(timestamp).getTime();
    const diff = now - activityTime;
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes === 1) return '1 minute ago';
    if (minutes < 60) return `${minutes} minutes ago`;
    if (hours === 1) return '1 hour ago';
    if (hours < 24) return `${hours} hours ago`;
    if (days === 1) return '1 day ago';
    if (days < 7) return `${days} days ago`;
    
    return new Date(activityTime).toLocaleDateString();
  };

  if (error) {
    return (
      <div className={`activity-feed error ${className}`}>
        <div className="error-message">
          <span className="error-icon">⚠️</span>
          <span>Failed to load activities: {error}</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`activity-feed ${className}`}>
      {feedActivities.length === 0 && !loading ? (
        <div className="empty-state">
          <div className="empty-icon">📋</div>
          <h3>No Activity Yet</h3>
          <p>Team activities will appear here as members collaborate and work together.</p>
        </div>
      ) : (
        <div className="activity-list">
          {feedActivities.map((activity, index) => {
            const icon = getActivityIcon(activity.type, activity.action);
            const color = getActivityColor(activity.type);
            const message = formatActivityMessage(activity);
            const timeAgo = formatTimeAgo(activity.created_at);

            return (
              <div key={`${activity.resource_id}-${index}`} className="activity-item">
                <div className="activity-timeline">
                  <div 
                    className="activity-dot"
                    style={{ backgroundColor: color }}
                  >
                    <span className="activity-icon">{icon}</span>
                  </div>
                  {index < feedActivities.length - 1 && (
                    <div className="timeline-line"></div>
                  )}
                </div>
                
                <div className="activity-content">
                  <div className="activity-message">
                    {message}
                  </div>
                  
                  <div className="activity-meta">
                    <span className="activity-time">{timeAgo}</span>
                    {activity.metadata && (
                      <div className="activity-metadata">
                        {activity.type === 'session' && activity.metadata.duration && (
                          <span className="metadata-item">
                            Duration: {Math.floor(activity.metadata.duration / 60000)}m
                          </span>
                        )}
                        {activity.type === 'member' && activity.metadata.role && (
                          <span className="metadata-item">
                            Role: {activity.metadata.role}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          
          {hasMore && (
            <div className="load-more-section">
              <button 
                className="load-more-button"
                onClick={handleLoadMore}
                disabled={loading}
              >
                {loading ? (
                  <>
                    <div className="loading-spinner"></div>
                    Loading...
                  </>
                ) : (
                  'Load More'
                )}
              </button>
            </div>
          )}
        </div>
      )}

      <style jsx>{`
        .activity-feed {
          width: 100%;
        }

        .error-message {
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 16px;
          background: rgba(239, 68, 68, 0.1);
          border: 1px solid rgba(239, 68, 68, 0.2);
          border-radius: 8px;
          color: #ef4444;
          font-size: 14px;
        }

        .empty-state {
          text-align: center;
          padding: 40px 20px;
        }

        .empty-icon {
          font-size: 48px;
          margin-bottom: 16px;
          opacity: 0.6;
        }

        .empty-state h3 {
          font-size: 18px;
          font-weight: 600;
          color: white;
          margin: 0 0 8px 0;
        }

        .empty-state p {
          color: rgba(255, 255, 255, 0.7);
          margin: 0;
          line-height: 1.5;
        }

        .activity-list {
          display: flex;
          flex-direction: column;
        }

        .activity-item {
          display: flex;
          gap: 16px;
          position: relative;
        }

        .activity-timeline {
          display: flex;
          flex-direction: column;
          align-items: center;
          flex-shrink: 0;
        }

        .activity-dot {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 2px solid rgba(255, 255, 255, 0.2);
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
          position: relative;
          z-index: 2;
        }

        .activity-icon {
          font-size: 14px;
          filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.3));
        }

        .timeline-line {
          width: 2px;
          height: 40px;
          background: linear-gradient(
            to bottom,
            rgba(255, 255, 255, 0.2),
            rgba(255, 255, 255, 0.05)
          );
          margin-top: 8px;
        }

        .activity-content {
          flex: 1;
          padding-bottom: 24px;
          min-width: 0;
        }

        .activity-message {
          color: white;
          font-size: 14px;
          line-height: 1.5;
          margin-bottom: 8px;
          word-wrap: break-word;
        }

        .activity-meta {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }

        .activity-time {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.6);
        }

        .activity-metadata {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .metadata-item {
          font-size: 11px;
          padding: 2px 6px;
          background: rgba(255, 255, 255, 0.1);
          border-radius: 4px;
          color: rgba(255, 255, 255, 0.8);
        }

        .load-more-section {
          display: flex;
          justify-content: center;
          padding: 20px;
        }

        .load-more-button {
          padding: 12px 24px;
          border: none;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.1);
          color: white;
          cursor: pointer;
          font-size: 14px;
          display: flex;
          align-items: center;
          gap: 8px;
          transition: all 0.2s ease;
        }

        .load-more-button:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.2);
          transform: translateY(-1px);
        }

        .load-more-button:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        .loading-spinner {
          width: 16px;
          height: 16px;
          border: 2px solid rgba(255, 255, 255, 0.2);
          border-top: 2px solid white;
          border-radius: 50%;
          animation: spin 1s linear infinite;
        }

        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }

        /* Activity type specific styles */
        .activity-item:nth-child(even) .activity-dot {
          animation: pulseGlow 3s infinite;
        }

        @keyframes pulseGlow {
          0%, 100% {
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.2);
          }
          50% {
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.3);
          }
        }

        /* Responsive Design */
        @media (max-width: 768px) {
          .activity-item {
            gap: 12px;
          }

          .activity-dot {
            width: 28px;
            height: 28px;
          }

          .activity-icon {
            font-size: 12px;
          }

          .activity-message {
            font-size: 13px;
          }

          .timeline-line {
            height: 32px;
          }
        }

        /* Accessibility */
        @media (prefers-reduced-motion: reduce) {
          .activity-dot {
            animation: none;
          }

          .load-more-button:hover:not(:disabled) {
            transform: none;
          }
        }

        /* Hover effects for better interactivity */
        .activity-item:hover .activity-dot {
          transform: scale(1.1);
          transition: transform 0.2s ease;
        }

        .activity-item:hover .activity-message {
          color: rgba(255, 255, 255, 0.9);
        }
      `}</style>
    </div>
  );
};

export default ActivityFeed;