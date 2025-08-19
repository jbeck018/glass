# Supabase Testing Setup Guide

This guide will help you set up Supabase for testing in the MindStream Glass project. The test environment supports both local and remote Supabase instances with automatic fallbacks to mocks.

## Quick Start

### Option 1: Local Supabase (Recommended)

1. **Install Supabase CLI**:
   ```bash
   npm install -g supabase
   ```

2. **Start local Supabase**:
   ```bash
   supabase start
   ```

3. **Set environment variable**:
   ```bash
   echo "SUPABASE_USE_LOCAL=true" >> .env.test
   ```

4. **Run tests**:
   ```bash
   npm test
   ```

### Option 2: Use Mocks Only

1. **Set environment variable**:
   ```bash
   echo "USE_DATABASE_MOCKS=true" >> .env.test
   ```

2. **Run tests**:
   ```bash
   npm test
   ```

## Detailed Setup Options

### Local Supabase Development

Local Supabase is the recommended approach for development testing as it provides:
- Full Supabase feature set
- No external dependencies
- Consistent test environment
- Easy reset and cleanup

**Setup Steps:**

1. **Install Dependencies**:
   ```bash
   # Install Supabase CLI globally
   npm install -g supabase
   
   # Verify installation
   supabase --version
   ```

2. **Initialize Supabase (if not already done)**:
   ```bash
   # In your project root
   supabase init
   ```

3. **Start Supabase Services**:
   ```bash
   supabase start
   ```
   
   This will start:
   - PostgreSQL database
   - Auth service
   - Real-time service
   - Storage service
   - Edge functions

4. **Configure Test Environment**:
   ```bash
   cp .env.test.template .env.test
   ```
   
   Edit `.env.test`:
   ```env
   SUPABASE_USE_LOCAL=true
   SUPABASE_LOCAL_URL=http://localhost:54321
   SUPABASE_LOCAL_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0
   ```

5. **Verify Setup**:
   ```bash
   npm run test:real-world:supabase
   ```

### Remote Supabase Project

If you prefer to use a remote Supabase project:

1. **Create Supabase Project**:
   - Go to [supabase.com](https://supabase.com)
   - Create a new project
   - Wait for setup to complete

2. **Get Project Credentials**:
   - Go to Project Settings → API
   - Copy the URL and anon key
   - Copy the service role key (for admin operations)

3. **Configure Environment**:
   ```env
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_ANON_KEY=your-anon-key-here
   SUPABASE_SERVICE_ROLE_KEY=your-service-role-key-here
   ```

4. **Set Up Database Schema** (if needed):
   ```bash
   # Apply migrations to remote project
   supabase db push
   ```

### Mock-Only Testing

For CI/CD or when Supabase is not available:

```env
USE_DATABASE_MOCKS=true
USE_AUTH_MOCKS=true
SKIP_SUPABASE_TESTS=true
```

## Environment Variables Reference

### Core Supabase Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `SUPABASE_USE_LOCAL` | Use local Supabase instance | `false` |
| `SUPABASE_URL` | Remote Supabase project URL | - |
| `SUPABASE_ANON_KEY` | Supabase anonymous key | - |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service role key | - |

### Test Behavior

| Variable | Description | Default |
|----------|-------------|---------|
| `SKIP_SUPABASE_TESTS` | Skip all Supabase tests | `false` |
| `REQUIRE_SUPABASE_TESTS` | Fail if Supabase unavailable | `false` |
| `SUPABASE_PREFER_LOCAL` | Prefer local over remote | `true` |

### Feature Requirements

| Variable | Description | Default |
|----------|-------------|---------|
| `SUPABASE_REQUIRE_AUTH` | Require auth functionality | `false` |
| `SUPABASE_REQUIRE_STORAGE` | Require storage functionality | `false` |
| `SUPABASE_REQUIRE_REALTIME` | Require realtime functionality | `false` |

### Development Options

| Variable | Description | Default |
|----------|-------------|---------|
| `VERBOSE_TESTS` | Show detailed test output | `false` |
| `SHOW_SETUP_INSTRUCTIONS` | Show setup help when skipping | `true` |
| `AUTO_CLEANUP_TEST_DATA` | Auto-cleanup after tests | `true` |

## Test Environment Detection

The test system automatically detects your environment and provides helpful feedback:

### Available Configurations Detected

✅ **Local Supabase Available**
- All features working
- Recommended for development

✅ **Remote Supabase Available**
- Connected to your project
- Good for integration testing

⚠️ **Partial Supabase Available**
- Some features unavailable
- Tests may be limited

❌ **Supabase Unavailable**
- Falls back to mocks
- Limited test coverage

## Common Issues and Solutions

### Issue: "Supabase not available"

**Solutions:**
1. **Check if Supabase is running**:
   ```bash
   supabase status
   ```

2. **Restart Supabase**:
   ```bash
   supabase stop
   supabase start
   ```

3. **Check environment variables**:
   ```bash
   cat .env.test
   ```

### Issue: "Connection refused"

**Solutions:**
1. **Verify URL and ports**:
   - Local: `http://localhost:54321`
   - Remote: `https://your-project.supabase.co`

2. **Check firewall/network**:
   ```bash
   curl http://localhost:54321/health
   ```

### Issue: "Authentication failed"

**Solutions:**
1. **Verify keys are correct**:
   - Check project settings in Supabase dashboard
   - Ensure no extra spaces/characters

2. **Check key permissions**:
   - Use service role key for admin operations
   - Use anon key for user operations

### Issue: "Tests timing out"

**Solutions:**
1. **Increase timeout**:
   ```env
   TEST_TIMEOUT=60000
   SETUP_TIMEOUT=120000
   ```

2. **Check Supabase performance**:
   ```bash
   supabase status
   ```

## Test Data Management

### Automatic Data Isolation

Tests automatically create isolated data:
- Each test gets a unique session ID
- Data is prefixed with test identifiers
- Automatic cleanup after tests

### Manual Data Management

```typescript
import { testDataSeeder } from '../utils/test-data-seeder';

// Create test users
const users = await testDataSeeder.createTestUsers(2);

// Create test team
const teams = await testDataSeeder.createTestTeams(1);

// Cleanup when done
await testDataSeeder.cleanupAllTestData();
```

### Test Scenario Creation

```typescript
import { createTestScenario } from '../utils/test-data-seeder';

const scenario = await createTestScenario({
  users: 3,
  teams: 2,
  sessionsPerUser: 2,
  messagesPerSession: 5
});
```

## CI/CD Configuration

### GitHub Actions Example

```yaml
env:
  # Use mocks in CI
  USE_DATABASE_MOCKS: true
  USE_AUTH_MOCKS: true
  SKIP_SUPABASE_TESTS: true
  
  # Or use local Supabase
  # SUPABASE_USE_LOCAL: true

steps:
  - uses: actions/checkout@v3
  
  # Option 1: Use mocks only (faster)
  - name: Run tests with mocks
    run: npm test
  
  # Option 2: Use local Supabase (more comprehensive)
  - name: Setup Supabase
    run: |
      npm install -g supabase
      supabase start
  
  - name: Run tests with Supabase
    env:
      SUPABASE_USE_LOCAL: true
    run: npm test
```

## Debugging Test Issues

### Enable Verbose Logging

```env
VERBOSE_TESTS=true
PRINT_ENVIRONMENT_STATUS=true
```

### Check Environment Status

```bash
npm run test:real-world:supabase -- --verbose
```

### View Test Data

```typescript
import { testDataSeeder } from '../utils/test-data-seeder';

// Get statistics about created data
const stats = testDataSeeder.getTestDataStats();
console.log('Test data:', stats);
```

## Support

If you continue to have issues:

1. **Check the console output** for detailed error messages
2. **Enable verbose logging** to see what's happening
3. **Try mock-only mode** to verify test logic works
4. **Check Supabase status** with `supabase status`
5. **Reset environment** with `supabase stop && supabase start`

For more help, see the [test environment documentation](./TEST_ENVIRONMENT.md) or check the existing test files for examples.