// Schema version for tracking migrations
export const SCHEMA_VERSION = 2;

// Database column definition interface
export interface ColumnDefinition {
  name: string;
  type: string;
}

// Table definition interface
export interface TableDefinition {
  columns: ColumnDefinition[];
  indexes?: string[];
  constraints?: string[];
}

// Schema definition interface
export interface SchemaDefinition {
  [tableName: string]: TableDefinition;
}

// Base entity interface with common fields
export interface BaseEntity {
  id?: string;
  created_at?: number;
  updated_at?: number;
}

// Sync state type for entities that sync between local and cloud
export type SyncState = 'clean' | 'dirty' | 'syncing' | 'error';

// User role types
export type UserRole = 'owner' | 'admin' | 'member' | 'viewer';

// User status types
export type UserStatus = 'active' | 'inactive' | 'suspended' | 'pending';

// Session types
export type SessionType = 'ask' | 'listen' | 'collaboration';

// Team status types
export type TeamStatus = 'active' | 'inactive' | 'suspended';

// Processing status for integration events
export type ProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

// Integration auth types
export type IntegrationAuthType = 'oauth' | 'api_key' | 'webhook';

// Integration status types
export type IntegrationStatus = 'active' | 'inactive' | 'error';

// Event types for integration events
export type IntegrationEventType = 'webhook' | 'sync' | 'api_call';

// Event sources for integration events
export type IntegrationEventSource = 'external' | 'internal';

// User entity interface
export interface User extends BaseEntity {
  uid: string;
  display_name: string;
  email: string;
  auto_update_enabled?: boolean;
  has_migrated_to_firebase?: boolean;
  team_id?: string;
  role?: UserRole;
  permissions?: string; // JSON string for flexible permissions
  last_active_at?: number;
  status?: UserStatus;
}

// Session entity interface
export interface Session extends BaseEntity {
  id: string;
  uid: string;
  title?: string;
  session_type?: SessionType;
  started_at?: number;
  ended_at?: number;
  sync_state?: SyncState;
}

// Transcript entity interface
export interface Transcript extends BaseEntity {
  id: string;
  session_id: string;
  start_at?: number;
  end_at?: number;
  speaker?: string;
  text?: string;
  lang?: string;
  sync_state?: SyncState;
}

// AI Message entity interface
export interface AIMessage extends BaseEntity {
  id: string;
  session_id: string;
  sent_at?: number;
  role?: string;
  content?: string;
  tokens?: number;
  model?: string;
  sync_state?: SyncState;
}

// Summary entity interface
export interface Summary {
  session_id: string;
  generated_at?: number;
  model?: string;
  text?: string;
  tldr?: string;
  bullet_json?: string;
  action_json?: string;
  tokens_used?: number;
  updated_at?: number;
  sync_state?: SyncState;
}

// Prompt Preset entity interface
export interface PromptPreset extends BaseEntity {
  id: string;
  uid: string;
  title: string;
  prompt: string;
  is_default: boolean;
  sync_state?: SyncState;
}

// Ollama Model entity interface
export interface OllamaModel {
  name: string;
  size: string;
  installed?: boolean;
  installing?: boolean;
}

// Whisper Model entity interface
export interface WhisperModel {
  id: string;
  name: string;
  size: string;
  installed?: boolean;
  installing?: boolean;
}

// Provider Settings entity interface
export interface ProviderSettings {
  provider: string;
  api_key?: string;
  selected_llm_model?: string;
  selected_stt_model?: string;
  is_active_llm?: boolean;
  is_active_stt?: boolean;
  created_at?: number;
  updated_at?: number;
}

// Shortcut entity interface
export interface Shortcut {
  action: string;
  accelerator: string;
  created_at?: number;
}

// Permission entity interface
export interface Permission {
  uid: string;
  keychain_completed?: boolean;
}

// Team entity interface
export interface Team extends BaseEntity {
  id: string;
  name: string;
  description?: string;
  owner_id: string;
  settings?: string; // JSON for team settings
  status?: TeamStatus;
}

// Team Member entity interface
export interface TeamMember extends BaseEntity {
  id: string;
  team_id: string;
  user_id: string;
  role: UserRole;
  permissions?: string; // JSON for member-specific permissions
  invited_by?: string;
  joined_at: number;
  last_active_at?: number;
  status?: UserStatus;
}

// Team Activity Log entity interface
export interface TeamActivityLog extends BaseEntity {
  id: string;
  team_id: string;
  user_id: string;
  action: string;
  resource_type?: string;
  resource_id?: string;
  metadata?: string; // JSON for additional context
  ip_address?: string;
  user_agent?: string;
  session_id?: string;
}

// Collaboration Session entity interface
export interface CollaborationSession extends BaseEntity {
  id: string;
  team_id: string;
  session_id: string;
  creator_id: string;
  participants?: string; // JSON array of user IDs
  session_type?: SessionType;
  settings?: string; // JSON for session-specific settings
  status?: string;
  started_at: number;
  ended_at?: number;
  last_activity_at?: number;
  sync_state?: SyncState;
}

// Team Feature Flag entity interface
export interface TeamFeatureFlag extends BaseEntity {
  id: string;
  team_id: string;
  feature_key: string;
  enabled?: boolean;
  config?: string; // JSON for feature configuration
  rollout_percentage?: number;
  target_users?: string; // JSON array of specific user IDs
  created_by: string;
}

// Permission Template entity interface
export interface PermissionTemplate extends BaseEntity {
  id: string;
  team_id: string;
  name: string;
  description?: string;
  permissions: string; // JSON object with permissions
  is_default?: boolean;
  created_by: string;
}

// Integration entity interface
export interface Integration extends BaseEntity {
  id: string;
  team_id: string;
  provider: string; // slack, salesforce, hubspot, etc.
  name: string;
  description?: string;
  config: string; // JSON config (encrypted)
  auth_type: IntegrationAuthType;
  auth_data?: string; // Encrypted auth credentials
  webhook_url?: string; // Unique webhook endpoint
  webhook_secret?: string; // Webhook verification secret
  status?: IntegrationStatus;
  last_sync_at?: number;
  next_sync_at?: number;
  sync_frequency?: number; // seconds
  rate_limit_per_minute?: number;
  retry_count?: number;
  last_error?: string;
  created_by: string;
}

// Integration Event entity interface
export interface IntegrationEvent extends BaseEntity {
  id: string;
  integration_id: string;
  event_type: IntegrationEventType;
  event_source: IntegrationEventSource;
  payload?: string; // JSON event data (encrypted if sensitive)
  processing_status?: ProcessingStatus;
  workflow_id?: string; // Temporal workflow ID
  retry_count?: number;
  error_message?: string;
  processed_at?: number;
}

// Integration Data Mapping entity interface
export interface IntegrationDataMapping extends BaseEntity {
  id: string;
  integration_id: string;
  source_field: string;
  target_field: string;
  transformation_rules?: string; // JSON transformation config
  is_bidirectional?: boolean;
}

// Integration Audit Log entity interface
export interface IntegrationAuditLog {
  id: string;
  integration_id: string;
  user_id?: string;
  action: string; // create, update, delete, sync, webhook_received
  resource_type?: string; // contact, deal, message, etc.
  resource_id?: string;
  changes?: string; // JSON of what changed
  metadata?: string; // Additional context (JSON)
  ip_address?: string;
  user_agent?: string;
  created_at: number;
}

// Integration Rate Limit entity interface
export interface IntegrationRateLimit {
  integration_id: string;
  current_requests?: number;
  window_start: number;
  window_duration: number; // seconds
  max_requests: number;
  reset_at: number;
  updated_at: number;
}

// Schema Migration entity interface
export interface SchemaMigration {
  version: number;
  applied_at: number;
  description?: string;
}

// Type-safe entity type union
export type DatabaseEntity = 
  | User
  | Session
  | Transcript
  | AIMessage
  | Summary
  | PromptPreset
  | OllamaModel
  | WhisperModel
  | ProviderSettings
  | Shortcut
  | Permission
  | Team
  | TeamMember
  | TeamActivityLog
  | CollaborationSession
  | TeamFeatureFlag
  | PermissionTemplate
  | Integration
  | IntegrationEvent
  | IntegrationDataMapping
  | IntegrationAuditLog
  | IntegrationRateLimit
  | SchemaMigration;

// Table name type for type safety
export type TableName = keyof typeof LATEST_SCHEMA;

// Entity type mapping for type-safe repository operations
export interface EntityTypeMap {
  users: User;
  sessions: Session;
  transcripts: Transcript;
  ai_messages: AIMessage;
  summaries: Summary;
  prompt_presets: PromptPreset;
  ollama_models: OllamaModel;
  whisper_models: WhisperModel;
  provider_settings: ProviderSettings;
  shortcuts: Shortcut;
  permissions: Permission;
  teams: Team;
  team_members: TeamMember;
  team_activity_logs: TeamActivityLog;
  collaboration_sessions: CollaborationSession;
  team_feature_flags: TeamFeatureFlag;
  permission_templates: PermissionTemplate;
  integrations: Integration;
  integration_events: IntegrationEvent;
  integration_data_mappings: IntegrationDataMapping;
  integration_audit_logs: IntegrationAuditLog;
  integration_rate_limits: IntegrationRateLimit;
  schema_migrations: SchemaMigration;
}

// Generic type for getting entity type from table name
export type EntityFromTable<T extends TableName> = EntityTypeMap[T];

// Database schema definition
export const LATEST_SCHEMA: SchemaDefinition = {
    users: {
        columns: [
            { name: 'uid', type: 'TEXT PRIMARY KEY' },
            { name: 'display_name', type: 'TEXT NOT NULL' },
            { name: 'email', type: 'TEXT NOT NULL' },
            { name: 'created_at', type: 'INTEGER' },
            { name: 'auto_update_enabled', type: 'INTEGER DEFAULT 1' },
            { name: 'has_migrated_to_firebase', type: 'INTEGER DEFAULT 0' },
            // Team management fields
            { name: 'team_id', type: 'TEXT' },
            { name: 'role', type: 'TEXT DEFAULT \'member\'' },
            { name: 'permissions', type: 'TEXT' }, // JSON string for flexible permissions
            { name: 'last_active_at', type: 'INTEGER' },
            { name: 'status', type: 'TEXT DEFAULT \'active\'' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_users_team_id ON users(team_id)',
            'CREATE INDEX IF NOT EXISTS idx_users_role ON users(role)',
            'CREATE INDEX IF NOT EXISTS idx_users_status ON users(status)',
            'CREATE INDEX IF NOT EXISTS idx_users_last_active ON users(last_active_at)'
        ]
    },
    sessions: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' },
            { name: 'uid', type: 'TEXT NOT NULL' },
            { name: 'title', type: 'TEXT' },
            { name: 'session_type', type: 'TEXT DEFAULT \'ask\'' },
            { name: 'started_at', type: 'INTEGER' },
            { name: 'ended_at', type: 'INTEGER' },
            { name: 'sync_state', type: 'TEXT DEFAULT \'clean\'' },
            { name: 'updated_at', type: 'INTEGER' }
        ]
    },
    transcripts: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' },
            { name: 'session_id', type: 'TEXT NOT NULL' },
            { name: 'start_at', type: 'INTEGER' },
            { name: 'end_at', type: 'INTEGER' },
            { name: 'speaker', type: 'TEXT' },
            { name: 'text', type: 'TEXT' },
            { name: 'lang', type: 'TEXT' },
            { name: 'created_at', type: 'INTEGER' },
            { name: 'sync_state', type: 'TEXT DEFAULT \'clean\'' }
        ]
    },
    ai_messages: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' },
            { name: 'session_id', type: 'TEXT NOT NULL' },
            { name: 'sent_at', type: 'INTEGER' },
            { name: 'role', type: 'TEXT' },
            { name: 'content', type: 'TEXT' },
            { name: 'tokens', type: 'INTEGER' },
            { name: 'model', type: 'TEXT' },
            { name: 'created_at', type: 'INTEGER' },
            { name: 'sync_state', type: 'TEXT DEFAULT \'clean\'' }
        ]
    },
    summaries: {
        columns: [
            { name: 'session_id', type: 'TEXT PRIMARY KEY' },
            { name: 'generated_at', type: 'INTEGER' },
            { name: 'model', type: 'TEXT' },
            { name: 'text', type: 'TEXT' },
            { name: 'tldr', type: 'TEXT' },
            { name: 'bullet_json', type: 'TEXT' },
            { name: 'action_json', type: 'TEXT' },
            { name: 'tokens_used', type: 'INTEGER' },
            { name: 'updated_at', type: 'INTEGER' },
            { name: 'sync_state', type: 'TEXT DEFAULT \'clean\'' }
        ]
    },
    prompt_presets: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' },
            { name: 'uid', type: 'TEXT NOT NULL' },
            { name: 'title', type: 'TEXT NOT NULL' },
            { name: 'prompt', type: 'TEXT NOT NULL' },
            { name: 'is_default', type: 'INTEGER NOT NULL' },
            { name: 'created_at', type: 'INTEGER' },
            { name: 'sync_state', type: 'TEXT DEFAULT \'clean\'' }
        ]
    },
    ollama_models: {
        columns: [
            { name: 'name', type: 'TEXT PRIMARY KEY' },
            { name: 'size', type: 'TEXT NOT NULL' },
            { name: 'installed', type: 'INTEGER DEFAULT 0' },
            { name: 'installing', type: 'INTEGER DEFAULT 0' }
        ]
    },
    whisper_models: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' },
            { name: 'name', type: 'TEXT NOT NULL' },
            { name: 'size', type: 'TEXT NOT NULL' },
            { name: 'installed', type: 'INTEGER DEFAULT 0' },
            { name: 'installing', type: 'INTEGER DEFAULT 0' }
        ]
    },
    provider_settings: {
        columns: [
            { name: 'provider', type: 'TEXT NOT NULL' },
            { name: 'api_key', type: 'TEXT' },
            { name: 'selected_llm_model', type: 'TEXT' },
            { name: 'selected_stt_model', type: 'TEXT' },
            { name: 'is_active_llm', type: 'INTEGER DEFAULT 0' },
            { name: 'is_active_stt', type: 'INTEGER DEFAULT 0' },
            { name: 'created_at', type: 'INTEGER' },
            { name: 'updated_at', type: 'INTEGER' }
        ],
        constraints: ['PRIMARY KEY (provider)']
    },
    shortcuts: {
        columns: [
            { name: 'action', type: 'TEXT PRIMARY KEY' },
            { name: 'accelerator', type: 'TEXT NOT NULL' },
            { name: 'created_at', type: 'INTEGER' }
        ]
    },
    permissions: {
        columns: [
            { name: 'uid', type: 'TEXT PRIMARY KEY' },
            { name: 'keychain_completed', type: 'INTEGER DEFAULT 0' }
        ]
    },
    // Enhanced Team Management Tables
    teams: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'name', type: 'TEXT NOT NULL' },
            { name: 'description', type: 'TEXT' },
            { name: 'owner_id', type: 'TEXT NOT NULL' },
            { name: 'settings', type: 'TEXT' }, // JSON for team settings
            { name: 'created_at', type: 'INTEGER NOT NULL' },
            { name: 'updated_at', type: 'INTEGER NOT NULL' },
            { name: 'status', type: 'TEXT DEFAULT \'active\'' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_teams_owner_id ON teams(owner_id)',
            'CREATE INDEX IF NOT EXISTS idx_teams_status ON teams(status)',
            'CREATE INDEX IF NOT EXISTS idx_teams_created_at ON teams(created_at)'
        ],
        constraints: [
            'FOREIGN KEY (owner_id) REFERENCES users(uid) ON DELETE CASCADE'
        ]
    },
    team_members: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'team_id', type: 'TEXT NOT NULL' },
            { name: 'user_id', type: 'TEXT NOT NULL' },
            { name: 'role', type: 'TEXT NOT NULL DEFAULT \'member\'' },
            { name: 'permissions', type: 'TEXT' }, // JSON for member-specific permissions
            { name: 'invited_by', type: 'TEXT' },
            { name: 'joined_at', type: 'INTEGER NOT NULL' },
            { name: 'last_active_at', type: 'INTEGER' },
            { name: 'status', type: 'TEXT DEFAULT \'active\'' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_team_members_team_id ON team_members(team_id)',
            'CREATE INDEX IF NOT EXISTS idx_team_members_user_id ON team_members(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_team_members_role ON team_members(role)',
            'CREATE INDEX IF NOT EXISTS idx_team_members_status ON team_members(status)',
            'CREATE UNIQUE INDEX IF NOT EXISTS idx_team_members_unique ON team_members(team_id, user_id)'
        ],
        constraints: [
            'FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE',
            'FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE',
            'FOREIGN KEY (invited_by) REFERENCES users(uid) ON DELETE SET NULL'
        ]
    },
    team_activity_logs: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'team_id', type: 'TEXT NOT NULL' },
            { name: 'user_id', type: 'TEXT NOT NULL' },
            { name: 'action', type: 'TEXT NOT NULL' },
            { name: 'resource_type', type: 'TEXT' },
            { name: 'resource_id', type: 'TEXT' },
            { name: 'metadata', type: 'TEXT' }, // JSON for additional context
            { name: 'ip_address', type: 'TEXT' },
            { name: 'user_agent', type: 'TEXT' },
            { name: 'created_at', type: 'INTEGER NOT NULL' },
            { name: 'session_id', type: 'TEXT' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_activity_logs_team_id ON team_activity_logs(team_id)',
            'CREATE INDEX IF NOT EXISTS idx_activity_logs_user_id ON team_activity_logs(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_activity_logs_action ON team_activity_logs(action)',
            'CREATE INDEX IF NOT EXISTS idx_activity_logs_created_at ON team_activity_logs(created_at)',
            'CREATE INDEX IF NOT EXISTS idx_activity_logs_resource ON team_activity_logs(resource_type, resource_id)',
            'CREATE INDEX IF NOT EXISTS idx_activity_logs_session ON team_activity_logs(session_id)'
        ],
        constraints: [
            'FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE',
            'FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE CASCADE'
        ]
    },
    collaboration_sessions: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'team_id', type: 'TEXT NOT NULL' },
            { name: 'session_id', type: 'TEXT NOT NULL' },
            { name: 'creator_id', type: 'TEXT NOT NULL' },
            { name: 'participants', type: 'TEXT' }, // JSON array of user IDs
            { name: 'session_type', type: 'TEXT DEFAULT \'ask\'' },
            { name: 'settings', type: 'TEXT' }, // JSON for session-specific settings
            { name: 'status', type: 'TEXT DEFAULT \'active\'' },
            { name: 'started_at', type: 'INTEGER NOT NULL' },
            { name: 'ended_at', type: 'INTEGER' },
            { name: 'last_activity_at', type: 'INTEGER' },
            { name: 'sync_state', type: 'TEXT DEFAULT \'clean\'' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_collab_sessions_team_id ON collaboration_sessions(team_id)',
            'CREATE INDEX IF NOT EXISTS idx_collab_sessions_session_id ON collaboration_sessions(session_id)',
            'CREATE INDEX IF NOT EXISTS idx_collab_sessions_creator ON collaboration_sessions(creator_id)',
            'CREATE INDEX IF NOT EXISTS idx_collab_sessions_status ON collaboration_sessions(status)',
            'CREATE INDEX IF NOT EXISTS idx_collab_sessions_started_at ON collaboration_sessions(started_at)',
            'CREATE INDEX IF NOT EXISTS idx_collab_sessions_activity ON collaboration_sessions(last_activity_at)'
        ],
        constraints: [
            'FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE',
            'FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE',
            'FOREIGN KEY (creator_id) REFERENCES users(uid) ON DELETE CASCADE'
        ]
    },
    team_feature_flags: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'team_id', type: 'TEXT NOT NULL' },
            { name: 'feature_key', type: 'TEXT NOT NULL' },
            { name: 'enabled', type: 'INTEGER DEFAULT 0' },
            { name: 'config', type: 'TEXT' }, // JSON for feature configuration
            { name: 'rollout_percentage', type: 'INTEGER DEFAULT 100' },
            { name: 'target_users', type: 'TEXT' }, // JSON array of specific user IDs
            { name: 'created_at', type: 'INTEGER NOT NULL' },
            { name: 'updated_at', type: 'INTEGER NOT NULL' },
            { name: 'created_by', type: 'TEXT NOT NULL' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_feature_flags_team_id ON team_feature_flags(team_id)',
            'CREATE INDEX IF NOT EXISTS idx_feature_flags_feature_key ON team_feature_flags(feature_key)',
            'CREATE INDEX IF NOT EXISTS idx_feature_flags_enabled ON team_feature_flags(enabled)',
            'CREATE UNIQUE INDEX IF NOT EXISTS idx_feature_flags_unique ON team_feature_flags(team_id, feature_key)'
        ],
        constraints: [
            'FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE',
            'FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE'
        ]
    },
    permission_templates: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'team_id', type: 'TEXT NOT NULL' },
            { name: 'name', type: 'TEXT NOT NULL' },
            { name: 'description', type: 'TEXT' },
            { name: 'permissions', type: 'TEXT NOT NULL' }, // JSON object with permissions
            { name: 'is_default', type: 'INTEGER DEFAULT 0' },
            { name: 'created_at', type: 'INTEGER NOT NULL' },
            { name: 'updated_at', type: 'INTEGER NOT NULL' },
            { name: 'created_by', type: 'TEXT NOT NULL' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_permission_templates_team_id ON permission_templates(team_id)',
            'CREATE INDEX IF NOT EXISTS idx_permission_templates_name ON permission_templates(name)',
            'CREATE INDEX IF NOT EXISTS idx_permission_templates_default ON permission_templates(is_default)',
            'CREATE UNIQUE INDEX IF NOT EXISTS idx_permission_templates_unique ON permission_templates(team_id, name)'
        ],
        constraints: [
            'FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE',
            'FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE'
        ]
    },
    // Integration Management Tables
    integrations: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'team_id', type: 'TEXT NOT NULL' },
            { name: 'provider', type: 'TEXT NOT NULL' }, // slack, salesforce, hubspot, etc.
            { name: 'name', type: 'TEXT NOT NULL' },
            { name: 'description', type: 'TEXT' },
            { name: 'config', type: 'TEXT NOT NULL' }, // JSON config (encrypted)
            { name: 'auth_type', type: 'TEXT NOT NULL' }, // oauth, api_key, webhook
            { name: 'auth_data', type: 'TEXT' }, // Encrypted auth credentials
            { name: 'webhook_url', type: 'TEXT' }, // Unique webhook endpoint
            { name: 'webhook_secret', type: 'TEXT' }, // Webhook verification secret
            { name: 'status', type: 'TEXT DEFAULT \'active\'' }, // active, inactive, error
            { name: 'last_sync_at', type: 'INTEGER' },
            { name: 'next_sync_at', type: 'INTEGER' },
            { name: 'sync_frequency', type: 'INTEGER DEFAULT 300' }, // seconds
            { name: 'rate_limit_per_minute', type: 'INTEGER DEFAULT 60' },
            { name: 'retry_count', type: 'INTEGER DEFAULT 0' },
            { name: 'last_error', type: 'TEXT' },
            { name: 'created_by', type: 'TEXT NOT NULL' },
            { name: 'created_at', type: 'INTEGER NOT NULL' },
            { name: 'updated_at', type: 'INTEGER NOT NULL' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_integrations_team_id ON integrations(team_id)',
            'CREATE INDEX IF NOT EXISTS idx_integrations_provider ON integrations(provider)',
            'CREATE INDEX IF NOT EXISTS idx_integrations_status ON integrations(status)',
            'CREATE INDEX IF NOT EXISTS idx_integrations_next_sync ON integrations(next_sync_at)',
            'CREATE INDEX IF NOT EXISTS idx_integrations_webhook ON integrations(webhook_url)',
            'CREATE UNIQUE INDEX IF NOT EXISTS idx_integrations_team_provider ON integrations(team_id, provider, name)'
        ],
        constraints: [
            'FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE',
            'FOREIGN KEY (created_by) REFERENCES users(uid) ON DELETE CASCADE'
        ]
    },
    integration_events: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'integration_id', type: 'TEXT NOT NULL' },
            { name: 'event_type', type: 'TEXT NOT NULL' }, // webhook, sync, api_call
            { name: 'event_source', type: 'TEXT NOT NULL' }, // external, internal
            { name: 'payload', type: 'TEXT' }, // JSON event data (encrypted if sensitive)
            { name: 'processing_status', type: 'TEXT DEFAULT \'pending\'' }, // pending, processing, completed, failed
            { name: 'workflow_id', type: 'TEXT' }, // Temporal workflow ID
            { name: 'retry_count', type: 'INTEGER DEFAULT 0' },
            { name: 'error_message', type: 'TEXT' },
            { name: 'processed_at', type: 'INTEGER' },
            { name: 'created_at', type: 'INTEGER NOT NULL' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_integration_events_integration_id ON integration_events(integration_id)',
            'CREATE INDEX IF NOT EXISTS idx_integration_events_type ON integration_events(event_type)',
            'CREATE INDEX IF NOT EXISTS idx_integration_events_status ON integration_events(processing_status)',
            'CREATE INDEX IF NOT EXISTS idx_integration_events_workflow ON integration_events(workflow_id)',
            'CREATE INDEX IF NOT EXISTS idx_integration_events_created_at ON integration_events(created_at)'
        ],
        constraints: [
            'FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE'
        ]
    },
    integration_data_mappings: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'integration_id', type: 'TEXT NOT NULL' },
            { name: 'source_field', type: 'TEXT NOT NULL' },
            { name: 'target_field', type: 'TEXT NOT NULL' },
            { name: 'transformation_rules', type: 'TEXT' }, // JSON transformation config
            { name: 'is_bidirectional', type: 'INTEGER DEFAULT 0' },
            { name: 'created_at', type: 'INTEGER NOT NULL' },
            { name: 'updated_at', type: 'INTEGER NOT NULL' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_data_mappings_integration_id ON integration_data_mappings(integration_id)',
            'CREATE INDEX IF NOT EXISTS idx_data_mappings_source_field ON integration_data_mappings(source_field)',
            'CREATE INDEX IF NOT EXISTS idx_data_mappings_target_field ON integration_data_mappings(target_field)'
        ],
        constraints: [
            'FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE'
        ]
    },
    integration_audit_logs: {
        columns: [
            { name: 'id', type: 'TEXT PRIMARY KEY' }, // UUID
            { name: 'integration_id', type: 'TEXT NOT NULL' },
            { name: 'user_id', type: 'TEXT' },
            { name: 'action', type: 'TEXT NOT NULL' }, // create, update, delete, sync, webhook_received
            { name: 'resource_type', type: 'TEXT' }, // contact, deal, message, etc.
            { name: 'resource_id', type: 'TEXT' },
            { name: 'changes', type: 'TEXT' }, // JSON of what changed
            { name: 'metadata', type: 'TEXT' }, // Additional context (JSON)
            { name: 'ip_address', type: 'TEXT' },
            { name: 'user_agent', type: 'TEXT' },
            { name: 'created_at', type: 'INTEGER NOT NULL' }
        ],
        indexes: [
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_integration_id ON integration_audit_logs(integration_id)',
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_user_id ON integration_audit_logs(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON integration_audit_logs(action)',
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_resource ON integration_audit_logs(resource_type, resource_id)',
            'CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON integration_audit_logs(created_at)'
        ],
        constraints: [
            'FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE',
            'FOREIGN KEY (user_id) REFERENCES users(uid) ON DELETE SET NULL'
        ]
    },
    integration_rate_limits: {
        columns: [
            { name: 'integration_id', type: 'TEXT PRIMARY KEY' },
            { name: 'current_requests', type: 'INTEGER DEFAULT 0' },
            { name: 'window_start', type: 'INTEGER NOT NULL' },
            { name: 'window_duration', type: 'INTEGER NOT NULL' }, // seconds
            { name: 'max_requests', type: 'INTEGER NOT NULL' },
            { name: 'reset_at', type: 'INTEGER NOT NULL' },
            { name: 'updated_at', type: 'INTEGER NOT NULL' }
        ],
        constraints: [
            'FOREIGN KEY (integration_id) REFERENCES integrations(id) ON DELETE CASCADE'
        ]
    },
    // Schema version tracking for migrations
    schema_migrations: {
        columns: [
            { name: 'version', type: 'INTEGER PRIMARY KEY' },
            { name: 'applied_at', type: 'INTEGER NOT NULL' },
            { name: 'description', type: 'TEXT' }
        ]
    }
};

// Helper type for creating strict database queries
export type WhereClause<T extends TableName> = Partial<EntityFromTable<T>>;

// Helper type for database operations
export interface DatabaseOperation<T extends TableName> {
  table: T;
  entity: EntityFromTable<T>;
  where?: WhereClause<T>;
}

// Repository interface with type safety
export interface TypedRepository<T extends TableName> {
  create(entity: Omit<EntityFromTable<T>, 'id' | 'created_at' | 'updated_at'>): Promise<EntityFromTable<T>>;
  findById(id: string): Promise<EntityFromTable<T> | null>;
  findMany(where?: WhereClause<T>): Promise<EntityFromTable<T>[]>;
  update(id: string, updates: Partial<EntityFromTable<T>>): Promise<EntityFromTable<T>>;
  delete(id: string): Promise<boolean>;
}

// Type guard functions for runtime type checking
export function isUser(entity: DatabaseEntity): entity is User {
  return 'uid' in entity && 'display_name' in entity && 'email' in entity;
}

export function isSession(entity: DatabaseEntity): entity is Session {
  return 'id' in entity && 'uid' in entity && !('display_name' in entity);
}

export function isTeam(entity: DatabaseEntity): entity is Team {
  return 'id' in entity && 'name' in entity && 'owner_id' in entity;
}

export function isTeamMember(entity: DatabaseEntity): entity is TeamMember {
  return 'team_id' in entity && 'user_id' in entity && 'role' in entity && 'joined_at' in entity;
}

// Validation functions for entity constraints
export function validateUserRole(role: string): role is UserRole {
  return ['owner', 'admin', 'member', 'viewer'].includes(role);
}

export function validateUserStatus(status: string): status is UserStatus {
  return ['active', 'inactive', 'suspended', 'pending'].includes(status);
}

export function validateSessionType(type: string): type is SessionType {
  return ['ask', 'listen', 'collaboration'].includes(type);
}

export function validateSyncState(state: string): state is SyncState {
  return ['clean', 'dirty', 'syncing', 'error'].includes(state);
}

// Schema validation utilities
export function getTableNames(): TableName[] {
  return Object.keys(LATEST_SCHEMA) as TableName[];
}

export function getTableDefinition(tableName: TableName): TableDefinition {
  return LATEST_SCHEMA[tableName];
}

export function getColumnNames(tableName: TableName): string[] {
  return LATEST_SCHEMA[tableName].columns.map(col => col.name);
}

export function getColumnType(tableName: TableName, columnName: string): string | null {
  const column = LATEST_SCHEMA[tableName].columns.find(col => col.name === columnName);
  return column ? column.type : null;
}

// SQL generation helpers with type safety
export function generateCreateTableSQL(tableName: TableName): string {
  const table = LATEST_SCHEMA[tableName];
  const columns = table.columns.map(col => `${col.name} ${col.type}`).join(', ');
  const constraints = table.constraints ? table.constraints.join(', ') : '';
  const allConstraints = constraints ? `, ${constraints}` : '';
  
  return `CREATE TABLE IF NOT EXISTS ${tableName} (${columns}${allConstraints})`;
}

export function generateIndexSQL(tableName: TableName): string[] {
  const table = LATEST_SCHEMA[tableName];
  return table.indexes || [];
}

// Export everything for use throughout the application
export default {
  LATEST_SCHEMA,
  SCHEMA_VERSION,
  getTableNames,
  getTableDefinition,
  getColumnNames,
  getColumnType,
  generateCreateTableSQL,
  generateIndexSQL,
  validateUserRole,
  validateUserStatus,
  validateSessionType,
  validateSyncState,
  isUser,
  isSession,
  isTeam,
  isTeamMember
};