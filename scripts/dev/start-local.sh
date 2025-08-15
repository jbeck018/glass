#!/bin/bash

# MindStream Glass - Local Development Startup Script
# Starts all services required for local development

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
LOG_DIR="$PROJECT_ROOT/logs"
PID_DIR="$PROJECT_ROOT/.pids"

# Service ports
SUPABASE_PORT=54321
WEB_DASHBOARD_PORT=3000
ELECTRON_PORT=3001
TRAILBASE_PORT=8090

# Create directories
mkdir -p "$LOG_DIR" "$PID_DIR"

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

# Function to check if port is in use
check_port() {
    local port=$1
    if lsof -Pi :$port -sTCP:LISTEN -t >/dev/null 2>&1; then
        return 0
    else
        return 1
    fi
}

# Function to wait for service to be ready
wait_for_service() {
    local url=$1
    local service_name=$2
    local max_attempts=30
    local attempt=1

    log "Waiting for $service_name to be ready..."
    
    while [ $attempt -le $max_attempts ]; do
        if curl -s "$url" >/dev/null 2>&1; then
            success "$service_name is ready!"
            return 0
        fi
        
        if [ $attempt -eq $max_attempts ]; then
            error "$service_name failed to start after $max_attempts attempts"
            return 1
        fi
        
        sleep 2
        ((attempt++))
    done
}

# Function to start Supabase
start_supabase() {
    log "Starting Supabase..."
    
    if ! command -v supabase &> /dev/null; then
        error "Supabase CLI not found. Please install it first:"
        error "npm install -g supabase"
        return 1
    fi
    
    cd "$PROJECT_ROOT"
    
    # Check if Supabase is already running
    if check_port $SUPABASE_PORT; then
        warn "Supabase is already running on port $SUPABASE_PORT"
        return 0
    fi
    
    # Start Supabase
    supabase start > "$LOG_DIR/supabase.log" 2>&1 &
    echo $! > "$PID_DIR/supabase.pid"
    
    # Wait for Supabase to be ready
    wait_for_service "http://localhost:$SUPABASE_PORT" "Supabase"
}

# Function to start TrailBase (if configured)
start_trailbase() {
    if [ ! -f "$PROJECT_ROOT/trailbase.json" ]; then
        log "TrailBase not configured, skipping..."
        return 0
    fi
    
    log "Starting TrailBase..."
    
    if ! command -v trailbase &> /dev/null; then
        warn "TrailBase CLI not found, skipping..."
        return 0
    fi
    
    if check_port $TRAILBASE_PORT; then
        warn "TrailBase is already running on port $TRAILBASE_PORT"
        return 0
    fi
    
    cd "$PROJECT_ROOT"
    trailbase serve > "$LOG_DIR/trailbase.log" 2>&1 &
    echo $! > "$PID_DIR/trailbase.pid"
    
    wait_for_service "http://localhost:$TRAILBASE_PORT" "TrailBase"
}

# Function to start web dashboard
start_web_dashboard() {
    log "Starting Web Dashboard..."
    
    cd "$PROJECT_ROOT"
    
    # Check if we're using Bun or npm
    if [ -f "bun.lockb" ] && command -v bun &> /dev/null; then
        PACKAGE_MANAGER="bun"
    else
        PACKAGE_MANAGER="npm"
    fi
    
    if check_port $WEB_DASHBOARD_PORT; then
        warn "Web Dashboard is already running on port $WEB_DASHBOARD_PORT"
        return 0
    fi
    
    # Install dependencies if needed
    if [ ! -d "apps/web-dashboard/node_modules" ]; then
        log "Installing web dashboard dependencies..."
        cd "$PROJECT_ROOT/apps/web-dashboard"
        $PACKAGE_MANAGER install
        cd "$PROJECT_ROOT"
    fi
    
    # Start web dashboard
    cd "$PROJECT_ROOT/apps/web-dashboard"
    $PACKAGE_MANAGER run dev > "$LOG_DIR/web-dashboard.log" 2>&1 &
    echo $! > "$PID_DIR/web-dashboard.pid"
    cd "$PROJECT_ROOT"
    
    wait_for_service "http://localhost:$WEB_DASHBOARD_PORT" "Web Dashboard"
}

# Function to start Electron in watch mode
start_electron_dev() {
    log "Starting Electron in development mode..."
    
    cd "$PROJECT_ROOT"
    
    # Check if we're using Bun or npm
    if [ -f "bun.lockb" ] && command -v bun &> /dev/null; then
        PACKAGE_MANAGER="bun"
    else
        PACKAGE_MANAGER="npm"
    fi
    
    # Install dependencies if needed
    if [ ! -d "node_modules" ]; then
        log "Installing dependencies..."
        $PACKAGE_MANAGER install
    fi
    
    # Build packages first
    log "Building packages..."
    $PACKAGE_MANAGER run build:packages
    
    # Start Electron renderer in watch mode
    log "Starting Electron renderer in watch mode..."
    cd "$PROJECT_ROOT/apps/electron-renderer"
    $PACKAGE_MANAGER run dev > "$LOG_DIR/electron-renderer.log" 2>&1 &
    echo $! > "$PID_DIR/electron-renderer.pid"
    
    # Start Electron main process
    log "Starting Electron main process..."
    cd "$PROJECT_ROOT/apps/electron-main"
    $PACKAGE_MANAGER run dev > "$LOG_DIR/electron-main.log" 2>&1 &
    echo $! > "$PID_DIR/electron-main.pid"
    
    cd "$PROJECT_ROOT"
}

# Function to show service status
show_status() {
    echo ""
    success "Local development environment is ready!"
    echo ""
    echo -e "${BLUE}Services:${NC}"
    
    if check_port $SUPABASE_PORT; then
        echo -e "  ${GREEN}✓${NC} Supabase: http://localhost:$SUPABASE_PORT"
        echo -e "  ${GREEN}✓${NC} Supabase Studio: http://localhost:$SUPABASE_PORT"
    fi
    
    if check_port $TRAILBASE_PORT; then
        echo -e "  ${GREEN}✓${NC} TrailBase: http://localhost:$TRAILBASE_PORT"
    fi
    
    if check_port $WEB_DASHBOARD_PORT; then
        echo -e "  ${GREEN}✓${NC} Web Dashboard: http://localhost:$WEB_DASHBOARD_PORT"
    fi
    
    echo -e "  ${GREEN}✓${NC} Electron App: Running in development mode"
    echo ""
    echo -e "${BLUE}Logs:${NC}"
    echo -e "  View logs: tail -f $LOG_DIR/*.log"
    echo ""
    echo -e "${BLUE}Stop services:${NC}"
    echo -e "  Run: ./scripts/dev/stop-local.sh"
    echo ""
}

# Function to cleanup on exit
cleanup() {
    log "Cleaning up..."
    
    # Kill background processes
    if [ -f "$PID_DIR/supabase.pid" ]; then
        kill $(cat "$PID_DIR/supabase.pid") 2>/dev/null || true
        rm -f "$PID_DIR/supabase.pid"
    fi
    
    if [ -f "$PID_DIR/trailbase.pid" ]; then
        kill $(cat "$PID_DIR/trailbase.pid") 2>/dev/null || true
        rm -f "$PID_DIR/trailbase.pid"
    fi
    
    if [ -f "$PID_DIR/web-dashboard.pid" ]; then
        kill $(cat "$PID_DIR/web-dashboard.pid") 2>/dev/null || true
        rm -f "$PID_DIR/web-dashboard.pid"
    fi
    
    if [ -f "$PID_DIR/electron-renderer.pid" ]; then
        kill $(cat "$PID_DIR/electron-renderer.pid") 2>/dev/null || true
        rm -f "$PID_DIR/electron-renderer.pid"
    fi
    
    if [ -f "$PID_DIR/electron-main.pid" ]; then
        kill $(cat "$PID_DIR/electron-main.pid") 2>/dev/null || true
        rm -f "$PID_DIR/electron-main.pid"
    fi
}

# Set up signal handlers
trap cleanup EXIT INT TERM

# Main execution
main() {
    log "Starting MindStream Glass local development environment..."
    
    # Check prerequisites
    if ! command -v node &> /dev/null; then
        error "Node.js is required but not installed"
        exit 1
    fi
    
    if ! command -v docker &> /dev/null; then
        error "Docker is required but not installed"
        exit 1
    fi
    
    # Start services
    start_supabase || exit 1
    start_trailbase || true  # Optional service
    start_web_dashboard || exit 1
    start_electron_dev || exit 1
    
    # Show status
    show_status
    
    # Keep script running
    log "Press Ctrl+C to stop all services"
    wait
}

# Run main function
main "$@"