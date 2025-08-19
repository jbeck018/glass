import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Performance and Load Testing for Team Operations
 * Comprehensive performance tests for team management at scale
 */

import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { performance } from 'perf_hooks';
const { 
  mockServices, 
  testDataGenerators, 
  assertionHelpers, 
  performanceHelpers 
} = require('../../helpers/teamTestHelpers');

// Performance metrics collection
class PerformanceCollector {
  constructor() {
    this.metrics = {
      operations: [],
      memory: [],
      cpu: [],
      database: [],
      network: [],
    };
    this.startTime = Date.now();
  }

  recordOperation(name, duration, metadata = {}) {
    this.metrics.operations.push({
      name,
      duration,
      timestamp: Date.now(),
      metadata,
    });
  }

  recordMemoryUsage() {
    const usage = process.memoryUsage();
    this.metrics.memory.push({
      timestamp: Date.now(),
      heapUsed: usage.heapUsed,
      heapTotal: usage.heapTotal,
      external: usage.external,
      rss: usage.rss,
    });
  }

  recordDatabaseQuery(query, duration, resultCount = 0) {
    this.metrics.database.push({
      query,
      duration,
      resultCount,
      timestamp: Date.now(),
    });
  }

  recordNetworkRequest(url, duration, statusCode, size = 0) {
    this.metrics.network.push({
      url,
      duration,
      statusCode,
      size,
      timestamp: Date.now(),
    });
  }

  getReport() {
    const totalTime = Date.now() - this.startTime;
    
    return {
      totalTestTime: totalTime,
      operations: this.analyzeOperations(),
      memory: this.analyzeMemory(),
      database: this.analyzeDatabase(),
      network: this.analyzeNetwork(),
      summary: this.generateSummary(),
    };
  }

  analyzeOperations() {
    const operations = this.metrics.operations;
    if (operations.length === 0) return {};

    const grouped = operations.reduce((acc, op) => {
      if (!acc[op.name]) acc[op.name] = [];
      acc[op.name].push(op.duration);
      return acc;
    }, {});

    const analysis = {};
    Object.keys(grouped).forEach(name => {
      const durations = grouped[name];
      analysis[name] = {
        count: durations.length,
        avg: durations.reduce((a, b) => a + b, 0) / durations.length,
        min: Math.min(...durations),
        max: Math.max(...durations),
        p95: this.percentile(durations, 0.95),
        p99: this.percentile(durations, 0.99),
      };
    });

    return analysis;
  }

  analyzeMemory() {
    const memory = this.metrics.memory;
    if (memory.length === 0) return {};

    const heapUsed = memory.map(m => m.heapUsed);
    const rss = memory.map(m => m.rss);

    return {
      heapUsed: {
        avg: heapUsed.reduce((a, b) => a + b, 0) / heapUsed.length,
        max: Math.max(...heapUsed),
        min: Math.min(...heapUsed),
      },
      rss: {
        avg: rss.reduce((a, b) => a + b, 0) / rss.length,
        max: Math.max(...rss),
        min: Math.min(...rss),
      },
      samples: memory.length,
    };
  }

  analyzeDatabase() {
    const queries = this.metrics.database;
    if (queries.length === 0) return {};

    const durations = queries.map(q => q.duration);
    
    return {
      totalQueries: queries.length,
      avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
      slowestQuery: Math.max(...durations),
      fastestQuery: Math.min(...durations),
      p95: this.percentile(durations, 0.95),
    };
  }

  analyzeNetwork() {
    const requests = this.metrics.network;
    if (requests.length === 0) return {};

    const durations = requests.map(r => r.duration);
    
    return {
      totalRequests: requests.length,
      avgDuration: durations.reduce((a, b) => a + b, 0) / durations.length,
      slowestRequest: Math.max(...durations),
      fastestRequest: Math.min(...durations),
    };
  }

  generateSummary() {
    return {
      operationsPerSecond: this.metrics.operations.length / (Date.now() - this.startTime) * 1000,
      memoryEfficiency: this.calculateMemoryEfficiency(),
      performanceGrade: this.calculatePerformanceGrade(),
    };
  }

  calculateMemoryEfficiency() {
    const memory = this.metrics.memory;
    if (memory.length < 2) return 'unknown';
    
    const initial = memory[0].heapUsed;
    const final = memory[memory.length - 1].heapUsed;
    const growth = (final - initial) / initial;
    
    if (growth < 0.1) return 'excellent';
    if (growth < 0.3) return 'good';
    if (growth < 0.5) return 'fair';
    return 'poor';
  }

  calculatePerformanceGrade() {
    const operations = this.analyzeOperations();
    const avgLatencies = Object.values(operations).map(op => op.avg);
    
    if (avgLatencies.length === 0) return 'unknown';
    
    const overallAvg = avgLatencies.reduce((a, b) => a + b, 0) / avgLatencies.length;
    
    if (overallAvg < 50) return 'A';
    if (overallAvg < 100) return 'B';
    if (overallAvg < 200) return 'C';
    if (overallAvg < 500) return 'D';
    return 'F';
  }

  percentile(arr, p) {
    const sorted = arr.slice().sort((a, b) => a - b);
    const index = Math.ceil(sorted.length * p) - 1;
    return sorted[index];
  }
}

// Load testing worker
function createLoadTestWorker(workerScript) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(workerScript, {
      workerData: { /* worker configuration */ }
    });

    worker.on('message', (result) => {
      resolve(result);
    });

    worker.on('error', (error) => {
      reject(error);
    });

    worker.on('exit', (code) => {
      if (code !== 0) {
        reject(new Error(`Worker stopped with exit code ${code}`));
      }
    });
  });
}

describe('Team Operations Performance and Load Tests', () => {
  let teamService;
  let askService;
  let listenService;
  let collaborationService;
  let websocketService;
  let performanceCollector;
  let mockDatabase;

  beforeAll(async () => {
    // Initialize services with performance monitoring
    teamService = mockServices.createTeamService();
    askService = mockServices.createAskService();
    listenService = mockServices.createListenService();
    collaborationService = mockServices.createCollaborationService();
    websocketService = mockServices.createWebSocketService();
    mockDatabase = mockServices.createMockDatabase();
    
    // Setup performance monitoring
    setupPerformanceMonitoring();
  });

  beforeEach(() => {
    performanceCollector = new PerformanceCollector();
    jest.clearAllMocks();
    setupMockServices();
  });

  afterEach(() => {
    // Generate performance report for each test
    const report = performanceCollector.getReport();
    console.log(`Performance Report: ${expect.getState().currentTestName}`, report);
  });

  describe('Team Creation Performance', () => {
    it('should create teams within performance targets', async () => {
      const targetLatency = 200; // 200ms target
      const teamCount = 50;
      
      const workflow = async () => {
        const creationPromises = [];
        
        for (let i = 0; i < teamCount; i++) {
          const teamData = testDataGenerators.teamCreationData({
            name: `Performance Test Team ${i + 1}`,
          });
          
          const promise = measureOperation('team_creation', async () => {
            return await teamService.createTeam(teamData, `user-${i}`);
          });
          
          creationPromises.push(promise);
        }
        
        const results = await Promise.all(creationPromises);
        
        return results;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 10000);
      
      expect(result).toHaveLength(teamCount);
      expect(duration).toBeLessThan(10000);
      
      // Verify individual operation performance
      const operations = performanceCollector.analyzeOperations();
      expect(operations.team_creation.avg).toBeLessThan(targetLatency);
      expect(operations.team_creation.p95).toBeLessThan(targetLatency * 2);
    });

    it('should handle concurrent team creation without degradation', async () => {
      const concurrentUsers = 20;
      const teamsPerUser = 3;
      
      const workflow = async () => {
        // Create concurrent users creating teams
        const userPromises = Array.from({ length: concurrentUsers }, async (_, userIndex) => {
          const userId = `concurrent-user-${userIndex}`;
          const userResults = [];
          
          for (let teamIndex = 0; teamIndex < teamsPerUser; teamIndex++) {
            const teamData = testDataGenerators.teamCreationData({
              name: `User ${userIndex} Team ${teamIndex + 1}`,
            });
            
            const result = await measureOperation('concurrent_team_creation', async () => {
              return await teamService.createTeam(teamData, userId);
            });
            
            userResults.push(result);
            
            // Small delay to simulate real usage
            await new Promise(resolve => setTimeout(resolve, 10));
          }
          
          return userResults;
        });
        
        const allResults = await Promise.all(userPromises);
        
        return allResults.flat();
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 15000);
      
      expect(result).toHaveLength(concurrentUsers * teamsPerUser);
      
      // Verify performance doesn't degrade significantly under load
      const operations = performanceCollector.analyzeOperations();
      expect(operations.concurrent_team_creation.avg).toBeLessThan(300);
      expect(operations.concurrent_team_creation.max).toBeLessThan(1000);
    });
  });

  describe('Team Member Management Performance', () => {
    it('should handle large team member operations efficiently', async () => {
      const teamId = 'large-team-test';
      const memberCount = 1000;
      
      const workflow = async () => {
        // Create team first
        await measureOperation('large_team_creation', async () => {
          return await teamService.createTeam({
            name: 'Large Team Performance Test',
            id: teamId,
          }, 'admin-user');
        });
        
        // Add members in batches
        const batchSize = 50;
        const batches = Math.ceil(memberCount / batchSize);
        
        for (let batch = 0; batch < batches; batch++) {
          const batchPromises = [];
          const startIndex = batch * batchSize;
          const endIndex = Math.min(startIndex + batchSize, memberCount);
          
          for (let i = startIndex; i < endIndex; i++) {
            const promise = measureOperation('member_addition', async () => {
              return await teamService.addTeamMember(
                teamId,
                `user-${i}`,
                i < 10 ? 'admin' : (i < 100 ? 'member' : 'viewer')
              );
            });
            
            batchPromises.push(promise);
          }
          
          await Promise.all(batchPromises);
          
          // Memory checkpoint
          performanceCollector.recordMemoryUsage();
        }
        
        // Test team member list retrieval
        const membersList = await measureOperation('large_team_member_list', async () => {
          return await teamService.getTeamMembers(teamId, 'admin-user');
        });
        
        return {
          memberCount: membersList.length,
          teamId,
        };
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 30000);
      
      expect(result.memberCount).toBe(memberCount);
      expect(duration).toBeLessThan(30000);
      
      // Verify performance targets
      const operations = performanceCollector.analyzeOperations();
      expect(operations.member_addition.avg).toBeLessThan(100);
      expect(operations.large_team_member_list.avg).toBeLessThan(500);
      
      // Verify memory efficiency
      const memoryAnalysis = performanceCollector.analyzeMemory();
      expect(memoryAnalysis.samples).toBeGreaterThan(0);
    });

    it('should efficiently search team members', async () => {
      const teamId = 'search-performance-team';
      const memberCount = 500;
      
      // Setup team with members
      await setupLargeTeamForTesting(teamId, memberCount);
      
      const searchQueries = [
        'john',
        'admin',
        'user-1',
        'member',
        'test@example.com',
      ];
      
      const workflow = async () => {
        const searchResults = [];
        
        for (const query of searchQueries) {
          const result = await measureOperation('member_search', async () => {
            return await teamService.searchTeamMembers(teamId, query, 'admin-user');
          });
          
          searchResults.push({
            query,
            resultCount: result.length,
            results: result,
          });
        }
        
        return searchResults;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 3000);
      
      expect(result).toHaveLength(searchQueries.length);
      expect(duration).toBeLessThan(3000);
      
      // Verify search performance
      const operations = performanceCollector.analyzeOperations();
      expect(operations.member_search.avg).toBeLessThan(100);
      expect(operations.member_search.max).toBeLessThan(300);
    });
  });

  describe('Ask Feature Performance at Scale', () => {
    it('should handle high volume ask requests', async () => {
      const requestCount = 100;
      const concurrentRequests = 10;
      
      const workflow = async () => {
        const allResults = [];
        
        // Process requests in batches to simulate realistic load
        for (let batch = 0; batch < requestCount / concurrentRequests; batch++) {
          const batchPromises = [];
          
          for (let i = 0; i < concurrentRequests; i++) {
            const requestIndex = batch * concurrentRequests + i;
            
            const askRequest = {
              question: `Performance test question ${requestIndex}`,
              teamContext: {
                teamId: 'performance-team',
                shareWithTeam: true,
              },
              user: { id: `user-${requestIndex % 10}` },
            };
            
            const promise = measureOperation('high_volume_ask', async () => {
              return await askService.submitQuestion(askRequest);
            });
            
            batchPromises.push(promise);
          }
          
          const batchResults = await Promise.all(batchPromises);
          allResults.push(...batchResults);
          
          // Brief pause between batches
          await new Promise(resolve => setTimeout(resolve, 50));
          performanceCollector.recordMemoryUsage();
        }
        
        return allResults;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 20000);
      
      expect(result).toHaveLength(requestCount);
      expect(duration).toBeLessThan(20000);
      
      // Performance analysis
      const operations = performanceCollector.analyzeOperations();
      expect(operations.high_volume_ask.avg).toBeLessThan(200);
      expect(operations.high_volume_ask.p95).toBeLessThan(500);
      
      // Throughput analysis
      const throughput = requestCount / (duration / 1000);
      expect(throughput).toBeGreaterThan(5); // At least 5 requests per second
    });

    it('should efficiently query team knowledge base', async () => {
      const knowledgeItemCount = 1000;
      const teamId = 'knowledge-performance-team';
      
      // Setup large knowledge base
      await setupLargeKnowledgeBase(teamId, knowledgeItemCount);
      
      const searchQueries = [
        'meeting',
        'project',
        'planning',
        'objectives',
        'Q4 goals',
        'team strategy',
        'client requirements',
        'technical specifications',
      ];
      
      const workflow = async () => {
        const searchResults = [];
        
        for (const query of searchQueries) {
          const result = await measureOperation('knowledge_search', async () => {
            return await teamService.searchTeamKnowledge(teamId, query, 'user-1');
          });
          
          searchResults.push({
            query,
            resultCount: result.length,
          });
        }
        
        return searchResults;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 5000);
      
      expect(result).toHaveLength(searchQueries.length);
      expect(duration).toBeLessThan(5000);
      
      // Search performance targets
      const operations = performanceCollector.analyzeOperations();
      expect(operations.knowledge_search.avg).toBeLessThan(150);
      expect(operations.knowledge_search.max).toBeLessThan(400);
    });
  });

  describe('Listen Session Performance', () => {
    it('should handle multiple concurrent listening sessions', async () => {
      const sessionCount = 25;
      const participantsPerSession = 8;
      
      const workflow = async () => {
        const sessions = [];
        
        // Start concurrent sessions
        const sessionPromises = Array.from({ length: sessionCount }, async (_, sessionIndex) => {
          const teamId = `team-${sessionIndex}`;
          const hostUserId = `host-${sessionIndex}`;
          
          const session = await measureOperation('session_start', async () => {
            return await listenService.startTeamSession({
              teamId,
              hostUserId,
              collaborativeMode: true,
            });
          });
          
          // Add participants to session
          const participantPromises = Array.from({ length: participantsPerSession }, async (_, participantIndex) => {
            const userId = `user-${sessionIndex}-${participantIndex}`;
            
            return await measureOperation('session_join', async () => {
              return await listenService.joinTeamSession(session.id, userId);
            });
          });
          
          await Promise.all(participantPromises);
          
          return session;
        });
        
        const allSessions = await Promise.all(sessionPromises);
        
        // Simulate active transcription across all sessions
        const transcriptionPromises = allSessions.map(async (session, sessionIndex) => {
          for (let i = 0; i < 5; i++) {
            await measureOperation('add_transcription', async () => {
              return await listenService.addTranscription({
                sessionId: session.id,
                speaker: `host-${sessionIndex}`,
                text: `Transcription segment ${i + 1} for session ${sessionIndex}`,
                timestamp: Date.now(),
              });
            });
          }
        });
        
        await Promise.all(transcriptionPromises);
        
        return allSessions;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 25000);
      
      expect(result).toHaveLength(sessionCount);
      expect(duration).toBeLessThan(25000);
      
      // Performance analysis
      const operations = performanceCollector.analyzeOperations();
      expect(operations.session_start.avg).toBeLessThan(300);
      expect(operations.session_join.avg).toBeLessThan(100);
      expect(operations.add_transcription.avg).toBeLessThan(50);
    });

    it('should efficiently generate summaries for large sessions', async () => {
      const largeSessionId = 'large-session-summary-test';
      const transcriptionCount = 500;
      
      // Setup session with extensive transcription
      await setupLargeListenSession(largeSessionId, transcriptionCount);
      
      const workflow = async () => {
        // Generate different types of summaries
        const summaryTypes = ['meeting_minutes', 'action_items', 'key_points', 'full_summary'];
        const summaryResults = [];
        
        for (const summaryType of summaryTypes) {
          const summary = await measureOperation(`summary_generation_${summaryType}`, async () => {
            return await listenService.generateTeamSummary({
              sessionId: largeSessionId,
              summaryType,
              includeAllParticipants: true,
            });
          });
          
          summaryResults.push({
            type: summaryType,
            summary,
          });
        }
        
        return summaryResults;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 15000);
      
      expect(result).toHaveLength(4);
      expect(duration).toBeLessThan(15000);
      
      // Summary generation performance
      const operations = performanceCollector.analyzeOperations();
      Object.keys(operations).filter(key => key.startsWith('summary_generation')).forEach(key => {
        expect(operations[key].avg).toBeLessThan(3000);
      });
    });
  });

  describe('Real-time Collaboration Performance', () => {
    it('should handle high-frequency collaborative editing', async () => {
      const sessionId = 'collab-performance-session';
      const editorCount = 10;
      const editsPerEditor = 50;
      
      const workflow = async () => {
        // Setup collaborative session
        await collaborationService.startSession({
          sessionId,
          maxParticipants: editorCount,
        });
        
        // Simulate concurrent editors making rapid edits
        const editorPromises = Array.from({ length: editorCount }, async (_, editorIndex) => {
          const editorId = `editor-${editorIndex}`;
          const edits = [];
          
          for (let editIndex = 0; editIndex < editsPerEditor; editIndex++) {
            const edit = await measureOperation('collaborative_edit', async () => {
              return await collaborationService.addEdit({
                sessionId,
                editorId,
                operation: 'insert',
                position: editIndex * 10,
                content: `Edit ${editIndex} by ${editorId}`,
              });
            });
            
            edits.push(edit);
            
            // Small delay to simulate typing
            await new Promise(resolve => setTimeout(resolve, 20));
          }
          
          return edits;
        });
        
        const allEdits = await Promise.all(editorPromises);
        
        // Verify conflict resolution performance
        const finalDocument = await measureOperation('conflict_resolution', async () => {
          return await collaborationService.resolveConflicts(sessionId);
        });
        
        return {
          totalEdits: allEdits.flat().length,
          finalDocument,
        };
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 20000);
      
      expect(result.totalEdits).toBe(editorCount * editsPerEditor);
      expect(duration).toBeLessThan(20000);
      
      // Collaboration performance analysis
      const operations = performanceCollector.analyzeOperations();
      expect(operations.collaborative_edit.avg).toBeLessThan(50);
      expect(operations.conflict_resolution.avg).toBeLessThan(1000);
    });
  });

  describe('Database Performance under Load', () => {
    it('should maintain database performance under high query load', async () => {
      const queryCount = 1000;
      const concurrentQueries = 20;
      
      const workflow = async () => {
        const queryResults = [];
        
        // Mix of different query types
        const queryTypes = [
          () => teamService.getUserTeams('user-1'),
          () => teamService.getTeamDetails('team-1', 'user-1'),
          () => teamService.getTeamMembers('team-1', 'user-1'),
          () => askService.getSharedResponses('team-1', 'user-1'),
          () => listenService.getTeamSessions('team-1', 'user-1'),
        ];
        
        // Execute queries in batches
        for (let batch = 0; batch < queryCount / concurrentQueries; batch++) {
          const batchPromises = [];
          
          for (let i = 0; i < concurrentQueries; i++) {
            const queryType = queryTypes[i % queryTypes.length];
            
            const promise = measureOperation('database_query', async () => {
              performanceCollector.recordDatabaseQuery('mixed_query', performance.now());
              return await queryType();
            });
            
            batchPromises.push(promise);
          }
          
          const batchResults = await Promise.all(batchPromises);
          queryResults.push(...batchResults);
        }
        
        return queryResults;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 30000);
      
      expect(result).toHaveLength(queryCount);
      expect(duration).toBeLessThan(30000);
      
      // Database performance analysis
      const dbAnalysis = performanceCollector.analyzeDatabase();
      expect(dbAnalysis.avgDuration).toBeLessThan(100);
      expect(dbAnalysis.p95).toBeLessThan(300);
    });
  });

  describe('Memory Management Performance', () => {
    it('should manage memory efficiently during extended operations', async () => {
      const operationCount = 200;
      
      const workflow = async () => {
        const results = [];
        
        // Record initial memory
        performanceCollector.recordMemoryUsage();
        
        for (let i = 0; i < operationCount; i++) {
          // Mix of memory-intensive operations
          const operations = [
            () => teamService.createTeam(testDataGenerators.teamCreationData(), `user-${i}`),
            () => askService.submitQuestion({
              question: `Memory test question ${i}`,
              teamContext: { teamId: 'memory-test-team' },
            }),
            () => listenService.generateTeamSummary({
              sessionId: 'memory-test-session',
              summaryType: 'full_summary',
            }),
          ];
          
          const operation = operations[i % operations.length];
          const result = await measureOperation('memory_operation', operation);
          results.push(result);
          
          // Record memory every 10 operations
          if (i % 10 === 0) {
            performanceCollector.recordMemoryUsage();
            
            // Force garbage collection if available
            if (global.gc) {
              global.gc();
            }
          }
        }
        
        // Final memory recording
        performanceCollector.recordMemoryUsage();
        
        return results;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 60000);
      
      expect(result).toHaveLength(operationCount);
      
      // Memory efficiency analysis
      const memoryAnalysis = performanceCollector.analyzeMemory();
      const memoryGrowth = (memoryAnalysis.heapUsed.max - memoryAnalysis.heapUsed.min) / memoryAnalysis.heapUsed.min;
      
      expect(memoryGrowth).toBeLessThan(2.0); // Less than 200% growth
      expect(memoryAnalysis.heapUsed.max).toBeLessThan(500 * 1024 * 1024); // Less than 500MB
    });
  });

  // Helper functions
  async function measureOperation(name, operation) {
    const startTime = performance.now();
    
    try {
      const result = await operation();
      const duration = performance.now() - startTime;
      
      performanceCollector.recordOperation(name, duration, {
        success: true,
      });
      
      return result;
    } catch (error) {
      const duration = performance.now() - startTime;
      
      performanceCollector.recordOperation(name, duration, {
        success: false,
        error: error.message,
      });
      
      throw error;
    }
  }

  function setupPerformanceMonitoring() {
    // Mock database with performance tracking
    const originalQuery = mockDatabase.query;
    mockDatabase.query = async function (sql, params) {
      const startTime = performance.now();
      const result = await originalQuery.call(this, sql, params);
      const duration = performance.now() - startTime;
      
      performanceCollector.recordDatabaseQuery(sql, duration, Array.isArray(result) ? result.length : 0);
      
      return result;
    };
  }

  function setupMockServices() {
    // Setup service mocks with performance simulation
    teamService.createTeam.mockImplementation(async (teamData, userId) => {
      // Simulate database operation
      await new Promise(resolve => setTimeout(resolve, Math.random() * 50 + 25));
      
      return testDataGenerators.createTestTeam({
        ...teamData,
        created_by: userId,
      });
    });

    teamService.getUserTeams.mockImplementation(async (userId) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 30 + 10));
      
      return [
        testDataGenerators.createTestTeam({ created_by: userId }),
      ];
    });

    teamService.getTeamDetails.mockImplementation(async (teamId, userId) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 40 + 20));
      
      return testDataGenerators.createTeamDetails(teamId);
    });

    teamService.addTeamMember.mockImplementation(async (teamId, userId, role) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 30 + 15));
      
      return testDataGenerators.createTestTeamMember({
        team_id: teamId,
        user_id: userId,
        role,
      });
    });

    teamService.getTeamMembers.mockImplementation(async (teamId, userId) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 60 + 30));
      
      // Simulate returning large member list
      return Array.from({ length: 100 }, (_, i) => 
        testDataGenerators.createTestTeamMember({
          team_id: teamId,
          user_id: `user-${i}`,
        })
      );
    });

    // Setup other service mocks with performance simulation...
    setupAdditionalPerformanceMocks();
  }

  function setupAdditionalPerformanceMocks() {
    askService.submitQuestion.mockImplementation(async (request) => {
      // Simulate AI processing time
      await new Promise(resolve => setTimeout(resolve, Math.random() * 200 + 100));
      
      return testDataGenerators.createAskResponse(request);
    });

    listenService.startTeamSession.mockImplementation(async (config) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 100 + 50));
      
      return testDataGenerators.createListenSession(config);
    });

    listenService.joinTeamSession.mockImplementation(async (sessionId, userId) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 50 + 25));
      
      return { success: true, participantId: `participant-${userId}` };
    });

    listenService.addTranscription.mockImplementation(async (data) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 20 + 10));
      
      return { success: true, transcriptionId: `transcript-${Date.now()}` };
    });

    listenService.generateTeamSummary.mockImplementation(async (request) => {
      // Simulate longer processing for summaries
      await new Promise(resolve => setTimeout(resolve, Math.random() * 2000 + 1000));
      
      return testDataGenerators.createSummary(request);
    });

    collaborationService.startSession.mockImplementation(async (config) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 50 + 25));
      
      return { sessionId: config.sessionId, success: true };
    });

    collaborationService.addEdit.mockImplementation(async (edit) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 20 + 5));
      
      return { editId: `edit-${Date.now()}`, success: true };
    });

    collaborationService.resolveConflicts.mockImplementation(async (sessionId) => {
      await new Promise(resolve => setTimeout(resolve, Math.random() * 500 + 200));
      
      return { document: 'resolved document content', conflicts: 0 };
    });
  }

  async function setupLargeTeamForTesting(teamId, memberCount) {
    teamService.getTeamMembers.mockImplementation(async (id) => {
      if (id === teamId) {
        return Array.from({ length: memberCount }, (_, i) => 
          testDataGenerators.createTestTeamMember({
            team_id: teamId,
            user_id: `user-${i}`,
            name: `Test User ${i}`,
            email: `user${i}@example.com`,
          })
        );
      }
      return [];
    });

    teamService.searchTeamMembers.mockImplementation(async (id, query) => {
      if (id === teamId) {
        // Simulate search filtering
        const allMembers = await teamService.getTeamMembers(teamId);
        return allMembers.filter(member => 
          member.name.toLowerCase().includes(query.toLowerCase()) ||
          member.email.toLowerCase().includes(query.toLowerCase())
        ).slice(0, 50); // Limit results
      }
      return [];
    });
  }

  async function setupLargeKnowledgeBase(teamId, itemCount) {
    teamService.searchTeamKnowledge.mockImplementation(async (id, query) => {
      if (id === teamId) {
        // Simulate search results
        const results = Array.from({ length: Math.min(itemCount / 10, 50) }, (_, i) => ({
          id: `knowledge-${i}`,
          title: `Knowledge Item ${i}`,
          content: `Content about ${query} - item ${i}`,
          relevance: Math.random(),
        }));
        
        return results.sort((a, b) => b.relevance - a.relevance);
      }
      return [];
    });
  }

  async function setupLargeListenSession(sessionId, transcriptionCount) {
    listenService.generateTeamSummary.mockImplementation(async (request) => {
      if (request.sessionId === sessionId) {
        // Simulate processing large amounts of transcription data
        await new Promise(resolve => setTimeout(resolve, transcriptionCount * 2));
        
        return testDataGenerators.createSummary({
          ...request,
          transcriptionCount,
        });
      }
      
      return testDataGenerators.createSummary(request);
    });
  }
});