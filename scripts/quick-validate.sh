#!/bin/bash

# Quick Migration Validation Script
# Runs essential checks to verify the migration is working

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"

echo -e "${BLUE}🔍 Quick Migration Validation${NC}"
echo -e "${BLUE}==============================${NC}"
echo ""

cd "$PROJECT_ROOT"

# Quick checks
checks_passed=0
checks_total=0

run_check() {
    local name="$1"
    local command="$2"
    
    ((checks_total++))
    echo -n "Checking $name... "
    
    if eval "$command" >/dev/null 2>&1; then
        echo -e "${GREEN}✓${NC}"
        ((checks_passed++))
    else
        echo -e "${RED}✗${NC}"
    fi
}

# Essential checks
run_check "Node.js version" "node --version | grep -E 'v[2-9][0-9]|v1[8-9]'"
run_check "Bun installation" "bun --version"
run_check "TypeScript config" "test -f tsconfig.json"
run_check "Monorepo structure" "test -d packages && test -d apps"
run_check "Dependencies" "test -d node_modules"
run_check "Package builds" "test -d packages/types/dist || bun run build:types >/dev/null 2>&1"
run_check "TypeScript compilation" "bun run type-check >/dev/null 2>&1"
run_check "Supabase config" "test -f supabase/config.toml"
run_check "AWS infrastructure" "test -f infrastructure/terraform/main.tf"
run_check "React renderer" "test -f apps/electron-renderer/src/App.tsx"

echo ""
echo -e "Results: ${GREEN}$checks_passed${NC}/${BLUE}$checks_total${NC} checks passed"

if [ "$checks_passed" -eq "$checks_total" ]; then
    echo -e "${GREEN}✅ All essential checks passed!${NC}"
    echo -e "Run ${BLUE}./scripts/validate-migration.sh${NC} for comprehensive validation"
    exit 0
elif [ "$checks_passed" -ge $((checks_total * 3 / 4)) ]; then
    echo -e "${YELLOW}⚠️  Most checks passed, minor issues detected${NC}"
    echo -e "Run ${BLUE}./scripts/validate-migration.sh${NC} for detailed analysis"
    exit 1
else
    echo -e "${RED}❌ Multiple issues detected${NC}"
    echo -e "Run ${BLUE}./scripts/validate-migration.sh${NC} for detailed analysis"
    exit 2
fi