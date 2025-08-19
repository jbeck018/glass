# Test Utilities

This directory contains enhanced testing utilities for MindStream Glass that provide robust environment detection, configuration management, and developer-friendly testing workflows.

## Overview

The test utilities solve common developer pain points:

- **🔶 "Skipping - Supabase not available"** → Clear setup instructions
- **🔶 "Skipping - no credentials found"** → Automatic environment detection
- **⏱️ Slow test setup** → Efficient mock fallbacks
- **🧹 Manual cleanup** → Automatic test data management
- **🔀 Inconsistent environments** → Unified configuration system

## Quick Start

### 1. Environment Detection

```typescript
import { checkSupabaseAvailability } from '@test-utils/supabase-test-environment';

const status = await checkSupabaseAvailability();
if (!status.available) {
  console.log('Setup instructions:', status.setupInstructions);
}
```

### 2. Smart Test Execution

```typescript
import { environmentTest } from '@test-utils/test-environment-config';

test('my test', environmentTest('supabase', 'Test name', async () => {
  // Only runs if Supabase is available
  // Provides clear feedback if skipped
}));
```

### 3. Automatic Data Management

```typescript
import { withTestData, createTestScenario } from '@test-utils/test-data-seeder';

test('my test', withTestData(async (seeder) => {
  return await createTestScenario({
    users: 2,
    teams: 1,
    sessionsPerUser: 2
  });
})(async (data) => {
  // Test with data, automatically cleaned up
}));
```

## Core Components

### 1. Supabase Test Environment (`supabase-test-environment.ts`)

Provides robust Supabase environment detection and management:

- **Automatic Detection**: Local Supabase → Remote Supabase → Mocks
- **Health Checks**: Connection, auth, database, storage, real-time
- **Clear Feedback**: Setup instructions and troubleshooting
- **Flexible Configuration**: Environment variables and overrides

**Key Features:**
- Supports both local (`supabase start`) and remote Supabase
- Comprehensive health checking across all Supabase services
- Graceful fallback to mocks when services unavailable
- Detailed setup instructions for missing configurations
- Automatic cleanup of test data

**Example Usage:**
```typescript
import { SupabaseTestEnvironment, supabaseTest } from '@test-utils/supabase-test-environment';

test('database operations', supabaseTest('CRUD test', async (env) => {
  const client = await env.getClient();
  
  const { data, cleanup } = await env.createTestData('users', {
    email: 'test@example.com',
    name: 'Test User'
  });
  
  expect(data.email).toBe('test@example.com');
  // Cleanup handled automatically
}));
```

### 2. Test Environment Configuration (`test-environment-config.ts`)

Centralized configuration management for all test environments:

- **Environment Detection**: CI, local development, specific configurations
- **Service Requirements**: Define what services tests need
- **Conditional Execution**: Run tests based on available services
- **Developer Feedback**: Clear messages about why tests are skipped

**Key Features:**
- Automatic CI detection and mock configuration
- Flexible environment variable configuration
- Smart test execution based on available services
- Comprehensive logging and feedback systems

**Example Usage:**
```typescript
import { environmentDescribe, environmentTest } from '@test-utils/test-environment-config';

environmentDescribe('supabase', 'Supabase Tests', () => {
  // Only runs if Supabase is available
  
  test('auth test', environmentTest('auth', 'Auth flow', async () => {
    // Only runs if auth is available and configured
  }));
});
```

### 3. Test Data Seeder (`test-data-seeder.ts`)

Comprehensive test data management with automatic cleanup:

- **Realistic Data**: Generate realistic test users, teams, sessions
- **Isolation**: Each test gets isolated data with unique identifiers
- **Automatic Cleanup**: Cleanup happens automatically after tests
- **Flexible Scenarios**: Create complex test scenarios easily

**Key Features:**
- Support for all MindStream data types (users, teams, sessions, messages)
- Automatic relationship management (teams → members → sessions)
- Session-based isolation prevents test interference
- Configurable data generation with prefixes and timestamps
- Works with both real Supabase and mocks

**Example Usage:**
```typescript
import { testDataSeeder, createTestScenario } from '@test-utils/test-data-seeder';

// Create a complete test scenario
const scenario = await createTestScenario({
  users: 3,           // Create 3 test users
  teams: 2,           // Create 2 test teams
  sessionsPerUser: 2, // 2 sessions per user
  messagesPerSession: 5 // 5 messages per session
});

// Use the data
expect(scenario.users).toHaveLength(3);
expect(scenario.sessions).toHaveLength(6); // 3 users × 2 sessions
expect(scenario.messages).toHaveLength(30); // 6 sessions × 5 messages

// Cleanup happens automatically
```

## Environment Variables

### Supabase Configuration

```env
# Use local Supabase (recommended)
SUPABASE_USE_LOCAL=true

# Or use remote Supabase
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-service-key

# Test behavior
SKIP_SUPABASE_TESTS=false
REQUIRE_SUPABASE_TESTS=false
SUPABASE_PREFER_LOCAL=true
```

### Mock Configuration

```env
# Force mocks (useful for CI)
USE_DATABASE_MOCKS=true
USE_AUTH_MOCKS=true

# Or allow real services
ALLOW_REAL_SERVICES_IN_CI=true
```

### Logging and Feedback

```env
# Show detailed information
VERBOSE_TESTS=true
SHOW_SETUP_INSTRUCTIONS=true
SHOW_SKIP_REASONS=true
PRINT_ENVIRONMENT_STATUS=true
```

## Test Patterns

### 1. Environment-Aware Tests

```typescript
// Test that runs conditionally based on Supabase availability
environmentDescribe('supabase', 'Supabase Integration', () => {
  test('database operations', async () => {
    // Only runs if Supabase is available
    // Clear feedback if skipped
  });
});
```

### 2. Data-Driven Tests

```typescript
// Test with automatic data management
test('team collaboration', withTestData(async (seeder) => {
  const users = await seeder.createTestUsers(3);
  const team = await seeder.createTestTeams(1);
  const members = await seeder.createTestTeamMembers(team[0].id, users.map(u => u.id));
  
  return { users, team: team[0], members };
})(async (data) => {
  // Test with the created data
  expect(data.members).toHaveLength(3);
  // Cleanup happens automatically
}));
```

### 3. Robust Service Tests

```typescript
// Test that works with real Supabase or mocks
test('user management', supabaseTest('User CRUD', async (env) => {
  const client = await env.getClient();
  
  // Works with real Supabase or enhanced mocks
  const { data, cleanup } = await env.createTestData('users', userData);
  
  expect(data.id).toBeDefined();
  // Cleanup handled by environment
}));
```

### 4. Performance Tests

```typescript
// Test performance with realistic data volumes
test('bulk operations', supabaseTest('Bulk insert', async (env) => {
  const batchSize = 100;
  const users = Array.from({ length: batchSize }, (_, i) => ({
    email: `user-${i}@test.com`,
    name: `User ${i}`
  }));

  const startTime = Date.now();
  const client = await env.getClient();
  
  const { data } = await client.from('users').insert(users).select();
  const duration = Date.now() - startTime;
  
  expect(data).toHaveLength(batchSize);
  expect(duration).toBeLessThan(5000); // Should complete in under 5s
  
  // Cleanup
  await client.from('users').delete().in('id', data.map(u => u.id));
}));
```

## Enhanced Mock System

The enhanced mock system provides realistic behavior without requiring real services:

### Features
- **Realistic Data Operations**: Full CRUD with proper query building
- **In-Memory Storage**: Persistent data within test sessions
- **Relationship Support**: Foreign key relationships work correctly
- **Auth Simulation**: Realistic authentication flows
- **Storage Simulation**: File upload/download operations
- **Real-time Simulation**: Channel subscriptions and events

### Usage
```typescript
// Mocks are automatically used when real services unavailable
// Or can be forced with environment variables
const { createClient } = require('@test-utils/supabase-test-environment');
const mockClient = createClient('mock://localhost', 'mock-key');

// Full API compatibility
const { data } = await mockClient
  .from('users')
  .insert({ email: 'test@example.com' })
  .select()
  .single();

expect(data.email).toBe('test@example.com');
```

## Troubleshooting

### "Tests are being skipped"

The system provides clear feedback about why tests are skipped:

1. **Check console output** for setup instructions
2. **Enable verbose logging**: `VERBOSE_TESTS=true`
3. **Check environment status**: `npm run test:env-check`
4. **Use mock fallback**: `USE_DATABASE_MOCKS=true`

### "Supabase connection issues"

1. **Local Supabase**:
   ```bash
   supabase status  # Check if running
   supabase start   # Start if needed
   ```

2. **Remote Supabase**:
   - Verify URL and keys in environment
   - Check network connectivity
   - Verify project is active

3. **Fallback to mocks**:
   ```env
   USE_DATABASE_MOCKS=true
   ```

### "Test data conflicts"

The system automatically isolates test data, but if you see conflicts:

1. **Check cleanup**: Ensure `AUTO_CLEANUP_TEST_DATA=true`
2. **Use unique prefixes**: Configure `prefix` in test data config
3. **Manual cleanup**: Call `testDataSeeder.cleanupAllTestData()`

## Best Practices

1. **Use environment-aware tests** for external services
2. **Leverage automatic data management** instead of manual setup/cleanup
3. **Enable verbose logging** during development
4. **Use mocks in CI** for consistent, fast builds
5. **Test both real and mock scenarios** for comprehensive coverage
6. **Follow the feedback** provided by the system when tests are skipped

## Migration from Old Tests

Old pattern:
```typescript
test('my test', () => {
  if (!process.env.SUPABASE_URL) {
    console.warn('Skipping - no Supabase URL');
    return;
  }
  // Test logic
});
```

New pattern:
```typescript
test('my test', environmentTest('supabase', 'My test', async () => {
  // Test logic - automatic environment checking and clear feedback
}));
```

## Examples

See `/tests/examples/enhanced-supabase-test-example.test.ts` for comprehensive examples of all patterns and utilities.