/**
 * Sync Status Indicator Component for MindStream Glass
 * 
 * Displays real-time sync status with connection health, pending changes,
 * and error notifications in a compact, informative UI component.
 */

import React, { useState, useEffect, useCallback } from 'react';
import type {
  UISyncStatus,
  SyncStatus,
  SyncError,
  SyncMetrics,
  SyncNotification
} from '../types';

// Icons (would typically import from a UI library)
const SyncIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M23 4l-7 7H12l-4 4H4v-4L0 7l4-4h4l4-4z"/>
  </svg>
);

const CheckIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M20 6L9 17l-5-5"/>
  </svg>
);

const ErrorIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <circle cx="12" cy="12" r="10"/>
    <line x1="15" y1="9" x2="9" y2="15"/>
    <line x1="9" y1="9" x2="15" y2="15"/>
  </svg>
);

const WifiIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <path d="M5 12.55a11 11 0 0 1 14.08 0"/>
    <path d="M1.42 9a16 16 0 0 1 21.16 0"/>
    <path d="M8.53 16.11a6 6 0 0 1 6.95 0"/>
    <line x1="12" y1="20" x2="12.01" y2="20"/>
  </svg>
);

const WifiOffIcon = ({ className }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor">
    <line x1="2" y1="2" x2="22" y2="22"/>
    <path d="M8.5 16.5a5 5 0 0 1 7 0"/>
    <path d="M2 8.5a16 16 0 0 1 5.5-3"/>
    <path d="M10.5 5.5a16 16 0 0 1 11 3"/>
    <line x1="12" y1="20" x2="12.01" y2="20"/>
  </svg>
);

/**
 * Props for SyncStatusIndicator component
 */
interface SyncStatusIndicatorProps {
  status: UISyncStatus;
  onRetrySync?: () => void;
  onShowDetails?: () => void;
  onDismissError?: (errorId: string) => void;
  className?: string;
  compact?: boolean;
  showMetrics?: boolean;
}

/**
 * Main sync status indicator component
 */
export const SyncStatusIndicator: React.FC<SyncStatusIndicatorProps> = ({
  status,
  onRetrySync,
  onShowDetails,
  onDismissError,
  className = '',
  compact = false,
  showMetrics = false
}) => {
  const [showTooltip, setShowTooltip] = useState(false);
  const [notifications, setNotifications] = useState<SyncNotification[]>([]);

  // Auto-dismiss notifications
  useEffect(() => {
    const timer = setTimeout(() => {
      setNotifications(prev => 
        prev.filter(n => !n.auto_dismiss || Date.now() - n.timestamp < (n.dismiss_timeout || 5000))
      );
    }, 1000);

    return () => clearTimeout(timer);
  }, [notifications]);

  // Create notifications from errors
  useEffect(() => {
    if (status.errors.length > 0) {
      const newNotifications = status.errors.map(error => ({
        id: error.id,
        type: 'error' as const,
        title: 'Sync Error',
        message: error.message,
        timestamp: error.timestamp,
        auto_dismiss: false,
        actions: [
          {
            label: 'Retry',
            action: () => onRetrySync?.()
          },
          {
            label: 'Dismiss',
            action: () => onDismissError?.(error.id)
          }
        ]
      }));
      
      setNotifications(prev => [...prev, ...newNotifications]);
    }
  }, [status.errors, onRetrySync, onDismissError]);

  const getStatusColor = useCallback((syncStatus: SyncStatus): string => {
    switch (syncStatus) {
      case 'connected': return 'text-green-500 bg-green-100';
      case 'syncing': return 'text-blue-500 bg-blue-100';
      case 'reconnecting': return 'text-yellow-500 bg-yellow-100';
      case 'error': return 'text-red-500 bg-red-100';
      case 'disconnected': return 'text-gray-500 bg-gray-100';
      case 'paused': return 'text-orange-500 bg-orange-100';
      default: return 'text-gray-500 bg-gray-100';
    }
  }, []);

  const getStatusIcon = useCallback((syncStatus: SyncStatus) => {
    const iconClass = "w-4 h-4";
    
    switch (syncStatus) {
      case 'connected':
        return <CheckIcon className={iconClass} />;
      case 'syncing':
        return <SyncIcon className={`${iconClass} animate-spin`} />;
      case 'reconnecting':
        return <SyncIcon className={`${iconClass} animate-pulse`} />;
      case 'error':
        return <ErrorIcon className={iconClass} />;
      case 'disconnected':
        return <WifiOffIcon className={iconClass} />;
      default:
        return <WifiIcon className={iconClass} />;
    }
  }, []);

  const getStatusText = useCallback((syncStatus: SyncStatus): string => {
    switch (syncStatus) {
      case 'connected': return 'Connected';
      case 'syncing': return 'Syncing...';
      case 'reconnecting': return 'Reconnecting...';
      case 'error': return 'Sync Error';
      case 'disconnected': return 'Offline';
      case 'paused': return 'Paused';
      default: return 'Unknown';
    }
  }, []);

  const formatTimeAgo = useCallback((timestamp: number): string => {
    const diff = Date.now() - timestamp;
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) return `${days}d ago`;
    if (hours > 0) return `${hours}h ago`;
    if (minutes > 0) return `${minutes}m ago`;
    return 'Just now';
  }, []);

  const formatBytes = useCallback((bytes: number): string => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }, []);

  if (compact) {
    return (
      <div 
        className={`relative inline-flex items-center ${className}`}
        onMouseEnter={() => setShowTooltip(true)}
        onMouseLeave={() => setShowTooltip(false)}
      >
        <div className={`flex items-center space-x-1 px-2 py-1 rounded-md text-xs font-medium ${getStatusColor(status.overall_status)}`}>
          {getStatusIcon(status.overall_status)}
          {status.pending_changes > 0 && (
            <span className="ml-1 px-1 bg-white rounded text-xs">
              {status.pending_changes}
            </span>
          )}
        </div>

        {/* Tooltip */}
        {showTooltip && (
          <div className="absolute bottom-full mb-2 left-1/2 transform -translate-x-1/2 bg-black text-white text-xs rounded py-1 px-2 whitespace-nowrap z-50">
            {getStatusText(status.overall_status)}
            {status.last_sync > 0 && (
              <div className="text-gray-300">
                Last sync: {formatTimeAgo(status.last_sync)}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`bg-white border border-gray-200 rounded-lg shadow-sm ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-100">
        <div className="flex items-center space-x-3">
          <div className={`p-2 rounded-full ${getStatusColor(status.overall_status)}`}>
            {getStatusIcon(status.overall_status)}
          </div>
          <div>
            <h3 className="text-sm font-medium text-gray-900">
              {getStatusText(status.overall_status)}
            </h3>
            <p className="text-xs text-gray-500">
              {status.connection_type === 'supabase' && 'Supabase Realtime'}
              {status.connection_type === 'websocket' && 'WebSocket'}
              {status.connection_type === 'polling' && 'Polling'}
              {status.connection_type === 'offline' && 'Offline Mode'}
            </p>
          </div>
        </div>
        
        {onShowDetails && (
          <button
            onClick={onShowDetails}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <circle cx="12" cy="12" r="1"/>
              <circle cx="19" cy="12" r="1"/>
              <circle cx="5" cy="12" r="1"/>
            </svg>
          </button>
        )}
      </div>

      {/* Status Details */}
      <div className="p-4 space-y-3">
        {/* Last Sync */}
        {status.last_sync > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Last sync:</span>
            <span className="text-gray-900">{formatTimeAgo(status.last_sync)}</span>
          </div>
        )}

        {/* Pending Changes */}
        {status.pending_changes > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-gray-500">Pending changes:</span>
            <span className="text-gray-900 font-medium">{status.pending_changes}</span>
          </div>
        )}

        {/* Sync Progress */}
        {status.sync_progress && (
          <div className="space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Syncing {status.sync_progress.table}:</span>
              <span className="text-gray-900">
                {status.sync_progress.current} / {status.sync_progress.total}
              </span>
            </div>
            <div className="w-full bg-gray-200 rounded-full h-2">
              <div 
                className="bg-blue-500 h-2 rounded-full transition-all duration-300"
                style={{ 
                  width: `${(status.sync_progress.current / status.sync_progress.total) * 100}%` 
                }}
              />
            </div>
          </div>
        )}

        {/* Metrics */}
        {showMetrics && (
          <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-100">
            <div className="text-center">
              <div className="text-lg font-semibold text-gray-900">
                {Math.round(status.metrics.latency_ms || 0)}ms
              </div>
              <div className="text-xs text-gray-500">Latency</div>
            </div>
            <div className="text-center">
              <div className="text-lg font-semibold text-gray-900">
                {(status.metrics.events_per_second || 0).toFixed(1)}
              </div>
              <div className="text-xs text-gray-500">Events/sec</div>
            </div>
            <div className="text-center">
              <div className="text-lg font-semibold text-gray-900">
                {formatBytes(status.metrics.bytes_per_second || 0)}/s
              </div>
              <div className="text-xs text-gray-500">Throughput</div>
            </div>
            <div className="text-center">
              <div className="text-lg font-semibold text-gray-900">
                {Math.round((status.metrics.uptime_seconds || 0) / 60)}m
              </div>
              <div className="text-xs text-gray-500">Uptime</div>
            </div>
          </div>
        )}

        {/* Error Summary */}
        {status.errors.length > 0 && (
          <div className="pt-2 border-t border-gray-100">
            <div className="flex items-center space-x-2 text-sm text-red-600">
              <ErrorIcon className="w-4 h-4" />
              <span>{status.errors.length} sync error(s)</span>
            </div>
          </div>
        )}

        {/* Actions */}
        {(status.overall_status === 'error' || status.overall_status === 'disconnected') && onRetrySync && (
          <button
            onClick={onRetrySync}
            className="w-full mt-3 px-3 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-md transition-colors"
          >
            Retry Sync
          </button>
        )}
      </div>

      {/* Notifications */}
      {notifications.length > 0 && (
        <div className="absolute top-full mt-2 right-0 w-80 z-50">
          {notifications.map(notification => (
            <SyncNotificationCard
              key={notification.id}
              notification={notification}
              onDismiss={() => setNotifications(prev => prev.filter(n => n.id !== notification.id))}
            />
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Individual notification card component
 */
interface SyncNotificationCardProps {
  notification: SyncNotification;
  onDismiss: () => void;
}

const SyncNotificationCard: React.FC<SyncNotificationCardProps> = ({
  notification,
  onDismiss
}) => {
  const getNotificationStyles = (type: string) => {
    switch (type) {
      case 'error': return 'bg-red-50 border-red-200 text-red-800';
      case 'warning': return 'bg-yellow-50 border-yellow-200 text-yellow-800';
      case 'success': return 'bg-green-50 border-green-200 text-green-800';
      default: return 'bg-blue-50 border-blue-200 text-blue-800';
    }
  };

  return (
    <div className={`mb-2 p-4 border rounded-lg shadow-sm ${getNotificationStyles(notification.type)}`}>
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <h4 className="text-sm font-medium">{notification.title}</h4>
          <p className="text-sm mt-1 opacity-90">{notification.message}</p>
          
          {notification.actions && notification.actions.length > 0 && (
            <div className="flex space-x-2 mt-3">
              {notification.actions.map((action, index) => (
                <button
                  key={index}
                  onClick={action.action}
                  className="text-xs px-2 py-1 bg-white bg-opacity-20 hover:bg-opacity-30 rounded transition-colors"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
        
        <button
          onClick={onDismiss}
          className="ml-2 text-current opacity-50 hover:opacity-75 transition-opacity"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <line x1="18" y1="6" x2="6" y2="18"/>
            <line x1="6" y1="6" x2="18" y2="18"/>
          </svg>
        </button>
      </div>
    </div>
  );
};

export default SyncStatusIndicator;