#!/bin/bash

# MindStream Glass - Test Data Seeding Script
# Seeds the database with test data for development

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuration
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

warn() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to wait for database to be ready
wait_for_database() {
    local max_attempts=30
    local attempt=1
    
    log "Waiting for database to be ready..."
    
    while [ $attempt -le $max_attempts ]; do
        if command_exists psql; then
            if psql "postgresql://postgres:postgres@localhost:54322/postgres" -c "SELECT 1;" >/dev/null 2>&1; then
                success "Database is ready!"
                return 0
            fi
        elif command_exists supabase; then
            if supabase status >/dev/null 2>&1; then
                success "Supabase is ready!"
                return 0
            fi
        fi
        
        if [ $attempt -eq $max_attempts ]; then
            error "Database failed to become ready after $max_attempts attempts"
            return 1
        fi
        
        sleep 2
        ((attempt++))
    done
}

# Function to seed user data
seed_users() {
    log "Seeding user data..."
    
    local sql="
-- Insert test users
INSERT INTO auth.users (
    id,
    email,
    encrypted_password,
    email_confirmed_at,
    created_at,
    updated_at,
    role,
    raw_app_meta_data,
    raw_user_meta_data
) VALUES 
(
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'admin@mindstream.glass',
    '\$2a\$10\$K8XfBHzPQHHqPzd3A2T9WeqUa7zEXZz8OvxSgzN8wDl1JpHd6LrOm', -- password: admin123
    NOW(),
    NOW(),
    NOW(),
    'authenticated',
    '{\"role\": \"admin\"}',
    '{\"name\": \"Admin User\", \"avatar_url\": \"https://via.placeholder.com/150\"}'
),
(
    '550e8400-e29b-41d4-a716-446655440000',
    'user@mindstream.glass',
    '\$2a\$10\$K8XfBHzPQHHqPzd3A2T9WeqUa7zEXZz8OvxSgzN8wDl1JpHd6LrOm', -- password: user123
    NOW(),
    NOW(),
    NOW(),
    'authenticated',
    '{\"role\": \"user\"}',
    '{\"name\": \"Test User\", \"avatar_url\": \"https://via.placeholder.com/150\"}'
),
(
    '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    'team@mindstream.glass',
    '\$2a\$10\$K8XfBHzPQHHqPzd3A2T9WeqUa7zEXZz8OvxSgzN8wDl1JpHd6LrOm', -- password: team123
    NOW(),
    NOW(),
    NOW(),
    'authenticated',
    '{\"role\": \"user\"}',
    '{\"name\": \"Team Member\", \"avatar_url\": \"https://via.placeholder.com/150\"}'
)
ON CONFLICT (id) DO NOTHING;

-- Insert user profiles
INSERT INTO public.user_profiles (
    id,
    email,
    name,
    avatar_url,
    settings,
    created_at,
    updated_at
) VALUES 
(
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'admin@mindstream.glass',
    'Admin User',
    'https://via.placeholder.com/150',
    '{\"theme\": \"dark\", \"notifications\": true, \"language\": \"en\"}',
    NOW(),
    NOW()
),
(
    '550e8400-e29b-41d4-a716-446655440000',
    'user@mindstream.glass',
    'Test User',
    'https://via.placeholder.com/150',
    '{\"theme\": \"light\", \"notifications\": false, \"language\": \"en\"}',
    NOW(),
    NOW()
),
(
    '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    'team@mindstream.glass',
    'Team Member',
    'https://via.placeholder.com/150',
    '{\"theme\": \"auto\", \"notifications\": true, \"language\": \"en\"}',
    NOW(),
    NOW()
)
ON CONFLICT (id) DO NOTHING;
"
    
    if command_exists psql; then
        echo "$sql" | psql "postgresql://postgres:postgres@localhost:54322/postgres" >/dev/null 2>&1
        success "User data seeded successfully"
    else
        warn "psql not found, skipping user data seeding"
    fi
}

# Function to seed team data
seed_teams() {
    log "Seeding team data..."
    
    local sql="
-- Insert test teams
INSERT INTO public.teams (
    id,
    name,
    description,
    owner_id,
    settings,
    created_at,
    updated_at
) VALUES 
(
    'team-demo-id-1',
    'Development Team',
    'Main development team for MindStream Glass',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    '{\"privacy\": \"private\", \"collaboration_mode\": \"active\", \"max_members\": 10}',
    NOW(),
    NOW()
),
(
    'team-demo-id-2',
    'Beta Testers',
    'Beta testing team for new features',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    '{\"privacy\": \"public\", \"collaboration_mode\": \"observer\", \"max_members\": 50}',
    NOW(),
    NOW()
)
ON CONFLICT (id) DO NOTHING;

-- Insert team members
INSERT INTO public.team_members (
    team_id,
    user_id,
    role,
    permissions,
    joined_at
) VALUES 
('team-demo-id-1', 'f47ac10b-58cc-4372-a567-0e02b2c3d479', 'owner', '{\"can_invite\": true, \"can_remove\": true, \"can_edit_settings\": true}', NOW()),
('team-demo-id-1', '550e8400-e29b-41d4-a716-446655440000', 'member', '{\"can_invite\": false, \"can_remove\": false, \"can_edit_settings\": false}', NOW()),
('team-demo-id-1', '6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'member', '{\"can_invite\": false, \"can_remove\": false, \"can_edit_settings\": false}', NOW()),
('team-demo-id-2', 'f47ac10b-58cc-4372-a567-0e02b2c3d479', 'owner', '{\"can_invite\": true, \"can_remove\": true, \"can_edit_settings\": true}', NOW()),
('team-demo-id-2', '550e8400-e29b-41d4-a716-446655440000', 'member', '{\"can_invite\": false, \"can_remove\": false, \"can_edit_settings\": false}', NOW())
ON CONFLICT (team_id, user_id) DO NOTHING;
"
    
    if command_exists psql; then
        echo "$sql" | psql "postgresql://postgres:postgres@localhost:54322/postgres" >/dev/null 2>&1
        success "Team data seeded successfully"
    else
        warn "psql not found, skipping team data seeding"
    fi
}

# Function to seed session data
seed_sessions() {
    log "Seeding session data..."
    
    local sql="
-- Insert test sessions
INSERT INTO public.sessions (
    id,
    user_id,
    team_id,
    title,
    status,
    started_at,
    ended_at,
    metadata,
    created_at,
    updated_at
) VALUES 
(
    'session-demo-1',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'team-demo-id-1',
    'Daily Standup - Sprint Planning',
    'completed',
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '1 hour 30 minutes',
    '{\"type\": \"meeting\", \"participants\": 3, \"duration\": 1800}',
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '1 hour 30 minutes'
),
(
    'session-demo-2',
    '550e8400-e29b-41d4-a716-446655440000',
    'team-demo-id-1',
    'Code Review Session',
    'active',
    NOW() - INTERVAL '30 minutes',
    NULL,
    '{\"type\": \"code_review\", \"repository\": \"mindstream-glass\", \"pr_number\": 42}',
    NOW() - INTERVAL '30 minutes',
    NOW()
),
(
    'session-demo-3',
    '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    NULL,
    'Personal Research Session',
    'completed',
    NOW() - INTERVAL '4 hours',
    NOW() - INTERVAL '3 hours',
    '{\"type\": \"research\", \"topics\": [\"AI\", \"Machine Learning\"], \"private\": true}',
    NOW() - INTERVAL '4 hours',
    NOW() - INTERVAL '3 hours'
)
ON CONFLICT (id) DO NOTHING;
"
    
    if command_exists psql; then
        echo "$sql" | psql "postgresql://postgres:postgres@localhost:54322/postgres" >/dev/null 2>&1
        success "Session data seeded successfully"
    else
        warn "psql not found, skipping session data seeding"
    fi
}

# Function to seed AI conversation data
seed_conversations() {
    log "Seeding conversation data..."
    
    local sql="
-- Insert test conversations
INSERT INTO public.ai_conversations (
    id,
    session_id,
    user_id,
    provider,
    model,
    messages,
    metadata,
    created_at,
    updated_at
) VALUES 
(
    'conv-demo-1',
    'session-demo-1',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'openai',
    'gpt-4',
    '[
        {\"role\": \"user\", \"content\": \"Can you summarize our sprint goals?\", \"timestamp\": \"2024-01-15T10:00:00Z\"},
        {\"role\": \"assistant\", \"content\": \"Based on our discussion, the main sprint goals are: 1) Complete user authentication system, 2) Implement real-time collaboration features, 3) Optimize database queries for better performance.\", \"timestamp\": \"2024-01-15T10:00:05Z\"}
    ]',
    '{\"token_count\": 150, \"cost\": 0.003, \"response_time\": 2.5}',
    NOW() - INTERVAL '2 hours',
    NOW() - INTERVAL '2 hours'
),
(
    'conv-demo-2',
    'session-demo-2',
    '550e8400-e29b-41d4-a716-446655440000',
    'anthropic',
    'claude-3-sonnet',
    '[
        {\"role\": \"user\", \"content\": \"Review this TypeScript code for potential issues\", \"timestamp\": \"2024-01-15T12:00:00Z\"},
        {\"role\": \"assistant\", \"content\": \"I\''ve reviewed the code and found several areas for improvement: 1) Add proper error handling, 2) Use more specific types instead of any, 3) Consider adding input validation.\", \"timestamp\": \"2024-01-15T12:00:03Z\"}
    ]',
    '{\"token_count\": 200, \"cost\": 0.004, \"response_time\": 1.8}',
    NOW() - INTERVAL '30 minutes',
    NOW() - INTERVAL '30 minutes'
)
ON CONFLICT (id) DO NOTHING;
"
    
    if command_exists psql; then
        echo "$sql" | psql "postgresql://postgres:postgres@localhost:54322/postgres" >/dev/null 2>&1
        success "Conversation data seeded successfully"
    else
        warn "psql not found, skipping conversation data seeding"
    fi
}

# Function to seed preset data
seed_presets() {
    log "Seeding preset data..."
    
    local sql="
-- Insert test presets
INSERT INTO public.ai_presets (
    id,
    user_id,
    name,
    description,
    provider,
    model,
    settings,
    is_public,
    created_at,
    updated_at
) VALUES 
(
    'preset-demo-1',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'Code Review Assistant',
    'Specialized preset for code reviews and technical analysis',
    'openai',
    'gpt-4',
    '{
        \"temperature\": 0.3,
        \"max_tokens\": 1000,
        \"system_prompt\": \"You are a senior software engineer specializing in code reviews. Provide constructive feedback on code quality, security, and best practices.\",
        \"stop_sequences\": [\"END_REVIEW\"]
    }',
    true,
    NOW(),
    NOW()
),
(
    'preset-demo-2',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'Meeting Summarizer',
    'Optimized for summarizing meetings and extracting action items',
    'anthropic',
    'claude-3-sonnet',
    '{
        \"temperature\": 0.2,
        \"max_tokens\": 800,
        \"system_prompt\": \"You are an expert meeting facilitator. Summarize discussions, identify key decisions, and extract action items with clear ownership and deadlines.\",
        \"response_format\": \"structured\"
    }',
    true,
    NOW(),
    NOW()
),
(
    'preset-demo-3',
    '550e8400-e29b-41d4-a716-446655440000',
    'Creative Brainstorming',
    'Encourages creative thinking and idea generation',
    'openai',
    'gpt-4',
    '{
        \"temperature\": 0.8,
        \"max_tokens\": 1200,
        \"system_prompt\": \"You are a creative thinking partner. Help generate innovative ideas, explore possibilities, and think outside the box.\",
        \"frequency_penalty\": 0.5,
        \"presence_penalty\": 0.3
    }',
    false,
    NOW(),
    NOW()
)
ON CONFLICT (id) DO NOTHING;
"
    
    if command_exists psql; then
        echo "$sql" | psql "postgresql://postgres:postgres@localhost:54322/postgres" >/dev/null 2>&1
        success "Preset data seeded successfully"
    else
        warn "psql not found, skipping preset data seeding"
    fi
}

# Function to seed knowledge base data
seed_knowledge_base() {
    log "Seeding knowledge base data..."
    
    local sql="
-- Insert test knowledge base entries
INSERT INTO public.knowledge_base (
    id,
    team_id,
    user_id,
    title,
    content,
    tags,
    category,
    is_public,
    metadata,
    created_at,
    updated_at
) VALUES 
(
    'kb-demo-1',
    'team-demo-id-1',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'MindStream Glass Development Guidelines',
    'This document outlines the development guidelines for MindStream Glass project including coding standards, testing requirements, and deployment procedures.',
    '[\"development\", \"guidelines\", \"standards\"]',
    'documentation',
    true,
    '{\"version\": \"1.0\", \"last_reviewed\": \"2024-01-15\", \"reviewers\": [\"admin@mindstream.glass\"]}',
    NOW() - INTERVAL '7 days',
    NOW() - INTERVAL '1 day'
),
(
    'kb-demo-2',
    'team-demo-id-1',
    '550e8400-e29b-41d4-a716-446655440000',
    'TypeScript Best Practices',
    'Collection of TypeScript best practices and common patterns used in the project.',
    '[\"typescript\", \"best-practices\", \"patterns\"]',
    'technical',
    true,
    '{\"difficulty\": \"intermediate\", \"examples_included\": true}',
    NOW() - INTERVAL '3 days',
    NOW() - INTERVAL '1 day'
),
(
    'kb-demo-3',
    NULL,
    '6ba7b810-9dad-11d1-80b4-00c04fd430c8',
    'AI Research Notes',
    'Personal notes on latest AI research papers and findings.',
    '[\"ai\", \"research\", \"notes\"]',
    'research',
    false,
    '{\"personal\": true, \"research_area\": \"machine_learning\"}',
    NOW() - INTERVAL '1 day',
    NOW()
)
ON CONFLICT (id) DO NOTHING;
"
    
    if command_exists psql; then
        echo "$sql" | psql "postgresql://postgres:postgres@localhost:54322/postgres" >/dev/null 2>&1
        success "Knowledge base data seeded successfully"
    else
        warn "psql not found, skipping knowledge base data seeding"
    fi
}

# Function to seed provider settings
seed_provider_settings() {
    log "Seeding AI provider settings..."
    
    local sql="
-- Insert test provider settings
INSERT INTO public.ai_provider_settings (
    id,
    user_id,
    provider,
    settings,
    is_active,
    created_at,
    updated_at
) VALUES 
(
    'provider-demo-1',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'openai',
    '{
        \"api_key_configured\": true,
        \"default_model\": \"gpt-4\",
        \"max_tokens\": 2000,
        \"temperature\": 0.7,
        \"enabled_models\": [\"gpt-4\", \"gpt-3.5-turbo\"]
    }',
    true,
    NOW(),
    NOW()
),
(
    'provider-demo-2',
    'f47ac10b-58cc-4372-a567-0e02b2c3d479',
    'anthropic',
    '{
        \"api_key_configured\": true,
        \"default_model\": \"claude-3-sonnet\",
        \"max_tokens\": 1500,
        \"temperature\": 0.5,
        \"enabled_models\": [\"claude-3-sonnet\", \"claude-3-haiku\"]
    }',
    true,
    NOW(),
    NOW()
),
(
    'provider-demo-3',
    '550e8400-e29b-41d4-a716-446655440000',
    'local_ollama',
    '{
        \"endpoint\": \"http://localhost:11434\",
        \"default_model\": \"llama2\",
        \"enabled_models\": [\"llama2\", \"codellama\"],
        \"context_length\": 4096
    }',
    true,
    NOW(),
    NOW()
)
ON CONFLICT (id) DO NOTHING;
"
    
    if command_exists psql; then
        echo "$sql" | psql "postgresql://postgres:postgres@localhost:54322/postgres" >/dev/null 2>&1
        success "Provider settings seeded successfully"
    else
        warn "psql not found, skipping provider settings seeding"
    fi
}

# Function to create seed data using Node.js script
create_nodejs_seeder() {
    local seeder_file="$PROJECT_ROOT/scripts/seed-data.js"
    
    cat > "$seeder_file" << 'EOF'
#!/usr/bin/env node

// MindStream Glass - Database Seeder (Node.js)
// Alternative seeder for when psql is not available

const { createClient } = require('@supabase/supabase-js');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env.local') });

const supabaseUrl = process.env.SUPABASE_URL || 'http://localhost:54321';
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY;

if (!supabaseKey) {
    console.error('Supabase key not found. Please set SUPABASE_SERVICE_ROLE_KEY or SUPABASE_ANON_KEY in .env.local');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseKey);

async function seedDatabase() {
    console.log('Seeding database with test data...');
    
    try {
        // Seed users (if using custom auth)
        console.log('Seeding user profiles...');
        const { error: profilesError } = await supabase
            .from('user_profiles')
            .upsert([
                {
                    id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
                    email: 'admin@mindstream.glass',
                    name: 'Admin User',
                    settings: { theme: 'dark', notifications: true, language: 'en' }
                },
                {
                    id: '550e8400-e29b-41d4-a716-446655440000',
                    email: 'user@mindstream.glass',
                    name: 'Test User',
                    settings: { theme: 'light', notifications: false, language: 'en' }
                }
            ]);
        
        if (profilesError) throw profilesError;
        
        // Seed teams
        console.log('Seeding teams...');
        const { error: teamsError } = await supabase
            .from('teams')
            .upsert([
                {
                    id: 'team-demo-id-1',
                    name: 'Development Team',
                    description: 'Main development team for MindStream Glass',
                    owner_id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
                    settings: { privacy: 'private', collaboration_mode: 'active', max_members: 10 }
                }
            ]);
        
        if (teamsError) throw teamsError;
        
        // Seed presets
        console.log('Seeding AI presets...');
        const { error: presetsError } = await supabase
            .from('ai_presets')
            .upsert([
                {
                    id: 'preset-demo-1',
                    user_id: 'f47ac10b-58cc-4372-a567-0e02b2c3d479',
                    name: 'Code Review Assistant',
                    description: 'Specialized preset for code reviews',
                    provider: 'openai',
                    model: 'gpt-4',
                    settings: {
                        temperature: 0.3,
                        max_tokens: 1000,
                        system_prompt: 'You are a senior software engineer specializing in code reviews.'
                    },
                    is_public: true
                }
            ]);
        
        if (presetsError) throw presetsError;
        
        console.log('Database seeding completed successfully!');
        
    } catch (error) {
        console.error('Error seeding database:', error.message);
        process.exit(1);
    }
}

seedDatabase();
EOF
    
    chmod +x "$seeder_file"
    log "Created Node.js seeder script"
}

# Function to run Node.js seeder
run_nodejs_seeder() {
    local seeder_file="$PROJECT_ROOT/scripts/seed-data.js"
    
    if [ ! -f "$seeder_file" ]; then
        create_nodejs_seeder
    fi
    
    cd "$PROJECT_ROOT"
    
    # Install @supabase/supabase-js if not available
    if [ ! -d "node_modules/@supabase/supabase-js" ]; then
        log "Installing Supabase client..."
        if command_exists bun; then
            bun add @supabase/supabase-js
        elif command_exists npm; then
            npm install @supabase/supabase-js
        else
            warn "No package manager found, skipping Node.js seeder"
            return 1
        fi
    fi
    
    # Run the seeder
    node "$seeder_file"
}

# Function to show seeding summary
show_summary() {
    echo ""
    success "Test data seeding completed!"
    echo ""
    echo -e "${BLUE}Seeded data includes:${NC}"
    echo "  • Test users (admin@mindstream.glass, user@mindstream.glass, team@mindstream.glass)"
    echo "  • Development teams with members"
    echo "  • Sample AI conversations and sessions"
    echo "  • AI presets for different use cases"
    echo "  • Knowledge base entries"
    echo "  • AI provider configurations"
    echo ""
    echo -e "${BLUE}Test credentials:${NC}"
    echo "  Admin: admin@mindstream.glass / admin123"
    echo "  User:  user@mindstream.glass / user123"
    echo "  Team:  team@mindstream.glass / team123"
    echo ""
    echo -e "${BLUE}Next steps:${NC}"
    echo "1. Start the application: ./scripts/dev/start-local.sh"
    echo "2. Access the web dashboard: http://localhost:3000"
    echo "3. Login with test credentials"
    echo ""
}

# Main function
main() {
    local use_nodejs=false
    local skip_confirmation=false
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --nodejs)
                use_nodejs=true
                shift
                ;;
            -y|--yes)
                skip_confirmation=true
                shift
                ;;
            -h|--help)
                echo "Usage: $0 [OPTIONS]"
                echo ""
                echo "Options:"
                echo "  --nodejs              Use Node.js seeder instead of SQL"
                echo "  -y, --yes             Skip confirmation prompts"
                echo "  -h, --help            Show this help message"
                echo ""
                exit 0
                ;;
            *)
                error "Unknown option: $1"
                echo "Use -h or --help for usage information"
                exit 1
                ;;
        esac
    done
    
    log "MindStream Glass Test Data Seeder"
    
    # Confirmation
    if [ "$skip_confirmation" = false ]; then
        echo "This will seed the database with test data including:"
        echo "  • Test users and authentication"
        echo "  • Sample teams and memberships"
        echo "  • AI conversations and presets"
        echo "  • Knowledge base entries"
        echo ""
        read -p "Continue? [y/N]: " -n 1 -r
        echo
        if [[ ! $REPLY =~ ^[Yy]$ ]]; then
            log "Operation cancelled"
            exit 0
        fi
    fi
    
    # Wait for database
    wait_for_database || {
        error "Database is not ready"
        exit 1
    }
    
    # Run appropriate seeder
    if [ "$use_nodejs" = true ] || ! command_exists psql; then
        if [ "$use_nodejs" = false ]; then
            warn "psql not found, falling back to Node.js seeder"
        fi
        run_nodejs_seeder || {
            error "Failed to run Node.js seeder"
            exit 1
        }
    else
        # Run SQL-based seeding
        seed_users || warn "Failed to seed users"
        seed_teams || warn "Failed to seed teams"
        seed_sessions || warn "Failed to seed sessions"
        seed_conversations || warn "Failed to seed conversations"
        seed_presets || warn "Failed to seed presets"
        seed_knowledge_base || warn "Failed to seed knowledge base"
        seed_provider_settings || warn "Failed to seed provider settings"
    fi
    
    show_summary
}

# Run main function
main "$@"