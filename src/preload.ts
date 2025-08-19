// src/preload.ts
import { contextBridge, ipcRenderer, IpcRendererEvent } from 'electron';

/**
 * Platform information interface
 */
interface PlatformInfo {
  isLinux: boolean;
  isMacOS: boolean;
  isWindows: boolean;
  platform: NodeJS.Platform;
}

/**
 * User record interface
 */
interface UserRecord {
  uid: string;
  isLoggedIn: boolean;
  [key: string]: any;
}

/**
 * Dimension interface for window sizing
 */
interface Dimensions {
  width: number;
  height: number;
}

/**
 * Position interface for window positioning
 */
interface Position {
  x: number;
  y: number;
}

/**
 * Window bounds interface
 */
interface WindowBounds extends Position, Dimensions {}

/**
 * Generic event listener type
 */
type EventListener = (...args: any[]) => void;

/**
 * IPC channel type
 */
type IPCChannel = string;

/**
 * Keybinds configuration
 */
interface Keybinds {
  [action: string]: string;
}

/**
 * Model settings interface
 */
interface ModelSettings {
  [key: string]: any;
}

/**
 * Provider configuration
 */
interface ProviderConfig {
  [provider: string]: {
    llmModels?: Array<{ id: string; name: string }>;
    sttModels?: Array<{ id: string; name: string }>;
    [key: string]: any;
  };
}

/**
 * Available models list
 */
interface AvailableModels {
  id: string;
  name: string;
}

/**
 * Selected models configuration
 */
interface SelectedModels {
  llm: string | null;
  stt: string | null;
}

/**
 * API key validation data
 */
interface ApiKeyValidationData {
  provider: string;
  key: string;
}

/**
 * Model selection data
 */
interface ModelSelectionData {
  type: 'llm' | 'stt';
  modelId: string;
}

/**
 * Team data for creation
 */
interface TeamData {
  name: string;
  description?: string;
  [key: string]: any;
}

/**
 * Team update data
 */
interface TeamUpdateData {
  teamId: string;
  updates: { [key: string]: any };
}

/**
 * Collaboration session data
 */
interface CollaborationSessionData {
  sessionId: string;
  teamId: string;
  participantIds: string[];
  permissions: { [key: string]: any };
}

/**
 * Note creation data
 */
interface NoteCreationData {
  sessionId: string;
  teamId: string;
  noteData: { [key: string]: any };
}

/**
 * Connection info for WebSocket
 */
interface ConnectionInfo {
  [key: string]: any;
}

/**
 * Room permissions
 */
interface RoomPermissions {
  [key: string]: any;
}

/**
 * Main API exposed to renderer processes
 */
const api = {
  // Platform information for renderer processes
  platform: {
    isLinux: process.platform === 'linux',
    isMacOS: process.platform === 'darwin',
    isWindows: process.platform === 'win32',
    platform: process.platform
  } as PlatformInfo,
  
  // Common utilities used across multiple components
  common: {
    // User & Auth
    getCurrentUser: (): Promise<UserRecord> => ipcRenderer.invoke('get-current-user'),
    startFirebaseAuth: (): Promise<void> => ipcRenderer.invoke('start-firebase-auth'),
    firebaseLogout: (): Promise<void> => ipcRenderer.invoke('firebase-logout'),
    
    // App Control
    quitApplication: (): Promise<void> => ipcRenderer.invoke('quit-application'),
    openExternal: (url: string): Promise<void> => ipcRenderer.invoke('open-external', url),

    // User state listener (used by multiple components)
    onUserStateChanged: (callback: EventListener): void => { ipcRenderer.on('user-state-changed', callback); },
    removeOnUserStateChanged: (callback: EventListener): void => { ipcRenderer.removeListener('user-state-changed', callback); },
  },

  // UI Component specific namespaces
  // src/ui/app/ApiKeyHeader.js
  apiKeyHeader: {
    // Model & Provider Management
    getProviderConfig: (): Promise<ProviderConfig> => ipcRenderer.invoke('model:get-provider-config'),
    // LocalAI integration API
    getLocalAIStatus: (service: string): Promise<any> => ipcRenderer.invoke('localai:get-status', service),
    installLocalAI: (service: string, options?: any): Promise<any> => ipcRenderer.invoke('localai:install', { service, options }),
    startLocalAIService: (service: string): Promise<any> => ipcRenderer.invoke('localai:start-service', service),
    stopLocalAIService: (service: string): Promise<any> => ipcRenderer.invoke('localai:stop-service', service),
    installLocalAIModel: (service: string, modelId: string, options?: any): Promise<any> => ipcRenderer.invoke('localai:install-model', { service, modelId, options }),
    getInstalledModels: (service: string): Promise<any[]> => ipcRenderer.invoke('localai:get-installed-models', service),
    
    // Legacy support (maintained for compatibility)
    getOllamaStatus: (): Promise<any> => ipcRenderer.invoke('localai:get-status', 'ollama'),
    getModelSuggestions: (): Promise<any[]> => ipcRenderer.invoke('ollama:get-model-suggestions'),
    ensureOllamaReady: (): Promise<any> => ipcRenderer.invoke('ollama:ensure-ready'),
    installOllama: (): Promise<any> => ipcRenderer.invoke('localai:install', { service: 'ollama' }),
    startOllamaService: (): Promise<any> => ipcRenderer.invoke('localai:start-service', 'ollama'),
    pullOllamaModel: (modelName: string): Promise<any> => ipcRenderer.invoke('ollama:pull-model', modelName),
    downloadWhisperModel: (modelId: string): Promise<any> => ipcRenderer.invoke('whisper:download-model', modelId),
    validateKey: (data: ApiKeyValidationData): Promise<any> => ipcRenderer.invoke('model:validate-key', data),
    setSelectedModel: (data: ModelSelectionData): Promise<any> => ipcRenderer.invoke('model:set-selected-model', data),
    areProvidersConfigured: (): Promise<boolean> => ipcRenderer.invoke('model:are-providers-configured'),
    
    // Window Management
    getHeaderPosition: (): Promise<WindowBounds> => ipcRenderer.invoke('get-header-position'),
    moveHeaderTo: (x: number, y: number): Promise<void> => ipcRenderer.invoke('move-header-to', x, y),
    
    // Listeners
    // LocalAI integration event listeners
    onLocalAIProgress: (callback: EventListener): void => { ipcRenderer.on('localai:install-progress', callback); },
    removeOnLocalAIProgress: (callback: EventListener): void => { ipcRenderer.removeListener('localai:install-progress', callback); },
    onLocalAIComplete: (callback: EventListener): void => { ipcRenderer.on('localai:installation-complete', callback); },
    removeOnLocalAIComplete: (callback: EventListener): void => { ipcRenderer.removeListener('localai:installation-complete', callback); },
    onLocalAIError: (callback: EventListener): void => { ipcRenderer.on('localai:error-notification', callback); },
    removeOnLocalAIError: (callback: EventListener): void => { ipcRenderer.removeListener('localai:error-notification', callback); },
    onLocalAIModelReady: (callback: EventListener): void => { ipcRenderer.on('localai:model-ready', callback); },
    removeOnLocalAIModelReady: (callback: EventListener): void => { ipcRenderer.removeListener('localai:model-ready', callback); },

    // Remove all listeners (for cleanup)
    removeAllListeners: (): void => {
      // LocalAI integration events
      ipcRenderer.removeAllListeners('localai:install-progress');
      ipcRenderer.removeAllListeners('localai:installation-complete');
      ipcRenderer.removeAllListeners('localai:error-notification');
      ipcRenderer.removeAllListeners('localai:model-ready');
      ipcRenderer.removeAllListeners('localai:service-status-changed');
    }
  },

  // src/ui/app/HeaderController.js
  headerController: {
    // State Management
    sendHeaderStateChanged: (state: string): void => ipcRenderer.send('header-state-changed', state),
    reInitializeModelState: (): Promise<void> => ipcRenderer.invoke('model:re-initialize-state'),
    
    // Window Management
    resizeHeaderWindow: (dimensions: Dimensions): Promise<void> => ipcRenderer.invoke('resize-header-window', dimensions),
    
    // Permissions
    checkSystemPermissions: (): Promise<any> => ipcRenderer.invoke('check-system-permissions'),
    checkPermissionsCompleted: (): Promise<boolean> => ipcRenderer.invoke('check-permissions-completed'),
    
    // Listeners
    onUserStateChanged: (callback: EventListener): void => { ipcRenderer.on('user-state-changed', callback); },
    removeOnUserStateChanged: (callback: EventListener): void => { ipcRenderer.removeListener('user-state-changed', callback); },
    onAuthFailed: (callback: EventListener): void => { ipcRenderer.on('auth-failed', callback); },
    removeOnAuthFailed: (callback: EventListener): void => { ipcRenderer.removeListener('auth-failed', callback); },
    onForceShowApiKeyHeader: (callback: EventListener): void => { ipcRenderer.on('force-show-apikey-header', callback); },
    removeOnForceShowApiKeyHeader: (callback: EventListener): void => { ipcRenderer.removeListener('force-show-apikey-header', callback); },
  },

  // src/ui/app/MainHeader.js
  mainHeader: {
    // Window Management
    getHeaderPosition: (): Promise<WindowBounds> => ipcRenderer.invoke('get-header-position'),
    moveHeaderTo: (x: number, y: number): Promise<void> => ipcRenderer.invoke('move-header-to', x, y),
    sendHeaderAnimationFinished: (state: string): void => ipcRenderer.send('header-animation-finished', state),

    // Settings Window Management
    cancelHideSettingsWindow: (): void => ipcRenderer.send('cancel-hide-settings-window'),
    showSettingsWindow: (): void => ipcRenderer.send('show-settings-window'),
    hideSettingsWindow: (): void => ipcRenderer.send('hide-settings-window'),
    
    sendListenButtonClick: (listenButtonText: string): Promise<any> => ipcRenderer.invoke('listen:changeSession', listenButtonText),
    sendAskButtonClick: (): Promise<any> => ipcRenderer.invoke('ask:toggleAskButton'),
    sendToggleAllWindowsVisibility: (): Promise<any> => ipcRenderer.invoke('shortcut:toggleAllWindowsVisibility'),
    
    // Listeners
    onListenChangeSessionResult: (callback: EventListener): void => { ipcRenderer.on('listen:changeSessionResult', callback); },
    removeOnListenChangeSessionResult: (callback: EventListener): void => { ipcRenderer.removeListener('listen:changeSessionResult', callback); },
    onShortcutsUpdated: (callback: EventListener): void => { ipcRenderer.on('shortcuts-updated', callback); },
    removeOnShortcutsUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('shortcuts-updated', callback); }
  },

  // src/ui/app/PermissionHeader.js
  permissionHeader: {
    // Permission Management
    checkSystemPermissions: (): Promise<any> => ipcRenderer.invoke('check-system-permissions'),
    requestMicrophonePermission: (): Promise<any> => ipcRenderer.invoke('request-microphone-permission'),
    openSystemPreferences: (preference: string): Promise<void> => ipcRenderer.invoke('open-system-preferences', preference),
    markKeychainCompleted: (): Promise<void> => ipcRenderer.invoke('mark-keychain-completed'),
    checkKeychainCompleted: (uid: string): Promise<boolean> => ipcRenderer.invoke('check-keychain-completed', uid),
    initializeEncryptionKey: (): Promise<void> => ipcRenderer.invoke('initialize-encryption-key')
  },

  // src/ui/app/PickleGlassApp.js
  pickleGlassApp: {
    // Listeners
    onClickThroughToggled: (callback: EventListener): void => { ipcRenderer.on('click-through-toggled', callback); },
    removeOnClickThroughToggled: (callback: EventListener): void => { ipcRenderer.removeListener('click-through-toggled', callback); },
    removeAllClickThroughListeners: (): void => { ipcRenderer.removeAllListeners('click-through-toggled'); }
  },

  // src/ui/ask/AskView.js
  askView: {
    // Window Management
    closeAskWindow: (): Promise<void> => ipcRenderer.invoke('ask:closeAskWindow'),
    adjustWindowHeight: (winName: string, height: number): Promise<void> => ipcRenderer.invoke('adjust-window-height', { winName, height }),
    
    // Message Handling
    sendMessage: (text: string): Promise<any> => ipcRenderer.invoke('ask:sendQuestionFromAsk', text),

    // Listeners
    onAskStateUpdate: (callback: EventListener): void => { ipcRenderer.on('ask:stateUpdate', callback); },
    removeOnAskStateUpdate: (callback: EventListener): void => { ipcRenderer.removeListener('ask:stateUpdate', callback); },

    onAskStreamError: (callback: EventListener): void => { ipcRenderer.on('ask-response-stream-error', callback); },
    removeOnAskStreamError: (callback: EventListener): void => { ipcRenderer.removeListener('ask-response-stream-error', callback); },

    onShowTextInput: (callback: EventListener): void => { ipcRenderer.on('ask:showTextInput', callback); },
    removeOnShowTextInput: (callback: EventListener): void => { ipcRenderer.removeListener('ask:showTextInput', callback); },
    
    onScrollResponseUp: (callback: EventListener): void => { ipcRenderer.on('aks:scrollResponseUp', callback); },
    removeOnScrollResponseUp: (callback: EventListener): void => { ipcRenderer.removeListener('aks:scrollResponseUp', callback); },
    onScrollResponseDown: (callback: EventListener): void => { ipcRenderer.on('aks:scrollResponseDown', callback); },
    removeOnScrollResponseDown: (callback: EventListener): void => { ipcRenderer.removeListener('aks:scrollResponseDown', callback); }
  },

  // src/ui/listen/ListenView.js
  listenView: {
    // Window Management
    adjustWindowHeight: (winName: string, height: number): Promise<void> => ipcRenderer.invoke('adjust-window-height', { winName, height }),
    
    // Listeners
    onSessionStateChanged: (callback: EventListener): void => { ipcRenderer.on('session-state-changed', callback); },
    removeOnSessionStateChanged: (callback: EventListener): void => { ipcRenderer.removeListener('session-state-changed', callback); }
  },

  // src/ui/listen/stt/SttView.js
  sttView: {
    // Listeners
    onSttUpdate: (callback: EventListener): void => { ipcRenderer.on('stt-update', callback); },
    removeOnSttUpdate: (callback: EventListener): void => { ipcRenderer.removeListener('stt-update', callback); }
  },

  // src/ui/listen/summary/SummaryView.js
  summaryView: {
    // Message Handling
    sendQuestionFromSummary: (text: string): Promise<any> => ipcRenderer.invoke('ask:sendQuestionFromSummary', text),
    
    // Listeners
    onSummaryUpdate: (callback: EventListener): void => { ipcRenderer.on('summary-update', callback); },
    removeOnSummaryUpdate: (callback: EventListener): void => { ipcRenderer.removeListener('summary-update', callback); },
    removeAllSummaryUpdateListeners: (): void => { ipcRenderer.removeAllListeners('summary-update'); }
  },

  // src/ui/settings/SettingsView.js
  settingsView: {
    // User & Auth
    getCurrentUser: (): Promise<UserRecord> => ipcRenderer.invoke('get-current-user'),
    openPersonalizePage: (): Promise<void> => ipcRenderer.invoke('open-personalize-page'),
    firebaseLogout: (): Promise<void> => ipcRenderer.invoke('firebase-logout'),
    startFirebaseAuth: (): Promise<void> => ipcRenderer.invoke('start-firebase-auth'),

    // Model & Provider Management
    getModelSettings: (): Promise<ModelSettings> => ipcRenderer.invoke('settings:get-model-settings'),
    getProviderConfig: (): Promise<ProviderConfig> => ipcRenderer.invoke('model:get-provider-config'),
    getAllKeys: (): Promise<{ [provider: string]: string }> => ipcRenderer.invoke('model:get-all-keys'),
    getAvailableModels: (type: 'llm' | 'stt'): Promise<AvailableModels[]> => ipcRenderer.invoke('model:get-available-models', type),
    getSelectedModels: (): Promise<SelectedModels> => ipcRenderer.invoke('model:get-selected-models'),
    validateKey: (data: ApiKeyValidationData): Promise<any> => ipcRenderer.invoke('model:validate-key', data),
    saveApiKey: (key: string): Promise<any> => ipcRenderer.invoke('model:save-api-key', key),
    removeApiKey: (provider: string): Promise<boolean> => ipcRenderer.invoke('model:remove-api-key', provider),
    setSelectedModel: (data: ModelSelectionData): Promise<any> => ipcRenderer.invoke('model:set-selected-model', data),
    
    // Ollama Management
    getOllamaStatus: (): Promise<any> => ipcRenderer.invoke('ollama:get-status'),
    ensureOllamaReady: (): Promise<any> => ipcRenderer.invoke('ollama:ensure-ready'),
    shutdownOllama: (graceful: boolean): Promise<any> => ipcRenderer.invoke('ollama:shutdown', graceful),
    
    // Whisper Management
    getWhisperInstalledModels: (): Promise<any[]> => ipcRenderer.invoke('whisper:get-installed-models'),
    downloadWhisperModel: (modelId: string): Promise<any> => ipcRenderer.invoke('whisper:download-model', modelId),
    
    // Settings Management
    getPresets: (): Promise<any[]> => ipcRenderer.invoke('settings:getPresets'),
    getAutoUpdate: (): Promise<boolean> => ipcRenderer.invoke('settings:get-auto-update'),
    setAutoUpdate: (isEnabled: boolean): Promise<void> => ipcRenderer.invoke('settings:set-auto-update', isEnabled),
    getContentProtectionStatus: (): Promise<boolean> => ipcRenderer.invoke('get-content-protection-status'),
    toggleContentProtection: (): Promise<boolean> => ipcRenderer.invoke('toggle-content-protection'),
    getCurrentShortcuts: (): Promise<Keybinds> => ipcRenderer.invoke('settings:getCurrentShortcuts'),
    openShortcutSettingsWindow: (): Promise<any> => ipcRenderer.invoke('shortcut:openShortcutSettingsWindow'),
    
    // Window Management
    moveWindowStep: (direction: string): Promise<void> => ipcRenderer.invoke('move-window-step', direction),
    cancelHideSettingsWindow: (): void => ipcRenderer.send('cancel-hide-settings-window'),
    hideSettingsWindow: (): void => ipcRenderer.send('hide-settings-window'),
    
    // App Control
    quitApplication: (): Promise<void> => ipcRenderer.invoke('quit-application'),
    
    // Progress Tracking
    pullOllamaModel: (modelName: string): Promise<any> => ipcRenderer.invoke('ollama:pull-model', modelName),
    
    // Listeners
    onUserStateChanged: (callback: EventListener): void => { ipcRenderer.on('user-state-changed', callback); },
    removeOnUserStateChanged: (callback: EventListener): void => { ipcRenderer.removeListener('user-state-changed', callback); },
    onSettingsUpdated: (callback: EventListener): void => { ipcRenderer.on('settings-updated', callback); },
    removeOnSettingsUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('settings-updated', callback); },
    onPresetsUpdated: (callback: EventListener): void => { ipcRenderer.on('presets-updated', callback); },
    removeOnPresetsUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('presets-updated', callback); },
    onShortcutsUpdated: (callback: EventListener): void => { ipcRenderer.on('shortcuts-updated', callback); },
    removeOnShortcutsUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('shortcuts-updated', callback); },
    // Integrated LocalAI events
    onLocalAIInstallProgress: (callback: EventListener): void => { ipcRenderer.on('localai:install-progress', callback); },
    removeOnLocalAIInstallProgress: (callback: EventListener): void => { ipcRenderer.removeListener('localai:install-progress', callback); },
    onLocalAIInstallationComplete: (callback: EventListener): void => { ipcRenderer.on('localai:installation-complete', callback); },
    removeOnLocalAIInstallationComplete: (callback: EventListener): void => { ipcRenderer.removeListener('localai:installation-complete', callback); }
  },

  // src/ui/settings/ShortCutSettingsView.js
  shortcutSettingsView: {
    // Shortcut Management
    saveShortcuts: (shortcuts: Keybinds): Promise<any> => ipcRenderer.invoke('shortcut:saveShortcuts', shortcuts),
    getDefaultShortcuts: (): Promise<Keybinds> => ipcRenderer.invoke('shortcut:getDefaultShortcuts'),
    closeShortcutSettingsWindow: (): Promise<any> => ipcRenderer.invoke('shortcut:closeShortcutSettingsWindow'),
    
    // Listeners
    onLoadShortcuts: (callback: EventListener): void => { ipcRenderer.on('shortcut:loadShortcuts', callback); },
    removeOnLoadShortcuts: (callback: EventListener): void => { ipcRenderer.removeListener('shortcut:loadShortcuts', callback); }
  },

  // src/ui/app/content.html inline scripts
  content: {
    // Listeners
    onSettingsWindowHideAnimation: (callback: EventListener): void => { ipcRenderer.on('settings-window-hide-animation', callback); },
    removeOnSettingsWindowHideAnimation: (callback: EventListener): void => { ipcRenderer.removeListener('settings-window-hide-animation', callback); },    
  },

  // src/ui/listen/audioCore/listenCapture.js
  listenCapture: {
    // Audio Management
    sendMicAudioContent: (data: any): Promise<any> => ipcRenderer.invoke('listen:sendMicAudio', data),
    sendSystemAudioContent: (data: any): Promise<any> => ipcRenderer.invoke('listen:sendSystemAudio', data),
    startMacosSystemAudio: (): Promise<any> => ipcRenderer.invoke('listen:startMacosSystemAudio'),
    stopMacosSystemAudio: (): Promise<any> => ipcRenderer.invoke('listen:stopMacosSystemAudio'),
    
    // Session Management
    isSessionActive: (): Promise<boolean> => ipcRenderer.invoke('listen:isSessionActive'),
    
    // Listeners
    onSystemAudioData: (callback: EventListener): void => { ipcRenderer.on('system-audio-data', callback); },
    removeOnSystemAudioData: (callback: EventListener): void => { ipcRenderer.removeListener('system-audio-data', callback); }
  },

  // src/ui/listen/audioCore/renderer.js
  renderer: {
    // Listeners
    onChangeListenCaptureState: (callback: EventListener): void => { ipcRenderer.on('change-listen-capture-state', callback); },
    removeOnChangeListenCaptureState: (callback: EventListener): void => { ipcRenderer.removeListener('change-listen-capture-state', callback); }
  },

  // Team Management APIs
  team: {
    // Team Operations
    createTeam: (teamData: TeamData): Promise<any> => ipcRenderer.invoke('team:create', teamData),
    getUserTeams: (): Promise<any[]> => ipcRenderer.invoke('team:get-user-teams'),
    getTeamDetails: (teamId: string): Promise<any> => ipcRenderer.invoke('team:get-details', teamId),
    updateTeam: (teamId: string, updates: any): Promise<any> => ipcRenderer.invoke('team:update', { teamId, updates }),
    deleteTeam: (teamId: string): Promise<any> => ipcRenderer.invoke('team:delete', teamId),
    
    // Member Management
    getTeamMembers: (teamId: string): Promise<any[]> => ipcRenderer.invoke('team:get-members', teamId),
    inviteMember: (teamId: string, email: string, role: string): Promise<any> => ipcRenderer.invoke('team:invite-member', { teamId, email, role }),
    updateMemberRole: (teamId: string, memberId: string, newRole: string): Promise<any> => ipcRenderer.invoke('team:update-member-role', { teamId, memberId, newRole }),
    removeMember: (teamId: string, memberId: string): Promise<any> => ipcRenderer.invoke('team:remove-member', { teamId, memberId }),
    
    // Invitations
    getInvitations: (teamId: string): Promise<any[]> => ipcRenderer.invoke('team:get-invitations', teamId),
    acceptInvitation: (invitationId: string): Promise<any> => ipcRenderer.invoke('team:accept-invitation', invitationId),
    rejectInvitation: (invitationId: string): Promise<any> => ipcRenderer.invoke('team:reject-invitation', invitationId),
    
    // Permissions
    checkPermission: (teamId: string, resource: string, action: string, resourceId?: string): Promise<boolean> => ipcRenderer.invoke('team:check-permission', { teamId, resource, action, resourceId }),
    getUserPermissions: (teamId: string): Promise<any> => ipcRenderer.invoke('team:get-user-permissions', teamId),
    
    // Analytics
    getAnalytics: (teamId: string, options?: any): Promise<any> => ipcRenderer.invoke('team:get-analytics', { teamId, options }),
    trackActivity: (teamId: string, activity: any): Promise<any> => ipcRenderer.invoke('team:track-activity', { teamId, activity }),
    
    // Team Switching
    switchTeam: (teamId: string): Promise<any> => ipcRenderer.invoke('team:switch', teamId),
    getCurrentTeam: (): Promise<any> => ipcRenderer.invoke('team:get-current'),
    
    // Utility
    searchTeams: (query: string, filters?: any): Promise<any[]> => ipcRenderer.invoke('team:search', { query, filters }),
    getStatistics: (teamId: string): Promise<any> => ipcRenderer.invoke('team:get-statistics', teamId),
    
    // Event Listeners
    onTeamCreated: (callback: EventListener): void => { ipcRenderer.on('team:created', callback); },
    onTeamUpdated: (callback: EventListener): void => { ipcRenderer.on('team:updated', callback); },
    onTeamDeleted: (callback: EventListener): void => { ipcRenderer.on('team:deleted', callback); },
    onMemberInvited: (callback: EventListener): void => { ipcRenderer.on('team:member-invited', callback); },
    onMemberRoleUpdated: (callback: EventListener): void => { ipcRenderer.on('team:member-role-updated', callback); },
    onMemberRemoved: (callback: EventListener): void => { ipcRenderer.on('team:member-removed', callback); },
    onInvitationAccepted: (callback: EventListener): void => { ipcRenderer.on('team:invitation-accepted', callback); },
    onInvitationRejected: (callback: EventListener): void => { ipcRenderer.on('team:invitation-rejected', callback); },
    onTeamSwitched: (callback: EventListener): void => { ipcRenderer.on('team:switched', callback); },
    
    // Remove Listeners
    removeOnTeamCreated: (callback: EventListener): void => { ipcRenderer.removeListener('team:created', callback); },
    removeOnTeamUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('team:updated', callback); },
    removeOnTeamDeleted: (callback: EventListener): void => { ipcRenderer.removeListener('team:deleted', callback); },
    removeOnMemberInvited: (callback: EventListener): void => { ipcRenderer.removeListener('team:member-invited', callback); },
    removeOnMemberRoleUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('team:member-role-updated', callback); },
    removeOnMemberRemoved: (callback: EventListener): void => { ipcRenderer.removeListener('team:member-removed', callback); },
    removeOnInvitationAccepted: (callback: EventListener): void => { ipcRenderer.removeListener('team:invitation-accepted', callback); },
    removeOnInvitationRejected: (callback: EventListener): void => { ipcRenderer.removeListener('team:invitation-rejected', callback); },
    removeOnTeamSwitched: (callback: EventListener): void => { ipcRenderer.removeListener('team:switched', callback); }
  },

  // Real-time Collaboration APIs
  collaboration: {
    // Session Collaboration
    shareSession: (sessionId: string, teamId: string, participantIds: string[], permissions: any): Promise<any> => ipcRenderer.invoke('collaboration:share-session', { sessionId, teamId, participantIds, permissions }),
    joinSession: (collaborationId: string): Promise<any> => ipcRenderer.invoke('collaboration:join-session', collaborationId),
    leaveSession: (collaborationId: string): Promise<any> => ipcRenderer.invoke('collaboration:leave-session', collaborationId),
    getActiveSessions: (teamId: string): Promise<any[]> => ipcRenderer.invoke('collaboration:get-active-sessions', teamId),
    endSession: (collaborationId: string): Promise<any> => ipcRenderer.invoke('collaboration:end-session', collaborationId),
    
    // Collaborative Notes
    createNote: (sessionId: string, teamId: string, noteData: any): Promise<any> => ipcRenderer.invoke('collaboration:create-note', { sessionId, teamId, noteData }),
    updateNote: (noteId: string, updates: any): Promise<any> => ipcRenderer.invoke('collaboration:update-note', { noteId, updates }),
    getSessionNotes: (sessionId: string, teamId: string): Promise<any[]> => ipcRenderer.invoke('collaboration:get-session-notes', { sessionId, teamId }),
    
    // WebSocket Management
    connectWebSocket: (connectionInfo: ConnectionInfo): Promise<any> => ipcRenderer.invoke('collaboration:connect-websocket', connectionInfo),
    joinRoom: (roomId: string, permissions: RoomPermissions): Promise<any> => ipcRenderer.invoke('collaboration:join-room', { roomId, permissions }),
    leaveRoom: (roomId: string): Promise<any> => ipcRenderer.invoke('collaboration:leave-room', roomId),
    sendRoomMessage: (roomId: string, message: any): Promise<any> => ipcRenderer.invoke('collaboration:send-room-message', { roomId, message }),
    broadcastToTeam: (teamId: string, message: any, excludeUsers?: string[]): Promise<any> => ipcRenderer.invoke('collaboration:broadcast-to-team', { teamId, message, excludeUsers }),
    
    // Presence Management
    updatePresence: (teamId: string, status: string, metadata?: any): Promise<any> => ipcRenderer.invoke('collaboration:update-presence', { teamId, status, metadata }),
    getTeamPresence: (teamId: string): Promise<any> => ipcRenderer.invoke('collaboration:get-team-presence', teamId),
    
    // Session Management
    getUserSessions: (teamId: string): Promise<any[]> => ipcRenderer.invoke('collaboration:get-user-sessions', teamId),
    syncSessionData: (sessionId: string, syncData: any): Promise<any> => ipcRenderer.invoke('collaboration:sync-session-data', { sessionId, syncData }),
    
    // Statistics and Monitoring
    getStatistics: (teamId: string): Promise<any> => ipcRenderer.invoke('collaboration:get-statistics', teamId),
    handleError: (errorData: any): Promise<any> => ipcRenderer.invoke('collaboration:handle-error', errorData),
    cleanup: (): Promise<any> => ipcRenderer.invoke('collaboration:cleanup'),
    
    // Event Listeners - Session Events
    onSessionShared: (callback: EventListener): void => { ipcRenderer.on('collaboration:session-shared', callback); },
    onParticipantJoined: (callback: EventListener): void => { ipcRenderer.on('collaboration:participant-joined', callback); },
    onParticipantLeft: (callback: EventListener): void => { ipcRenderer.on('collaboration:participant-left', callback); },
    onSessionEnded: (callback: EventListener): void => { ipcRenderer.on('collaboration:session-ended', callback); },
    onSessionSynced: (callback: EventListener): void => { ipcRenderer.on('collaboration:session-synced', callback); },
    
    // Event Listeners - Note Events
    onNoteCreated: (callback: EventListener): void => { ipcRenderer.on('collaboration:note-created', callback); },
    onNoteUpdated: (callback: EventListener): void => { ipcRenderer.on('collaboration:note-updated', callback); },
    
    // Event Listeners - Room Events
    onRoomJoined: (callback: EventListener): void => { ipcRenderer.on('collaboration:room-joined', callback); },
    onRoomLeft: (callback: EventListener): void => { ipcRenderer.on('collaboration:room-left', callback); },
    onWebSocketMessage: (callback: EventListener): void => { ipcRenderer.on('collaboration:websocket-message', callback); },
    
    // Event Listeners - Presence Events
    onPresenceUpdated: (callback: EventListener): void => { ipcRenderer.on('collaboration:presence-updated', callback); },
    onPresenceChanged: (callback: EventListener): void => { ipcRenderer.on('collaboration:presence-changed', callback); },
    
    // Remove Listeners - Session Events
    removeOnSessionShared: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:session-shared', callback); },
    removeOnParticipantJoined: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:participant-joined', callback); },
    removeOnParticipantLeft: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:participant-left', callback); },
    removeOnSessionEnded: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:session-ended', callback); },
    removeOnSessionSynced: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:session-synced', callback); },
    
    // Remove Listeners - Note Events
    removeOnNoteCreated: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:note-created', callback); },
    removeOnNoteUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:note-updated', callback); },
    
    // Remove Listeners - Room Events
    removeOnRoomJoined: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:room-joined', callback); },
    removeOnRoomLeft: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:room-left', callback); },
    removeOnWebSocketMessage: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:websocket-message', callback); },
    
    // Remove Listeners - Presence Events
    removeOnPresenceUpdated: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:presence-updated', callback); },
    removeOnPresenceChanged: (callback: EventListener): void => { ipcRenderer.removeListener('collaboration:presence-changed', callback); }
  },

  // New React Components API - Unified interface for type-safe IPC
  electronAPI: {
    ipcRenderer: {
      invoke: (channel: IPCChannel, ...args: any[]): Promise<any> => ipcRenderer.invoke(channel, ...args),
      on: (channel: IPCChannel, listener: (event: IpcRendererEvent, ...args: any[]) => void): void => { ipcRenderer.on(channel, listener); },
      off: (channel: IPCChannel, listener: (event: IpcRendererEvent, ...args: any[]) => void): void => { ipcRenderer.removeListener(channel, listener); },
      removeAllListeners: (channel: IPCChannel): void => { ipcRenderer.removeAllListeners(channel); },
      send: (channel: IPCChannel, ...args: any[]): void => ipcRenderer.send(channel, ...args)
    },
    platform: process.platform
  },

  // For direct window management from React components
  mindStreamApp: {
    // Window controls
    onClickThroughToggled: (callback: EventListener): void => { ipcRenderer.on('click-through-toggled', callback); },
    removeClickThroughListener: (callback: EventListener): void => { ipcRenderer.removeListener('click-through-toggled', callback); }
  },

  // Team view integration
  teamView: {
    onTeamStateChanged: (callback: EventListener): void => { ipcRenderer.on('team-context-changed', callback); },
    onShowTeamCreationWizard: (callback: EventListener): void => { ipcRenderer.on('show-team-wizard', callback); },
    removeTeamStateListener: (callback: EventListener): void => { ipcRenderer.removeListener('team-context-changed', callback); },
    removeTeamWizardListener: (callback: EventListener): void => { ipcRenderer.removeListener('show-team-wizard', callback); }
  }
};

// Expose the API to the renderer process
contextBridge.exposeInMainWorld('api', api);

// Export types for use in renderer processes
export type {
  PlatformInfo,
  UserRecord,
  Dimensions,
  Position,
  WindowBounds,
  EventListener,
  IPCChannel,
  Keybinds,
  ModelSettings,
  ProviderConfig,
  AvailableModels,
  SelectedModels,
  ApiKeyValidationData,
  ModelSelectionData,
  TeamData,
  TeamUpdateData,
  CollaborationSessionData,
  NoteCreationData,
  ConnectionInfo,
  RoomPermissions
};