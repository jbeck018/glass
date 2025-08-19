import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Team UI Integration End-to-End Tests
 * Tests all team management UI components and their interactions
 */

import { test, expect } from '@playwright/test';
const { 
  mockServices: _mockServices, 
  testDataGenerators, 
  assertionHelpers: _assertionHelpers 
} = require('../helpers/teamTestHelpers');

test.describe('Team UI Integration Tests', () => {
  let page;
  let mockData;

  test.beforeAll(async () => {
    mockData = {
      team: testDataGenerators.teamCreationData({
        id: 'team-ui-001',
        name: 'UI Test Team',
        member_count: 5,
        created_at: new Date().toISOString()
      }),
      members: [
        { id: 'user-1', role: 'admin', display_name: 'Admin User', email: 'admin@test.com' },
        { id: 'user-2', role: 'member', display_name: 'Member User', email: 'member@test.com' },
        { id: 'user-3', role: 'viewer', display_name: 'Viewer User', email: 'viewer@test.com' }
      ],
      activity: [
        { type: 'session', title: 'Team Meeting', user_name: 'Admin User', created_at: new Date() },
        { type: 'member', title: 'Member User', action: 'joined', created_at: new Date() }
      ]
    };
  });

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    
    // Mock API responses for UI testing
    await page.route('**/api/teams/**', route => {
      const url = route.request().url();
      const method = route.request().method();
      
      if (url.includes('/teams/team-ui-001') && method === 'GET') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              ...mockData.team,
              members: mockData.members,
              stats: { member_count: 3, session_count: 15, knowledge_count: 8 },
              recentActivity: mockData.activity
            }
          })
        });
      } else if (url.includes('/teams') && method === 'POST') {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: mockData.team
          })
        });
      } else {
        route.continue();
      }
    });

    await page.goto('http://localhost:3000');
    await page.waitForLoadState('networkidle');
  });

  test.afterEach(async () => {
    await page.close();
  });

  test.describe('Team Creation Wizard UI', () => {
    test('should display complete team creation wizard', async () => {
      await page.click('[data-testid="create-team-button"]');
      await page.waitForSelector('[data-testid="team-creation-wizard"]');

      // Step 1: Basic Information
      await test.step('Basic team information step', async () => {
        await expect(page.locator('[data-testid="wizard-step-1"]')).toHaveClass(/active/);
        
        // Check all required fields are present
        await expect(page.locator('[data-testid="team-name-input"]')).toBeVisible();
        await expect(page.locator('[data-testid="team-description-input"]')).toBeVisible();
        await expect(page.locator('[data-testid="team-slug-input"]')).toBeVisible();
        
        // Test auto-slug generation
        await page.fill('[data-testid="team-name-input"]', 'My Awesome Team');
        await page.blur('[data-testid="team-name-input"]');
        
        const slugValue = await page.inputValue('[data-testid="team-slug-input"]');
        expect(slugValue).toBe('my-awesome-team');
        
        // Test validation
        await page.fill('[data-testid="team-name-input"]', '');
        await page.click('[data-testid="wizard-next-button"]');
        await expect(page.locator('[data-testid="name-error"]')).toBeVisible();
        
        // Fill valid data and proceed
        await page.fill('[data-testid="team-name-input"]', 'UI Test Team');
        await page.fill('[data-testid="team-description-input"]', 'Team for UI testing');
        await page.click('[data-testid="wizard-next-button"]');
      });

      // Step 2: Billing Plan
      await test.step('Billing plan selection step', async () => {
        await expect(page.locator('[data-testid="wizard-step-2"]')).toHaveClass(/active/);
        
        // Check billing plan options
        await expect(page.locator('[data-testid="plan-starter"]')).toBeVisible();
        await expect(page.locator('[data-testid="plan-pro"]')).toBeVisible();
        await expect(page.locator('[data-testid="plan-enterprise"]')).toBeVisible();
        
        // Test plan selection with feature comparison
        await page.click('[data-testid="plan-pro"]');
        await expect(page.locator('[data-testid="plan-pro"]')).toHaveClass(/selected/);
        
        // Verify feature list updates
        await expect(page.locator('[data-testid="feature-real-time-collaboration"]')).toBeVisible();
        await expect(page.locator('[data-testid="feature-advanced-analytics"]')).toBeVisible();
        
        await page.click('[data-testid="wizard-next-button"]');
      });

      // Step 3: Team Settings
      await test.step('Team settings configuration step', async () => {
        await expect(page.locator('[data-testid="wizard-step-3"]')).toHaveClass(/active/);
        
        // Check all setting toggles
        await expect(page.locator('[data-testid="session-sharing-toggle"]')).toBeVisible();
        await expect(page.locator('[data-testid="ai-provider-sharing-toggle"]')).toBeVisible();
        await expect(page.locator('[data-testid="knowledge-base-toggle"]')).toBeVisible();
        await expect(page.locator('[data-testid="real-time-collaboration-toggle"]')).toBeVisible();
        
        // Test toggle interactions
        await page.check('[data-testid="session-sharing-toggle"]');
        await page.check('[data-testid="knowledge-base-toggle"]');
        
        // Test advanced settings accordion
        await page.click('[data-testid="advanced-settings-toggle"]');
        await expect(page.locator('[data-testid="data-retention-select"]')).toBeVisible();
        await expect(page.locator('[data-testid="custom-branding-section"]')).toBeVisible();
        
        await page.click('[data-testid="wizard-next-button"]');
      });

      // Step 4: Review and Create
      await test.step('Review and create step', async () => {
        await expect(page.locator('[data-testid="wizard-step-4"]')).toHaveClass(/active/);
        
        // Verify summary information
        await expect(page.locator('[data-testid="review-team-name"]')).toContainText('UI Test Team');
        await expect(page.locator('[data-testid="review-billing-plan"]')).toContainText('Pro');
        
        // Check enabled features summary
        await expect(page.locator('[data-testid="review-features"]')).toContainText('Session Sharing');
        await expect(page.locator('[data-testid="review-features"]')).toContainText('Knowledge Base');
        
        // Test back navigation
        await page.click('[data-testid="wizard-back-button"]');
        await expect(page.locator('[data-testid="wizard-step-3"]')).toHaveClass(/active/);
        
        // Return to review and create
        await page.click('[data-testid="wizard-next-button"]');
        await page.click('[data-testid="create-team-final-button"]');
        
        // Verify creation success
        await page.waitForSelector('[data-testid="team-creation-success"]');
        await expect(page.locator('[data-testid="success-message"]')).toContainText('Team created successfully');
      });
    });

    test('should handle wizard navigation and validation', async () => {
      await page.click('[data-testid="create-team-button"]');
      
      // Test wizard progress indicator
      await expect(page.locator('[data-testid="wizard-progress"]')).toBeVisible();
      await expect(page.locator('[data-testid="step-indicator-1"]')).toHaveClass(/active/);
      
      // Test step validation prevents proceeding
      await page.click('[data-testid="wizard-next-button"]');
      await expect(page.locator('[data-testid="wizard-step-1"]')).toHaveClass(/active/);
      
      // Fill minimum required data
      await page.fill('[data-testid="team-name-input"]', 'Test Team');
      await page.click('[data-testid="wizard-next-button"]');
      
      // Verify progress updated
      await expect(page.locator('[data-testid="step-indicator-2"]')).toHaveClass(/active/);
      
      // Test cancel workflow
      await page.click('[data-testid="wizard-cancel-button"]');
      await expect(page.locator('[data-testid="cancel-confirmation-modal"]')).toBeVisible();
      
      await page.click('[data-testid="cancel-confirm-button"]');
      await expect(page.locator('[data-testid="team-creation-wizard"]')).not.toBeVisible();
    });
  });

  test.describe('Team Dashboard UI', () => {
    test('should display comprehensive team dashboard', async () => {
      // Navigate to existing team
      await page.click('[data-testid="team-selector"]');
      await page.click('[data-testid="team-option-team-ui-001"]');
      await page.waitForSelector('[data-testid="team-dashboard"]');

      await test.step('Dashboard header and navigation', async () => {
        // Check team header information
        await expect(page.locator('[data-testid="team-name-display"]')).toContainText('UI Test Team');
        await expect(page.locator('[data-testid="team-member-count"]')).toContainText('3 members');
        
        // Check navigation tabs
        await expect(page.locator('[data-testid="dashboard-tab"]')).toHaveClass(/active/);
        await expect(page.locator('[data-testid="members-tab"]')).toBeVisible();
        await expect(page.locator('[data-testid="settings-tab"]')).toBeVisible();
        await expect(page.locator('[data-testid="analytics-tab"]')).toBeVisible();
        
        // Test team actions dropdown
        await page.click('[data-testid="team-actions-menu"]');
        await expect(page.locator('[data-testid="edit-team-action"]')).toBeVisible();
        await expect(page.locator('[data-testid="team-settings-action"]')).toBeVisible();
        await expect(page.locator('[data-testid="invite-members-action"]')).toBeVisible();
      });

      await test.step('Dashboard widgets and metrics', async () => {
        // Check stats widgets
        await expect(page.locator('[data-testid="members-widget"]')).toBeVisible();
        await expect(page.locator('[data-testid="sessions-widget"]')).toBeVisible();
        await expect(page.locator('[data-testid="knowledge-widget"]')).toBeVisible();
        
        // Verify stats values
        await expect(page.locator('[data-testid="members-count"]')).toContainText('3');
        await expect(page.locator('[data-testid="sessions-count"]')).toContainText('15');
        await expect(page.locator('[data-testid="knowledge-count"]')).toContainText('8');
        
        // Test widget interactions
        await page.click('[data-testid="members-widget"]');
        await expect(page.locator('[data-testid="members-tab"]')).toHaveClass(/active/);
        
        // Return to dashboard
        await page.click('[data-testid="dashboard-tab"]');
      });

      await test.step('Recent activity feed', async () => {
        await expect(page.locator('[data-testid="activity-feed"]')).toBeVisible();
        
        // Check activity items
        await expect(page.locator('[data-testid="activity-item-session"]')).toBeVisible();
        await expect(page.locator('[data-testid="activity-item-member"]')).toBeVisible();
        
        // Test activity item interactions
        await page.hover('[data-testid="activity-item-session"]');
        await expect(page.locator('[data-testid="activity-details-tooltip"]')).toBeVisible();
        
        // Test activity filtering
        await page.click('[data-testid="activity-filter-button"]');
        await page.click('[data-testid="filter-sessions-only"]');
        
        // Verify filtering works
        await expect(page.locator('[data-testid="activity-item-member"]')).not.toBeVisible();
        await expect(page.locator('[data-testid="activity-item-session"]')).toBeVisible();
      });

      await test.step('Quick actions panel', async () => {
        await expect(page.locator('[data-testid="quick-actions-panel"]')).toBeVisible();
        
        // Check quick action buttons
        await expect(page.locator('[data-testid="quick-invite-member"]')).toBeVisible();
        await expect(page.locator('[data-testid="quick-create-session"]')).toBeVisible();
        await expect(page.locator('[data-testid="quick-add-knowledge"]')).toBeVisible();
        
        // Test quick invite
        await page.click('[data-testid="quick-invite-member"]');
        await expect(page.locator('[data-testid="quick-invite-modal"]')).toBeVisible();
        
        await page.fill('[data-testid="quick-invite-email"]', 'newmember@test.com');
        await page.click('[data-testid="quick-invite-send"]');
        await expect(page.locator('[data-testid="invite-success-notification"]')).toBeVisible();
      });
    });

    test('should handle responsive dashboard layout', async () => {
      // Test desktop layout
      await page.setViewportSize({ width: 1200, height: 800 });
      await page.reload();
      await page.waitForLoadState('networkidle');
      
      await expect(page.locator('[data-testid="dashboard-sidebar"]')).toBeVisible();
      await expect(page.locator('[data-testid="dashboard-main-content"]')).toBeVisible();
      
      // Test tablet layout
      await page.setViewportSize({ width: 768, height: 1024 });
      await page.waitForTimeout(500); // Allow layout to adjust
      
      await expect(page.locator('[data-testid="mobile-team-menu"]')).toBeVisible();
      
      // Test mobile layout
      await page.setViewportSize({ width: 375, height: 667 });
      await page.waitForTimeout(500);
      
      // Check mobile navigation
      await page.click('[data-testid="mobile-menu-toggle"]');
      await expect(page.locator('[data-testid="mobile-navigation-menu"]')).toBeVisible();
      
      // Test mobile dashboard cards stack vertically
      const dashboardCards = page.locator('[data-testid^="stats-card-"]');
      const cardCount = await dashboardCards.count();
      
      for (let i = 0; i < cardCount; i++) {
        await expect(dashboardCards.nth(i)).toBeVisible();
      }
    });
  });

  test.describe('Team Member Management UI', () => {
    test('should display and manage team members', async () => {
      await page.click('[data-testid="team-selector"]');
      await page.click('[data-testid="team-option-team-ui-001"]');
      await page.click('[data-testid="members-tab"]');
      await page.waitForSelector('[data-testid="members-panel"]');

      await test.step('Member list display', async () => {
        // Check member list layout
        await expect(page.locator('[data-testid="members-grid"]')).toBeVisible();
        
        // Verify member cards
        for (const member of mockData.members) {
          await expect(page.locator(`[data-testid="member-card-${member.id}"]`)).toBeVisible();
          await expect(page.locator(`[data-testid="member-name-${member.id}"]`)).toContainText(member.display_name);
          await expect(page.locator(`[data-testid="member-role-${member.id}"]`)).toContainText(member.role);
        }
        
        // Test member search
        await page.fill('[data-testid="member-search"]', 'Admin');
        await page.waitForTimeout(300); // Debounce
        
        await expect(page.locator('[data-testid="member-card-user-1"]')).toBeVisible();
        await expect(page.locator('[data-testid="member-card-user-2"]')).not.toBeVisible();
        
        // Clear search
        await page.fill('[data-testid="member-search"]', '');
        await page.waitForTimeout(300);
      });

      await test.step('Member role management', async () => {
        // Test role change for member
        await page.click('[data-testid="member-actions-user-2"]');
        await page.click('[data-testid="change-role-action"]');
        
        await expect(page.locator('[data-testid="role-change-modal"]')).toBeVisible();
        await expect(page.locator('[data-testid="current-role-display"]')).toContainText('member');
        
        // Change role
        await page.selectOption('[data-testid="new-role-select"]', 'admin');
        await page.fill('[data-testid="role-change-reason"]', 'Promotion to help with team management');
        await page.click('[data-testid="confirm-role-change"]');
        
        await expect(page.locator('[data-testid="role-change-success"]')).toBeVisible();
        await expect(page.locator('[data-testid="member-role-user-2"]')).toContainText('admin');
      });

      await test.step('Member removal workflow', async () => {
        // Test member removal
        await page.click('[data-testid="member-actions-user-3"]');
        await page.click('[data-testid="remove-member-action"]');
        
        await expect(page.locator('[data-testid="remove-member-modal"]')).toBeVisible();
        
        // Check warning messages
        await expect(page.locator('[data-testid="removal-warning"]')).toContainText('This action cannot be undone');
        
        // Test cancellation
        await page.click('[data-testid="cancel-removal"]');
        await expect(page.locator('[data-testid="remove-member-modal"]')).not.toBeVisible();
        
        // Actually remove member
        await page.click('[data-testid="member-actions-user-3"]');
        await page.click('[data-testid="remove-member-action"]');
        await page.fill('[data-testid="removal-reason"]', 'No longer with company');
        await page.click('[data-testid="confirm-removal"]');
        
        await expect(page.locator('[data-testid="member-removal-success"]')).toBeVisible();
        await expect(page.locator('[data-testid="member-card-user-3"]')).not.toBeVisible();
      });

      await test.step('Bulk member operations', async () => {
        // Test bulk selection
        await page.check('[data-testid="select-all-members"]');
        
        const selectedMembers = await page.locator('[data-testid^="member-checkbox-"]:checked').count();
        expect(selectedMembers).toBeGreaterThan(0);
        
        // Check bulk actions appear
        await expect(page.locator('[data-testid="bulk-actions-toolbar"]')).toBeVisible();
        await expect(page.locator('[data-testid="bulk-export-button"]')).toBeVisible();
        await expect(page.locator('[data-testid="bulk-role-change-button"]')).toBeVisible();
        
        // Test bulk export
        await page.click('[data-testid="bulk-export-button"]');
        await expect(page.locator('[data-testid="export-options-modal"]')).toBeVisible();
        
        await page.click('[data-testid="export-csv-button"]');
        // Note: File download testing would require additional setup
      });
    });

    test('should handle member invitation UI', async () => {
      await page.click('[data-testid="members-tab"]');
      await page.click('[data-testid="invite-new-member"]');
      
      await test.step('Single member invitation', async () => {
        await expect(page.locator('[data-testid="invitation-modal"]')).toBeVisible();
        
        // Test form validation
        await page.click('[data-testid="send-invitation"]');
        await expect(page.locator('[data-testid="email-required-error"]')).toBeVisible();
        
        // Fill valid invitation
        await page.fill('[data-testid="invite-email"]', 'newuser@test.com');
        await page.selectOption('[data-testid="invite-role"]', 'member');
        await page.fill('[data-testid="invite-message"]', 'Welcome to our team!');
        
        // Test invitation preview
        await page.click('[data-testid="preview-invitation"]');
        await expect(page.locator('[data-testid="invitation-preview"]')).toBeVisible();
        await expect(page.locator('[data-testid="preview-recipient"]')).toContainText('newuser@test.com');
        
        await page.click('[data-testid="send-invitation"]');
        await expect(page.locator('[data-testid="invitation-sent-success"]')).toBeVisible();
      });

      await test.step('Bulk member invitation', async () => {
        await page.click('[data-testid="invite-new-member"]');
        await page.click('[data-testid="bulk-invite-tab"]');
        
        // Test CSV upload
        await expect(page.locator('[data-testid="csv-upload-area"]')).toBeVisible();
        
        // Test manual entry
        await page.click('[data-testid="manual-entry-tab"]');
        
        const bulkEmails = 'user1@test.com\nuser2@test.com\nuser3@test.com';
        await page.fill('[data-testid="bulk-emails-textarea"]', bulkEmails);
        
        // Test email validation
        await page.blur('[data-testid="bulk-emails-textarea"]');
        await expect(page.locator('[data-testid="valid-emails-count"]')).toContainText('3 valid emails');
        
        // Test role assignment for bulk
        await page.selectOption('[data-testid="bulk-role-select"]', 'member');
        await page.click('[data-testid="send-bulk-invitations"]');
        
        await expect(page.locator('[data-testid="bulk-invitation-progress"]')).toBeVisible();
        await page.waitForSelector('[data-testid="bulk-invitation-complete"]');
        
        await expect(page.locator('[data-testid="bulk-success-count"]')).toContainText('3 invitations sent');
      });

      await test.step('Invitation management', async () => {
        await page.click('[data-testid="pending-invitations-tab"]');
        
        // Check pending invitations list
        await expect(page.locator('[data-testid="pending-invitations-list"]')).toBeVisible();
        
        // Test invitation actions
        await page.click('[data-testid="invitation-actions-1"]');
        await expect(page.locator('[data-testid="resend-invitation"]')).toBeVisible();
        await expect(page.locator('[data-testid="cancel-invitation"]')).toBeVisible();
        
        // Test resend invitation
        await page.click('[data-testid="resend-invitation"]');
        await expect(page.locator('[data-testid="invitation-resent"]')).toBeVisible();
        
        // Test cancel invitation
        await page.click('[data-testid="invitation-actions-1"]');
        await page.click('[data-testid="cancel-invitation"]');
        await page.click('[data-testid="confirm-cancel-invitation"]');
        
        await expect(page.locator('[data-testid="invitation-cancelled"]')).toBeVisible();
      });
    });
  });

  test.describe('Team Settings UI', () => {
    test('should display comprehensive team settings', async () => {
      await page.click('[data-testid="team-selector"]');
      await page.click('[data-testid="team-option-team-ui-001"]');
      await page.click('[data-testid="settings-tab"]');
      await page.waitForSelector('[data-testid="team-settings-panel"]');

      await test.step('General settings section', async () => {
        await expect(page.locator('[data-testid="general-settings-section"]')).toBeVisible();
        
        // Test team name editing
        await page.click('[data-testid="edit-team-name"]');
        await expect(page.locator('[data-testid="team-name-input"]')).toBeVisible();
        
        await page.fill('[data-testid="team-name-input"]', 'Updated UI Test Team');
        await page.click('[data-testid="save-team-name"]');
        await expect(page.locator('[data-testid="team-name-updated"]')).toBeVisible();
        
        // Test team description editing
        await page.click('[data-testid="edit-team-description"]');
        await page.fill('[data-testid="team-description-input"]', 'Updated description for UI testing');
        await page.click('[data-testid="save-team-description"]');
        
        // Test team slug editing
        await page.click('[data-testid="edit-team-slug"]');
        await page.fill('[data-testid="team-slug-input"]', 'updated-ui-test-team');
        await page.click('[data-testid="save-team-slug"]');
      });

      await test.step('Privacy and sharing settings', async () => {
        await page.click('[data-testid="privacy-settings-accordion"]');
        await expect(page.locator('[data-testid="privacy-settings-content"]')).toBeVisible();
        
        // Test session sharing settings
        await expect(page.locator('[data-testid="session-sharing-section"]')).toBeVisible();
        
        await page.selectOption('[data-testid="default-session-sharing"]', 'team');
        await expect(page.locator('[data-testid="sharing-updated"]')).toBeVisible();
        
        // Test AI provider sharing
        await page.uncheck('[data-testid="ai-provider-sharing-toggle"]');
        await expect(page.locator('[data-testid="provider-sharing-disabled"]')).toBeVisible();
        
        // Test external sharing controls
        await page.check('[data-testid="allow-external-sharing"]');
        await expect(page.locator('[data-testid="external-sharing-warning"]')).toBeVisible();
      });

      await test.step('Feature toggles and configuration', async () => {
        await page.click('[data-testid="features-settings-accordion"]');
        
        // Test knowledge base settings
        await page.check('[data-testid="knowledge-base-enabled"]');
        await expect(page.locator('[data-testid="knowledge-base-options"]')).toBeVisible();
        
        await page.selectOption('[data-testid="knowledge-retention-period"]', '90');
        await page.check('[data-testid="auto-categorize-knowledge"]');
        
        // Test real-time collaboration settings
        await page.check('[data-testid="real-time-collaboration-enabled"]');
        await expect(page.locator('[data-testid="collaboration-options"]')).toBeVisible();
        
        await page.selectOption('[data-testid="max-concurrent-editors"]', '10');
        await page.check('[data-testid="show-cursor-positions"]');
        
        // Test analytics settings
        await page.check('[data-testid="advanced-analytics-enabled"]');
        await page.check('[data-testid="track-detailed-usage"]');
      });

      await test.step('Data and security settings', async () => {
        await page.click('[data-testid="security-settings-accordion"]');
        
        // Test data retention settings
        await page.selectOption('[data-testid="data-retention-period"]', '180');
        await expect(page.locator('[data-testid="retention-warning"]')).toBeVisible();
        
        // Test encryption settings
        await expect(page.locator('[data-testid="encryption-status"]')).toContainText('Enabled');
        
        // Test backup settings
        await page.check('[data-testid="automatic-backups"]');
        await page.selectOption('[data-testid="backup-frequency"]', 'daily');
        
        // Test audit logging
        await page.check('[data-testid="detailed-audit-logging"]');
        await expect(page.locator('[data-testid="audit-storage-warning"]')).toBeVisible();
      });

      await test.step('Advanced settings and danger zone', async () => {
        await page.click('[data-testid="advanced-settings-accordion"]');
        
        // Test custom branding
        await expect(page.locator('[data-testid="custom-branding-section"]')).toBeVisible();
        
        // Test API settings
        await page.click('[data-testid="api-settings-tab"]');
        await expect(page.locator('[data-testid="api-key-management"]')).toBeVisible();
        
        // Test webhooks
        await page.click('[data-testid="webhooks-tab"]');
        await expect(page.locator('[data-testid="webhook-configuration"]')).toBeVisible();
        
        // Test danger zone
        await page.click('[data-testid="danger-zone-accordion"]');
        await expect(page.locator('[data-testid="danger-zone-content"]')).toBeVisible();
        
        // Test team archival UI (without actually archiving)
        await expect(page.locator('[data-testid="archive-team-section"]')).toBeVisible();
        await expect(page.locator('[data-testid="archive-team-button"]')).toBeDisabled();
        
        await page.check('[data-testid="confirm-archive-understanding"]');
        await expect(page.locator('[data-testid="archive-team-button"]')).toBeEnabled();
      });
    });
  });

  test.describe('Team Analytics UI', () => {
    test('should display comprehensive analytics dashboard', async () => {
      await page.click('[data-testid="analytics-tab"]');
      await page.waitForSelector('[data-testid="analytics-dashboard"]');

      await test.step('Overview metrics', async () => {
        // Check main metrics cards
        await expect(page.locator('[data-testid="total-sessions-metric"]')).toBeVisible();
        await expect(page.locator('[data-testid="active-users-metric"]')).toBeVisible();
        await expect(page.locator('[data-testid="collaboration-events-metric"]')).toBeVisible();
        await expect(page.locator('[data-testid="knowledge-entries-metric"]')).toBeVisible();
        
        // Test metric period selector
        await page.selectOption('[data-testid="metrics-period-select"]', '30d');
        await page.waitForSelector('[data-testid="metrics-loading"]');
        await page.waitForSelector('[data-testid="metrics-updated"]');
      });

      await test.step('Usage charts and graphs', async () => {
        // Check chart containers
        await expect(page.locator('[data-testid="usage-over-time-chart"]')).toBeVisible();
        await expect(page.locator('[data-testid="member-activity-chart"]')).toBeVisible();
        await expect(page.locator('[data-testid="feature-usage-chart"]')).toBeVisible();
        
        // Test chart interactions
        await page.hover('[data-testid="usage-chart-data-point-1"]');
        await expect(page.locator('[data-testid="chart-tooltip"]')).toBeVisible();
        
        // Test chart type switching
        await page.click('[data-testid="chart-type-bar"]');
        await expect(page.locator('[data-testid="usage-over-time-chart"]')).toHaveAttribute('data-chart-type', 'bar');
      });

      await test.step('Member activity breakdown', async () => {
        await page.click('[data-testid="member-activity-tab"]');
        
        // Check member activity table
        await expect(page.locator('[data-testid="member-activity-table"]')).toBeVisible();
        
        // Test table sorting
        await page.click('[data-testid="sort-by-sessions"]');
        await expect(page.locator('[data-testid="member-activity-table"]')).toHaveAttribute('data-sort', 'sessions-desc');
        
        // Test member activity details
        await page.click('[data-testid="member-details-user-1"]');
        await expect(page.locator('[data-testid="member-activity-modal"]')).toBeVisible();
        
        await expect(page.locator('[data-testid="member-session-history"]')).toBeVisible();
        await expect(page.locator('[data-testid="member-collaboration-stats"]')).toBeVisible();
      });

      await test.step('Export and reporting', async () => {
        await page.click('[data-testid="export-analytics-button"]');
        await expect(page.locator('[data-testid="export-options-modal"]')).toBeVisible();
        
        // Test export format options
        await expect(page.locator('[data-testid="export-csv"]')).toBeVisible();
        await expect(page.locator('[data-testid="export-pdf"]')).toBeVisible();
        await expect(page.locator('[data-testid="export-json"]')).toBeVisible();
        
        // Test date range selection for export
        await page.click('[data-testid="custom-date-range"]');
        await page.fill('[data-testid="export-start-date"]', '2024-01-01');
        await page.fill('[data-testid="export-end-date"]', '2024-12-31');
        
        // Test scheduled reports
        await page.click('[data-testid="schedule-report-tab"]');
        await expect(page.locator('[data-testid="schedule-report-form"]')).toBeVisible();
        
        await page.selectOption('[data-testid="report-frequency"]', 'weekly');
        await page.fill('[data-testid="report-recipients"]', 'admin@test.com');
        await page.click('[data-testid="save-scheduled-report"]');
      });
    });
  });

  test.describe('Responsive and Accessibility', () => {
    test('should be fully accessible', async () => {
      // Test keyboard navigation
      await page.keyboard.press('Tab');
      await expect(page.locator(':focus')).toBeVisible();
      
      // Test screen reader compatibility
      const teamName = page.locator('[data-testid="team-name-display"]');
      await expect(teamName).toHaveAttribute('aria-label');
      
      // Test high contrast mode compatibility
      await page.emulateMedia({ colorScheme: 'dark' });
      await page.waitForTimeout(500);
      
      // Verify UI still functions in dark mode
      await expect(page.locator('[data-testid="team-dashboard"]')).toBeVisible();
      
      // Test focus management in modals
      await page.click('[data-testid="invite-new-member"]');
      const firstFocusable = page.locator('[data-testid="invite-email"]');
      await expect(firstFocusable).toBeFocused();
      
      // Test escape key closes modal
      await page.keyboard.press('Escape');
      await expect(page.locator('[data-testid="invitation-modal"]')).not.toBeVisible();
    });

    test('should handle various screen sizes', async () => {
      const viewports = [
        { width: 1920, height: 1080, name: 'Desktop Large' },
        { width: 1366, height: 768, name: 'Desktop Standard' },
        { width: 1024, height: 768, name: 'Tablet Landscape' },
        { width: 768, height: 1024, name: 'Tablet Portrait' },
        { width: 414, height: 896, name: 'Mobile Large' },
        { width: 375, height: 667, name: 'Mobile Standard' }
      ];

      for (const viewport of viewports) {
        await test.step(`Test ${viewport.name} (${viewport.width}x${viewport.height})`, async () => {
          await page.setViewportSize({ width: viewport.width, height: viewport.height });
          await page.waitForTimeout(500);
          
          // Check essential elements are still accessible
          await expect(page.locator('[data-testid="team-dashboard"]')).toBeVisible();
          
          if (viewport.width < 768) {
            // Mobile specific checks
            await expect(page.locator('[data-testid="mobile-team-header"]')).toBeVisible();
          } else {
            // Desktop/tablet specific checks
            await expect(page.locator('[data-testid="desktop-team-header"]')).toBeVisible();
          }
        });
      }
    });
  });
});