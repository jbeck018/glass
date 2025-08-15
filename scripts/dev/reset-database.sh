#!/bin/bash

# MindStream Glass - Database Reset Script
# Resets local Supabase database to clean state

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

# Function to confirm action
confirm() {
    local message="$1"
    local default="${2:-n}"
    
    if [[ "$default" == "y" ]]; then
        prompt="[Y/n]"
    else
        prompt="[y/N]"
    fi
    
    while true; do
        read -p "$message $prompt: " choice
        choice=${choice,,} # Convert to lowercase
        
        if [[ -z "$choice" ]]; then
            choice="$default"
        fi
        
        case "$choice" in
            y|yes) return 0 ;;
            n|no) return 1 ;;
            *) echo "Please answer yes or no." ;;
        esac
    done
}

# Function to backup database
backup_database() {
    log "Creating database backup..."
    
    local backup_dir="$PROJECT_ROOT/backups"
    local timestamp=$(date +"%Y%m%d_%H%M%S")
    local backup_file="$backup_dir/supabase_backup_$timestamp.sql"
    
    mkdir -p "$backup_dir"
    
    if command_exists supabase; then
        cd "$PROJECT_ROOT"
        
        # Export schema and data
        if supabase db dump --file "$backup_file" 2>/dev/null; then
            success "Database backed up to: $backup_file"
            return 0
        else
            warn "Failed to create backup using Supabase CLI"
        fi
    fi
    
    # Fallback: backup using pg_dump if available
    if command_exists pg_dump; then
        local db_url="postgresql://postgres:postgres@localhost:54322/postgres"
        
        if pg_dump "$db_url" > "$backup_file" 2>/dev/null; then
            success "Database backed up to: $backup_file"
            return 0
        else
            warn "Failed to create backup using pg_dump"
        fi
    fi
    
    error "Could not create database backup"
    return 1
}

# Function to reset Supabase database
reset_supabase() {
    log "Resetting Supabase database..."
    
    cd "$PROJECT_ROOT"
    
    if ! command_exists supabase; then
        error "Supabase CLI not found. Please install it first:"
        error "npm install -g supabase"
        return 1
    fi
    
    # Stop Supabase if running
    log "Stopping Supabase..."
    supabase stop || true
    
    # Reset the database
    log "Resetting database..."
    supabase db reset --debug
    
    # Start Supabase again
    log "Starting Supabase..."
    supabase start
    
    success "Supabase database reset completed"
}

# Function to reset TrailBase database
reset_trailbase() {
    if [ ! -f "$PROJECT_ROOT/trailbase.json" ]; then
        log "TrailBase not configured, skipping..."
        return 0
    fi
    
    log "Resetting TrailBase database..."
    
    if ! command_exists trailbase; then
        warn "TrailBase CLI not found, skipping..."
        return 0
    fi
    
    cd "$PROJECT_ROOT"
    
    # Stop TrailBase if running
    log "Stopping TrailBase..."
    pkill -f "trailbase serve" || true
    
    # Remove database file
    if [ -f "traildepot/data.db" ]; then
        rm -f "traildepot/data.db"
        log "Removed TrailBase database file"
    fi
    
    # Reinitialize database
    log "Reinitializing TrailBase database..."
    trailbase migrate
    
    success "TrailBase database reset completed"
}

# Function to reset local SQLite database
reset_sqlite() {
    log "Resetting local SQLite database..."
    
    local db_files=("$PROJECT_ROOT/data/pickleglass.db" "$PROJECT_ROOT/pickleglass.db")
    
    for db_file in "${db_files[@]}"; do
        if [ -f "$db_file" ]; then
            # Create backup
            local backup_file="${db_file}.backup.$(date +%Y%m%d_%H%M%S)"
            cp "$db_file" "$backup_file"
            log "Backed up SQLite database to: $backup_file"
            
            # Remove original
            rm -f "$db_file"
            log "Removed SQLite database: $db_file"
        fi
    done
    
    success "Local SQLite databases reset completed"
}

# Function to clean application data
clean_app_data() {
    log "Cleaning application data..."
    
    # Remove logs
    if [ -d "$PROJECT_ROOT/logs" ]; then
        rm -rf "$PROJECT_ROOT/logs"
        log "Removed log files"
    fi
    
    # Remove PID files
    if [ -d "$PROJECT_ROOT/.pids" ]; then
        rm -rf "$PROJECT_ROOT/.pids"
        log "Removed PID files"
    fi
    
    # Remove cache directories
    local cache_dirs=(
        "$PROJECT_ROOT/.cache"
        "$PROJECT_ROOT/node_modules/.cache"
        "$PROJECT_ROOT/apps/*/node_modules/.cache"
        "$PROJECT_ROOT/packages/*/node_modules/.cache"
    )
    
    for cache_dir in "${cache_dirs[@]}"; do
        if [ -d "$cache_dir" ]; then
            rm -rf "$cache_dir"
            log "Removed cache: $cache_dir"
        fi
    done
    
    # Remove build artifacts
    local build_dirs=(
        "$PROJECT_ROOT/dist"
        "$PROJECT_ROOT/build"
        "$PROJECT_ROOT/public/build"
        "$PROJECT_ROOT/apps/*/dist"
        "$PROJECT_ROOT/apps/*/build"
        "$PROJECT_ROOT/packages/*/dist"
        "$PROJECT_ROOT/packages/*/build"
    )
    
    for build_dir in "${build_dirs[@]}"; do
        if [ -d "$build_dir" ]; then
            rm -rf "$build_dir"
            log "Removed build artifacts: $build_dir"
        fi
    done
    
    success "Application data cleaned"
}

# Function to run migrations
run_migrations() {
    log "Running database migrations..."
    
    cd "$PROJECT_ROOT"
    
    # Run Supabase migrations
    if command_exists supabase && [ -d "supabase/migrations" ]; then
        log "Running Supabase migrations..."
        supabase migration up
    fi
    
    # Run TrailBase migrations
    if command_exists trailbase && [ -d "migrations/trailbase" ]; then
        log "Running TrailBase migrations..."
        trailbase migrate
    fi
    
    # Run custom migration scripts
    if [ -f "scripts/migration/run-migration.sh" ]; then
        log "Running custom migrations..."
        bash scripts/migration/run-migration.sh
    fi
    
    success "Migrations completed"
}

# Function to seed test data
seed_test_data() {
    if [ -f "$PROJECT_ROOT/scripts/dev/seed-data.sh" ]; then
        log "Seeding test data..."
        bash "$PROJECT_ROOT/scripts/dev/seed-data.sh"
    else
        log "No seed data script found, skipping..."
    fi
}

# Function to show reset summary
show_summary() {
    echo ""
    success "Database reset completed!"
    echo ""
    echo -e "${BLUE}What was reset:${NC}"
    echo "  • Supabase database (schema and data)"
    if [ -f "$PROJECT_ROOT/trailbase.json" ]; then
        echo "  • TrailBase database"
    fi
    echo "  • Local SQLite databases"
    echo "  • Application logs and cache"
    echo "  • Build artifacts"
    echo ""
    echo -e "${BLUE}Next steps:${NC}"
    echo "1. Start the development environment: ./scripts/dev/start-local.sh"
    echo "2. Seed test data (optional): ./scripts/dev/seed-data.sh"
    echo ""
}

# Main function
main() {
    local skip_confirmation=false
    local create_backup=true
    local reset_supabase_db=true
    local reset_trailbase_db=true
    local reset_sqlite_db=true
    local clean_data=true
    local run_migrations_after=true
    local seed_data=false
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            -y|--yes)
                skip_confirmation=true
                shift
                ;;
            --no-backup)
                create_backup=false
                shift
                ;;
            --supabase-only)
                reset_trailbase_db=false
                reset_sqlite_db=false
                shift
                ;;
            --sqlite-only)
                reset_supabase_db=false
                reset_trailbase_db=false
                shift
                ;;
            --trailbase-only)
                reset_supabase_db=false
                reset_sqlite_db=false
                shift
                ;;
            --no-clean)
                clean_data=false
                shift
                ;;
            --no-migrations)
                run_migrations_after=false
                shift
                ;;
            --seed)
                seed_data=true
                shift
                ;;
            -h|--help)
                echo "Usage: $0 [OPTIONS]"
                echo ""
                echo "Options:"
                echo "  -y, --yes              Skip confirmation prompts"
                echo "  --no-backup           Skip database backup"
                echo "  --supabase-only       Reset only Supabase database"
                echo "  --sqlite-only         Reset only SQLite databases"
                echo "  --trailbase-only      Reset only TrailBase database"
                echo "  --no-clean            Skip cleaning application data"
                echo "  --no-migrations       Skip running migrations after reset"
                echo "  --seed                Seed test data after reset"
                echo "  -h, --help            Show this help message"
                echo ""
                echo "Examples:"
                echo "  $0                    # Interactive reset with confirmation"
                echo "  $0 -y                 # Reset everything without confirmation"
                echo "  $0 --supabase-only    # Reset only Supabase database"
                echo "  $0 -y --seed          # Reset and seed test data"
                exit 0
                ;;
            *)
                error "Unknown option: $1"
                echo "Use -h or --help for usage information"
                exit 1
                ;;
        esac
    done
    
    log "MindStream Glass Database Reset"
    
    # Confirmation
    if [ "$skip_confirmation" = false ]; then
        warn "This will reset all local databases and application data!"
        echo ""
        echo "What will be reset:"
        if [ "$reset_supabase_db" = true ]; then
            echo "  • Supabase database (schema and data)"
        fi
        if [ "$reset_trailbase_db" = true ]; then
            echo "  • TrailBase database"
        fi
        if [ "$reset_sqlite_db" = true ]; then
            echo "  • Local SQLite databases"
        fi
        if [ "$clean_data" = true ]; then
            echo "  • Application logs and cache"
            echo "  • Build artifacts"
        fi
        echo ""
        
        if ! confirm "Are you sure you want to continue?" "n"; then
            log "Operation cancelled"
            exit 0
        fi
    fi
    
    # Create backup
    if [ "$create_backup" = true ] && [ "$reset_supabase_db" = true ]; then
        backup_database || warn "Backup failed, continuing with reset..."
    fi
    
    # Reset databases
    if [ "$reset_supabase_db" = true ]; then
        reset_supabase || error "Failed to reset Supabase database"
    fi
    
    if [ "$reset_trailbase_db" = true ]; then
        reset_trailbase || warn "Failed to reset TrailBase database"
    fi
    
    if [ "$reset_sqlite_db" = true ]; then
        reset_sqlite || warn "Failed to reset SQLite databases"
    fi
    
    # Clean application data
    if [ "$clean_data" = true ]; then
        clean_app_data || warn "Failed to clean application data"
    fi
    
    # Run migrations
    if [ "$run_migrations_after" = true ]; then
        run_migrations || warn "Failed to run migrations"
    fi
    
    # Seed test data
    if [ "$seed_data" = true ]; then
        seed_test_data || warn "Failed to seed test data"
    fi
    
    show_summary
}

# Run main function
main "$@"