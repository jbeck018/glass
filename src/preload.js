"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
// src/preload.ts
const electron_1 = require("electron");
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
    },
    // Common utilities used across multiple components
    common: {
        // User & Auth
        getCurrentUser: () => electron_1.ipcRenderer.invoke('get-current-user'),
        startFirebaseAuth: () => electron_1.ipcRenderer.invoke('start-firebase-auth'),
        firebaseLogout: () => electron_1.ipcRenderer.invoke('firebase-logout'),
        // App Control
        quitApplication: () => electron_1.ipcRenderer.invoke('quit-application'),
        openExternal: (url) => electron_1.ipcRenderer.invoke('open-external', url),
        // User state listener (used by multiple components)
        onUserStateChanged: (callback) => electron_1.ipcRenderer.on('user-state-changed', callback),
        removeOnUserStateChanged: (callback) => electron_1.ipcRenderer.removeListener('user-state-changed', callback),
    },
    // UI Component specific namespaces
    // src/ui/app/ApiKeyHeader.js
    apiKeyHeader: {
        // Model & Provider Management
        getProviderConfig: () => electron_1.ipcRenderer.invoke('model:get-provider-config'),
        // LocalAI integration API
        getLocalAIStatus: (service) => electron_1.ipcRenderer.invoke('localai:get-status', service),
        installLocalAI: (service, options) => electron_1.ipcRenderer.invoke('localai:install', { service, options }),
        startLocalAIService: (service) => electron_1.ipcRenderer.invoke('localai:start-service', service),
        stopLocalAIService: (service) => electron_1.ipcRenderer.invoke('localai:stop-service', service),
        installLocalAIModel: (service, modelId, options) => electron_1.ipcRenderer.invoke('localai:install-model', { service, modelId, options }),
        getInstalledModels: (service) => electron_1.ipcRenderer.invoke('localai:get-installed-models', service),
        // Legacy support (maintained for compatibility)
        getOllamaStatus: () => electron_1.ipcRenderer.invoke('localai:get-status', 'ollama'),
        getModelSuggestions: () => electron_1.ipcRenderer.invoke('ollama:get-model-suggestions'),
        ensureOllamaReady: () => electron_1.ipcRenderer.invoke('ollama:ensure-ready'),
        installOllama: () => electron_1.ipcRenderer.invoke('localai:install', { service: 'ollama' }),
        startOllamaService: () => electron_1.ipcRenderer.invoke('localai:start-service', 'ollama'),
        pullOllamaModel: (modelName) => electron_1.ipcRenderer.invoke('ollama:pull-model', modelName),
        downloadWhisperModel: (modelId) => electron_1.ipcRenderer.invoke('whisper:download-model', modelId),
        validateKey: (data) => electron_1.ipcRenderer.invoke('model:validate-key', data),
        setSelectedModel: (data) => electron_1.ipcRenderer.invoke('model:set-selected-model', data),
        areProvidersConfigured: () => electron_1.ipcRenderer.invoke('model:are-providers-configured'),
        // Window Management
        getHeaderPosition: () => electron_1.ipcRenderer.invoke('get-header-position'),
        moveHeaderTo: (x, y) => electron_1.ipcRenderer.invoke('move-header-to', x, y),
        // Listeners
        // LocalAI integration event listeners
        onLocalAIProgress: (callback) => electron_1.ipcRenderer.on('localai:install-progress', callback),
        removeOnLocalAIProgress: (callback) => electron_1.ipcRenderer.removeListener('localai:install-progress', callback),
        onLocalAIComplete: (callback) => electron_1.ipcRenderer.on('localai:installation-complete', callback),
        removeOnLocalAIComplete: (callback) => electron_1.ipcRenderer.removeListener('localai:installation-complete', callback),
        onLocalAIError: (callback) => electron_1.ipcRenderer.on('localai:error-notification', callback),
        removeOnLocalAIError: (callback) => electron_1.ipcRenderer.removeListener('localai:error-notification', callback),
        onLocalAIModelReady: (callback) => electron_1.ipcRenderer.on('localai:model-ready', callback),
        removeOnLocalAIModelReady: (callback) => electron_1.ipcRenderer.removeListener('localai:model-ready', callback),
        // Remove all listeners (for cleanup)
        removeAllListeners: () => {
            // LocalAI integration events
            electron_1.ipcRenderer.removeAllListeners('localai:install-progress');
            electron_1.ipcRenderer.removeAllListeners('localai:installation-complete');
            electron_1.ipcRenderer.removeAllListeners('localai:error-notification');
            electron_1.ipcRenderer.removeAllListeners('localai:model-ready');
            electron_1.ipcRenderer.removeAllListeners('localai:service-status-changed');
        }
    },
    // src/ui/app/HeaderController.js
    headerController: {
        // State Management
        sendHeaderStateChanged: (state) => electron_1.ipcRenderer.send('header-state-changed', state),
        reInitializeModelState: () => electron_1.ipcRenderer.invoke('model:re-initialize-state'),
        // Window Management
        resizeHeaderWindow: (dimensions) => electron_1.ipcRenderer.invoke('resize-header-window', dimensions),
        // Permissions
        checkSystemPermissions: () => electron_1.ipcRenderer.invoke('check-system-permissions'),
        checkPermissionsCompleted: () => electron_1.ipcRenderer.invoke('check-permissions-completed'),
        // Listeners
        onUserStateChanged: (callback) => electron_1.ipcRenderer.on('user-state-changed', callback),
        removeOnUserStateChanged: (callback) => electron_1.ipcRenderer.removeListener('user-state-changed', callback),
        onAuthFailed: (callback) => electron_1.ipcRenderer.on('auth-failed', callback),
        removeOnAuthFailed: (callback) => electron_1.ipcRenderer.removeListener('auth-failed', callback),
        onForceShowApiKeyHeader: (callback) => electron_1.ipcRenderer.on('force-show-apikey-header', callback),
        removeOnForceShowApiKeyHeader: (callback) => electron_1.ipcRenderer.removeListener('force-show-apikey-header', callback),
    },
    // src/ui/app/MainHeader.js
    mainHeader: {
        // Window Management
        getHeaderPosition: () => electron_1.ipcRenderer.invoke('get-header-position'),
        moveHeaderTo: (x, y) => electron_1.ipcRenderer.invoke('move-header-to', x, y),
        sendHeaderAnimationFinished: (state) => electron_1.ipcRenderer.send('header-animation-finished', state),
        // Settings Window Management
        cancelHideSettingsWindow: () => electron_1.ipcRenderer.send('cancel-hide-settings-window'),
        showSettingsWindow: () => electron_1.ipcRenderer.send('show-settings-window'),
        hideSettingsWindow: () => electron_1.ipcRenderer.send('hide-settings-window'),
        sendListenButtonClick: (listenButtonText) => electron_1.ipcRenderer.invoke('listen:changeSession', listenButtonText),
        sendAskButtonClick: () => electron_1.ipcRenderer.invoke('ask:toggleAskButton'),
        sendToggleAllWindowsVisibility: () => electron_1.ipcRenderer.invoke('shortcut:toggleAllWindowsVisibility'),
        // Listeners
        onListenChangeSessionResult: (callback) => electron_1.ipcRenderer.on('listen:changeSessionResult', callback),
        removeOnListenChangeSessionResult: (callback) => electron_1.ipcRenderer.removeListener('listen:changeSessionResult', callback),
        onShortcutsUpdated: (callback) => electron_1.ipcRenderer.on('shortcuts-updated', callback),
        removeOnShortcutsUpdated: (callback) => electron_1.ipcRenderer.removeListener('shortcuts-updated', callback)
    },
    // src/ui/app/PermissionHeader.js
    permissionHeader: {
        // Permission Management
        checkSystemPermissions: () => electron_1.ipcRenderer.invoke('check-system-permissions'),
        requestMicrophonePermission: () => electron_1.ipcRenderer.invoke('request-microphone-permission'),
        openSystemPreferences: (preference) => electron_1.ipcRenderer.invoke('open-system-preferences', preference),
        markKeychainCompleted: () => electron_1.ipcRenderer.invoke('mark-keychain-completed'),
        checkKeychainCompleted: (uid) => electron_1.ipcRenderer.invoke('check-keychain-completed', uid),
        initializeEncryptionKey: () => electron_1.ipcRenderer.invoke('initialize-encryption-key')
    },
    // src/ui/app/PickleGlassApp.js
    pickleGlassApp: {
        // Listeners
        onClickThroughToggled: (callback) => electron_1.ipcRenderer.on('click-through-toggled', callback),
        removeOnClickThroughToggled: (callback) => electron_1.ipcRenderer.removeListener('click-through-toggled', callback),
        removeAllClickThroughListeners: () => electron_1.ipcRenderer.removeAllListeners('click-through-toggled')
    },
    // src/ui/ask/AskView.js
    askView: {
        // Window Management
        closeAskWindow: () => electron_1.ipcRenderer.invoke('ask:closeAskWindow'),
        adjustWindowHeight: (winName, height) => electron_1.ipcRenderer.invoke('adjust-window-height', { winName, height }),
        // Message Handling
        sendMessage: (text) => electron_1.ipcRenderer.invoke('ask:sendQuestionFromAsk', text),
        // Listeners
        onAskStateUpdate: (callback) => electron_1.ipcRenderer.on('ask:stateUpdate', callback),
        removeOnAskStateUpdate: (callback) => electron_1.ipcRenderer.removeListener('ask:stateUpdate', callback),
        onAskStreamError: (callback) => electron_1.ipcRenderer.on('ask-response-stream-error', callback),
        removeOnAskStreamError: (callback) => electron_1.ipcRenderer.removeListener('ask-response-stream-error', callback),
        onShowTextInput: (callback) => electron_1.ipcRenderer.on('ask:showTextInput', callback),
        removeOnShowTextInput: (callback) => electron_1.ipcRenderer.removeListener('ask:showTextInput', callback),
        onScrollResponseUp: (callback) => electron_1.ipcRenderer.on('aks:scrollResponseUp', callback),
        removeOnScrollResponseUp: (callback) => electron_1.ipcRenderer.removeListener('aks:scrollResponseUp', callback),
        onScrollResponseDown: (callback) => electron_1.ipcRenderer.on('aks:scrollResponseDown', callback),
        removeOnScrollResponseDown: (callback) => electron_1.ipcRenderer.removeListener('aks:scrollResponseDown', callback)
    },
    // src/ui/listen/ListenView.js
    listenView: {
        // Window Management
        adjustWindowHeight: (winName, height) => electron_1.ipcRenderer.invoke('adjust-window-height', { winName, height }),
        // Listeners
        onSessionStateChanged: (callback) => electron_1.ipcRenderer.on('session-state-changed', callback),
        removeOnSessionStateChanged: (callback) => electron_1.ipcRenderer.removeListener('session-state-changed', callback)
    },
    // src/ui/listen/stt/SttView.js
    sttView: {
        // Listeners
        onSttUpdate: (callback) => electron_1.ipcRenderer.on('stt-update', callback),
        removeOnSttUpdate: (callback) => electron_1.ipcRenderer.removeListener('stt-update', callback)
    },
    // src/ui/listen/summary/SummaryView.js
    summaryView: {
        // Message Handling
        sendQuestionFromSummary: (text) => electron_1.ipcRenderer.invoke('ask:sendQuestionFromSummary', text),
        // Listeners
        onSummaryUpdate: (callback) => electron_1.ipcRenderer.on('summary-update', callback),
        removeOnSummaryUpdate: (callback) => electron_1.ipcRenderer.removeListener('summary-update', callback),
        removeAllSummaryUpdateListeners: () => electron_1.ipcRenderer.removeAllListeners('summary-update')
    },
    // src/ui/settings/SettingsView.js
    settingsView: {
        // User & Auth
        getCurrentUser: () => electron_1.ipcRenderer.invoke('get-current-user'),
        openPersonalizePage: () => electron_1.ipcRenderer.invoke('open-personalize-page'),
        firebaseLogout: () => electron_1.ipcRenderer.invoke('firebase-logout'),
        startFirebaseAuth: () => electron_1.ipcRenderer.invoke('start-firebase-auth'),
        // Model & Provider Management
        getModelSettings: () => electron_1.ipcRenderer.invoke('settings:get-model-settings'),
        getProviderConfig: () => electron_1.ipcRenderer.invoke('model:get-provider-config'),
        getAllKeys: () => electron_1.ipcRenderer.invoke('model:get-all-keys'),
        getAvailableModels: (type) => electron_1.ipcRenderer.invoke('model:get-available-models', type),
        getSelectedModels: () => electron_1.ipcRenderer.invoke('model:get-selected-models'),
        validateKey: (data) => electron_1.ipcRenderer.invoke('model:validate-key', data),
        saveApiKey: (key) => electron_1.ipcRenderer.invoke('model:save-api-key', key),
        removeApiKey: (provider) => electron_1.ipcRenderer.invoke('model:remove-api-key', provider),
        setSelectedModel: (data) => electron_1.ipcRenderer.invoke('model:set-selected-model', data),
        // Ollama Management
        getOllamaStatus: () => electron_1.ipcRenderer.invoke('ollama:get-status'),
        ensureOllamaReady: () => electron_1.ipcRenderer.invoke('ollama:ensure-ready'),
        shutdownOllama: (graceful) => electron_1.ipcRenderer.invoke('ollama:shutdown', graceful),
        // Whisper Management
        getWhisperInstalledModels: () => electron_1.ipcRenderer.invoke('whisper:get-installed-models'),
        downloadWhisperModel: (modelId) => electron_1.ipcRenderer.invoke('whisper:download-model', modelId),
        // Settings Management
        getPresets: () => electron_1.ipcRenderer.invoke('settings:getPresets'),
        getAutoUpdate: () => electron_1.ipcRenderer.invoke('settings:get-auto-update'),
        setAutoUpdate: (isEnabled) => electron_1.ipcRenderer.invoke('settings:set-auto-update', isEnabled),
        getContentProtectionStatus: () => electron_1.ipcRenderer.invoke('get-content-protection-status'),
        toggleContentProtection: () => electron_1.ipcRenderer.invoke('toggle-content-protection'),
        getCurrentShortcuts: () => electron_1.ipcRenderer.invoke('settings:getCurrentShortcuts'),
        openShortcutSettingsWindow: () => electron_1.ipcRenderer.invoke('shortcut:openShortcutSettingsWindow'),
        // Window Management
        moveWindowStep: (direction) => electron_1.ipcRenderer.invoke('move-window-step', direction),
        cancelHideSettingsWindow: () => electron_1.ipcRenderer.send('cancel-hide-settings-window'),
        hideSettingsWindow: () => electron_1.ipcRenderer.send('hide-settings-window'),
        // App Control
        quitApplication: () => electron_1.ipcRenderer.invoke('quit-application'),
        // Progress Tracking
        pullOllamaModel: (modelName) => electron_1.ipcRenderer.invoke('ollama:pull-model', modelName),
        // Listeners
        onUserStateChanged: (callback) => electron_1.ipcRenderer.on('user-state-changed', callback),
        removeOnUserStateChanged: (callback) => electron_1.ipcRenderer.removeListener('user-state-changed', callback),
        onSettingsUpdated: (callback) => electron_1.ipcRenderer.on('settings-updated', callback),
        removeOnSettingsUpdated: (callback) => electron_1.ipcRenderer.removeListener('settings-updated', callback),
        onPresetsUpdated: (callback) => electron_1.ipcRenderer.on('presets-updated', callback),
        removeOnPresetsUpdated: (callback) => electron_1.ipcRenderer.removeListener('presets-updated', callback),
        onShortcutsUpdated: (callback) => electron_1.ipcRenderer.on('shortcuts-updated', callback),
        removeOnShortcutsUpdated: (callback) => electron_1.ipcRenderer.removeListener('shortcuts-updated', callback),
        // Integrated LocalAI events
        onLocalAIInstallProgress: (callback) => electron_1.ipcRenderer.on('localai:install-progress', callback),
        removeOnLocalAIInstallProgress: (callback) => electron_1.ipcRenderer.removeListener('localai:install-progress', callback),
        onLocalAIInstallationComplete: (callback) => electron_1.ipcRenderer.on('localai:installation-complete', callback),
        removeOnLocalAIInstallationComplete: (callback) => electron_1.ipcRenderer.removeListener('localai:installation-complete', callback)
    },
    // src/ui/settings/ShortCutSettingsView.js
    shortcutSettingsView: {
        // Shortcut Management
        saveShortcuts: (shortcuts) => electron_1.ipcRenderer.invoke('shortcut:saveShortcuts', shortcuts),
        getDefaultShortcuts: () => electron_1.ipcRenderer.invoke('shortcut:getDefaultShortcuts'),
        closeShortcutSettingsWindow: () => electron_1.ipcRenderer.invoke('shortcut:closeShortcutSettingsWindow'),
        // Listeners
        onLoadShortcuts: (callback) => electron_1.ipcRenderer.on('shortcut:loadShortcuts', callback),
        removeOnLoadShortcuts: (callback) => electron_1.ipcRenderer.removeListener('shortcut:loadShortcuts', callback)
    },
    // src/ui/app/content.html inline scripts
    content: {
        // Listeners
        onSettingsWindowHideAnimation: (callback) => electron_1.ipcRenderer.on('settings-window-hide-animation', callback),
        removeOnSettingsWindowHideAnimation: (callback) => electron_1.ipcRenderer.removeListener('settings-window-hide-animation', callback),
    },
    // src/ui/listen/audioCore/listenCapture.js
    listenCapture: {
        // Audio Management
        sendMicAudioContent: (data) => electron_1.ipcRenderer.invoke('listen:sendMicAudio', data),
        sendSystemAudioContent: (data) => electron_1.ipcRenderer.invoke('listen:sendSystemAudio', data),
        startMacosSystemAudio: () => electron_1.ipcRenderer.invoke('listen:startMacosSystemAudio'),
        stopMacosSystemAudio: () => electron_1.ipcRenderer.invoke('listen:stopMacosSystemAudio'),
        // Session Management
        isSessionActive: () => electron_1.ipcRenderer.invoke('listen:isSessionActive'),
        // Listeners
        onSystemAudioData: (callback) => electron_1.ipcRenderer.on('system-audio-data', callback),
        removeOnSystemAudioData: (callback) => electron_1.ipcRenderer.removeListener('system-audio-data', callback)
    },
    // src/ui/listen/audioCore/renderer.js
    renderer: {
        // Listeners
        onChangeListenCaptureState: (callback) => electron_1.ipcRenderer.on('change-listen-capture-state', callback),
        removeOnChangeListenCaptureState: (callback) => electron_1.ipcRenderer.removeListener('change-listen-capture-state', callback)
    },
    // Team Management APIs
    team: {
        // Team Operations
        createTeam: (teamData) => electron_1.ipcRenderer.invoke('team:create', teamData),
        getUserTeams: () => electron_1.ipcRenderer.invoke('team:get-user-teams'),
        getTeamDetails: (teamId) => electron_1.ipcRenderer.invoke('team:get-details', teamId),
        updateTeam: (teamId, updates) => electron_1.ipcRenderer.invoke('team:update', { teamId, updates }),
        deleteTeam: (teamId) => electron_1.ipcRenderer.invoke('team:delete', teamId),
        // Member Management
        getTeamMembers: (teamId) => electron_1.ipcRenderer.invoke('team:get-members', teamId),
        inviteMember: (teamId, email, role) => electron_1.ipcRenderer.invoke('team:invite-member', { teamId, email, role }),
        updateMemberRole: (teamId, memberId, newRole) => electron_1.ipcRenderer.invoke('team:update-member-role', { teamId, memberId, newRole }),
        removeMember: (teamId, memberId) => electron_1.ipcRenderer.invoke('team:remove-member', { teamId, memberId }),
        // Invitations
        getInvitations: (teamId) => electron_1.ipcRenderer.invoke('team:get-invitations', teamId),
        acceptInvitation: (invitationId) => electron_1.ipcRenderer.invoke('team:accept-invitation', invitationId),
        rejectInvitation: (invitationId) => electron_1.ipcRenderer.invoke('team:reject-invitation', invitationId),
        // Permissions
        checkPermission: (teamId, resource, action, resourceId) => electron_1.ipcRenderer.invoke('team:check-permission', { teamId, resource, action, resourceId }),
        getUserPermissions: (teamId) => electron_1.ipcRenderer.invoke('team:get-user-permissions', teamId),
        // Analytics
        getAnalytics: (teamId, options) => electron_1.ipcRenderer.invoke('team:get-analytics', { teamId, options }),
        trackActivity: (teamId, activity) => electron_1.ipcRenderer.invoke('team:track-activity', { teamId, activity }),
        // Team Switching
        switchTeam: (teamId) => electron_1.ipcRenderer.invoke('team:switch', teamId),
        getCurrentTeam: () => electron_1.ipcRenderer.invoke('team:get-current'),
        // Utility
        searchTeams: (query, filters) => electron_1.ipcRenderer.invoke('team:search', { query, filters }),
        getStatistics: (teamId) => electron_1.ipcRenderer.invoke('team:get-statistics', teamId),
        // Event Listeners
        onTeamCreated: (callback) => electron_1.ipcRenderer.on('team:created', callback),
        onTeamUpdated: (callback) => electron_1.ipcRenderer.on('team:updated', callback),
        onTeamDeleted: (callback) => electron_1.ipcRenderer.on('team:deleted', callback),
        onMemberInvited: (callback) => electron_1.ipcRenderer.on('team:member-invited', callback),
        onMemberRoleUpdated: (callback) => electron_1.ipcRenderer.on('team:member-role-updated', callback),
        onMemberRemoved: (callback) => electron_1.ipcRenderer.on('team:member-removed', callback),
        onInvitationAccepted: (callback) => electron_1.ipcRenderer.on('team:invitation-accepted', callback),
        onInvitationRejected: (callback) => electron_1.ipcRenderer.on('team:invitation-rejected', callback),
        onTeamSwitched: (callback) => electron_1.ipcRenderer.on('team:switched', callback),
        // Remove Listeners
        removeOnTeamCreated: (callback) => electron_1.ipcRenderer.removeListener('team:created', callback),
        removeOnTeamUpdated: (callback) => electron_1.ipcRenderer.removeListener('team:updated', callback),
        removeOnTeamDeleted: (callback) => electron_1.ipcRenderer.removeListener('team:deleted', callback),
        removeOnMemberInvited: (callback) => electron_1.ipcRenderer.removeListener('team:member-invited', callback),
        removeOnMemberRoleUpdated: (callback) => electron_1.ipcRenderer.removeListener('team:member-role-updated', callback),
        removeOnMemberRemoved: (callback) => electron_1.ipcRenderer.removeListener('team:member-removed', callback),
        removeOnInvitationAccepted: (callback) => electron_1.ipcRenderer.removeListener('team:invitation-accepted', callback),
        removeOnInvitationRejected: (callback) => electron_1.ipcRenderer.removeListener('team:invitation-rejected', callback),
        removeOnTeamSwitched: (callback) => electron_1.ipcRenderer.removeListener('team:switched', callback)
    },
    // Real-time Collaboration APIs
    collaboration: {
        // Session Collaboration
        shareSession: (sessionId, teamId, participantIds, permissions) => electron_1.ipcRenderer.invoke('collaboration:share-session', { sessionId, teamId, participantIds, permissions }),
        joinSession: (collaborationId) => electron_1.ipcRenderer.invoke('collaboration:join-session', collaborationId),
        leaveSession: (collaborationId) => electron_1.ipcRenderer.invoke('collaboration:leave-session', collaborationId),
        getActiveSessions: (teamId) => electron_1.ipcRenderer.invoke('collaboration:get-active-sessions', teamId),
        endSession: (collaborationId) => electron_1.ipcRenderer.invoke('collaboration:end-session', collaborationId),
        // Collaborative Notes
        createNote: (sessionId, teamId, noteData) => electron_1.ipcRenderer.invoke('collaboration:create-note', { sessionId, teamId, noteData }),
        updateNote: (noteId, updates) => electron_1.ipcRenderer.invoke('collaboration:update-note', { noteId, updates }),
        getSessionNotes: (sessionId, teamId) => electron_1.ipcRenderer.invoke('collaboration:get-session-notes', { sessionId, teamId }),
        // WebSocket Management
        connectWebSocket: (connectionInfo) => electron_1.ipcRenderer.invoke('collaboration:connect-websocket', connectionInfo),
        joinRoom: (roomId, permissions) => electron_1.ipcRenderer.invoke('collaboration:join-room', { roomId, permissions }),
        leaveRoom: (roomId) => electron_1.ipcRenderer.invoke('collaboration:leave-room', roomId),
        sendRoomMessage: (roomId, message) => electron_1.ipcRenderer.invoke('collaboration:send-room-message', { roomId, message }),
        broadcastToTeam: (teamId, message, excludeUsers) => electron_1.ipcRenderer.invoke('collaboration:broadcast-to-team', { teamId, message, excludeUsers }),
        // Presence Management
        updatePresence: (teamId, status, metadata) => electron_1.ipcRenderer.invoke('collaboration:update-presence', { teamId, status, metadata }),
        getTeamPresence: (teamId) => electron_1.ipcRenderer.invoke('collaboration:get-team-presence', teamId),
        // Session Management
        getUserSessions: (teamId) => electron_1.ipcRenderer.invoke('collaboration:get-user-sessions', teamId),
        syncSessionData: (sessionId, syncData) => electron_1.ipcRenderer.invoke('collaboration:sync-session-data', { sessionId, syncData }),
        // Statistics and Monitoring
        getStatistics: (teamId) => electron_1.ipcRenderer.invoke('collaboration:get-statistics', teamId),
        handleError: (errorData) => electron_1.ipcRenderer.invoke('collaboration:handle-error', errorData),
        cleanup: () => electron_1.ipcRenderer.invoke('collaboration:cleanup'),
        // Event Listeners - Session Events
        onSessionShared: (callback) => electron_1.ipcRenderer.on('collaboration:session-shared', callback),
        onParticipantJoined: (callback) => electron_1.ipcRenderer.on('collaboration:participant-joined', callback),
        onParticipantLeft: (callback) => electron_1.ipcRenderer.on('collaboration:participant-left', callback),
        onSessionEnded: (callback) => electron_1.ipcRenderer.on('collaboration:session-ended', callback),
        onSessionSynced: (callback) => electron_1.ipcRenderer.on('collaboration:session-synced', callback),
        // Event Listeners - Note Events
        onNoteCreated: (callback) => electron_1.ipcRenderer.on('collaboration:note-created', callback),
        onNoteUpdated: (callback) => electron_1.ipcRenderer.on('collaboration:note-updated', callback),
        // Event Listeners - Room Events
        onRoomJoined: (callback) => electron_1.ipcRenderer.on('collaboration:room-joined', callback),
        onRoomLeft: (callback) => electron_1.ipcRenderer.on('collaboration:room-left', callback),
        onWebSocketMessage: (callback) => electron_1.ipcRenderer.on('collaboration:websocket-message', callback),
        // Event Listeners - Presence Events
        onPresenceUpdated: (callback) => electron_1.ipcRenderer.on('collaboration:presence-updated', callback),
        onPresenceChanged: (callback) => electron_1.ipcRenderer.on('collaboration:presence-changed', callback),
        // Remove Listeners - Session Events
        removeOnSessionShared: (callback) => electron_1.ipcRenderer.removeListener('collaboration:session-shared', callback),
        removeOnParticipantJoined: (callback) => electron_1.ipcRenderer.removeListener('collaboration:participant-joined', callback),
        removeOnParticipantLeft: (callback) => electron_1.ipcRenderer.removeListener('collaboration:participant-left', callback),
        removeOnSessionEnded: (callback) => electron_1.ipcRenderer.removeListener('collaboration:session-ended', callback),
        removeOnSessionSynced: (callback) => electron_1.ipcRenderer.removeListener('collaboration:session-synced', callback),
        // Remove Listeners - Note Events
        removeOnNoteCreated: (callback) => electron_1.ipcRenderer.removeListener('collaboration:note-created', callback),
        removeOnNoteUpdated: (callback) => electron_1.ipcRenderer.removeListener('collaboration:note-updated', callback),
        // Remove Listeners - Room Events
        removeOnRoomJoined: (callback) => electron_1.ipcRenderer.removeListener('collaboration:room-joined', callback),
        removeOnRoomLeft: (callback) => electron_1.ipcRenderer.removeListener('collaboration:room-left', callback),
        removeOnWebSocketMessage: (callback) => electron_1.ipcRenderer.removeListener('collaboration:websocket-message', callback),
        // Remove Listeners - Presence Events
        removeOnPresenceUpdated: (callback) => electron_1.ipcRenderer.removeListener('collaboration:presence-updated', callback),
        removeOnPresenceChanged: (callback) => electron_1.ipcRenderer.removeListener('collaboration:presence-changed', callback)
    },
    // New React Components API - Unified interface for type-safe IPC
    electronAPI: {
        ipcRenderer: {
            invoke: (channel, ...args) => electron_1.ipcRenderer.invoke(channel, ...args),
            on: (channel, listener) => electron_1.ipcRenderer.on(channel, listener),
            off: (channel, listener) => electron_1.ipcRenderer.removeListener(channel, listener),
            removeAllListeners: (channel) => electron_1.ipcRenderer.removeAllListeners(channel),
            send: (channel, ...args) => electron_1.ipcRenderer.send(channel, ...args)
        },
        platform: process.platform
    },
    // For direct window management from React components
    mindStreamApp: {
        // Window controls
        onClickThroughToggled: (callback) => electron_1.ipcRenderer.on('click-through-toggled', callback),
        removeClickThroughListener: (callback) => electron_1.ipcRenderer.removeListener('click-through-toggled', callback)
    },
    // Team view integration
    teamView: {
        onTeamStateChanged: (callback) => electron_1.ipcRenderer.on('team-context-changed', callback),
        onShowTeamCreationWizard: (callback) => electron_1.ipcRenderer.on('show-team-wizard', callback),
        removeTeamStateListener: (callback) => electron_1.ipcRenderer.removeListener('team-context-changed', callback),
        removeTeamWizardListener: (callback) => electron_1.ipcRenderer.removeListener('show-team-wizard', callback)
    }
};
// Expose the API to the renderer process
electron_1.contextBridge.exposeInMainWorld('api', api);
