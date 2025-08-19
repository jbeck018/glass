/**
 * Team Stats Component
 * 
 * Displays team statistics in an attractive dashboard layout with glassmorphism design
 * and animated progress indicators.
 */

import React, { useState, useEffect } from 'react';

export const TeamStats = ({ stats = {}, teamId, className = '' }) => {
  const [animatedStats, setAnimatedStats] = useState({});
  const [isAnimating, setIsAnimating] = useState(false);

  // Default stats structure
  const defaultStats = {
    member_count: 0,
    session_count: 0,
    activeSessions: 0,
    totalSessions: 0,
    knowledge_count: 0,
    provider_count: 0,
    recent_sessions: 0,
    active_users: 0,
    storageUsed: 0,
    totalDuration: 0,
    collaborativeSessions: 0,
    sharedSessions: 0,
    ...stats
  };

  // Animate numbers when stats change
  useEffect(() => {
    setIsAnimating(true);
    
    const animateNumber = (start, end, duration = 1000) => {
      const startTime = Date.now();
      const difference = end - start;
      
      const timer = setInterval(() => {
        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);
        
        // Easing function
        const easedProgress = 1 - Math.pow(1 - progress, 3);
        const currentValue = Math.floor(start + (difference * easedProgress));
        
        setAnimatedStats(prev => ({
          ...prev,
          [Object.keys(defaultStats).find(key => defaultStats[key] === end)]: currentValue
        }));
        
        if (progress >= 1) {
          clearInterval(timer);
          setIsAnimating(false);
        }
      }, 16); // 60fps
      
      return timer;
    };

    // Animate each stat
    const timers = Object.entries(defaultStats).map(([key, value]) => {
      const previousValue = animatedStats[key] || 0;
      return animateNumber(previousValue, value, 1200);
    });

    return () => {
      timers.forEach(timer => clearInterval(timer));
    };
  }, [stats]);

  // Format numbers with appropriate units
  const formatNumber = (value, type = 'default') => {
    if (typeof value !== 'number') return '0';
    
    switch (type) {
      case 'storage':
        if (value < 1024) return `${value.toFixed(1)} MB`;
        if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} GB`;
        return `${(value / (1024 * 1024)).toFixed(1)} TB`;
      
      case 'duration':
        const hours = Math.floor(value / 60);
        const minutes = value % 60;
        if (hours > 0) return `${hours}h ${minutes}m`;
        return `${minutes}m`;
      
      case 'percentage':
        return `${Math.min(100, Math.max(0, value)).toFixed(1)}%`;
      
      default:
        if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
        if (value >= 1000) return `${(value / 1000).toFixed(1)}K`;
        return value.toString();
    }
  };

  // Calculate derived metrics
  const derivedStats = {
    averageSessionDuration: defaultStats.totalSessions > 0 
      ? Math.floor(defaultStats.totalDuration / defaultStats.totalSessions) 
      : 0,
    collaborationRate: defaultStats.totalSessions > 0 
      ? Math.floor((defaultStats.collaborativeSessions / defaultStats.totalSessions) * 100) 
      : 0,
    shareRate: defaultStats.totalSessions > 0 
      ? Math.floor((defaultStats.sharedSessions / defaultStats.totalSessions) * 100) 
      : 0,
    activeUserRate: defaultStats.member_count > 0 
      ? Math.floor((defaultStats.active_users / defaultStats.member_count) * 100) 
      : 0
  };

  // Stat card configuration
  const statCards = [
    {
      key: 'members',
      title: 'Team Members',
      value: animatedStats.member_count || defaultStats.member_count,
      icon: '👥',
      color: '#667eea',
      subtitle: `${derivedStats.activeUserRate}% active`,
      trend: defaultStats.active_users > defaultStats.member_count * 0.7 ? 'up' : 'stable'
    },
    {
      key: 'sessions',
      title: 'Total Sessions',
      value: animatedStats.totalSessions || defaultStats.totalSessions,
      icon: '🎯',
      color: '#764ba2',
      subtitle: `${defaultStats.recent_sessions} this week`,
      trend: defaultStats.recent_sessions > 0 ? 'up' : 'stable'
    },
    {
      key: 'active',
      title: 'Active Sessions',
      value: animatedStats.activeSessions || defaultStats.activeSessions,
      icon: '⚡',
      color: '#f093fb',
      subtitle: 'Currently running',
      trend: defaultStats.activeSessions > 0 ? 'up' : 'stable',
      pulse: defaultStats.activeSessions > 0
    },
    {
      key: 'collaboration',
      title: 'Collaboration Rate',
      value: `${derivedStats.collaborationRate}%`,
      icon: '🤝',
      color: '#4facfe',
      subtitle: 'Sessions with multiple users',
      trend: derivedStats.collaborationRate > 50 ? 'up' : 'stable'
    },
    {
      key: 'knowledge',
      title: 'Knowledge Entries',
      value: animatedStats.knowledge_count || defaultStats.knowledge_count,
      icon: '📚',
      color: '#43e97b',
      subtitle: 'Shared knowledge base',
      trend: defaultStats.knowledge_count > 10 ? 'up' : 'stable'
    },
    {
      key: 'storage',
      title: 'Storage Used',
      value: formatNumber(defaultStats.storageUsed, 'storage'),
      icon: '💾',
      color: '#fa709a',
      subtitle: 'Team data storage',
      trend: 'stable'
    },
    {
      key: 'duration',
      title: 'Avg. Session Time',
      value: formatNumber(derivedStats.averageSessionDuration, 'duration'),
      icon: '⏱️',
      color: '#fee140',
      subtitle: 'Average duration',
      trend: derivedStats.averageSessionDuration > 30 ? 'up' : 'stable'
    },
    {
      key: 'sharing',
      title: 'Share Rate',
      value: `${derivedStats.shareRate}%`,
      icon: '📤',
      color: '#a8edea',
      subtitle: 'Sessions shared',
      trend: derivedStats.shareRate > 25 ? 'up' : 'stable'
    }
  ];

  return (
    <div className={`team-stats ${className}`}>
      <div className="stats-grid">
        {statCards.map((stat) => (
          <div 
            key={stat.key} 
            className={`stat-card glassmorphism-card ${stat.pulse ? 'pulse' : ''}`}
          >
            <div className="stat-header">
              <div className="stat-icon" style={{ color: stat.color }}>
                {stat.icon}
              </div>
              <div className={`stat-trend trend-${stat.trend}`}>
                {stat.trend === 'up' ? '↗️' : '➡️'}
              </div>
            </div>
            
            <div className="stat-content">
              <div className="stat-value" style={{ color: stat.color }}>
                {stat.value}
                {isAnimating && (
                  <span className="value-shimmer"></span>
                )}
              </div>
              <div className="stat-title">{stat.title}</div>
              <div className="stat-subtitle">{stat.subtitle}</div>
            </div>
            
            <div className="stat-background">
              <div 
                className="stat-gradient" 
                style={{ 
                  background: `linear-gradient(135deg, ${stat.color}20 0%, ${stat.color}05 100%)` 
                }}
              ></div>
            </div>
          </div>
        ))}
      </div>

      {/* Summary Section */}
      <div className="stats-summary glassmorphism-card">
        <h3>Team Performance Summary</h3>
        <div className="summary-metrics">
          <div className="summary-metric">
            <div className="metric-label">Team Activity</div>
            <div className="metric-bar">
              <div 
                className="metric-fill" 
                style={{ 
                  width: `${Math.min(100, derivedStats.activeUserRate)}%`,
                  background: 'linear-gradient(90deg, #667eea 0%, #764ba2 100%)'
                }}
              ></div>
            </div>
            <div className="metric-value">{derivedStats.activeUserRate}%</div>
          </div>
          
          <div className="summary-metric">
            <div className="metric-label">Collaboration</div>
            <div className="metric-bar">
              <div 
                className="metric-fill" 
                style={{ 
                  width: `${Math.min(100, derivedStats.collaborationRate)}%`,
                  background: 'linear-gradient(90deg, #4facfe 0%, #00f2fe 100%)'
                }}
              ></div>
            </div>
            <div className="metric-value">{derivedStats.collaborationRate}%</div>
          </div>
          
          <div className="summary-metric">
            <div className="metric-label">Content Sharing</div>
            <div className="metric-bar">
              <div 
                className="metric-fill" 
                style={{ 
                  width: `${Math.min(100, derivedStats.shareRate)}%`,
                  background: 'linear-gradient(90deg, #43e97b 0%, #38f9d7 100%)'
                }}
              ></div>
            </div>
            <div className="metric-value">{derivedStats.shareRate}%</div>
          </div>
        </div>
      </div>

      <style jsx>{`
        .team-stats {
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

        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 20px;
          margin-bottom: 24px;
        }

        .stat-card {
          padding: 20px;
          position: relative;
          overflow: hidden;
          transition: all 0.3s ease;
          cursor: pointer;
        }

        .stat-card:hover {
          transform: translateY(-4px);
          box-shadow: 
            0 12px 40px 0 rgba(31, 38, 135, 0.5),
            inset 0 1px 0 rgba(255, 255, 255, 0.1);
        }

        .stat-card.pulse {
          animation: cardPulse 2s infinite;
        }

        @keyframes cardPulse {
          0%, 100% {
            transform: scale(1);
          }
          50% {
            transform: scale(1.02);
          }
        }

        .stat-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 16px;
        }

        .stat-icon {
          font-size: 24px;
          filter: drop-shadow(0 2px 4px rgba(0, 0, 0, 0.2));
        }

        .stat-trend {
          font-size: 14px;
          opacity: 0.8;
        }

        .trend-up {
          color: #10b981;
        }

        .trend-stable {
          color: #6b7280;
        }

        .stat-content {
          position: relative;
          z-index: 2;
        }

        .stat-value {
          font-size: 28px;
          font-weight: 700;
          margin-bottom: 4px;
          position: relative;
          text-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        }

        .value-shimmer {
          position: absolute;
          top: 0;
          left: -100%;
          width: 100%;
          height: 100%;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.4),
            transparent
          );
          animation: shimmer 1.5s ease-in-out;
        }

        @keyframes shimmer {
          0% {
            left: -100%;
          }
          100% {
            left: 100%;
          }
        }

        .stat-title {
          font-size: 14px;
          font-weight: 600;
          color: white;
          margin-bottom: 4px;
        }

        .stat-subtitle {
          font-size: 12px;
          color: rgba(255, 255, 255, 0.7);
        }

        .stat-background {
          position: absolute;
          inset: 0;
          z-index: 1;
        }

        .stat-gradient {
          width: 100%;
          height: 100%;
          border-radius: 16px;
        }

        .stats-summary {
          padding: 24px;
        }

        .stats-summary h3 {
          font-size: 18px;
          font-weight: 600;
          color: white;
          margin: 0 0 20px 0;
        }

        .summary-metrics {
          display: flex;
          flex-direction: column;
          gap: 16px;
        }

        .summary-metric {
          display: grid;
          grid-template-columns: 120px 1fr 60px;
          align-items: center;
          gap: 16px;
        }

        .metric-label {
          font-size: 14px;
          color: rgba(255, 255, 255, 0.8);
          font-weight: 500;
        }

        .metric-bar {
          height: 8px;
          background: rgba(255, 255, 255, 0.1);
          border-radius: 4px;
          overflow: hidden;
        }

        .metric-fill {
          height: 100%;
          border-radius: 4px;
          transition: width 1s ease-out;
          position: relative;
        }

        .metric-fill::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(
            90deg,
            transparent,
            rgba(255, 255, 255, 0.3),
            transparent
          );
          animation: barShimmer 2s infinite;
        }

        @keyframes barShimmer {
          0% {
            transform: translateX(-100%);
          }
          100% {
            transform: translateX(100%);
          }
        }

        .metric-value {
          font-size: 14px;
          font-weight: 600;
          color: white;
          text-align: right;
        }

        /* Responsive Design */
        @media (max-width: 1024px) {
          .stats-grid {
            grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
            gap: 16px;
          }
        }

        @media (max-width: 768px) {
          .stats-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
          }

          .stat-card {
            padding: 16px;
          }

          .stat-value {
            font-size: 24px;
          }

          .summary-metric {
            grid-template-columns: 1fr;
            gap: 8px;
          }

          .metric-value {
            text-align: left;
          }
        }

        @media (max-width: 480px) {
          .stats-grid {
            grid-template-columns: 1fr;
          }

          .stat-value {
            font-size: 20px;
          }
        }

        /* Accessibility */
        @media (prefers-reduced-motion: reduce) {
          .stat-card.pulse,
          .value-shimmer,
          .metric-fill::after {
            animation: none;
          }

          .stat-card:hover {
            transform: none;
          }

          .metric-fill {
            transition: none;
          }
        }
      `}</style>
    </div>
  );
};

export default TeamStats;