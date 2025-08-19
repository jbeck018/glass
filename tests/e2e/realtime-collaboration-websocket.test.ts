import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Real-time Collaboration and WebSocket End-to-End Tests
 * Tests WebSocket functionality, real-time collaboration, and concurrent user interactions
 */

import { test, expect } from '@playwright/test';
import WebSocket from 'ws';
const { 
  mockServices: _mockServices, 
  testDataGenerators: _testDataGenerators, 
  assertionHelpers: _assertionHelpers, 
  performanceHelpers: _performanceHelpers 
} = require('../helpers/teamTestHelpers');

class WebSocketTestHelper {
  constructor() {
    this.connections = new Map();
    this.messageHandlers = new Map();
    this.mockServer = null;
  }

  async startMockWebSocketServer(port = 3001) {
    this.mockServer = new WebSocket.Server({ port });
    
    this.mockServer.on('connection', (ws, req) => {
      const userId = new URL(req.url, 'ws://localhost').searchParams.get('userId');
      const teamId = new URL(req.url, 'ws://localhost').searchParams.get('teamId');
      const sessionId = new URL(req.url, 'ws://localhost').searchParams.get('sessionId');
      
      const connectionId = `${userId}_${teamId}_${sessionId}`;
      this.connections.set(connectionId, ws);
      
      ws.on('message', (data) => {
        const message = JSON.parse(data.toString());
        this.handleMessage(connectionId, message);
      });
      
      ws.on('close', () => {
        this.connections.delete(connectionId);
      });
      
      // Send connection acknowledgment
      ws.send(JSON.stringify({
        type: 'connection_established',
        connectionId,
        timestamp: Date.now()
      }));
    });
    
    return new Promise((resolve) => {
      this.mockServer.on('listening', resolve);
    });
  }

  handleMessage(connectionId, message) {
    switch (message.type) {
      case 'collaborative_edit':
        this.broadcastToTeam(message.teamId, message, connectionId);
        break;
      case 'cursor_position':
        this.broadcastToSession(message.sessionId, message, connectionId);
        break;
      case 'voice_activity':
        this.broadcastToSession(message.sessionId, message, connectionId);
        break;
      case 'session_state_change':
        this.broadcastToTeam(message.teamId, message, connectionId);
        break;
      default:
        console.log('Unknown message type:', message.type);
    }
  }

  broadcastToTeam(teamId, message, excludeConnection = null) {
    for (const [connectionId, ws] of this.connections) {
      if (connectionId !== excludeConnection && connectionId.includes(teamId)) {
        ws.send(JSON.stringify({
          ...message,
          timestamp: Date.now(),
          broadcasted: true
        }));
      }
    }
  }

  broadcastToSession(sessionId, message, excludeConnection = null) {
    for (const [connectionId, ws] of this.connections) {
      if (connectionId !== excludeConnection && connectionId.includes(sessionId)) {
        ws.send(JSON.stringify({
          ...message,
          timestamp: Date.now(),
          broadcasted: true
        }));
      }
    }
  }

  async stopMockServer() {
    if (this.mockServer) {
      this.mockServer.close();
      this.connections.clear();
    }
  }

  getActiveConnections() {
    return this.connections.size;
  }
}

test.describe('Real-time Collaboration and WebSocket Tests', () => {
  let wsHelper;
  let mockTeamData;
  const _users = {};

  test.beforeAll(async () => {
    wsHelper = new WebSocketTestHelper();
    await wsHelper.startMockWebSocketServer();
    
    mockTeamData = {
      team: {
        id: 'team-websocket-001',
        name: 'WebSocket Test Team',
        settings: {
          real_time_collaboration: true,
          max_concurrent_sessions: 10,
          session_timeout_minutes: 30
        }
      },
      users: {
        admin: { 
          id: 'user-admin-ws-001', 
          name: 'Admin User',
          role: 'admin',
          avatar: '/avatars/admin.png'
        },
        member1: { 
          id: 'user-member-ws-002', 
          name: 'Member One',
          role: 'member',
          avatar: '/avatars/member1.png' 
        },
        member2: { 
          id: 'user-member-ws-003', 
          name: 'Member Two',
          role: 'member',
          avatar: '/avatars/member2.png'
        },
        viewer: { 
          id: 'user-viewer-ws-004', 
          name: 'Viewer User',
          role: 'viewer',
          avatar: '/avatars/viewer.png'
        }
      }
    };
  });

  test.afterAll(async () => {
    await wsHelper.stopMockServer();
  });

  test.describe('WebSocket Connection Management', () => {
    test('should establish and maintain WebSocket connections', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Establish multiple user connections', async () => {
        // Setup WebSocket connection for user 1
        await page1.goto('http://localhost:3000');
        await page1.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page1.click('[data-testid="enable-real-time-collaboration"]');
        await page1.waitForSelector('[data-testid="websocket-connected"]');

        // Setup WebSocket connection for user 2  
        await page2.goto('http://localhost:3000');
        await page2.evaluate((userData) => {
          window.currentUser = userData.member1;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page2.click('[data-testid="enable-real-time-collaboration"]');
        await page2.waitForSelector('[data-testid="websocket-connected"]');

        // Verify connection status indicators
        await expect(page1.locator('[data-testid="connection-status"]')).toContainText('Connected');
        await expect(page2.locator('[data-testid="connection-status"]')).toContainText('Connected');

        // Check active user count
        await expect(page1.locator('[data-testid="active-users-count"]')).toContainText('2 users online');
        await expect(page2.locator('[data-testid="active-users-count"]')).toContainText('2 users online');
      });

      await test.step('Test connection resilience', async () => {
        // Simulate network interruption for user 1
        await page1.evaluate(() => {
          window.webSocketConnection?.close();
        });

        // Wait for reconnection attempt
        await page1.waitForSelector('[data-testid="websocket-reconnecting"]');
        
        // Should automatically reconnect
        await page1.waitForSelector('[data-testid="websocket-connected"]', { timeout: 10000 });
        
        // Verify user count updates correctly
        await expect(page1.locator('[data-testid="active-users-count"]')).toContainText('2 users online');
      });

      await test.step('Test connection cleanup on page close', async () => {
        // Close user 2's page
        await page2.close();
        
        // Wait for user 1 to detect the disconnection
        await page1.waitForTimeout(2000);
        await expect(page1.locator('[data-testid="active-users-count"]')).toContainText('1 user online');
      });

      await page1.close();
      await context1.close();
      await context2.close();
    });

    test('should handle WebSocket authentication and authorization', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test authenticated connection', async () => {
        await page.goto('http://localhost:3000');
        
        // Set valid user context
        await page.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
          window.authToken = 'valid-auth-token-123';
        }, mockTeamData);

        await page.click('[data-testid="enable-real-time-collaboration"]');
        await page.waitForSelector('[data-testid="websocket-connected"]');
        
        // Verify authenticated features are available
        await expect(page.locator('[data-testid="collaborative-features-enabled"]')).toBeVisible();
      });

      await test.step('Test unauthorized connection attempt', async () => {
        // Remove auth token
        await page.evaluate(() => {
          window.authToken = null;
          window.currentUser = null;
        });

        // Attempt to reconnect
        await page.reload();
        await page.click('[data-testid="enable-real-time-collaboration"]');
        
        // Should show authentication error
        await expect(page.locator('[data-testid="websocket-auth-error"]')).toBeVisible();
        await expect(page.locator('[data-testid="collaborative-features-disabled"]')).toBeVisible();
      });

      await page.close();
      await context.close();
    });

    test('should manage connection limits and throttling', async ({ browser }) => {
      const contexts = [];
      const pages = [];
      
      try {
        await test.step('Test concurrent connection limits', async () => {
          // Create multiple connections up to the limit
          const maxConnections = 5;
          
          for (let i = 0; i < maxConnections; i++) {
            const context = await browser.newContext();
            const page = await context.newPage();
            
            await page.goto('http://localhost:3000');
            await page.evaluate((userData, userIndex) => {
              window.currentUser = { 
                ...userData.admin, 
                id: `user-${userIndex}`,
                name: `User ${userIndex}` 
              };
              window.currentTeam = userData.team;
            }, mockTeamData, i);

            await page.click('[data-testid="enable-real-time-collaboration"]');
            await page.waitForSelector('[data-testid="websocket-connected"]');
            
            contexts.push(context);
            pages.push(page);
          }

          // Verify all connections are established
          const lastPage = pages[pages.length - 1];
          await expect(lastPage.locator('[data-testid="active-users-count"]')).toContainText(`${maxConnections} users online`);
        });

        await test.step('Test connection limit exceeded', async () => {
          // Try to add one more connection beyond the limit
          const extraContext = await browser.newContext();
          const extraPage = await extraContext.newPage();
          
          await extraPage.goto('http://localhost:3000');
          await extraPage.evaluate((userData) => {
            window.currentUser = { ...userData.admin, id: 'user-excess' };
            window.currentTeam = userData.team;
          }, mockTeamData);

          await extraPage.click('[data-testid="enable-real-time-collaboration"]');
          
          // Should show connection limit error
          await expect(extraPage.locator('[data-testid="connection-limit-exceeded"]')).toBeVisible();
          
          await extraPage.close();
          await extraContext.close();
        });

      } finally {
        // Cleanup all connections
        for (const page of pages) {
          await page.close();
        }
        for (const context of contexts) {
          await context.close();
        }
      }
    });
  });

  test.describe('Real-time Collaborative Editing', () => {
    test('should support real-time collaborative note editing', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Setup collaborative editing session', async () => {
        // Setup both users
        await page1.goto('http://localhost:3000');
        await page1.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page2.goto('http://localhost:3000');
        await page2.evaluate((userData) => {
          window.currentUser = userData.member1;  
          window.currentTeam = userData.team;
        }, mockTeamData);

        // Start collaborative session
        await page1.click('[data-testid="listen-view-button"]');
        await page1.check('[data-testid="collaborative-notes-toggle"]');
        await page1.click('[data-testid="start-collaborative-session"]');
        
        await page1.waitForSelector('[data-testid="collaborative-editor"]');

        // User 2 joins the session
        await page2.click('[data-testid="listen-view-button"]');
        await page2.click('[data-testid="join-active-session"]');
        
        await page2.waitForSelector('[data-testid="collaborative-editor"]');
      });

      await test.step('Test real-time text synchronization', async () => {
        // User 1 types in the editor
        await page1.click('[data-testid="collaborative-editor"]');
        await page1.type('[data-testid="collaborative-editor"]', 'Meeting Notes:\n- Agenda item 1');

        // User 2 should see the text appear in real-time
        await page2.waitForFunction(() => {
          const editor = document.querySelector('[data-testid="collaborative-editor"]');
          return editor && editor.textContent.includes('Meeting Notes');
        }, {}, { timeout: 5000 });

        // User 2 adds content
        await page2.click('[data-testid="collaborative-editor"]');
        await page2.press('[data-testid="collaborative-editor"]', 'End');
        await page2.type('[data-testid="collaborative-editor"]', '\n- Agenda item 2');

        // User 1 should see User 2's addition
        await page1.waitForFunction(() => {
          const editor = document.querySelector('[data-testid="collaborative-editor"]');
          return editor && editor.textContent.includes('Agenda item 2');
        }, {}, { timeout: 5000 });

        // Verify final content matches on both sides
        const content1 = await page1.textContent('[data-testid="collaborative-editor"]');
        const content2 = await page2.textContent('[data-testid="collaborative-editor"]');
        expect(content1).toBe(content2);
      });

      await test.step('Test cursor position synchronization', async () => {
        // User 1 positions cursor
        await page1.click('[data-testid="collaborative-editor"]');
        await page1.press('[data-testid="collaborative-editor"]', 'Home');

        // User 2 should see User 1's cursor
        await page2.waitForSelector('[data-testid="cursor-user-admin-ws-001"]');
        
        // Check cursor styling and user identification
        const cursor1 = page2.locator('[data-testid="cursor-user-admin-ws-001"]');
        await expect(cursor1).toHaveCSS('border-color', /.*blue.*/); // Admin cursor is blue
        
        // User 2 positions cursor differently
        await page2.click('[data-testid="collaborative-editor"]');
        await page2.press('[data-testid="collaborative-editor"]', 'End');

        // User 1 should see User 2's cursor
        await page1.waitForSelector('[data-testid="cursor-user-member-ws-002"]');
        
        const cursor2 = page1.locator('[data-testid="cursor-user-member-ws-002"]');
        await expect(cursor2).toHaveCSS('border-color', /.*green.*/); // Member cursor is green
      });

      await test.step('Test collaborative user awareness', async () => {
        // Check active collaborators panel
        await expect(page1.locator('[data-testid="active-collaborators"]')).toBeVisible();
        await expect(page2.locator('[data-testid="active-collaborators"]')).toBeVisible();

        // Verify user avatars and names
        await expect(page1.locator('[data-testid="collaborator-member-ws-002"]')).toBeVisible();
        await expect(page2.locator('[data-testid="collaborator-admin-ws-001"]')).toBeVisible();

        // Test user activity indicators
        await page1.type('[data-testid="collaborative-editor"]', ' (typing...)');
        
        // User 2 should see typing indicator
        await page2.waitForSelector('[data-testid="typing-indicator-admin-ws-001"]');
        await expect(page2.locator('[data-testid="typing-indicator-admin-ws-001"]')).toContainText('Admin User is typing...');

        // Typing indicator should disappear after pause
        await page1.waitForTimeout(3000);
        await expect(page2.locator('[data-testid="typing-indicator-admin-ws-001"]')).not.toBeVisible();
      });

      await page1.close();
      await page2.close();
      await context1.close();
      await context2.close();
    });

    test('should handle conflict resolution in collaborative editing', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Setup conflicting edits scenario', async () => {
        // Setup collaborative session
        await page1.goto('http://localhost:3000');
        await page1.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page2.goto('http://localhost:3000'); 
        await page2.evaluate((userData) => {
          window.currentUser = userData.member1;
          window.currentTeam = userData.team;
        }, mockTeamData);

        // Start session and add initial content
        await page1.click('[data-testid="listen-view-button"]');
        await page1.check('[data-testid="collaborative-notes-toggle"]');
        await page1.click('[data-testid="start-collaborative-session"]');
        
        await page2.click('[data-testid="listen-view-button"]');
        await page2.click('[data-testid="join-active-session"]');

        // Add base content
        await page1.click('[data-testid="collaborative-editor"]');
        await page1.type('[data-testid="collaborative-editor"]', 'Original text here');
        
        // Wait for sync
        await page2.waitForFunction(() => {
          const editor = document.querySelector('[data-testid="collaborative-editor"]');
          return editor && editor.textContent.includes('Original text here');
        });
      });

      await test.step('Test simultaneous edit conflict resolution', async () => {
        // Simulate network delay to create conflict scenario
        await page1.evaluate(() => {
          window.simulateNetworkDelay = 2000;
        });

        await page2.evaluate(() => {
          window.simulateNetworkDelay = 2000;
        });

        // Both users edit the same line simultaneously
        await Promise.all([
          (async () => {
            await page1.selectText('[data-testid="collaborative-editor"]', 'Original');
            await page1.type('[data-testid="collaborative-editor"]', 'Modified by Admin');
          })(),
          (async () => {
            await page2.selectText('[data-testid="collaborative-editor"]', 'Original');
            await page2.type('[data-testid="collaborative-editor"]', 'Modified by Member');
          })()
        ]);

        // Wait for conflict resolution
        await page1.waitForSelector('[data-testid="conflict-resolution-indicator"]');
        await page2.waitForSelector('[data-testid="conflict-resolution-indicator"]');

        // Check that both edits are preserved with merge
        const resolvedContent1 = await page1.textContent('[data-testid="collaborative-editor"]');
        const resolvedContent2 = await page2.textContent('[data-testid="collaborative-editor"]');
        
        expect(resolvedContent1).toBe(resolvedContent2);
        expect(resolvedContent1).toContain('Modified by Admin');
        expect(resolvedContent1).toContain('Modified by Member');
      });

      await test.step('Test undo/redo in collaborative context', async () => {
        // User 1 performs undo
        await page1.press('[data-testid="collaborative-editor"]', 'Control+z');
        
        // Check that undo is reflected on both sides
        await page2.waitForFunction(() => {
          const editor = document.querySelector('[data-testid="collaborative-editor"]');
          return !editor.textContent.includes('Modified by Admin');
        });

        // User 2 performs redo
        await page2.press('[data-testid="collaborative-editor"]', 'Control+y');
        
        // Verify redo synchronization
        await page1.waitForFunction(() => {
          const editor = document.querySelector('[data-testid="collaborative-editor"]');
          return editor.textContent.includes('Modified by Admin');
        });
      });

      await page1.close();
      await page2.close();
      await context1.close();
      await context2.close();
    });
  });

  test.describe('Real-time Session Sharing', () => {
    test('should share Listen sessions in real-time', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Setup shared listening session', async () => {
        // Host starts session
        await page1.goto('http://localhost:3000');
        await page1.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page1.click('[data-testid="listen-view-button"]');
        await page1.check('[data-testid="share-transcription-toggle"]');
        await page1.check('[data-testid="real-time-sharing-toggle"]');
        
        await page1.click('[data-testid="start-listening"]');
        await page1.waitForSelector('[data-testid="listening-active"]');

        // Participant joins
        await page2.goto('http://localhost:3000');
        await page2.evaluate((userData) => {
          window.currentUser = userData.member1;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page2.click('[data-testid="listen-view-button"]');
        await page2.waitForSelector('[data-testid="active-session-notification"]');
        
        await page2.click('[data-testid="join-live-session"]');
        await page2.waitForSelector('[data-testid="live-session-viewer"]');
      });

      await test.step('Test real-time transcription sharing', async () => {
        // Host generates transcription
        await page1.evaluate(() => {
          window.mockTranscriptionEvent = {
            text: 'Welcome everyone to today\'s team standup meeting.',
            confidence: 0.96,
            timestamp: Date.now(),
            speaker: 'Admin User'
          };
        });

        await page1.click('[data-testid="simulate-transcription"]');

        // Participant should see transcription in real-time
        await page2.waitForSelector('[data-testid="live-transcription"]');
        
        const transcriptionText = await page2.textContent('[data-testid="live-transcription"]');
        expect(transcriptionText).toContain('Welcome everyone to today\'s team standup meeting');

        // Verify speaker identification
        await expect(page2.locator('[data-testid="current-speaker"]')).toContainText('Admin User');

        // Add more transcription
        await page1.evaluate(() => {
          window.mockTranscriptionEvent = {
            text: 'Let\'s start with yesterday\'s accomplishments.',
            confidence: 0.94,
            timestamp: Date.now(),
            speaker: 'Admin User'
          };
        });

        await page1.click('[data-testid="simulate-transcription"]');

        // Verify cumulative transcription
        const updatedTranscription = await page2.textContent('[data-testid="live-transcription"]');
        expect(updatedTranscription).toContain('Let\'s start with yesterday\'s accomplishments');
      });

      await test.step('Test participant interaction during live session', async () => {
        // Participant can add notes
        await page2.click('[data-testid="add-live-note"]');
        await page2.fill('[data-testid="live-note-input"]', 'Important point: standup format discussion');
        await page2.click('[data-testid="save-live-note"]');

        // Host should see participant's note
        await page1.waitForSelector('[data-testid="participant-note"]');
        const noteContent = await page1.textContent('[data-testid="participant-note"]');
        expect(noteContent).toContain('Important point: standup format discussion');

        // Verify note attribution
        await expect(page1.locator('[data-testid="note-author"]')).toContainText('Member One');

        // Participant can highlight transcription
        await page2.click('[data-testid="highlight-text"]');
        await page2.selectText('[data-testid="live-transcription"]', 'standup meeting');
        await page2.click('[data-testid="add-highlight"]');

        // Host should see highlight
        await page1.waitForSelector('[data-testid="text-highlight"]');
        await expect(page1.locator('[data-testid="text-highlight"]')).toContainText('standup meeting');
      });

      await test.step('Test session state synchronization', async () => {
        // Host pauses session
        await page1.click('[data-testid="pause-listening"]');
        
        // Participant should see pause state
        await page2.waitForSelector('[data-testid="session-paused-indicator"]');
        await expect(page2.locator('[data-testid="session-status"]')).toContainText('Paused');

        // Host resumes
        await page1.click('[data-testid="resume-listening"]');
        
        // Participant should see resume state
        await page2.waitForSelector('[data-testid="session-active-indicator"]');
        await expect(page2.locator('[data-testid="session-status"]')).toContainText('Recording');

        // Host ends session
        await page1.click('[data-testid="stop-listening"]');
        
        // Participant should see session ended
        await page2.waitForSelector('[data-testid="session-ended-notification"]');
        await expect(page2.locator('[data-testid="session-summary-available"]')).toBeVisible();
      });

      await page1.close();
      await page2.close();
      await context1.close();
      await context2.close();
    });

    test('should handle Ask session collaboration', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Setup collaborative Ask session', async () => {
        // Setup users
        await page1.goto('http://localhost:3000');
        await page1.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page2.goto('http://localhost:3000');
        await page2.evaluate((userData) => {
          window.currentUser = userData.member1;
          window.currentTeam = userData.team;
        }, mockTeamData);

        // Start collaborative Ask session
        await page1.click('[data-testid="ask-view-button"]');
        await page1.check('[data-testid="collaborative-session-toggle"]');
        await page1.check('[data-testid="share-with-team-toggle"]');

        // User 2 joins collaborative session
        await page2.click('[data-testid="ask-view-button"]');
        await page2.waitForSelector('[data-testid="collaborative-session-available"]');
        await page2.click('[data-testid="join-collaborative-ask"]');
      });

      await test.step('Test collaborative question formulation', async () => {
        // User 1 starts typing a question
        await page1.fill('[data-testid="ask-input"]', 'What are the best practices for');
        
        // User 2 should see live typing
        await page2.waitForFunction(() => {
          const input = document.querySelector('[data-testid="collaborative-question-view"]');
          return input && input.textContent.includes('What are the best practices for');
        });

        // User 2 suggests completion
        await page2.click('[data-testid="suggest-completion"]');
        await page2.fill('[data-testid="suggestion-input"]', ' implementing microservices architecture?');
        await page2.click('[data-testid="send-suggestion"]');

        // User 1 should see suggestion
        await page1.waitForSelector('[data-testid="collaboration-suggestion"]');
        await expect(page1.locator('[data-testid="suggestion-text"]')).toContainText('implementing microservices architecture?');
        
        // User 1 accepts suggestion
        await page1.click('[data-testid="accept-suggestion"]');
        
        // Question should be updated
        const finalQuestion = await page1.inputValue('[data-testid="ask-input"]');
        expect(finalQuestion).toBe('What are the best practices for implementing microservices architecture?');
      });

      await test.step('Test collaborative AI provider selection', async () => {
        // User 1 opens AI provider options
        await page1.click('[data-testid="ai-provider-selector"]');
        
        // User 2 should see provider selection activity
        await page2.waitForSelector('[data-testid="provider-selection-indicator"]');
        
        // User 2 suggests a provider
        await page2.click('[data-testid="suggest-provider"]');
        await page2.click('[data-testid="suggest-anthropic"]');
        await page2.fill('[data-testid="provider-rationale"]', 'Better for architectural discussions');
        await page2.click('[data-testid="send-provider-suggestion"]');

        // User 1 sees suggestion
        await page1.waitForSelector('[data-testid="provider-suggestion"]');
        await expect(page1.locator('[data-testid="suggested-provider"]')).toContainText('Anthropic');
        await expect(page1.locator('[data-testid="suggestion-rationale"]')).toContainText('Better for architectural discussions');
        
        await page1.click('[data-testid="accept-provider-suggestion"]');
        
        // Submit collaborative question
        await page1.click('[data-testid="ask-submit-button"]');
      });

      await test.step('Test real-time response sharing', async () => {
        // Both users should see response generation
        await page1.waitForSelector('[data-testid="ai-response-generating"]');
        await page2.waitForSelector('[data-testid="ai-response-generating"]');

        // Mock AI response
        await page1.evaluate(() => {
          window.mockAIResponse = {
            response: 'Here are the best practices for implementing microservices architecture:\n\n1. Start with a monolith and decompose gradually\n2. Design for failure and implement circuit breakers\n3. Use API gateways for service coordination\n4. Implement proper monitoring and observability',
            metadata: {
              provider: 'anthropic',
              tokens: 150,
              responseTime: 1200
            }
          };
        });

        await page1.click('[data-testid="simulate-ai-response"]');

        // Both users should see the response
        await page1.waitForSelector('[data-testid="ask-response"]');
        await page2.waitForSelector('[data-testid="ask-response"]');

        const response1 = await page1.textContent('[data-testid="ask-response"]');
        const response2 = await page2.textContent('[data-testid="ask-response"]');
        expect(response1).toBe(response2);
      });

      await test.step('Test collaborative follow-up questions', async () => {
        // User 2 adds follow-up question
        await page2.click('[data-testid="add-follow-up"]');
        await page2.fill('[data-testid="follow-up-input"]', 'Can you elaborate on circuit breaker patterns?');
        await page2.click('[data-testid="submit-follow-up"]');

        // User 1 should see follow-up in conversation thread
        await page1.waitForSelector('[data-testid="follow-up-question"]');
        await expect(page1.locator('[data-testid="follow-up-author"]')).toContainText('Member One');
        await expect(page1.locator('[data-testid="follow-up-text"]')).toContainText('Can you elaborate on circuit breaker patterns?');

        // User 1 can respond to follow-up
        await page1.click('[data-testid="respond-to-follow-up"]');
        await page1.fill('[data-testid="follow-up-response"]', 'Great question! Circuit breakers prevent cascading failures...');
        await page1.click('[data-testid="submit-follow-up-response"]');

        // User 2 should see the response
        await page2.waitForSelector('[data-testid="follow-up-response-text"]');
        const responseText = await page2.textContent('[data-testid="follow-up-response-text"]');
        expect(responseText).toContain('Circuit breakers prevent cascading failures');
      });

      await page1.close();
      await page2.close();
      await context1.close();
      await context2.close();
    });
  });

  test.describe('WebSocket Performance and Scalability', () => {
    test('should handle high-frequency message throughput', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test high-frequency updates', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page.click('[data-testid="enable-real-time-collaboration"]');
        await page.waitForSelector('[data-testid="websocket-connected"]');

        // Start performance monitoring
        const startTime = Date.now();
        const _messagesProcessed = 0;

        await page.evaluate(() => {
          window.messagePerformanceTest = {
            startTime: Date.now(),
            messagesProcessed: 0,
            messageBuffer: []
          };
        });

        // Send high-frequency messages
        const messageCount = 100;
        const messages = Array.from({ length: messageCount }, (_, i) => ({
          type: 'cursor_position',
          userId: mockTeamData.users.admin.id,
          position: { line: Math.floor(i / 10), column: i % 10 },
          timestamp: Date.now() + i
        }));

        for (const message of messages) {
          await page.evaluate((msg) => {
            if (window.webSocketConnection) {
              window.webSocketConnection.send(JSON.stringify(msg));
              window.messagePerformanceTest.messagesProcessed++;
            }
          }, message);
          
          // Small delay to avoid overwhelming
          await page.waitForTimeout(10);
        }

        // Wait for all messages to be processed
        await page.waitForFunction(() => {
          return window.messagePerformanceTest.messagesProcessed >= 100;
        });

        const endTime = Date.now();
        const totalTime = endTime - startTime;
        const messagesPerSecond = (messageCount / totalTime) * 1000;

        // Should handle at least 50 messages per second
        expect(messagesPerSecond).toBeGreaterThan(50);
        console.log(`Processed ${messageCount} messages in ${totalTime}ms (${messagesPerSecond.toFixed(2)} msg/sec)`);
      });

      await test.step('Test message batching and debouncing', async () => {
        // Test that rapid cursor movements are batched
        await page.evaluate(() => {
          window.batchingTest = {
            individualMessages: 0,
            batchedMessages: 0
          };
        });

        // Simulate rapid cursor movements
        for (let i = 0; i < 50; i++) {
          await page.evaluate((position) => {
            window.simulateCursorMove?.(position);
          }, { line: 1, column: i });
          
          await page.waitForTimeout(5); // Very rapid movements
        }

        // Wait for batching to complete
        await page.waitForTimeout(1000);

        // Verify message batching occurred
        const batchingStats = await page.evaluate(() => window.batchingTest);
        expect(batchingStats.batchedMessages).toBeLessThan(50); // Should be batched
        expect(batchingStats.batchedMessages).toBeGreaterThan(0); // But some should go through
      });

      await page.close();
      await context.close();
    });

    test('should handle connection recovery under load', async ({ browser }) => {
      const contexts = [];
      const pages = [];

      try {
        await test.step('Create multiple connections under load', async () => {
          const connectionCount = 10;
          
          for (let i = 0; i < connectionCount; i++) {
            const context = await browser.newContext();
            const page = await context.newPage();
            
            await page.goto('http://localhost:3000');
            await page.evaluate((userData, index) => {
              window.currentUser = { 
                ...userData.admin, 
                id: `load-test-user-${index}`,
                name: `Load Test User ${index}` 
              };
              window.currentTeam = userData.team;
            }, mockTeamData, i);

            await page.click('[data-testid="enable-real-time-collaboration"]');
            await page.waitForSelector('[data-testid="websocket-connected"]');
            
            contexts.push(context);
            pages.push(page);
          }

          // Verify all connections are active
          const activeConnections = wsHelper.getActiveConnections();
          expect(activeConnections).toBeGreaterThanOrEqual(connectionCount);
        });

        await test.step('Test mass reconnection scenario', async () => {
          // Simulate server restart by closing all WebSocket connections
          await page.evaluate(() => {
            if (window.webSocketConnection) {
              window.webSocketConnection.close();
            }
          });

          // All pages should attempt reconnection
          for (const page of pages) {
            await page.waitForSelector('[data-testid="websocket-reconnecting"]', { timeout: 5000 });
          }

          // Wait for reconnections to complete
          for (const page of pages) {
            await page.waitForSelector('[data-testid="websocket-connected"]', { timeout: 15000 });
          }

          // Verify all connections are restored
          const restoredConnections = wsHelper.getActiveConnections();
          expect(restoredConnections).toBeGreaterThanOrEqual(pages.length);
        });

        await test.step('Test load balancing and distribution', async () => {
          // Send messages from all connections simultaneously
          const messagePromises = pages.map((page, index) => 
            page.evaluate((userIndex) => {
              const message = {
                type: 'load_test_message',
                userId: `load-test-user-${userIndex}`,
                data: `Message from user ${userIndex}`,
                timestamp: Date.now()
              };
              
              if (window.webSocketConnection) {
                window.webSocketConnection.send(JSON.stringify(message));
              }
            }, index)
          );

          await Promise.all(messagePromises);

          // Verify messages are distributed properly
          await page.waitForTimeout(2000); // Allow time for message processing

          // Check that messages were received by other connections
          for (const page of pages) {
            const messageCount = await page.evaluate(() => {
              return window.receivedLoadTestMessages?.length || 0;
            });
            
            // Each page should receive messages from other users
            expect(messageCount).toBeGreaterThan(0);
          }
        });

      } finally {
        // Cleanup
        for (const page of pages) {
          await page.close();
        }
        for (const context of contexts) {
          await context.close();
        }
      }
    });
  });

  test.describe('WebSocket Error Handling and Edge Cases', () => {
    test('should handle network interruptions gracefully', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test graceful connection loss handling', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page.click('[data-testid="enable-real-time-collaboration"]');
        await page.waitForSelector('[data-testid="websocket-connected"]');

        // Simulate network interruption
        await page.route('**/*', route => route.abort());

        // Connection should detect failure
        await page.waitForSelector('[data-testid="websocket-disconnected"]');
        await expect(page.locator('[data-testid="connection-status"]')).toContainText('Disconnected');

        // Features should degrade gracefully
        await expect(page.locator('[data-testid="offline-mode-indicator"]')).toBeVisible();
        await expect(page.locator('[data-testid="collaborative-features-disabled"]')).toBeVisible();

        // Restore network
        await page.unroute('**/*');

        // Should automatically reconnect
        await page.waitForSelector('[data-testid="websocket-connected"]', { timeout: 10000 });
        await expect(page.locator('[data-testid="connection-status"]')).toContainText('Connected');
      });

      await test.step('Test partial feature degradation', async () => {
        // Simulate WebSocket connection but limited functionality
        await page.evaluate(() => {
          window.limitedConnectivityMode = true;
        });

        // Some features should work, others should show limitations
        await page.click('[data-testid="listen-view-button"]');
        
        // Local recording should work
        await expect(page.locator('[data-testid="local-recording-available"]')).toBeVisible();
        
        // But real-time sharing should be disabled
        await expect(page.locator('[data-testid="real-time-sharing-unavailable"]')).toBeVisible();
        
        // User should see clear indication of limited functionality
        await expect(page.locator('[data-testid="limited-connectivity-warning"]')).toBeVisible();
      });

      await page.close();
      await context.close();
    });

    test('should handle malformed messages and protocol errors', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test malformed message handling', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
        }, mockTeamData);

        await page.click('[data-testid="enable-real-time-collaboration"]');
        await page.waitForSelector('[data-testid="websocket-connected"]');

        // Send malformed messages
        await page.evaluate(() => {
          const malformedMessages = [
            'invalid-json',
            '{"type": "unknown_type"}',
            '{"type": "collaborative_edit", "missing": "required_fields"}',
            null,
            undefined,
            '{"type": "collaborative_edit", "teamId": null}'
          ];

          malformedMessages.forEach((msg, index) => {
            try {
              if (window.webSocketConnection) {
                window.webSocketConnection.send(msg);
              }
            } catch (error) {
              console.log(`Expected error for message ${index}:`, error);
            }
          });
        });

        // Connection should remain stable despite malformed messages
        await page.waitForTimeout(2000);
        await expect(page.locator('[data-testid="websocket-connected"]')).toBeVisible();
        
        // Error handling should be logged but not disrupt service
        await expect(page.locator('[data-testid="connection-status"]')).toContainText('Connected');
      });

      await test.step('Test protocol version mismatch', async () => {
        // Simulate client with different protocol version
        await page.evaluate(() => {
          window.protocolVersion = '2.0'; // Assume server expects 1.0
        });

        // Should handle version mismatch gracefully
        await page.reload();
        await page.click('[data-testid="enable-real-time-collaboration"]');
        
        // Should either negotiate protocol or show compatibility warning
        const connected = await page.locator('[data-testid="websocket-connected"]').isVisible();
        const protocolWarning = await page.locator('[data-testid="protocol-version-warning"]').isVisible();
        
        expect(connected || protocolWarning).toBe(true);
      });

      await page.close();
      await context.close();
    });

    test('should handle memory management during long sessions', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Test memory usage during extended collaboration', async () => {
        await page.goto('http://localhost:3000');
        await page.evaluate((userData) => {
          window.currentUser = userData.admin;
          window.currentTeam = userData.team;
          
          // Track memory usage
          window.memoryTracking = {
            initial: performance.memory ? performance.memory.usedJSHeapSize : 0,
            samples: []
          };
        }, mockTeamData);

        await page.click('[data-testid="enable-real-time-collaboration"]');
        await page.waitForSelector('[data-testid="websocket-connected"]');

        // Simulate extended collaboration session
        for (let i = 0; i < 50; i++) {
          // Generate collaborative events
          await page.evaluate((iteration) => {
            const events = [
              { type: 'collaborative_edit', data: `Edit ${iteration}` },
              { type: 'cursor_position', position: { line: iteration, column: 0 } },
              { type: 'typing_indicator', isTyping: iteration % 2 === 0 }
            ];

            events.forEach(event => {
              if (window.webSocketConnection) {
                window.webSocketConnection.send(JSON.stringify(event));
              }
            });

            // Sample memory usage
            if (performance.memory) {
              window.memoryTracking.samples.push({
                iteration,
                memory: performance.memory.usedJSHeapSize,
                timestamp: Date.now()
              });
            }
          }, i);

          await page.waitForTimeout(100);
        }

        // Check memory usage patterns
        const memoryData = await page.evaluate(() => window.memoryTracking);
        
        if (memoryData.samples.length > 0) {
          const initialMemory = memoryData.initial;
          const finalMemory = memoryData.samples[memoryData.samples.length - 1].memory;
          const memoryIncrease = finalMemory - initialMemory;
          
          // Memory increase should be reasonable (less than 50MB for this test)
          expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024);
          
          console.log(`Memory usage increased by ${(memoryIncrease / 1024 / 1024).toFixed(2)}MB during extended session`);
        }
      });

      await test.step('Test cleanup on session end', async () => {
        // End collaboration session
        await page.click('[data-testid="end-collaboration-session"]');
        await page.waitForSelector('[data-testid="session-ended"]');

        // Wait for cleanup
        await page.waitForTimeout(2000);

        // Force garbage collection if available
        await page.evaluate(() => {
          if (window.gc) {
            window.gc();
          }
        });

        // Verify cleanup occurred
        const cleanupVerification = await page.evaluate(() => {
          return {
            activeConnections: Object.keys(window.activeWebSocketConnections || {}).length,
            eventListeners: window.collaborationEventListeners ? window.collaborationEventListeners.length : 0,
            messageBuffer: window.messageBuffer ? window.messageBuffer.length : 0
          };
        });

        expect(cleanupVerification.activeConnections).toBe(0);
        expect(cleanupVerification.eventListeners).toBe(0);
        expect(cleanupVerification.messageBuffer).toBe(0);
      });

      await page.close();
      await context.close();
    });
  });
});