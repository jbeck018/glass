/**
 * Online Indicator Component
 * 
 * Shows real-time online status for team members with beautiful animations
 * and presence information using the team WebSocket service.
 */

import React, { useState, useEffect, useCallback } from 'react';
import teamWebSocketService from '../services/teamWebSocketService';

export const OnlineIndicator = ({ 
  userId, 
  teamId, 
  size = 'medium',
  showCount = false,
  showTooltip = true,
  className = '' 
}) => {
  const [presence, setPresence] = useState(null);
  const [onlineCount, setOnlineCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);

  // Update presence data
  const updatePresence = useCallback(() => {
    if (userId) {
      // Get individual user presence
      const userPresence = teamWebSocketService.getUserPresence(userId);
      setPresence(userPresence);
    }

    if (teamId && showCount) {
      // Get team presence count
      const teamPresence = teamWebSocketService.getTeamPresence(teamId);
      const onlineMembers = teamPresence.filter(p => p.status === 'online').length;
      setOnlineCount(onlineMembers);
    }

    // Check if WebSocket service is connected
    if (userId) {
      setIsConnected(teamWebSocketService.isUserConnected(userId));
    }
  }, [userId, teamId, showCount]);

  // Set up presence monitoring
  useEffect(() => {
    updatePresence();

    // Listen for presence changes
    const handlePresenceChange = (presenceData) => {
      if (userId && presenceData.user_id === userId) {
        setPresence(presenceData);
      }
      
      if (teamId && presenceData.team_id === teamId && showCount) {
        updatePresence();
      }
    };

    teamWebSocketService.on('presence_changed', handlePresenceChange);

    // Update presence periodically
    const interval = setInterval(updatePresence, 30000); // Every 30 seconds

    return () => {
      teamWebSocketService.off('presence_changed', handlePresenceChange);
      clearInterval(interval);
    };
  }, [userId, teamId, showCount, updatePresence]);

  // Get status details
  const getStatusInfo = () => {
    if (!presence) {
      return {
        status: 'offline',
        color: '#64748b',
        text: 'Offline',
        pulse: false
      };
    }

    switch (presence.status) {
      case 'online':
        return {
          status: 'online',
          color: '#10b981',
          text: 'Online',
          pulse: true
        };
      case 'away':
        return {
          status: 'away',
          color: '#f59e0b',
          text: 'Away',
          pulse: false
        };
      case 'busy':
        return {
          status: 'busy',
          color: '#ef4444',
          text: 'Busy',
          pulse: false
        };
      default:
        return {
          status: 'offline',
          color: '#64748b',
          text: 'Offline',
          pulse: false
        };
    }
  };

  // Get size styles
  const getSizeStyles = () => {
    switch (size) {
      case 'small':
        return {
          width: '8px',
          height: '8px',
          fontSize: '10px'
        };
      case 'large':
        return {
          width: '16px',
          height: '16px',
          fontSize: '14px'
        };
      default: // medium
        return {
          width: '12px',
          height: '12px',
          fontSize: '12px'
        };
    }
  };

  const statusInfo = getStatusInfo();
  const sizeStyles = getSizeStyles();

  // Format last seen time
  const formatLastSeen = () => {
    if (!presence?.last_seen) return 'Never';
    
    const now = Date.now();
    const lastSeen = new Date(presence.last_seen).getTime();
    const diff = now - lastSeen;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    if (days < 7) return `${days}d ago`;
    return new Date(lastSeen).toLocaleDateString();
  };

  return (
    <div className={`online-indicator ${className}`}>
      {showCount ? (
        // Team online count display
        <div className="online-count-display">
          <div className="count-indicator">
            <div 
              className={`status-dot ${statusInfo.pulse ? 'pulse' : ''}`}
              style={{ backgroundColor: statusInfo.color, ...sizeStyles }}
            />
            <span className="count-text">{onlineCount} online</span>
          </div>
        </div>
      ) : (
        // Individual user status
        <div className="user-status-display">
          <div 
            className={`status-dot ${statusInfo.pulse ? 'pulse' : ''}`}
            style={{ backgroundColor: statusInfo.color, ...sizeStyles }}
            title={showTooltip ? `${statusInfo.text} • Last seen ${formatLastSeen()}` : undefined}
          />
          
          {showTooltip && (
            <div className="status-tooltip">
              <div className="tooltip-content">
                <div className="status-info">
                  <span className="status-text">{statusInfo.text}</span>
                  <span className="last-seen">Last seen {formatLastSeen()}</span>
                </div>
                {presence?.activity && (
                  <div className="activity-info">
                    <span className="activity-text">{presence.activity}</span>
                  </div>
                )}
                {!isConnected && statusInfo.status === 'online' && (
                  <div className="connection-warning">
                    <span>⚠️ Connection issues</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      <style jsx>{`
        .online-indicator {
          position: relative;
          display: inline-flex;
          align-items: center;
        }

        .online-count-display {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .count-indicator {
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 4px 8px;
          background: rgba(255, 255, 255, 0.1);
          border-radius: 12px;
          backdrop-filter: blur(10px);
          -webkit-backdrop-filter: blur(10px);
          border: 1px solid rgba(255, 255, 255, 0.1);
        }

        .count-text {
          font-size: ${sizeStyles.fontSize};
          color: rgba(255, 255, 255, 0.9);
          font-weight: 500;
        }

        .user-status-display {
          position: relative;
        }

        .status-dot {
          border-radius: 50%;
          position: relative;
          border: 2px solid rgba(255, 255, 255, 0.8);
          box-shadow: 0 2px 4px rgba(0, 0, 0, 0.2);
          transition: all 0.2s ease;
        }

        .status-dot.pulse {
          animation: pulse 2s infinite;
        }

        .status-dot.pulse::after {
          content: '';
          position: absolute;
          inset: -4px;
          border-radius: 50%;
          background: currentColor;
          opacity: 0.3;
          animation: pulse-ring 2s infinite;
        }

        @keyframes pulse {
          0%, 100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.1);
          }
        }

        @keyframes pulse-ring {
          0% {
            transform: scale(1);
            opacity: 0.3;
          }
          100% {
            transform: scale(2);
            opacity: 0;
          }
        }

        .status-tooltip {
          position: absolute;
          bottom: calc(100% + 8px);
          left: 50%;
          transform: translateX(-50%);
          opacity: 0;
          visibility: hidden;
          transition: all 0.2s ease;
          z-index: 1000;
          pointer-events: none;
        }

        .user-status-display:hover .status-tooltip {
          opacity: 1;
          visibility: visible;
          transform: translateX(-50%) translateY(-4px);
        }

        .tooltip-content {
          background: rgba(0, 0, 0, 0.9);
          backdrop-filter: blur(20px);
          -webkit-backdrop-filter: blur(20px);
          border: 1px solid rgba(255, 255, 255, 0.1);
          border-radius: 8px;
          padding: 8px 12px;
          white-space: nowrap;
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.3);
        }

        .tooltip-content::after {
          content: '';
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          border: 4px solid transparent;
          border-top-color: rgba(0, 0, 0, 0.9);
        }

        .status-info {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }

        .status-text {
          font-size: 12px;
          font-weight: 600;
          color: white;
        }

        .last-seen {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.7);
        }

        .activity-info {
          margin-top: 4px;
          padding-top: 4px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }

        .activity-text {
          font-size: 10px;
          color: rgba(255, 255, 255, 0.8);
          font-style: italic;
        }

        .connection-warning {
          margin-top: 4px;
          padding-top: 4px;
          border-top: 1px solid rgba(255, 255, 255, 0.1);
        }

        .connection-warning span {
          font-size: 10px;
          color: #f59e0b;
        }

        /* Status-specific styles */
        .status-dot[style*="#10b981"] {
          /* Online - green */
          box-shadow: 0 0 8px rgba(16, 185, 129, 0.4);
        }

        .status-dot[style*="#f59e0b"] {
          /* Away - amber */
          box-shadow: 0 0 8px rgba(245, 158, 11, 0.4);
        }

        .status-dot[style*="#ef4444"] {
          /* Busy - red */
          box-shadow: 0 0 8px rgba(239, 68, 68, 0.4);
        }

        .status-dot[style*="#64748b"] {
          /* Offline - gray */
          box-shadow: none;
          opacity: 0.6;
        }

        /* Responsive adjustments */
        @media (max-width: 768px) {
          .status-tooltip {
            bottom: auto;
            top: calc(100% + 8px);
            transform: translateX(-50%);
          }

          .user-status-display:hover .status-tooltip {
            transform: translateX(-50%) translateY(4px);
          }

          .tooltip-content::after {
            top: -4px;
            border-top-color: transparent;
            border-bottom-color: rgba(0, 0, 0, 0.9);
          }
        }

        /* Accessibility */
        @media (prefers-reduced-motion: reduce) {
          .status-dot.pulse,
          .status-dot.pulse::after {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
};

export default OnlineIndicator;