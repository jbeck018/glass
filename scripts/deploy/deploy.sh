#!/bin/bash
# deploy.sh - Main deployment script for Fly.io

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
APP_NAME="mindstream-trailbase"
PRIMARY_REGION="ord"
DEPLOY_REGIONS=("ord" "sea" "lax" "ewr")

echo -e "${GREEN}🚀 MindStream Glass Deployment Script${NC}"
echo "======================================"

# Check prerequisites
check_prerequisites() {
    echo -e "${YELLOW}Checking prerequisites...${NC}"
    
    # Check for Fly CLI
    if ! command -v fly &> /dev/null; then
        echo -e "${RED}❌ Fly CLI not found. Please install it first:${NC}"
        echo "  curl -L https://fly.io/install.sh | sh"
        exit 1
    fi
    
    # Check for authenticated Fly account
    if ! fly auth whoami &> /dev/null; then
        echo -e "${RED}❌ Not authenticated with Fly.io${NC}"
        echo "  Run: fly auth login"
        exit 1
    fi
    
    echo -e "${GREEN}✅ Prerequisites satisfied${NC}"
}

# Initialize Fly app
init_app() {
    echo -e "${YELLOW}Initializing Fly application...${NC}"
    
    if fly apps list | grep -q "$APP_NAME"; then
        echo "  App $APP_NAME already exists"
    else
        fly apps create "$APP_NAME" --org personal
        echo -e "${GREEN}✅ Created app: $APP_NAME${NC}"
    fi
}

# Create volumes for data persistence
create_volumes() {
    echo -e "${YELLOW}Creating persistent volumes...${NC}"
    
    for region in "${DEPLOY_REGIONS[@]}"; do
        if fly volumes list --app "$APP_NAME" --region "$region" | grep -q "data"; then
            echo "  Volume 'data' already exists in $region"
        else
            fly volumes create data --app "$APP_NAME" --region "$region" --size 10 --yes
            echo -e "${GREEN}✅ Created volume in $region${NC}"
        fi
    done
}

# Set secrets
set_secrets() {
    echo -e "${YELLOW}Setting application secrets...${NC}"
    
    # Generate secure random values
    TRAILBASE_API_KEY=$(openssl rand -hex 32)
    JWT_SECRET=$(openssl rand -hex 64)
    ENCRYPTION_KEY=$(openssl rand -hex 32)
    ADMIN_PASSWORD=$(openssl rand -base64 32)
    
    # Set secrets in Fly
    fly secrets set \
        TRAILBASE_API_KEY="$TRAILBASE_API_KEY" \
        JWT_SECRET="$JWT_SECRET" \
        ENCRYPTION_KEY="$ENCRYPTION_KEY" \
        TRAILBASE_ADMIN_PASSWORD="$ADMIN_PASSWORD" \
        --app "$APP_NAME"
    
    echo -e "${GREEN}✅ Secrets configured${NC}"
    echo ""
    echo "⚠️  Save these credentials securely:"
    echo "  Admin Password: $ADMIN_PASSWORD"
    echo "  API Key: $TRAILBASE_API_KEY"
}

# Deploy application
deploy_app() {
    echo -e "${YELLOW}Deploying application...${NC}"
    
    # Build and deploy
    fly deploy \
        --app "$APP_NAME" \
        --config fly.toml \
        --dockerfile Dockerfile.trailbase \
        --strategy canary
    
    echo -e "${GREEN}✅ Application deployed${NC}"
}

# Configure scaling
configure_scaling() {
    echo -e "${YELLOW}Configuring auto-scaling...${NC}"
    
    fly autoscale set \
        --app "$APP_NAME" \
        --min 2 \
        --max 10
    
    echo -e "${GREEN}✅ Auto-scaling configured${NC}"
}

# Setup custom domain (optional)
setup_domain() {
    echo -e "${YELLOW}Custom domain setup (optional)${NC}"
    read -p "Do you want to configure a custom domain? (y/n): " -n 1 -r
    echo
    
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        read -p "Enter your domain (e.g., app.mindstream.ai): " domain
        
        fly certs add "$domain" --app "$APP_NAME"
        
        echo -e "${GREEN}✅ Domain configured: $domain${NC}"
        echo "Add these DNS records to your domain:"
        fly certs show "$domain" --app "$APP_NAME"
    fi
}

# Show deployment status
show_status() {
    echo -e "${YELLOW}Deployment Status:${NC}"
    
    fly status --app "$APP_NAME"
    
    echo ""
    echo -e "${GREEN}🎉 Deployment Complete!${NC}"
    echo ""
    echo "Access your application at:"
    echo "  https://${APP_NAME}.fly.dev"
    echo ""
    echo "Admin panel:"
    echo "  https://${APP_NAME}.fly.dev/_/admin/"
    echo ""
    echo "Useful commands:"
    echo "  View logs:        fly logs --app $APP_NAME"
    echo "  SSH to instance:  fly ssh console --app $APP_NAME"
    echo "  Scale instances:  fly scale count 3 --app $APP_NAME"
    echo "  View metrics:     fly dashboard metrics --app $APP_NAME"
}

# Main deployment flow
main() {
    check_prerequisites
    init_app
    create_volumes
    set_secrets
    deploy_app
    configure_scaling
    setup_domain
    show_status
}

# Run main function
main "$@"