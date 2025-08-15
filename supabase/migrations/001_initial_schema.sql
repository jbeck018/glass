-- MindStream Glass Database Schema Migration
-- Migrated from SQLite schema to PostgreSQL for Supabase
-- Source: src/features/common/config/schema.js

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enable Row Level Security globally
ALTER DATABASE postgres SET row_security = on;

-- Create enum types for better type safety
CREATE TYPE user_role AS ENUM ('owner', 'admin', 'member');
CREATE TYPE user_status AS ENUM ('active', 'inactive', 'suspended');
CREATE TYPE session_type AS ENUM ('ask', 'listen');
CREATE TYPE sync_state AS ENUM ('clean', 'dirty', 'syncing', 'error');
CREATE TYPE team_status AS ENUM ('active', 'inactive', 'archived');
CREATE TYPE member_status AS ENUM ('active', 'inactive', 'invited', 'suspended');
CREATE TYPE integration_status AS ENUM ('active', 'inactive', 'error');
CREATE TYPE integration_auth_type AS ENUM ('oauth', 'api_key', 'webhook');
CREATE TYPE processing_status AS ENUM ('pending', 'processing', 'completed', 'failed');

-- Users table with team management fields
CREATE TABLE users (
    uid TEXT PRIMARY KEY,
    display_name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    auto_update_enabled BOOLEAN DEFAULT TRUE,
    has_migrated_to_firebase BOOLEAN DEFAULT FALSE,
    -- Team management fields
    team_id UUID,
    role user_role DEFAULT 'member',
    permissions JSONB DEFAULT '{}',
    last_active_at TIMESTAMPTZ DEFAULT NOW(),
    status user_status DEFAULT 'active',
    -- Add metadata for better tracking
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    metadata JSONB DEFAULT '{}'
);

-- Create indexes for users table
CREATE INDEX idx_users_team_id ON users(team_id);
CREATE INDEX idx_users_role ON users(role);
CREATE INDEX idx_users_status ON users(status);
CREATE INDEX idx_users_last_active ON users(last_active_at);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_created_at ON users(created_at);

-- Sessions table
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    title TEXT,
    session_type session_type DEFAULT 'ask',
    started_at TIMESTAMPTZ DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    sync_state sync_state DEFAULT 'clean',
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    -- Add metadata for extensibility
    metadata JSONB DEFAULT '{}'
);

-- Create indexes for sessions table
CREATE INDEX idx_sessions_uid ON sessions(uid);
CREATE INDEX idx_sessions_type ON sessions(session_type);
CREATE INDEX idx_sessions_started_at ON sessions(started_at);
CREATE INDEX idx_sessions_sync_state ON sessions(sync_state);
CREATE INDEX idx_sessions_active ON sessions(uid, ended_at) WHERE ended_at IS NULL;

-- Transcripts table
CREATE TABLE transcripts (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    start_at TIMESTAMPTZ,
    end_at TIMESTAMPTZ,
    speaker TEXT,
    text TEXT,
    lang TEXT DEFAULT 'en',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    sync_state sync_state DEFAULT 'clean'
);

-- Create indexes for transcripts table
CREATE INDEX idx_transcripts_session_id ON transcripts(session_id);
CREATE INDEX idx_transcripts_created_at ON transcripts(created_at);
CREATE INDEX idx_transcripts_sync_state ON transcripts(sync_state);

-- AI Messages table
CREATE TABLE ai_messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    sent_at TIMESTAMPTZ DEFAULT NOW(),
    role TEXT NOT NULL,
    content TEXT,
    tokens INTEGER DEFAULT 0,
    model TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    sync_state sync_state DEFAULT 'clean'
);

-- Create indexes for ai_messages table
CREATE INDEX idx_ai_messages_session_id ON ai_messages(session_id);
CREATE INDEX idx_ai_messages_sent_at ON ai_messages(sent_at);
CREATE INDEX idx_ai_messages_role ON ai_messages(role);
CREATE INDEX idx_ai_messages_sync_state ON ai_messages(sync_state);

-- Summaries table
CREATE TABLE summaries (
    session_id TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
    generated_at TIMESTAMPTZ DEFAULT NOW(),
    model TEXT,
    text TEXT,
    tldr TEXT,
    bullet_json JSONB,
    action_json JSONB,
    tokens_used INTEGER DEFAULT 0,
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    sync_state sync_state DEFAULT 'clean'
);

-- Create indexes for summaries table
CREATE INDEX idx_summaries_generated_at ON summaries(generated_at);
CREATE INDEX idx_summaries_model ON summaries(model);
CREATE INDEX idx_summaries_sync_state ON summaries(sync_state);

-- Prompt Presets table
CREATE TABLE prompt_presets (
    id TEXT PRIMARY KEY,
    uid TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    title TEXT NOT NULL,
    prompt TEXT NOT NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    sync_state sync_state DEFAULT 'clean'
);

-- Create indexes for prompt_presets table
CREATE INDEX idx_prompt_presets_uid ON prompt_presets(uid);
CREATE INDEX idx_prompt_presets_default ON prompt_presets(uid, is_default) WHERE is_default = TRUE;
CREATE INDEX idx_prompt_presets_sync_state ON prompt_presets(sync_state);

-- Ollama Models table
CREATE TABLE ollama_models (
    name TEXT PRIMARY KEY,
    size TEXT NOT NULL,
    installed BOOLEAN DEFAULT FALSE,
    installing BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Whisper Models table
CREATE TABLE whisper_models (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    size TEXT NOT NULL,
    installed BOOLEAN DEFAULT FALSE,
    installing BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Provider Settings table
CREATE TABLE provider_settings (
    provider TEXT PRIMARY KEY,
    api_key TEXT, -- Will be encrypted
    selected_llm_model TEXT,
    selected_stt_model TEXT,
    is_active_llm BOOLEAN DEFAULT FALSE,
    is_active_stt BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    -- Add configuration JSON for extensibility
    config JSONB DEFAULT '{}'
);

-- Create indexes for provider_settings
CREATE INDEX idx_provider_settings_active_llm ON provider_settings(is_active_llm) WHERE is_active_llm = TRUE;
CREATE INDEX idx_provider_settings_active_stt ON provider_settings(is_active_stt) WHERE is_active_stt = TRUE;

-- Shortcuts table
CREATE TABLE shortcuts (
    action TEXT PRIMARY KEY,
    accelerator TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Permissions table
CREATE TABLE permissions (
    uid TEXT PRIMARY KEY REFERENCES users(uid) ON DELETE CASCADE,
    keychain_completed BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enhanced Team Management Tables

-- Teams table
CREATE TABLE teams (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name TEXT NOT NULL,
    description TEXT,
    owner_id TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    status team_status DEFAULT 'active'
);

-- Create indexes for teams table
CREATE INDEX idx_teams_owner_id ON teams(owner_id);
CREATE INDEX idx_teams_status ON teams(status);
CREATE INDEX idx_teams_created_at ON teams(created_at);
CREATE INDEX idx_teams_name ON teams(name);

-- Team Members table
CREATE TABLE team_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    role user_role NOT NULL DEFAULT 'member',
    permissions JSONB DEFAULT '{}',
    invited_by TEXT REFERENCES users(uid) ON DELETE SET NULL,
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_active_at TIMESTAMPTZ,
    status member_status DEFAULT 'active'
);

-- Create indexes and constraints for team_members table
CREATE INDEX idx_team_members_team_id ON team_members(team_id);
CREATE INDEX idx_team_members_user_id ON team_members(user_id);
CREATE INDEX idx_team_members_role ON team_members(role);
CREATE INDEX idx_team_members_status ON team_members(status);
CREATE UNIQUE INDEX idx_team_members_unique ON team_members(team_id, user_id);

-- Team Activity Logs table
CREATE TABLE team_activity_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    user_id TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    metadata JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL
);

-- Create indexes for team_activity_logs table
CREATE INDEX idx_activity_logs_team_id ON team_activity_logs(team_id);
CREATE INDEX idx_activity_logs_user_id ON team_activity_logs(user_id);
CREATE INDEX idx_activity_logs_action ON team_activity_logs(action);
CREATE INDEX idx_activity_logs_created_at ON team_activity_logs(created_at);
CREATE INDEX idx_activity_logs_resource ON team_activity_logs(resource_type, resource_id);
CREATE INDEX idx_activity_logs_session ON team_activity_logs(session_id);

-- Collaboration Sessions table
CREATE TABLE collaboration_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    creator_id TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    participants JSONB DEFAULT '[]',
    session_type session_type DEFAULT 'ask',
    settings JSONB DEFAULT '{}',
    status TEXT DEFAULT 'active',
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    last_activity_at TIMESTAMPTZ DEFAULT NOW(),
    sync_state sync_state DEFAULT 'clean'
);

-- Create indexes for collaboration_sessions table
CREATE INDEX idx_collab_sessions_team_id ON collaboration_sessions(team_id);
CREATE INDEX idx_collab_sessions_session_id ON collaboration_sessions(session_id);
CREATE INDEX idx_collab_sessions_creator ON collaboration_sessions(creator_id);
CREATE INDEX idx_collab_sessions_status ON collaboration_sessions(status);
CREATE INDEX idx_collab_sessions_started_at ON collaboration_sessions(started_at);
CREATE INDEX idx_collab_sessions_activity ON collaboration_sessions(last_activity_at);

-- Team Feature Flags table
CREATE TABLE team_feature_flags (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    feature_key TEXT NOT NULL,
    enabled BOOLEAN DEFAULT FALSE,
    config JSONB DEFAULT '{}',
    rollout_percentage INTEGER DEFAULT 100 CHECK (rollout_percentage >= 0 AND rollout_percentage <= 100),
    target_users JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE
);

-- Create indexes and constraints for team_feature_flags table
CREATE INDEX idx_feature_flags_team_id ON team_feature_flags(team_id);
CREATE INDEX idx_feature_flags_feature_key ON team_feature_flags(feature_key);
CREATE INDEX idx_feature_flags_enabled ON team_feature_flags(enabled);
CREATE UNIQUE INDEX idx_feature_flags_unique ON team_feature_flags(team_id, feature_key);

-- Permission Templates table
CREATE TABLE permission_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    permissions JSONB NOT NULL DEFAULT '{}',
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_by TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE
);

-- Create indexes and constraints for permission_templates table
CREATE INDEX idx_permission_templates_team_id ON permission_templates(team_id);
CREATE INDEX idx_permission_templates_name ON permission_templates(name);
CREATE INDEX idx_permission_templates_default ON permission_templates(is_default);
CREATE UNIQUE INDEX idx_permission_templates_unique ON permission_templates(team_id, name);

-- Integration Management Tables

-- Integrations table
CREATE TABLE integrations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
    provider TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    config JSONB NOT NULL DEFAULT '{}',
    auth_type integration_auth_type NOT NULL,
    auth_data JSONB DEFAULT '{}', -- Encrypted auth credentials
    webhook_url TEXT,
    webhook_secret TEXT,
    status integration_status DEFAULT 'active',
    last_sync_at TIMESTAMPTZ,
    next_sync_at TIMESTAMPTZ,
    sync_frequency INTEGER DEFAULT 300, -- seconds
    rate_limit_per_minute INTEGER DEFAULT 60,
    retry_count INTEGER DEFAULT 0,
    last_error TEXT,
    created_by TEXT NOT NULL REFERENCES users(uid) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes and constraints for integrations table
CREATE INDEX idx_integrations_team_id ON integrations(team_id);
CREATE INDEX idx_integrations_provider ON integrations(provider);
CREATE INDEX idx_integrations_status ON integrations(status);
CREATE INDEX idx_integrations_next_sync ON integrations(next_sync_at);
CREATE INDEX idx_integrations_webhook ON integrations(webhook_url);
CREATE UNIQUE INDEX idx_integrations_team_provider ON integrations(team_id, provider, name);

-- Integration Events table
CREATE TABLE integration_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    event_type TEXT NOT NULL,
    event_source TEXT NOT NULL,
    payload JSONB DEFAULT '{}',
    processing_status processing_status DEFAULT 'pending',
    workflow_id TEXT,
    retry_count INTEGER DEFAULT 0,
    error_message TEXT,
    processed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for integration_events table
CREATE INDEX idx_integration_events_integration_id ON integration_events(integration_id);
CREATE INDEX idx_integration_events_type ON integration_events(event_type);
CREATE INDEX idx_integration_events_status ON integration_events(processing_status);
CREATE INDEX idx_integration_events_workflow ON integration_events(workflow_id);
CREATE INDEX idx_integration_events_created_at ON integration_events(created_at);

-- Integration Data Mappings table
CREATE TABLE integration_data_mappings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    source_field TEXT NOT NULL,
    target_field TEXT NOT NULL,
    transformation_rules JSONB DEFAULT '{}',
    is_bidirectional BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for integration_data_mappings table
CREATE INDEX idx_data_mappings_integration_id ON integration_data_mappings(integration_id);
CREATE INDEX idx_data_mappings_source_field ON integration_data_mappings(source_field);
CREATE INDEX idx_data_mappings_target_field ON integration_data_mappings(target_field);

-- Integration Audit Logs table
CREATE TABLE integration_audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    integration_id UUID NOT NULL REFERENCES integrations(id) ON DELETE CASCADE,
    user_id TEXT REFERENCES users(uid) ON DELETE SET NULL,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id TEXT,
    changes JSONB DEFAULT '{}',
    metadata JSONB DEFAULT '{}',
    ip_address INET,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Create indexes for integration_audit_logs table
CREATE INDEX idx_audit_logs_integration_id ON integration_audit_logs(integration_id);
CREATE INDEX idx_audit_logs_user_id ON integration_audit_logs(user_id);
CREATE INDEX idx_audit_logs_action ON integration_audit_logs(action);
CREATE INDEX idx_audit_logs_resource ON integration_audit_logs(resource_type, resource_id);
CREATE INDEX idx_audit_logs_created_at ON integration_audit_logs(created_at);

-- Integration Rate Limits table
CREATE TABLE integration_rate_limits (
    integration_id UUID PRIMARY KEY REFERENCES integrations(id) ON DELETE CASCADE,
    current_requests INTEGER DEFAULT 0,
    window_start TIMESTAMPTZ NOT NULL,
    window_duration INTEGER NOT NULL, -- seconds
    max_requests INTEGER NOT NULL,
    reset_at TIMESTAMPTZ NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Schema version tracking for migrations
CREATE TABLE schema_migrations (
    version INTEGER PRIMARY KEY,
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    description TEXT
);

-- Insert initial schema version
INSERT INTO schema_migrations (version, description) VALUES (1, 'Initial schema migration from SQLite');

-- Create Row Level Security (RLS) policies

-- Users can only see their own record
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY users_policy ON users FOR ALL USING (auth.uid()::text = uid);

-- Sessions are accessible by the user who created them or team members
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY sessions_owner_policy ON sessions FOR ALL USING (auth.uid()::text = uid);

-- Transcripts follow session access
ALTER TABLE transcripts ENABLE ROW LEVEL SECURITY;
CREATE POLICY transcripts_policy ON transcripts FOR ALL USING (
    EXISTS (
        SELECT 1 FROM sessions 
        WHERE sessions.id = transcripts.session_id 
        AND sessions.uid = auth.uid()::text
    )
);

-- AI Messages follow session access
ALTER TABLE ai_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY ai_messages_policy ON ai_messages FOR ALL USING (
    EXISTS (
        SELECT 1 FROM sessions 
        WHERE sessions.id = ai_messages.session_id 
        AND sessions.uid = auth.uid()::text
    )
);

-- Summaries follow session access
ALTER TABLE summaries ENABLE ROW LEVEL SECURITY;
CREATE POLICY summaries_policy ON summaries FOR ALL USING (
    EXISTS (
        SELECT 1 FROM sessions 
        WHERE sessions.id = summaries.session_id 
        AND sessions.uid = auth.uid()::text
    )
);

-- Prompt presets are accessible by the user who created them
ALTER TABLE prompt_presets ENABLE ROW LEVEL SECURITY;
CREATE POLICY prompt_presets_policy ON prompt_presets FOR ALL USING (auth.uid()::text = uid);

-- Provider settings are global per installation (no RLS for now)
-- Shortcuts are global per installation (no RLS for now)

-- Permissions follow user access
ALTER TABLE permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY permissions_policy ON permissions FOR ALL USING (auth.uid()::text = uid);

-- Team access policies
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY teams_member_policy ON teams FOR ALL USING (
    EXISTS (
        SELECT 1 FROM team_members 
        WHERE team_members.team_id = teams.id 
        AND team_members.user_id = auth.uid()::text
        AND team_members.status = 'active'
    )
);

-- Team members can see other members of their teams
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_members_policy ON team_members FOR ALL USING (
    team_id IN (
        SELECT team_id FROM team_members 
        WHERE user_id = auth.uid()::text 
        AND status = 'active'
    )
);

-- Team activity logs are accessible by team members
ALTER TABLE team_activity_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_activity_logs_policy ON team_activity_logs FOR ALL USING (
    team_id IN (
        SELECT team_id FROM team_members 
        WHERE user_id = auth.uid()::text 
        AND status = 'active'
    )
);

-- Collaboration sessions are accessible by team members
ALTER TABLE collaboration_sessions ENABLE ROW LEVEL SECURITY;
CREATE POLICY collaboration_sessions_policy ON collaboration_sessions FOR ALL USING (
    team_id IN (
        SELECT team_id FROM team_members 
        WHERE user_id = auth.uid()::text 
        AND status = 'active'
    )
);

-- Team feature flags are accessible by team members
ALTER TABLE team_feature_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY team_feature_flags_policy ON team_feature_flags FOR ALL USING (
    team_id IN (
        SELECT team_id FROM team_members 
        WHERE user_id = auth.uid()::text 
        AND status = 'active'
    )
);

-- Permission templates are accessible by team members
ALTER TABLE permission_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY permission_templates_policy ON permission_templates FOR ALL USING (
    team_id IN (
        SELECT team_id FROM team_members 
        WHERE user_id = auth.uid()::text 
        AND status = 'active'
    )
);

-- Integration tables follow team access
ALTER TABLE integrations ENABLE ROW LEVEL SECURITY;
CREATE POLICY integrations_policy ON integrations FOR ALL USING (
    team_id IN (
        SELECT team_id FROM team_members 
        WHERE user_id = auth.uid()::text 
        AND status = 'active'
    )
);

ALTER TABLE integration_events ENABLE ROW LEVEL SECURITY;
CREATE POLICY integration_events_policy ON integration_events FOR ALL USING (
    integration_id IN (
        SELECT i.id FROM integrations i
        JOIN team_members tm ON i.team_id = tm.team_id
        WHERE tm.user_id = auth.uid()::text 
        AND tm.status = 'active'
    )
);

ALTER TABLE integration_data_mappings ENABLE ROW LEVEL SECURITY;
CREATE POLICY integration_data_mappings_policy ON integration_data_mappings FOR ALL USING (
    integration_id IN (
        SELECT i.id FROM integrations i
        JOIN team_members tm ON i.team_id = tm.team_id
        WHERE tm.user_id = auth.uid()::text 
        AND tm.status = 'active'
    )
);

ALTER TABLE integration_audit_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY integration_audit_logs_policy ON integration_audit_logs FOR ALL USING (
    integration_id IN (
        SELECT i.id FROM integrations i
        JOIN team_members tm ON i.team_id = tm.team_id
        WHERE tm.user_id = auth.uid()::text 
        AND tm.status = 'active'
    )
);

ALTER TABLE integration_rate_limits ENABLE ROW LEVEL SECURITY;
CREATE POLICY integration_rate_limits_policy ON integration_rate_limits FOR ALL USING (
    integration_id IN (
        SELECT i.id FROM integrations i
        JOIN team_members tm ON i.team_id = tm.team_id
        WHERE tm.user_id = auth.uid()::text 
        AND tm.status = 'active'
    )
);

-- Create functions for common operations

-- Function to get user's teams
CREATE OR REPLACE FUNCTION get_user_teams(user_id TEXT)
RETURNS SETOF teams AS $$
BEGIN
    RETURN QUERY
    SELECT t.* FROM teams t
    JOIN team_members tm ON t.id = tm.team_id
    WHERE tm.user_id = user_id AND tm.status = 'active';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to check if user is team member
CREATE OR REPLACE FUNCTION is_team_member(user_id TEXT, team_uuid UUID)
RETURNS BOOLEAN AS $$
BEGIN
    RETURN EXISTS (
        SELECT 1 FROM team_members
        WHERE user_id = user_id 
        AND team_id = team_uuid 
        AND status = 'active'
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to get user's active session
CREATE OR REPLACE FUNCTION get_user_active_session(user_id TEXT)
RETURNS sessions AS $$
DECLARE
    result sessions;
BEGIN
    SELECT * INTO result FROM sessions 
    WHERE uid = user_id AND ended_at IS NULL
    ORDER BY started_at DESC LIMIT 1;
    
    RETURN result;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Function to update user's last active timestamp
CREATE OR REPLACE FUNCTION update_user_last_active(user_id TEXT)
RETURNS VOID AS $$
BEGIN
    UPDATE users SET last_active_at = NOW() WHERE uid = user_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Triggers to automatically update timestamps

-- Update users.updated_at on changes
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sessions_updated_at BEFORE UPDATE ON sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_summaries_updated_at BEFORE UPDATE ON summaries
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_teams_updated_at BEFORE UPDATE ON teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_provider_settings_updated_at BEFORE UPDATE ON provider_settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_permissions_updated_at BEFORE UPDATE ON permissions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_team_feature_flags_updated_at BEFORE UPDATE ON team_feature_flags
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_permission_templates_updated_at BEFORE UPDATE ON permission_templates
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_integrations_updated_at BEFORE UPDATE ON integrations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_integration_data_mappings_updated_at BEFORE UPDATE ON integration_data_mappings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_integration_rate_limits_updated_at BEFORE UPDATE ON integration_rate_limits
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Comment the schema for better documentation
COMMENT ON TABLE users IS 'Core user accounts with team management integration';
COMMENT ON TABLE sessions IS 'User sessions for ask/listen interactions';
COMMENT ON TABLE transcripts IS 'Speech-to-text transcriptions from sessions';
COMMENT ON TABLE ai_messages IS 'AI conversations and responses';
COMMENT ON TABLE summaries IS 'AI-generated session summaries';
COMMENT ON TABLE teams IS 'Team/organization management';
COMMENT ON TABLE team_members IS 'Team membership and roles';
COMMENT ON TABLE integrations IS 'Third-party service integrations';
COMMENT ON TABLE schema_migrations IS 'Database migration tracking';

-- Create initial admin user function (for testing)
CREATE OR REPLACE FUNCTION create_initial_user(
    user_id TEXT,
    user_email TEXT,
    user_name TEXT
)
RETURNS VOID AS $$
BEGIN
    INSERT INTO users (uid, email, display_name, role)
    VALUES (user_id, user_email, user_name, 'owner')
    ON CONFLICT (uid) DO NOTHING;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;