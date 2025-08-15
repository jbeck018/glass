// Schema version for tracking migrations
export const SCHEMA_VERSION = 2;

interface TableColumn {
    name: string;
    type: string;
}

interface TableSchema {
    columns: TableColumn[];
    indexes?: string[];
    unique_constraints?: string[];
    triggers?: string[];
}

interface DatabaseSchema {
    [tableName: string]: TableSchema;
}

export const LATEST_SCHEMA: DatabaseSchema = {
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

// Export everything as named exports
export { LATEST_SCHEMA };
export default LATEST_SCHEMA; 