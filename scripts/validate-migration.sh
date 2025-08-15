#!/bin/bash

# MindStream Glass Migration Validation Script
# This script performs comprehensive validation of the migration to ensure all components work correctly

set -e  # Exit on any error

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Global variables
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
VALIDATION_LOG="$PROJECT_ROOT/validation_results.log"
ERROR_COUNT=0
SUCCESS_COUNT=0
TOTAL_CHECKS=0

# Initialize validation log
echo "MindStream Glass Migration Validation Report" > "$VALIDATION_LOG"
echo "Started: $(date)" >> "$VALIDATION_LOG"
echo "=============================================" >> "$VALIDATION_LOG"

# Utility functions
log_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
    echo "[INFO] $1" >> "$VALIDATION_LOG"
}

log_success() {
    echo -e "${GREEN}[✓]${NC} $1"
    echo "[SUCCESS] $1" >> "$VALIDATION_LOG"
    ((SUCCESS_COUNT++))
}

log_warning() {
    echo -e "${YELLOW}[⚠]${NC} $1"
    echo "[WARNING] $1" >> "$VALIDATION_LOG"
}

log_error() {
    echo -e "${RED}[✗]${NC} $1"
    echo "[ERROR] $1" >> "$VALIDATION_LOG"
    ((ERROR_COUNT++))
}

increment_total() {
    ((TOTAL_CHECKS++))
}

# Check if a command exists
command_exists() {
    command -v "$1" >/dev/null 2>&1
}

# Check if a file exists
file_exists() {
    [ -f "$1" ]
}

# Check if a directory exists
dir_exists() {
    [ -d "$1" ]
}

# Run command and capture output
run_command() {
    local cmd="$1"
    local description="$2"
    
    log_info "Running: $description"
    
    if eval "$cmd" >> "$VALIDATION_LOG" 2>&1; then
        log_success "$description"
        return 0
    else
        log_error "$description failed"
        return 1
    fi
}

# Validate prerequisites
validate_prerequisites() {
    log_info "=== Validating Prerequisites ==="
    
    increment_total
    if command_exists node; then
        NODE_VERSION=$(node --version | cut -d'v' -f2)
        if [[ $(echo "$NODE_VERSION 20.0.0" | tr " " "\n" | sort -V | head -n1) == "20.0.0" ]]; then
            log_success "Node.js version $NODE_VERSION (≥20.0.0)"
        else
            log_error "Node.js version $NODE_VERSION is too old (required: ≥20.0.0)"
        fi
    else
        log_error "Node.js is not installed"
    fi
    
    increment_total
    if command_exists bun; then
        BUN_VERSION=$(bun --version)
        log_success "Bun version $BUN_VERSION"
    else
        log_error "Bun is not installed"
    fi
    
    increment_total
    if command_exists git; then
        log_success "Git is installed"
    else
        log_error "Git is not installed"
    fi
    
    increment_total
    if command_exists docker; then
        if docker info >/dev/null 2>&1; then
            log_success "Docker is running"
        else
            log_warning "Docker is installed but not running"
        fi
    else
        log_warning "Docker is not installed (optional for full validation)"
    fi
}

# Validate project structure
validate_project_structure() {
    log_info "=== Validating Project Structure ==="
    
    # Root configuration files
    increment_total
    file_exists "$PROJECT_ROOT/tsconfig.json" && log_success "Root tsconfig.json exists" || log_error "Missing root tsconfig.json"
    
    increment_total
    file_exists "$PROJECT_ROOT/bun.json" && log_success "bun.json exists" || log_error "Missing bun.json"
    
    increment_total
    file_exists "$PROJECT_ROOT/package.json" && log_success "package.json exists" || log_error "Missing package.json"
    
    # Package structure
    local packages=("types" "validation" "ipc" "database")
    for pkg in "${packages[@]}"; do
        increment_total
        if dir_exists "$PROJECT_ROOT/packages/$pkg"; then
            log_success "Package $pkg exists"
            
            increment_total
            file_exists "$PROJECT_ROOT/packages/$pkg/package.json" && log_success "Package $pkg has package.json" || log_error "Package $pkg missing package.json"
            
            increment_total
            file_exists "$PROJECT_ROOT/packages/$pkg/tsconfig.json" && log_success "Package $pkg has tsconfig.json" || log_error "Package $pkg missing tsconfig.json"
        else
            log_error "Package $pkg does not exist"
        fi
    done
    
    # App structure
    local apps=("electron-main" "electron-renderer" "web-dashboard")
    for app in "${apps[@]}"; do
        increment_total
        if dir_exists "$PROJECT_ROOT/apps/$app"; then
            log_success "App $app exists"
            
            increment_total
            file_exists "$PROJECT_ROOT/apps/$app/package.json" && log_success "App $app has package.json" || log_error "App $app missing package.json"
            
            increment_total
            file_exists "$PROJECT_ROOT/apps/$app/tsconfig.json" && log_success "App $app has tsconfig.json" || log_error "App $app missing tsconfig.json"
        else
            log_error "App $app does not exist"
        fi
    done
}

# Validate dependencies
validate_dependencies() {
    log_info "=== Validating Dependencies ==="
    
    cd "$PROJECT_ROOT"
    
    increment_total
    run_command "bun install" "Installing root dependencies"
    
    # Check for security vulnerabilities
    increment_total
    if command_exists npm; then
        run_command "npm audit --audit-level moderate" "Security audit (moderate level)"
    else
        log_warning "npm not available for security audit"
    fi
    
    # Validate package installations
    local packages=("types" "validation" "ipc" "database")
    for pkg in "${packages[@]}"; do
        if dir_exists "$PROJECT_ROOT/packages/$pkg"; then
            cd "$PROJECT_ROOT/packages/$pkg"
            increment_total
            run_command "bun install" "Installing dependencies for package $pkg"
        fi
    done
    
    # Validate app installations
    local apps=("electron-main" "electron-renderer" "web-dashboard")
    for app in "${apps[@]}"; do
        if dir_exists "$PROJECT_ROOT/apps/$app"; then
            cd "$PROJECT_ROOT/apps/$app"
            increment_total
            run_command "bun install" "Installing dependencies for app $app"
        fi
    done
    
    cd "$PROJECT_ROOT"
}

# Validate TypeScript compilation
validate_typescript() {
    log_info "=== Validating TypeScript Compilation ==="
    
    cd "$PROJECT_ROOT"
    
    increment_total
    run_command "bun run type-check" "TypeScript type checking across monorepo"
    
    # Individual package compilation
    local packages=("types" "validation" "ipc" "database")
    for pkg in "${packages[@]}"; do
        if dir_exists "$PROJECT_ROOT/packages/$pkg"; then
            cd "$PROJECT_ROOT/packages/$pkg"
            increment_total
            run_command "bun run type-check" "TypeScript compilation for package $pkg"
        fi
    done
    
    # Individual app compilation
    local apps=("electron-main" "electron-renderer" "web-dashboard")
    for app in "${apps[@]}"; do
        if dir_exists "$PROJECT_ROOT/apps/$app"; then
            cd "$PROJECT_ROOT/apps/$app"
            increment_total
            run_command "bun run type-check" "TypeScript compilation for app $app"
        fi
    done
    
    cd "$PROJECT_ROOT"
}

# Validate build system
validate_build_system() {
    log_info "=== Validating Build System ==="
    
    cd "$PROJECT_ROOT"
    
    # Clean previous builds
    increment_total
    run_command "bun run clean" "Cleaning previous builds"
    
    # Build packages
    increment_total
    run_command "bun run build:packages" "Building all packages"
    
    # Verify package outputs
    local packages=("types" "validation" "ipc" "database")
    for pkg in "${packages[@]}"; do
        increment_total
        if dir_exists "$PROJECT_ROOT/packages/$pkg/dist"; then
            log_success "Package $pkg build output exists"
        else
            log_error "Package $pkg build output missing"
        fi
    done
    
    # Build applications
    increment_total
    run_command "bun run build:electron" "Building Electron applications"
    
    increment_total
    if dir_exists "$PROJECT_ROOT/apps/web-dashboard"; then
        cd "$PROJECT_ROOT/apps/web-dashboard"
        run_command "bun run build" "Building web dashboard"
        cd "$PROJECT_ROOT"
    else
        log_warning "Web dashboard not found, skipping build"
    fi
    
    # Verify application outputs
    increment_total
    if dir_exists "$PROJECT_ROOT/apps/electron-main/dist"; then
        log_success "Electron main build output exists"
    else
        log_error "Electron main build output missing"
    fi
    
    increment_total
    if dir_exists "$PROJECT_ROOT/apps/electron-renderer/dist"; then
        log_success "Electron renderer build output exists"
    else
        log_error "Electron renderer build output missing"
    fi
}

# Validate database configuration
validate_database() {
    log_info "=== Validating Database Configuration ==="
    
    cd "$PROJECT_ROOT"
    
    # Check Supabase configuration
    increment_total
    if file_exists "$PROJECT_ROOT/supabase/config.toml"; then
        log_success "Supabase configuration exists"
    else
        log_error "Supabase configuration missing"
    fi
    
    increment_total
    if dir_exists "$PROJECT_ROOT/supabase/migrations"; then
        MIGRATION_COUNT=$(find "$PROJECT_ROOT/supabase/migrations" -name "*.sql" | wc -l)
        log_success "Supabase migrations directory exists with $MIGRATION_COUNT migrations"
    else
        log_error "Supabase migrations directory missing"
    fi
    
    # Check database schema files
    increment_total
    if file_exists "$PROJECT_ROOT/packages/types/src/database/schema.ts"; then
        log_success "Database schema types exist"
    else
        log_error "Database schema types missing"
    fi
    
    # Test database client (if Supabase is running)
    increment_total
    if command_exists supabase; then
        if run_command "cd '$PROJECT_ROOT' && timeout 10s supabase status" "Checking Supabase status"; then
            log_success "Supabase local development environment is ready"
        else
            log_warning "Supabase local environment not running (use 'supabase start' to initialize)"
        fi
    else
        log_warning "Supabase CLI not installed (optional for local development)"
    fi
}

# Validate AWS infrastructure
validate_aws_infrastructure() {
    log_info "=== Validating AWS Infrastructure ==="
    
    increment_total
    if dir_exists "$PROJECT_ROOT/infrastructure/terraform"; then
        log_success "Terraform infrastructure directory exists"
        
        cd "$PROJECT_ROOT/infrastructure/terraform"
        
        increment_total
        if command_exists terraform; then
            run_command "terraform init -backend=false" "Terraform initialization (validation mode)"
            
            increment_total
            run_command "terraform validate" "Terraform configuration validation"
            
            increment_total
            run_command "terraform fmt -check" "Terraform formatting check"
        else
            log_warning "Terraform not installed (required for infrastructure deployment)"
        fi
        
        cd "$PROJECT_ROOT"
    else
        log_error "Terraform infrastructure directory missing"
    fi
    
    # Check AWS configuration files
    increment_total
    if file_exists "$PROJECT_ROOT/infrastructure/terraform/variables.tf"; then
        log_success "Terraform variables defined"
    else
        log_error "Terraform variables missing"
    fi
    
    increment_total
    if file_exists "$PROJECT_ROOT/infrastructure/terraform/main.tf"; then
        log_success "Terraform main configuration exists"
    else
        log_error "Terraform main configuration missing"
    fi
}

# Validate React renderer
validate_react_renderer() {
    log_info "=== Validating React Renderer ==="
    
    if dir_exists "$PROJECT_ROOT/apps/electron-renderer"; then
        cd "$PROJECT_ROOT/apps/electron-renderer"
        
        # Check React configuration
        increment_total
        if file_exists "vite.config.ts"; then
            log_success "Vite configuration exists"
        else
            log_error "Vite configuration missing"
        fi
        
        increment_total
        if file_exists "tailwind.config.js"; then
            log_success "Tailwind CSS configuration exists"
        else
            log_error "Tailwind CSS configuration missing"
        fi
        
        # Check core components
        local components=("App.tsx" "components/HeaderController.tsx" "components/MainPanel.tsx")
        for component in "${components[@]}"; do
            increment_total
            if file_exists "src/$component"; then
                log_success "Component $component exists"
            else
                log_error "Component $component missing"
            fi
        done
        
        # Test build process
        increment_total
        run_command "bun run build" "React renderer build test"
        
        cd "$PROJECT_ROOT"
    else
        log_error "React renderer app directory missing"
    fi
}

# Validate durable-flow integration
validate_durable_flow() {
    log_info "=== Validating Durable-Flow Integration ==="
    
    # Check integration framework
    increment_total
    if dir_exists "$PROJECT_ROOT/src/features/integrations"; then
        log_success "Integration framework exists"
        
        # Check workflow definitions
        increment_total
        if dir_exists "$PROJECT_ROOT/src/features/integrations/workflows"; then
            log_success "Workflow definitions exist"
        else
            log_error "Workflow definitions missing"
        fi
        
        # Check activity functions
        increment_total
        if dir_exists "$PROJECT_ROOT/src/features/integrations/activities"; then
            log_success "Activity functions exist"
        else
            log_error "Activity functions missing"
        fi
        
        # Check durable-flow client
        increment_total
        if file_exists "$PROJECT_ROOT/src/features/integrations/client/durable-flow-client.ts"; then
            log_success "Durable-flow client exists"
        else
            log_error "Durable-flow client missing"
        fi
    else
        log_error "Integration framework missing"
    fi
    
    # Check Docker configuration for durable-flow
    increment_total
    if file_exists "$PROJECT_ROOT/docker-compose.durable-flow.yml"; then
        log_success "Durable-flow Docker configuration exists"
    else
        log_error "Durable-flow Docker configuration missing"
    fi
}

# Validate team features
validate_team_features() {
    log_info "=== Validating Team Features ==="
    
    # Check team service implementation
    increment_total
    if dir_exists "$PROJECT_ROOT/src/features/team"; then
        log_success "Team feature module exists"
        
        # Check team services
        local services=("teamService.js" "teamCollaborationService.js" "teamPermissionService.js")
        for service in "${services[@]}"; do
            increment_total
            if file_exists "$PROJECT_ROOT/src/features/team/services/$service"; then
                log_success "Team service $service exists"
            else
                log_error "Team service $service missing"
            fi
        done
        
        # Check team repositories
        increment_total
        if file_exists "$PROJECT_ROOT/src/features/team/repositories/teamRepository.js"; then
            log_success "Team repository exists"
        else
            log_error "Team repository missing"
        fi
        
        # Check team UI components
        increment_total
        if dir_exists "$PROJECT_ROOT/src/ui/team/components"; then
            COMPONENT_COUNT=$(find "$PROJECT_ROOT/src/ui/team/components" -name "*.js" | wc -l)
            log_success "Team UI components exist ($COMPONENT_COUNT components)"
        else
            log_error "Team UI components missing"
        fi
    else
        log_error "Team feature module missing"
    fi
}

# Run basic smoke tests
run_smoke_tests() {
    log_info "=== Running Smoke Tests ==="
    
    cd "$PROJECT_ROOT"
    
    # Test package imports
    increment_total
    if run_command "node -e \"require('./packages/types/dist/index.js'); console.log('Types package loads successfully')\"" "Types package import test"; then
        :  # Success already logged
    else
        log_error "Types package import failed"
    fi
    
    # Test Electron main process compilation
    increment_total
    if dir_exists "$PROJECT_ROOT/apps/electron-main/dist"; then
        run_command "node -c '$PROJECT_ROOT/apps/electron-main/dist/index.js'" "Electron main process syntax check"
    else
        log_warning "Electron main process not built, skipping syntax check"
    fi
    
    # Test React renderer bundle
    increment_total
    if dir_exists "$PROJECT_ROOT/apps/electron-renderer/dist"; then
        local bundle_size=$(du -sh "$PROJECT_ROOT/apps/electron-renderer/dist" | cut -f1)
        log_success "React renderer bundle size: $bundle_size"
        
        # Check if bundle is reasonable size (less than 10MB)
        local bundle_bytes=$(du -s "$PROJECT_ROOT/apps/electron-renderer/dist" | cut -f1)
        if [ "$bundle_bytes" -lt 10240 ]; then  # 10MB in KB
            log_success "Bundle size is reasonable (<10MB)"
        else
            log_warning "Bundle size is large (>10MB), consider optimization"
        fi
    else
        log_warning "React renderer not built, skipping bundle check"
    fi
}

# Run linting and formatting checks
validate_code_quality() {
    log_info "=== Validating Code Quality ==="
    
    cd "$PROJECT_ROOT"
    
    # Lint check
    increment_total
    if run_command "bun run lint" "ESLint validation"; then
        :  # Success already logged
    else
        log_error "Linting failed - code quality issues detected"
    fi
    
    # Format check
    increment_total
    if command_exists prettier; then
        run_command "bun run format:check" "Code formatting validation"
    else
        log_warning "Prettier not available for format checking"
    fi
    
    # TypeScript strict mode check
    increment_total
    if grep -q '"strict": true' "$PROJECT_ROOT/tsconfig.base.json" 2>/dev/null; then
        log_success "TypeScript strict mode enabled"
    else
        log_warning "TypeScript strict mode not enabled"
    fi
}

# Performance validation
validate_performance() {
    log_info "=== Validating Performance ==="
    
    cd "$PROJECT_ROOT"
    
    # Build time measurement
    increment_total
    log_info "Measuring build performance..."
    BUILD_START=$(date +%s)
    if run_command "bun run build" "Performance build test"; then
        BUILD_END=$(date +%s)
        BUILD_TIME=$((BUILD_END - BUILD_START))
        
        if [ "$BUILD_TIME" -lt 60 ]; then
            log_success "Build time: ${BUILD_TIME}s (target: <60s)"
        elif [ "$BUILD_TIME" -lt 120 ]; then
            log_warning "Build time: ${BUILD_TIME}s (slower than target 60s)"
        else
            log_error "Build time: ${BUILD_TIME}s (much slower than target 60s)"
        fi
    fi
    
    # Bundle analysis
    increment_total
    if dir_exists "$PROJECT_ROOT/apps/electron-renderer/dist"; then
        local js_files=$(find "$PROJECT_ROOT/apps/electron-renderer/dist" -name "*.js" | wc -l)
        local css_files=$(find "$PROJECT_ROOT/apps/electron-renderer/dist" -name "*.css" | wc -l)
        log_success "Bundle analysis: $js_files JS files, $css_files CSS files"
    else
        log_warning "Cannot analyze bundle - renderer not built"
    fi
}

# Generate final report
generate_report() {
    log_info "=== Generating Final Report ==="
    
    echo "" >> "$VALIDATION_LOG"
    echo "=============================================" >> "$VALIDATION_LOG"
    echo "VALIDATION SUMMARY" >> "$VALIDATION_LOG"
    echo "=============================================" >> "$VALIDATION_LOG"
    echo "Total Checks: $TOTAL_CHECKS" >> "$VALIDATION_LOG"
    echo "Successful: $SUCCESS_COUNT" >> "$VALIDATION_LOG"
    echo "Failed: $ERROR_COUNT" >> "$VALIDATION_LOG"
    echo "Success Rate: $(( (SUCCESS_COUNT * 100) / TOTAL_CHECKS ))%" >> "$VALIDATION_LOG"
    echo "Completed: $(date)" >> "$VALIDATION_LOG"
    
    echo ""
    echo "============================================="
    echo "VALIDATION SUMMARY"
    echo "============================================="
    echo -e "Total Checks: ${BLUE}$TOTAL_CHECKS${NC}"
    echo -e "Successful: ${GREEN}$SUCCESS_COUNT${NC}"
    echo -e "Failed: ${RED}$ERROR_COUNT${NC}"
    
    local success_rate=$(( (SUCCESS_COUNT * 100) / TOTAL_CHECKS ))
    if [ "$success_rate" -ge 90 ]; then
        echo -e "Success Rate: ${GREEN}${success_rate}%${NC}"
        echo -e "Status: ${GREEN}✅ MIGRATION VALIDATION PASSED${NC}"
    elif [ "$success_rate" -ge 75 ]; then
        echo -e "Success Rate: ${YELLOW}${success_rate}%${NC}"
        echo -e "Status: ${YELLOW}⚠️  MIGRATION VALIDATION PASSED WITH WARNINGS${NC}"
    else
        echo -e "Success Rate: ${RED}${success_rate}%${NC}"
        echo -e "Status: ${RED}❌ MIGRATION VALIDATION FAILED${NC}"
    fi
    
    echo ""
    echo -e "${BLUE}Full validation log saved to: $VALIDATION_LOG${NC}"
    
    if [ "$ERROR_COUNT" -gt 0 ]; then
        echo ""
        echo -e "${RED}Please review the following failures:${NC}"
        grep "\[ERROR\]" "$VALIDATION_LOG" | sed 's/\[ERROR\]/❌/' || true
    fi
    
    # Return appropriate exit code
    if [ "$success_rate" -ge 75 ]; then
        return 0
    else
        return 1
    fi
}

# Main execution
main() {
    echo -e "${BLUE}🚀 MindStream Glass Migration Validation${NC}"
    echo -e "${BLUE}=========================================${NC}"
    echo ""
    
    validate_prerequisites
    validate_project_structure
    validate_dependencies
    validate_typescript
    validate_build_system
    validate_database
    validate_aws_infrastructure
    validate_react_renderer
    validate_durable_flow
    validate_team_features
    validate_code_quality
    run_smoke_tests
    validate_performance
    
    generate_report
}

# Handle script interruption
trap 'echo -e "\n${RED}Validation interrupted${NC}"; exit 1' INT TERM

# Run main function
main "$@"