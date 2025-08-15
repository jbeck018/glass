# MindStream Glass Team Management E2E Tests

This directory contains comprehensive end-to-end tests for the MindStream Glass team management functionality, covering all critical user journeys and integration points.

## Test Suites

### 1. Team Workflow Complete (`team-workflow-complete.test.js`)
**Complete team lifecycle testing**
- Team creation → invitation → collaboration workflow
- Error scenarios and validation
- Performance benchmarks for core workflows
- Cross-feature integration testing

**Key Test Areas:**
- Team creation wizard and validation
- Member invitation and acceptance flow
- Role-based permission enforcement
- Team settings and configuration
- Knowledge base integration
- Analytics and activity tracking

### 2. UI Integration (`team-ui-integration.test.js`)
**Comprehensive UI component testing**
- Team creation wizard UI flow
- Team dashboard and navigation
- Member management interfaces
- Settings panels and forms
- Responsive design testing
- Accessibility compliance

**Key Test Areas:**
- Team creation wizard (4-step process)
- Dashboard widgets and metrics
- Member management (invitation, roles, removal)
- Settings panels (general, privacy, features, security)
- Analytics dashboard and reporting
- Mobile and tablet responsiveness

### 3. Ask/Listen Team Context (`ask-listen-team-context.test.js`)
**Team-aware Ask and Listen features**
- Ask feature with team knowledge integration
- Listen feature with collaborative notes
- Team session sharing and notifications
- Cross-feature team integration
- Performance optimization

**Key Test Areas:**
- Team knowledge base integration in Ask responses
- AI provider preferences and cost tracking
- Real-time collaborative listening sessions
- Speaker identification and team member recognition
- Session continuity across feature switches
- Large dataset performance testing

### 4. Real-time Collaboration WebSocket (`realtime-collaboration-websocket.test.js`)
**WebSocket functionality and real-time features**
- WebSocket connection management
- Real-time collaborative editing
- Session sharing and synchronization
- Performance under load
- Error handling and recovery

**Key Test Areas:**
- WebSocket connection authentication and authorization
- Real-time text synchronization and cursor tracking
- Conflict resolution in collaborative editing
- Live session sharing (transcription, notes, highlights)
- High-frequency message throughput
- Memory management during long sessions

### 5. Data Isolation and Permissions (`team-data-isolation-permissions.test.js`)
**Multi-tenant security and access control**
- Tenant data isolation
- Role-based access control (RBAC)
- Data classification and retention
- Security boundary testing
- Audit logging and compliance

**Key Test Areas:**
- Strict tenant data separation
- Cross-tenant access prevention
- Admin vs member vs viewer permissions
- Data classification levels (public, internal, confidential, secret)
- SQL injection and XSS prevention
- Concurrent access and race condition handling

### 6. Performance Benchmarks (`team-performance-benchmarks.test.js`)
**Performance and scalability testing**
- Core operation performance benchmarks
- Large dataset handling
- Concurrent user load testing
- Real-time performance under load
- Memory and resource management

**Key Test Areas:**
- Team operation performance thresholds
- Large team member lists (1000+ members)
- Extensive session history (5000+ sessions)
- Concurrent operations (5-10 simultaneous users)
- Real-time collaboration performance
- Memory leak detection and cleanup

## Performance Benchmarks

### Defined Performance Thresholds

| Operation | Threshold | Description |
|-----------|-----------|-------------|
| Team Creation | 3000ms | Complete team creation workflow |
| Member Invitation | 2000ms | Send invitation and confirmation |
| Session Load | 1500ms | Load team session data |
| Search Response | 1000ms | Team-wide search results |
| Bulk Operation | 5000ms | Bulk member operations |
| Dashboard Load | 2000ms | Team dashboard with all widgets |
| Real-time Update | 500ms | WebSocket message propagation |
| API Response | 800ms | General API response time |

### Load Testing Scenarios

- **Concurrent Users**: Up to 10 simultaneous users
- **Large Teams**: Teams with 1000+ members
- **Session History**: 5000+ historical sessions
- **Real-time Events**: 100+ events per second
- **Memory Usage**: < 100MB peak increase, < 50MB final increase

## Test Data and Mocking

### Mock Data Structure
```javascript
// Teams
mockTeams = {
  tenant1Team1: {
    id: 'team-t1-001',
    name: 'Acme Development Team',
    tenantId: 'tenant-isolation-001',
    members: ['user-t1-admin-001', 'user-t1-member-002'],
    settings: { visibility: 'private', data_classification: 'confidential' }
  }
}

// Users with role-based permissions
mockUsers = {
  tenant1Admin: {
    id: 'user-t1-admin-001',
    role: 'admin',
    permissions: ['team:create', 'team:manage', 'team:delete', 'user:invite']
  }
}

// Large datasets for performance testing
mockTeamData = {
  members: Array.from({ length: 1000 }, (_, i) => ({ ... })),
  sessions: Array.from({ length: 5000 }, (_, i) => ({ ... }))
}
```

### API Mocking Strategy
- **Route-based mocking**: Page-level API interception
- **Realistic delays**: Simulated network and processing latency
- **Error scenarios**: Network failures, validation errors, conflicts
- **Tenant isolation**: Request validation and data filtering
- **Performance simulation**: Variable response times based on data size

## Running the Tests

### Prerequisites
```bash
npm install
npx playwright install
```

### Run All E2E Tests
```bash
npm run test:e2e
```

### Run Specific Test Suites
```bash
# Complete workflow tests
npx playwright test team-workflow-complete.test.js

# UI integration tests  
npx playwright test team-ui-integration.test.js

# Ask/Listen context tests
npx playwright test ask-listen-team-context.test.js

# Real-time collaboration tests
npx playwright test realtime-collaboration-websocket.test.js

# Security and isolation tests
npx playwright test team-data-isolation-permissions.test.js

# Performance benchmarks
npx playwright test team-performance-benchmarks.test.js
```

### Run with Performance Reporting
```bash
CI=true npx playwright test team-performance-benchmarks.test.js
# Generates performance-report.json
```

### Run Tests in Different Browsers
```bash
# Chrome (Chromium)
npx playwright test --project=chromium

# Firefox
npx playwright test --project=firefox

# Safari (WebKit)  
npx playwright test --project=webkit

# Electron app
npx playwright test --project=electron
```

## Test Configuration

### Playwright Configuration
- **Parallel execution**: Enabled for independent tests
- **Multiple browsers**: Chrome, Firefox, Safari, Electron
- **Retry logic**: 2 retries on CI, 0 locally
- **Timeout settings**: 60s test timeout, 10s action timeout
- **Screenshots**: On failure only
- **Video recording**: On failure only

### Mock Server Configuration
- **WebSocket server**: Port 3001 for real-time testing
- **API mocking**: Route-based interception
- **Response delays**: 100-500ms realistic simulation
- **Error simulation**: Configurable failure rates

## Test Patterns and Best Practices

### Test Structure
```javascript
test.describe('Feature Area', () => {
  test.beforeAll(async () => {
    // Setup mock data and services
  });

  test.beforeEach(async ({ browser }) => {
    // Setup page context and routing
  });

  test('should handle specific scenario', async () => {
    await test.step('Setup context', async () => {
      // Arrange
    });

    await test.step('Execute action', async () => {
      // Act
    });

    await test.step('Verify results', async () => {
      // Assert
    });
  });
});
```

### Assertion Patterns
- **Visual assertions**: Element visibility and text content
- **State assertions**: Application state and data integrity  
- **Performance assertions**: Timing and resource usage
- **Security assertions**: Access control and data isolation
- **Error handling**: Expected failures and error states

### Page Object Pattern
```javascript
class TeamManagementPage {
  constructor(page) {
    this.page = page;
  }

  async createTeam(teamData) {
    await this.page.click('[data-testid="create-team-button"]');
    await this.page.fill('[data-testid="team-name-input"]', teamData.name);
    // ... additional steps
  }

  async verifyTeamCreated(teamName) {
    await expect(this.page.locator('[data-testid="team-name-display"]'))
      .toContainText(teamName);
  }
}
```

## Debugging and Troubleshooting

### Debug Mode
```bash
# Run with headed browser
npx playwright test --headed

# Run in debug mode
npx playwright test --debug

# Generate trace files
npx playwright test --trace on
```

### Common Issues
1. **Timing issues**: Use `waitForSelector` instead of `waitForTimeout`
2. **Element not found**: Verify data-testid attributes exist
3. **Test isolation**: Ensure tests clean up after themselves
4. **Mock inconsistency**: Verify API route patterns match expectations
5. **Performance variance**: Account for system load in CI environments

### Monitoring and Reporting
- **Performance reports**: Generated in CI for trend analysis
- **Test artifacts**: Screenshots, videos, traces stored for failures
- **Coverage reporting**: Integration with code coverage tools
- **CI/CD integration**: Automated execution on pull requests

## Integration with CI/CD

### GitHub Actions
```yaml
- name: Run E2E Tests
  run: |
    npm run test:e2e
    
- name: Upload Test Results
  uses: actions/upload-artifact@v3
  if: always()
  with:
    name: test-results
    path: test-results/
```

### Performance Monitoring
- Automated performance regression detection
- Benchmark comparison across builds
- Alert thresholds for critical performance degradation
- Historical performance trend analysis

## Contributing

### Adding New Tests
1. Follow existing test structure and patterns
2. Include comprehensive error scenarios
3. Add performance assertions for new features
4. Update test data generators as needed
5. Document new test coverage areas

### Test Data Management
- Use test data generators for consistency
- Avoid hardcoded test data where possible
- Include edge cases and boundary conditions
- Maintain test data isolation between suites

### Performance Considerations
- Set realistic performance thresholds
- Account for CI environment variations
- Include memory and resource monitoring
- Test both happy path and error scenarios