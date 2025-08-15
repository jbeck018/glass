/**
 * Database Validation Schemas for MindStream Glass
 * 
 * Zod schemas for runtime validation of database operations,
 * ensuring type safety between TypeScript types and actual data.
 */

import { z } from 'zod';
import type {
  SyncState, UserStatus, TeamRole, SessionType, AIMessageRole, TeamStatus
} from '@mindstream/types';

// =============================================================================
// Common Schema Utilities
// =============================================================================

/**
 * UUID validation schema
 */
export const uuidSchema = z.string().uuid();

/**
 * Email validation schema
 */
export const emailSchema = z.string().email();

/**
 * Timestamp validation schema (Unix timestamp in milliseconds)
 */
export const timestampSchema = z.number().int().min(0);

/**
 * Optional timestamp that can be null
 */
export const optionalTimestampSchema = timestampSchema.nullable().optional();

/**
 * JSON string validation
 */
export const jsonStringSchema = z.string().refine((str) => {
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
}, 'Must be valid JSON string');

/**
 * Optional JSON string
 */
export const optionalJsonStringSchema = jsonStringSchema.nullable().optional();

// =============================================================================
// Enum Schemas
// =============================================================================

export const syncStateSchema = z.enum(['clean', 'dirty', 'syncing', 'error'] as const) satisfies z.ZodType<SyncState>;

export const userStatusSchema = z.enum(['active', 'inactive', 'suspended', 'pending'] as const) satisfies z.ZodType<UserStatus>;

export const teamRoleSchema = z.enum(['owner', 'admin', 'member', 'viewer'] as const) satisfies z.ZodType<TeamRole>;

export const sessionTypeSchema = z.enum(['ask', 'listen', 'summary'] as const) satisfies z.ZodType<SessionType>;

export const aiMessageRoleSchema = z.enum(['user', 'assistant', 'system'] as const) satisfies z.ZodType<AIMessageRole>;

export const teamStatusSchema = z.enum(['active', 'inactive', 'archived'] as const) satisfies z.ZodType<TeamStatus>;

// =============================================================================
// Database Table Schemas
// =============================================================================

/**
 * Users table validation schema
 */
export const usersTableSchema = z.object({
  uid: z.string().min(1),
  display_name: z.string().min(1),
  email: emailSchema,
  created_at: timestampSchema.optional(),
  auto_update_enabled: z.number().int().min(0).max(1).optional(),
  has_migrated_to_firebase: z.number().int().min(0).max(1).optional(),
  team_id: z.string().nullable().optional(),
  role: teamRoleSchema.optional(),
  permissions: optionalJsonStringSchema,
  last_active_at: optionalTimestampSchema,
  status: userStatusSchema.optional(),
});

/**
 * New user creation schema
 */
export const newUserSchema = usersTableSchema.omit({
  created_at: true,
}).extend({
  created_at: timestampSchema.optional(),
});

/**
 * User update schema
 */
export const userUpdateSchema = usersTableSchema.partial().omit({
  uid: true,
});

/**
 * Sessions table validation schema
 */
export const sessionsTableSchema = z.object({
  id: uuidSchema,
  uid: z.string().min(1),
  title: z.string().nullable().optional(),
  session_type: sessionTypeSchema.optional(),
  started_at: optionalTimestampSchema,
  ended_at: optionalTimestampSchema,
  sync_state: syncStateSchema.optional(),
  updated_at: optionalTimestampSchema,
});

/**
 * New session creation schema
 */
export const newSessionSchema = sessionsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Session update schema
 */
export const sessionUpdateSchema = sessionsTableSchema.partial().omit({
  id: true,
  uid: true,
});

/**
 * Transcripts table validation schema
 */
export const transcriptsTableSchema = z.object({
  id: uuidSchema,
  session_id: uuidSchema,
  start_at: optionalTimestampSchema,
  end_at: optionalTimestampSchema,
  speaker: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
  lang: z.string().nullable().optional(),
  created_at: optionalTimestampSchema,
  sync_state: syncStateSchema.optional(),
});

/**
 * New transcript creation schema
 */
export const newTranscriptSchema = transcriptsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Transcript update schema
 */
export const transcriptUpdateSchema = transcriptsTableSchema.partial().omit({
  id: true,
  session_id: true,
});

/**
 * AI Messages table validation schema
 */
export const aiMessagesTableSchema = z.object({
  id: uuidSchema,
  session_id: uuidSchema,
  sent_at: optionalTimestampSchema,
  role: z.string().nullable().optional(),
  content: z.string().nullable().optional(),
  tokens: z.number().int().min(0).nullable().optional(),
  model: z.string().nullable().optional(),
  created_at: optionalTimestampSchema,
  sync_state: syncStateSchema.optional(),
});

/**
 * New AI message creation schema
 */
export const newAIMessageSchema = aiMessagesTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * AI message update schema
 */
export const aiMessageUpdateSchema = aiMessagesTableSchema.partial().omit({
  id: true,
  session_id: true,
});

/**
 * Summaries table validation schema
 */
export const summariesTableSchema = z.object({
  session_id: uuidSchema,
  generated_at: optionalTimestampSchema,
  model: z.string().nullable().optional(),
  text: z.string().nullable().optional(),
  tldr: z.string().nullable().optional(),
  bullet_json: optionalJsonStringSchema,
  action_json: optionalJsonStringSchema,
  tokens_used: z.number().int().min(0).nullable().optional(),
  updated_at: optionalTimestampSchema,
  sync_state: syncStateSchema.optional(),
});

/**
 * New summary creation schema
 */
export const newSummarySchema = summariesTableSchema;

/**
 * Summary update schema
 */
export const summaryUpdateSchema = summariesTableSchema.partial().omit({
  session_id: true,
});

/**
 * Prompt Presets table validation schema
 */
export const promptPresetsTableSchema = z.object({
  id: uuidSchema,
  uid: z.string().min(1),
  title: z.string().min(1),
  prompt: z.string().min(1),
  is_default: z.number().int().min(0).max(1),
  created_at: optionalTimestampSchema,
  sync_state: syncStateSchema.optional(),
});

/**
 * New prompt preset creation schema
 */
export const newPromptPresetSchema = promptPresetsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Prompt preset update schema
 */
export const promptPresetUpdateSchema = promptPresetsTableSchema.partial().omit({
  id: true,
  uid: true,
});

/**
 * Ollama Models table validation schema
 */
export const ollamaModelsTableSchema = z.object({
  name: z.string().min(1),
  size: z.string().min(1),
  installed: z.number().int().min(0).max(1).optional(),
  installing: z.number().int().min(0).max(1).optional(),
});

/**
 * New Ollama model creation schema
 */
export const newOllamaModelSchema = ollamaModelsTableSchema;

/**
 * Ollama model update schema
 */
export const ollamaModelUpdateSchema = ollamaModelsTableSchema.partial().omit({
  name: true,
});

/**
 * Whisper Models table validation schema
 */
export const whisperModelsTableSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  size: z.string().min(1),
  installed: z.number().int().min(0).max(1).optional(),
  installing: z.number().int().min(0).max(1).optional(),
});

/**
 * New Whisper model creation schema
 */
export const newWhisperModelSchema = whisperModelsTableSchema;

/**
 * Whisper model update schema
 */
export const whisperModelUpdateSchema = whisperModelsTableSchema.partial().omit({
  id: true,
});

/**
 * Provider Settings table validation schema
 */
export const providerSettingsTableSchema = z.object({
  provider: z.string().min(1),
  api_key: z.string().nullable().optional(),
  selected_llm_model: z.string().nullable().optional(),
  selected_stt_model: z.string().nullable().optional(),
  is_active_llm: z.number().int().min(0).max(1).optional(),
  is_active_stt: z.number().int().min(0).max(1).optional(),
  created_at: optionalTimestampSchema,
  updated_at: optionalTimestampSchema,
});

/**
 * New provider settings creation schema
 */
export const newProviderSettingsSchema = providerSettingsTableSchema;

/**
 * Provider settings update schema
 */
export const providerSettingsUpdateSchema = providerSettingsTableSchema.partial().omit({
  provider: true,
});

/**
 * Shortcuts table validation schema
 */
export const shortcutsTableSchema = z.object({
  action: z.string().min(1),
  accelerator: z.string().min(1),
  created_at: optionalTimestampSchema,
});

/**
 * New shortcut creation schema
 */
export const newShortcutSchema = shortcutsTableSchema;

/**
 * Shortcut update schema
 */
export const shortcutUpdateSchema = shortcutsTableSchema.partial().omit({
  action: true,
});

/**
 * Permissions table validation schema
 */
export const permissionsTableSchema = z.object({
  uid: z.string().min(1),
  keychain_completed: z.number().int().min(0).max(1).optional(),
});

/**
 * New permission creation schema
 */
export const newPermissionSchema = permissionsTableSchema;

/**
 * Permission update schema
 */
export const permissionUpdateSchema = permissionsTableSchema.partial().omit({
  uid: true,
});

/**
 * Teams table validation schema
 */
export const teamsTableSchema = z.object({
  id: uuidSchema,
  name: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  owner_id: z.string().min(1),
  settings: optionalJsonStringSchema,
  created_at: timestampSchema,
  updated_at: timestampSchema,
  status: teamStatusSchema.optional(),
});

/**
 * New team creation schema
 */
export const newTeamSchema = teamsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Team update schema
 */
export const teamUpdateSchema = teamsTableSchema.partial().omit({
  id: true,
  owner_id: true,
  created_at: true,
});

/**
 * Team Members table validation schema
 */
export const teamMembersTableSchema = z.object({
  id: uuidSchema,
  team_id: uuidSchema,
  user_id: z.string().min(1),
  role: teamRoleSchema.optional(),
  permissions: optionalJsonStringSchema,
  invited_by: z.string().nullable().optional(),
  joined_at: timestampSchema,
  last_active_at: optionalTimestampSchema,
  status: userStatusSchema.optional(),
});

/**
 * New team member creation schema
 */
export const newTeamMemberSchema = teamMembersTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Team member update schema
 */
export const teamMemberUpdateSchema = teamMembersTableSchema.partial().omit({
  id: true,
  team_id: true,
  user_id: true,
  joined_at: true,
});

/**
 * Team Activity Logs table validation schema
 */
export const teamActivityLogsTableSchema = z.object({
  id: uuidSchema,
  team_id: uuidSchema,
  user_id: z.string().min(1),
  action: z.string().min(1),
  resource_type: z.string().nullable().optional(),
  resource_id: z.string().nullable().optional(),
  metadata: optionalJsonStringSchema,
  ip_address: z.string().ip().nullable().optional(),
  user_agent: z.string().nullable().optional(),
  created_at: timestampSchema,
  session_id: z.string().nullable().optional(),
});

/**
 * New team activity log creation schema
 */
export const newTeamActivityLogSchema = teamActivityLogsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Collaboration Sessions table validation schema
 */
export const collaborationSessionsTableSchema = z.object({
  id: uuidSchema,
  team_id: uuidSchema,
  session_id: uuidSchema,
  creator_id: z.string().min(1),
  participants: optionalJsonStringSchema,
  session_type: sessionTypeSchema.optional(),
  settings: optionalJsonStringSchema,
  status: z.string().optional(),
  started_at: timestampSchema,
  ended_at: optionalTimestampSchema,
  last_activity_at: optionalTimestampSchema,
  sync_state: syncStateSchema.optional(),
});

/**
 * New collaboration session creation schema
 */
export const newCollaborationSessionSchema = collaborationSessionsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Collaboration session update schema
 */
export const collaborationSessionUpdateSchema = collaborationSessionsTableSchema.partial().omit({
  id: true,
  team_id: true,
  session_id: true,
  creator_id: true,
  started_at: true,
});

/**
 * Team Feature Flags table validation schema
 */
export const teamFeatureFlagsTableSchema = z.object({
  id: uuidSchema,
  team_id: uuidSchema,
  feature_key: z.string().min(1),
  enabled: z.number().int().min(0).max(1).optional(),
  config: optionalJsonStringSchema,
  rollout_percentage: z.number().int().min(0).max(100).optional(),
  target_users: optionalJsonStringSchema,
  created_at: timestampSchema,
  updated_at: timestampSchema,
  created_by: z.string().min(1),
});

/**
 * New team feature flag creation schema
 */
export const newTeamFeatureFlagSchema = teamFeatureFlagsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Team feature flag update schema
 */
export const teamFeatureFlagUpdateSchema = teamFeatureFlagsTableSchema.partial().omit({
  id: true,
  team_id: true,
  created_at: true,
  created_by: true,
});

/**
 * Permission Templates table validation schema
 */
export const permissionTemplatesTableSchema = z.object({
  id: uuidSchema,
  team_id: uuidSchema,
  name: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  permissions: jsonStringSchema,
  is_default: z.number().int().min(0).max(1).optional(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
  created_by: z.string().min(1),
});

/**
 * New permission template creation schema
 */
export const newPermissionTemplateSchema = permissionTemplatesTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Permission template update schema
 */
export const permissionTemplateUpdateSchema = permissionTemplatesTableSchema.partial().omit({
  id: true,
  team_id: true,
  created_at: true,
  created_by: true,
});

/**
 * Integrations table validation schema
 */
export const integrationsTableSchema = z.object({
  id: uuidSchema,
  team_id: uuidSchema,
  provider: z.string().min(1),
  name: z.string().min(1).max(100),
  description: z.string().max(500).nullable().optional(),
  config: jsonStringSchema,
  auth_type: z.enum(['oauth', 'api_key', 'webhook']),
  auth_data: z.string().nullable().optional(),
  webhook_url: z.string().url().nullable().optional(),
  webhook_secret: z.string().nullable().optional(),
  status: z.string().optional(),
  last_sync_at: optionalTimestampSchema,
  next_sync_at: optionalTimestampSchema,
  sync_frequency: z.number().int().min(0).optional(),
  rate_limit_per_minute: z.number().int().min(0).optional(),
  retry_count: z.number().int().min(0).optional(),
  last_error: z.string().nullable().optional(),
  created_by: z.string().min(1),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

/**
 * New integration creation schema
 */
export const newIntegrationSchema = integrationsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Integration update schema
 */
export const integrationUpdateSchema = integrationsTableSchema.partial().omit({
  id: true,
  team_id: true,
  created_at: true,
  created_by: true,
});

/**
 * Integration Events table validation schema
 */
export const integrationEventsTableSchema = z.object({
  id: uuidSchema,
  integration_id: uuidSchema,
  event_type: z.string().min(1),
  event_source: z.enum(['external', 'internal']),
  payload: optionalJsonStringSchema,
  processing_status: z.string().optional(),
  workflow_id: z.string().nullable().optional(),
  retry_count: z.number().int().min(0).optional(),
  error_message: z.string().nullable().optional(),
  processed_at: optionalTimestampSchema,
  created_at: timestampSchema,
});

/**
 * New integration event creation schema
 */
export const newIntegrationEventSchema = integrationEventsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Integration event update schema
 */
export const integrationEventUpdateSchema = integrationEventsTableSchema.partial().omit({
  id: true,
  integration_id: true,
  created_at: true,
});

/**
 * Integration Data Mappings table validation schema
 */
export const integrationDataMappingsTableSchema = z.object({
  id: uuidSchema,
  integration_id: uuidSchema,
  source_field: z.string().min(1),
  target_field: z.string().min(1),
  transformation_rules: optionalJsonStringSchema,
  is_bidirectional: z.number().int().min(0).max(1).optional(),
  created_at: timestampSchema,
  updated_at: timestampSchema,
});

/**
 * New integration data mapping creation schema
 */
export const newIntegrationDataMappingSchema = integrationDataMappingsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Integration data mapping update schema
 */
export const integrationDataMappingUpdateSchema = integrationDataMappingsTableSchema.partial().omit({
  id: true,
  integration_id: true,
  created_at: true,
});

/**
 * Integration Audit Logs table validation schema
 */
export const integrationAuditLogsTableSchema = z.object({
  id: uuidSchema,
  integration_id: uuidSchema,
  user_id: z.string().nullable().optional(),
  action: z.string().min(1),
  resource_type: z.string().nullable().optional(),
  resource_id: z.string().nullable().optional(),
  changes: optionalJsonStringSchema,
  metadata: optionalJsonStringSchema,
  ip_address: z.string().ip().nullable().optional(),
  user_agent: z.string().nullable().optional(),
  created_at: timestampSchema,
});

/**
 * New integration audit log creation schema
 */
export const newIntegrationAuditLogSchema = integrationAuditLogsTableSchema.omit({
  id: true,
}).extend({
  id: uuidSchema.optional(),
});

/**
 * Integration Rate Limits table validation schema
 */
export const integrationRateLimitsTableSchema = z.object({
  integration_id: uuidSchema,
  current_requests: z.number().int().min(0).optional(),
  window_start: timestampSchema,
  window_duration: z.number().int().min(0),
  max_requests: z.number().int().min(0),
  reset_at: timestampSchema,
  updated_at: timestampSchema,
});

/**
 * New integration rate limit creation schema
 */
export const newIntegrationRateLimitSchema = integrationRateLimitsTableSchema;

/**
 * Integration rate limit update schema
 */
export const integrationRateLimitUpdateSchema = integrationRateLimitsTableSchema.partial().omit({
  integration_id: true,
});

/**
 * Schema Migrations table validation schema
 */
export const schemaMigrationsTableSchema = z.object({
  version: z.number().int().min(0),
  applied_at: timestampSchema,
  description: z.string().nullable().optional(),
});

/**
 * New schema migration creation schema
 */
export const newSchemaMigrationSchema = schemaMigrationsTableSchema;

// =============================================================================
// Compound Validation Schemas
// =============================================================================

/**
 * Complete database schema validation
 */
export const databaseSchema = z.object({
  users: z.array(usersTableSchema),
  sessions: z.array(sessionsTableSchema),
  transcripts: z.array(transcriptsTableSchema),
  ai_messages: z.array(aiMessagesTableSchema),
  summaries: z.array(summariesTableSchema),
  prompt_presets: z.array(promptPresetsTableSchema),
  ollama_models: z.array(ollamaModelsTableSchema),
  whisper_models: z.array(whisperModelsTableSchema),
  provider_settings: z.array(providerSettingsTableSchema),
  shortcuts: z.array(shortcutsTableSchema),
  permissions: z.array(permissionsTableSchema),
  teams: z.array(teamsTableSchema),
  team_members: z.array(teamMembersTableSchema),
  team_activity_logs: z.array(teamActivityLogsTableSchema),
  collaboration_sessions: z.array(collaborationSessionsTableSchema),
  team_feature_flags: z.array(teamFeatureFlagsTableSchema),
  permission_templates: z.array(permissionTemplatesTableSchema),
  integrations: z.array(integrationsTableSchema),
  integration_events: z.array(integrationEventsTableSchema),
  integration_data_mappings: z.array(integrationDataMappingsTableSchema),
  integration_audit_logs: z.array(integrationAuditLogsTableSchema),
  integration_rate_limits: z.array(integrationRateLimitsTableSchema),
  schema_migrations: z.array(schemaMigrationsTableSchema),
});

// =============================================================================
// Helper Functions
// =============================================================================

/**
 * Validate database table row
 */
export function validateTableRow<T>(
  schema: z.ZodSchema<T>,
  data: unknown,
  tableName: string
): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(
      `Validation failed for ${tableName}: ${result.error.message}`
    );
  }
  return result.data;
}

/**
 * Validate array of database rows
 */
export function validateTableRows<T>(
  schema: z.ZodSchema<T>,
  data: unknown[],
  tableName: string
): T[] {
  return data.map((row, index) => {
    try {
      return validateTableRow(schema, row, tableName);
    } catch (error) {
      throw new Error(
        `Validation failed for ${tableName} at index ${index}: ${error instanceof Error ? error.message : 'Unknown error'}`
      );
    }
  });
}

/**
 * Safely parse JSON string with validation
 */
export function parseJsonString<T>(
  schema: z.ZodSchema<T>,
  jsonString: string | null | undefined,
  defaultValue: T
): T {
  if (!jsonString) {
    return defaultValue;
  }
  
  try {
    const parsed = JSON.parse(jsonString);
    const result = schema.safeParse(parsed);
    return result.success ? result.data : defaultValue;
  } catch {
    return defaultValue;
  }
}

/**
 * Validate and stringify JSON data
 */
export function stringifyJsonData<T>(
  schema: z.ZodSchema<T>,
  data: T
): string {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new Error(`JSON validation failed: ${result.error.message}`);
  }
  return JSON.stringify(result.data);
}