import { useQuery, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
// Temporary types until workspace is set up properly
type IPCChannelName = string;
type IPCChannelArgs<_T = unknown> = unknown[];
type IPCChannelReturn<_T = unknown> = unknown;
type IPCEventName = string;
type IPCEventData<_T = unknown> = unknown;

// Temporary API interface
interface TypeSafeAPI {
  raw: {
    invoke: (channel: string, ...args: unknown[]) => Promise<unknown>;
    on: (channel: string, listener: (event: unknown, ...args: unknown[]) => void) => void;
    off: (channel: string, listener: (event: unknown, ...args: unknown[]) => void) => void;
  };
  getCurrentUser: () => Promise<{ id: string; email: string } | null>;
  getProviderConfig: () => Promise<unknown[]>;
  areProvidersConfigured: () => Promise<boolean>;
  getLocalAIStatus: (service: string) => Promise<{ installed: boolean; running: boolean; version?: string }>;
  getInstalledModels: (service: string) => Promise<Array<{ id: string; name: string }>>;
  getUserTeams: () => Promise<Array<{ id: string; name: string }>>;
  getTeamDetails: (teamId: string) => Promise<{ id: string; name: string; description?: string } | null>;
  getTeamMembers: (teamId: string) => Promise<Array<{ id: string; name: string; role: string }>>;
  getCurrentTeam: () => Promise<{ id: string; name: string } | null>;
  getActiveSessions: (teamId: string) => Promise<Array<{ id: string; name: string; participants: number }>>;
  getSessionNotes: (sessionId: string, teamId: string) => Promise<Array<{ id: string; content: string; created_at: number }>>;
  isSessionActive: () => Promise<boolean>;
  getHeaderPosition: () => Promise<{ x: number; y: number }>;
}

function _createTypeSafeAPI(ipcRenderer: { invoke: (channel: string, ...args: unknown[]) => Promise<unknown>; on: (channel: string, listener: (event: unknown, ...args: unknown[]) => void) => void; off: (channel: string, listener: (event: unknown, ...args: unknown[]) => void) => void }, _platform: string): TypeSafeAPI {
  return {
    raw: {
      invoke: (channel, ...args) => ipcRenderer.invoke(channel, ...args),
      on: (channel, listener) => ipcRenderer.on(channel, listener),
      off: (channel, listener) => ipcRenderer.off(channel, listener)
    },
    getCurrentUser: () => ipcRenderer.invoke('get-current-user'),
    getProviderConfig: () => ipcRenderer.invoke('model:get-provider-config'),
    areProvidersConfigured: () => ipcRenderer.invoke('model:are-providers-configured'),
    getLocalAIStatus: (service) => ipcRenderer.invoke('localai:get-status', service),
    getInstalledModels: (service) => ipcRenderer.invoke('localai:get-installed-models', service),
    getUserTeams: () => ipcRenderer.invoke('team:get-user-teams'),
    getTeamDetails: (teamId) => ipcRenderer.invoke('team:get-details', teamId),
    getTeamMembers: (teamId) => ipcRenderer.invoke('team:get-members', teamId),
    getCurrentTeam: () => ipcRenderer.invoke('team:get-current'),
    getActiveSessions: (teamId) => ipcRenderer.invoke('collaboration:get-active-sessions', teamId),
    getSessionNotes: (sessionId, teamId) => ipcRenderer.invoke('collaboration:get-session-notes', { sessionId, teamId }),
    isSessionActive: () => ipcRenderer.invoke('listen:isSessionActive'),
    getHeaderPosition: () => ipcRenderer.invoke('get-header-position')
  };
}

// Create global API instance
const api = (() => {
  if (typeof window !== 'undefined') {
    // Check for the actual API exposed by preload.js
    const windowWithApi = window as { api?: Record<string, unknown> };
    if (windowWithApi.api) {
      // The preload script exposes the API directly with all the methods
      return {
        raw: {
          invoke: (channel: string, ...args: unknown[]) => {
            // Map common channel names to the actual API methods
            const apiMap: Record<string, (...args: unknown[]) => Promise<unknown>> = {
              'get-current-user': windowWithApi.api.getCurrentUser,
              'model:get-provider-config': windowWithApi.api.modelStateView?.getProviderConfig,
              'model:are-providers-configured': windowWithApi.api.modelStateView?.areProvidersConfigured,
              'localai:get-status': windowWithApi.api.localai?.getStatus,
              'localai:get-installed-models': windowWithApi.api.localai?.getInstalledModels,
              'team:get-user-teams': windowWithApi.api.teamView?.getUserTeams,
              'team:get-details': windowWithApi.api.teamView?.getTeamDetails,
              'team:get-members': windowWithApi.api.teamView?.getTeamMembers,
              'team:get-current': windowWithApi.api.teamView?.getCurrentTeam,
              'collaboration:get-active-sessions': windowWithApi.api.collaborationView?.getActiveSessions,
              'collaboration:get-session-notes': windowWithApi.api.collaborationView?.getSessionNotes,
              'listen:isSessionActive': windowWithApi.api.listenCapture?.isSessionActive,
              'get-header-position': windowWithApi.api.getHeaderPosition,
              'settings:getSettings': windowWithApi.api.settingsView?.getSettings,
              'window:resizeHeaderWindow': windowWithApi.api.resizeHeaderWindow,
              'firebase:start-auth': windowWithApi.api.startFirebaseAuth,
            };
            
            const method = apiMap[channel];
            if (method) {
              return method(...args);
            }
            
            // Fallback to direct invoke if available
            if (windowWithApi.api.invoke) {
              return windowWithApi.api.invoke(channel, ...args);
            }
            
            throw new Error(`IPC channel not found: ${channel}`);
          },
          on: (channel: string, listener: (event: unknown, ...args: unknown[]) => void) => {
            // Handle event listeners
            const eventMap: Record<string, (listener: (event: unknown, ...args: unknown[]) => void) => (() => void) | undefined> = {
              'user-state-changed': windowWithApi.api.onUserStateChanged,
              'team:created': windowWithApi.api.teamView?.onTeamCreated,
              'team:updated': windowWithApi.api.teamView?.onTeamUpdated,
              'collaboration:session-shared': windowWithApi.api.collaborationView?.onSessionShared,
            };
            
            const method = eventMap[channel];
            if (method) {
              return method(listener);
            }
          },
          off: (channel: string, listener: (event: unknown, ...args: unknown[]) => void) => {
            // Handle removing event listeners
            const removeMap: Record<string, (listener: (event: unknown, ...args: unknown[]) => void) => void> = {
              'user-state-changed': windowWithApi.api.removeOnUserStateChanged,
              'team:created': windowWithApi.api.teamView?.removeOnTeamCreated,
              'team:updated': windowWithApi.api.teamView?.removeOnTeamUpdated,
            };
            
            const method = removeMap[channel];
            if (method) {
              return method(listener);
            }
          }
        },
        getCurrentUser: windowWithApi.api.getCurrentUser,
        getProviderConfig: windowWithApi.api.modelStateView?.getProviderConfig,
        areProvidersConfigured: windowWithApi.api.modelStateView?.areProvidersConfigured,
        getLocalAIStatus: (service: string) => windowWithApi.api.localai?.getStatus(service),
        getInstalledModels: (service: string) => windowWithApi.api.localai?.getInstalledModels(service),
        getUserTeams: windowWithApi.api.teamView?.getUserTeams,
        getTeamDetails: (teamId: string) => windowWithApi.api.teamView?.getTeamDetails(teamId),
        getTeamMembers: (teamId: string) => windowWithApi.api.teamView?.getTeamMembers(teamId),
        getCurrentTeam: windowWithApi.api.teamView?.getCurrentTeam,
        getActiveSessions: (teamId: string) => windowWithApi.api.collaborationView?.getActiveSessions(teamId),
        getSessionNotes: (sessionId: string, teamId: string) => windowWithApi.api.collaborationView?.getSessionNotes(sessionId, teamId),
        isSessionActive: windowWithApi.api.listenCapture?.isSessionActive,
        getHeaderPosition: windowWithApi.api.getHeaderPosition,
        // Firebase auth methods
        startFirebaseAuth: windowWithApi.api.startFirebaseAuth || (() => Promise.resolve()),
        firebaseLogout: windowWithApi.api.firebaseLogout || (() => Promise.resolve()),
        // API key validation  
        validateApiKey: windowWithApi.api.validateApiKey || (() => Promise.resolve()),
        // Window management
        resizeHeaderWindow: windowWithApi.api.resizeHeaderWindow || (() => Promise.resolve()),
        moveHeaderTo: windowWithApi.api.moveHeaderTo || (() => Promise.resolve()),
        adjustWindowHeight: windowWithApi.api.adjustWindowHeight || (() => Promise.resolve()),
      };
    }
  }
  return null;
})();

/**
 * Hook for making type-safe IPC calls with TanStack Query
 */
export function useIPC<T extends IPCChannelName>(
  channel: T,
  args: IPCChannelArgs<T>,
  options?: Omit<UseQueryOptions<IPCChannelReturn<T>, Error, IPCChannelReturn<T>, [T, ...IPCChannelArgs<T>]>, 'queryKey' | 'queryFn'>
): UseQueryResult<IPCChannelReturn<T>, Error> {
  const queryKey = useMemo(() => [channel, ...args] as [T, ...IPCChannelArgs<T>], [channel, ...args]);
  
  const queryFn = useCallback(async () => {
    if (!api) {
      throw new Error('Electron API not available');
    }
    return api.raw.invoke(channel, ...args);
  }, [channel, ...args]);

  return useQuery({
    queryKey,
    queryFn,
    ...options,
  });
}

/**
 * Hook for listening to IPC events
 */
export function useIPCEvent<T extends IPCEventName>(
  event: T,
  handler: (data: IPCEventData<T>) => void,
  options?: {
    enabled?: boolean;
  }
) {
  useEffect(() => {
    if (!api || !options?.enabled !== false) return;

    const listener = (_: unknown, data: IPCEventData<T>) => {
      handler(data);
    };

    api.raw.on(event, listener);

    return () => {
      api.raw.off(event, listener);
    };
  }, [event, handler, options?.enabled]);
}

/**
 * Hook for getting current user with caching
 */
export function useCurrentUser(options?: Omit<UseQueryOptions<{ id: string; email: string } | null, Error>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    queryKey: ['current-user'],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getCurrentUser();
    },
    staleTime: 5 * 60 * 1000, // 5 minutes
    ...options,
  });
}

/**
 * Hook for getting provider configuration
 */
export function useProviderConfig(options?: Omit<UseQueryOptions<unknown[], Error>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    queryKey: ['provider-config'],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getProviderConfig();
    },
    staleTime: 2 * 60 * 1000, // 2 minutes
    ...options,
  });
}

/**
 * Hook for checking if providers are configured
 */
export function useProvidersConfigured(options?: Omit<UseQueryOptions<boolean, Error>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    queryKey: ['providers-configured'],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.areProvidersConfigured();
    },
    staleTime: 30 * 1000, // 30 seconds
    ...options,
  });
}

/**
 * Hook for getting local AI status
 */
export function useLocalAIStatus(
  service: 'ollama' | 'whisper',
  options?: Omit<UseQueryOptions<{ installed: boolean; running: boolean; version?: string }, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: ['localai-status', service],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getLocalAIStatus(service);
    },
    refetchInterval: 10 * 1000, // 10 seconds
    ...options,
  });
}

/**
 * Hook for getting installed models
 */
export function useInstalledModels(
  service: 'ollama' | 'whisper',
  options?: Omit<UseQueryOptions<Array<{ id: string; name: string }>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: ['installed-models', service],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getInstalledModels(service);
    },
    staleTime: 60 * 1000, // 1 minute
    ...options,
  });
}

/**
 * Hook for getting user teams
 */
export function useUserTeams(options?: Omit<UseQueryOptions<Array<{ id: string; name: string }>, Error>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    queryKey: ['user-teams'],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getUserTeams();
    },
    staleTime: 30 * 1000, // 30 seconds
    ...options,
  });
}

/**
 * Hook for getting team details
 */
export function useTeamDetails(
  teamId: string,
  options?: Omit<UseQueryOptions<{ id: string; name: string; description?: string } | null, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: ['team-details', teamId],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getTeamDetails(teamId);
    },
    enabled: !!teamId,
    staleTime: 60 * 1000, // 1 minute
    ...options,
  });
}

/**
 * Hook for getting team members
 */
export function useTeamMembers(
  teamId: string,
  options?: Omit<UseQueryOptions<Array<{ id: string; name: string; role: string }>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: ['team-members', teamId],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getTeamMembers(teamId);
    },
    enabled: !!teamId,
    staleTime: 30 * 1000, // 30 seconds
    ...options,
  });
}

/**
 * Hook for getting current team
 */
export function useCurrentTeam(options?: Omit<UseQueryOptions<{ id: string; name: string } | null, Error>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    queryKey: ['current-team'],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getCurrentTeam();
    },
    staleTime: 30 * 1000, // 30 seconds
    ...options,
  });
}

/**
 * Hook for getting active collaboration sessions
 */
export function useActiveSessions(
  teamId: string,
  options?: Omit<UseQueryOptions<Array<{ id: string; name: string; participants: number }>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: ['active-sessions', teamId],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getActiveSessions(teamId);
    },
    enabled: !!teamId,
    refetchInterval: 5 * 1000, // 5 seconds for real-time updates
    ...options,
  });
}

/**
 * Hook for getting session notes
 */
export function useSessionNotes(
  sessionId: string,
  teamId: string,
  options?: Omit<UseQueryOptions<Array<{ id: string; content: string; created_at: number }>, Error>, 'queryKey' | 'queryFn'>
) {
  return useQuery({
    queryKey: ['session-notes', sessionId, teamId],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getSessionNotes(sessionId, teamId);
    },
    enabled: !!sessionId && !!teamId,
    staleTime: 10 * 1000, // 10 seconds
    ...options,
  });
}

/**
 * Hook for checking if session is active
 */
export function useSessionActive(options?: Omit<UseQueryOptions<boolean, Error>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    queryKey: ['session-active'],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.isSessionActive();
    },
    refetchInterval: 2 * 1000, // 2 seconds
    ...options,
  });
}

/**
 * Hook for getting header position
 */
export function useHeaderPosition(options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) {
  return useQuery({
    queryKey: ['header-position'],
    queryFn: async () => {
      if (!api) throw new Error('Electron API not available');
      return api.getHeaderPosition();
    },
    staleTime: Infinity, // Don't auto-refresh
    ...options,
  });
}

/**
 * Low-level hook for direct IPC access
 */
export function useDirectIPC() {
  if (!api) {
    throw new Error('Electron API not available');
  }
  return api;
}

/**
 * Hook for setting up event listeners with automatic cleanup
 */
export function useIPCEventListener<T extends IPCEventName>(
  event: T,
  handler: (data: IPCEventData<T>) => void,
  deps: React.DependencyList = []
) {
  useEffect(() => {
    if (!api) return;

    const listener = (_: unknown, data: IPCEventData<T>) => {
      handler(data);
    };

    api.raw.on(event, listener);

    return () => {
      api.raw.off(event, listener);
    };
  }, [event, ...deps]);
}

/**
 * Hook for handling user state changes
 */
export function useUserStateListener(handler: (user: { id: string; email: string } | null) => void) {
  useIPCEventListener('user-state-changed', handler);
}

/**
 * Hook for handling team creation events
 */
export function useTeamCreatedListener(handler: (team: { id: string; name: string }) => void) {
  useIPCEventListener('team:created', handler);
}

/**
 * Hook for handling session sharing events
 */
export function useSessionSharedListener(handler: (session: { id: string; name: string }) => void) {
  useIPCEventListener('collaboration:session-shared', handler);
}

/**
 * Hook for handling LocalAI progress events
 */
export function useLocalAIProgressListener(
  handler: (progress: { service: string; progress: number; stage: string }) => void
) {
  useIPCEventListener('localai:install-progress', handler);
}

/**
 * Hook for resizing header window
 */
export function useResizeHeaderWindow() {
  return {
    mutateAsync: useCallback(async ({ width, height }: { width: number; height: number }) => {
      if (!api) throw new Error('Electron API not available');
      return api.resizeHeaderWindow({ width, height });
    }, [])
  };
}

export default api;