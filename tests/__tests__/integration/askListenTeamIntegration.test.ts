import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Ask/Listen Features Team Integration Tests
 * Comprehensive tests for Ask and Listen features with team collaboration context
 */

const { 
  mockServices, 
  testDataGenerators, 
  assertionHelpers, 
  performanceHelpers, 
  securityHelpers 
} = require('../../helpers/teamTestHelpers');

// Mock Electron modules
jest.mock('electron', () => ({
  ipcMain: {
    handle: jest.fn(),
    on: jest.fn(),
  },
  ipcRenderer: {
    invoke: jest.fn(),
    on: jest.fn(),
    send: jest.fn(),
  },
  BrowserWindow: jest.fn(),
}));

describe('Ask/Listen Team Integration Tests', () => {
  let askService;
  let listenService;
  let teamService;
  let collaborationService;
  let teamContextService;
  let websocketService;
  let mockDatabase;
  let testTeam;
  let testUsers;

  beforeAll(async () => {
    // Setup test environment
    process.env.NODE_ENV = 'test';
    process.env.SKIP_FIREBASE_INIT = 'true';
    
    // Initialize services
    mockDatabase = mockServices.createMockDatabase();
    askService = mockServices.createAskService();
    listenService = mockServices.createListenService();
    teamService = mockServices.createTeamService();
    collaborationService = mockServices.createCollaborationService();
    teamContextService = mockServices.createTeamContextService();
    websocketService = mockServices.createWebSocketService();
    
    // Create test data
    testUsers = {
      admin: testDataGenerators.createTestUser({ role: 'admin', id: 'user-admin' }),
      member1: testDataGenerators.createTestUser({ role: 'member', id: 'user-member1' }),
      member2: testDataGenerators.createTestUser({ role: 'member', id: 'user-member2' }),
      viewer: testDataGenerators.createTestUser({ role: 'viewer', id: 'user-viewer' }),
    };
    
    testTeam = testDataGenerators.createTestTeam({
      id: 'team-integration-test',
      name: 'Integration Test Team',
      created_by: testUsers.admin.id,
    });
  });

  beforeEach(async () => {
    // Reset mocks
    jest.clearAllMocks();
    
    // Setup service implementations
    await setupServiceMocks();
    
    // Setup team context
    await setupTeamContext();
  });

  afterEach(async () => {
    // Cleanup after each test
    await cleanupTestContext();
  });

  describe('Ask Feature with Team Context', () => {
    describe('Basic Ask Functionality with Teams', () => {
      it('should ask question with team context and share response', async () => {
        const workflow = async () => {
          // 1. Set team context
          await teamContextService.setActiveTeam(testTeam.id, testUsers.member1.id);
          
          // 2. Submit ask request with team sharing
          const askRequest = {
            question: 'What are our team objectives for Q4?',
            teamContext: {
              teamId: testTeam.id,
              shareWithTeam: true,
              includeTeamKnowledge: true,
            },
            user: testUsers.member1,
          };
          
          const response = await askService.submitQuestion(askRequest);
          
          // 3. Verify response includes team context
          assertionHelpers.assertValidAskResponse(response);
          expect(response.teamContext).toBeDefined();
          expect(response.teamContext.teamId).toBe(testTeam.id);
          expect(response.teamContext.sharedWithTeam).toBe(true);
          
          // 4. Verify team members can access shared response
          const sharedResponses = await teamService.getSharedAskResponses(
            testTeam.id, 
            testUsers.member2.id
          );
          
          expect(sharedResponses).toHaveLength(1);
          expect(sharedResponses[0].id).toBe(response.id);
          
          return response;
        };
        
        const { result, duration } = await performanceHelpers.measureOperation(workflow, 2000);
        
        expect(result).toBeDefined();
        expect(result.answer).toBeDefined();
        expect(duration).toBeLessThan(2000);
      });

      it('should incorporate team knowledge into ask responses', async () => {
        // Setup team knowledge base
        await setupTeamKnowledgeBase();
        
        const workflow = async () => {
          await teamContextService.setActiveTeam(testTeam.id, testUsers.member1.id);
          
          const askRequest = {
            question: 'What was discussed in our last meeting?',
            teamContext: {
              teamId: testTeam.id,
              includeTeamKnowledge: true,
              knowledgeScope: 'recent_meetings',
            },
            user: testUsers.member1,
          };
          
          const response = await askService.submitQuestion(askRequest);
          
          // Verify team knowledge was incorporated
          expect(response.knowledgeSources).toBeDefined();
          expect(response.knowledgeSources.some(s => s.type === 'team_meeting')).toBe(true);
          expect(response.answer).toContain('meeting discussion');
          
          return response;
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 3000);
        expect(result.knowledgeSources).toHaveLength(expect.any(Number));
      });

      it('should handle private ask requests (no team sharing)', async () => {
        const workflow = async () => {
          await teamContextService.setActiveTeam(testTeam.id, testUsers.member1.id);
          
          const askRequest = {
            question: 'Personal question not for team',
            teamContext: {
              teamId: testTeam.id,
              shareWithTeam: false,
              includeTeamKnowledge: false,
            },
            user: testUsers.member1,
          };
          
          const response = await askService.submitQuestion(askRequest);
          
          // Verify response is private
          expect(response.teamContext.sharedWithTeam).toBe(false);
          
          // Verify other team members cannot access
          const sharedResponses = await teamService.getSharedAskResponses(
            testTeam.id, 
            testUsers.member2.id
          );
          
          expect(sharedResponses).toHaveLength(0);
          
          return response;
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 1500);
        expect(result.teamContext.sharedWithTeam).toBe(false);
      });
    });

    describe('Team Permission Integration', () => {
      it('should enforce team permissions for ask features', async () => {
        const workflow = async () => {
          // Viewer should have limited access
          await teamContextService.setActiveTeam(testTeam.id, testUsers.viewer.id);
          
          const askRequest = {
            question: 'Test question',
            teamContext: {
              teamId: testTeam.id,
              shareWithTeam: true,
              adminOnlyFeatures: true, // Should be blocked
            },
            user: testUsers.viewer,
          };
          
          // Should throw permission error
          await expect(askService.submitQuestion(askRequest))
            .rejects.toThrow('Insufficient permissions');
          
          // Member should have access
          askRequest.user = testUsers.member1;
          askRequest.teamContext.adminOnlyFeatures = false;
          
          const response = await askService.submitQuestion(askRequest);
          expect(response).toBeDefined();
          
          return response;
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 1000);
        expect(result).toBeDefined();
      });

      it('should handle cross-team data isolation in ask', async () => {
        // Create second team
        const otherTeam = testDataGenerators.createTestTeam({
          id: 'other-team',
          created_by: 'other-user',
        });
        
        await securityHelpers.assertTenantIsolation(
          async (user) => {
            await teamContextService.setActiveTeam(testTeam.id, user.id);
            
            const askRequest = {
              question: 'Team-specific question',
              teamContext: {
                teamId: testTeam.id,
                includeTeamKnowledge: true,
              },
              user,
            };
            
            const response = await askService.submitQuestion(askRequest);
            
            // Verify no cross-team data leakage
            expect(response.knowledgeSources.every(s => 
              s.teamId === testTeam.id || !s.teamId
            )).toBe(true);
            
            return response;
          },
          testUsers.member1,
          { id: 'unauthorized-user', teamId: otherTeam.id }
        );
      });
    });
  });

  describe('Listen Feature with Team Collaboration', () => {
    describe('Team Listening Sessions', () => {
      it('should start collaborative listening session', async () => {
        const workflow = async () => {
          // 1. Start team listening session
          await teamContextService.setActiveTeam(testTeam.id, testUsers.member1.id);
          
          const sessionConfig = {
            teamId: testTeam.id,
            hostUserId: testUsers.member1.id,
            collaborativeMode: true,
            sharedTranscription: true,
            allowMemberJoining: true,
          };
          
          const session = await listenService.startTeamSession(sessionConfig);
          
          // 2. Verify session created with team context
          assertionHelpers.assertValidListenSession(session);
          expect(session.teamContext).toBeDefined();
          expect(session.teamContext.teamId).toBe(testTeam.id);
          expect(session.collaborativeMode).toBe(true);
          
          // 3. Another member joins session
          const joinResult = await listenService.joinTeamSession(
            session.id, 
            testUsers.member2.id
          );
          
          expect(joinResult.success).toBe(true);
          expect(joinResult.participantId).toBeDefined();
          
          return session;
        };
        
        const { result, duration } = await performanceHelpers.measureOperation(workflow, 2000);
        
        expect(result).toBeDefined();
        expect(result.participants).toContain(testUsers.member1.id);
        expect(duration).toBeLessThan(2000);
      });

      it('should handle real-time transcription sharing', async () => {
        const session = await setupCollaborativeSession();
        
        const workflow = async () => {
          // 1. Host speaks (transcription generated)
          const transcriptionData = {
            sessionId: session.id,
            speaker: testUsers.member1.id,
            text: 'Welcome to our team meeting about Q4 planning',
            timestamp: Date.now(),
            confidence: 0.95,
          };
          
          await listenService.addTranscription(transcriptionData);
          
          // 2. Verify all participants receive transcription
          const member2Transcription = await listenService.getSessionTranscription(
            session.id, 
            testUsers.member2.id
          );
          
          expect(member2Transcription.segments).toHaveLength(1);
          expect(member2Transcription.segments[0].text).toBe(transcriptionData.text);
          
          // 3. Second member adds notes
          const notesData = {
            sessionId: session.id,
            userId: testUsers.member2.id,
            content: 'Key point: Q4 planning focus',
            timestamp: Date.now(),
          };
          
          await collaborationService.addSessionNotes(notesData);
          
          // 4. Verify notes are shared
          const sessionNotes = await collaborationService.getSessionNotes(session.id);
          expect(sessionNotes).toHaveLength(1);
          expect(sessionNotes[0].content).toBe(notesData.content);
          
          return {
            transcription: member2Transcription,
            notes: sessionNotes,
          };
        };
        
        const { result, duration } = await performanceHelpers.measureOperation(workflow, 1500);
        
        expect(result.transcription.segments).toHaveLength(1);
        expect(result.notes).toHaveLength(1);
        expect(duration).toBeLessThan(1500);
      });

      it('should generate team summary from collaborative session', async () => {
        const session = await setupCollaborativeSessionWithContent();
        
        const workflow = async () => {
          // 1. End session
          await listenService.endTeamSession(session.id, testUsers.member1.id);
          
          // 2. Generate team summary
          const summaryRequest = {
            sessionId: session.id,
            teamId: testTeam.id,
            includeAllParticipants: true,
            summaryType: 'meeting_minutes',
          };
          
          const summary = await listenService.generateTeamSummary(summaryRequest);
          
          // 3. Verify summary includes team context
          assertionHelpers.assertValidSummary(summary);
          expect(summary.teamContext).toBeDefined();
          expect(summary.participants).toHaveLength(2);
          expect(summary.content).toContain('meeting');
          
          // 4. Verify all team members can access summary
          const teamSummaries = await teamService.getTeamSummaries(
            testTeam.id, 
            testUsers.admin.id
          );
          
          expect(teamSummaries.some(s => s.id === summary.id)).toBe(true);
          
          return summary;
        };
        
        const { result, duration } = await performanceHelpers.measureOperation(workflow, 3000);
        
        expect(result).toBeDefined();
        expect(result.content).toBeDefined();
        expect(duration).toBeLessThan(3000);
      });
    });

    describe('Team Knowledge Integration', () => {
      it('should add session content to team knowledge base', async () => {
        const session = await setupCollaborativeSessionWithContent();
        
        const workflow = async () => {
          // 1. End session with knowledge capture
          const endConfig = {
            sessionId: session.id,
            addToKnowledgeBase: true,
            knowledgeCategories: ['meetings', 'planning'],
            teamId: testTeam.id,
          };
          
          await listenService.endTeamSession(session.id, testUsers.member1.id, endConfig);
          
          // 2. Verify content added to team knowledge
          const teamKnowledge = await teamService.getTeamKnowledge(
            testTeam.id, 
            testUsers.member1.id
          );
          
          expect(teamKnowledge.some(k => 
            k.sourceType === 'listen_session' && k.sourceId === session.id
          )).toBe(true);
          
          // 3. Test knowledge search
          const searchResults = await teamService.searchTeamKnowledge(
            testTeam.id,
            'planning',
            testUsers.member2.id
          );
          
          expect(searchResults.some(r => r.sourceId === session.id)).toBe(true);
          
          return {
            teamKnowledge,
            searchResults,
          };
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 2000);
        
        expect(result.teamKnowledge).toBeDefined();
        expect(result.searchResults).toBeDefined();
      });

      it('should handle session permissions and access control', async () => {
        const session = await setupCollaborativeSession();
        
        const workflow = async () => {
          // 1. Viewer tries to join session
          const viewerJoin = await listenService.joinTeamSession(
            session.id, 
            testUsers.viewer.id
          );
          
          // Should be allowed based on team settings
          expect(viewerJoin.success).toBe(true);
          expect(viewerJoin.role).toBe('observer'); // Limited participation
          
          // 2. Viewer tries to add notes (should be restricted)
          const notesAttempt = collaborationService.addSessionNotes({
            sessionId: session.id,
            userId: testUsers.viewer.id,
            content: 'Viewer notes',
          });
          
          await expect(notesAttempt).rejects.toThrow('Insufficient permissions');
          
          // 3. Member can add notes
          const memberNotes = await collaborationService.addSessionNotes({
            sessionId: session.id,
            userId: testUsers.member1.id,
            content: 'Member notes',
          });
          
          expect(memberNotes.success).toBe(true);
          
          return {
            viewerJoin,
            memberNotes,
          };
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 1500);
        
        expect(result.viewerJoin.success).toBe(true);
        expect(result.memberNotes.success).toBe(true);
      });
    });
  });

  describe('Cross-Feature Integration', () => {
    describe('Ask Questions About Listen Sessions', () => {
      it('should ask questions about team listen sessions', async () => {
        // Setup completed listen session
        const session = await setupCompletedListenSession();
        
        const workflow = async () => {
          await teamContextService.setActiveTeam(testTeam.id, testUsers.member2.id);
          
          // Ask question about the session
          const askRequest = {
            question: `What were the key points from session ${session.id}?`,
            teamContext: {
              teamId: testTeam.id,
              includeTeamKnowledge: true,
              sessionReference: session.id,
            },
            user: testUsers.member2,
          };
          
          const response = await askService.submitQuestion(askRequest);
          
          // Verify response references session content
          expect(response.knowledgeSources.some(s => 
            s.type === 'listen_session' && s.sourceId === session.id
          )).toBe(true);
          
          expect(response.answer).toContain('session');
          
          return response;
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 2500);
        
        expect(result).toBeDefined();
        expect(result.knowledgeSources).toBeDefined();
      });

      it('should generate follow-up questions from listen sessions', async () => {
        const session = await setupCompletedListenSession();
        
        const workflow = async () => {
          // Generate follow-up questions
          const followUpRequest = {
            sessionId: session.id,
            teamId: testTeam.id,
            questionCount: 3,
            questionTypes: ['clarification', 'action_items', 'next_steps'],
          };
          
          const followUpQuestions = await listenService.generateFollowUpQuestions(
            followUpRequest
          );
          
          expect(followUpQuestions).toHaveLength(3);
          expect(followUpQuestions.every(q => q.question && q.type)).toBe(true);
          
          // Ask one of the generated questions
          const askRequest = {
            question: followUpQuestions[0].question,
            teamContext: {
              teamId: testTeam.id,
              includeTeamKnowledge: true,
              sessionReference: session.id,
            },
            user: testUsers.member1,
          };
          
          const response = await askService.submitQuestion(askRequest);
          
          return {
            followUpQuestions,
            response,
          };
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 3000);
        
        expect(result.followUpQuestions).toHaveLength(3);
        expect(result.response).toBeDefined();
      });
    });

    describe('Listen with Ask Integration', () => {
      it('should allow asking questions during live session', async () => {
        const session = await setupActiveListenSession();
        
        const workflow = async () => {
          // Add transcription content
          await listenService.addTranscription({
            sessionId: session.id,
            speaker: testUsers.member1.id,
            text: 'We need to discuss the budget allocation for next quarter',
            timestamp: Date.now(),
          });
          
          // Ask question about current session content
          const askRequest = {
            question: 'What budget items should we prioritize?',
            sessionContext: {
              sessionId: session.id,
              useCurrentTranscription: true,
            },
            teamContext: {
              teamId: testTeam.id,
              shareWithTeam: true,
            },
            user: testUsers.member2,
          };
          
          const response = await askService.submitQuestionInSession(askRequest);
          
          // Verify response uses session context
          expect(response.sessionContext).toBeDefined();
          expect(response.sessionContext.sessionId).toBe(session.id);
          
          // Verify other session participants see the question/answer
          const sessionActivity = await collaborationService.getSessionActivity(session.id);
          expect(sessionActivity.some(a => 
            a.type === 'ask_question' && a.questionId === response.id
          )).toBe(true);
          
          return response;
        };
        
        const { result } = await performanceHelpers.measureOperation(workflow, 2000);
        
        expect(result.sessionContext.sessionId).toBe(session.id);
      });
    });
  });

  describe('Performance and Scale Testing', () => {
    it('should handle large team collaborative sessions', async () => {
      const largeTeam = await setupLargeTeam(20); // 20 members
      
      const workflow = async () => {
        // Start session with large team
        const sessionConfig = {
          teamId: largeTeam.id,
          hostUserId: testUsers.admin.id,
          collaborativeMode: true,
          maxParticipants: 20,
        };
        
        const session = await listenService.startTeamSession(sessionConfig);
        
        // Multiple members join simultaneously
        const joinPromises = largeTeam.members.slice(0, 15).map(member =>
          listenService.joinTeamSession(session.id, member.id)
        );
        
        const joinResults = await Promise.all(joinPromises);
        
        // Verify all joins succeeded
        expect(joinResults.every(r => r.success)).toBe(true);
        
        // Add concurrent transcriptions
        const transcriptionPromises = Array.from({ length: 10 }, (_, i) =>
          listenService.addTranscription({
            sessionId: session.id,
            speaker: largeTeam.members[i % largeTeam.members.length].id,
            text: `Transcription segment ${i + 1}`,
            timestamp: Date.now() + i * 1000,
          })
        );
        
        await Promise.all(transcriptionPromises);
        
        // Generate summary
        const summary = await listenService.generateTeamSummary({
          sessionId: session.id,
          teamId: largeTeam.id,
        });
        
        return {
          session,
          joinResults,
          summary,
        };
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 10000);
      
      expect(result.joinResults).toHaveLength(15);
      expect(result.summary).toBeDefined();
      expect(duration).toBeLessThan(10000);
    });

    it('should handle concurrent ask requests with team context', async () => {
      const workflow = async () => {
        await teamContextService.setActiveTeam(testTeam.id, testUsers.admin.id);
        
        // Submit multiple ask requests concurrently
        const askPromises = Array.from({ length: 10 }, (_, i) => {
          const askRequest = {
            question: `Concurrent question ${i + 1}`,
            teamContext: {
              teamId: testTeam.id,
              shareWithTeam: true,
            },
            user: testUsers.member1,
          };
          
          return askService.submitQuestion(askRequest);
        });
        
        const responses = await Promise.all(askPromises);
        
        // Verify all responses succeeded
        expect(responses).toHaveLength(10);
        expect(responses.every(r => r.answer)).toBe(true);
        
        return responses;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 5000);
      
      expect(result).toHaveLength(10);
      expect(duration).toBeLessThan(5000);
    });
  });

  // Helper functions
  async function setupServiceMocks() {
    // Ask service mocks
    askService.submitQuestion.mockImplementation(async (request) => {
      const response = testDataGenerators.createAskResponse({
        question: request.question,
        teamContext: request.teamContext,
        user: request.user,
      });
      
      if (request.teamContext?.includeTeamKnowledge) {
        response.knowledgeSources = [
          { type: 'team_meeting', sourceId: 'meeting-123', teamId: testTeam.id },
        ];
      }
      
      return response;
    });
    
    // Listen service mocks
    listenService.startTeamSession.mockImplementation(async (config) => {
      return testDataGenerators.createListenSession({
        ...config,
        id: `session-${Date.now()}`,
        participants: [config.hostUserId],
      });
    });
    
    listenService.joinTeamSession.mockImplementation(async (sessionId, userId) => {
      return {
        success: true,
        participantId: `participant-${userId}`,
        role: userId === testUsers.viewer.id ? 'observer' : 'participant',
      };
    });
    
    // Team service mocks
    teamService.getSharedAskResponses.mockImplementation(async (teamId, userId) => {
      return []; // Will be populated during tests
    });
    
    // Collaboration service mocks
    collaborationService.addSessionNotes.mockImplementation(async (notesData) => {
      if (notesData.userId === testUsers.viewer.id) {
        throw new Error('Insufficient permissions');
      }
      return { success: true, noteId: `note-${Date.now()}` };
    });
  }

  async function setupTeamContext() {
    // Setup team with members
    teamService.getTeamDetails.mockResolvedValue({
      ...testTeam,
      members: [
        { user_id: testUsers.admin.id, role: 'admin' },
        { user_id: testUsers.member1.id, role: 'member' },
        { user_id: testUsers.member2.id, role: 'member' },
        { user_id: testUsers.viewer.id, role: 'viewer' },
      ],
    });
  }

  async function cleanupTestContext() {
    // Reset any test state
    jest.clearAllMocks();
  }

  // Additional helper functions...
  async function setupTeamKnowledgeBase() {
    teamService.getTeamKnowledge.mockResolvedValue([
      {
        id: 'knowledge-1',
        type: 'team_meeting',
        content: 'Previous meeting discussion about objectives',
        teamId: testTeam.id,
      },
    ]);
  }

  async function setupCollaborativeSession() {
    const session = await listenService.startTeamSession({
      teamId: testTeam.id,
      hostUserId: testUsers.member1.id,
      collaborativeMode: true,
    });
    
    await listenService.joinTeamSession(session.id, testUsers.member2.id);
    
    return session;
  }

  async function setupCollaborativeSessionWithContent() {
    const session = await setupCollaborativeSession();
    
    // Add some transcription content
    await listenService.addTranscription({
      sessionId: session.id,
      speaker: testUsers.member1.id,
      text: 'This is a test meeting about planning',
      timestamp: Date.now(),
    });
    
    return session;
  }

  async function setupCompletedListenSession() {
    const session = await setupCollaborativeSessionWithContent();
    
    // End the session
    await listenService.endTeamSession(session.id, testUsers.member1.id);
    
    return session;
  }

  async function setupActiveListenSession() {
    return await setupCollaborativeSession();
  }

  async function setupLargeTeam(memberCount) {
    const members = Array.from({ length: memberCount }, (_, i) => ({
      id: `large-team-member-${i}`,
      role: i === 0 ? 'admin' : 'member',
    }));
    
    return {
      id: 'large-team',
      members,
    };
  }
});