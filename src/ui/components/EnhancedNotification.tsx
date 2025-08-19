import * as React from 'react';
import { createPortal } from 'react-dom';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../lib/utils';

const notificationVariants = cva(
  "relative flex items-start gap-3 p-4 rounded-lg shadow-lg backdrop-blur-lg transition-all duration-300 ease-out max-w-sm w-full",
  {
    variants: {
      variant: {
        default: "glass-bg glass-border",
        success: "glass-bg border border-green-400/30 bg-green-500/5",
        error: "glass-bg border border-red-400/30 bg-red-500/5",
        warning: "glass-bg border border-yellow-400/30 bg-yellow-500/5",
        info: "glass-bg border border-blue-400/30 bg-blue-500/5",
      },
      position: {
        'top-right': 'top-4 right-4',
        'top-left': 'top-4 left-4',
        'top-center': 'top-4 left-1/2 transform -translate-x-1/2',
        'bottom-right': 'bottom-4 right-4',
        'bottom-left': 'bottom-4 left-4',
        'bottom-center': 'bottom-4 left-1/2 transform -translate-x-1/2',
      },
    },
    defaultVariants: {
      variant: "default",
      position: "top-right",
    },
  }
);

export interface Notification {
  id: string;
  title: string;
  message?: string;
  variant?: 'default' | 'success' | 'error' | 'warning' | 'info';
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
  onClose?: () => void;
}

interface NotificationItemProps extends Notification {
  onRemove: (id: string) => void;
  index: number;
}

const NotificationItem: React.FC<NotificationItemProps> = ({
  id,
  title,
  message,
  variant = 'default',
  duration = 5000,
  action,
  onClose,
  onRemove,
  index,
}) => {
  const [isVisible, setIsVisible] = React.useState(false);
  const [isLeaving, setIsLeaving] = React.useState(false);
  const timeoutRef = React.useRef<NodeJS.Timeout>();

  React.useEffect(() => {
    // Animate in
    const timer = setTimeout(() => setIsVisible(true), 100 + index * 100);
    
    // Auto dismiss
    if (duration > 0) {
      timeoutRef.current = setTimeout(() => {
        handleClose();
      }, duration);
    }

    return () => {
      clearTimeout(timer);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, [duration, index]);

  const handleClose = () => {
    setIsLeaving(true);
    setTimeout(() => {
      onRemove(id);
      onClose?.();
    }, 300);
  };

  const pauseTimer = () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
  };

  const resumeTimer = () => {
    if (duration > 0) {
      timeoutRef.current = setTimeout(handleClose, duration);
    }
  };

  const getIcon = () => {
    switch (variant) {
      case 'success':
        return (
          <svg className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        );
      case 'error':
        return (
          <svg className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
      case 'warning':
        return (
          <svg className="w-5 h-5 text-yellow-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
        );
      case 'info':
        return (
          <svg className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        );
      default:
        return (
          <div className="w-5 h-5 rounded-full bg-white/20 flex-shrink-0 mt-0.5 flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-white/60" />
          </div>
        );
    }
  };

  return (
    <div
      className={cn(
        notificationVariants({ variant }),
        "fixed z-50 transform transition-all duration-300 ease-out",
        isVisible && !isLeaving ? "translate-x-0 opacity-100 scale-100" : "translate-x-full opacity-0 scale-95",
        isLeaving && "translate-x-full opacity-0 scale-95"
      )}
      style={{
        top: `${1 + index * 0.5}rem`,
        right: '1rem',
      }}
      onMouseEnter={pauseTimer}
      onMouseLeave={resumeTimer}
      role="alert"
      aria-live="polite"
    >
      {/* Progress bar for timed notifications */}
      {duration > 0 && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10 rounded-b-lg overflow-hidden">
          <div 
            className="h-full bg-white/30 transition-all ease-linear"
            style={{
              animation: `shrink ${duration}ms linear`,
              animationPlayState: isVisible ? 'running' : 'paused'
            }}
          />
        </div>
      )}

      {/* Icon */}
      {getIcon()}

      {/* Content */}
      <div className="flex-1 min-w-0">
        <div className="font-medium glass-text-primary text-sm leading-tight">
          {title}
        </div>
        {message && (
          <div className="mt-1 text-sm glass-text-muted leading-relaxed">
            {message}
          </div>
        )}
        
        {/* Action button */}
        {action && (
          <button
            onClick={action.onClick}
            className="mt-2 text-sm glass-text-primary hover:glass-text underline focus:outline-none focus:ring-2 focus:ring-white/20 rounded"
          >
            {action.label}
          </button>
        )}
      </div>

      {/* Close button */}
      <button
        onClick={handleClose}
        className="flex-shrink-0 p-1 rounded-full glass-text-muted hover:glass-text-primary hover:bg-white/10 transition-colors focus:outline-none focus:ring-2 focus:ring-white/20"
        aria-label="Close notification"
      >
        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
};

// Notification Manager Context
interface NotificationContextType {
  notifications: Notification[];
  addNotification: (notification: Omit<Notification, 'id'>) => void;
  removeNotification: (id: string) => void;
  clearAll: () => void;
}

const NotificationContext = React.createContext<NotificationContextType | null>(null);

export const useNotifications = () => {
  const context = React.useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
};

// Notification Provider
export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = React.useState<Notification[]>([]);

  const addNotification = React.useCallback((notification: Omit<Notification, 'id'>) => {
    const id = Math.random().toString(36).substr(2, 9);
    const newNotification: Notification = {
      id,
      ...notification,
    };
    
    setNotifications(prev => [newNotification, ...prev]);
    return id;
  }, []);

  const removeNotification = React.useCallback((id: string) => {
    setNotifications(prev => prev.filter(notification => notification.id !== id));
  }, []);

  const clearAll = React.useCallback(() => {
    setNotifications([]);
  }, []);

  const value = {
    notifications,
    addNotification,
    removeNotification,
    clearAll,
  };

  return (
    <NotificationContext.Provider value={value}>
      {children}
      <NotificationContainer notifications={notifications} onRemove={removeNotification} />
    </NotificationContext.Provider>
  );
};

// Notification Container
const NotificationContainer: React.FC<{
  notifications: Notification[];
  onRemove: (id: string) => void;
}> = ({ notifications, onRemove }) => {
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div className="fixed inset-0 pointer-events-none z-50">
      {notifications.map((notification, index) => (
        <div key={notification.id} className="pointer-events-auto">
          <NotificationItem
            {...notification}
            onRemove={onRemove}
            index={index}
          />
        </div>
      ))}
    </div>,
    document.body
  );
};

// Convenience hooks for different notification types
export const useToast = () => {
  const { addNotification } = useNotifications();

  return {
    success: (title: string, message?: string, options?: Partial<Notification>) =>
      addNotification({ title, message, variant: 'success', ...options }),
    
    error: (title: string, message?: string, options?: Partial<Notification>) =>
      addNotification({ title, message, variant: 'error', ...options }),
    
    warning: (title: string, message?: string, options?: Partial<Notification>) =>
      addNotification({ title, message, variant: 'warning', ...options }),
    
    info: (title: string, message?: string, options?: Partial<Notification>) =>
      addNotification({ title, message, variant: 'info', ...options }),
    
    default: (title: string, message?: string, options?: Partial<Notification>) =>
      addNotification({ title, message, variant: 'default', ...options }),
  };
};

// CSS for progress bar animation
const progressBarStyles = `
  @keyframes shrink {
    from { width: 100%; }
    to { width: 0%; }
  }
`;

// Inject styles
if (typeof document !== 'undefined') {
  const style = document.createElement('style');
  style.textContent = progressBarStyles;
  document.head.appendChild(style);
}

export { NotificationItem, notificationVariants };