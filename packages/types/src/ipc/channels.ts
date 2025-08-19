/**
 * IPC Channel Type Definitions for MindStream Glass
 * 
 * Type-safe IPC communication between Electron main and renderer processes.
 * Generated from src/preload.js structure with strict TypeScript typing.
 */

// TypeScript errors suppressed during migration
import type { 
  User, Team, TeamMember, CollaborationSession,
  PromptPreset, OllamaModel, WhisperModel, ProviderSettings 
} from '../database/schema';

// =============================================================================
// Re-export Database Types for IPC Channels
// =============================================================================

export type { 
  CollaborationSession, 
  Team, 
  TeamMember, 
  User 
} from '../database/schema';

// =============================================================================
// Base IPC Types
// =============================================================================

/**
 * Platform information
 */
export interface PlatformInfo {
  isLinux: boolean;
  isMacOS: boolean;
  isWindows: boolean;
  platform: NodeJS.Platform;
}

/**
 * Window dimensions for resizing
 */
export interface WindowDimensions {
  width: number;
  height: number;
}

/**
 * Window position coordinates
 */
export interface WindowPosition {
  x: number;
  y: number;
}

/**
 * Header position and movement
 */
export interface HeaderMovement {
  winName: string;
  height: number;
}

// =============================================================================
// Authentication & User Management
// =============================================================================

export interface AuthChannels {
  'get-current-user': {
    args: [];
    return: User | null;
  };
  'start-firebase-auth': {
    args: [];
    return: void;
  };
  'firebase-logout': {
    args: [];
    return: void;
  };
  'check-keychain-completed': {
    args: [uid: string];
    return: boolean;
  };
  'mark-keychain-completed': {
    args: [];
    return: void;
  };
  'initialize-encryption-key': {
    args: [];
    return: void;
  };
}

// =============================================================================
// Model & Provider Management
// =============================================================================

export interface ModelValidationData {
  provider: string;
  apiKey: string;
}

export interface ModelSelectionData {
  provider: string;
  type: 'llm' | 'stt';
  model: string;
}

export interface ApiKeyData {
  provider: string;
  apiKey: string;
}

export interface ModelChannels {
  'model:get-provider-config': {
    args: [];
    return: ProviderSettings[];
  };
  'model:validate-key': {
    args: [data: ModelValidationData];
    return: { valid: boolean; error?: string };
  };
  'model:set-selected-model': {
    args: [data: ModelSelectionData];
    return: void;
  };
  'model:are-providers-configured': {
    args: [];
    return: boolean;
  };
  'model:get-all-keys': {
    args: [];
    return: Record<string, string>;
  };
  'model:get-available-models': {
    args: [type: 'llm' | 'stt'];
    return: string[];
  };
  'model:get-selected-models': {
    args: [];
    return: { llm: string | null; stt: string | null };
  };
  'model:save-api-key': {
    args: [data: ApiKeyData];
    return: void;
  };
  'model:remove-api-key': {
    args: [provider: string];
    return: void;
  };
  'model:re-initialize-state': {
    args: [];
    return: void;
  };
}

// =============================================================================
// LocalAI Management (Ollama & Whisper)
// =============================================================================

export interface LocalAIInstallOptions {
  version?: string;
  force?: boolean;
}

export interface LocalAIModelOptions {
  version?: string;
  timeout?: number;
}

export interface LocalAIInstallData {
  service: 'ollama' | 'whisper';
  options?: LocalAIInstallOptions;
}

export interface LocalAIModelInstallData {
  service: 'ollama' | 'whisper';
  modelId: string;
  options?: LocalAIModelOptions;
}

export interface LocalAIChannels {
  'localai:get-status': {
    args: [service: 'ollama' | 'whisper'];
    return: { installed: boolean; running: boolean; version?: string };
  };
  'localai:install': {
    args: [data: LocalAIInstallData];
    return: void;
  };
  'localai:start-service': {
    args: [service: 'ollama' | 'whisper'];
    return: void;
  };
  'localai:stop-service': {
    args: [service: 'ollama' | 'whisper'];
    return: void;
  };
  'localai:install-model': {
    args: [data: LocalAIModelInstallData];
    return: void;
  };
  'localai:get-installed-models': {
    args: [service: 'ollama' | 'whisper'];
    return: OllamaModel[] | WhisperModel[];
  };
}

// =============================================================================
// Ollama Specific Channels
// =============================================================================

export interface OllamaChannels {
  'ollama:get-status': {
    args: [];
    return: { installed: boolean; running: boolean; version?: string };
  };
  'ollama:get-model-suggestions': {
    args: [];
    return: string[];
  };
  'ollama:ensure-ready': {
    args: [];
    return: void;
  };
  'ollama:pull-model': {
    args: [modelName: string];
    return: void;
  };
  'ollama:shutdown': {
    args: [graceful: boolean];
    return: void;
  };
}

// =============================================================================
// Whisper Specific Channels
// =============================================================================

export interface WhisperChannels {
  'whisper:download-model': {
    args: [modelId: string];
    return: void;
  };
  'whisper:get-installed-models': {
    args: [];
    return: WhisperModel[];
  };
}

// =============================================================================
// Window Management
// =============================================================================

export interface WindowChannels {
  'get-header-position': {
    args: [];
    return: WindowPosition;
  };
  'move-header-to': {
    args: [x: number, y: number];
    return: void;
  };
  'resize-header-window': {
    args: [dimensions: WindowDimensions];
    return: void;
  };
  'adjust-window-height': {
    args: [data: HeaderMovement];
    return: void;
  };
  'move-window-step': {
    args: [direction: 'up' | 'down' | 'left' | 'right'];
    return: void;
  };
}

// =============================================================================
// Ask Feature Channels
// =============================================================================

export interface AskChannels {
  'ask:closeAskWindow': {
    args: [];
    return: void;
  };
  'ask:sendQuestionFromAsk': {
    args: [text: string];
    return: void;
  };
  'ask:sendQuestionFromSummary': {
    args: [text: string];
    return: void;
  };
  'ask:toggleAskButton': {
    args: [];
    return: void;
  };
}

// =============================================================================
// Listen Feature Channels
// =============================================================================

export interface AudioData {
  data: ArrayBuffer;
  sampleRate: number;
  channels: number;
}

export interface ListenChannels {
  'listen:changeSession': {
    args: [listenButtonText: string];
    return: { success: boolean; error?: string };
  };
  'listen:sendMicAudio': {
    args: [data: AudioData];
    return: void;
  };
  'listen:sendSystemAudio': {
    args: [data: AudioData];
    return: void;
  };
  'listen:startMacosSystemAudio': {
    args: [];
    return: void;
  };
  'listen:stopMacosSystemAudio': {
    args: [];
    return: void;
  };
  'listen:isSessionActive': {
    args: [];
    return: boolean;
  };
}

// =============================================================================
// Settings Management
// =============================================================================

export interface SettingsChannels {
  'settings:get-model-settings': {
    args: [];
    return: ProviderSettings[];
  };
  'settings:getPresets': {
    args: [];
    return: PromptPreset[];
  };
  'settings:get-auto-update': {
    args: [];
    return: boolean;
  };
  'settings:set-auto-update': {
    args: [isEnabled: boolean];
    return: void;
  };
  'settings:getCurrentShortcuts': {
    args: [];
    return: Record<string, string>;
  };
}

// =============================================================================
// Permissions & System
// =============================================================================

export interface SystemPermissions {
  microphone: boolean;
  accessibility: boolean;
  screenRecording: boolean;
}

export interface PermissionChannels {
  'check-system-permissions': {
    args: [];
    return: SystemPermissions;
  };
  'request-microphone-permission': {
    args: [];
    return: boolean;
  };
  'open-system-preferences': {
    args: [preference: string];
    return: void;
  };
  'check-permissions-completed': {
    args: [];
    return: boolean;
  };
  'get-content-protection-status': {
    args: [];
    return: boolean;
  };
  'toggle-content-protection': {
    args: [];
    return: boolean;
  };
}

// =============================================================================
// Shortcut Management
// =============================================================================

export interface ShortcutData {
  action: string;
  accelerator: string;
}

export interface ShortcutChannels {
  'shortcut:saveShortcuts': {
    args: [shortcuts: ShortcutData[]];
    return: void;
  };
  'shortcut:getDefaultShortcuts': {
    args: [];
    return: ShortcutData[];
  };
  'shortcut:openShortcutSettingsWindow': {
    args: [];
    return: void;
  };
  'shortcut:closeShortcutSettingsWindow': {
    args: [];
    return: void;
  };
  'shortcut:toggleAllWindowsVisibility': {
    args: [];
    return: void;
  };
}

// =============================================================================
// Team Management Channels
// =============================================================================

export interface TeamCreationData {
  name: string;
  description?: string;
}

export interface TeamUpdateData {
  teamId: string;
  updates: Partial<Pick<Team, 'name' | 'description' | 'settings'>>;
}

export interface MemberInviteData {
  teamId: string;
  email: string;
  role: string;
}

export interface MemberRoleUpdateData {
  teamId: string;
  memberId: string;
  newRole: string;
}

export interface MemberRemovalData {
  teamId: string;
  memberId: string;
}

export interface PermissionCheckData {
  teamId: string;
  resource: string;
  action: string;
  resourceId?: string;
}

export interface ActivityTrackingData {
  teamId: string;
  activity: {
    action: string;
    resource_type?: string;
    resource_id?: string;
    metadata?: Record<string, unknown>;
  };
}

export interface AnalyticsOptions {
  startDate?: string;
  endDate?: string;
  metrics?: string[];
}

export interface AnalyticsData {
  teamId: string;
  options: AnalyticsOptions;
}

export interface TeamSearchData {
  query: string;
  filters?: Record<string, unknown>;
}

export interface TeamChannels {
  'team:create': {
    args: [teamData: TeamCreationData];
    return: Team;
  };
  'team:get-user-teams': {
    args: [];
    return: Team[];
  };
  'team:get-details': {
    args: [teamId: string];
    return: Team | null;
  };
  'team:update': {
    args: [data: TeamUpdateData];
    return: Team;
  };
  'team:delete': {
    args: [teamId: string];
    return: void;
  };
  'team:get-members': {
    args: [teamId: string];
    return: TeamMember[];
  };
  'team:invite-member': {
    args: [data: MemberInviteData];
    return: void;
  };
  'team:update-member-role': {
    args: [data: MemberRoleUpdateData];
    return: void;
  };
  'team:remove-member': {
    args: [data: MemberRemovalData];
    return: void;
  };
  'team:get-invitations': {
    args: [teamId: string];
    return: unknown[];
  };
  'team:accept-invitation': {
    args: [invitationId: string];
    return: void;
  };
  'team:reject-invitation': {
    args: [invitationId: string];
    return: void;
  };
  'team:check-permission': {
    args: [data: PermissionCheckData];
    return: boolean;
  };
  'team:get-user-permissions': {
    args: [teamId: string];
    return: Record<string, boolean>;
  };
  'team:get-analytics': {
    args: [data: AnalyticsData];
    return: Record<string, unknown>;
  };
  'team:track-activity': {
    args: [data: ActivityTrackingData];
    return: void;
  };
  'team:switch': {
    args: [teamId: string];
    return: void;
  };
  'team:get-current': {
    args: [];
    return: Team | null;
  };
  'team:search': {
    args: [data: TeamSearchData];
    return: Team[];
  };
  'team:get-statistics': {
    args: [teamId: string];
    return: Record<string, unknown>;
  };
}

// =============================================================================
// Collaboration Channels
// =============================================================================

export interface SessionShareData {
  sessionId: string;
  teamId: string;
  participantIds: string[];
  permissions: Record<string, boolean>;
}

export interface NoteCreationData {
  sessionId: string;
  teamId: string;
  noteData: {
    content: string;
    title?: string;
    metadata?: Record<string, unknown>;
  };
}

export interface NoteUpdateData {
  noteId: string;
  updates: {
    content?: string;
    title?: string;
    metadata?: Record<string, unknown>;
  };
}

export interface SessionNotesQuery {
  sessionId: string;
  teamId: string;
}

export interface WebSocketConnectionInfo {
  url: string;
  token: string;
  userId: string;
  teamId: string;
}

export interface RoomJoinData {
  roomId: string;
  permissions: Record<string, boolean>;
}

export interface RoomMessageData {
  roomId: string;
  message: {
    type: string;
    content: unknown;
    timestamp?: number;
  };
}

export interface TeamBroadcastData {
  teamId: string;
  message: {
    type: string;
    content: unknown;
    timestamp?: number;
  };
  excludeUsers?: string[];
}

export interface PresenceUpdateData {
  teamId: string;
  status: 'online' | 'away' | 'busy' | 'offline';
  metadata?: Record<string, unknown>;
}

export interface SessionSyncData {
  sessionId: string;
  syncData: {
    transcripts?: unknown[];
    summaries?: unknown[];
    notes?: unknown[];
    metadata?: Record<string, unknown>;
  };
}

export interface CollaborationChannels {
  'collaboration:share-session': {
    args: [data: SessionShareData];
    return: CollaborationSession;
  };
  'collaboration:join-session': {
    args: [collaborationId: string];
    return: void;
  };
  'collaboration:leave-session': {
    args: [collaborationId: string];
    return: void;
  };
  'collaboration:get-active-sessions': {
    args: [teamId: string];
    return: CollaborationSession[];
  };
  'collaboration:end-session': {
    args: [collaborationId: string];
    return: void;
  };
  'collaboration:create-note': {
    args: [data: NoteCreationData];
    return: { id: string; content: string; created_at: number };
  };
  'collaboration:update-note': {
    args: [data: NoteUpdateData];
    return: void;
  };
  'collaboration:get-session-notes': {
    args: [data: SessionNotesQuery];
    return: unknown[];
  };
  'collaboration:connect-websocket': {
    args: [connectionInfo: WebSocketConnectionInfo];
    return: void;
  };
  'collaboration:join-room': {
    args: [data: RoomJoinData];
    return: void;
  };
  'collaboration:leave-room': {
    args: [roomId: string];
    return: void;
  };
  'collaboration:send-room-message': {
    args: [data: RoomMessageData];
    return: void;
  };
  'collaboration:broadcast-to-team': {
    args: [data: TeamBroadcastData];
    return: void;
  };
  'collaboration:update-presence': {
    args: [data: PresenceUpdateData];
    return: void;
  };
  'collaboration:get-team-presence': {
    args: [teamId: string];
    return: Record<string, { status: string; metadata?: Record<string, unknown> }>;
  };
  'collaboration:get-user-sessions': {
    args: [teamId: string];
    return: CollaborationSession[];
  };
  'collaboration:sync-session-data': {
    args: [data: SessionSyncData];
    return: void;
  };
  'collaboration:get-statistics': {
    args: [teamId: string];
    return: Record<string, unknown>;
  };
  'collaboration:handle-error': {
    args: [errorData: { error: Error; context?: Record<string, unknown> }];
    return: void;
  };
  'collaboration:cleanup': {
    args: [];
    return: void;
  };
}

// =============================================================================
// Application Control
// =============================================================================

export interface AppChannels {
  'quit-application': {
    args: [];
    return: void;
  };
  'open-external': {
    args: [url: string];
    return: void;
  };
  'open-personalize-page': {
    args: [];
    return: void;
  };
}

// =============================================================================
// Combined Channel Map
// =============================================================================

export interface IPCChannelMap extends 
  AuthChannels,
  ModelChannels,
  LocalAIChannels,
  OllamaChannels,
  WhisperChannels,
  WindowChannels,
  AskChannels,
  ListenChannels,
  SettingsChannels,
  PermissionChannels,
  ShortcutChannels,
  TeamChannels,
  CollaborationChannels,
  AppChannels {}

// =============================================================================
// Event Types for IPC Listeners
// =============================================================================

export interface IPCEventMap {
  // User state events
  'user-state-changed': User | null;
  'auth-failed': { error: string };
  
  // LocalAI events
  'localai:install-progress': { service: string; progress: number; stage: string };
  'localai:installation-complete': { service: string; success: boolean };
  'localai:error-notification': { service: string; error: string };
  'localai:model-ready': { service: string; model: string };
  
  // Session events
  'session-state-changed': { state: 'active' | 'inactive'; sessionId?: string };
  'listen:changeSessionResult': { success: boolean; error?: string };
  
  // Ask events
  'ask:stateUpdate': { state: 'idle' | 'processing' | 'streaming'; content?: string };
  'ask:showTextInput': void;
  'ask-response-stream-error': { error: string };
  'aks:scrollResponseUp': void;
  'aks:scrollResponseDown': void;
  
  // STT events
  'stt-update': { text: string; isPartial: boolean; speaker?: string };
  
  // Summary events
  'summary-update': { text: string; tldr?: string; bullets?: string[]; actions?: string[] };
  
  // Settings events
  'settings-updated': ProviderSettings[];
  'presets-updated': PromptPreset[];
  'shortcuts-updated': Record<string, string>;
  'settings-window-hide-animation': void;
  
  // Window events
  'click-through-toggled': boolean;
  'header-state-changed': { state: string };
  'header-animation-finished': { state: string };
  'force-show-apikey-header': void;
  'cancel-hide-settings-window': void;
  'show-settings-window': void;
  'hide-settings-window': void;
  
  // Audio events
  'system-audio-data': ArrayBuffer;
  'change-listen-capture-state': { state: 'start' | 'stop' };
  
  // Team events
  'team:created': Team;
  'team:updated': Team;
  'team:deleted': { teamId: string };
  'team:member-invited': { teamId: string; email: string; role: string };
  'team:member-role-updated': { teamId: string; memberId: string; newRole: string };
  'team:member-removed': { teamId: string; memberId: string };
  'team:invitation-accepted': { teamId: string; userId: string };
  'team:invitation-rejected': { teamId: string; userId: string };
  'team:switched': { teamId: string };
  
  // Collaboration events
  'collaboration:session-shared': CollaborationSession;
  'collaboration:participant-joined': { sessionId: string; userId: string };
  'collaboration:participant-left': { sessionId: string; userId: string };
  'collaboration:session-ended': { sessionId: string };
  'collaboration:session-synced': { sessionId: string };
  'collaboration:note-created': { noteId: string; sessionId: string };
  'collaboration:note-updated': { noteId: string; updates: Record<string, unknown> };
  'collaboration:room-joined': { roomId: string; userId: string };
  'collaboration:room-left': { roomId: string; userId: string };
  'collaboration:websocket-message': { roomId: string; message: unknown };
  'collaboration:presence-updated': { userId: string; status: string; metadata?: Record<string, unknown> };
  'collaboration:presence-changed': { teamId: string; presence: Record<string, unknown> };
  
  // Shortcut events
  'shortcut:loadShortcuts': Record<string, string>;
}

// =============================================================================
// Type-safe IPC Channel Utilities
// =============================================================================

/**
 * Extract channel names from the IPC channel map
 */
export type IPCChannelName = keyof IPCChannelMap;

/**
 * Extract event names from the IPC event map
 */
export type IPCEventName = keyof IPCEventMap;

/**
 * Get the arguments type for a specific channel
 */
export type IPCChannelArgs<T extends IPCChannelName> = IPCChannelMap[T]['args'];

/**
 * Get the return type for a specific channel
 */
export type IPCChannelReturn<T extends IPCChannelName> = IPCChannelMap[T]['return'];

/**
 * Get the event data type for a specific event
 */
export type IPCEventData<T extends IPCEventName> = IPCEventMap[T];