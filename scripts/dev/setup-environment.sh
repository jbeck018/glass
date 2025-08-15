#!/bin/bash

# MindStream Glass - Environment Setup Script
# Sets up the complete development environment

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

# Function to get OS type
get_os() {
    case "$(uname -s)" in
        Darwin*) echo "macos";;
        Linux*) echo "linux";;
        CYGWIN*|MINGW32*|MSYS*|MINGW*) echo "windows";;
        *) echo "unknown";;
    esac
}

# Function to check Node.js version
check_node_version() {
    if ! command_exists node; then
        return 1
    fi
    
    local node_version
    node_version=$(node --version | sed 's/v//')
    local major_version
    major_version=$(echo "$node_version" | cut -d. -f1)
    
    if [ "$major_version" -ge 20 ]; then
        return 0
    else
        return 1
    fi
}

# Function to install Node.js
install_nodejs() {
    local os
    os=$(get_os)
    
    log "Installing Node.js 20.x..."
    
    case "$os" in
        "macos")
            if command_exists brew; then
                brew install node@20
                brew link node@20 --force --overwrite
            else
                error "Homebrew not found. Please install Node.js 20.x manually from https://nodejs.org/"
                return 1
            fi
            ;;
        "linux")
            # Use NodeSource repository
            curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
            sudo apt-get install -y nodejs
            ;;
        "windows")
            error "Please install Node.js 20.x manually from https://nodejs.org/"
            return 1
            ;;
        *)
            error "Unsupported operating system. Please install Node.js 20.x manually."
            return 1
            ;;
    esac
}

# Function to install Bun
install_bun() {
    if command_exists bun; then
        success "Bun is already installed"
        return 0
    fi
    
    log "Installing Bun..."
    curl -fsSL https://bun.sh/install | bash
    
    # Source the shell profile to get bun in PATH
    if [ -f "$HOME/.bashrc" ]; then
        source "$HOME/.bashrc"
    elif [ -f "$HOME/.zshrc" ]; then
        source "$HOME/.zshrc"
    fi
    
    if command_exists bun; then
        success "Bun installed successfully"
    else
        warn "Bun installed but not in PATH. Please restart your shell or run: source ~/.bashrc"
    fi
}

# Function to install Docker
install_docker() {
    local os
    os=$(get_os)
    
    if command_exists docker; then
        success "Docker is already installed"
        return 0
    fi
    
    log "Installing Docker..."
    
    case "$os" in
        "macos")
            if command_exists brew; then
                brew install --cask docker
                success "Docker installed. Please start Docker Desktop manually."
            else
                error "Homebrew not found. Please install Docker Desktop manually from https://docker.com/"
                return 1
            fi
            ;;
        "linux")
            # Install Docker Engine
            sudo apt-get update
            sudo apt-get install -y ca-certificates curl gnupg
            sudo install -m 0755 -d /etc/apt/keyrings
            curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
            sudo chmod a+r /etc/apt/keyrings/docker.gpg
            
            echo \
                "deb [arch="$(dpkg --print-architecture)" signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
                "$(. /etc/os-release && echo "$VERSION_CODENAME")" stable" | \
                sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
            
            sudo apt-get update
            sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
            
            # Add user to docker group
            sudo usermod -aG docker $USER
            success "Docker installed. Please log out and back in for group changes to take effect."
            ;;
        "windows")
            error "Please install Docker Desktop manually from https://docker.com/"
            return 1
            ;;
        *)
            error "Unsupported operating system. Please install Docker manually."
            return 1
            ;;
    esac
}

# Function to install Supabase CLI
install_supabase_cli() {
    if command_exists supabase; then
        success "Supabase CLI is already installed"
        return 0
    fi
    
    log "Installing Supabase CLI..."
    
    if command_exists bun; then
        bun install -g supabase
    elif command_exists npm; then
        npm install -g supabase
    else
        error "Neither Bun nor npm found. Cannot install Supabase CLI."
        return 1
    fi
}

# Function to install development dependencies
install_dev_dependencies() {
    log "Installing development dependencies..."
    
    cd "$PROJECT_ROOT"
    
    # Check if we should use Bun or npm
    if [ -f "bun.lockb" ] && command_exists bun; then
        PACKAGE_MANAGER="bun"
        log "Using Bun package manager"
    else
        PACKAGE_MANAGER="npm"
        log "Using npm package manager"
    fi
    
    # Install root dependencies
    log "Installing root dependencies..."
    $PACKAGE_MANAGER install
    
    # Install package dependencies
    log "Installing package dependencies..."
    if [ -d "packages" ]; then
        for package in packages/*/; do
            if [ -f "$package/package.json" ]; then
                log "Installing dependencies for $(basename "$package")"
                cd "$package"
                $PACKAGE_MANAGER install
                cd "$PROJECT_ROOT"
            fi
        done
    fi
    
    # Install app dependencies
    log "Installing app dependencies..."
    if [ -d "apps" ]; then
        for app in apps/*/; do
            if [ -f "$app/package.json" ]; then
                log "Installing dependencies for $(basename "$app")"
                cd "$app"
                $PACKAGE_MANAGER install
                cd "$PROJECT_ROOT"
            fi
        done
    fi
    
    # Install legacy web dashboard dependencies if it exists
    if [ -f "mindstream_web/package.json" ]; then
        log "Installing legacy web dashboard dependencies..."
        cd "mindstream_web"
        $PACKAGE_MANAGER install
        cd "$PROJECT_ROOT"
    fi
}

# Function to setup environment files
setup_environment_files() {
    log "Setting up environment files..."
    
    cd "$PROJECT_ROOT"
    
    # Create .env.local if it doesn't exist
    if [ ! -f ".env.local" ]; then
        log "Creating .env.local file..."
        cat > .env.local << 'EOF'
# MindStream Glass - Local Development Environment
NODE_ENV=development

# Database Configuration
# Supabase (Primary)
SUPABASE_URL=http://localhost:54321
SUPABASE_ANON_KEY=your-anon-key-here
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here

# TrailBase (Optional - for advanced features)
TRAILBASE_URL=http://localhost:8090
TRAILBASE_API_KEY=your-trailbase-api-key-here

# Legacy Firebase (Migration only)
FIREBASE_PROJECT_ID=your-firebase-project-id
FIREBASE_API_KEY=your-firebase-api-key
FIREBASE_AUTH_DOMAIN=your-firebase-auth-domain
FIREBASE_DATABASE_URL=your-firebase-database-url
FIREBASE_STORAGE_BUCKET=your-firebase-storage-bucket

# AI Provider Configuration
OPENAI_API_KEY=your-openai-api-key-here
ANTHROPIC_API_KEY=your-anthropic-api-key-here
GOOGLE_GEMINI_API_KEY=your-google-api-key-here
DEEPGRAM_API_KEY=your-deepgram-api-key-here

# Local AI Services
OLLAMA_HOST=http://localhost:11434
WHISPER_MODEL_PATH=./models/whisper

# Development Settings
LOG_LEVEL=debug
ENABLE_ENCRYPTION=true
ENABLE_TELEMETRY=false

# Web Dashboard
NEXT_PUBLIC_API_URL=http://localhost:3001
NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key-here

# Electron Settings
ELECTRON_IS_DEV=true
ENABLE_DEVTOOLS=true
EOF
        success "Created .env.local file. Please update with your actual API keys."
    else
        success ".env.local file already exists"
    fi
    
    # Create Supabase config if it doesn't exist
    if [ ! -f "supabase/config.toml" ]; then
        log "Initializing Supabase configuration..."
        supabase init
    fi
    
    # Create Docker environment file
    if [ ! -f ".env.docker" ]; then
        log "Creating .env.docker file..."
        cat > .env.docker << 'EOF'
# Docker Compose Environment Variables
COMPOSE_PROJECT_NAME=mindstream-glass
POSTGRES_DB=mindstream_glass_db
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_PORT=5432
REDIS_PORT=6379
SUPABASE_PORT=54321
WEB_DASHBOARD_PORT=3000
TRAILBASE_PORT=8090
EOF
        success "Created .env.docker file"
    fi
}

# Function to build packages
build_packages() {
    log "Building packages..."
    
    cd "$PROJECT_ROOT"
    
    # Check if we should use Bun or npm
    if [ -f "bun.lockb" ] && command_exists bun; then
        PACKAGE_MANAGER="bun"
    else
        PACKAGE_MANAGER="npm"
    fi
    
    # Build TypeScript packages
    if [ -f "bun.json" ] || [ -f "package.json" ]; then
        $PACKAGE_MANAGER run build:packages || {
            warn "Package build failed, trying individual builds..."
            
            # Build packages individually
            if [ -d "packages" ]; then
                for package in packages/*/; do
                    if [ -f "$package/package.json" ]; then
                        log "Building $(basename "$package")"
                        cd "$package"
                        $PACKAGE_MANAGER run build || warn "Failed to build $(basename "$package")"
                        cd "$PROJECT_ROOT"
                    fi
                done
            fi
        }
    fi
    
    # Build legacy renderer if needed
    if [ -f "build.js" ]; then
        log "Building legacy Electron renderer..."
        node build.js || warn "Failed to build legacy renderer"
    fi
}

# Function to setup Git hooks
setup_git_hooks() {
    log "Setting up Git hooks..."
    
    cd "$PROJECT_ROOT"
    
    if [ ! -d ".git" ]; then
        warn "Not a Git repository, skipping Git hooks setup"
        return 0
    fi
    
    # Create pre-commit hook
    cat > .git/hooks/pre-commit << 'EOF'
#!/bin/bash

# MindStream Glass Pre-commit Hook
set -e

echo "Running pre-commit checks..."

# Run linting
echo "Running ESLint..."
if command -v bun &> /dev/null && [ -f "bun.lockb" ]; then
    bun run lint
elif command -v npm &> /dev/null; then
    npm run lint
else
    echo "No package manager found, skipping lint"
fi

# Run type checking
echo "Running TypeScript type check..."
if command -v bun &> /dev/null && [ -f "bun.lockb" ]; then
    bun run type-check
elif command -v npm &> /dev/null; then
    npm run type-check
else
    echo "No package manager found, skipping type check"
fi

echo "Pre-commit checks passed!"
EOF
    
    chmod +x .git/hooks/pre-commit
    success "Git pre-commit hook installed"
}

# Function to check Docker daemon
check_docker_daemon() {
    if ! command_exists docker; then
        return 1
    fi
    
    if docker info >/dev/null 2>&1; then
        return 0
    else
        return 1
    fi
}

# Function to validate setup
validate_setup() {
    log "Validating setup..."
    
    local errors=0
    
    # Check Node.js
    if check_node_version; then
        success "Node.js $(node --version) is installed"
    else
        error "Node.js 20.x is required"
        ((errors++))
    fi
    
    # Check package manager
    if command_exists bun; then
        success "Bun $(bun --version) is installed"
    elif command_exists npm; then
        success "npm $(npm --version) is installed"
    else
        error "No package manager found (npm or bun required)"
        ((errors++))
    fi
    
    # Check Docker
    if check_docker_daemon; then
        success "Docker is running"
    else
        error "Docker is not running or not installed"
        ((errors++))
    fi
    
    # Check Supabase CLI
    if command_exists supabase; then
        success "Supabase CLI is installed"
    else
        error "Supabase CLI is not installed"
        ((errors++))
    fi
    
    # Check environment files
    if [ -f "$PROJECT_ROOT/.env.local" ]; then
        success "Environment file (.env.local) exists"
    else
        error "Environment file (.env.local) not found"
        ((errors++))
    fi
    
    return $errors
}

# Main setup function
main() {
    log "Setting up MindStream Glass development environment..."
    
    cd "$PROJECT_ROOT"
    
    # Check prerequisites
    log "Checking prerequisites..."
    
    # Install Node.js if needed
    if ! check_node_version; then
        install_nodejs || {
            error "Failed to install Node.js"
            exit 1
        }
    fi
    
    # Install Bun (optional but recommended)
    install_bun || warn "Failed to install Bun, falling back to npm"
    
    # Install Docker
    install_docker || {
        error "Failed to install Docker"
        exit 1
    }
    
    # Install Supabase CLI
    install_supabase_cli || {
        error "Failed to install Supabase CLI"
        exit 1
    }
    
    # Setup environment files
    setup_environment_files
    
    # Install dependencies
    install_dev_dependencies || {
        error "Failed to install dependencies"
        exit 1
    }
    
    # Build packages
    build_packages
    
    # Setup Git hooks
    setup_git_hooks
    
    # Validate setup
    if validate_setup; then
        success "Environment setup completed successfully!"
        echo ""
        echo -e "${BLUE}Next steps:${NC}"
        echo "1. Update .env.local with your API keys"
        echo "2. Start the development environment: ./scripts/dev/start-local.sh"
        echo "3. Access the web dashboard: http://localhost:3000"
        echo ""
    else
        error "Setup completed with errors. Please check the output above."
        exit 1
    fi
}

# Run main function
main "$@"