import { useQuery, UseQueryOptions, UseQueryResult } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo } from 'react';
import type { 
  IPCChannelName, 
  IPCChannelArgs, 
  IPCChannelReturn,
  IPCEventName,
  IPCEventData,
} from '@mindstream/types';
import { createTypeSafeAPI, TypeSafeAPI } from '@mindstream/ipc';

// Create global API instance
const api = (() => {
  if (typeof window !== 'undefined' && window.electronAPI) {
    return createTypeSafeAPI(window.electronAPI.ipcRenderer, window.electronAPI.platform);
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

    const listener = (_: any, data: IPCEventData<T>) => {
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
export function useCurrentUser(options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) {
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
export function useProviderConfig(options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) {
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
  options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>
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
  options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>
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
export function useUserTeams(options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) {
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
  options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>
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
  options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>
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
export function useCurrentTeam(options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>) {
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
  options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>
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
  options?: Omit<UseQueryOptions<any, Error>, 'queryKey' | 'queryFn'>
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

    const listener = (_: any, data: IPCEventData<T>) => {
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
export function useUserStateListener(handler: (user: any) => void) {
  useIPCEventListener('user-state-changed', handler);
}

/**
 * Hook for handling team creation events
 */
export function useTeamCreatedListener(handler: (team: any) => void) {
  useIPCEventListener('team:created', handler);
}

/**
 * Hook for handling session sharing events
 */
export function useSessionSharedListener(handler: (session: any) => void) {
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

export default api;