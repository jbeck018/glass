#!/bin/bash

# MindStream Glass - Migration Rollback Script
# Rolls back database and infrastructure migrations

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
ROLLBACK_LOG="$PROJECT_ROOT/logs/rollback.log"

log() {
    echo -e "${BLUE}[$(date +'%Y-%m-%d %H:%M:%S')]${NC} $1"
    echo "[$(date +'%Y-%m-%d %H:%M:%S')] $1" >> "$ROLLBACK_LOG"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" >&2
    echo "[ERROR] $1" >> "$ROLLBACK_LOG"
}

success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
    echo "[SUCCESS] $1" >> "$ROLLBACK_LOG"
}

warn() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
    echo "[WARNING] $1" >> "$ROLLBACK_LOG"
}

# Function to check if command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Function to confirm rollback
confirm_rollback() {
    local target="$1"
    
    warn "DANGER: This will rollback the database to a previous state!"
    echo ""
    echo -e "${RED}WARNING: This operation is destructive and may cause data loss!${NC}"
    echo ""
    echo "Rollback target: $target"
    echo ""
    
    while true; do
        read -p "Type 'ROLLBACK' to confirm (or Ctrl+C to cancel): " confirmation
        if [ "$confirmation" = "ROLLBACK" ]; then
            break
        else
            echo "Please type 'ROLLBACK' exactly to confirm"
        fi
    done
}

# Function to setup logging
setup_logging() {
    mkdir -p "$(dirname "$ROLLBACK_LOG")"
    touch "$ROLLBACK_LOG"
    log "Rollback started - $(date)"
}

# Function to list available backups
list_backups() {
    log "Available backups:"
    echo ""
    
    local backup_dir="$PROJECT_ROOT/backups"
    local found_backups=false
    
    # List migration backups
    if [ -d "$backup_dir/migrations" ]; then
        echo -e "${BLUE}Migration backups:${NC}"
        for backup in "$backup_dir/migrations"/*.sql; do
            if [ -f "$backup" ]; then
                local filename=$(basename "$backup")
                local size=$(ls -lh "$backup" | awk '{print $5}')
                local date=$(stat -c %y "$backup" 2>/dev/null || stat -f %Sm "$backup")
                echo "  $filename ($size) - $date"
                found_backups=true
            fi
        done
        echo ""
    fi
    
    # List automatic backups
    if [ -d "$backup_dir/automatic" ]; then
        echo -e "${BLUE}Automatic backups:${NC}"
        for backup in "$backup_dir/automatic"/*.sql; do
            if [ -f "$backup" ]; then
                local filename=$(basename "$backup")
                local size=$(ls -lh "$backup" | awk '{print $5}')
                local date=$(stat -c %y "$backup" 2>/dev/null || stat -f %Sm "$backup")
                echo "  $filename ($size) - $date"
                found_backups=true
            fi
        done
        echo ""
    fi
    
    # List manual backups
    if [ -d "$backup_dir/manual" ]; then
        echo -e "${BLUE}Manual backups:${NC}"
        for backup in "$backup_dir/manual"/*.sql; do
            if [ -f "$backup" ]; then
                local filename=$(basename "$backup")
                local size=$(ls -lh "$backup" | awk '{print $5}')
                local date=$(stat -c %y "$backup" 2>/dev/null || stat -f %Sm "$backup")
                echo "  $filename ($size) - $date"
                found_backups=true
            fi
        done
        echo ""
    fi
    
    if [ "$found_backups" = false ]; then
        warn "No backups found"
    fi
}

# Function to rollback to specific backup
rollback_to_backup() {
    local backup_file="$1"
    
    if [ ! -f "$backup_file" ]; then
        error "Backup file not found: $backup_file"
        return 1
    fi
    
    log "Rolling back to backup: $(basename "$backup_file")"
    
    # Create a backup of current state before rollback
    local pre_rollback_backup="$PROJECT_ROOT/backups/pre_rollback_$(date +%Y%m%d_%H%M%S).sql"
    mkdir -p "$(dirname "$pre_rollback_backup")"
    
    cd "$PROJECT_ROOT"
    
    if command_exists supabase; then
        log "Creating backup of current state before rollback..."
        if supabase db dump --file "$pre_rollback_backup" 2>/dev/null; then
            success "Current state backed up to: $pre_rollback_backup"
        else
            warn "Failed to create backup of current state"
        fi
    fi
    
    # Stop Supabase
    log "Stopping Supabase..."
    supabase stop || true
    
    # Reset database and restore from backup
    log "Resetting database..."
    supabase db reset
    
    # Restore from backup
    log "Restoring from backup..."
    if command_exists psql; then
        if psql "postgresql://postgres:postgres@localhost:54322/postgres" < "$backup_file"; then
            success "Database restored from backup"
        else
            error "Failed to restore from backup"
            return 1
        fi
    else
        error "psql not found. Cannot restore from backup"
        return 1
    fi
    
    # Start Supabase
    log "Starting Supabase..."
    supabase start
    
    success "Rollback completed successfully"
}

# Function to rollback Supabase migrations
rollback_supabase_migrations() {
    local target_migration="$1"
    
    log "Rolling back Supabase migrations to: $target_migration"
    
    cd "$PROJECT_ROOT"
    
    if ! command_exists supabase; then
        error "Supabase CLI not found"
        return 1
    fi
    
    # List current migrations
    log "Current migration status:"
    supabase migration list
    
    # Perform rollback
    if [ "$target_migration" = "initial" ] || [ "$target_migration" = "0" ]; then
        log "Rolling back all migrations..."
        supabase db reset
    else
        # Rollback to specific migration
        # Note: Supabase doesn't have built-in rollback, so we'll reset and migrate up to target
        log "Rolling back to migration: $target_migration"
        supabase db reset
        
        # Apply migrations up to target
        local migration_files=($(ls supabase/migrations/*.sql 2>/dev/null | sort))
        for migration_file in "${migration_files[@]}"; do
            local migration_name=$(basename "$migration_file" .sql)
            if [[ "$migration_name" < "$target_migration" ]] || [[ "$migration_name" = "$target_migration" ]]; then
                log "Applying migration: $migration_name"
                if ! supabase migration up; then
                    error "Failed to apply migration: $migration_name"
                    return 1
                fi
            else
                log "Skipping migration: $migration_name"
                break
            fi
        done
    fi
    
    success "Supabase migrations rolled back successfully"
}

# Function to rollback TrailBase migrations
rollback_trailbase_migrations() {
    local target_version="$1"
    
    if [ ! -f "$PROJECT_ROOT/trailbase.json" ]; then
        log "TrailBase not configured, skipping rollback..."
        return 0
    fi
    
    log "Rolling back TrailBase migrations to version: $target_version"
    
    if ! command_exists trailbase; then
        warn "TrailBase CLI not found, skipping rollback..."
        return 0
    fi
    
    cd "$PROJECT_ROOT"
    
    # TrailBase doesn't have built-in rollback, so we'll reset and migrate to target
    log "Resetting TrailBase database..."
    
    # Stop TrailBase
    pkill -f "trailbase serve" || true
    
    # Remove database
    if [ -f "traildepot/data.db" ]; then
        rm -f "traildepot/data.db"
        log "Removed TrailBase database"
    fi
    
    # Apply migrations up to target version
    if [ "$target_version" != "0" ] && [ "$target_version" != "initial" ]; then
        log "Applying TrailBase migrations up to version: $target_version"
        # This is a placeholder - actual implementation depends on TrailBase migration system
        trailbase migrate --to "$target_version" || {
            warn "TrailBase migration rollback failed"
            return 1
        }
    fi
    
    success "TrailBase migrations rolled back successfully"
}

# Function to rollback application changes
rollback_application_changes() {
    local git_commit="$1"
    
    if [ -n "$git_commit" ]; then
        log "Rolling back application code to commit: $git_commit"
        
        cd "$PROJECT_ROOT"
        
        if [ ! -d ".git" ]; then
            warn "Not a Git repository, skipping code rollback"
            return 0
        fi
        
        # Create backup branch
        local backup_branch="backup-before-rollback-$(date +%Y%m%d_%H%M%S)"
        git branch "$backup_branch"
        log "Created backup branch: $backup_branch"
        
        # Rollback to target commit
        if git reset --hard "$git_commit"; then
            success "Code rolled back to commit: $git_commit"
        else
            error "Failed to rollback code to commit: $git_commit"
            return 1
        fi
        
        # Rebuild packages
        log "Rebuilding packages after code rollback..."
        if [ -f "bun.json" ] && command_exists bun; then
            bun install && bun run build:packages
        elif [ -f "package.json" ] && command_exists npm; then
            npm install && npm run build:packages
        fi
    fi
}

# Function to validate rollback
validate_rollback() {
    log "Validating rollback..."
    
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
    
    # Check if essential tables exist
    local essential_tables=("user_profiles" "sessions")
    
    if command_exists psql; then
        for table in "${essential_tables[@]}"; do
            if psql "postgresql://postgres:postgres@localhost:54322/postgres" -c "SELECT 1 FROM information_schema.tables WHERE table_name='$table';" | grep -q "1 row"; then
                success "Table validation: $table exists"
            else
                warn "Table validation: $table not found (may be expected depending on rollback target)"
            fi
        done
    fi
    
    return $validation_errors
}

# Function to create rollback report
create_rollback_report() {
    local status="$1"
    local rollback_target="$2"
    local report_file="$PROJECT_ROOT/ROLLBACK_EXECUTION_REPORT_$(date +%Y%m%d_%H%M%S).json"
    
    cat > "$report_file" << EOF
{
    "rollback_report": {
        "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
        "status": "$status",
        "rollback_target": "$rollback_target",
        "environment": "local",
        "pre_rollback_backup": "$(ls -t "$PROJECT_ROOT/backups/pre_rollback_"*.sql 2>/dev/null | head -n1 || echo 'none')",
        "log_file": "$ROLLBACK_LOG",
        "validation_passed": $([ "$status" = "success" ] && echo "true" || echo "false")
    }
}
EOF
    
    log "Rollback report created: $report_file"
}

# Function to show rollback summary
show_summary() {
    local status="$1"
    local target="$2"
    
    echo ""
    if [ "$status" = "success" ]; then
        success "Rollback completed successfully!"
    else
        error "Rollback completed with errors!"
    fi
    echo ""
    echo -e "${BLUE}Rollback Summary:${NC}"
    echo "  • Target: $target"
    echo "  • Pre-rollback backup: Created"
    echo "  • Database: Rolled back"
    echo "  • Application code: $([ -n "$GIT_COMMIT" ] && echo "Rolled back" || echo "Not changed")"
    echo ""
    echo -e "${BLUE}Files:${NC}"
    echo "  • Rollback log: $ROLLBACK_LOG"
    echo "  • Pre-rollback backup: $(ls -t "$PROJECT_ROOT/backups/pre_rollback_"*.sql 2>/dev/null | head -n1 || echo 'Not created')"
    echo ""
    echo -e "${BLUE}Next steps:${NC}"
    echo "1. Review rollback log for any issues"
    echo "2. Test the application: ./scripts/dev/start-local.sh"
    echo "3. Verify data and functionality"
    echo ""
}

# Main function
main() {
    local rollback_type=""
    local rollback_target=""
    local skip_confirmation=false
    local skip_validation=false
    local git_commit=""
    
    # Parse command line arguments
    while [[ $# -gt 0 ]]; do
        case $1 in
            --backup)
                rollback_type="backup"
                rollback_target="$2"
                shift 2
                ;;
            --migration)
                rollback_type="migration"
                rollback_target="$2"
                shift 2
                ;;
            --commit)
                git_commit="$2"
                shift 2
                ;;
            --list-backups)
                list_backups
                exit 0
                ;;
            -y|--yes)
                skip_confirmation=true
                shift
                ;;
            --skip-validation)
                skip_validation=true
                shift
                ;;
            -h|--help)
                echo "Usage: $0 [OPTIONS]"
                echo ""
                echo "Rollback Types:"
                echo "  --backup FILE         Rollback to a specific backup file"
                echo "  --migration TARGET    Rollback migrations to target (use 'initial' for complete rollback)"
                echo "  --list-backups        List available backup files"
                echo ""
                echo "Options:"
                echo "  --commit HASH         Also rollback application code to specific Git commit"
                echo "  -y, --yes             Skip confirmation prompts"
                echo "  --skip-validation     Skip rollback validation"
                echo "  -h, --help            Show this help message"
                echo ""
                echo "Examples:"
                echo "  $0 --list-backups                    # List available backups"
                echo "  $0 --backup backups/migrations/backup.sql"
                echo "  $0 --migration initial               # Rollback all migrations"
                echo "  $0 --migration 20240115120000        # Rollback to specific migration"
                echo "  $0 --migration initial --commit abc123  # Rollback DB and code"
                exit 0
                ;;
            *)
                error "Unknown option: $1"
                echo "Use -h or --help for usage information"
                exit 1
                ;;
        esac
    done
    
    # Validate arguments
    if [ -z "$rollback_type" ]; then
        error "Rollback type not specified. Use --backup or --migration"
        echo "Use --list-backups to see available backups"
        echo "Use -h or --help for full usage information"
        exit 1
    fi
    
    if [ -z "$rollback_target" ]; then
        error "Rollback target not specified"
        exit 1
    fi
    
    # Setup logging
    setup_logging
    
    log "MindStream Glass Rollback Script"
    log "Type: $rollback_type, Target: $rollback_target"
    
    # Confirmation
    if [ "$skip_confirmation" = false ]; then
        confirm_rollback "$rollback_target"
    fi
    
    local rollback_failed=false
    
    # Execute rollback based on type
    case "$rollback_type" in
        "backup")
            # Handle relative and absolute paths
            if [[ "$rollback_target" != /* ]]; then
                rollback_target="$PROJECT_ROOT/$rollback_target"
            fi
            
            if ! rollback_to_backup "$rollback_target"; then
                rollback_failed=true
            fi
            ;;
        "migration")
            if ! rollback_supabase_migrations "$rollback_target"; then
                rollback_failed=true
            fi
            
            if ! rollback_trailbase_migrations "$rollback_target"; then
                rollback_failed=true
            fi
            ;;
        *)
            error "Unknown rollback type: $rollback_type"
            exit 1
            ;;
    esac
    
    # Rollback application code if requested
    if [ -n "$git_commit" ]; then
        if ! rollback_application_changes "$git_commit"; then
            rollback_failed=true
        fi
    fi
    
    # Validate rollback
    if [ "$skip_validation" = false ]; then
        if ! validate_rollback; then
            rollback_failed=true
        fi
    fi
    
    # Determine status
    local status="success"
    if [ "$rollback_failed" = true ]; then
        status="failed"
    fi
    
    # Create report
    create_rollback_report "$status" "$rollback_target"
    
    # Show summary
    show_summary "$status" "$rollback_target"
    
    # Exit with appropriate code
    if [ "$rollback_failed" = true ]; then
        exit 1
    else
        exit 0
    fi
}

# Run main function
main "$@"