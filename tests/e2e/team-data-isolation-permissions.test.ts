import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Team Data Isolation and Permissions End-to-End Tests
 * Tests multi-tenant data isolation, role-based access control, and security boundaries
 */

import { test, expect } from '@playwright/test';
const { 
  mockServices: _mockServices, 
  testDataGenerators: _testDataGenerators, 
  assertionHelpers: _assertionHelpers, 
  securityHelpers: _securityHelpers 
} = require('../helpers/teamTestHelpers');

test.describe('Team Data Isolation and Permissions Tests', () => {
  let mockTenants;
  let mockUsers;
  let mockTeams;

  test.beforeAll(async () => {
    // Setup multi-tenant test environment
    mockTenants = {
      tenant1: {
        id: 'tenant-isolation-001',
        name: 'Acme Corporation',
        tier: 'enterprise',
        settings: {
          data_isolation_level: 'strict',
          cross_tenant_sharing: false,
          audit_logging: true
        }
      },
      tenant2: {
        id: 'tenant-isolation-002', 
        name: 'Beta Industries',
        tier: 'professional',
        settings: {
          data_isolation_level: 'standard',
          cross_tenant_sharing: false,
          audit_logging: true
        }
      },
      tenant3: {
        id: 'tenant-isolation-003',
        name: 'Gamma Startup',
        tier: 'starter',
        settings: {
          data_isolation_level: 'basic',
          cross_tenant_sharing: false,
          audit_logging: false
        }
      }
    };

    mockUsers = {
      // Tenant 1 users
      tenant1Admin: {
        id: 'user-t1-admin-001',
        email: 'admin@acme.com',
        tenantId: 'tenant-isolation-001',
        role: 'admin',
        permissions: ['team:create', 'team:manage', 'team:delete', 'user:invite', 'data:export']
      },
      tenant1Member: {
        id: 'user-t1-member-002',
        email: 'member@acme.com', 
        tenantId: 'tenant-isolation-001',
        role: 'member',
        permissions: ['team:view', 'session:create', 'session:share']
      },
      tenant1Viewer: {
        id: 'user-t1-viewer-003',
        email: 'viewer@acme.com',
        tenantId: 'tenant-isolation-001', 
        role: 'viewer',
        permissions: ['team:view', 'session:view']
      },
      
      // Tenant 2 users
      tenant2Admin: {
        id: 'user-t2-admin-001',
        email: 'admin@beta.com',
        tenantId: 'tenant-isolation-002',
        role: 'admin', 
        permissions: ['team:create', 'team:manage', 'user:invite']
      },
      tenant2Member: {
        id: 'user-t2-member-002',
        email: 'member@beta.com',
        tenantId: 'tenant-isolation-002',
        role: 'member',
        permissions: ['team:view', 'session:create']
      },

      // Cross-tenant user (should be isolated)
      crossTenantUser: {
        id: 'user-cross-tenant-001',
        email: 'hacker@external.com',
        tenantId: 'tenant-external-999',
        role: 'member',
        permissions: []
      }
    };

    mockTeams = {
      tenant1Team1: {
        id: 'team-t1-001',
        name: 'Acme Development Team',
        tenantId: 'tenant-isolation-001',
        ownerId: 'user-t1-admin-001',
        members: ['user-t1-admin-001', 'user-t1-member-002', 'user-t1-viewer-003'],
        settings: { visibility: 'private', data_classification: 'confidential' }
      },
      tenant1Team2: {
        id: 'team-t1-002',
        name: 'Acme Marketing Team',
        tenantId: 'tenant-isolation-001',
        ownerId: 'user-t1-admin-001', 
        members: ['user-t1-admin-001', 'user-t1-member-002'],
        settings: { visibility: 'private', data_classification: 'internal' }
      },
      tenant2Team1: {
        id: 'team-t2-001',
        name: 'Beta Engineering Team',
        tenantId: 'tenant-isolation-002',
        ownerId: 'user-t2-admin-001',
        members: ['user-t2-admin-001', 'user-t2-member-002'],
        settings: { visibility: 'private', data_classification: 'internal' }
      }
    };
  });

  test.describe('Multi-Tenant Data Isolation', () => {
    test('should enforce strict tenant data separation', async ({ browser }) => {
      const tenant1Context = await browser.newContext();
      const tenant2Context = await browser.newContext();
      
      const tenant1Page = await tenant1Context.newPage();
      const tenant2Page = await tenant2Context.newPage();

      await test.step('Setup tenant-specific contexts', async () => {
        // Setup tenant 1 user
        await tenant1Page.goto('http://localhost:3000');
        await tenant1Page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.currentTenant = data.tenants.tenant1;
          window.authToken = 'tenant1-admin-token';
        }, { users: mockUsers, tenants: mockTenants });

        // Setup tenant 2 user
        await tenant2Page.goto('http://localhost:3000');
        await tenant2Page.evaluate((data) => {
          window.currentUser = data.users.tenant2Admin; 
          window.currentTenant = data.tenants.tenant2;
          window.authToken = 'tenant2-admin-token';
        }, { users: mockUsers, tenants: mockTenants });

        // Mock API responses with tenant isolation
        await tenant1Page.route('**/api/teams**', route => {
          const authHeader = route.request().headers()['authorization'];
          if (authHeader !== 'Bearer tenant1-admin-token') {
            route.fulfill({ status: 403, body: JSON.stringify({ error: 'Access denied' }) });
            return;
          }
          
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              data: Object.values(mockTeams).filter(team => team.tenantId === 'tenant-isolation-001')
            })
          });
        });

        await tenant2Page.route('**/api/teams**', route => {
          const authHeader = route.request().headers()['authorization'];
          if (authHeader !== 'Bearer tenant2-admin-token') {
            route.fulfill({ status: 403, body: JSON.stringify({ error: 'Access denied' }) });
            return;
          }
          
          route.fulfill({
            status: 200,
            contentType: 'application/json', 
            body: JSON.stringify({
              success: true,
              data: Object.values(mockTeams).filter(team => team.tenantId === 'tenant-isolation-002')
            })
          });
        });
      });

      await test.step('Verify tenant 1 can only see their teams', async () => {
        await tenant1Page.click('[data-testid="teams-list"]');
        await tenant1Page.waitForSelector('[data-testid="team-list-item"]');

        // Should see both tenant 1 teams
        await expect(tenant1Page.locator('[data-testid="team-acme-development-team"]')).toBeVisible();
        await expect(tenant1Page.locator('[data-testid="team-acme-marketing-team"]')).toBeVisible();
        
        // Should NOT see tenant 2 teams
        await expect(tenant1Page.locator('[data-testid="team-beta-engineering-team"]')).not.toBeVisible();
        
        // Verify team count
        const teamCount = await tenant1Page.locator('[data-testid="team-list-item"]').count();
        expect(teamCount).toBe(2);
      });

      await test.step('Verify tenant 2 can only see their teams', async () => {
        await tenant2Page.click('[data-testid="teams-list"]');
        await tenant2Page.waitForSelector('[data-testid="team-list-item"]');

        // Should see tenant 2 team
        await expect(tenant2Page.locator('[data-testid="team-beta-engineering-team"]')).toBeVisible();
        
        // Should NOT see tenant 1 teams
        await expect(tenant2Page.locator('[data-testid="team-acme-development-team"]')).not.toBeVisible();
        await expect(tenant2Page.locator('[data-testid="team-acme-marketing-team"]')).not.toBeVisible();
        
        // Verify team count
        const teamCount = await tenant2Page.locator('[data-testid="team-list-item"]').count();
        expect(teamCount).toBe(1);
      });

      await test.step('Test direct access attempts across tenants', async () => {
        // Tenant 1 user tries to access tenant 2 team directly
        await tenant1Page.goto('http://localhost:3000/teams/team-t2-001');
        
        // Should be redirected or show access denied
        await expect(tenant1Page.locator('[data-testid="access-denied"]')).toBeVisible();
        await expect(tenant1Page.locator('[data-testid="error-message"]')).toContainText('Access denied');

        // Tenant 2 user tries to access tenant 1 team
        await tenant2Page.goto('http://localhost:3000/teams/team-t1-001');
        
        await expect(tenant2Page.locator('[data-testid="access-denied"]')).toBeVisible();
        await expect(tenant2Page.locator('[data-testid="error-message"]')).toContainText('Access denied');
      });

      await test.step('Test API-level tenant isolation', async () => {
        // Test cross-tenant API requests are blocked
        const tenant1Response = await tenant1Page.evaluate(async () => {
          try {
            const response = await fetch('/api/teams/team-t2-001', {
              headers: { 'Authorization': 'Bearer tenant1-admin-token' }
            });
            return { status: response.status, blocked: response.status === 403 };
          } catch (error) {
            return { error: error.message, blocked: true };
          }
        });

        expect(tenant1Response.blocked).toBe(true);

        const tenant2Response = await tenant2Page.evaluate(async () => {
          try {
            const response = await fetch('/api/teams/team-t1-001', {
              headers: { 'Authorization': 'Bearer tenant2-admin-token' }
            });
            return { status: response.status, blocked: response.status === 403 };
          } catch (error) {
            return { error: error.message, blocked: true };
          }
        });

        expect(tenant2Response.blocked).toBe(true);
      });

      await tenant1Page.close();
      await tenant2Page.close();
      await tenant1Context.close();
      await tenant2Context.close();
    });

    test('should isolate session and conversation data by tenant', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Create sessions in different tenants', async () => {
        // Setup tenant 1 session creation
        await page1.goto('http://localhost:3000');
        await page1.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.currentTenant = data.tenants.tenant1;
          window.currentTeam = data.teams.tenant1Team1;
        }, { users: mockUsers, tenants: mockTenants, teams: mockTeams });

        // Mock session API for tenant 1
        await page1.route('**/api/sessions**', route => {
          const tenantId = route.request().headers()['x-tenant-id'];
          if (tenantId !== 'tenant-isolation-001') {
            route.fulfill({ status: 403, body: JSON.stringify({ error: 'Tenant isolation violation' }) });
            return;
          }
          
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              data: {
                id: 'session-t1-001',
                tenantId: 'tenant-isolation-001',
                teamId: 'team-t1-001',
                title: 'Tenant 1 Session',
                content: 'Confidential data for tenant 1'
              }
            })
          });
        });

        // Create session in tenant 1
        await page1.click('[data-testid="ask-view-button"]');
        await page1.fill('[data-testid="ask-input"]', 'What are our quarterly goals?');
        await page1.click('[data-testid="ask-submit-button"]');
        await page1.waitForSelector('[data-testid="ask-response"]');

        // Setup tenant 2 session creation
        await page2.goto('http://localhost:3000');
        await page2.evaluate((data) => {
          window.currentUser = data.users.tenant2Admin;
          window.currentTenant = data.tenants.tenant2;
          window.currentTeam = data.teams.tenant2Team1;
        }, { users: mockUsers, tenants: mockTenants, teams: mockTeams });

        // Mock session API for tenant 2
        await page2.route('**/api/sessions**', route => {
          const tenantId = route.request().headers()['x-tenant-id'];
          if (tenantId !== 'tenant-isolation-002') {
            route.fulfill({ status: 403, body: JSON.stringify({ error: 'Tenant isolation violation' }) });
            return;
          }
          
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              data: {
                id: 'session-t2-001',
                tenantId: 'tenant-isolation-002', 
                teamId: 'team-t2-001',
                title: 'Tenant 2 Session',
                content: 'Private data for tenant 2'
              }
            })
          });
        });

        // Create session in tenant 2
        await page2.click('[data-testid="ask-view-button"]');
        await page2.fill('[data-testid="ask-input"]', 'What are our project timelines?');
        await page2.click('[data-testid="ask-submit-button"]');
        await page2.waitForSelector('[data-testid="ask-response"]');
      });

      await test.step('Verify session isolation in search and history', async () => {
        // Tenant 1 searches for sessions
        await page1.click('[data-testid="session-history"]');
        await page1.fill('[data-testid="session-search"]', 'goals');
        await page1.press('[data-testid="session-search"]', 'Enter');

        // Should only find their own session
        await page1.waitForSelector('[data-testid="search-results"]');
        const tenant1Results = await page1.locator('[data-testid="session-result-item"]').count();
        expect(tenant1Results).toBeGreaterThan(0);
        
        // Verify no cross-tenant results
        await expect(page1.locator('[data-testid="session-result-item"]')).not.toContainText('Tenant 2');

        // Tenant 2 searches for sessions
        await page2.click('[data-testid="session-history"]');
        await page2.fill('[data-testid="session-search"]', 'timelines');
        await page2.press('[data-testid="session-search"]', 'Enter');

        await page2.waitForSelector('[data-testid="search-results"]');
        const tenant2Results = await page2.locator('[data-testid="session-result-item"]').count();
        expect(tenant2Results).toBeGreaterThan(0);
        
        // Verify no cross-tenant results
        await expect(page2.locator('[data-testid="session-result-item"]')).not.toContainText('Tenant 1');
      });

      await test.step('Test knowledge base isolation', async () => {
        // Create knowledge base entry in tenant 1
        await page1.click('[data-testid="knowledge-base"]');
        await page1.click('[data-testid="create-knowledge-entry"]');
        await page1.fill('[data-testid="knowledge-title"]', 'Tenant 1 Secret Process');
        await page1.fill('[data-testid="knowledge-content"]', 'Confidential information about tenant 1 processes');
        await page1.click('[data-testid="save-knowledge-entry"]');

        // Create knowledge base entry in tenant 2
        await page2.click('[data-testid="knowledge-base"]');
        await page2.click('[data-testid="create-knowledge-entry"]');
        await page2.fill('[data-testid="knowledge-title"]', 'Tenant 2 Private Strategy');
        await page2.fill('[data-testid="knowledge-content"]', 'Private information about tenant 2 strategy');
        await page2.click('[data-testid="save-knowledge-entry"]');

        // Search across knowledge bases
        await page1.fill('[data-testid="knowledge-search"]', 'secret');
        await page1.press('[data-testid="knowledge-search"]', 'Enter');
        
        // Should only find tenant 1 entries
        await expect(page1.locator('[data-testid="knowledge-result"]')).toContainText('Tenant 1 Secret Process');
        await expect(page1.locator('[data-testid="knowledge-result"]')).not.toContainText('Tenant 2');

        await page2.fill('[data-testid="knowledge-search"]', 'strategy');
        await page2.press('[data-testid="knowledge-search"]', 'Enter');
        
        // Should only find tenant 2 entries
        await expect(page2.locator('[data-testid="knowledge-result"]')).toContainText('Tenant 2 Private Strategy');
        await expect(page2.locator('[data-testid="knowledge-result"]')).not.toContainText('Tenant 1');
      });

      await page1.close();
      await page2.close();
      await context1.close();
      await context2.close();
    });

    test('should prevent data leakage through analytics and exports', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test analytics data isolation', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.currentTenant = data.tenants.tenant1;
        }, { users: mockUsers, tenants: mockTenants });

        // Mock analytics API with tenant filtering
        await page.route('**/api/analytics**', route => {
          const tenantId = route.request().headers()['x-tenant-id'];
          
          const analyticsData = {
            'tenant-isolation-001': {
              totalSessions: 25,
              totalUsers: 8,
              totalTeams: 2,
              dataBreakdown: { confidential: 15, internal: 10 }
            },
            'tenant-isolation-002': {
              totalSessions: 12,
              totalUsers: 3, 
              totalTeams: 1,
              dataBreakdown: { internal: 12 }
            }
          };

          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              data: analyticsData[tenantId] || {}
            })
          });
        });

        // Access analytics dashboard
        await page.click('[data-testid="analytics-dashboard"]');
        await page.waitForSelector('[data-testid="analytics-data"]');

        // Verify only tenant 1 data is shown
        await expect(page.locator('[data-testid="total-sessions"]')).toContainText('25');
        await expect(page.locator('[data-testid="total-users"]')).toContainText('8');
        await expect(page.locator('[data-testid="total-teams"]')).toContainText('2');

        // Check data classification breakdown
        await expect(page.locator('[data-testid="confidential-data-count"]')).toContainText('15');
        await expect(page.locator('[data-testid="internal-data-count"]')).toContainText('10');

        // Should not show other tenant's data
        await expect(page.locator('[data-testid="analytics-data"]')).not.toContainText('12 sessions');
        await expect(page.locator('[data-testid="analytics-data"]')).not.toContainText('3 users');
      });

      await test.step('Test data export restrictions', async () => {
        // Attempt data export
        await page.click('[data-testid="export-data-button"]');
        await page.waitForSelector('[data-testid="export-options"]');

        // Select export options
        await page.check('[data-testid="export-sessions"]');
        await page.check('[data-testid="export-teams"]');
        await page.check('[data-testid="export-analytics"]');

        // Mock export API with tenant isolation
        await page.route('**/api/export**', route => {
          const tenantId = route.request().headers()['x-tenant-id'];
          const _requestBody = route.request().postDataJSON();
          
          if (tenantId !== 'tenant-isolation-001') {
            route.fulfill({ status: 403, body: JSON.stringify({ error: 'Export access denied' }) });
            return;
          }

          // Simulate export data filtering by tenant
          const exportData = {
            sessions: [
              { id: 'session-t1-001', tenantId: 'tenant-isolation-001', title: 'Tenant 1 Session' }
            ],
            teams: [
              { id: 'team-t1-001', tenantId: 'tenant-isolation-001', name: 'Acme Development Team' },
              { id: 'team-t1-002', tenantId: 'tenant-isolation-001', name: 'Acme Marketing Team' }
            ],
            analytics: {
              tenantId: 'tenant-isolation-001',
              totalSessions: 25,
              totalUsers: 8
            }
          };

          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              data: exportData,
              exportId: 'export-t1-001'
            })
          });
        });

        await page.click('[data-testid="start-export"]');
        await page.waitForSelector('[data-testid="export-complete"]');

        // Verify export contains only tenant 1 data
        const exportSummary = await page.textContent('[data-testid="export-summary"]');
        expect(exportSummary).toContain('2 teams exported');
        expect(exportSummary).toContain('1 session exported');
        expect(exportSummary).not.toContain('Beta Engineering');
        expect(exportSummary).not.toContain('tenant-isolation-002');
      });

      await test.step('Test cross-tenant search prevention', async () => {
        // Attempt global search
        await page.fill('[data-testid="global-search"]', 'Beta Engineering');
        await page.press('[data-testid="global-search"]', 'Enter');

        await page.waitForSelector('[data-testid="search-results"]');
        
        // Should return no results for other tenant's data
        const resultCount = await page.locator('[data-testid="search-result-item"]').count();
        expect(resultCount).toBe(0);

        await expect(page.locator('[data-testid="no-results-message"]')).toBeVisible();

        // Search for tenant 1 data should work
        await page.fill('[data-testid="global-search"]', 'Acme Development');
        await page.press('[data-testid="global-search"]', 'Enter');

        await page.waitForSelector('[data-testid="search-results"]');
        const tenant1Results = await page.locator('[data-testid="search-result-item"]').count();
        expect(tenant1Results).toBeGreaterThan(0);
      });

      await page.close();
      await context.close();
    });
  });

  test.describe('Role-Based Access Control (RBAC)', () => {
    test('should enforce admin vs member vs viewer permissions', async ({ browser }) => {
      const adminContext = await browser.newContext();
      const memberContext = await browser.newContext();
      const viewerContext = await browser.newContext();
      
      const adminPage = await adminContext.newPage();
      const memberPage = await memberContext.newPage();
      const viewerPage = await viewerContext.newPage();

      await test.step('Setup different role contexts', async () => {
        // Setup admin user
        await adminPage.goto('http://localhost:3000');
        await adminPage.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.currentTeam = data.teams.tenant1Team1;
        }, { users: mockUsers, teams: mockTeams });

        // Setup member user
        await memberPage.goto('http://localhost:3000');
        await memberPage.evaluate((data) => {
          window.currentUser = data.users.tenant1Member;
          window.currentTeam = data.teams.tenant1Team1;
        }, { users: mockUsers, teams: mockTeams });

        // Setup viewer user
        await viewerPage.goto('http://localhost:3000');
        await viewerPage.evaluate((data) => {
          window.currentUser = data.users.tenant1Viewer;
          window.currentTeam = data.teams.tenant1Team1;
        }, { users: mockUsers, teams: mockTeams });
      });

      await test.step('Test team management permissions', async () => {
        // Admin should see all team management options
        await adminPage.click('[data-testid="team-settings"]');
        await expect(adminPage.locator('[data-testid="edit-team-name"]')).toBeVisible();
        await expect(adminPage.locator('[data-testid="invite-members"]')).toBeVisible();
        await expect(adminPage.locator('[data-testid="manage-permissions"]')).toBeVisible();
        await expect(adminPage.locator('[data-testid="delete-team"]')).toBeVisible();

        // Member should see limited options
        await memberPage.click('[data-testid="team-settings"]');
        await expect(memberPage.locator('[data-testid="edit-team-name"]')).not.toBeVisible();
        await expect(memberPage.locator('[data-testid="invite-members"]')).not.toBeVisible();
        await expect(memberPage.locator('[data-testid="manage-permissions"]')).not.toBeVisible();
        await expect(memberPage.locator('[data-testid="delete-team"]')).not.toBeVisible();
        
        // But can view team info
        await expect(memberPage.locator('[data-testid="team-info-panel"]')).toBeVisible();

        // Viewer should see minimal options
        await viewerPage.click('[data-testid="team-settings"]');
        await expect(viewerPage.locator('[data-testid="team-info-panel"]')).toBeVisible();
        await expect(viewerPage.locator('[data-testid="read-only-notice"]')).toBeVisible();
        
        // Should not see any management controls
        await expect(viewerPage.locator('[data-testid="edit-team-name"]')).not.toBeVisible();
        await expect(viewerPage.locator('[data-testid="invite-members"]')).not.toBeVisible();
      });

      await test.step('Test member invitation permissions', async () => {
        // Admin can invite members
        await adminPage.click('[data-testid="invite-members"]');
        await adminPage.waitForSelector('[data-testid="invitation-form"]');
        
        await adminPage.fill('[data-testid="invite-email"]', 'newmember@acme.com');
        await adminPage.selectOption('[data-testid="invite-role"]', 'member');
        await adminPage.click('[data-testid="send-invitation"]');
        
        await expect(adminPage.locator('[data-testid="invitation-sent"]')).toBeVisible();

        // Member attempts to invite (should fail)
        await memberPage.goto('http://localhost:3000/teams/team-t1-001/invite');
        await expect(memberPage.locator('[data-testid="access-denied"]')).toBeVisible();
        await expect(memberPage.locator('[data-testid="permission-error"]')).toContainText('Insufficient permissions');

        // Viewer attempts to invite (should fail)
        await viewerPage.goto('http://localhost:3000/teams/team-t1-001/invite');
        await expect(viewerPage.locator('[data-testid="access-denied"]')).toBeVisible();
      });

      await test.step('Test data creation and modification permissions', async () => {
        // Admin can create sessions
        await adminPage.click('[data-testid="ask-view-button"]');
        await adminPage.fill('[data-testid="ask-input"]', 'Admin question about strategy');
        await adminPage.click('[data-testid="ask-submit-button"]');
        await adminPage.waitForSelector('[data-testid="ask-response"]');

        // Member can create sessions
        await memberPage.click('[data-testid="ask-view-button"]');
        await memberPage.fill('[data-testid="ask-input"]', 'Member question about implementation');
        await memberPage.click('[data-testid="ask-submit-button"]');
        await memberPage.waitForSelector('[data-testid="ask-response"]');

        // Viewer cannot create sessions
        await viewerPage.click('[data-testid="ask-view-button"]');
        await expect(viewerPage.locator('[data-testid="ask-input"]')).toBeDisabled();
        await expect(viewerPage.locator('[data-testid="read-only-mode"]')).toBeVisible();
        
        // But can view existing sessions
        await expect(viewerPage.locator('[data-testid="session-history"]')).toBeVisible();
        await viewerPage.click('[data-testid="session-history"]');
        await expect(viewerPage.locator('[data-testid="session-list"]')).toBeVisible();
      });

      await test.step('Test knowledge base permissions', async () => {
        // Admin can create and edit knowledge base entries
        await adminPage.click('[data-testid="knowledge-base"]');
        await adminPage.click('[data-testid="create-knowledge-entry"]');
        await adminPage.fill('[data-testid="knowledge-title"]', 'Admin Knowledge Entry');
        await adminPage.fill('[data-testid="knowledge-content"]', 'Important strategic information');
        await adminPage.click('[data-testid="save-knowledge-entry"]');
        await expect(adminPage.locator('[data-testid="knowledge-entry-saved"]')).toBeVisible();

        // Member can create but not edit others' entries
        await memberPage.click('[data-testid="knowledge-base"]');
        await memberPage.click('[data-testid="create-knowledge-entry"]');
        await memberPage.fill('[data-testid="knowledge-title"]', 'Member Knowledge Entry');
        await memberPage.fill('[data-testid="knowledge-content"]', 'Technical implementation notes');
        await memberPage.click('[data-testid="save-knowledge-entry"]');
        await expect(memberPage.locator('[data-testid="knowledge-entry-saved"]')).toBeVisible();

        // Member cannot edit admin's entry
        await memberPage.click('[data-testid="knowledge-entry-admin-knowledge-entry"]');
        await expect(memberPage.locator('[data-testid="edit-button"]')).not.toBeVisible();
        await expect(memberPage.locator('[data-testid="read-only-view"]')).toBeVisible();

        // Viewer can only read
        await viewerPage.click('[data-testid="knowledge-base"]');
        await expect(viewerPage.locator('[data-testid="create-knowledge-entry"]')).not.toBeVisible();
        await expect(viewerPage.locator('[data-testid="knowledge-read-only"]')).toBeVisible();
        
        // Can view existing entries
        await viewerPage.click('[data-testid="knowledge-entry-admin-knowledge-entry"]');
        await expect(viewerPage.locator('[data-testid="knowledge-content"]')).toBeVisible();
        await expect(viewerPage.locator('[data-testid="edit-button"]')).not.toBeVisible();
      });

      await adminPage.close();
      await memberPage.close();
      await viewerPage.close();
      await adminContext.close();
      await memberContext.close();
      await viewerContext.close();
    });

    test('should handle role escalation attempts', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test privilege escalation prevention', async () => {
        // Setup member user
        await page.goto('http://localhost:3000');
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Member;
          window.currentTeam = data.teams.tenant1Team1;
        }, { users: mockUsers, teams: mockTeams });

        // Mock permission checking API
        await page.route('**/api/permissions/**', route => {
          const _userId = route.request().headers()['x-user-id'];
          const requestedPermission = new URL(route.request().url()).pathname.split('/').pop();
          
          const userPermissions = mockUsers.tenant1Member.permissions;
          const hasPermission = userPermissions.includes(requestedPermission);
          
          route.fulfill({
            status: hasPermission ? 200 : 403,
            contentType: 'application/json',
            body: JSON.stringify({
              success: hasPermission,
              permission: requestedPermission,
              hasAccess: hasPermission,
              error: hasPermission ? null : 'Insufficient permissions'
            })
          });
        });

        // Attempt to access admin functionality via URL manipulation
        await page.goto('http://localhost:3000/teams/team-t1-001/admin');
        await expect(page.locator('[data-testid="access-denied"]')).toBeVisible();

        // Attempt to call admin API directly
        const adminApiResult = await page.evaluate(async () => {
          try {
            const response = await fetch('/api/teams/team-t1-001/delete', {
              method: 'DELETE',
              headers: { 'x-user-id': 'user-t1-member-002' }
            });
            return { status: response.status, success: response.ok };
          } catch (error) {
            return { error: error.message, success: false };
          }
        });

        expect(adminApiResult.success).toBe(false);
        expect(adminApiResult.status).toBe(403);

        // Attempt to modify permissions via client-side manipulation
        await page.evaluate(() => {
          window.currentUser.permissions = ['team:create', 'team:manage', 'team:delete'];
          window.currentUser.role = 'admin';
        });

        // Server should still enforce original permissions
        await page.goto('http://localhost:3000/teams/team-t1-001/settings');
        await expect(page.locator('[data-testid="access-denied"]')).toBeVisible();
      });

      await test.step('Test token tampering detection', async () => {
        // Simulate token manipulation
        await page.evaluate(() => {
          localStorage.setItem('authToken', 'fake-admin-token');
          window.authToken = 'fake-admin-token';
        });

        // Mock API to detect invalid tokens
        await page.route('**/api/**', route => {
          const authHeader = route.request().headers()['authorization'];
          if (authHeader === 'Bearer fake-admin-token') {
            route.fulfill({
              status: 401,
              body: JSON.stringify({ error: 'Invalid or tampered token' })
            });
          } else {
            route.continue();
          }
        });

        // Attempt to use tampered token
        await page.reload();
        await expect(page.locator('[data-testid="authentication-error"]')).toBeVisible();
        await expect(page.locator('[data-testid="login-required"]')).toBeVisible();
      });

      await test.step('Test session hijacking prevention', async () => {
        // Simulate session from different browser/IP
        await page.evaluate(() => {
          window.sessionInfo = {
            userId: 'user-t1-member-002',
            sessionId: 'hijacked-session-123',
            ipAddress: '192.168.1.100', // Different from original
            userAgent: 'Malicious Browser'
          };
        });

        // Mock session validation
        await page.route('**/api/session/validate**', route => {
          route.fulfill({
            status: 403,
            body: JSON.stringify({
              error: 'Session security violation detected',
              reason: 'IP address mismatch'
            })
          });
        });

        await page.goto('http://localhost:3000/teams');
        await expect(page.locator('[data-testid="security-violation"]')).toBeVisible();
        await expect(page.locator('[data-testid="session-terminated"]')).toBeVisible();
      });

      await page.close();
      await context.close();
    });

    test('should audit permission changes and access attempts', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Setup audit logging', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.currentTeam = data.teams.tenant1Team1;
          window.auditLog = [];
        }, { users: mockUsers, teams: mockTeams });

        // Mock audit logging API
        await page.route('**/api/audit/**', route => {
          const _auditEntry = route.request().postDataJSON();
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              auditId: `audit-${Date.now()}`,
              logged: true
            })
          });
        });
      });

      await test.step('Test role change auditing', async () => {
        // Change member role
        await page.click('[data-testid="team-members"]');
        await page.click('[data-testid="member-user-t1-member-002"]');
        await page.click('[data-testid="change-role"]');
        
        await page.selectOption('[data-testid="new-role-select"]', 'admin');
        await page.fill('[data-testid="role-change-reason"]', 'Promotion to team lead');
        await page.click('[data-testid="confirm-role-change"]');

        // Verify audit entry created
        const auditRequest = await page.waitForRequest('**/api/audit/**');
        const auditData = auditRequest.postDataJSON();
        
        expect(auditData.action).toBe('role_changed');
        expect(auditData.targetUserId).toBe('user-t1-member-002');
        expect(auditData.oldRole).toBe('member');
        expect(auditData.newRole).toBe('admin');
        expect(auditData.reason).toBe('Promotion to team lead');
      });

      await test.step('Test permission access auditing', async () => {
        // Access sensitive team settings
        await page.click('[data-testid="team-settings"]');
        await page.click('[data-testid="security-settings"]');
        
        // Should log access to sensitive area
        await page.waitForTimeout(1000); // Allow audit log to process
        
        const auditEntries = await page.evaluate(() => window.auditLog);
        const securityAccessEntry = auditEntries.find(entry => 
          entry.action === 'security_settings_accessed'
        );
        
        expect(securityAccessEntry).toBeDefined();
        expect(securityAccessEntry.userId).toBe('user-t1-admin-001');
      });

      await test.step('Test failed access attempt auditing', async () => {
        // Simulate member trying to access admin functions
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Member;
        }, { users: mockUsers });

        // Attempt to access team deletion
        await page.goto('http://localhost:3000/teams/team-t1-001/delete');
        
        // Should log failed access attempt
        await page.waitForTimeout(1000);
        
        const failedAccessAudit = await page.evaluate(() => 
          window.auditLog.find(entry => entry.action === 'access_denied')
        );
        
        expect(failedAccessAudit).toBeDefined();
        expect(failedAccessAudit.userId).toBe('user-t1-member-002');
        expect(failedAccessAudit.attemptedResource).toBe('/teams/team-t1-001/delete');
        expect(failedAccessAudit.reason).toBe('insufficient_permissions');
      });

      await test.step('Test audit log access restrictions', async () => {
        // Only admins should access audit logs
        await page.click('[data-testid="audit-logs"]');
        
        await expect(page.locator('[data-testid="access-denied"]')).toBeVisible();
        await expect(page.locator('[data-testid="admin-only-feature"]')).toBeVisible();

        // Switch back to admin
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
        }, { users: mockUsers });

        await page.click('[data-testid="audit-logs"]');
        await expect(page.locator('[data-testid="audit-log-table"]')).toBeVisible();
        
        // Verify audit entries are shown
        await expect(page.locator('[data-testid="audit-entry"]')).toHaveCount(4); // Previous actions
      });

      await page.close();
      await context.close();
    });
  });

  test.describe('Data Classification and Access Control', () => {
    test('should enforce data classification levels', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Setup data classification context', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.currentTeam = data.teams.tenant1Team1;
          window.dataClassifications = {
            'public': { level: 0, color: 'green', restrictions: [] },
            'internal': { level: 1, color: 'yellow', restrictions: ['no_external_sharing'] },
            'confidential': { level: 2, color: 'orange', restrictions: ['no_external_sharing', 'approval_required'] },
            'secret': { level: 3, color: 'red', restrictions: ['no_external_sharing', 'admin_only', 'audit_required'] }
          };
        }, { users: mockUsers, teams: mockTeams });
      });

      await test.step('Test confidential data creation and access', async () => {
        // Create confidential session
        await page.click('[data-testid="ask-view-button"]');
        await page.click('[data-testid="data-classification-selector"]');
        await page.selectOption('[data-testid="classification-select"]', 'confidential');
        
        await page.fill('[data-testid="ask-input"]', 'What are our confidential revenue projections?');
        await page.click('[data-testid="ask-submit-button"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        
        // Verify confidential marking
        await expect(page.locator('[data-testid="data-classification-badge"]')).toContainText('Confidential');
        await expect(page.locator('[data-testid="classification-badge"]')).toHaveCSS('background-color', /orange/);
        
        // Verify access restrictions are shown
        await expect(page.locator('[data-testid="sharing-restrictions"]')).toBeVisible();
        await expect(page.locator('[data-testid="no-external-sharing-notice"]')).toBeVisible();
      });

      await test.step('Test secret data restrictions', async () => {
        // Create secret classified session
        await page.click('[data-testid="data-classification-selector"]');
        await page.selectOption('[data-testid="classification-select"]', 'secret');
        
        // Should show warning for secret classification
        await expect(page.locator('[data-testid="secret-classification-warning"]')).toBeVisible();
        await expect(page.locator('[data-testid="admin-approval-required"]')).toBeVisible();
        
        await page.fill('[data-testid="ask-input"]', 'What are our merger and acquisition plans?');
        await page.click('[data-testid="ask-submit-button"]');
        
        // Should require additional confirmation
        await page.waitForSelector('[data-testid="secret-data-confirmation"]');
        await page.fill('[data-testid="business-justification"]', 'Required for strategic planning meeting');
        await page.click('[data-testid="confirm-secret-creation"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        
        // Verify secret marking and audit trail
        await expect(page.locator('[data-testid="data-classification-badge"]')).toContainText('Secret');
        await expect(page.locator('[data-testid="audit-trail-indicator"]')).toBeVisible();
      });

      await test.step('Test cross-classification access controls', async () => {
        // Switch to member user
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Member;
        }, { users: mockUsers });

        // Member should not see secret data
        await page.click('[data-testid="session-history"]');
        await page.waitForSelector('[data-testid="session-list"]');
        
        // Should see internal and confidential data they created
        await expect(page.locator('[data-testid="session-item-internal"]')).toBeVisible();
        await expect(page.locator('[data-testid="session-item-confidential"]')).toBeVisible();
        
        // Should NOT see secret data
        await expect(page.locator('[data-testid="session-item-secret"]')).not.toBeVisible();
        
        // Attempt direct access to secret session
        await page.goto('http://localhost:3000/sessions/secret-session-001');
        await expect(page.locator('[data-testid="access-denied"]')).toBeVisible();
        await expect(page.locator('[data-testid="insufficient-clearance"]')).toBeVisible();
      });

      await test.step('Test data classification inheritance', async () => {
        // Create team with secret classification
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
        }, { users: mockUsers });

        await page.click('[data-testid="create-team"]');
        await page.fill('[data-testid="team-name"]', 'Executive Strategy Team');
        await page.selectOption('[data-testid="team-classification"]', 'secret');
        await page.click('[data-testid="create-team-button"]');
        
        await page.waitForSelector('[data-testid="team-created"]');
        
        // All content in this team should inherit secret classification
        await page.click('[data-testid="ask-view-button"]');
        
        // Classification should be pre-selected and locked
        const classificationValue = await page.inputValue('[data-testid="classification-select"]');
        expect(classificationValue).toBe('secret');
        
        const isDisabled = await page.isDisabled('[data-testid="classification-select"]');
        expect(isDisabled).toBe(true);
        
        await expect(page.locator('[data-testid="inherited-classification-notice"]')).toBeVisible();
      });

      await page.close();
      await context.close();
    });

    test('should handle data retention and purging based on classification', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Setup data retention policies', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.retentionPolicies = {
            'public': { retentionDays: 365, autoDelete: true },
            'internal': { retentionDays: 180, autoDelete: true },
            'confidential': { retentionDays: 90, autoDelete: false, approvalRequired: true },
            'secret': { retentionDays: 30, autoDelete: false, approvalRequired: true, auditRequired: true }
          };
        }, { users: mockUsers });

        // Mock retention policy API
        await page.route('**/api/retention/**', route => {
          route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              success: true,
              policies: window.retentionPolicies
            })
          });
        });
      });

      await test.step('Test retention policy display', async () => {
        await page.click('[data-testid="data-management"]');
        await page.click('[data-testid="retention-policies"]');
        
        await page.waitForSelector('[data-testid="retention-policy-table"]');
        
        // Verify retention periods are shown
        await expect(page.locator('[data-testid="public-retention"]')).toContainText('365 days');
        await expect(page.locator('[data-testid="internal-retention"]')).toContainText('180 days');
        await expect(page.locator('[data-testid="confidential-retention"]')).toContainText('90 days');
        await expect(page.locator('[data-testid="secret-retention"]')).toContainText('30 days');
        
        // Verify auto-delete indicators
        await expect(page.locator('[data-testid="public-auto-delete"]')).toContainText('Automatic');
        await expect(page.locator('[data-testid="confidential-auto-delete"]')).toContainText('Manual Approval');
        await expect(page.locator('[data-testid="secret-auto-delete"]')).toContainText('Manual + Audit');
      });

      await test.step('Test data expiration warnings', async () => {
        // Create sessions approaching expiration
        await page.evaluate(() => {
          window.mockExpiringData = [
            {
              id: 'session-expiring-001',
              title: 'Confidential Planning Session',
              classification: 'confidential',
              created: new Date(Date.now() - 85 * 24 * 60 * 60 * 1000), // 85 days ago
              expiresIn: 5
            },
            {
              id: 'session-expiring-002',
              title: 'Secret Strategy Discussion',
              classification: 'secret',
              created: new Date(Date.now() - 28 * 24 * 60 * 60 * 1000), // 28 days ago
              expiresIn: 2
            }
          ];
        });

        await page.click('[data-testid="data-expiration"]');
        await page.waitForSelector('[data-testid="expiring-data-list"]');
        
        // Should show expiration warnings
        await expect(page.locator('[data-testid="expiring-confidential-data"]')).toBeVisible();
        await expect(page.locator('[data-testid="expiring-secret-data"]')).toBeVisible();
        
        // Check urgency indicators
        await expect(page.locator('[data-testid="expires-in-5-days"]')).toHaveCSS('color', /orange/);
        await expect(page.locator('[data-testid="expires-in-2-days"]')).toHaveCSS('color', /red/);
      });

      await test.step('Test manual data purging approval workflow', async () => {
        // Initiate purge for confidential data
        await page.click('[data-testid="purge-confidential-data"]');
        await page.waitForSelector('[data-testid="purge-approval-modal"]');
        
        // Should require approval justification
        await expect(page.locator('[data-testid="purge-justification-required"]')).toBeVisible();
        await page.fill('[data-testid="purge-reason"]', 'Data retention period expired per company policy');
        
        // Should show data impact analysis
        await expect(page.locator('[data-testid="purge-impact-analysis"]')).toBeVisible();
        await expect(page.locator('[data-testid="affected-sessions-count"]')).toContainText('1 session');
        await expect(page.locator('[data-testid="affected-knowledge-count"]')).toContainText('0 knowledge entries');
        
        await page.click('[data-testid="request-purge-approval"]');
        await expect(page.locator('[data-testid="approval-request-submitted"]')).toBeVisible();
        
        // Secret data should require additional steps
        await page.click('[data-testid="purge-secret-data"]');
        await page.waitForSelector('[data-testid="secret-purge-modal"]');
        
        await expect(page.locator('[data-testid="dual-approval-required"]')).toBeVisible();
        await expect(page.locator('[data-testid="audit-trail-required"]')).toBeVisible();
        await expect(page.locator('[data-testid="legal-review-notice"]')).toBeVisible();
      });

      await page.close();
      await context.close();
    });
  });

  test.describe('Security Boundary Testing', () => {
    test('should prevent injection attacks and data manipulation', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test SQL injection prevention', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
        }, { users: mockUsers });

        // Mock API with injection detection
        await page.route('**/api/teams/search**', route => {
          const searchQuery = new URL(route.request().url()).searchParams.get('q');
          
          // Detect potential SQL injection patterns
          const sqlInjectionPatterns = [
            /'/,
            /;/,
            /--/,
            /\/\*/,
            /\*\//,
            /union/i,
            /select/i,
            /drop/i,
            /delete/i,
            /update/i,
            /insert/i
          ];
          
          const containsInjection = sqlInjectionPatterns.some(pattern => 
            pattern.test(searchQuery)
          );
          
          if (containsInjection) {
            route.fulfill({
              status: 400,
              body: JSON.stringify({
                error: 'Invalid search query detected',
                code: 'SECURITY_VIOLATION'
              })
            });
          } else {
            route.fulfill({
              status: 200,
              body: JSON.stringify({
                success: true,
                results: []
              })
            });
          }
        });

        // Attempt SQL injection in search
        await page.fill('[data-testid="team-search"]', "'; DROP TABLE teams; --");
        await page.press('[data-testid="team-search"]', 'Enter');
        
        await expect(page.locator('[data-testid="security-error"]')).toBeVisible();
        await expect(page.locator('[data-testid="error-message"]')).toContainText('Invalid search query detected');
      });

      await test.step('Test XSS prevention', async () => {
        // Attempt to inject script in team name
        await page.click('[data-testid="create-team"]');
        await page.fill('[data-testid="team-name"]', '<script>alert("XSS")</script>');
        await page.fill('[data-testid="team-description"]', '<img src="x" onerror="alert(\'XSS\')">');
        
        await page.click('[data-testid="create-team-button"]');
        
        // Should sanitize input
        await page.waitForSelector('[data-testid="team-created"]');
        
        const teamName = await page.textContent('[data-testid="created-team-name"]');
        expect(teamName).not.toContain('<script>');
        expect(teamName).not.toContain('alert');
        
        const teamDescription = await page.textContent('[data-testid="created-team-description"]');
        expect(teamDescription).not.toContain('<img');
        expect(teamDescription).not.toContain('onerror');
      });

      await test.step('Test CSRF protection', async () => {
        // Mock CSRF token validation
        await page.route('**/api/teams/**', route => {
          const csrfToken = route.request().headers()['x-csrf-token'];
          
          if (route.request().method() !== 'GET' && !csrfToken) {
            route.fulfill({
              status: 403,
              body: JSON.stringify({
                error: 'CSRF token missing',
                code: 'CSRF_PROTECTION'
              })
            });
          } else {
            route.continue();
          }
        });

        // Attempt request without CSRF token
        const csrfResult = await page.evaluate(async () => {
          try {
            const response = await fetch('/api/teams/team-t1-001', {
              method: 'DELETE'
              // No CSRF token header
            });
            return { status: response.status, success: response.ok };
          } catch (error) {
            return { error: error.message, success: false };
          }
        });

        expect(csrfResult.success).toBe(false);
        expect(csrfResult.status).toBe(403);
      });

      await test.step('Test authorization header tampering', async () => {
        // Mock authorization validation
        await page.route('**/api/**', route => {
          const authHeader = route.request().headers()['authorization'];
          
          if (authHeader && !authHeader.startsWith('Bearer ')) {
            route.fulfill({
              status: 401,
              body: JSON.stringify({
                error: 'Invalid authorization format'
              })
            });
          } else {
            route.continue();
          }
        });

        // Attempt with malformed auth header
        const authResult = await page.evaluate(async () => {
          try {
            const response = await fetch('/api/teams', {
              headers: {
                'Authorization': 'Malformed token-here'
              }
            });
            return { status: response.status, success: response.ok };
          } catch (error) {
            return { error: error.message, success: false };
          }
        });

        expect(authResult.success).toBe(false);
        expect(authResult.status).toBe(401);
      });

      await page.close();
      await context.close();
    });

    test('should handle concurrent access and race conditions', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Test concurrent team modification', async () => {
        // Setup both users as admins of same team
        await page1.goto('http://localhost:3000');
        await page1.evaluate((data) => {
          window.currentUser = data.users.tenant1Admin;
          window.currentTeam = data.teams.tenant1Team1;
        }, { users: mockUsers, teams: mockTeams });

        await page2.goto('http://localhost:3000');
        await page2.evaluate((data) => {
          window.currentUser = { ...data.users.tenant1Admin, id: 'user-t1-admin-002' };
          window.currentTeam = data.teams.tenant1Team1;
        }, { users: mockUsers, teams: mockTeams });

        // Mock concurrent modification detection
        let modificationCounter = 0;
        
        await page1.route('**/api/teams/team-t1-001**', route => {
          if (route.request().method() === 'PUT') {
            modificationCounter++;
            
            if (modificationCounter > 1) {
              route.fulfill({
                status: 409,
                body: JSON.stringify({
                  error: 'Concurrent modification detected',
                  code: 'CONFLICT'
                })
              });
            } else {
              route.fulfill({
                status: 200,
                body: JSON.stringify({ success: true })
              });
            }
          } else {
            route.continue();
          }
        });

        await page2.route('**/api/teams/team-t1-001**', route => {
          if (route.request().method() === 'PUT') {
            modificationCounter++;
            
            if (modificationCounter > 1) {
              route.fulfill({
                status: 409,
                body: JSON.stringify({
                  error: 'Concurrent modification detected',
                  code: 'CONFLICT'
                })
              });
            } else {
              route.fulfill({
                status: 200,
                body: JSON.stringify({ success: true })
              });
            }
          } else {
            route.continue();
          }
        });

        // Both users attempt to modify team simultaneously
        await Promise.all([
          (async () => {
            await page1.click('[data-testid="team-settings"]');
            await page1.click('[data-testid="edit-team-name"]');
            await page1.fill('[data-testid="team-name-input"]', 'Updated by Admin 1');
            await page1.click('[data-testid="save-team-name"]');
          })(),
          (async () => {
            await page2.click('[data-testid="team-settings"]');
            await page2.click('[data-testid="edit-team-name"]');
            await page2.fill('[data-testid="team-name-input"]', 'Updated by Admin 2');
            await page2.click('[data-testid="save-team-name"]');
          })()
        ]);

        // One should succeed, one should get conflict error
        const page1Success = await page1.locator('[data-testid="team-name-updated"]').isVisible();
        const page2Conflict = await page2.locator('[data-testid="conflict-error"]').isVisible();
        
        expect(page1Success || page2Conflict).toBe(true);
      });

      await test.step('Test optimistic locking', async () => {
        // Test version-based optimistic locking
        await page1.evaluate(() => {
          window.teamVersion = 1;
        });

        await page2.evaluate(() => {
          window.teamVersion = 1; // Same version
        });

        // Mock version checking
        await page1.route('**/api/teams/team-t1-001/version**', route => {
          const _requestBody = route.request().postDataJSON();
          const clientVersion = requestBody.version;
          
          if (clientVersion < 2) {
            route.fulfill({
              status: 409,
              body: JSON.stringify({
                error: 'Version conflict - team has been modified',
                currentVersion: 2,
                clientVersion: clientVersion
              })
            });
          } else {
            route.fulfill({
              status: 200,
              body: JSON.stringify({ success: true, newVersion: 3 })
            });
          }
        });

        // Attempt update with stale version
        await page1.click('[data-testid="team-settings"]');
        await page1.click('[data-testid="edit-team-description"]');
        await page1.fill('[data-testid="team-description-input"]', 'Updated description');
        await page1.click('[data-testid="save-team-description"]');

        // Should show version conflict
        await expect(page1.locator('[data-testid="version-conflict"]')).toBeVisible();
        await expect(page1.locator('[data-testid="reload-required"]')).toBeVisible();
      });

      await page1.close();
      await page2.close();
      await context1.close();
      await context2.close();
    });
  });
});