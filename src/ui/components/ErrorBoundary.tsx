/**
 * Global Error Boundary Component
 * Catches JavaScript errors anywhere in the component tree and displays a fallback UI
 */

import React, { Component, ErrorInfo, ReactNode } from 'react';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  resetKeys?: Array<string | number>;
  resetOnPropsChange?: boolean;
  isolate?: boolean; // If true, allows sibling components to continue rendering
  showDetails?: boolean; // Show error details in development
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
  errorCount: number;
}

/**
 * Error Boundary with automatic recovery and retry capabilities
 */
export class ErrorBoundary extends Component<Props, State> {
  private resetTimeoutId: NodeJS.Timeout | null = null;
  private previousResetKeys: Array<string | number> = [];

  constructor(props: Props) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      errorInfo: null,
      errorCount: 0
    };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    // Update state so the next render will show the fallback UI
    return {
      hasError: true,
      error
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Log error to console in development
    if (process.env.NODE_ENV === 'development') {
      console.error('ErrorBoundary caught an error:', error, errorInfo);
    }

    // Update state with error details
    this.setState(prevState => ({
      errorInfo,
      errorCount: prevState.errorCount + 1
    }));

    // Call custom error handler if provided
    if (this.props.onError) {
      this.props.onError(error, errorInfo);
    }

    // Send error to logging service in production
    if (process.env.NODE_ENV === 'production') {
      this.logErrorToService(error, errorInfo);
    }

    // Auto-retry after 5 seconds for first 3 errors
    if (this.state.errorCount < 3) {
      this.scheduleReset(5000);
    }
  }

  componentDidUpdate(prevProps: Props) {
    const { resetKeys, resetOnPropsChange } = this.props;
    const { hasError } = this.state;

    // Reset on prop changes if enabled
    if (hasError && prevProps.children !== this.props.children && resetOnPropsChange) {
      this.resetErrorBoundary();
    }

    // Reset when resetKeys change
    if (hasError && resetKeys && this.previousResetKeys !== resetKeys) {
      if (resetKeys.some((key, idx) => key !== this.previousResetKeys[idx])) {
        this.resetErrorBoundary();
      }
    }
    this.previousResetKeys = resetKeys || [];
  }

  componentWillUnmount() {
    if (this.resetTimeoutId) {
      clearTimeout(this.resetTimeoutId);
    }
  }

  scheduleReset = (delay: number) => {
    if (this.resetTimeoutId) {
      clearTimeout(this.resetTimeoutId);
    }
    this.resetTimeoutId = setTimeout(() => {
      this.resetErrorBoundary();
    }, delay);
  };

  resetErrorBoundary = () => {
    if (this.resetTimeoutId) {
      clearTimeout(this.resetTimeoutId);
      this.resetTimeoutId = null;
    }
    this.setState({
      hasError: false,
      error: null,
      errorInfo: null
    });
  };

  logErrorToService = (error: Error, errorInfo: ErrorInfo) => {
    // In production, this would send to a service like Sentry
    const errorData = {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString(),
      userAgent: navigator.userAgent,
      url: window.location.href
    };

    // Send to IPC for main process logging
    if (window.electron?.ipcRenderer) {
      window.electron.ipcRenderer.send('log-error', errorData);
    }
  };

  render() {
    const { hasError, error, errorInfo, errorCount } = this.state;
    const { fallback, children, showDetails, isolate } = this.props;

    if (hasError && error) {
      // Custom fallback UI
      if (fallback) {
        return <>{fallback}</>;
      }

      // Default error UI
      return (
        <div className={`error-boundary ${isolate ? 'error-boundary--isolated' : 'error-boundary--full'}`}>
          <div className="error-boundary__content">
            <div className="error-boundary__icon">⚠️</div>
            <h2 className="error-boundary__title">Oops! Something went wrong</h2>
            <p className="error-boundary__message">
              We're sorry, but something unexpected happened. The error has been logged.
            </p>
            
            {/* Show retry button for first 3 errors */}
            {errorCount < 3 && (
              <button 
                className="error-boundary__retry-btn"
                onClick={this.resetErrorBoundary}
              >
                Try Again
              </button>
            )}

            {/* Auto-retry indicator */}
            {errorCount < 3 && (
              <p className="error-boundary__auto-retry">
                Retrying automatically in a few seconds...
              </p>
            )}

            {/* Show error details in development */}
            {showDetails && process.env.NODE_ENV === 'development' && (
              <details className="error-boundary__details">
                <summary>Error Details (Development Only)</summary>
                <pre className="error-boundary__stack">
                  <strong>Error:</strong> {error.message}
                  {'\n\n'}
                  <strong>Stack:</strong> {error.stack}
                  {'\n\n'}
                  <strong>Component Stack:</strong> {errorInfo?.componentStack}
                </pre>
              </details>
            )}
          </div>
        </div>
      );
    }

    return children;
  }
}

/**
 * Hook to reset error boundaries programmatically
 */
export function useErrorReset(): () => void {
  const [resetCount, setResetCount] = React.useState(0);
  
  return React.useCallback(() => {
    setResetCount(count => count + 1);
  }, []);
}

/**
 * Async Error Boundary for handling async errors
 */
export class AsyncErrorBoundary extends ErrorBoundary {
  componentDidMount() {
    // Catch unhandled promise rejections
    window.addEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  componentWillUnmount() {
    super.componentWillUnmount();
    window.removeEventListener('unhandledrejection', this.handleUnhandledRejection);
  }

  handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    const error = new Error(
      `Unhandled Promise Rejection: ${event.reason?.message || event.reason}`
    );
    
    this.setState({
      hasError: true,
      error,
      errorInfo: {
        componentStack: `Promise rejection at: ${event.promise}`
      } as ErrorInfo
    });

    // Prevent default browser handling
    event.preventDefault();
  };
}

// Export default styles
export const errorBoundaryStyles = `
  .error-boundary {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 200px;
    padding: 20px;
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    color: white;
    border-radius: 8px;
    margin: 20px;
  }

  .error-boundary--full {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    bottom: 0;
    margin: 0;
    border-radius: 0;
  }

  .error-boundary--isolated {
    position: relative;
  }

  .error-boundary__content {
    text-align: center;
    max-width: 500px;
  }

  .error-boundary__icon {
    font-size: 48px;
    margin-bottom: 16px;
  }

  .error-boundary__title {
    font-size: 24px;
    font-weight: 600;
    margin-bottom: 12px;
  }

  .error-boundary__message {
    font-size: 16px;
    opacity: 0.9;
    margin-bottom: 24px;
  }

  .error-boundary__retry-btn {
    background: white;
    color: #667eea;
    border: none;
    padding: 12px 24px;
    border-radius: 6px;
    font-size: 16px;
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.2s;
  }

  .error-boundary__retry-btn:hover {
    transform: scale(1.05);
  }

  .error-boundary__auto-retry {
    margin-top: 12px;
    font-size: 14px;
    opacity: 0.8;
  }

  .error-boundary__details {
    margin-top: 24px;
    text-align: left;
    background: rgba(0, 0, 0, 0.2);
    padding: 16px;
    border-radius: 6px;
  }

  .error-boundary__details summary {
    cursor: pointer;
    font-weight: 600;
    margin-bottom: 12px;
  }

  .error-boundary__stack {
    font-family: 'Courier New', monospace;
    font-size: 12px;
    white-space: pre-wrap;
    word-break: break-all;
    overflow-x: auto;
  }
`;

export default ErrorBoundary;