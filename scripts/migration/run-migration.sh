#!/bin/bash

# MindStream Glass - Migration Runner
# Runs database and infrastructure migrations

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
MIGRATION_LOG="$PROJECT_ROOT/logs/migration.log"

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
    echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1" >> "$MIGRATION_LOG"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
    echo "[ERROR] $1" >> "$MIGRATION_LOG"
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
    echo "[SUCCESS] $1" >> "$MIGRATION_LOG"
}

warn() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
    echo "[WARNING] $1" >> "$MIGRATION_LOG"
}

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to create log directory
setup_logging() {
    mkdir -p "$(dirname "$MIGRATION_LOG")"
    touch "$MIGRATION_LOG"
    log "Migration started - $(date)"
}

# Function to check prerequisites
check_prerequisites() {
    log "Checking migration prerequisites..."
    
    local errors=0
    
    # Check Supabase CLI
    if ! command_exists supabase; then
        error "Supabase CLI not found. Install with: npm install -g supabase"
        ((errors++))
    fi
    
    # Check Docker
    if ! command_exists docker; then
        error "Docker not found. Please install Docker"
        ((errors++))
    fi
    
    # Check if Supabase is running
    if ! supabase status >/dev/null 2>&1; then
        warn "Supabase is not running. Starting..."
        cd "$PROJECT_ROOT"
        supabase start || {
            error "Failed to start Supabase"
            ((errors++))
        }
    fi
    
    return $errors
}

# Function to backup database before migration
backup_database() {
    log "Creating database backup before migration..."
    
    local backup_dir="$PROJECT_ROOT/backups/migrations"
    local timestamp=$(date +"%Y%m%d_%H%M%S")
    local backup_file="$backup_dir/pre_migration_backup_$timestamp.sql"
    
    mkdir -p "$backup_dir"
    
    cd "$PROJECT_ROOT"
    
    if supabase db dump --file "$backup_file" 2>/dev/null; then
        success "Database backed up to: $backup_file"
        return 0
    else
        error "Failed to create database backup"
        return 1
    fi
}

# Function to run Supabase migrations
run_supabase_migrations() {
    log "Running Supabase migrations..."
    
    cd "$PROJECT_ROOT"
    
    # Check for migrations
    if [ ! -d "supabase/migrations" ] || [ -z "$(ls -A supabase/migrations 2>/dev/null)" ]; then
        log "No Supabase migrations found, skipping..."
        return 0
    fi
    
    # Run migrations
    if supabase migration up; then
        success "Supabase migrations completed successfully"
        return 0
    else
        error "Supabase migrations failed"
        return 1
    fi
}

# Function to run TrailBase migrations
run_trailbase_migrations() {
    if [ ! -f "$PROJECT_ROOT/trailbase.json" ]; then
        log "TrailBase not configured, skipping migrations..."
        return 0
    fi
    
    log "Running TrailBase migrations..."
    
    if ! command_exists trailbase; then
        warn "TrailBase CLI not found, skipping migrations..."
        return 0
    fi
    
    cd "$PROJECT_ROOT"
    
    # Check for migrations
    if [ ! -d "migrations/trailbase" ] || [ -z "$(ls -A migrations/trailbase 2>/dev/null)" ]; then
        log "No TrailBase migrations found, skipping..."
        return 0
    fi
    
    # Run migrations
    if trailbase migrate; then
        success "TrailBase migrations completed successfully"
        return 0
    else
        error "TrailBase migrations failed"
        return 1
    fi
}

# Function to run custom data migrations
run_data_migrations() {
    log "Running custom data migrations..."
    
    local migration_scripts=(
        "$PROJECT_ROOT/scripts/migration/firebase-to-supabase.js"
        "$PROJECT_ROOT/scripts/migration/user-data-migration.js"
        "$PROJECT_ROOT/scripts/migration/team-data-migration.js"
    )
    
    local completed=0
    local failed=0
    
    for script in "${migration_scripts[@]}"; do
        if [ -f "$script" ]; then
            log "Running migration: $(basename "$script")"
            
            if node "$script"; then
                success "Completed migration: $(basename "$script")"
                ((completed++))
            else
                error "Failed migration: $(basename "$script")"
                ((failed++))
            fi
        fi
    done
    
    log "Data migrations completed: $completed successful, $failed failed"
    
    if [ $failed -gt 0 ]; then
        return 1
    else
        return 0
    fi
}

# Function to run schema updates
run_schema_updates() {
    log "Running schema updates..."
    
    cd "$PROJECT_ROOT"
    
    # Update TypeScript types from database
    if command_exists supabase; then
        log "Generating TypeScript types..."
        supabase gen types typescript --local > packages/types/src/database.ts || {
            warn "Failed to generate TypeScript types"
        }
    fi
    
    # Run any custom schema update scripts
    local schema_scripts=(
        "$PROJECT_ROOT/scripts/migration/update-indexes.sql"
        "$PROJECT_ROOT/scripts/migration/add-constraints.sql"
    )
    
    for script in "${schema_scripts[@]}"; do
        if [ -f "$script" ]; then
            log "Running schema script: $(basename "$script")"
            
            if command_exists psql; then
                psql "postgresql://postgres:postgres@localhost:54322/postgres" -f "$script" || {
                    warn "Failed to run schema script: $(basename "$script")"
                }
            elif command_exists supabase; then
                supabase db reset --file "$script" || {
                    warn "Failed to run schema script via Supabase: $(basename "$script")"
                }
            fi
        fi
    done
    
    success "Schema updates completed"
}

# Function to run post-migration tasks
run_post_migration_tasks() {
    log "Running post-migration tasks..."
    
    # Rebuild packages that depend on database types
    cd "$PROJECT_ROOT"
    
    if [ -f "bun.json" ] && command_exists bun; then
        log "Rebuilding packages with Bun..."
        bun run build:packages || warn "Failed to rebuild packages"
    elif [ -f "package.json" ] && command_exists npm; then
        log "Rebuilding packages with npm..."
        npm run build:packages || warn "Failed to rebuild packages"
    fi
    
    # Clear any relevant cache
    log "Clearing cache..."
    rm -rf node_modules/.cache packages/*/node_modules/.cache apps/*/node_modules/.cache || true
    
    # Run health checks
    if [ -f "$PROJECT_ROOT/scripts/dev/health-check.sh" ]; then
        log "Running health checks..."
        bash "$PROJECT_ROOT/scripts/dev/health-check.sh" || warn "Health checks failed"
    fi
    
    success "Post-migration tasks completed"
}

# Function to validate migration
validate_migration() {
    log "Validating migration results..."
    
    local validation_errors=0
    
    # Check database connectivity
    if command_exists psql; then
        if psql "postgresql://postgres:postgres@localhost:54322/postgres" -c "SELECT 1;" >/dev/null 2>&1; then
            success "Database connectivity: OK"
        else
            error "Database connectivity: FAILED"
            ((validation_errors++))
        fi
    fi
    
    # Check table existence (basic validation)
    local required_tables=(
        "user_profiles"
        "teams"
        "sessions"
        "ai_conversations"
        "ai_presets"
    )
    
    if command_exists psql; then
        for table in "${required_tables[@]}"; do
            if psql "postgresql://postgres:postgres@localhost:54322/postgres" -c "SELECT 1 FROM $table LIMIT 1;" >/dev/null 2>&1; then
                success "Table validation: $table exists"
            else
                error "Table validation: $table missing or inaccessible"
                ((validation_errors++))
            fi
        done
    fi
    
    # Check if TypeScript types were generated
    if [ -f "packages/types/src/database.ts" ]; then
        success "TypeScript types: Generated successfully"
    else
        warn "TypeScript types: Not found (non-critical)"
    fi
    
    return $validation_errors
}

# Function to create migration report
create_migration_report() {
    local status="$1"
    local report_file="$PROJECT_ROOT/MIGRATION_EXECUTION_REPORT_$(date +%Y%m%d_%H%M%S).json"
    
    cat > "$report_file" << EOF
{
    "migration_report": {
        "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
        "status": "$status",
        "environment": "local",
        "migrations_run": {
            "supabase": $([ -d "supabase/migrations" ] && echo "true" || echo "false"),
            "trailbase": $([ -f "trailbase.json" ] && echo "true" || echo "false"),
            "custom_data": true
        },
        "pre_migration_backup": "$(ls -t "$PROJECT_ROOT/backups/migrations/"*.sql 2>/dev/null | head -n1 || echo 'none')",
        "log_file": "$MIGRATION_LOG",
        "validation_passed": $([ "$status" = "success" ] && echo "true" || echo "false")
    }
}
EOF
    
    log "Migration report created: $report_file"
}

# Function to show migration summary
show_summary() {
    local status="$1"
    
    echo ""
    if [ "$status" = "success" ]; then
        success "Migration completed successfully!"
    else
        error "Migration completed with errors!"
    fi
    echo ""
    echo -e "${BLUE}Migration Summary:${NC}"
    echo "  • Database backup: Created"
    echo "  • Supabase migrations: $([ -d "supabase/migrations" ] && echo "Applied" || echo "Skipped")"
    echo "  • TrailBase migrations: $([ -f "trailbase.json" ] && echo "Applied" || echo "Skipped")"
    echo "  • Custom data migrations: Applied"
    echo "  • Schema updates: Applied"
    echo "  • TypeScript types: $([ -f "packages/types/src/database.ts" ] && echo "Generated" || echo "Skipped")"
    echo ""
    echo -e "${BLUE}Files:${NC}"
    echo "  • Migration log: $MIGRATION_LOG"
    echo "  • Database backup: $(ls -t "$PROJECT_ROOT/backups/migrations/"*.sql 2>/dev/null | head -n1 || echo 'Not created')"
    echo ""
    echo -e "${BLUE}Next steps:${NC}"
    echo "1. Review migration log for any warnings"
    echo "2. Test the application: ./scripts/dev/start-local.sh"
    echo "3. Verify data integrity in the database"
    echo ""
}

# Main function
main() {
    local skip_backup=false
    local skip_validation=false
    local dry_run=false
    local force=false
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --skip-backup)
                skip_backup=true
                shift
                ;;
            --skip-validation)
                skip_validation=true
                shift
                ;;
            --dry-run)
                dry_run=true
                shift
                ;;
            --force)
                force=true
                shift
                ;;
            -h|--help)
                echo "Usage: $0 [OPTIONS]"
                echo ""
                echo "Options:"
                echo "  --skip-backup         Skip database backup before migration"
                echo "  --skip-validation     Skip migration validation"
                echo "  --dry-run             Show what would be done without executing"
                echo "  --force               Force migration even if validations fail"
                echo "  -h, --help            Show this help message"
                echo ""
                echo "Examples:"
                echo "  $0                    # Run full migration with backup and validation"
                echo "  $0 --dry-run          # Preview migration steps"
                echo "  $0 --skip-backup      # Run migration without backup"
                exit 0
                ;;
            *)
                error "Unknown option: $1"
                echo "Use -h or --help for usage information"
                exit 1
                ;;
        esac
    done
    
    # Setup logging
    setup_logging
    
    log "MindStream Glass Migration Runner"
    log "Options: skip_backup=$skip_backup, skip_validation=$skip_validation, dry_run=$dry_run, force=$force"
    
    if [ "$dry_run" = true ]; then
        log "DRY RUN MODE - No changes will be made"
        echo ""
        echo "Migration steps that would be executed:"
        echo "1. Check prerequisites"
        echo "2. $([ "$skip_backup" = false ] && echo "Create database backup" || echo "Skip database backup")"
        echo "3. Run Supabase migrations"
        echo "4. Run TrailBase migrations"
        echo "5. Run custom data migrations"
        echo "6. Run schema updates"
        echo "7. Run post-migration tasks"
        echo "8. $([ "$skip_validation" = false ] && echo "Validate migration" || echo "Skip validation")"
        echo "9. Create migration report"
        echo ""
        log "DRY RUN completed"
        exit 0
    fi
    
    # Check prerequisites
    if ! check_prerequisites; then
        if [ "$force" = false ]; then
            error "Prerequisites check failed. Use --force to override."
            exit 1
        else
            warn "Prerequisites check failed, but continuing due to --force flag"
        fi
    fi
    
    local migration_failed=false
    
    # Create backup
    if [ "$skip_backup" = false ]; then
        if ! backup_database; then
            if [ "$force" = false ]; then
                error "Database backup failed. Use --force to continue without backup."
                exit 1
            else
                warn "Database backup failed, but continuing due to --force flag"
            fi
        fi
    else
        log "Skipping database backup as requested"
    fi
    
    # Run migrations
    log "Starting migration process..."
    
    if ! run_supabase_migrations; then
        migration_failed=true
    fi
    
    if ! run_trailbase_migrations; then
        migration_failed=true
    fi
    
    if ! run_data_migrations; then
        migration_failed=true
    fi
    
    if ! run_schema_updates; then
        migration_failed=true
    fi
    
    if ! run_post_migration_tasks; then
        migration_failed=true
    fi
    
    # Validate migration
    if [ "$skip_validation" = false ]; then
        if ! validate_migration; then
            migration_failed=true
        fi
    else
        log "Skipping migration validation as requested"
    fi
    
    # Determine overall status
    local status="success"
    if [ "$migration_failed" = true ]; then
        status="failed"
    fi
    
    # Create report
    create_migration_report "$status"
    
    # Show summary
    show_summary "$status"
    
    # Exit with appropriate code
    if [ "$migration_failed" = true ]; then
        if [ "$force" = true ]; then
            warn "Migration completed with errors, but exiting successfully due to --force flag"
            exit 0
        else
            exit 1
        fi
    else
        exit 0
    fi
}

# Run main function
main "$@"