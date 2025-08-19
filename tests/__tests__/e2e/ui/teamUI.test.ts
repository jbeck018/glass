import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Playwright UI Tests for MindStream Glass Team Management
 * End-to-end UI testing for team features in HeaderController and PickleGlassApp
 */

import { test, expect } from '@playwright/test';
const { 
  mockServices, 
  testDataGenerators, 
  uiHelpers 
} = require('../../../helpers/teamTestHelpers');

// Page Object Models for team UI components
class TeamSwitcherPage {
  constructor(page) {
    this.page = page;
    this.teamSwitcher = page.locator('[data-testid="team-switcher"]');
    this.teamDropdown = page.locator('[data-testid="team-dropdown"]');
    this.createTeamButton = page.locator('[data-testid="create-team-button"]');
    this.teamItems = page.locator('[data-testid="team-item"]');
  }

  async selectTeam(teamName) {
    await this.teamSwitcher.click();
    await this.teamItems.filter({ hasText: teamName }).click();
  }

  async createNewTeam() {
    await this.teamSwitcher.click();
    await this.createTeamButton.click();
  }

  async getSelectedTeam() {
    return await this.teamSwitcher.textContent();
  }
}

class TeamCreationWizardPage {
  constructor(page) {
    this.page = page;
    this.wizard = page.locator('[data-testid="team-creation-wizard"]');
    this.teamNameInput = page.locator('[data-testid="team-name-input"]');
    this.teamDescriptionInput = page.locator('[data-testid="team-description-input"]');
    this.billingPlanSelect = page.locator('[data-testid="billing-plan-select"]');
    this.createButton = page.locator('[data-testid="create-team-submit"]');
    this.cancelButton = page.locator('[data-testid="create-team-cancel"]');
    this.errorMessage = page.locator('[data-testid="team-creation-error"]');
    this.successMessage = page.locator('[data-testid="team-creation-success"]');
  }

  async fillTeamDetails(teamData) {
    await this.teamNameInput.fill(teamData.name);
    if (teamData.description) {
      await this.teamDescriptionInput.fill(teamData.description);
    }
    if (teamData.billing_plan) {
      await this.billingPlanSelect.selectOption(teamData.billing_plan);
    }
  }

  async submitForm() {
    await this.createButton.click();
  }

  async cancelCreation() {
    await this.cancelButton.click();
  }

  async waitForError() {
    await this.errorMessage.waitFor({ state: 'visible' });
    return await this.errorMessage.textContent();
  }

  async waitForSuccess() {
    await this.successMessage.waitFor({ state: 'visible' });
    return await this.successMessage.textContent();
  }
}

class TeamDashboardPage {
  constructor(page) {
    this.page = page;
    this.dashboard = page.locator('[data-testid="team-dashboard"]');
    this.teamName = page.locator('[data-testid="team-name"]');
    this.memberCount = page.locator('[data-testid="member-count"]');
    this.teamSettings = page.locator('[data-testid="team-settings-button"]');
    this.memberManagement = page.locator('[data-testid="member-management-button"]');
    this.activityFeed = page.locator('[data-testid="activity-feed"]');
    this.collaborationPanel = page.locator('[data-testid="collaboration-panel"]');
  }

  async openSettings() {
    await this.teamSettings.click();
  }

  async openMemberManagement() {
    await this.memberManagement.click();
  }

  async getTeamName() {
    return await this.teamName.textContent();
  }

  async getMemberCount() {
    const text = await this.memberCount.textContent();
    return parseInt(text.match(/\d+/)[0]);
  }
}

class TeamCollaborationPanelPage {
  constructor(page) {
    this.page = page;
    this.panel = page.locator('[data-testid="team-collaboration-panel"]');
    this.activeMembers = page.locator('[data-testid="active-members"]');
    this.collaborativeNotes = page.locator('[data-testid="collaborative-notes"]');
    this.notesEditor = page.locator('[data-testid="notes-editor"]');
    this.shareSessionButton = page.locator('[data-testid="share-session-button"]');
    this.sessionStatus = page.locator('[data-testid="session-status"]');
  }

  async startCollaborativeSession() {
    await this.shareSessionButton.click();
  }

  async addNotes(text) {
    await this.notesEditor.fill(text);
  }

  async getActiveMembers() {
    const members = await this.activeMembers.locator('[data-testid="member-item"]').all();
    return Promise.all(members.map(m => m.textContent()));
  }
}

class HeaderControllerPage {
  constructor(page) {
    this.page = page;
    this.headerContainer = page.locator('#header-container');
    this.welcomeHeader = page.locator('welcome-header');
    this.apiKeyHeader = page.locator('apikey-header');
    this.mainHeader = page.locator('main-header');
    this.permissionHeader = page.locator('permission-setup');
  }

  async getCurrentHeaderType() {
    const headers = {
      welcome: await this.welcomeHeader.isVisible(),
      apikey: await this.apiKeyHeader.isVisible(),
      main: await this.mainHeader.isVisible(),
      permission: await this.permissionHeader.isVisible(),
    };
    
    return Object.keys(headers).find(key => headers[key]) || 'none';
  }

  async waitForHeaderTransition(expectedType) {
    await this.page.waitForFunction(
      (type) => {
        const headers = {
          welcome: document.querySelector('welcome-header')?.style.display !== 'none',
          apikey: document.querySelector('apikey-header')?.style.display !== 'none',
          main: document.querySelector('main-header')?.style.display !== 'none',
          permission: document.querySelector('permission-setup')?.style.display !== 'none',
        };
        return headers[type] === true;
      },
      expectedType,
      { timeout: 5000 }
    );
  }
}

// Test setup and configuration
test.describe('Team Management UI Tests', () => {
  let teamSwitcher;
  let teamCreationWizard;
  let teamDashboard;
  let collaborationPanel;
  let headerController;

  test.beforeEach(async ({ page }) => {
    // Initialize page objects
    teamSwitcher = new TeamSwitcherPage(page);
    teamCreationWizard = new TeamCreationWizardPage(page);
    teamDashboard = new TeamDashboardPage(page);
    collaborationPanel = new TeamCollaborationPanelPage(page);
    headerController = new HeaderControllerPage(page);

    // Setup test data
    await setupUITestData(page);
    
    // Navigate to application
    await page.goto('/');
    
    // Wait for application to load
    await page.waitForLoadState('networkidle');
  });

  test.afterEach(async ({ page }) => {
    // Cleanup after each test
    await cleanupUITestData(page);
  });

  test.describe('Header Controller Integration', () => {
    test('should transition between header states correctly', async ({ page }) => {
      // Start with welcome header
      await expect(headerController.welcomeHeader).toBeVisible();
      
      // Transition to API key setup
      await page.click('[data-testid="api-key-option"]');
      await headerController.waitForHeaderTransition('apikey');
      await expect(headerController.apiKeyHeader).toBeVisible();
      
      // Complete API key setup (mocked)
      await mockAPIKeySetup(page);
      await headerController.waitForHeaderTransition('main');
      await expect(headerController.mainHeader).toBeVisible();
      
      // Verify team switcher is visible in main header
      await expect(teamSwitcher.teamSwitcher).toBeVisible();
    });

    test('should handle permission setup flow', async ({ page }) => {
      // Navigate to permission setup
      await simulatePermissionRequired(page);
      await headerController.waitForHeaderTransition('permission');
      
      // Verify permission header is shown
      await expect(headerController.permissionHeader).toBeVisible();
      
      // Grant permissions (mocked)
      await mockPermissionGrant(page);
      await headerController.waitForHeaderTransition('main');
      
      // Verify transition to main header
      await expect(headerController.mainHeader).toBeVisible();
    });
  });

  test.describe('Team Creation Workflow', () => {
    test('should create team through UI wizard', async ({ page }) => {
      // Navigate to team creation
      await teamSwitcher.createNewTeam();
      await expect(teamCreationWizard.wizard).toBeVisible();
      
      // Fill team creation form
      const teamData = {
        name: 'UI Test Team',
        description: 'Team created through UI testing',
        billing_plan: 'pro',
      };
      
      await teamCreationWizard.fillTeamDetails(teamData);
      
      // Mock successful team creation
      await mockTeamCreation(page, teamData);
      await teamCreationWizard.submitForm();
      
      // Verify success message
      const successMessage = await teamCreationWizard.waitForSuccess();
      expect(successMessage).toContain('Team created successfully');
      
      // Verify navigation to team dashboard
      await expect(teamDashboard.dashboard).toBeVisible();
      
      // Verify team name is displayed
      const displayedName = await teamDashboard.getTeamName();
      expect(displayedName).toBe(teamData.name);
    });

    test('should validate team creation form', async ({ page }) => {
      await teamSwitcher.createNewTeam();
      await expect(teamCreationWizard.wizard).toBeVisible();
      
      // Test empty name validation
      await teamCreationWizard.fillTeamDetails({ name: '' });
      await teamCreationWizard.submitForm();
      
      const errorMessage = await teamCreationWizard.waitForError();
      expect(errorMessage).toContain('Team name is required');
      
      // Test name too short
      await teamCreationWizard.fillTeamDetails({ name: 'a' });
      await teamCreationWizard.submitForm();
      
      const shortNameError = await teamCreationWizard.waitForError();
      expect(shortNameError).toContain('Team name must be at least');
    });

    test('should cancel team creation', async ({ page }) => {
      await teamSwitcher.createNewTeam();
      await expect(teamCreationWizard.wizard).toBeVisible();
      
      // Fill some data
      await teamCreationWizard.fillTeamDetails({ name: 'Cancel Test' });
      
      // Cancel creation
      await teamCreationWizard.cancelCreation();
      
      // Verify wizard is hidden
      await expect(teamCreationWizard.wizard).not.toBeVisible();
    });
  });

  test.describe('Team Switching and Context', () => {
    test('should switch between teams', async ({ page }) => {
      // Setup multiple teams
      await setupMultipleTeams(page);
      
      // Select first team
      await teamSwitcher.selectTeam('Team Alpha');
      
      // Verify team context is updated
      await expect(page.locator('[data-team-context="team-alpha"]')).toBeVisible();
      
      // Switch to second team
      await teamSwitcher.selectTeam('Team Beta');
      
      // Verify context change
      await expect(page.locator('[data-team-context="team-beta"]')).toBeVisible();
      await expect(page.locator('[data-team-context="team-alpha"]')).not.toBeVisible();
    });

    test('should maintain team context across view switches', async ({ page }) => {
      await setupMultipleTeams(page);
      await teamSwitcher.selectTeam('Team Alpha');
      
      // Switch to Ask view
      await page.click('[data-testid="ask-view-button"]');
      await expect(page.locator('[data-view="ask"]')).toBeVisible();
      
      // Verify team context is maintained
      const selectedTeam = await teamSwitcher.getSelectedTeam();
      expect(selectedTeam).toBe('Team Alpha');
      
      // Switch to Listen view
      await page.click('[data-testid="listen-view-button"]');
      await expect(page.locator('[data-view="listen"]')).toBeVisible();
      
      // Verify team context is still maintained
      const stillSelectedTeam = await teamSwitcher.getSelectedTeam();
      expect(stillSelectedTeam).toBe('Team Alpha');
    });
  });

  test.describe('Team Dashboard Features', () => {
    test('should display team information correctly', async ({ page }) => {
      await setupTeamWithMembers(page);
      await teamSwitcher.selectTeam('Test Team');
      
      // Verify team dashboard loads
      await expect(teamDashboard.dashboard).toBeVisible();
      
      // Check team name
      const teamName = await teamDashboard.getTeamName();
      expect(teamName).toBe('Test Team');
      
      // Check member count
      const memberCount = await teamDashboard.getMemberCount();
      expect(memberCount).toBeGreaterThan(0);
      
      // Verify activity feed is present
      await expect(teamDashboard.activityFeed).toBeVisible();
    });

    test('should navigate to team settings', async ({ page }) => {
      await setupTeamWithMembers(page);
      await teamSwitcher.selectTeam('Test Team');
      
      // Open team settings
      await teamDashboard.openSettings();
      
      // Verify settings panel opens
      await expect(page.locator('[data-testid="team-settings-panel"]')).toBeVisible();
    });

    test('should navigate to member management', async ({ page }) => {
      await setupTeamWithMembers(page);
      await teamSwitcher.selectTeam('Test Team');
      
      // Open member management
      await teamDashboard.openMemberManagement();
      
      // Verify member management panel opens
      await expect(page.locator('[data-testid="team-member-management"]')).toBeVisible();
    });
  });

  test.describe('Real-time Collaboration UI', () => {
    test('should start collaborative session', async ({ page }) => {
      await setupTeamWithMembers(page);
      await teamSwitcher.selectTeam('Test Team');
      
      // Start collaborative session
      await collaborationPanel.startCollaborativeSession();
      
      // Verify session status updates
      await expect(collaborationPanel.sessionStatus).toContainText('Active');
      
      // Verify active members list appears
      await expect(collaborationPanel.activeMembers).toBeVisible();
    });

    test('should handle collaborative notes editing', async ({ page }) => {
      await setupCollaborativeSession(page);
      
      // Add notes
      const noteText = 'These are collaborative notes from UI test';
      await collaborationPanel.addNotes(noteText);
      
      // Verify notes are displayed
      await expect(collaborationPanel.notesEditor).toHaveValue(noteText);
      
      // Simulate another user joining (mocked)
      await simulateUserJoiningSession(page, 'user-123');
      
      // Verify active members list updates
      const activeMembers = await collaborationPanel.getActiveMembers();
      expect(activeMembers.length).toBeGreaterThan(1);
    });
  });

  test.describe('Visual Regression Tests', () => {
    test('should match team switcher visual appearance', async ({ page }) => {
      await setupMultipleTeams(page);
      
      // Take screenshot of team switcher
      await expect(teamSwitcher.teamSwitcher).toHaveScreenshot('team-switcher.png');
    });

    test('should match team creation wizard appearance', async ({ page }) => {
      await teamSwitcher.createNewTeam();
      
      // Take screenshot of team creation wizard
      await expect(teamCreationWizard.wizard).toHaveScreenshot('team-creation-wizard.png');
    });

    test('should match team dashboard layout', async ({ page }) => {
      await setupTeamWithMembers(page);
      await teamSwitcher.selectTeam('Test Team');
      
      // Take screenshot of team dashboard
      await expect(teamDashboard.dashboard).toHaveScreenshot('team-dashboard.png');
    });

    test('should match collaboration panel appearance', async ({ page }) => {
      await setupCollaborativeSession(page);
      
      // Take screenshot of collaboration panel
      await expect(collaborationPanel.panel).toHaveScreenshot('collaboration-panel.png');
    });
  });

  test.describe('Responsive Design Tests', () => {
    test('should adapt to different window sizes', async ({ page }) => {
      await setupTeamWithMembers(page);
      
      // Test desktop size
      await page.setViewportSize({ width: 1200, height: 800 });
      await expect(teamDashboard.dashboard).toBeVisible();
      
      // Test tablet size
      await page.setViewportSize({ width: 768, height: 1024 });
      await expect(teamDashboard.dashboard).toBeVisible();
      
      // Test mobile size (if applicable)
      await page.setViewportSize({ width: 375, height: 667 });
      await expect(teamDashboard.dashboard).toBeVisible();
    });

    test('should handle team sidebar collapse', async ({ page }) => {
      await setupTeamWithMembers(page);
      
      // Collapse sidebar
      await page.click('[data-testid="collapse-sidebar-button"]');
      
      // Verify sidebar is collapsed
      await expect(page.locator('[data-testid="team-sidebar"]')).toHaveClass(/collapsed/);
      
      // Expand sidebar
      await page.click('[data-testid="expand-sidebar-button"]');
      
      // Verify sidebar is expanded
      await expect(page.locator('[data-testid="team-sidebar"]')).not.toHaveClass(/collapsed/);
    });
  });

  // Helper functions for UI testing
  async function setupUITestData(page) {
    // Mock API responses for UI testing
    await page.route('**/api/teams/**', (route) => {
      const url = route.request().url();
      if (url.includes('/create')) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            team: testDataGenerators.createTestTeam(),
            role: 'admin',
          }),
        });
      } else if (url.includes('/details')) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(testDataGenerators.createTeamDetails()),
        });
      }
    });
  }

  async function cleanupUITestData(page) {
    // Clear any persistent state
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
  }

  async function mockAPIKeySetup(page) {
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('api-keys-configured'));
    });
  }

  async function simulatePermissionRequired(page) {
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('permissions-required'));
    });
  }

  async function mockPermissionGrant(page) {
    await page.evaluate(() => {
      window.dispatchEvent(new CustomEvent('permissions-granted'));
    });
  }

  async function mockTeamCreation(page, teamData) {
    await page.route('**/api/teams/create', (route) => {
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          team: { ...teamData, id: 'team-123' },
        }),
      });
    });
  }

  async function setupMultipleTeams(page) {
    await page.evaluate(() => {
      window.mockTeams = [
        { id: 'team-alpha', name: 'Team Alpha' },
        { id: 'team-beta', name: 'Team Beta' },
      ];
    });
  }

  async function setupTeamWithMembers(page) {
    await page.evaluate(() => {
      window.mockTeam = {
        id: 'test-team',
        name: 'Test Team',
        members: [
          { id: 'user-1', name: 'User 1', role: 'admin' },
          { id: 'user-2', name: 'User 2', role: 'member' },
        ],
      };
    });
  }

  async function setupCollaborativeSession(page) {
    await setupTeamWithMembers(page);
    await page.evaluate(() => {
      window.mockCollaborativeSession = {
        id: 'session-123',
        active: true,
        participants: ['user-1', 'user-2'],
      };
    });
  }

  async function simulateUserJoiningSession(page, userId) {
    await page.evaluate((userId) => {
      window.dispatchEvent(new CustomEvent('user-joined-session', {
        detail: { userId },
      }));
    }, userId);
  }
});