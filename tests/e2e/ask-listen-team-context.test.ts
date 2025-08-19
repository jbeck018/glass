import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Ask/Listen Features with Team Context End-to-End Tests
 * Tests Ask and Listen features when used within team environments
 */

import { test, expect } from '@playwright/test';
const { 
  mockServices, 
  testDataGenerators, 
  assertionHelpers, 
  performanceHelpers 
} = require('../helpers/teamTestHelpers');

test.describe('Ask/Listen Features with Team Context', () => {
  let page;
  let mockTeamData;
  let mockAskService;
  let mockListenService;
  let mockWebSocketService;

  test.beforeAll(async () => {
    // Setup mock team environment
    mockTeamData = {
      team: {
        id: 'team-ask-listen-001',
        name: 'Ask Listen Test Team',
        settings: {
          session_sharing_default: 'team',
          ai_provider_sharing: true,
          knowledge_base_enabled: true,
          real_time_collaboration: true
        }
      },
      members: [
        { 
          id: 'user-admin-001', 
          role: 'admin', 
          display_name: 'Team Admin',
          preferences: { default_ai_provider: 'anthropic' }
        },
        { 
          id: 'user-member-002', 
          role: 'member', 
          display_name: 'Team Member',
          preferences: { default_ai_provider: 'openai' }
        },
        { 
          id: 'user-collab-003', 
          role: 'member', 
          display_name: 'Collaborator',
          preferences: { default_ai_provider: 'gemini' }
        }
      ],
      sessions: [
        {
          id: 'session-001',
          title: 'Previous Team Discussion',
          type: 'ask',
          team_shared: true,
          created_by: 'user-admin-001',
          ai_responses: 3
        },
        {
          id: 'session-002', 
          title: 'Team Meeting Recording',
          type: 'listen',
          team_shared: true,
          created_by: 'user-member-002',
          transcription_length: 1800
        }
      ],
      knowledgeBase: [
        {
          id: 'kb-001',
          title: 'Team Guidelines',
          content: 'Our team follows specific guidelines for AI usage...',
          visibility: 'team',
          tags: ['guidelines', 'ai', 'team']
        },
        {
          id: 'kb-002',
          title: 'Meeting Protocols',
          content: 'Standard protocols for team meetings and recordings...',
          visibility: 'team',
          tags: ['meetings', 'protocols']
        }
      ]
    };

    // Initialize mock services
    mockAskService = mockServices.createAskService();
    mockListenService = mockServices.createListenService();
    mockWebSocketService = mockServices.createWebSocketService();
  });

  test.beforeEach(async ({ browser }) => {
    page = await browser.newPage();
    
    // Setup API mocking for Ask/Listen with team context
    await page.route('**/api/ask/**', route => {
      const method = route.request().method();
      const body = route.request().postDataJSON();
      
      if (method === 'POST') {
        const mockResponse = {
          success: true,
          data: {
            id: 'ask-response-' + Date.now(),
            question: body.question || 'Test question',
            response: `Mock AI response for team context: ${body.question}. This response considers team knowledge base and previous sessions.`,
            teamContext: {
              teamId: mockTeamData.team.id,
              sharedWithTeam: body.shareWithTeam || false,
              relevantKnowledge: mockTeamData.knowledgeBase.slice(0, 2),
              relatedSessions: mockTeamData.sessions.filter(s => s.type === 'ask')
            },
            metadata: {
              aiProvider: body.aiProvider || 'anthropic',
              responseTime: Math.random() * 2000 + 500,
              tokensUsed: Math.floor(Math.random() * 1000) + 100
            }
          }
        };
        
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockResponse)
        });
      } else {
        route.continue();
      }
    });

    await page.route('**/api/listen/**', route => {
      const method = route.request().method();
      const body = route.request().postDataJSON();
      
      if (method === 'POST' && route.request().url().includes('/start')) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              sessionId: 'listen-session-' + Date.now(),
              teamContext: {
                teamId: mockTeamData.team.id,
                collaborativeMode: body.collaborativeNotes || false,
                sharedTranscription: body.shareTranscription || false
              },
              websocketUrl: 'ws://localhost:3001/ws/listen'
            }
          })
        });
      } else if (method === 'POST' && route.request().url().includes('/transcribe')) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: {
              transcription: 'Mock transcription: This is a team meeting discussing our Q4 objectives and collaboration strategies.',
              confidence: 0.95,
              timestamp: Date.now(),
              speakers: [
                { id: 'speaker-1', name: 'Team Admin', segments: 2 },
                { id: 'speaker-2', name: 'Team Member', segments: 1 }
              ]
            }
          })
        });
      } else {
        route.continue();
      }
    });

    await page.route('**/api/teams/**', route => {
      if (route.request().url().includes('/knowledge')) {
        route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            success: true,
            data: mockTeamData.knowledgeBase
          })
        });
      } else {
        route.continue();
      }
    });

    // Navigate to application with team context
    await page.goto('http://localhost:3000');
    await page.waitForLoadState('networkidle');
    
    // Set team context
    await page.evaluate((teamData) => {
      window.currentTeam = teamData.team;
      window.currentUser = teamData.members[0]; // Default to admin
    }, mockTeamData);
  });

  test.afterEach(async () => {
    await page.close();
  });

  test.describe('Ask Feature with Team Context', () => {
    test('should integrate team knowledge base in Ask responses', async () => {
      await test.step('Navigate to Ask view with team context', async () => {
        await page.click('[data-testid="ask-view-button"]');
        await page.waitForSelector('[data-testid="ask-interface"]');
        
        // Verify team context is displayed
        await expect(page.locator('[data-testid="current-team-indicator"]')).toContainText('Ask Listen Test Team');
        
        // Check team knowledge base integration
        await expect(page.locator('[data-testid="team-knowledge-panel"]')).toBeVisible();
        await expect(page.locator('[data-testid="knowledge-entry-count"]')).toContainText('2 team documents');
      });

      await test.step('Ask question with team context awareness', async () => {
        // Enable team sharing
        await page.check('[data-testid="share-with-team-toggle"]');
        await expect(page.locator('[data-testid="team-sharing-indicator"]')).toBeVisible();
        
        // Ask a team-relevant question
        const question = 'What are our team guidelines for AI usage?';
        await page.fill('[data-testid="ask-input"]', question);
        
        // Verify AI provider selection shows team preferences
        await page.click('[data-testid="ai-provider-selector"]');
        await expect(page.locator('[data-testid="team-preferred-providers"]')).toBeVisible();
        await expect(page.locator('[data-testid="provider-anthropic"]')).toHaveClass(/team-preferred/);
        
        await page.click('[data-testid="provider-anthropic"]');
        await page.click('[data-testid="ask-submit-button"]');
        
        // Wait for response with team context
        await page.waitForSelector('[data-testid="ask-response"]');
        
        // Verify response includes team context
        const response = await page.textContent('[data-testid="ask-response-content"]');
        expect(response).toContain('team knowledge base');
        expect(response).toContain('previous sessions');
        
        // Check team knowledge integration indicators
        await expect(page.locator('[data-testid="knowledge-sources-used"]')).toBeVisible();
        await expect(page.locator('[data-testid="related-team-sessions"]')).toBeVisible();
      });

      await test.step('Verify team sharing and notifications', async () => {
        // Check that session is marked as shared
        await expect(page.locator('[data-testid="shared-with-team-badge"]')).toBeVisible();
        
        // Verify team members can see the session
        await page.click('[data-testid="team-activity-panel"]');
        await expect(page.locator('[data-testid="recent-team-ask-sessions"]')).toBeVisible();
        
        // Check notification was sent to team
        await expect(page.locator('[data-testid="team-notification-sent"]')).toContainText('Team notified');
        
        // Test session appears in team dashboard
        await page.click('[data-testid="team-dashboard-link"]');
        await page.waitForSelector('[data-testid="team-dashboard"]');
        
        const activityFeed = page.locator('[data-testid="activity-feed"]');
        await expect(activityFeed).toContainText('asked about team guidelines');
      });

      await test.step('Test collaborative follow-up questions', async () => {
        // Return to Ask view
        await page.click('[data-testid="ask-view-button"]');
        
        // Simulate team member adding follow-up
        await page.evaluate(() => {
          window.mockTeamMemberAction = {
            type: 'follow_up_question',
            userId: 'user-member-002',
            question: 'Can you elaborate on the AI provider preferences mentioned?'
          };
        });
        
        // Check collaborative indicators appear
        await expect(page.locator('[data-testid="team-collaboration-indicators"]')).toBeVisible();
        await expect(page.locator('[data-testid="member-follow-up-badge"]')).toContainText('Team Member');
        
        // Test threaded conversation view
        await page.click('[data-testid="view-conversation-thread"]');
        await expect(page.locator('[data-testid="conversation-thread-modal"]')).toBeVisible();
        
        await expect(page.locator('[data-testid="original-question"]')).toBeVisible();
        await expect(page.locator('[data-testid="follow-up-questions"]')).toBeVisible();
        
        // Test adding response to follow-up
        await page.fill('[data-testid="thread-response-input"]', 'Based on our team preferences, we primarily use Anthropic for detailed analysis...');
        await page.click('[data-testid="add-thread-response"]');
        
        await expect(page.locator('[data-testid="thread-response-added"]')).toBeVisible();
      });
    });

    test('should handle team AI provider preferences and sharing', async () => {
      await page.click('[data-testid="ask-view-button"]');
      
      await test.step('Test team AI provider preferences', async () => {
        // Check team AI provider settings
        await page.click('[data-testid="team-ai-settings"]');
        await expect(page.locator('[data-testid="team-ai-preferences-panel"]')).toBeVisible();
        
        // Verify shared providers are highlighted
        await expect(page.locator('[data-testid="shared-anthropic-config"]')).toBeVisible();
        await expect(page.locator('[data-testid="shared-openai-config"]')).toBeVisible();
        
        // Test using team-shared AI configuration
        await page.click('[data-testid="use-team-anthropic-config"]');
        await expect(page.locator('[data-testid="using-team-config-indicator"]')).toBeVisible();
        
        // Ask question with team AI config
        await page.fill('[data-testid="ask-input"]', 'Analyze our team collaboration patterns');
        await page.click('[data-testid="ask-submit-button"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        
        // Verify team configuration was used
        await expect(page.locator('[data-testid="ai-config-used"]')).toContainText('Team Anthropic Config');
      });

      await test.step('Test AI cost tracking for team', async () => {
        // Check team AI usage tracking
        await page.click('[data-testid="team-ai-usage-stats"]');
        await expect(page.locator('[data-testid="team-ai-costs-panel"]')).toBeVisible();
        
        // Verify usage attribution
        await expect(page.locator('[data-testid="usage-by-member"]')).toBeVisible();
        await expect(page.locator('[data-testid="usage-by-provider"]')).toBeVisible();
        
        // Test cost alerts
        await expect(page.locator('[data-testid="monthly-usage-progress"]')).toBeVisible();
        
        const usagePercent = await page.getAttribute('[data-testid="usage-progress-bar"]', 'data-percent');
        expect(parseInt(usagePercent)).toBeGreaterThanOrEqual(0);
      });

      await test.step('Test team knowledge base contextual suggestions', async () => {
        // Start typing a question related to team knowledge
        await page.fill('[data-testid="ask-input"]', 'What are our meeting');
        
        // Verify contextual suggestions appear
        await page.waitForSelector('[data-testid="knowledge-suggestions"]');
        await expect(page.locator('[data-testid="suggestion-meeting-protocols"]')).toBeVisible();
        
        // Test clicking suggestion
        await page.click('[data-testid="suggestion-meeting-protocols"]');
        
        // Verify question was auto-completed
        const inputValue = await page.inputValue('[data-testid="ask-input"]');
        expect(inputValue).toContain('meeting protocols');
        
        // Submit and verify knowledge base integration
        await page.click('[data-testid="ask-submit-button"]');
        await page.waitForSelector('[data-testid="ask-response"]');
        
        await expect(page.locator('[data-testid="knowledge-source-meeting-protocols"]')).toBeVisible();
      });
    });

    test('should handle team session history and context', async () => {
      await page.click('[data-testid="ask-view-button"]');
      
      await test.step('Display team session history', async () => {
        // Open team session history
        await page.click('[data-testid="team-session-history"]');
        await expect(page.locator('[data-testid="team-sessions-panel"]')).toBeVisible();
        
        // Verify previous team sessions are shown
        await expect(page.locator('[data-testid="session-previous-team-discussion"]')).toBeVisible();
        
        // Test session filtering
        await page.selectOption('[data-testid="session-filter"]', 'ask');
        await expect(page.locator('[data-testid="session-previous-team-discussion"]')).toBeVisible();
        
        await page.selectOption('[data-testid="session-filter"]', 'listen');
        await expect(page.locator('[data-testid="session-team-meeting-recording"]')).toBeVisible();
      });

      await test.step('Use previous session context', async () => {
        // Select a previous session to reference
        await page.click('[data-testid="reference-session-001"]');
        await expect(page.locator('[data-testid="session-context-selected"]')).toBeVisible();
        
        // Ask follow-up question
        await page.fill('[data-testid="ask-input"]', 'Building on our previous discussion, what are the next steps?');
        await page.click('[data-testid="ask-submit-button"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        
        // Verify session context was used
        await expect(page.locator('[data-testid="referenced-session-indicator"]')).toBeVisible();
        await expect(page.locator('[data-testid="previous-context-used"]')).toContainText('Previous Team Discussion');
      });

      await test.step('Test session continuation and threading', async () => {
        // Test continuing a team conversation
        await page.click('[data-testid="continue-team-conversation"]');
        await expect(page.locator('[data-testid="conversation-thread-view"]')).toBeVisible();
        
        // Verify all team members' contributions are shown
        await expect(page.locator('[data-testid="contribution-user-admin-001"]')).toBeVisible();
        await expect(page.locator('[data-testid="contribution-user-member-002"]')).toBeVisible();
        
        // Add to the conversation thread
        await page.fill('[data-testid="thread-continuation-input"]', 'Adding to our team discussion...');
        await page.click('[data-testid="add-to-thread"]');
        
        await expect(page.locator('[data-testid="thread-updated"]')).toBeVisible();
      });
    });
  });

  test.describe('Listen Feature with Team Context', () => {
    test('should support collaborative listening sessions', async () => {
      await test.step('Start team listening session', async () => {
        await page.click('[data-testid="listen-view-button"]');
        await page.waitForSelector('[data-testid="listen-interface"]');
        
        // Verify team context
        await expect(page.locator('[data-testid="current-team-indicator"]')).toContainText('Ask Listen Test Team');
        
        // Enable collaborative features
        await page.check('[data-testid="collaborative-notes-toggle"]');
        await page.check('[data-testid="share-transcription-toggle"]');
        await page.check('[data-testid="real-time-sharing-toggle"]');
        
        // Configure team sharing settings
        await page.click('[data-testid="team-sharing-settings"]');
        await expect(page.locator('[data-testid="sharing-options-panel"]')).toBeVisible();
        
        await page.check('[data-testid="notify-team-members"]');
        await page.check('[data-testid="allow-member-notes"]');
        
        // Start listening
        await page.click('[data-testid="start-listening-button"]');
        await page.waitForSelector('[data-testid="listening-active-indicator"]');
        
        // Verify team collaboration features are active
        await expect(page.locator('[data-testid="collaborative-mode-active"]')).toBeVisible();
        await expect(page.locator('[data-testid="team-members-listening"]')).toBeVisible();
      });

      await test.step('Test real-time collaborative transcription', async () => {
        // Simulate audio input and transcription
        await page.evaluate(() => {
          window.mockAudioInput = {
            text: 'This is a team meeting discussing our Q4 objectives and collaboration strategies.',
            confidence: 0.95,
            speaker: 'Team Admin'
          };
        });
        
        // Trigger transcription
        await page.click('[data-testid="simulate-audio-input"]');
        
        // Wait for transcription to appear
        await page.waitForSelector('[data-testid="transcription-text"]');
        
        // Verify transcription content
        const transcriptionText = await page.textContent('[data-testid="transcription-text"]');
        expect(transcriptionText).toContain('team meeting discussing our Q4 objectives');
        
        // Check speaker identification
        await expect(page.locator('[data-testid="speaker-team-admin"]')).toBeVisible();
        
        // Verify real-time sharing indicators
        await expect(page.locator('[data-testid="shared-with-team-indicator"]')).toBeVisible();
      });

      await test.step('Test collaborative note-taking', async () => {
        // Open collaborative notes panel
        await page.click('[data-testid="collaborative-notes-panel"]');
        await expect(page.locator('[data-testid="collaborative-editor"]')).toBeVisible();
        
        // Add notes as current user
        await page.fill('[data-testid="notes-editor"]', 'Meeting notes:\n- Q4 objectives discussion\n- Collaboration strategies');
        
        // Simulate other team member adding notes
        await page.evaluate(() => {
          window.mockCollaborativeEdit = {
            userId: 'user-member-002',
            userName: 'Team Member',
            edit: '\n- Budget allocation for new tools',
            position: { line: 3, column: 0 }
          };
        });
        
        // Trigger collaborative edit
        await page.click('[data-testid="simulate-collaborative-edit"]');
        
        // Verify collaborative editing indicators
        await expect(page.locator('[data-testid="collaborator-cursor-user-member-002"]')).toBeVisible();
        await expect(page.locator('[data-testid="edit-by-team-member"]')).toBeVisible();
        
        // Check notes were merged
        const notesContent = await page.textContent('[data-testid="notes-editor"]');
        expect(notesContent).toContain('Budget allocation for new tools');
        
        // Test conflict resolution
        await page.fill('[data-testid="notes-editor"]', notesContent + '\n- Action items to be assigned');
        
        // Verify no conflicts in simple append
        await expect(page.locator('[data-testid="conflict-indicator"]')).not.toBeVisible();
      });

      await test.step('Test team transcription sharing and notifications', async () => {
        // Stop listening session
        await page.click('[data-testid="stop-listening-button"]');
        await page.waitForSelector('[data-testid="session-complete"]');
        
        // Verify session summary generation
        await expect(page.locator('[data-testid="session-summary"]')).toBeVisible();
        
        // Check team sharing options
        await expect(page.locator('[data-testid="share-with-team-panel"]')).toBeVisible();
        await expect(page.locator('[data-testid="team-notification-options"]')).toBeVisible();
        
        // Configure sharing
        await page.check('[data-testid="include-transcription"]');
        await page.check('[data-testid="include-notes"]');
        await page.check('[data-testid="include-summary"]');
        
        // Send to team
        await page.click('[data-testid="share-with-team-button"]');
        await expect(page.locator('[data-testid="shared-successfully"]')).toBeVisible();
        
        // Verify session appears in team dashboard
        await page.click('[data-testid="team-dashboard-link"]');
        await page.waitForSelector('[data-testid="team-dashboard"]');
        
        const recentActivity = page.locator('[data-testid="recent-activity"]');
        await expect(recentActivity).toContainText('Team meeting recorded');
        await expect(recentActivity).toContainText('collaborative notes');
      });
    });

    test('should handle team meeting templates and workflows', async () => {
      await page.click('[data-testid="listen-view-button"]');
      
      await test.step('Use team meeting templates', async () => {
        // Open meeting templates
        await page.click('[data-testid="meeting-templates"]');
        await expect(page.locator('[data-testid="team-templates-panel"]')).toBeVisible();
        
        // Verify team-specific templates
        await expect(page.locator('[data-testid="template-daily-standup"]')).toBeVisible();
        await expect(page.locator('[data-testid="template-quarterly-review"]')).toBeVisible();
        await expect(page.locator('[data-testid="template-project-kickoff"]')).toBeVisible();
        
        // Select a template
        await page.click('[data-testid="template-daily-standup"]');
        await expect(page.locator('[data-testid="template-applied"]')).toBeVisible();
        
        // Verify template structure
        await expect(page.locator('[data-testid="agenda-items"]')).toBeVisible();
        await expect(page.locator('[data-testid="meeting-objectives"]')).toBeVisible();
        
        // Check pre-configured team settings
        const collaborativeNotes = await page.isChecked('[data-testid="collaborative-notes-toggle"]');
        expect(collaborativeNotes).toBe(true);
        
        const shareTranscription = await page.isChecked('[data-testid="share-transcription-toggle"]');
        expect(shareTranscription).toBe(true);
      });

      await test.step('Test automated team workflows', async () => {
        // Start listening with template
        await page.click('[data-testid="start-listening-button"]');
        
        // Verify automated workflow triggers
        await expect(page.locator('[data-testid="workflow-automation-active"]')).toBeVisible();
        
        // Simulate meeting progress tracking
        await page.evaluate(() => {
          window.mockMeetingProgress = {
            currentAgendaItem: 1,
            completedItems: 0,
            estimatedTimeRemaining: 900 // 15 minutes
          };
        });
        
        // Check progress indicators
        await expect(page.locator('[data-testid="agenda-progress"]')).toBeVisible();
        await expect(page.locator('[data-testid="time-tracking"]')).toContainText('15 min remaining');
        
        // Test automatic action item detection
        await page.evaluate(() => {
          window.mockAudioInput = {
            text: 'John, can you follow up on the API documentation by Friday?',
            confidence: 0.93,
            speaker: 'Team Admin'
          };
        });
        
        await page.click('[data-testid="simulate-audio-input"]');
        
        // Verify action item detection
        await page.waitForSelector('[data-testid="action-item-detected"]');
        await expect(page.locator('[data-testid="action-assignee"]')).toContainText('John');
        await expect(page.locator('[data-testid="action-deadline"]')).toContainText('Friday');
      });

      await test.step('Test team integration with external tools', async () => {
        // Check calendar integration
        await page.click('[data-testid="calendar-integration"]');
        await expect(page.locator('[data-testid="calendar-events-panel"]')).toBeVisible();
        
        // Verify meeting context from calendar
        await expect(page.locator('[data-testid="calendar-meeting-title"]')).toContainText('Daily Standup');
        await expect(page.locator('[data-testid="meeting-attendees"]')).toBeVisible();
        
        // Test task management integration
        await page.click('[data-testid="task-integration"]');
        await expect(page.locator('[data-testid="task-management-panel"]')).toBeVisible();
        
        // Create task from action item
        await page.click('[data-testid="create-task-from-action"]');
        await expect(page.locator('[data-testid="task-creation-modal"]')).toBeVisible();
        
        await page.fill('[data-testid="task-title"]', 'Follow up on API documentation');
        await page.selectOption('[data-testid="task-assignee"]', 'John');
        await page.fill('[data-testid="task-due-date"]', '2024-12-20');
        
        await page.click('[data-testid="create-task"]');
        await expect(page.locator('[data-testid="task-created"]')).toBeVisible();
      });
    });

    test('should handle speaker identification and team member recognition', async () => {
      await page.click('[data-testid="listen-view-button"]');
      
      await test.step('Configure team member voice profiles', async () => {
        // Open speaker identification settings
        await page.click('[data-testid="speaker-identification-settings"]');
        await expect(page.locator('[data-testid="speaker-settings-panel"]')).toBeVisible();
        
        // Verify team member profiles
        await expect(page.locator('[data-testid="voice-profile-team-admin"]')).toBeVisible();
        await expect(page.locator('[data-testid="voice-profile-team-member"]')).toBeVisible();
        
        // Test voice profile training
        await page.click('[data-testid="train-voice-profile"]');
        await expect(page.locator('[data-testid="voice-training-modal"]')).toBeVisible();
        
        // Simulate voice training process
        await page.click('[data-testid="start-voice-training"]');
        await expect(page.locator('[data-testid="training-in-progress"]')).toBeVisible();
        
        // Complete training
        await page.evaluate(() => {
          setTimeout(() => {
            window.dispatchEvent(new CustomEvent('voiceTrainingComplete', {
              detail: { profileId: 'team-admin', accuracy: 0.94 }
            }));
          }, 1000);
        });
        
        await page.waitForSelector('[data-testid="training-complete"]');
        await expect(page.locator('[data-testid="profile-accuracy"]')).toContainText('94%');
      });

      await test.step('Test real-time speaker identification', async () => {
        // Start listening session
        await page.click('[data-testid="start-listening-button"]');
        
        // Simulate multiple speakers
        const speakers = [
          { name: 'Team Admin', text: 'Welcome everyone to today\'s standup meeting.' },
          { name: 'Team Member', text: 'I completed the user authentication feature yesterday.' },
          { name: 'Collaborator', text: 'I\'m working on the database optimization today.' }
        ];
        
        for (const speaker of speakers) {
          await page.evaluate((speakerData) => {
            window.mockAudioInput = {
              text: speakerData.text,
              speaker: speakerData.name,
              confidence: 0.92
            };
          }, speaker);
          
          await page.click('[data-testid="simulate-audio-input"]');
          await page.waitForTimeout(500);
          
          // Verify speaker identification
          await expect(page.locator(`[data-testid="speaker-${speaker.name.toLowerCase().replace(' ', '-')}"]`)).toBeVisible();
        }
        
        // Check speaker timeline
        await expect(page.locator('[data-testid="speaker-timeline"]')).toBeVisible();
        
        const speakerSegments = await page.locator('[data-testid^="speaker-segment-"]').count();
        expect(speakerSegments).toBe(3);
      });

      await test.step('Test speaker analytics and insights', async () => {
        // Stop listening to generate analytics
        await page.click('[data-testid="stop-listening-button"]');
        await page.waitForSelector('[data-testid="session-analytics"]');
        
        // Check speaker analytics
        await expect(page.locator('[data-testid="speaker-stats"]')).toBeVisible();
        await expect(page.locator('[data-testid="speaking-time-distribution"]')).toBeVisible();
        
        // Verify individual speaker metrics
        await expect(page.locator('[data-testid="team-admin-speaking-time"]')).toBeVisible();
        await expect(page.locator('[data-testid="team-member-speaking-time"]')).toBeVisible();
        
        // Check participation balance
        await expect(page.locator('[data-testid="participation-balance-chart"]')).toBeVisible();
        
        // Test team communication insights
        await page.click('[data-testid="communication-insights"]');
        await expect(page.locator('[data-testid="insights-panel"]')).toBeVisible();
        
        await expect(page.locator('[data-testid="meeting-dynamics"]')).toContainText('Balanced participation');
        await expect(page.locator('[data-testid="engagement-level"]')).toBeVisible();
      });
    });
  });

  test.describe('Cross-Feature Team Integration', () => {
    test('should integrate Ask and Listen features seamlessly', async () => {
      await test.step('Use Listen transcription in Ask queries', async () => {
        // Start with a Listen session
        await page.click('[data-testid="listen-view-button"]');
        await page.click('[data-testid="start-listening-button"]');
        
        // Generate some transcription content
        await page.evaluate(() => {
          window.mockAudioInput = {
            text: 'We discussed the new product roadmap and identified three key challenges: scalability, user experience, and market timing.',
            confidence: 0.96,
            speaker: 'Team Admin'
          };
        });
        
        await page.click('[data-testid="simulate-audio-input"]');
        await page.click('[data-testid="stop-listening-button"]');
        
        // Switch to Ask view
        await page.click('[data-testid="ask-view-button"]');
        
        // Reference the listening session
        await page.click('[data-testid="reference-recent-session"]');
        await expect(page.locator('[data-testid="session-reference-selected"]')).toBeVisible();
        
        // Ask a question about the transcription
        await page.fill('[data-testid="ask-input"]', 'Based on our recent discussion, what strategies can we use to address the scalability challenges?');
        await page.click('[data-testid="ask-submit-button"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        
        // Verify the response references the listening session
        await expect(page.locator('[data-testid="referenced-transcription"]')).toBeVisible();
        await expect(page.locator('[data-testid="session-context-indicator"]')).toContainText('Recent team discussion');
      });

      await test.step('Generate Ask summaries for Listen sessions', async () => {
        // Open recent Listen session
        await page.click('[data-testid="listen-view-button"]');
        await page.click('[data-testid="recent-sessions"]');
        await page.click('[data-testid="session-team-meeting-recording"]');
        
        // Use Ask to generate insights
        await page.click('[data-testid="generate-insights-with-ask"]');
        await expect(page.locator('[data-testid="ask-integration-panel"]')).toBeVisible();
        
        // Select insight type
        await page.click('[data-testid="insight-action-items"]');
        await page.click('[data-testid="insight-key-decisions"]');
        await page.click('[data-testid="insight-next-steps"]');
        
        // Generate insights
        await page.click('[data-testid="generate-insights"]');
        await page.waitForSelector('[data-testid="insights-generated"]');
        
        // Verify structured insights
        await expect(page.locator('[data-testid="action-items-list"]')).toBeVisible();
        await expect(page.locator('[data-testid="key-decisions-list"]')).toBeVisible();
        await expect(page.locator('[data-testid="next-steps-list"]')).toBeVisible();
        
        // Test sharing insights with team
        await page.click('[data-testid="share-insights-with-team"]');
        await expect(page.locator('[data-testid="insights-shared"]')).toBeVisible();
      });

      await test.step('Create team knowledge base from Ask/Listen sessions', async () => {
        // Navigate to team knowledge base
        await page.click('[data-testid="team-knowledge-base"]');
        await expect(page.locator('[data-testid="knowledge-base-panel"]')).toBeVisible();
        
        // Create knowledge entry from session
        await page.click('[data-testid="create-from-session"]');
        await expect(page.locator('[data-testid="session-selection-modal"]')).toBeVisible();
        
        // Select recent Ask and Listen sessions
        await page.check('[data-testid="select-ask-session-001"]');
        await page.check('[data-testid="select-listen-session-002"]');
        
        await page.click('[data-testid="create-knowledge-entry"]');
        await expect(page.locator('[data-testid="knowledge-entry-form"]')).toBeVisible();
        
        // Verify auto-populated content
        const title = await page.inputValue('[data-testid="knowledge-title"]');
        expect(title).toContain('Team Discussion Summary');
        
        const content = await page.textContent('[data-testid="knowledge-content"]');
        expect(content).toContain('scalability challenges');
        expect(content).toContain('product roadmap');
        
        // Add additional context
        await page.fill('[data-testid="knowledge-tags"]', 'product-roadmap, scalability, team-decisions');
        
        // Save knowledge entry
        await page.click('[data-testid="save-knowledge-entry"]');
        await expect(page.locator('[data-testid="knowledge-entry-created"]')).toBeVisible();
        
        // Verify entry appears in team knowledge base
        await expect(page.locator('[data-testid="knowledge-entry-team-discussion-summary"]')).toBeVisible();
      });
    });

    test('should handle team performance analytics across features', async () => {
      await test.step('Aggregate team usage analytics', async () => {
        // Navigate to team analytics
        await page.click('[data-testid="team-analytics"]');
        await expect(page.locator('[data-testid="analytics-dashboard"]')).toBeVisible();
        
        // Check feature usage metrics
        await expect(page.locator('[data-testid="ask-usage-metrics"]')).toBeVisible();
        await expect(page.locator('[data-testid="listen-usage-metrics"]')).toBeVisible();
        
        // Verify cross-feature metrics
        await expect(page.locator('[data-testid="ask-listen-integration-usage"]')).toBeVisible();
        await expect(page.locator('[data-testid="knowledge-base-growth"]')).toBeVisible();
        
        // Check collaboration metrics
        await expect(page.locator('[data-testid="team-collaboration-score"]')).toBeVisible();
        await expect(page.locator('[data-testid="session-sharing-rate"]')).toBeVisible();
      });

      await test.step('Generate team productivity insights', async () => {
        // Open productivity insights
        await page.click('[data-testid="productivity-insights"]');
        await expect(page.locator('[data-testid="insights-panel"]')).toBeVisible();
        
        // Check AI-generated insights
        await expect(page.locator('[data-testid="most-productive-times"]')).toBeVisible();
        await expect(page.locator('[data-testid="feature-adoption-trends"]')).toBeVisible();
        await expect(page.locator('[data-testid="collaboration-patterns"]')).toBeVisible();
        
        // Test insight filtering
        await page.selectOption('[data-testid="insights-period"]', '30d');
        await page.check('[data-testid="filter-ask-insights"]');
        await page.check('[data-testid="filter-listen-insights"]');
        
        // Generate custom report
        await page.click('[data-testid="generate-custom-report"]');
        await expect(page.locator('[data-testid="custom-report-modal"]')).toBeVisible();
        
        await page.check('[data-testid="include-usage-metrics"]');
        await page.check('[data-testid="include-collaboration-metrics"]');
        await page.check('[data-testid="include-performance-insights"]');
        
        await page.click('[data-testid="generate-report"]');
        await page.waitForSelector('[data-testid="report-generated"]');
        
        // Verify report content
        await expect(page.locator('[data-testid="report-summary"]')).toBeVisible();
        await expect(page.locator('[data-testid="report-recommendations"]')).toBeVisible();
      });
    });

    test('should maintain team context across feature switches', async () => {
      await test.step('Preserve team context during navigation', async () => {
        // Set initial team context
        await page.click('[data-testid="team-selector"]');
        await page.click('[data-testid="team-ask-listen-001"]');
        
        // Verify context in Ask view
        await page.click('[data-testid="ask-view-button"]');
        await expect(page.locator('[data-testid="current-team-context"]')).toContainText('Ask Listen Test Team');
        
        // Switch to Listen view
        await page.click('[data-testid="listen-view-button"]');
        await expect(page.locator('[data-testid="current-team-context"]')).toContainText('Ask Listen Test Team');
        
        // Check team-specific settings persist
        const collaborativeNotes = await page.isChecked('[data-testid="collaborative-notes-toggle"]');
        expect(collaborativeNotes).toBe(true); // Should match team preferences
        
        // Switch back to Ask view
        await page.click('[data-testid="ask-view-button"]');
        
        const teamSharing = await page.isChecked('[data-testid="share-with-team-toggle"]');
        expect(teamSharing).toBe(true); // Should remember team sharing preference
      });

      await test.step('Test session continuity across features', async () => {
        // Start a session in Listen
        await page.click('[data-testid="listen-view-button"]');
        await page.click('[data-testid="start-listening-button"]');
        
        // Generate some content
        await page.evaluate(() => {
          window.mockAudioInput = {
            text: 'Let\'s discuss the implementation strategy for the new feature.',
            confidence: 0.94
          };
        });
        
        await page.click('[data-testid="simulate-audio-input"]');
        
        // Switch to Ask while listening session is active
        await page.click('[data-testid="ask-view-button"]');
        
        // Verify session remains active
        await expect(page.locator('[data-testid="active-listen-session-indicator"]')).toBeVisible();
        
        // Ask a question related to the ongoing session
        await page.fill('[data-testid="ask-input"]', 'What are the best practices for implementing this type of feature?');
        await page.check('[data-testid="reference-active-session"]');
        await page.click('[data-testid="ask-submit-button"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        
        // Verify response considers the active listening context
        await expect(page.locator('[data-testid="active-session-context"]')).toBeVisible();
        
        // Return to Listen view and verify session continuity
        await page.click('[data-testid="listen-view-button"]');
        await expect(page.locator('[data-testid="listening-active-indicator"]')).toBeVisible();
        
        const transcriptionContent = await page.textContent('[data-testid="transcription-text"]');
        expect(transcriptionContent).toContain('implementation strategy');
      });
    });
  });

  test.describe('Team Context Performance and Edge Cases', () => {
    test('should handle large team datasets efficiently', async () => {
      // Setup large team mock data
      const largeTeamData = {
        ...mockTeamData,
        members: Array.from({ length: 50 }, (_, i) => ({
          id: `user-${i}`,
          role: i < 5 ? 'admin' : i < 25 ? 'member' : 'viewer',
          display_name: `Team Member ${i + 1}`,
          last_active: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000)
        })),
        sessions: Array.from({ length: 100 }, (_, i) => ({
          id: `session-${i}`,
          title: `Session ${i + 1}`,
          type: i % 2 === 0 ? 'ask' : 'listen',
          created_at: new Date(Date.now() - Math.random() * 60 * 24 * 60 * 60 * 1000)
        }))
      };

      await page.evaluate((data) => {
        window.largeTeamMockData = data;
      }, largeTeamData);

      const performanceStart = Date.now();

      // Test Ask view with large team context
      await page.click('[data-testid="ask-view-button"]');
      await page.waitForSelector('[data-testid="ask-interface"]');

      // Verify performance with large member list
      await page.click('[data-testid="team-members-dropdown"]');
      await page.waitForSelector('[data-testid="members-list"]');

      const loadTime = Date.now() - performanceStart;
      expect(loadTime).toBeLessThan(3000); // Should load within 3 seconds

      // Test pagination or virtualization
      const visibleMembers = await page.locator('[data-testid^="member-item-"]').count();
      expect(visibleMembers).toBeLessThanOrEqual(20); // Should limit initial render

      // Test search functionality with large dataset
      await page.fill('[data-testid="member-search"]', 'Member 25');
      await page.waitForTimeout(300); // Debounce delay

      const searchResults = await page.locator('[data-testid^="member-item-"]').count();
      expect(searchResults).toBeLessThanOrEqual(5); // Should filter efficiently
    });

    test('should handle team context error scenarios gracefully', async () => {
      // Test offline/connection error scenarios
      await page.route('**/api/teams/**', route => {
        route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Internal server error' })
        });
      });

      await test.step('Handle team data loading errors', async () => {
        await page.click('[data-testid="ask-view-button"]');
        
        // Should show error state but allow basic functionality
        await expect(page.locator('[data-testid="team-loading-error"]')).toBeVisible();
        await expect(page.locator('[data-testid="fallback-mode-indicator"]')).toBeVisible();
        
        // Basic Ask functionality should still work
        await page.fill('[data-testid="ask-input"]', 'Test question in fallback mode');
        await page.click('[data-testid="ask-submit-button"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        // Should work but without team context
        await expect(page.locator('[data-testid="no-team-context-warning"]')).toBeVisible();
      });

      await test.step('Handle partial team feature failures', async () => {
        // Restore team API but simulate knowledge base failure
        await page.route('**/api/teams/**', route => {
          if (route.request().url().includes('/knowledge')) {
            route.fulfill({ status: 503, body: JSON.stringify({ error: 'Service unavailable' }) });
          } else {
            route.continue();
          }
        });

        await page.reload();
        await page.click('[data-testid="ask-view-button"]');
        
        // Team context should work but knowledge integration should degrade gracefully
        await expect(page.locator('[data-testid="current-team-indicator"]')).toBeVisible();
        await expect(page.locator('[data-testid="knowledge-service-unavailable"]')).toBeVisible();
        
        // Ask should still function without knowledge integration
        await page.fill('[data-testid="ask-input"]', 'Question without knowledge base');
        await page.click('[data-testid="ask-submit-button"]');
        
        await page.waitForSelector('[data-testid="ask-response"]');
        await expect(page.locator('[data-testid="limited-context-warning"]')).toBeVisible();
      });
    });
  });
});