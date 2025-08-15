import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ErrorBoundary } from 'react-error-boundary';
import { HeaderController } from './components/HeaderController';
import './styles/globals.css';

// Create a query client optimized for header window
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000, // 5 minutes
      gcTime: 10 * 60 * 1000, // 10 minutes
      retry: (failureCount, error) => {
        if (error instanceof Error && error.message.includes('permission')) {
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
function HeaderErrorFallback({ error, resetErrorBoundary }: { error: Error; resetErrorBoundary: () => void }) {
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
        <HeaderController />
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