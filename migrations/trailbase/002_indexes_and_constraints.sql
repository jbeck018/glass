-- Glass TrailBase Migration - Indexes and Constraints
-- Version: 1.0
-- Created: 2025-08-14

-- Performance indexes for teams
CREATE INDEX CONCURRENTLY idx_teams_slug ON teams(slug);
CREATE INDEX CONCURRENTLY idx_teams_created_by ON teams(created_by);

-- Team members indexes
CREATE INDEX CONCURRENTLY idx_team_members_team_user ON team_members(team_id, user_id);
CREATE INDEX CONCURRENTLY idx_team_members_user_role ON team_members(user_id, team_id, role);
CREATE INDEX CONCURRENTLY idx_team_members_last_active ON team_members(last_active);

-- Users indexes
CREATE INDEX CONCURRENTLY idx_users_email ON users(email);
CREATE INDEX CONCURRENTLY idx_users_firebase_uid ON users(firebase_uid);
CREATE INDEX CONCURRENTLY idx_users_default_team ON users(default_team_id);

-- Sessions indexes for team scoping and performance
CREATE INDEX CONCURRENTLY idx_sessions_team_visibility ON sessions(team_id, visibility, created_at);
CREATE INDEX CONCURRENTLY idx_sessions_created_by ON sessions(created_by, created_at);
CREATE INDEX CONCURRENTLY idx_sessions_status ON sessions(status, last_activity);
CREATE INDEX CONCURRENTLY idx_sessions_participants ON sessions USING GIN(participants);
CREATE INDEX CONCURRENTLY idx_sessions_team_type_status ON sessions(team_id, session_type, status);

-- Transcripts indexes
CREATE INDEX CONCURRENTLY idx_transcripts_session ON transcripts(session_id, timestamp_offset);
CREATE INDEX CONCURRENTLY idx_transcripts_speaker ON transcripts(speaker, created_at);
CREATE INDEX CONCURRENTLY idx_transcripts_content_search ON transcripts USING GIN(to_tsvector('english', content));

-- AI messages indexes
CREATE INDEX CONCURRENTLY idx_ai_messages_session ON ai_messages(session_id, created_at);
CREATE INDEX CONCURRENTLY idx_ai_messages_provider ON ai_messages(provider_id, created_at);
CREATE INDEX CONCURRENTLY idx_ai_messages_status ON ai_messages(status, created_at);

-- AI providers indexes
CREATE INDEX CONCURRENTLY idx_ai_providers_team_active ON ai_providers(team_id, is_active);
CREATE INDEX CONCURRENTLY idx_ai_providers_type ON ai_providers(provider_type);
CREATE INDEX CONCURRENTLY idx_ai_providers_health ON ai_providers(health_status, last_health_check);
CREATE INDEX CONCURRENTLY idx_ai_providers_shared ON ai_providers(is_shared, team_id);

-- Provider usage logs indexes
CREATE INDEX CONCURRENTLY idx_usage_logs_provider_date ON provider_usage_logs(provider_id, created_at);
CREATE INDEX CONCURRENTLY idx_usage_logs_user_date ON provider_usage_logs(user_id, created_at);
CREATE INDEX CONCURRENTLY idx_usage_logs_session ON provider_usage_logs(session_id);
CREATE INDEX CONCURRENTLY idx_usage_logs_status ON provider_usage_logs(status, created_at);

-- Knowledge base indexes
CREATE INDEX CONCURRENTLY idx_knowledge_team_type ON knowledge_entries(team_id, entry_type, created_at);
CREATE INDEX CONCURRENTLY idx_knowledge_created_by ON knowledge_entries(created_by, created_at);
CREATE INDEX CONCURRENTLY idx_knowledge_visibility ON knowledge_entries(visibility, team_id);
CREATE INDEX CONCURRENTLY idx_knowledge_tags ON knowledge_entries USING GIN(tags);
CREATE INDEX CONCURRENTLY idx_knowledge_sessions ON knowledge_entries USING GIN(linked_sessions);
CREATE INDEX CONCURRENTLY idx_knowledge_search ON knowledge_entries USING GIN(search_vector);
CREATE INDEX CONCURRENTLY idx_knowledge_pinned ON knowledge_entries(is_pinned, team_id, updated_at);
CREATE INDEX CONCURRENTLY idx_knowledge_usage ON knowledge_entries(usage_count DESC, last_accessed);

-- Knowledge views indexes
CREATE INDEX CONCURRENTLY idx_knowledge_views_entry_date ON knowledge_views(entry_id, viewed_at);
CREATE INDEX CONCURRENTLY idx_knowledge_views_user_date ON knowledge_views(user_id, viewed_at);

-- Session annotations indexes
CREATE INDEX CONCURRENTLY idx_annotations_session_time ON session_annotations(session_id, timestamp_offset);
CREATE INDEX CONCURRENTLY idx_annotations_created_by ON session_annotations(created_by, created_at);

-- Team invitations indexes
CREATE INDEX CONCURRENTLY idx_invitations_token ON team_invitations(token);
CREATE INDEX CONCURRENTLY idx_invitations_email ON team_invitations(email, expires_at);
CREATE INDEX CONCURRENTLY idx_invitations_team ON team_invitations(team_id, created_at);

-- User settings indexes
CREATE INDEX CONCURRENTLY idx_user_settings_user_team ON user_settings(user_id, team_id);
CREATE INDEX CONCURRENTLY idx_user_settings_key ON user_settings(setting_key);

-- Migration log indexes
CREATE INDEX CONCURRENTLY idx_migration_log_type_status ON migration_log(migration_type, status);
CREATE INDEX CONCURRENTLY idx_migration_log_source ON migration_log(source_id);

-- Composite indexes for complex queries
CREATE INDEX CONCURRENTLY idx_sessions_team_user_activity ON sessions(team_id, created_by, last_activity DESC);
CREATE INDEX CONCURRENTLY idx_sessions_team_participants ON sessions(team_id) WHERE array_length(participants, 1) > 1;
CREATE INDEX CONCURRENTLY idx_knowledge_team_usage ON knowledge_entries(team_id, usage_count DESC, updated_at DESC);

-- Partial indexes for active/shared resources
CREATE INDEX CONCURRENTLY idx_ai_providers_active_shared ON ai_providers(team_id, is_shared) WHERE is_active = true;
CREATE INDEX CONCURRENTLY idx_sessions_active ON sessions(team_id, last_activity) WHERE status = 'active';
CREATE INDEX CONCURRENTLY idx_knowledge_public ON knowledge_entries(created_at) WHERE visibility = 'public';

-- Usage analytics indexes (for recent data optimization)
CREATE INDEX CONCURRENTLY idx_usage_logs_recent ON provider_usage_logs(created_at, provider_id) 
  WHERE created_at >= NOW() - INTERVAL '30 days';
CREATE INDEX CONCURRENTLY idx_knowledge_views_recent ON knowledge_views(viewed_at, entry_id)
  WHERE viewed_at >= NOW() - INTERVAL '7 days';

-- Full-text search configuration for knowledge base
CREATE INDEX CONCURRENTLY idx_knowledge_title_search ON knowledge_entries 
  USING GIN(to_tsvector('english', title));

-- Add triggers for automatic search vector updates
CREATE OR REPLACE FUNCTION update_knowledge_search_vector() 
RETURNS TRIGGER AS $$
BEGIN
    NEW.search_vector := 
        setweight(to_tsvector('english', COALESCE(NEW.title, '')), 'A') ||
        setweight(to_tsvector('english', COALESCE(NEW.content, '')), 'B') ||
        setweight(to_tsvector('english', array_to_string(NEW.tags, ' ')), 'C');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER knowledge_search_vector_update
    BEFORE INSERT OR UPDATE ON knowledge_entries
    FOR EACH ROW EXECUTE FUNCTION update_knowledge_search_vector();

-- Add triggers for automatic timestamp updates
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_teams_updated_at BEFORE UPDATE ON teams
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_sessions_updated_at BEFORE UPDATE ON sessions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ai_messages_updated_at BEFORE UPDATE ON ai_messages
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_ai_providers_updated_at BEFORE UPDATE ON ai_providers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_knowledge_entries_updated_at BEFORE UPDATE ON knowledge_entries
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_user_settings_updated_at BEFORE UPDATE ON user_settings
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();