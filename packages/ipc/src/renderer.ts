/**
 * Type-safe IPC for Electron Renderer Process
 * 
 * Provides type-safe IPC communication client for the renderer process
 * with automatic validation and error handling.
 */

import type {
  IPCChannelMap,
  IPCChannelName,
  IPCChannelArgs,
  IPCChannelReturn,
  IPCEventMap,
  IPCEventName,
  IPCEventData,
  PlatformInfo,
} from '@mindstream/types';
import { validate, ValidationError, type ValidationResult } from '@mindstream/validation';
import { z } from 'zod';

// =============================================================================
// Type-safe IPC Renderer Types
// =============================================================================

/**
 * Event listener function for IPC events
 */
export type IPCEventListener<T extends IPCEventName> = (
  event: Electron.IpcRendererEvent,
  data: IPCEventData<T>
) => void;

/**
 * Options for IPC calls
 */
export interface IPCCallOptions {
  timeout?: number;
  retries?: number;
  validateResponse?: boolean;
}

/**
 * IPC call result
 */
export interface IPCCallResult<T> {
  success: boolean;
  data?: T;
  error?: {
    message: string;
    code?: string;
    details?: unknown;
  };
  metadata: {
    channel: string;
    duration: number;
    timestamp: number;
    requestId: string;
  };
}

// =============================================================================
// Type-safe IPC Renderer Manager
// =============================================================================

export class TypeSafeIPCRenderer {
  private ipcRenderer: Electron.IpcRenderer;
  private requestCounter = 0;
  private pendingRequests = new Map<string, {
    resolve: (value: any) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }>();
  
  constructor(ipcRenderer: Electron.IpcRenderer) {
    this.ipcRenderer = ipcRenderer;
  }
  
  /**
   * Invoke an IPC channel with type safety
   */
  async invoke<T extends IPCChannelName>(
    channel: T,
    ...args: IPCChannelArgs<T>
  ): Promise<IPCChannelReturn<T>>;
  
  async invoke<T extends IPCChannelName>(
    channel: T,
    options: IPCCallOptions,
    ...args: IPCChannelArgs<T>
  ): Promise<IPCChannelReturn<T>>;
  
  async invoke<T extends IPCChannelName>(
    channel: T,
    optionsOrFirstArg?: IPCCallOptions | IPCChannelArgs<T>[0],
    ...restArgs: any[]
  ): Promise<IPCChannelReturn<T>> {
    const startTime = Date.now();
    const requestId = `renderer_req_${++this.requestCounter}_${startTime}`;
    
    // Parse arguments and options
    let options: IPCCallOptions = {};
    let args: IPCChannelArgs<T>;
    
    if (optionsOrFirstArg && typeof optionsOrFirstArg === 'object' && 'timeout' in optionsOrFirstArg) {
      options = optionsOrFirstArg as IPCCallOptions;
      args = restArgs as IPCChannelArgs<T>;
    } else {
      args = [optionsOrFirstArg, ...restArgs] as IPCChannelArgs<T>;
    }
    
    try {
      let result: IPCChannelReturn<T>;
      
      if (options.timeout) {
        result = await this.invokeWithTimeout(channel, args, options.timeout);
      } else {
        result = await this.ipcRenderer.invoke(channel, ...args);
      }
      
      const duration = Date.now() - startTime;
      
      // Log successful operation
      this.logOperation(requestId, channel, 'success', duration);
      
      return result;
    } catch (error) {
      const duration = Date.now() - startTime;
      
      // Handle retries
      if (options.retries && options.retries > 0) {
        console.warn(`IPC call to ${channel} failed, retrying... (${options.retries} retries left)`);
        return this.invoke(
          channel,
          { ...options, retries: options.retries - 1 },
          ...args
        );
      }
      
      // Log error
      this.logOperation(requestId, channel, 'error', duration, error);
      
      throw error;
    }
  }
  
  /**
   * Invoke with automatic retry and exponential backoff
   */
  async invokeWithRetry<T extends IPCChannelName>(
    channel: T,
    args: IPCChannelArgs<T>,
    maxRetries: number = 3,
    baseDelay: number = 1000
  ): Promise<IPCChannelReturn<T>> {
    let lastError: Error;
    
    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      try {
        return await this.invoke(channel, ...args);
      } catch (error) {
        lastError = error as Error;
        
        if (attempt < maxRetries) {
          const delay = baseDelay * Math.pow(2, attempt);
          console.warn(`IPC call to ${channel} failed (attempt ${attempt + 1}/${maxRetries + 1}), retrying in ${delay}ms...`);
          await this.delay(delay);
        }
      }
    }
    
    throw lastError!;
  }
  
  /**
   * Invoke with result validation
   */
  async invokeValidated<T extends IPCChannelName, R>(
    channel: T,
    resultSchema: z.ZodSchema<R>,
    ...args: IPCChannelArgs<T>
  ): Promise<R> {
    const result = await this.invoke(channel, ...args);
    return validate(resultSchema, result, `IPC response from ${channel}`);
  }
  
  /**
   * Safe invoke that returns a result object
   */
  async invokeSafe<T extends IPCChannelName>(
    channel: T,
    ...args: IPCChannelArgs<T>
  ): Promise<IPCCallResult<IPCChannelReturn<T>>> {
    const startTime = Date.now();
    const requestId = `renderer_safe_req_${++this.requestCounter}_${startTime}`;
    
    try {
      const data = await this.invoke(channel, ...args);
      const duration = Date.now() - startTime;
      
      return {
        success: true,
        data,
        metadata: {
          channel,
          duration,
          timestamp: startTime,
          requestId,
        },
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      
      return {
        success: false,
        error: {
          message: error instanceof Error ? error.message : 'Unknown error',
          code: error instanceof Error && 'code' in error ? (error as any).code : undefined,
          details: error,
        },
        metadata: {
          channel,
          duration,
          timestamp: startTime,
          requestId,
        },
      };
    }
  }
  
  /**
   * Send message without expecting a response
   */
  send<T extends IPCEventName>(
    channel: T,
    data: IPCEventData<T>
  ): void {
    this.ipcRenderer.send(channel, data);
  }
  
  /**
   * Add event listener with type safety
   */
  on<T extends IPCEventName>(
    event: T,
    listener: IPCEventListener<T>
  ): void {
    this.ipcRenderer.on(event, listener as any);
  }
  
  /**
   * Add one-time event listener
   */
  once<T extends IPCEventName>(
    event: T,
    listener: IPCEventListener<T>
  ): void {
    this.ipcRenderer.once(event, listener as any);
  }
  
  /**
   * Remove event listener
   */
  off<T extends IPCEventName>(
    event: T,
    listener: IPCEventListener<T>
  ): void {
    this.ipcRenderer.removeListener(event, listener as any);
  }
  
  /**
   * Remove all listeners for an event
   */
  removeAllListeners<T extends IPCEventName>(event?: T): void {
    if (event) {
      this.ipcRenderer.removeAllListeners(event);
    } else {
      // Remove all listeners for all events by getting all event names
      // This is a simplified approach since we can't enumerate all possible events
      console.warn('removeAllListeners() without event name is not recommended. Consider passing specific event names.');
    }
  }
  
  /**
   * Get listener count for an event
   */
  listenerCount<T extends IPCEventName>(event: T): number {
    return this.ipcRenderer.listenerCount(event);
  }
  
  // Private methods
  
  private async invokeWithTimeout<T extends IPCChannelName>(
    channel: T,
    args: IPCChannelArgs<T>,
    timeout: number
  ): Promise<IPCChannelReturn<T>> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`IPC call to ${channel} timed out after ${timeout}ms`));
      }, timeout);
      
      this.ipcRenderer.invoke(channel, ...args)
        .then(result => {
          clearTimeout(timer);
          resolve(result);
        })
        .catch(error => {
          clearTimeout(timer);
          reject(error);
        });
    });
  }
  
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
  
  private logOperation(
    requestId: string,
    channel: string,
    result: 'success' | 'error',
    duration: number,
    error?: unknown
  ): void {
    const logData = {
      requestId,
      channel,
      result,
      duration,
      timestamp: new Date().toISOString(),
      ...(result === 'error' && { error: error instanceof Error ? error.message : error }),
    };
    
    if (result === 'error') {
      console.error('[IPC Renderer Error]', logData);
    } else {
      console.log('[IPC Renderer]', logData);
    }
  }
}

// =============================================================================
// High-level API Wrapper
// =============================================================================

export class TypeSafeAPI {
  private ipc: TypeSafeIPCRenderer;
  private platform: PlatformInfo;
  
  constructor(ipcRenderer: Electron.IpcRenderer, platform: PlatformInfo) {
    this.ipc = new TypeSafeIPCRenderer(ipcRenderer);
    this.platform = platform;
  }
  
  // Authentication & User Management
  async getCurrentUser() {
    return this.ipc.invoke('get-current-user');
  }
  
  async startFirebaseAuth() {
    return this.ipc.invoke('start-firebase-auth');
  }
  
  async firebaseLogout() {
    return this.ipc.invoke('firebase-logout');
  }
  
  // Model & Provider Management
  async getProviderConfig() {
    return this.ipc.invoke('model:get-provider-config');
  }
  
  async validateApiKey(provider: string, apiKey: string) {
    return this.ipc.invoke('model:validate-key', { provider, apiKey });
  }
  
  async setSelectedModel(provider: string, type: 'llm' | 'stt', model: string) {
    return this.ipc.invoke('model:set-selected-model', { provider, type, model });
  }
  
  async areProvidersConfigured() {
    return this.ipc.invoke('model:are-providers-configured');
  }
  
  // LocalAI Management
  async getLocalAIStatus(service: 'ollama' | 'whisper') {
    return this.ipc.invoke('localai:get-status', service);
  }
  
  async installLocalAI(service: 'ollama' | 'whisper', options?: { version?: string; force?: boolean }) {
    return this.ipc.invoke('localai:install', { service, options });
  }
  
  async startLocalAIService(service: 'ollama' | 'whisper') {
    return this.ipc.invoke('localai:start-service', service);
  }
  
  async stopLocalAIService(service: 'ollama' | 'whisper') {
    return this.ipc.invoke('localai:stop-service', service);
  }
  
  async installLocalAIModel(service: 'ollama' | 'whisper', modelId: string, options?: { version?: string; timeout?: number }) {
    return this.ipc.invoke('localai:install-model', { service, modelId, options });
  }
  
  async getInstalledModels(service: 'ollama' | 'whisper') {
    return this.ipc.invoke('localai:get-installed-models', service);
  }
  
  // Window Management
  async getHeaderPosition() {
    return this.ipc.invoke('get-header-position');
  }
  
  async moveHeaderTo(x: number, y: number) {
    return this.ipc.invoke('move-header-to', x, y);
  }
  
  async resizeHeaderWindow(dimensions: { width: number; height: number }) {
    return this.ipc.invoke('resize-header-window', dimensions);
  }
  
  async adjustWindowHeight(winName: string, height: number) {
    return this.ipc.invoke('adjust-window-height', { winName, height });
  }
  
  // Ask Feature
  async closeAskWindow() {
    return this.ipc.invoke('ask:closeAskWindow');
  }
  
  async sendQuestionFromAsk(text: string) {
    return this.ipc.invoke('ask:sendQuestionFromAsk', text);
  }
  
  async sendQuestionFromSummary(text: string) {
    return this.ipc.invoke('ask:sendQuestionFromSummary', text);
  }
  
  async toggleAskButton() {
    return this.ipc.invoke('ask:toggleAskButton');
  }
  
  // Listen Feature
  async changeSession(listenButtonText: string) {
    return this.ipc.invoke('listen:changeSession', listenButtonText);
  }
  
  async sendMicAudio(data: { data: ArrayBuffer; sampleRate: number; channels: number }) {
    return this.ipc.invoke('listen:sendMicAudio', data);
  }
  
  async sendSystemAudio(data: { data: ArrayBuffer; sampleRate: number; channels: number }) {
    return this.ipc.invoke('listen:sendSystemAudio', data);
  }
  
  async startMacosSystemAudio() {
    return this.ipc.invoke('listen:startMacosSystemAudio');
  }
  
  async stopMacosSystemAudio() {
    return this.ipc.invoke('listen:stopMacosSystemAudio');
  }
  
  async isSessionActive() {
    return this.ipc.invoke('listen:isSessionActive');
  }
  
  // Team Management
  async createTeam(teamData: { name: string; description?: string }) {
    return this.ipc.invoke('team:create', teamData);
  }
  
  async getUserTeams() {
    return this.ipc.invoke('team:get-user-teams');
  }
  
  async getTeamDetails(teamId: string) {
    return this.ipc.invoke('team:get-details', teamId);
  }
  
  async updateTeam(teamId: string, updates: any) {
    return this.ipc.invoke('team:update', { teamId, updates });
  }
  
  async deleteTeam(teamId: string) {
    return this.ipc.invoke('team:delete', teamId);
  }
  
  async getTeamMembers(teamId: string) {
    return this.ipc.invoke('team:get-members', teamId);
  }
  
  async inviteMember(teamId: string, email: string, role: string) {
    return this.ipc.invoke('team:invite-member', { teamId, email, role });
  }
  
  async updateMemberRole(teamId: string, memberId: string, newRole: string) {
    return this.ipc.invoke('team:update-member-role', { teamId, memberId, newRole });
  }
  
  async removeMember(teamId: string, memberId: string) {
    return this.ipc.invoke('team:remove-member', { teamId, memberId });
  }
  
  async switchTeam(teamId: string) {
    return this.ipc.invoke('team:switch', teamId);
  }
  
  async getCurrentTeam() {
    return this.ipc.invoke('team:get-current');
  }
  
  // Collaboration
  async shareSession(sessionId: string, teamId: string, participantIds: string[], permissions: Record<string, boolean>) {
    return this.ipc.invoke('collaboration:share-session', { sessionId, teamId, participantIds, permissions });
  }
  
  async joinSession(collaborationId: string) {
    return this.ipc.invoke('collaboration:join-session', collaborationId);
  }
  
  async leaveSession(collaborationId: string) {
    return this.ipc.invoke('collaboration:leave-session', collaborationId);
  }
  
  async getActiveSessions(teamId: string) {
    return this.ipc.invoke('collaboration:get-active-sessions', teamId);
  }
  
  async endSession(collaborationId: string) {
    return this.ipc.invoke('collaboration:end-session', collaborationId);
  }
  
  async createNote(sessionId: string, teamId: string, noteData: { content: string; title?: string; metadata?: Record<string, unknown> }) {
    return this.ipc.invoke('collaboration:create-note', { sessionId, teamId, noteData });
  }
  
  async updateNote(noteId: string, updates: { content?: string; title?: string; metadata?: Record<string, unknown> }) {
    return this.ipc.invoke('collaboration:update-note', { noteId, updates });
  }
  
  async getSessionNotes(sessionId: string, teamId: string) {
    return this.ipc.invoke('collaboration:get-session-notes', { sessionId, teamId });
  }
  
  // Event Listeners
  onUserStateChanged(callback: (user: any) => void) {
    return this.ipc.on('user-state-changed', (event, user) => callback(user));
  }
  
  onTeamCreated(callback: (team: any) => void) {
    return this.ipc.on('team:created', (event, team) => callback(team));
  }
  
  onSessionShared(callback: (session: any) => void) {
    return this.ipc.on('collaboration:session-shared', (event, session) => callback(session));
  }
  
  onLocalAIProgress(callback: (progress: { service: string; progress: number; stage: string }) => void) {
    return this.ipc.on('localai:install-progress', (event, progress) => callback(progress));
  }
  
  // Platform info
  get platformInfo(): PlatformInfo {
    return this.platform;
  }
  
  // Access to low-level IPC if needed
  get raw(): TypeSafeIPCRenderer {
    return this.ipc;
  }
}

// =============================================================================
// Factory Functions
// =============================================================================

/**
 * Create a type-safe IPC renderer instance
 */
export function createTypeSafeIPCRenderer(ipcRenderer: Electron.IpcRenderer): TypeSafeIPCRenderer {
  return new TypeSafeIPCRenderer(ipcRenderer);
}

/**
 * Create a high-level type-safe API instance
 */
export function createTypeSafeAPI(
  ipcRenderer: Electron.IpcRenderer,
  platform: PlatformInfo
): TypeSafeAPI {
  return new TypeSafeAPI(ipcRenderer, platform);
}

// =============================================================================
// Utilities
// =============================================================================

/**
 * Create a debounced IPC call
 */
export function createDebouncedCall<T extends IPCChannelName>(
  ipc: TypeSafeIPCRenderer,
  channel: T,
  delay: number = 300
) {
  let timeoutId: NodeJS.Timeout;
  let latestArgs: IPCChannelArgs<T>;
  
  return (...args: IPCChannelArgs<T>): Promise<IPCChannelReturn<T>> => {
    latestArgs = args;
    
    return new Promise((resolve, reject) => {
      clearTimeout(timeoutId);
      
      timeoutId = setTimeout(async () => {
        try {
          const result = await ipc.invoke(channel, ...latestArgs);
          resolve(result);
        } catch (error) {
          reject(error);
        }
      }, delay);
    });
  };
}

/**
 * Create a throttled IPC call
 */
export function createThrottledCall<T extends IPCChannelName>(
  ipc: TypeSafeIPCRenderer,
  channel: T,
  delay: number = 300
) {
  let lastCall = 0;
  let timeoutId: NodeJS.Timeout;
  
  return (...args: IPCChannelArgs<T>): Promise<IPCChannelReturn<T>> => {
    const now = Date.now();
    const timeSinceLastCall = now - lastCall;
    
    if (timeSinceLastCall >= delay) {
      lastCall = now;
      return ipc.invoke(channel, ...args);
    }
    
    return new Promise((resolve, reject) => {
      clearTimeout(timeoutId);
      
      timeoutId = setTimeout(async () => {
        lastCall = Date.now();
        try {
          const result = await ipc.invoke(channel, ...args);
          resolve(result);
        } catch (error) {
          reject(error);
        }
      }, delay - timeSinceLastCall);
    });
  };
}