import { useMutation, UseMutationOptions, UseMutationResult, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { useDirectIPC } from './useIPC';

// Temporary types until proper types are set up
type IPCChannelName = string;
type IPCChannelArgs<_T = unknown> = unknown[];
type IPCChannelReturn<_T = unknown> = unknown;

/**
 * Hook for IPC mutations with automatic query invalidation
 */
export function useIPCMutation<T extends IPCChannelName>(
  channel: T,
  options?: Omit<UseMutationOptions<IPCChannelReturn<T>, Error, IPCChannelArgs<T>>, 'mutationFn'> & {
    invalidateQueries?: string[][];
    onSuccessInvalidate?: string[][];
  }
): UseMutationResult<IPCChannelReturn<T>, Error, IPCChannelArgs<T>> {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  const mutationFn = useCallback(async (args: IPCChannelArgs<T>) => {
    return api.raw.invoke(channel, ...args);
  }, [channel, api]);

  return useMutation({
    mutationFn,
    ...options,
    onSuccess: (data, variables, context) => {
      // Invalidate specified queries
      if (options?.invalidateQueries) {
        options.invalidateQueries.forEach(queryKey => {
          queryClient.invalidateQueries({ queryKey });
        });
      }
      
      if (options?.onSuccessInvalidate) {
        options.onSuccessInvalidate.forEach(queryKey => {
          queryClient.invalidateQueries({ queryKey });
        });
      }

      // Call original onSuccess if provided
      options?.onSuccess?.(data, variables, context);
    },
  });
}

/**
 * Authentication mutations
 */
export function useStartFirebaseAuth(
  options?: Omit<UseMutationOptions<void, Error, void>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => api.startFirebaseAuth(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['current-user'] });
      queryClient.invalidateQueries({ queryKey: ['providers-configured'] });
    },
    ...options,
  });
}

export function useFirebaseLogout(
  options?: Omit<UseMutationOptions<any, Error, void>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async () => api.firebaseLogout(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['current-user'] });
      queryClient.invalidateQueries({ queryKey: ['user-teams'] });
      queryClient.invalidateQueries({ queryKey: ['current-team'] });
    },
    ...options,
  });
}

/**
 * API Key validation mutation
 */
export function useValidateApiKey(
  options?: Omit<UseMutationOptions<any, Error, { provider: string; apiKey: string }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ provider, apiKey }) => api.validateApiKey(provider, apiKey),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['provider-config'] });
      queryClient.invalidateQueries({ queryKey: ['providers-configured'] });
    },
    ...options,
  });
}

/**
 * Model selection mutation
 */
export function useSetSelectedModel(
  options?: Omit<UseMutationOptions<any, Error, { provider: string; type: 'llm' | 'stt'; model: string }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ provider, type, model }) => api.setSelectedModel(provider, type, model),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['provider-config'] });
    },
    ...options,
  });
}

/**
 * LocalAI management mutations
 */
export function useInstallLocalAI(
  options?: Omit<UseMutationOptions<any, Error, { service: 'ollama' | 'whisper'; options?: any }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ service, options: installOptions }) => api.installLocalAI(service, installOptions),
    onSuccess: (_, { service }) => {
      queryClient.invalidateQueries({ queryKey: ['localai-status', service] });
    },
    ...options,
  });
}

export function useStartLocalAIService(
  options?: Omit<UseMutationOptions<any, Error, 'ollama' | 'whisper'>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (service) => api.startLocalAIService(service),
    onSuccess: (_, service) => {
      queryClient.invalidateQueries({ queryKey: ['localai-status', service] });
    },
    ...options,
  });
}

export function useStopLocalAIService(
  options?: Omit<UseMutationOptions<any, Error, 'ollama' | 'whisper'>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (service) => api.stopLocalAIService(service),
    onSuccess: (_, service) => {
      queryClient.invalidateQueries({ queryKey: ['localai-status', service] });
    },
    ...options,
  });
}

export function useInstallLocalAIModel(
  options?: Omit<UseMutationOptions<any, Error, { service: 'ollama' | 'whisper'; modelId: string; options?: any }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ service, modelId, options: installOptions }) => 
      api.installLocalAIModel(service, modelId, installOptions),
    onSuccess: (_, { service }) => {
      queryClient.invalidateQueries({ queryKey: ['installed-models', service] });
    },
    ...options,
  });
}

/**
 * Window management mutations
 */
export function useMoveHeaderTo(
  options?: Omit<UseMutationOptions<any, Error, { x: number; y: number }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ x, y }) => api.moveHeaderTo(x, y),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['header-position'] });
    },
    ...options,
  });
}

export function useResizeHeaderWindow(
  options?: Omit<UseMutationOptions<any, Error, { width: number; height: number }>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async ({ width, height }) => api.resizeHeaderWindow({ width, height }),
    ...options,
  });
}

export function useAdjustWindowHeight(
  options?: Omit<UseMutationOptions<any, Error, { winName: string; height: number }>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async ({ winName, height }) => api.adjustWindowHeight(winName, height),
    ...options,
  });
}

/**
 * Ask feature mutations
 */
export function useCloseAskWindow(
  options?: Omit<UseMutationOptions<any, Error, void>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async () => api.closeAskWindow(),
    ...options,
  });
}

export function useSendQuestionFromAsk(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async (text) => api.sendQuestionFromAsk(text),
    ...options,
  });
}

export function useSendQuestionFromSummary(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async (text) => api.sendQuestionFromSummary(text),
    ...options,
  });
}

export function useToggleAskButton(
  options?: Omit<UseMutationOptions<any, Error, void>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async () => api.toggleAskButton(),
    ...options,
  });
}

/**
 * Listen feature mutations
 */
export function useChangeSession(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (listenButtonText) => api.changeSession(listenButtonText),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['session-active'] });
    },
    ...options,
  });
}

export function useSendMicAudio(
  options?: Omit<UseMutationOptions<any, Error, { data: ArrayBuffer; sampleRate: number; channels: number }>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async (audioData) => api.sendMicAudio(audioData),
    ...options,
  });
}

export function useSendSystemAudio(
  options?: Omit<UseMutationOptions<any, Error, { data: ArrayBuffer; sampleRate: number; channels: number }>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async (audioData) => api.sendSystemAudio(audioData),
    ...options,
  });
}

export function useStartMacosSystemAudio(
  options?: Omit<UseMutationOptions<any, Error, void>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async () => api.startMacosSystemAudio(),
    ...options,
  });
}

export function useStopMacosSystemAudio(
  options?: Omit<UseMutationOptions<any, Error, void>, 'mutationFn'>
) {
  const api = useDirectIPC();

  return useMutation({
    mutationFn: async () => api.stopMacosSystemAudio(),
    ...options,
  });
}

/**
 * Team management mutations
 */
export function useCreateTeam(
  options?: Omit<UseMutationOptions<any, Error, { name: string; description?: string }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (teamData) => api.createTeam(teamData),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-teams'] });
    },
    ...options,
  });
}

export function useUpdateTeam(
  options?: Omit<UseMutationOptions<any, Error, { teamId: string; updates: any }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ teamId, updates }) => api.updateTeam(teamId, updates),
    onSuccess: (_, { teamId }) => {
      queryClient.invalidateQueries({ queryKey: ['team-details', teamId] });
      queryClient.invalidateQueries({ queryKey: ['user-teams'] });
    },
    ...options,
  });
}

export function useDeleteTeam(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (teamId) => api.deleteTeam(teamId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['user-teams'] });
    },
    ...options,
  });
}

export function useInviteMember(
  options?: Omit<UseMutationOptions<any, Error, { teamId: string; email: string; role: string }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ teamId, email, role }) => api.inviteMember(teamId, email, role),
    onSuccess: (_, { teamId }) => {
      queryClient.invalidateQueries({ queryKey: ['team-members', teamId] });
    },
    ...options,
  });
}

export function useUpdateMemberRole(
  options?: Omit<UseMutationOptions<any, Error, { teamId: string; memberId: string; newRole: string }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ teamId, memberId, newRole }) => api.updateMemberRole(teamId, memberId, newRole),
    onSuccess: (_, { teamId }) => {
      queryClient.invalidateQueries({ queryKey: ['team-members', teamId] });
    },
    ...options,
  });
}

export function useRemoveMember(
  options?: Omit<UseMutationOptions<any, Error, { teamId: string; memberId: string }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ teamId, memberId }) => api.removeMember(teamId, memberId),
    onSuccess: (_, { teamId }) => {
      queryClient.invalidateQueries({ queryKey: ['team-members', teamId] });
    },
    ...options,
  });
}

export function useSwitchTeam(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (teamId) => api.switchTeam(teamId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['current-team'] });
      queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    ...options,
  });
}

/**
 * Collaboration mutations
 */
export function useShareSession(
  options?: Omit<UseMutationOptions<any, Error, { 
    sessionId: string; 
    teamId: string; 
    participantIds: string[]; 
    permissions: Record<string, boolean> 
  }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sessionId, teamId, participantIds, permissions }) => 
      api.shareSession(sessionId, teamId, participantIds, permissions),
    onSuccess: (_, { teamId }) => {
      queryClient.invalidateQueries({ queryKey: ['active-sessions', teamId] });
    },
    ...options,
  });
}

export function useJoinSession(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (collaborationId) => api.joinSession(collaborationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    ...options,
  });
}

export function useLeaveSession(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (collaborationId) => api.leaveSession(collaborationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    ...options,
  });
}

export function useEndSession(
  options?: Omit<UseMutationOptions<any, Error, string>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (collaborationId) => api.endSession(collaborationId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['active-sessions'] });
    },
    ...options,
  });
}

export function useCreateNote(
  options?: Omit<UseMutationOptions<any, Error, { 
    sessionId: string; 
    teamId: string; 
    noteData: { content: string; title?: string; metadata?: Record<string, unknown> } 
  }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ sessionId, teamId, noteData }) => api.createNote(sessionId, teamId, noteData),
    onSuccess: (_, { sessionId, teamId }) => {
      queryClient.invalidateQueries({ queryKey: ['session-notes', sessionId, teamId] });
    },
    ...options,
  });
}

export function useUpdateNote(
  options?: Omit<UseMutationOptions<any, Error, { 
    noteId: string; 
    updates: { content?: string; title?: string; metadata?: Record<string, unknown> } 
  }>, 'mutationFn'>
) {
  const api = useDirectIPC();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ noteId, updates }) => api.updateNote(noteId, updates),
    onSuccess: () => {
      // Invalidate all session notes queries since we don't have the specific session ID
      queryClient.invalidateQueries({ 
        predicate: (query) => query.queryKey[0] === 'session-notes' 
      });
    },
    ...options,
  });
}