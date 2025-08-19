import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Complete Team Workflow End-to-End Tests
 * Tests the entire team lifecycle: creation → invitation → collaboration → management
 */

import { test, expect } from '@playwright/test';
const { 
  mockServices, 
  testDataGenerators, 
  assertionHelpers: _assertionHelpers, 
  performanceHelpers: _performanceHelpers 
} = require('../helpers/teamTestHelpers');

class TeamWorkflowTestSuite {
  constructor() {
    this.teamData = {};
    this.users = {};
    this.invitations = {};
    this.sessions = {};
  }

  async setupTestUsers() {
    this.users = {
      teamCreator: {
        id: 'user-creator-001',
        email: 'creator@mindstream.com',
        displayName: 'Team Creator',
        role: 'admin'
      },
      invitedMember: {
        id: 'user-member-002', 
        email: 'member@mindstream.com',
        displayName: 'Team Member',
        role: 'member'
      },
      collaborator: {
        id: 'user-collab-003',
        email: 'collab@mindstream.com', 
        displayName: 'Collaborator',
        role: 'member'
      },
      viewer: {
        id: 'user-viewer-004',
        email: 'viewer@mindstream.com',
        displayName: 'Team Viewer', 
        role: 'viewer'
      }
    };
  }

  async cleanupTestData() {
    // Clean up any test data created during tests
    if (this.teamData.id) {
      try {
        await this.mockTeamService.archiveTeam(this.teamData.id, this.users.teamCreator.id);
      } catch (error) {
        console.warn('Cleanup warning:', error.message);
      }
    }
  }
}

test.describe('Complete Team Workflow E2E Tests', () => {
  let testSuite;
  let page;
  let mockTeamService;
  let _mockCollaborationService;
  let _mockWebSocketService;

  test.beforeAll(async () => {
    testSuite = new TeamWorkflowTestSuite();
    await testSuite.setupTestUsers();
    
    // Initialize mock services
    mockTeamService = mockServices.createTeamService();
    mockCollaborationService = mockServices.createCollaborationService();
    mockWebSocketService = mockServices.createWebSocketService();
    
    testSuite.mockTeamService = mockTeamService;
  });

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    
    // Setup page context for team management
    await page.route('**/api/teams/**', route => {
      const url = route.request().url();
      const method = route.request().method();
      
      // Mock team API responses
      if (method === 'POST' && url.includes('/teams')) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: testDataGenerators.teamCreationData({ id: 'team-e2e-001' })
          })
        });
      } else if (method === 'GET' && url.includes('/teams/')) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: testDataGenerators.teamCreationData({ id: 'team-e2e-001' })
          })
        });
      } else {
        route.continue();
      }
    });

    // Navigate to application
    await page.goto('http://localhost:3000');
    await page.waitForLoadState('networkidle');
  });

  test.afterEach(async () => {
    await testSuite.cleanupTestData();
    await page.close();
  });

  test('Complete team workflow: creation to collaboration', async () => {
    // Step 1: Team Creation
    await test.step('Create new team', async () => {
      // Navigate to team creation
      await page.click('[data-testid="create-team-button"]');
      await page.waitForSelector('[data-testid="team-creation-form"]');
      
      // Fill team creation form
      await page.fill('[data-testid="team-name-input"]', 'E2E Test Team');
      await page.fill('[data-testid="team-description-input"]', 'Team created for E2E testing');
      await page.selectOption('[data-testid="billing-plan-select"]', 'pro');
      
      // Configure team settings
      await page.check('[data-testid="enable-real-time-collaboration"]');
      await page.check('[data-testid="enable-knowledge-base"]');
      await page.check('[data-testid="enable-session-sharing"]');
      
      // Submit team creation
      await page.click('[data-testid="create-team-submit"]');
      
      // Wait for team creation success
      await page.waitForSelector('[data-testid="team-creation-success"]');
      
      // Verify team dashboard loads
      await page.waitForSelector('[data-testid="team-dashboard"]');
      
      // Store team data
      const teamId = await page.getAttribute('[data-testid="team-dashboard"]', 'data-team-id');
      testSuite.teamData = { id: teamId, name: 'E2E Test Team' };
    });

    // Step 2: Member Invitation
    await test.step('Invite team members', async () => {
      // Navigate to member management
      await page.click('[data-testid="team-members-tab"]');
      await page.waitForSelector('[data-testid="team-members-panel"]');
      
      // Invite first member
      await page.click('[data-testid="invite-member-button"]');
      await page.waitForSelector('[data-testid="invitation-modal"]');
      
      await page.fill('[data-testid="invite-email-input"]', testSuite.users.invitedMember.email);
      await page.selectOption('[data-testid="invite-role-select"]', 'member');
      await page.fill('[data-testid="invite-message-input"]', 'Welcome to our team!');
      
      // Send invitation
      await page.click('[data-testid="send-invitation-button"]');
      await page.waitForSelector('[data-testid="invitation-success"]');
      
      // Verify invitation appears in pending list
      await page.waitForSelector(`[data-testid="pending-invitation-${testSuite.users.invitedMember.email}"]`);
      
      // Invite collaborator
      await page.click('[data-testid="invite-member-button"]');
      await page.fill('[data-testid="invite-email-input"]', testSuite.users.collaborator.email);
      await page.selectOption('[data-testid="invite-role-select"]', 'member');
      await page.click('[data-testid="send-invitation-button"]');
      await page.waitForSelector('[data-testid="invitation-success"]');
      
      // Invite viewer
      await page.click('[data-testid="invite-member-button"]');
      await page.fill('[data-testid="invite-email-input"]', testSuite.users.viewer.email);
      await page.selectOption('[data-testid="invite-role-select"]', 'viewer');
      await page.click('[data-testid="send-invitation-button"]');
      await page.waitForSelector('[data-testid="invitation-success"]');
    });

    // Step 3: Invitation Acceptance Simulation
    await test.step('Accept invitations', async () => {
      // Simulate member accepting invitation
      await page.evaluate((userData) => {
        // Mock invitation acceptance
        window.mockInvitationAcceptance = {
          userId: userData.id,
          email: userData.email,
          accepted: true
        };
      }, testSuite.users.invitedMember);
      
      // Trigger acceptance event
      await page.click('[data-testid="simulate-invitation-acceptance"]');
      
      // Wait for member to appear in active members list
      await page.waitForSelector(`[data-testid="team-member-${testSuite.users.invitedMember.id}"]`);
      
      // Verify member role badge
      const memberRole = await page.textContent(`[data-testid="member-role-${testSuite.users.invitedMember.id}"]`);
      expect(memberRole).toBe('Member');
      
      // Accept collaborator invitation
      await page.evaluate((userData) => {
        window.mockInvitationAcceptance = {
          userId: userData.id,
          email: userData.email, 
          accepted: true
        };
      }, testSuite.users.collaborator);
      
      await page.click('[data-testid="simulate-invitation-acceptance"]');
      await page.waitForSelector(`[data-testid="team-member-${testSuite.users.collaborator.id}"]`);
    });

    // Step 4: Team Collaboration Setup
    await test.step('Initialize collaboration features', async () => {
      // Enable real-time collaboration
      await page.click('[data-testid="team-settings-tab"]');
      await page.waitForSelector('[data-testid="team-settings-panel"]');
      
      // Verify collaboration features are enabled
      const realtimeEnabled = await page.isChecked('[data-testid="real-time-collaboration-toggle"]');
      expect(realtimeEnabled).toBe(true);
      
      const knowledgeBaseEnabled = await page.isChecked('[data-testid="knowledge-base-toggle"]');
      expect(knowledgeBaseEnabled).toBe(true);
      
      // Test WebSocket connection for collaboration
      await page.evaluate(() => {
        return new Promise((resolve) => {
          if (window.teamWebSocket) {
            window.teamWebSocket.onopen = () => resolve(true);
          } else {
            resolve(false);
          }
        });
      });
    });

    // Step 5: Team Session Creation and Sharing
    await test.step('Create and share team session', async () => {
      // Navigate to Ask view with team context
      await page.click('[data-testid="ask-view-button"]');
      await page.waitForSelector('[data-testid="ask-interface"]');
      
      // Verify team context is active
      const teamContext = await page.textContent('[data-testid="current-team-context"]');
      expect(teamContext).toContain('E2E Test Team');
      
      // Enable team sharing for session
      await page.check('[data-testid="share-with-team-toggle"]');
      
      // Ask a question
      await page.fill('[data-testid="ask-input"]', 'What are our team goals for this quarter?');
      await page.click('[data-testid="ask-submit"]');
      
      // Wait for response
      await page.waitForSelector('[data-testid="ask-response"]');
      
      // Verify team sharing indicator
      await page.waitForSelector('[data-testid="shared-with-team-indicator"]');
      
      // Check that session appears in team activity
      await page.click('[data-testid="team-dashboard-tab"]');
      await page.waitForSelector('[data-testid="recent-team-activity"]');
      
      const activityItems = await page.locator('[data-testid^="activity-item-"]').count();
      expect(activityItems).toBeGreaterThan(0);
    });

    // Step 6: Collaborative Note-Taking
    await test.step('Test collaborative notes feature', async () => {
      // Navigate to Listen view
      await page.click('[data-testid="listen-view-button"]');
      await page.waitForSelector('[data-testid="listen-interface"]');
      
      // Enable collaborative notes
      await page.check('[data-testid="collaborative-notes-toggle"]');
      
      // Start listening session
      await page.click('[data-testid="start-listening"]');
      await page.waitForSelector('[data-testid="listening-active"]');
      
      // Simulate real-time note collaboration
      await page.evaluate(() => {
        // Mock collaborative editing
        window.collaborativeNotes = {
          content: 'Initial meeting notes',
          collaborators: ['user-member-002', 'user-collab-003'],
          realTimeEdits: true
        };
      });
      
      // Verify collaborative notes interface
      await page.waitForSelector('[data-testid="collaborative-notes-editor"]');
      
      // Test real-time cursor presence
      const collaboratorCursors = await page.locator('[data-testid^="collaborator-cursor-"]').count();
      expect(collaboratorCursors).toBeGreaterThanOrEqual(1);
      
      // Stop listening session
      await page.click('[data-testid="stop-listening"]');
      await page.waitForSelector('[data-testid="session-summary"]');
    });

    // Step 7: Permission Testing
    await test.step('Test role-based permissions', async () => {
      // Test admin permissions
      await page.click('[data-testid="team-settings-tab"]');
      
      // Admin should see all management options
      await expect(page.locator('[data-testid="invite-member-button"]')).toBeVisible();
      await expect(page.locator('[data-testid="team-settings-edit"]')).toBeVisible();
      await expect(page.locator('[data-testid="member-role-management"]')).toBeVisible();
      
      // Simulate switching to member view
      await page.evaluate((memberData) => {
        window.currentUser = memberData;
      }, testSuite.users.invitedMember);
      
      await page.reload();
      await page.waitForLoadState('networkidle');
      
      // Member should have limited permissions
      await expect(page.locator('[data-testid="team-settings-edit"]')).not.toBeVisible();
      await expect(page.locator('[data-testid="member-role-management"]')).not.toBeVisible();
      
      // But should see team content
      await expect(page.locator('[data-testid="team-dashboard"]')).toBeVisible();
      await expect(page.locator('[data-testid="team-activity-feed"]')).toBeVisible();
    });

    // Step 8: Knowledge Base Integration
    await test.step('Test team knowledge base', async () => {
      // Navigate to knowledge base
      await page.click('[data-testid="knowledge-base-tab"]');
      await page.waitForSelector('[data-testid="knowledge-base-panel"]');
      
      // Create knowledge entry
      await page.click('[data-testid="create-knowledge-entry"]');
      await page.waitForSelector('[data-testid="knowledge-entry-form"]');
      
      await page.fill('[data-testid="knowledge-title"]', 'Team Processes');
      await page.fill('[data-testid="knowledge-content"]', 'Our team follows agile methodologies...');
      await page.selectOption('[data-testid="knowledge-visibility"]', 'team');
      
      await page.click('[data-testid="save-knowledge-entry"]');
      await page.waitForSelector('[data-testid="knowledge-entry-success"]');
      
      // Verify entry appears in team knowledge base
      await page.waitForSelector('[data-testid="knowledge-entry-Team Processes"]');
      
      // Test knowledge search
      await page.fill('[data-testid="knowledge-search"]', 'agile');
      await page.press('[data-testid="knowledge-search"]', 'Enter');
      
      await page.waitForSelector('[data-testid="knowledge-search-results"]');
      const searchResults = await page.locator('[data-testid^="knowledge-result-"]').count();
      expect(searchResults).toBeGreaterThan(0);
    });

    // Step 9: Team Analytics and Activity
    await test.step('Verify team analytics and activity tracking', async () => {
      // Navigate to team analytics
      await page.click('[data-testid="team-analytics-tab"]');
      await page.waitForSelector('[data-testid="team-analytics-panel"]');
      
      // Verify analytics data
      await page.waitForSelector('[data-testid="member-activity-chart"]');
      await page.waitForSelector('[data-testid="session-statistics"]');
      await page.waitForSelector('[data-testid="collaboration-metrics"]');
      
      // Check activity timeline
      const activityTimeline = await page.locator('[data-testid^="timeline-event-"]').count();
      expect(activityTimeline).toBeGreaterThan(0);
      
      // Verify member contribution stats
      await page.waitForSelector('[data-testid="member-contributions"]');
      
      const memberContributions = await page.locator('[data-testid^="member-contribution-"]').count();
      expect(memberContributions).toBeGreaterThanOrEqual(2); // Creator + members
    });

    // Step 10: Team Settings Management
    await test.step('Test comprehensive team settings', async () => {
      // Return to admin view for settings management
      await page.evaluate((creatorData) => {
        window.currentUser = creatorData;
      }, testSuite.users.teamCreator);
      
      await page.reload();
      await page.waitForLoadState('networkidle');
      
      await page.click('[data-testid="team-settings-tab"]');
      await page.waitForSelector('[data-testid="team-settings-panel"]');
      
      // Test team name update
      await page.click('[data-testid="edit-team-name"]');
      await page.fill('[data-testid="team-name-input"]', 'Updated E2E Test Team');
      await page.click('[data-testid="save-team-name"]');
      await page.waitForSelector('[data-testid="team-name-updated"]');
      
      // Test feature flag toggles
      await page.uncheck('[data-testid="ai-provider-sharing-toggle"]');
      await page.waitForSelector('[data-testid="settings-saved"]');
      
      // Test data retention settings
      await page.selectOption('[data-testid="data-retention-select"]', '30');
      await page.waitForSelector('[data-testid="settings-saved"]');
      
      // Test team archival preparation (don't actually archive)
      await page.click('[data-testid="advanced-settings-tab"]');
      await expect(page.locator('[data-testid="archive-team-section"]')).toBeVisible();
    });

    // Performance verification
    const performanceMetrics = await page.evaluate(() => {
      return {
        navigationTiming: performance.getEntriesByType('navigation')[0],
        resourceTiming: performance.getEntriesByType('resource').length,
        memoryInfo: performance.memory ? {
          usedJSHeapSize: performance.memory.usedJSHeapSize,
          totalJSHeapSize: performance.memory.totalJSHeapSize
        } : null
      };
    });

    // Verify acceptable performance
    if (performanceMetrics.navigationTiming) {
      const loadTime = performanceMetrics.navigationTiming.loadEventEnd - 
                      performanceMetrics.navigationTiming.navigationStart;
      expect(loadTime).toBeLessThan(5000); // Less than 5 seconds
    }
  });

  test('Team workflow with error scenarios', async () => {
    await test.step('Handle team creation validation errors', async () => {
      await page.click('[data-testid="create-team-button"]');
      await page.waitForSelector('[data-testid="team-creation-form"]');
      
      // Try to submit with empty name
      await page.click('[data-testid="create-team-submit"]');
      await page.waitForSelector('[data-testid="validation-error"]');
      
      const errorMessage = await page.textContent('[data-testid="validation-error"]');
      expect(errorMessage).toContain('Team name is required');
      
      // Try with name too long
      await page.fill('[data-testid="team-name-input"]', 'a'.repeat(300));
      await page.click('[data-testid="create-team-submit"]');
      await page.waitForSelector('[data-testid="validation-error"]');
    });

    await test.step('Handle invitation errors', async () => {
      // Setup a team first
      await page.fill('[data-testid="team-name-input"]', 'Error Test Team');
      await page.click('[data-testid="create-team-submit"]');
      await page.waitForSelector('[data-testid="team-dashboard"]');
      
      // Navigate to member management
      await page.click('[data-testid="team-members-tab"]');
      await page.click('[data-testid="invite-member-button"]');
      
      // Try invalid email
      await page.fill('[data-testid="invite-email-input"]', 'invalid-email');
      await page.click('[data-testid="send-invitation-button"]');
      await page.waitForSelector('[data-testid="invitation-error"]');
      
      // Try duplicate invitation
      await page.fill('[data-testid="invite-email-input"]', 'valid@example.com');
      await page.click('[data-testid="send-invitation-button"]');
      await page.waitForSelector('[data-testid="invitation-success"]');
      
      // Try to invite same email again
      await page.click('[data-testid="invite-member-button"]');
      await page.fill('[data-testid="invite-email-input"]', 'valid@example.com');
      await page.click('[data-testid="send-invitation-button"]');
      await page.waitForSelector('[data-testid="invitation-error"]');
    });

    await test.step('Handle permission errors', async () => {
      // Simulate member trying admin actions
      await page.evaluate(() => {
        window.currentUser = { id: 'member-001', role: 'member' };
      });
      
      await page.reload();
      await page.waitForLoadState('networkidle');
      
      // Try to access team settings
      const settingsVisible = await page.locator('[data-testid="team-settings-edit"]').isVisible();
      expect(settingsVisible).toBe(false);
      
      // Try to invite members
      const inviteVisible = await page.locator('[data-testid="invite-member-button"]').isVisible();
      expect(inviteVisible).toBe(false);
    });
  });

  test('Team workflow performance benchmarks', async () => {
    const workflows = [
      {
        name: 'Team Creation',
        action: async () => {
          await page.click('[data-testid="create-team-button"]');
          await page.fill('[data-testid="team-name-input"]', 'Performance Test Team');
          await page.click('[data-testid="create-team-submit"]');
          await page.waitForSelector('[data-testid="team-dashboard"]');
        },
        maxTime: 3000
      },
      {
        name: 'Member Invitation',
        action: async () => {
          await page.click('[data-testid="team-members-tab"]');
          await page.click('[data-testid="invite-member-button"]');
          await page.fill('[data-testid="invite-email-input"]', 'perf@test.com');
          await page.click('[data-testid="send-invitation-button"]');
          await page.waitForSelector('[data-testid="invitation-success"]');
        },
        maxTime: 2000
      },
      {
        name: 'Team Dashboard Load',
        action: async () => {
          await page.click('[data-testid="team-dashboard-tab"]');
          await page.waitForSelector('[data-testid="team-analytics-panel"]');
        },
        maxTime: 1500
      }
    ];

    for (const workflow of workflows) {
      await test.step(`Performance test: ${workflow.name}`, async () => {
        const start = Date.now();
        await workflow.action();
        const duration = Date.now() - start;
        
        expect(duration).toBeLessThan(workflow.maxTime);
        console.log(`${workflow.name} completed in ${duration}ms`);
      });
    }
  });
});