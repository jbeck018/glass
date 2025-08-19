import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from 'react-error-boundary';
import './styles/globals.css';

// Lazy load components to reduce initial bundle size
const MindStreamApp = lazy(() => import('./App').then(module => ({ default: module.MindStreamApp })));
const ReactQueryDevtools = lazy(() => 
  import('@tanstack/react-query-devtools').then(module => ({ default: module.ReactQueryDevtools }))
);

// Create a query client with optimized settings for Electron
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Disable background refetching for Electron environment
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      // Longer stale time for local IPC calls
      staleTime: 5 * 60 * 1000, // 5 minutes
      // Shorter cache time to keep memory usage reasonable
      gcTime: 10 * 60 * 1000, // 10 minutes (formerly cacheTime)
      // Retry failed requests with exponential backoff
      retry: (failureCount, error) => {
        // Don't retry permission errors or other client errors
        if (error instanceof Error && error.message.includes('permission')) {
          return false;
        }
        return failureCount < 3;
      },
      retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
    },
    mutations: {
      // Retry mutations once on failure
      retry: 1,
      retryDelay: 1000,
    },
  },
});

// Error boundary fallback component
function ErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  return (
    <div className="flex items-center justify-center h-screen w-screen bg-black">
      <div className="text-center p-8 glass-panel max-w-md">
        <h2 className="text-xl font-semibold glass-text mb-4">Something went wrong</h2>
        <p className="glass-text-muted mb-4">
          {error.message || 'An unexpected error occurred'}
        </p>
        <div className="space-y-2">
          <button
            onClick={resetErrorBoundary}
            className="glass-button w-full"
          >
            Try again
          </button>
          <button
            onClick={() => window.location.reload()}
            className="glass-button w-full bg-white/10"
          >
            Reload app
          </button>
        </div>
        {process.env.NODE_ENV === 'development' && (
          <details className="mt-4 text-left">
            <summary className="cursor-pointer glass-text-muted text-sm">
              Error details
            </summary>
            <pre className="mt-2 text-xs glass-text-muted overflow-auto max-h-32">
              {error.stack}
            </pre>
          </details>
        )}
      </div>
    </div>
  );
}

// Loading component for Suspense fallbacks
function LoadingSpinner() {
  return (
    <div className="flex items-center justify-center h-screen w-screen bg-black">
      <div className="glass-panel p-6">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-white/50 mx-auto mb-4"></div>
        <p className="glass-text text-sm">Loading...</p>
      </div>
    </div>
  );
}

// App providers wrapper
function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <ErrorBoundary
      FallbackComponent={ErrorFallback}
      onError={(error, errorInfo) => {
        console.error('[React Error Boundary]', error, errorInfo);
        // You could send error reports to a service here
      }}
    >
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={<LoadingSpinner />}>
          {children}
          {process.env.NODE_ENV === 'development' && (
            <Suspense fallback={null}>
              <ReactQueryDevtools initialIsOpen={false} />
            </Suspense>
          )}
        </Suspense>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

// Initialize the app
function initializeApp() {
  const container = document.getElementById('root');
  if (!container) {
    throw new Error('Root container not found');
  }

  const root = createRoot(container);
  
  root.render(
    <React.StrictMode>
      <AppProviders>
        <MindStreamApp />
      </AppProviders>
    </React.StrictMode>
  );

  // Log initialization in development
  if (process.env.NODE_ENV === 'development') {
    console.log('[MindStream] React app initialized');
    console.log('[MindStream] Query client:', queryClient);
    console.log('[MindStream] Platform:', window.electronAPI?.platform);
  }

  // Expose query client for debugging
  if (process.env.NODE_ENV === 'development') {
    (window as any).queryClient = queryClient;
  }
}

// Wait for DOM to be ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeApp);
} else {
  initializeApp();
}

// Handle hot module replacement in development
if (process.env.NODE_ENV === 'development' && module.hot) {
  module.hot.accept('./App', () => {
    console.log('[HMR] Reloading app component');
  });
}

// Cleanup on window unload
window.addEventListener('beforeunload', () => {
  queryClient.clear();
});