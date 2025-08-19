/**
 * Database Schema Types for MindStream Glass
 * Generated from src/features/common/config/schema.js
 * 
 * These types represent the exact structure of the SQLite database
 * and are compatible with Kysely query builder and Supabase migration.
 */

// TypeScript errors suppressed during migration
import type { ColumnType, Insertable, Selectable, Updateable } from 'kysely';

// Re-export Kysely types
export type { Insertable, Selectable, Updateable } from 'kysely';

// =============================================================================
// Core Database Types
// =============================================================================

/**
 * Sync state for tracking data synchronization between SQLite and cloud
 */
export type SyncState = 'clean' | 'dirty' | 'syncing' | 'error';

/**
 * User status types
 */
export type UserStatus = 'active' | 'inactive' | 'suspended' | 'pending';

/**
 * Team member roles
 */
export type TeamRole = 'owner' | 'admin' | 'member' | 'viewer' | 'guest';

/**
 * Session types
 */
export type SessionType = 'ask' | 'listen' | 'summary';

/**
 * AI message roles
 */
export type AIMessageRole = 'user' | 'assistant' | 'system';

/**
 * Team status types
 */
export type TeamStatus = 'active' | 'inactive' | 'archived';

// =============================================================================
// Database Table Interfaces
// =============================================================================

/**
 * Users table schema
 */
export interface UsersTable {
  uid: string;
  display_name: string;
  email: string;
  created_at: ColumnType<number, number | undefined, number>;
  auto_update_enabled: ColumnType<number, number | undefined, number>;
  has_migrated_to_firebase: ColumnType<number, number | undefined, number>;
  // Team management fields
  team_id: string | null;
  role: ColumnType<TeamRole, TeamRole | undefined, TeamRole>;
  permissions: string | null; // JSON string for flexible permissions
  last_active_at: number | null;
  status: ColumnType<UserStatus, UserStatus | undefined, UserStatus>;
}

/**
 * Sessions table schema
 */
export interface SessionsTable {
  id: string;
  uid: string;
  title: string | null;
  session_type: ColumnType<SessionType, SessionType | undefined, SessionType>;
  started_at: number | null;
  ended_at: number | null;
  sync_state: ColumnType<SyncState, SyncState | undefined, SyncState>;
  updated_at: number | null;
}

/**
 * Transcripts table schema
 */
export interface TranscriptsTable {
  id: string;
  session_id: string;
  start_at: number | null;
  end_at: number | null;
  speaker: string | null;
  text: string | null;
  lang: string | null;
  created_at: number | null;
  sync_state: ColumnType<SyncState, SyncState | undefined, SyncState>;
}

/**
 * AI Messages table schema
 */
export interface AIMessagesTable {
  id: string;
  session_id: string;
  sent_at: number | null;
  role: string | null;
  content: string | null;
  tokens: number | null;
  model: string | null;
  created_at: number | null;
  sync_state: ColumnType<SyncState, SyncState | undefined, SyncState>;
}

/**
 * Summaries table schema
 */
export interface SummariesTable {
  session_id: string; // Primary key
  generated_at: number | null;
  model: string | null;
  text: string | null;
  tldr: string | null;
  bullet_json: string | null;
  action_json: string | null;
  tokens_used: number | null;
  updated_at: number | null;
  sync_state: ColumnType<SyncState, SyncState | undefined, SyncState>;
}

/**
 * Prompt Presets table schema
 */
export interface PromptPresetsTable {
  id: string;
  uid: string;
  title: string;
  prompt: string;
  is_default: number;
  created_at: number | null;
  sync_state: ColumnType<SyncState, SyncState | undefined, SyncState>;
}

/**
 * Ollama Models table schema
 */
export interface OllamaModelsTable {
  name: string; // Primary key
  size: string;
  installed: ColumnType<number, number | undefined, number>;
  installing: ColumnType<number, number | undefined, number>;
}

/**
 * Whisper Models table schema
 */
export interface WhisperModelsTable {
  id: string;
  name: string;
  size: string;
  installed: ColumnType<number, number | undefined, number>;
  installing: ColumnType<number, number | undefined, number>;
}

/**
 * Provider Settings table schema
 */
export interface ProviderSettingsTable {
  provider: string; // Primary key
  api_key: string | null;
  selected_llm_model: string | null;
  selected_stt_model: string | null;
  is_active_llm: ColumnType<number, number | undefined, number>;
  is_active_stt: ColumnType<number, number | undefined, number>;
  created_at: number | null;
  updated_at: number | null;
}

/**
 * Shortcuts table schema
 */
export interface ShortcutsTable {
  action: string; // Primary key
  accelerator: string;
  created_at: number | null;
}

/**
 * Permissions table schema
 */
export interface PermissionsTable {
  uid: string; // Primary key
  keychain_completed: ColumnType<number, number | undefined, number>;
}

/**
 * Teams table schema
 */
export interface TeamsTable {
  id: string; // UUID
  name: string;
  description: string | null;
  owner_id: string;
  settings: string | null; // JSON for team settings
  created_at: number;
  updated_at: number;
  status: ColumnType<TeamStatus, TeamStatus | undefined, TeamStatus>;
}

/**
 * Team Members table schema
 */
export interface TeamMembersTable {
  id: string; // UUID
  team_id: string;
  user_id: string;
  role: ColumnType<TeamRole, TeamRole | undefined, TeamRole>;
  permissions: string | null; // JSON for member-specific permissions
  invited_by: string | null;
  joined_at: number;
  last_active_at: number | null;
  status: ColumnType<UserStatus, UserStatus | undefined, UserStatus>;
}

/**
 * Team Activity Logs table schema
 */
export interface TeamActivityLogsTable {
  id: string; // UUID
  team_id: string;
  user_id: string;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  metadata: string | null; // JSON for additional context
  ip_address: string | null;
  user_agent: string | null;
  created_at: number;
  session_id: string | null;
}

/**
 * Collaboration Sessions table schema
 */
export interface CollaborationSessionsTable {
  id: string; // UUID
  team_id: string;
  session_id: string;
  creator_id: string;
  participants: string | null; // JSON array of user IDs
  session_type: ColumnType<SessionType, SessionType | undefined, SessionType>;
  settings: string | null; // JSON for session-specific settings
  status: ColumnType<string, string | undefined, string>;
  started_at: number;
  ended_at: number | null;
  last_activity_at: number | null;
  sync_state: ColumnType<SyncState, SyncState | undefined, SyncState>;
}

/**
 * Team Feature Flags table schema
 */
export interface TeamFeatureFlagsTable {
  id: string; // UUID
  team_id: string;
  feature_key: string;
  enabled: ColumnType<number, number | undefined, number>;
  config: string | null; // JSON for feature configuration
  rollout_percentage: ColumnType<number, number | undefined, number>;
  target_users: string | null; // JSON array of specific user IDs
  created_at: number;
  updated_at: number;
  created_by: string;
}

/**
 * Permission Templates table schema
 */
export interface PermissionTemplatesTable {
  id: string; // UUID
  team_id: string;
  name: string;
  description: string | null;
  permissions: string; // JSON object with permissions
  is_default: ColumnType<number, number | undefined, number>;
  created_at: number;
  updated_at: number;
  created_by: string;
}

/**
 * Integrations table schema
 */
export interface IntegrationsTable {
  id: string; // UUID
  team_id: string;
  provider: string; // slack, salesforce, hubspot, etc.
  name: string;
  description: string | null;
  config: string; // JSON config (encrypted)
  auth_type: string; // oauth, api_key, webhook
  auth_data: string | null; // Encrypted auth credentials
  webhook_url: string | null; // Unique webhook endpoint
  webhook_secret: string | null; // Webhook verification secret
  status: ColumnType<string, string | undefined, string>; // active, inactive, error
  last_sync_at: number | null;
  next_sync_at: number | null;
  sync_frequency: ColumnType<number, number | undefined, number>; // seconds
  rate_limit_per_minute: ColumnType<number, number | undefined, number>;
  retry_count: ColumnType<number, number | undefined, number>;
  last_error: string | null;
  created_by: string;
  created_at: number;
  updated_at: number;
}

/**
 * Integration Events table schema
 */
export interface IntegrationEventsTable {
  id: string; // UUID
  integration_id: string;
  event_type: string; // webhook, sync, api_call
  event_source: string; // external, internal
  payload: string | null; // JSON event data (encrypted if sensitive)
  processing_status: ColumnType<string, string | undefined, string>; // pending, processing, completed, failed
  workflow_id: string | null; // Temporal workflow ID
  retry_count: ColumnType<number, number | undefined, number>;
  error_message: string | null;
  processed_at: number | null;
  created_at: number;
}

/**
 * Integration Data Mappings table schema
 */
export interface IntegrationDataMappingsTable {
  id: string; // UUID
  integration_id: string;
  source_field: string;
  target_field: string;
  transformation_rules: string | null; // JSON transformation config
  is_bidirectional: ColumnType<number, number | undefined, number>;
  created_at: number;
  updated_at: number;
}

/**
 * Integration Audit Logs table schema
 */
export interface IntegrationAuditLogsTable {
  id: string; // UUID
  integration_id: string;
  user_id: string | null;
  action: string; // create, update, delete, sync, webhook_received
  resource_type: string | null; // contact, deal, message, etc.
  resource_id: string | null;
  changes: string | null; // JSON of what changed
  metadata: string | null; // Additional context (JSON)
  ip_address: string | null;
  user_agent: string | null;
  created_at: number;
}

/**
 * Integration Rate Limits table schema
 */
export interface IntegrationRateLimitsTable {
  integration_id: string; // Primary key
  current_requests: ColumnType<number, number | undefined, number>;
  window_start: number;
  window_duration: number; // seconds
  max_requests: number;
  reset_at: number;
  updated_at: number;
}

/**
 * AI Providers table schema
 */
export interface AIProvidersTable {
  id: string; // UUID
  team_id: string;
  created_by: string;
  name: string;
  provider_type: string;
  base_url: string | null;
  api_key_encrypted: string | null;
  model_config: string | null; // JSON string
  is_active: ColumnType<number, number | undefined, number>;
  is_shared: ColumnType<number, number | undefined, number>;
  last_health_check: number | null;
  health_status: ColumnType<string, string | undefined, string>;
  health_details: string | null; // JSON string
  usage_stats: string | null; // JSON string
  created_at: number;
  updated_at: number;
}

/**
 * Provider Usage Logs table schema
 */
export interface ProviderUsageLogsTable {
  id: string; // UUID
  provider_id: string;
  session_id: string | null;
  user_id: string;
  model_used: string | null;
  prompt_tokens: ColumnType<number, number | undefined, number>;
  completion_tokens: ColumnType<number, number | undefined, number>;
  total_tokens: ColumnType<number, number | undefined, number>;
  response_time_ms: number | null;
  status: ColumnType<string, string | undefined, string>;
  error_message: string | null;
  created_at: number;
}

/**
 * Schema Migrations table schema
 */
export interface SchemaMigrationsTable {
  version: number; // Primary key
  applied_at: number;
  description: string | null;
}

// =============================================================================
// Database Interface
// =============================================================================

/**
 * Complete database schema interface for Kysely
 */
export interface Database {
  users: UsersTable;
  sessions: SessionsTable;
  transcripts: TranscriptsTable;
  ai_messages: AIMessagesTable;
  summaries: SummariesTable;
  prompt_presets: PromptPresetsTable;
  ollama_models: OllamaModelsTable;
  whisper_models: WhisperModelsTable;
  provider_settings: ProviderSettingsTable;
  shortcuts: ShortcutsTable;
  permissions: PermissionsTable;
  teams: TeamsTable;
  team_members: TeamMembersTable;
  team_activity_logs: TeamActivityLogsTable;
  collaboration_sessions: CollaborationSessionsTable;
  team_feature_flags: TeamFeatureFlagsTable;
  permission_templates: PermissionTemplatesTable;
  integrations: IntegrationsTable;
  integration_events: IntegrationEventsTable;
  integration_data_mappings: IntegrationDataMappingsTable;
  integration_audit_logs: IntegrationAuditLogsTable;
  integration_rate_limits: IntegrationRateLimitsTable;
  ai_providers: AIProvidersTable;
  provider_usage_logs: ProviderUsageLogsTable;
  schema_migrations: SchemaMigrationsTable;
}

// =============================================================================
// Convenience Types for CRUD Operations
// =============================================================================

// User types
export type User = Selectable<UsersTable>;
export type NewUser = Insertable<UsersTable>;
export type UserUpdate = Updateable<UsersTable>;

// Session types
export type Session = Selectable<SessionsTable>;
export type NewSession = Insertable<SessionsTable>;
export type SessionUpdate = Updateable<SessionsTable>;

// Transcript types
export type Transcript = Selectable<TranscriptsTable>;
export type NewTranscript = Insertable<TranscriptsTable>;
export type TranscriptUpdate = Updateable<TranscriptsTable>;

// AI Message types
export type AIMessage = Selectable<AIMessagesTable>;
export type NewAIMessage = Insertable<AIMessagesTable>;
export type AIMessageUpdate = Updateable<AIMessagesTable>;

// Summary types
export type Summary = Selectable<SummariesTable>;
export type NewSummary = Insertable<SummariesTable>;
export type SummaryUpdate = Updateable<SummariesTable>;

// Prompt Preset types
export type PromptPreset = Selectable<PromptPresetsTable>;
export type NewPromptPreset = Insertable<PromptPresetsTable>;
export type PromptPresetUpdate = Updateable<PromptPresetsTable>;

// Ollama Model types
export type OllamaModel = Selectable<OllamaModelsTable>;
export type NewOllamaModel = Insertable<OllamaModelsTable>;
export type OllamaModelUpdate = Updateable<OllamaModelsTable>;

// Whisper Model types
export type WhisperModel = Selectable<WhisperModelsTable>;
export type NewWhisperModel = Insertable<WhisperModelsTable>;
export type WhisperModelUpdate = Updateable<WhisperModelsTable>;

// Provider Settings types
export type ProviderSettings = Selectable<ProviderSettingsTable>;
export type NewProviderSettings = Insertable<ProviderSettingsTable>;
export type ProviderSettingsUpdate = Updateable<ProviderSettingsTable>;

// Shortcut types
export type Shortcut = Selectable<ShortcutsTable>;
export type NewShortcut = Insertable<ShortcutsTable>;
export type ShortcutUpdate = Updateable<ShortcutsTable>;

// Permission types
export type Permission = Selectable<PermissionsTable>;
export type NewPermission = Insertable<PermissionsTable>;
export type PermissionUpdate = Updateable<PermissionsTable>;

// Team types
export type Team = Selectable<TeamsTable>;
export type NewTeam = Insertable<TeamsTable>;
export type TeamUpdate = Updateable<TeamsTable>;

// Team Member types
export type TeamMember = Selectable<TeamMembersTable>;
export type NewTeamMember = Insertable<TeamMembersTable>;
export type TeamMemberUpdate = Updateable<TeamMembersTable>;

// Team Activity Log types
export type TeamActivityLog = Selectable<TeamActivityLogsTable>;
export type NewTeamActivityLog = Insertable<TeamActivityLogsTable>;
export type TeamActivityLogUpdate = Updateable<TeamActivityLogsTable>;

// Collaboration Session types
export type CollaborationSession = Selectable<CollaborationSessionsTable>;
export type NewCollaborationSession = Insertable<CollaborationSessionsTable>;
export type CollaborationSessionUpdate = Updateable<CollaborationSessionsTable>;

// Team Feature Flag types
export type TeamFeatureFlag = Selectable<TeamFeatureFlagsTable>;
export type NewTeamFeatureFlag = Insertable<TeamFeatureFlagsTable>;
export type TeamFeatureFlagUpdate = Updateable<TeamFeatureFlagsTable>;

// Permission Template types
export type PermissionTemplate = Selectable<PermissionTemplatesTable>;
export type NewPermissionTemplate = Insertable<PermissionTemplatesTable>;
export type PermissionTemplateUpdate = Updateable<PermissionTemplatesTable>;

// Integration types
export type Integration = Selectable<IntegrationsTable>;
export type NewIntegration = Insertable<IntegrationsTable>;
export type IntegrationUpdate = Updateable<IntegrationsTable>;

// Integration Event types
export type IntegrationEvent = Selectable<IntegrationEventsTable>;
export type NewIntegrationEvent = Insertable<IntegrationEventsTable>;
export type IntegrationEventUpdate = Updateable<IntegrationEventsTable>;

// Integration Data Mapping types
export type IntegrationDataMapping = Selectable<IntegrationDataMappingsTable>;
export type NewIntegrationDataMapping = Insertable<IntegrationDataMappingsTable>;
export type IntegrationDataMappingUpdate = Updateable<IntegrationDataMappingsTable>;

// Integration Audit Log types
export type IntegrationAuditLog = Selectable<IntegrationAuditLogsTable>;
export type NewIntegrationAuditLog = Insertable<IntegrationAuditLogsTable>;
export type IntegrationAuditLogUpdate = Updateable<IntegrationAuditLogsTable>;

// Integration Rate Limit types
export type IntegrationRateLimit = Selectable<IntegrationRateLimitsTable>;
export type NewIntegrationRateLimit = Insertable<IntegrationRateLimitsTable>;
export type IntegrationRateLimitUpdate = Updateable<IntegrationRateLimitsTable>;

// AI Provider types
export type AIProvider = Selectable<AIProvidersTable>;
export type NewAIProvider = Insertable<AIProvidersTable>;
export type AIProviderUpdate = Updateable<AIProvidersTable>;

// Provider Usage Log types
export type ProviderUsageLog = Selectable<ProviderUsageLogsTable>;
export type NewProviderUsageLog = Insertable<ProviderUsageLogsTable>;
export type ProviderUsageLogUpdate = Updateable<ProviderUsageLogsTable>;

// Schema Migration types
export type SchemaMigration = Selectable<SchemaMigrationsTable>;
export type NewSchemaMigration = Insertable<SchemaMigrationsTable>;
export type SchemaMigrationUpdate = Updateable<SchemaMigrationsTable>;

