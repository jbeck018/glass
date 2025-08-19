import React, { Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from 'react-error-boundary';
import './styles/globals.css';

// Lazy load HeaderController to reduce initial bundle size
const HeaderController = lazy(() => 
  import('./components/HeaderController').then(module => ({ default: module.HeaderController }))
);

// Create a query client optimized for header window
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes
      retry: (failureCount, _error) => {
        if (_error instanceof Error && _error.message.includes('permission')) {
          return false;
        }
        return failureCount < 2; // Fewer retries for header
      },
    },
    mutations: {
      retry: 1,
    },
  },
});

// Simplified error boundary for header
function HeaderErrorFallback({ error: _error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
  return (
    <div className="flex items-center justify-center h-full w-full glass-bg">
      <div className="text-center p-4">
        <p className="glass-text text-sm mb-2">Header Error</p>
        <button
          onClick={resetErrorBoundary}
          className="glass-button text-xs px-2 py-1"
        >
          Retry
        </button>
      </div>
    </div>
  );
}

// Minimal loading component for header
function HeaderLoading() {
  return (
    <div className="flex items-center justify-center h-full w-full glass-bg">
      <div className="animate-pulse h-6 w-32 bg-white/20 rounded"></div>
    </div>
  );
}

// Header app component
function HeaderApp() {
  return (
    <ErrorBoundary
      FallbackComponent={HeaderErrorFallback}
      onError={(error) => {
        console.error('[Header Error]', error);
      }}
    >
      <QueryClientProvider client={queryClient}>
        <Suspense fallback={<HeaderLoading />}>
          <HeaderController />
        </Suspense>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

// Initialize header app
function initializeHeaderApp() {
  const container = document.getElementById('root');
  if (!container) {
    throw new Error('Root container not found');
  }

  const root = createRoot(container);
  
  root.render(
    <React.StrictMode>
      <HeaderApp />
    </React.StrictMode>
  );

  if (process.env.NODE_ENV === 'development') {
    console.log('[MindStream Header] Initialized');
  }
}

// Wait for DOM
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initializeHeaderApp);
} else {
  initializeHeaderApp();
}

// Cleanup
window.addEventListener('beforeunload', () => {
  queryClient.clear();
});