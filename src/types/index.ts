/**
 * Central type definitions for Glass application
 */

import { BrowserWindow } from 'electron';

// ========== Basic Types ==========

/**
 * User identifier type
 */
export type UserId = string;

/**
 * Team identifier type
 */
export type TeamId = string;

/**
 * Session identifier type
 */
export type SessionId = string;

/**
 * Window names in the application
 */
export type WindowName = 'header' | 'listen' | 'ask' | 'settings' | 'shortcut-settings';

/**
 * Model types for AI operations
 */
export type ModelType = 'llm' | 'stt';

/**
 * Provider identifier
 */
export type ProviderId = string;

/**
 * Movement directions
 */
export type MovementDirection = 'up' | 'down' | 'left' | 'right';

/**
 * Header states
 */
export type HeaderState = 'apikey' | 'permission' | 'main';

// ========== Window Management ==========

/**
 * Position interface
 */
export interface Position {
  x: number;
  y: number;
}

/**
 * Dimensions interface
 */
export interface Dimensions {
  width: number;
  height: number;
}

/**
 * Window bounds interface
 */
export interface Bounds extends Position, Dimensions {}

/**
 * Partial bounds for updates
 */
export interface PartialBounds extends Position {
  width?: number;
  height?: number;
}

/**
 * Window visibility state
 */
export interface WindowVisibility {
  [windowName: string]: boolean;
}

/**
 * Window layout mapping
 */
export interface WindowLayout {
  [windowName: string]: Bounds;
}

/**
 * Layout strategy information
 */
export interface LayoutStrategy {
  name: string;
  primary: 'above' | 'below' | 'left' | 'right';
  secondary: 'above' | 'below' | 'left' | 'right';
}

// ========== Database Types ==========

/**
 * Database table schema column definition
 */
export interface ColumnDefinition {
  name: string;
  type: string;
  nullable?: boolean;
  primaryKey?: boolean;
  autoIncrement?: boolean;
  defaultValue?: any;
}

/**
 * Database table schema definition
 */
export interface TableSchema {
  columns: ColumnDefinition[];
  indexes?: string[];
  constraints?: string[];
}

/**
 * Database schema collection
 */
export interface DatabaseSchema {
  [tableName: string]: TableSchema;
}

/**
 * User record from database
 */
export interface UserRecord {
  uid: UserId;
  email?: string;
  display_name?: string;
  created_at: string;
  updated_at: string;
  team_id?: TeamId;
  [key: string]: any;
}

/**
 * Session record from database
 */
export interface SessionRecord {
  id: SessionId;
  uid: UserId;
  title: string;
  created_at: string;
  updated_at: string;
  team_id?: TeamId;
  [key: string]: any;
}

/**
 * Transcript record from database
 */
export interface TranscriptRecord {
  id: string;
  session_id: SessionId;
  uid: UserId;
  content: string;
  timestamp: string;
  team_id?: TeamId;
  [key: string]: any;
}

// ========== AI and Model Types ==========

/**
 * Available model information
 */
export interface AvailableModel {
  id: string;
  name: string;
  description?: string;
}

/**
 * Selected models configuration
 */
export interface SelectedModels {
  llm: string | null;
  stt: string | null;
}

/**
 * API keys mapping
 */
export interface ApiKeysMap {
  [provider: string]: string | null;
}

/**
 * Provider configuration
 */
export interface ProviderConfig {
  [provider: string]: {
    llmModels?: AvailableModel[];
    sttModels?: AvailableModel[];
    name: string;
    description?: string;
    [key: string]: any;
  };
}

/**
 * Current model information
 */
export interface CurrentModelInfo {
  provider: ProviderId;
  model: string;
  apiKey: string;
}

/**
 * Model state service live state
 */
export interface ModelStateLiveState {
  apiKeys: ApiKeysMap;
  selectedModels: SelectedModels;
}

/**
 * API validation result
 */
export interface ValidationResult {
  success: boolean;
  error?: string;
}

// ========== Shortcuts and Keybinds ==========

/**
 * Shortcut action names
 */
export type ShortcutAction = 
  | 'moveUp' 
  | 'moveDown' 
  | 'moveLeft' 
  | 'moveRight'
  | 'toggleVisibility'
  | 'toggleClickThrough'
  | 'nextStep'
  | 'manualScreenshot'
  | 'previousResponse'
  | 'nextResponse'
  | 'scrollUp'
  | 'scrollDown';

/**
 * Keyboard accelerator string
 */
export type KeyboardAccelerator = string;

/**
 * Keybinds configuration
 */
export interface Keybinds {
  [action in ShortcutAction]: KeyboardAccelerator;
}

/**
 * Partial keybinds for updates
 */
export type PartialKeybinds = Partial<Keybinds>;

/**
 * Keybind record for database storage
 */
export interface KeybindRecord {
  action: ShortcutAction;
  accelerator: KeyboardAccelerator;
}

// ========== Team Management ==========

/**
 * Team record from database
 */
export interface TeamRecord {
  id: TeamId;
  name: string;
  description?: string;
  owner_id: UserId;
  created_at: string;
  updated_at: string;
  [key: string]: any;
}

/**
 * Team member record
 */
export interface TeamMemberRecord {
  id: string;
  team_id: TeamId;
  user_id: UserId;
  role: string;
  status: string;
  joined_at: string;
  [key: string]: any;
}

/**
 * Team invitation record
 */
export interface TeamInvitationRecord {
  id: string;
  team_id: TeamId;
  email: string;
  role: string;
  status: string;
  invited_by: UserId;
  created_at: string;
  expires_at: string;
  [key: string]: any;
}

// ========== Service Interfaces ==========

/**
 * Service result interface
 */
export interface ServiceResult<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

/**
 * Database initialization result
 */
export interface DatabaseInitResult {
  success: boolean;
  user?: UserRecord;
}

/**
 * Database status information
 */
export interface DatabaseStatus {
  isInitialized: boolean;
  dbPath: string;
  dbExists: boolean;
  enableSQLiteStorage: boolean;
  enableOfflineMode: boolean;
}

// ========== Encryption Types ==========

/**
 * Encryptable data types
 */
export type EncryptableData = string | null | undefined;

/**
 * Encryption service interface
 */
export interface EncryptionService {
  initializeKey: (userId: UserId) => Promise<void>;
  resetSessionKey: () => void;
  encrypt: (text: EncryptableData) => EncryptableData;
  decrypt: (encryptedText: EncryptableData) => EncryptableData;
  looksEncrypted: (str: unknown) => str is string;
}

// ========== Event Types ==========

/**
 * Generic event listener type
 */
export type EventListener = (...args: any[]) => void;

/**
 * IPC channel type
 */
export type IPCChannel = string;

// ========== Spawn Helper Types ==========

/**
 * Result of a spawned process execution
 */
export interface SpawnResult {
  stdout: string;
  stderr: string;
}

/**
 * Error object for failed spawn processes
 */
export interface SpawnError extends Error {
  code: number;
  stdout: string;
  stderr: string;
}

// ========== Utility Types ==========

/**
 * Generic callback function type
 */
export type Callback<T = void> = (result: T) => void;

/**
 * Optional callback type
 */
export type OptionalCallback<T = void> = Callback<T> | undefined;

/**
 * Async function type
 */
export type AsyncFunction<T = any> = (...args: any[]) => Promise<T>;

/**
 * Platform information
 */
export interface PlatformInfo {
  isLinux: boolean;
  isMacOS: boolean;
  isWindows: boolean;
  platform: NodeJS.Platform;
}

// ========== Window Manager Types ==========

/**
 * Window pool mapping
 */
export type WindowPool = Map<WindowName, BrowserWindow>;

/**
 * Animation options for window movements
 */
export interface AnimationOptions {
  sizeOverride?: Dimensions;
  onComplete?: () => void;
  duration?: number;
}

/**
 * Fade animation options
 */
export interface FadeOptions {
  from?: number;
  to: number;
  duration?: number;
  onComplete?: () => void;
}

// ========== Error Types ==========

/**
 * Application error with context
 */
export interface AppError extends Error {
  code?: string;
  context?: any;
  timestamp?: Date;
}

/**
 * Database error with query context
 */
export interface DatabaseError extends AppError {
  query?: string;
  params?: any[];
}

// ========== Configuration Types ==========

/**
 * Application configuration
 */
export interface AppConfig {
  [key: string]: any;
}

/**
 * Feature flags configuration
 */
export interface FeatureFlags {
  [flagName: string]: boolean;
}

// ========== Collaboration Types ==========

/**
 * Collaboration session data
 */
export interface CollaborationSession {
  id: string;
  team_id: TeamId;
  session_id: SessionId;
  participants: UserId[];
  status: string;
  created_at: string;
  [key: string]: any;
}

/**
 * Real-time presence information
 */
export interface PresenceInfo {
  user_id: UserId;
  status: string;
  last_seen: string;
  metadata?: any;
}

// ========== Export all types ==========
export * from './window';
export * from './database';
export * from './ai';
export * from './team';
export * from './shortcuts';