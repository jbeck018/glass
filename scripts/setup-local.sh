#!/bin/bash

# Glass Local Setup Script - TrailBase Migration
# This script sets up Glass with TrailBase for local development

set -e  # Exit on any error

echo "🚀 Glass TrailBase Local Setup"
echo "==============================="

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Function to print colored output
print_status() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

# Check prerequisites
echo "🔍 Checking prerequisites..."

# Check Node.js version
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    print_status "Node.js found: $NODE_VERSION"
    
    # Check if it's version 20.x.x
    if [[ $NODE_VERSION != v20* ]]; then
        print_warning "Node.js version should be 20.x.x for best compatibility"
    fi
else
    print_error "Node.js not found. Please install Node.js 20.x.x"
    exit 1
fi

# Check Python
if command -v python3 &> /dev/null || command -v python &> /dev/null; then
    print_status "Python found"
else
    print_error "Python not found. Please install Python"
    exit 1
fi

# Step 1: Install TrailBase
echo
echo "📦 Installing TrailBase..."

if command -v trailbase &> /dev/null; then
    print_status "TrailBase already installed"
else
    echo "Downloading TrailBase binary..."
    
    # Detect OS
    OS=$(uname -s)
    case $OS in
        Darwin)
            TRAILBASE_URL="https://github.com/trailbaseio/trailbase/releases/latest/download/trailbase-macos"
            ;;
        Linux)
            TRAILBASE_URL="https://github.com/trailbaseio/trailbase/releases/latest/download/trailbase-linux"
            ;;
        *)
            print_error "Unsupported OS: $OS"
            echo "Please download TrailBase manually from: https://github.com/trailbaseio/trailbase/releases"
            exit 1
            ;;
    esac
    
    # Download TrailBase
    curl -L $TRAILBASE_URL -o trailbase
    chmod +x trailbase
    
    # Try to move to /usr/local/bin, fallback to local
    if sudo mv trailbase /usr/local/bin/ 2>/dev/null; then
        print_status "TrailBase installed to /usr/local/bin/"
    else
        print_warning "Could not install to /usr/local/bin, keeping local copy"
        print_warning "You'll need to use ./trailbase instead of trailbase"
    fi
fi

# Step 2: Create directories and configuration
echo
echo "📁 Setting up directories..."

mkdir -p trailbase_data
mkdir -p logs
print_status "Created trailbase_data and logs directories"

# Step 3: Set up environment variables
echo
echo "🔧 Setting up environment..."

if [ ! -f .env.local ]; then
    cat > .env.local << 'EOF'
# TrailBase Configuration
TRAILBASE_URL=http://localhost:8080
TRAILBASE_DATABASE_PATH=./trailbase_data/glass.db
TRAILBASE_JWT_SECRET=dev-jwt-secret-change-in-production-12345

# Glass App Configuration  
NODE_ENV=development
USE_TRAILBASE=true
USE_FIREBASE=false

# API Keys (add your own)
# OPENAI_API_KEY=your-openai-key
# ANTHROPIC_API_KEY=your-anthropic-key
# GEMINI_API_KEY=your-gemini-key

# Optional: Custom AI Provider
# CUSTOM_AI_PROVIDER_URL=http://localhost:8000
# CUSTOM_AI_PROVIDER_MODEL=llama-3.1-8b
EOF
    print_status "Created .env.local file"
else
    print_warning ".env.local already exists, skipping"
fi

# Step 4: Install dependencies
echo
echo "📦 Installing dependencies..."

npm install
print_status "Node.js dependencies installed"

# Step 5: Start TrailBase server
echo
echo "🚀 Starting TrailBase server..."

# Check if TrailBase is already running
if curl -s http://localhost:8080/health &> /dev/null; then
    print_warning "TrailBase server already running on port 8080"
else
    echo "Starting TrailBase in background..."
    
    # Determine TrailBase command
    TRAILBASE_CMD="trailbase"
    if [ ! -f "/usr/local/bin/trailbase" ] && [ -f "./trailbase" ]; then
        TRAILBASE_CMD="./trailbase"
    fi
    
    # Start TrailBase server
    $TRAILBASE_CMD serve --config trailbase.json > logs/trailbase.log 2>&1 &
    TRAILBASE_PID=$!
    
    # Wait for server to start
    echo "Waiting for TrailBase server to start..."
    for i in {1..30}; do
        if curl -s http://localhost:8080/health &> /dev/null; then
            print_status "TrailBase server started successfully (PID: $TRAILBASE_PID)"
            break
        fi
        sleep 1
        if [ $i -eq 30 ]; then
            print_error "TrailBase server failed to start. Check logs/trailbase.log"
            exit 1
        fi
    done
fi

# Step 6: Build Glass application
echo
echo "🔨 Building Glass application..."

npm run build:all
print_status "Glass application built successfully"

# Step 7: Test setup
echo
echo "🧪 Testing setup..."

# Test TrailBase connection
if curl -s http://localhost:8080/health | grep -q "ok\|healthy"; then
    print_status "TrailBase health check passed"
else
    print_error "TrailBase health check failed"
    exit 1
fi

# Step 8: Final instructions
echo
echo "🎉 Setup Complete!"
echo "=================="
echo
echo "TrailBase server is running at: http://localhost:8080"
echo "Database location: ./trailbase_data/glass.db"
echo "Logs location: ./logs/trailbase.log"
echo
echo "To start Glass:"
echo "  npm start"
echo
echo "To view TrailBase logs:"
echo "  tail -f logs/trailbase.log"
echo
echo "To stop TrailBase server:"
echo "  pkill trailbase"
echo
echo "Environment variables are set in .env.local"
echo "Add your API keys to enable AI providers."
echo
print_status "Glass is ready for development! 🚀"

# Optional: Start Glass automatically
read -p "Would you like to start Glass now? (y/N): " -r
if [[ $REPLY =~ ^[Yy]$ ]]; then
    echo
    echo "🚀 Starting Glass..."
    npm start
fi