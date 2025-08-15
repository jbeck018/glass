#!/bin/bash
# quick-deploy.sh - Quick deployment script for Fly.io

set -e

echo "🚀 Quick Deploy to Fly.io"
echo "========================"

# Check if fly CLI is installed
if ! command -v fly &> /dev/null; then
    echo "Installing Fly CLI..."
    curl -L https://fly.io/install.sh | sh
    export PATH="$HOME/.fly/bin:$PATH"
fi

# Authenticate if needed
if ! fly auth whoami &> /dev/null; then
    echo "Please authenticate with Fly.io:"
    fly auth login
fi

# Run the main deployment
echo "Starting deployment..."
chmod +x scripts/deploy/deploy.sh
./scripts/deploy/deploy.sh

echo "✅ Deployment complete!"