import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Team Operations Performance and Load Testing
 * Tests performance benchmarks, load handling, and scalability for team features
 */

import { test, expect } from '@playwright/test';
const { 
  mockServices: _mockServices, 
  testDataGenerators: _testDataGenerators, 
  performanceHelpers: _performanceHelpers 
} = require('../helpers/teamTestHelpers');

class PerformanceMonitor {
  constructor() {
    this.metrics = new Map();
    this.startTimes = new Map();
    this.thresholds = {
      teamCreation: 3000,       // 3 seconds
      memberInvitation: 2000,   // 2 seconds  
      sessionLoad: 1500,        // 1.5 seconds
      searchResponse: 1000,     // 1 second
      bulkOperation: 5000,      // 5 seconds
      dashboardLoad: 2000,      // 2 seconds
      realTimeUpdate: 500,      // 500ms
      apiResponse: 800          // 800ms
    };
  }

  startTimer(operation) {
    this.startTimes.set(operation, Date.now());
  }

  endTimer(operation) {
    const startTime = this.startTimes.get(operation);
    if (startTime) {
      const duration = Date.now() - startTime;
      this.metrics.set(operation, duration);
      this.startTimes.delete(operation);
      return duration;
    }
    return null;
  }

  getMetric(operation) {
    return this.metrics.get(operation);
  }

  getAllMetrics() {
    return Object.fromEntries(this.metrics);
  }

  verifyThreshold(operation, duration = null) {
    const actualDuration = duration || this.metrics.get(operation);
    const threshold = this.thresholds[operation];
    
    if (!threshold || !actualDuration) {
      return { passed: false, reason: 'Missing threshold or duration' };
    }
    
    return {
      passed: actualDuration <= threshold,
      actualDuration,
      threshold,
      margin: threshold - actualDuration
    };
  }

  generateReport() {
    const report = {
      timestamp: new Date().toISOString(),
      metrics: this.getAllMetrics(),
      thresholds: this.thresholds,
      results: {}
    };

    for (const [operation, duration] of this.metrics) {
      report.results[operation] = this.verifyThreshold(operation, duration);
    }

    return report;
  }
}

test.describe('Team Performance and Load Testing', () => {
  let performanceMonitor;
  let mockTeamData;

  test.beforeAll(async () => {
    performanceMonitor = new PerformanceMonitor();
    
    // Setup comprehensive mock data for performance testing
    mockTeamData = {
      largeTeam: {
        id: 'team-performance-001',
        name: 'Large Performance Test Team',
        memberCount: 100,
        sessionCount: 500,
        knowledgeEntries: 200
      },
      massiveTeam: {
        id: 'team-performance-002', 
        name: 'Massive Scale Team',
        memberCount: 1000,
        sessionCount: 5000,
        knowledgeEntries: 1000
      },
      members: Array.from({ length: 1000 }, (_, i) => ({
        id: `user-perf-${i.toString().padStart(4, '0')}`,
        name: `Performance User ${i + 1}`,
        email: `perfuser${i + 1}@test.com`,
        role: i < 10 ? 'admin' : i < 100 ? 'member' : 'viewer',
        lastActive: new Date(Date.now() - Math.random() * 30 * 24 * 60 * 60 * 1000)
      })),
      sessions: Array.from({ length: 5000 }, (_, i) => ({
        id: `session-perf-${i.toString().padStart(5, '0')}`,
        title: `Performance Session ${i + 1}`,
        type: i % 2 === 0 ? 'ask' : 'listen',
        duration: Math.floor(Math.random() * 3600) + 300, // 5min to 1hour
        created: new Date(Date.now() - Math.random() * 90 * 24 * 60 * 60 * 1000),
        teamShared: Math.random() > 0.3
      }))
    };
  });

  test.describe('Basic Team Operation Performance', () => {
    test('should meet performance benchmarks for core team operations', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Setup performance monitoring', async () => {
        await page.goto('http://localhost:3000');
        
        // Inject performance monitoring
        await page.evaluate(() => {
          window.performanceMarkers = new Map();
          window.markPerformance = (name) => {
            window.performanceMarkers.set(name, Date.now());
          };
          window.measurePerformance = (name, startMarker) => {
            const start = window.performanceMarkers.get(startMarker);
            const end = Date.now();
            return start ? end - start : null;
          };
        });

        // Setup user context
        await page.evaluate((_data) => {
          window.currentUser = {
            id: 'user-perf-admin-001',
            role: 'admin',
            name: 'Performance Test Admin'
          };
        }, mockTeamData);
      });

      await test.step('Test team creation performance', async () => {
        performanceMonitor.startTimer('teamCreation');
        
        // Mock team creation API with realistic delay
        await page.route('**/api/teams', route => {
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  id: 'team-created-' + Date.now(),
                  name: 'Performance Test Team',
                  created_at: new Date().toISOString()
                }
              })
            });
          }, 500); // Simulate 500ms backend processing
        });

        await page.click('[data-testid="create-team-button"]');
        await page.fill('[data-testid="team-name-input"]', 'Performance Test Team');
        await page.fill('[data-testid="team-description-input"]', 'Team for performance testing');
        await page.click('[data-testid="create-team-submit"]');
        
        await page.waitForSelector('[data-testid="team-creation-success"]');
        
        const duration = performanceMonitor.endTimer('teamCreation');
        const result = performanceMonitor.verifyThreshold('teamCreation', duration);
        
        expect(result.passed).toBe(true);
        console.log(`Team creation: ${duration}ms (threshold: ${result.threshold}ms)`);
      });

      await test.step('Test member invitation performance', async () => {
        performanceMonitor.startTimer('memberInvitation');
        
        // Mock invitation API
        await page.route('**/api/teams/*/invite', route => {
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  id: 'invitation-' + Date.now(),
                  email: route.request().postDataJSON().email,
                  status: 'sent'
                }
              })
            });
          }, 300); // Simulate 300ms processing
        });

        await page.click('[data-testid="invite-member-button"]');
        await page.fill('[data-testid="invite-email-input"]', 'performance@test.com');
        await page.selectOption('[data-testid="invite-role-select"]', 'member');
        await page.click('[data-testid="send-invitation-button"]');
        
        await page.waitForSelector('[data-testid="invitation-sent-success"]');
        
        const duration = performanceMonitor.endTimer('memberInvitation');
        const result = performanceMonitor.verifyThreshold('memberInvitation', duration);
        
        expect(result.passed).toBe(true);
        console.log(`Member invitation: ${duration}ms (threshold: ${result.threshold}ms)`);
      });

      await test.step('Test dashboard load performance', async () => {
        performanceMonitor.startTimer('dashboardLoad');
        
        // Mock dashboard data API
        await page.route('**/api/teams/*/dashboard', route => {
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  stats: {
                    memberCount: 15,
                    sessionCount: 42,
                    knowledgeCount: 8
                  },
                  recentActivity: mockTeamData.sessions.slice(0, 10),
                  activeMembers: mockTeamData.members.slice(0, 5)
                }
              })
            });
          }, 400); // Simulate 400ms data aggregation
        });

        await page.click('[data-testid="team-dashboard-tab"]');
        await page.waitForSelector('[data-testid="dashboard-stats-loaded"]');
        await page.waitForSelector('[data-testid="activity-feed-loaded"]');
        
        const duration = performanceMonitor.endTimer('dashboardLoad');
        const result = performanceMonitor.verifyThreshold('dashboardLoad', duration);
        
        expect(result.passed).toBe(true);
        console.log(`Dashboard load: ${duration}ms (threshold: ${result.threshold}ms)`);
      });

      await test.step('Test search performance', async () => {
        performanceMonitor.startTimer('searchResponse');
        
        // Mock search API with realistic search processing
        await page.route('**/api/search**', route => {
          const query = new URL(route.request().url()).searchParams.get('q');
          const resultCount = Math.min(query.length * 2, 20); // Simulate relevance
          
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  results: Array.from({ length: resultCount }, (_, i) => ({
                    id: `result-${i}`,
                    title: `Search Result ${i + 1} for "${query}"`,
                    type: i % 2 === 0 ? 'session' : 'knowledge',
                    relevance: Math.random()
                  })),
                  total: resultCount,
                  queryTime: 150
                }
              })
            });
          }, 200); // Simulate 200ms search processing
        });

        await page.fill('[data-testid="team-search-input"]', 'performance testing');
        await page.press('[data-testid="team-search-input"]', 'Enter');
        
        await page.waitForSelector('[data-testid="search-results-loaded"]');
        
        const duration = performanceMonitor.endTimer('searchResponse');
        const result = performanceMonitor.verifyThreshold('searchResponse', duration);
        
        expect(result.passed).toBe(true);
        console.log(`Search response: ${duration}ms (threshold: ${result.threshold}ms)`);
      });

      await page.close();
      await context.close();
    });

    test('should handle concurrent operations efficiently', async ({ browser }) => {
      const concurrency = 5;
      const contexts = [];
      const pages = [];
      const operations = [];

      try {
        await test.step('Setup concurrent contexts', async () => {
          for (let i = 0; i < concurrency; i++) {
            const context = await browser.newContext();
            const page = await context.newPage();
            
            await page.goto('http://localhost:3000');
            await page.evaluate((userIndex) => {
              window.currentUser = {
                id: `user-concurrent-${userIndex}`,
                role: 'admin',
                name: `Concurrent User ${userIndex}`
              };
            }, i);
            
            contexts.push(context);
            pages.push(page);
          }
        });

        await test.step('Execute concurrent team operations', async () => {
          // Mock API to handle concurrent requests
          for (const page of pages) {
            await page.route('**/api/teams**', route => {
              // Add realistic processing delay
              setTimeout(() => {
                route.fulfill({
                  status: 200,
                  contentType: 'application/json',
                  body: JSON.stringify({
                    success: true,
                    data: {
                      id: 'team-concurrent-' + Date.now() + '-' + Math.random(),
                      processedAt: Date.now()
                    }
                  })
                });
              }, Math.random() * 200 + 100); // 100-300ms random delay
            });
          }

          const startTime = Date.now();
          
          // Create operations for each page
          operations.push(...pages.map((page, index) => 
            (async () => {
              const operationStart = Date.now();
              
              await page.click('[data-testid="create-team-button"]');
              await page.fill('[data-testid="team-name-input"]', `Concurrent Team ${index + 1}`);
              await page.click('[data-testid="create-team-submit"]');
              await page.waitForSelector('[data-testid="team-creation-success"]');
              
              return {
                userIndex: index,
                duration: Date.now() - operationStart,
                completed: true
              };
            })()
          ));

          const results = await Promise.all(operations);
          const totalTime = Date.now() - startTime;
          
          // Verify all operations completed successfully
          expect(results.every(r => r.completed)).toBe(true);
          
          // Check that concurrent operations didn't significantly slow each other down
          const avgDuration = results.reduce((sum, r) => sum + r.duration, 0) / results.length;
          const maxDuration = Math.max(...results.map(r => r.duration));
          
          expect(avgDuration).toBeLessThan(5000); // Average under 5 seconds
          expect(maxDuration).toBeLessThan(8000);  // Max under 8 seconds
          
          console.log(`Concurrent operations - Avg: ${avgDuration}ms, Max: ${maxDuration}ms, Total: ${totalTime}ms`);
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

  test.describe('Large Dataset Performance', () => {
    test('should handle large team member lists efficiently', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Setup large team context', async () => {
        await page.goto('http://localhost:3000');
        
        // Mock large member list API
        await page.route('**/api/teams/*/members**', route => {
          const pageParam = new URL(route.request().url()).searchParams.get('page') || '1';
          const limitParam = new URL(route.request().url()).searchParams.get('limit') || '50';
          
          const page_num = parseInt(pageParam);
          const limit = parseInt(limitParam);
          const offset = (page_num - 1) * limit;
          
          const memberSubset = mockTeamData.members.slice(offset, offset + limit);
          
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  members: memberSubset,
                  pagination: {
                    page: page_num,
                    limit,
                    total: mockTeamData.members.length,
                    hasNext: offset + limit < mockTeamData.members.length
                  }
                }
              })
            });
          }, 100); // Simulate database query time
        });

        await page.evaluate((data) => {
          window.currentUser = { id: 'user-perf-admin', role: 'admin' };
          window.currentTeam = data.largeTeam;
        }, mockTeamData);
      });

      await test.step('Test large member list loading performance', async () => {
        performanceMonitor.startTimer('largeTeamLoad');
        
        await page.click('[data-testid="team-members-tab"]');
        await page.waitForSelector('[data-testid="members-list-loaded"]');
        
        const duration = performanceMonitor.endTimer('largeTeamLoad');
        
        // Should load first page quickly even with large dataset
        expect(duration).toBeLessThan(3000);
        
        // Verify pagination is working
        const memberCount = await page.locator('[data-testid="member-item"]').count();
        expect(memberCount).toBeLessThanOrEqual(50); // Should be paginated
        
        // Check pagination controls
        await expect(page.locator('[data-testid="pagination-next"]')).toBeVisible();
        await expect(page.locator('[data-testid="total-members-count"]')).toContainText('1000');
        
        console.log(`Large team load (${mockTeamData.members.length} members): ${duration}ms`);
      });

      await test.step('Test member search performance with large dataset', async () => {
        // Mock search API for large dataset
        await page.route('**/api/teams/*/members/search**', route => {
          const query = new URL(route.request().url()).searchParams.get('q');
          const searchStart = Date.now();
          
          // Simulate searching through large dataset
          const matchingMembers = mockTeamData.members.filter(member =>
            member.name.toLowerCase().includes(query.toLowerCase()) ||
            member.email.toLowerCase().includes(query.toLowerCase())
          ).slice(0, 20); // Limit to top 20 results
          
          const searchTime = Date.now() - searchStart;
          
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  results: matchingMembers,
                  searchTime,
                  total: matchingMembers.length
                }
              })
            });
          }, Math.max(50, searchTime)); // Minimum 50ms search time
        });

        performanceMonitor.startTimer('memberSearch');
        
        await page.fill('[data-testid="member-search-input"]', 'Performance User 1');
        await page.press('[data-testid="member-search-input"]', 'Enter');
        
        await page.waitForSelector('[data-testid="search-results-loaded"]');
        
        const duration = performanceMonitor.endTimer('memberSearch');
        
        expect(duration).toBeLessThan(2000); // Search should be under 2 seconds
        
        // Verify search results
        const resultCount = await page.locator('[data-testid="search-result-item"]').count();
        expect(resultCount).toBeGreaterThan(0);
        expect(resultCount).toBeLessThanOrEqual(20);
        
        console.log(`Member search in large dataset: ${duration}ms`);
      });

      await test.step('Test bulk operations performance', async () => {
        performanceMonitor.startTimer('bulkOperation');
        
        // Mock bulk operation API
        await page.route('**/api/teams/*/members/bulk**', route => {
          const operation = route.request().postDataJSON();
          const memberIds = operation.memberIds || [];
          
          // Simulate processing time based on number of members
          const processingTime = Math.min(memberIds.length * 10, 2000);
          
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  processed: memberIds.length,
                  operation: operation.action,
                  processingTime
                }
              })
            });
          }, processingTime);
        });

        // Select multiple members for bulk operation
        await page.check('[data-testid="select-all-current-page"]');
        await page.waitForSelector('[data-testid="bulk-actions-toolbar"]');
        
        await page.click('[data-testid="bulk-action-export"]');
        await page.click('[data-testid="confirm-bulk-operation"]');
        
        await page.waitForSelector('[data-testid="bulk-operation-complete"]');
        
        const duration = performanceMonitor.endTimer('bulkOperation');
        const result = performanceMonitor.verifyThreshold('bulkOperation', duration);
        
        expect(result.passed).toBe(true);
        console.log(`Bulk operation (50 members): ${duration}ms`);
      });

      await page.close();
      await context.close();
    });

    test('should handle large session history efficiently', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Setup large session dataset', async () => {
        await page.goto('http://localhost:3000');
        
        // Mock large session history API
        await page.route('**/api/teams/*/sessions**', route => {
          const url = new URL(route.request().url());
          const page_num = parseInt(url.searchParams.get('page') || '1');
          const limit = parseInt(url.searchParams.get('limit') || '25');
          const sortBy = url.searchParams.get('sort') || 'created_desc';
          
          const offset = (page_num - 1) * limit;
          
          // Simulate sorting
          const sortedSessions = [...mockTeamData.sessions];
          if (sortBy === 'created_desc') {
            sortedSessions.sort((a, b) => new Date(b.created) - new Date(a.created));
          }
          
          const sessionSubset = sortedSessions.slice(offset, offset + limit);
          
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  sessions: sessionSubset,
                  pagination: {
                    page: page_num,
                    limit,
                    total: mockTeamData.sessions.length,
                    hasNext: offset + limit < mockTeamData.sessions.length
                  },
                  sortBy
                }
              })
            });
          }, 150); // Simulate query with sorting
        });

        await page.evaluate((data) => {
          window.currentUser = { id: 'user-perf-admin', role: 'admin' };
          window.currentTeam = data.massiveTeam;
        }, mockTeamData);
      });

      await test.step('Test session history loading performance', async () => {
        performanceMonitor.startTimer('sessionLoad');
        
        await page.click('[data-testid="session-history-tab"]');
        await page.waitForSelector('[data-testid="session-list-loaded"]');
        
        const duration = performanceMonitor.endTimer('sessionLoad');
        const result = performanceMonitor.verifyThreshold('sessionLoad', duration);
        
        expect(result.passed).toBe(true);
        
        // Verify efficient loading
        const sessionCount = await page.locator('[data-testid="session-item"]').count();
        expect(sessionCount).toBeLessThanOrEqual(25); // Should be paginated
        
        await expect(page.locator('[data-testid="total-sessions-count"]')).toContainText('5000');
        
        console.log(`Session history load (${mockTeamData.sessions.length} sessions): ${duration}ms`);
      });

      await test.step('Test session filtering and sorting performance', async () => {
        // Mock filtered search
        await page.route('**/api/teams/*/sessions/filter**', route => {
          const filters = route.request().postDataJSON();
          const filterStart = Date.now();
          
          // Simulate filtering logic
          let filteredSessions = mockTeamData.sessions;
          
          if (filters.type) {
            filteredSessions = filteredSessions.filter(s => s.type === filters.type);
          }
          
          if (filters.dateRange) {
            const startDate = new Date(filters.dateRange.start);
            const endDate = new Date(filters.dateRange.end);
            filteredSessions = filteredSessions.filter(s => {
              const sessionDate = new Date(s.created);
              return sessionDate >= startDate && sessionDate <= endDate;
            });
          }
          
          const filterTime = Date.now() - filterStart;
          
          setTimeout(() => {
            route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                success: true,
                data: {
                  sessions: filteredSessions.slice(0, 25),
                  total: filteredSessions.length,
                  filterTime
                }
              })
            });
          }, Math.max(100, filterTime));
        });

        performanceMonitor.startTimer('sessionFilter');
        
        await page.click('[data-testid="session-filters"]');
        await page.selectOption('[data-testid="session-type-filter"]', 'ask');
        await page.click('[data-testid="apply-filters"]');
        
        await page.waitForSelector('[data-testid="filtered-results-loaded"]');
        
        const duration = performanceMonitor.endTimer('sessionFilter');
        
        expect(duration).toBeLessThan(3000); // Filtering should be under 3 seconds
        
        console.log(`Session filtering: ${duration}ms`);
      });

      await page.close();
      await context.close();
    });
  });

  test.describe('Real-time Performance', () => {
    test('should handle real-time updates efficiently', async ({ browser }) => {
      const context1 = await browser.newContext();
      const context2 = await browser.newContext();
      
      const page1 = await context1.newPage();
      const page2 = await context2.newPage();

      await test.step('Setup real-time collaboration context', async () => {
        // Setup both pages
        await page1.goto('http://localhost:3000');
        await page1.evaluate(() => {
          window.currentUser = { id: 'user-realtime-1', role: 'admin' };
          window.realtimeMetrics = { updateCount: 0, totalLatency: 0 };
        });

        await page2.goto('http://localhost:3000');
        await page2.evaluate(() => {
          window.currentUser = { id: 'user-realtime-2', role: 'member' };
          window.realtimeMetrics = { updateCount: 0, totalLatency: 0 };
        });

        // Mock WebSocket for real-time updates
        for (const page of [page1, page2]) {
          await page.evaluate(() => {
            window.mockWebSocket = {
              send: (data) => {
                const message = JSON.parse(data);
                message.timestamp = Date.now();
                
                // Simulate network latency
                setTimeout(() => {
                  window.dispatchEvent(new CustomEvent('websocket-message', {
                    detail: message
                  }));
                }, Math.random() * 100 + 50); // 50-150ms latency
              },
              close: () => {},
              readyState: 1
            };
            
            window.addEventListener('websocket-message', (event) => {
              const latency = Date.now() - event.detail.timestamp;
              window.realtimeMetrics.updateCount++;
              window.realtimeMetrics.totalLatency += latency;
            });
          });
        }
      });

      await test.step('Test real-time typing indicators performance', async () => {
        // Start collaborative session
        await page1.click('[data-testid="listen-view-button"]');
        await page1.check('[data-testid="collaborative-notes-toggle"]');
        await page1.click('[data-testid="start-collaborative-session"]');

        await page2.click('[data-testid="listen-view-button"]');
        await page2.click('[data-testid="join-collaborative-session"]');

        performanceMonitor.startTimer('realTimeUpdate');
        
        // Generate rapid typing events
        const typingEvents = 20;
        const _typingStart = Date.now();
        
        for (let i = 0; i < typingEvents; i++) {
          await page1.evaluate((index) => {
            window.mockWebSocket.send(JSON.stringify({
              type: 'typing_indicator',
              userId: 'user-realtime-1',
              isTyping: index % 2 === 0,
              position: { line: 1, column: index }
            }));
          }, i);
          
          await page1.waitForTimeout(50); // 50ms between events
        }
        
        // Wait for all updates to propagate
        await page2.waitForFunction(() => {
          return window.realtimeMetrics.updateCount >= 20;
        }, {}, { timeout: 5000 });
        
        const duration = performanceMonitor.endTimer('realTimeUpdate');
        
        // Check real-time performance metrics
        const page2Metrics = await page2.evaluate(() => window.realtimeMetrics);
        const averageLatency = page2Metrics.totalLatency / page2Metrics.updateCount;
        
        expect(duration).toBeLessThan(2000); // Total should be under 2 seconds
        expect(averageLatency).toBeLessThan(500); // Average latency under 500ms
        expect(page2Metrics.updateCount).toBe(typingEvents);
        
        console.log(`Real-time updates - Total: ${duration}ms, Avg Latency: ${averageLatency}ms`);
      });

      await test.step('Test collaborative editing performance under load', async () => {
        // Simulate high-frequency collaborative edits
        const editEvents = 50;
        const _concurrentUsers = 2;
        
        performanceMonitor.startTimer('collaborativeEditing');
        
        const editPromises = [];
        
        // User 1 performs rapid edits
        editPromises.push(
          (async () => {
            for (let i = 0; i < editEvents / 2; i++) {
              await page1.evaluate((index) => {
                window.mockWebSocket.send(JSON.stringify({
                  type: 'collaborative_edit',
                  userId: 'user-realtime-1',
                  operation: 'insert',
                  position: { line: 1, column: index * 2 },
                  content: `Edit ${index} by User 1 `
                }));
              }, i);
              
              await page1.waitForTimeout(100);
            }
          })()
        );

        // User 2 performs rapid edits
        editPromises.push(
          (async () => {
            for (let i = 0; i < editEvents / 2; i++) {
              await page2.evaluate((index) => {
                window.mockWebSocket.send(JSON.stringify({
                  type: 'collaborative_edit',
                  userId: 'user-realtime-2',
                  operation: 'insert',
                  position: { line: 2, column: index * 2 },
                  content: `Edit ${index} by User 2 `
                }));
              }, i);
              
              await page2.waitForTimeout(100);
            }
          })()
        );

        await Promise.all(editPromises);
        
        // Wait for all edits to be processed
        await Promise.all([
          page1.waitForFunction(() => window.realtimeMetrics.updateCount >= 25),
          page2.waitForFunction(() => window.realtimeMetrics.updateCount >= 25)
        ]);
        
        const duration = performanceMonitor.endTimer('collaborativeEditing');
        
        expect(duration).toBeLessThan(8000); // Should handle 50 edits in under 8 seconds
        
        console.log(`Collaborative editing (${editEvents} edits): ${duration}ms`);
      });

      await page1.close();
      await page2.close();
      await context1.close();
      await context2.close();
    });

    test('should maintain performance during peak concurrent usage', async ({ browser }) => {
      const concurrentUsers = 8;
      const contexts = [];
      const pages = [];

      try {
        await test.step('Setup multiple concurrent sessions', async () => {
          for (let i = 0; i < concurrentUsers; i++) {
            const context = await browser.newContext();
            const page = await context.newPage();
            
            await page.goto('http://localhost:3000');
            await page.evaluate((userIndex) => {
              window.currentUser = {
                id: `user-concurrent-${userIndex}`,
                role: userIndex < 2 ? 'admin' : 'member'
              };
              window.operationMetrics = [];
            }, i);
            
            contexts.push(context);
            pages.push(page);
          }
        });

        await test.step('Execute concurrent operations across multiple users', async () => {
          const operationTypes = [
            'teamCreation',
            'memberInvitation', 
            'sessionCreation',
            'knowledgeCreation',
            'searchOperation'
          ];

          // Mock APIs for all operation types
          for (const page of pages) {
            await page.route('**/api/**', route => {
              const path = new URL(route.request().url()).pathname;
              let delay = 100; // Base delay
              
              // Different delays for different operations
              if (path.includes('/teams') && route.request().method() === 'POST') {
                delay = 200; // Team creation
              } else if (path.includes('/invite')) {
                delay = 150; // Invitations
              } else if (path.includes('/sessions')) {
                delay = 100; // Sessions
              } else if (path.includes('/search')) {
                delay = 80; // Search
              }
              
              setTimeout(() => {
                route.fulfill({
                  status: 200,
                  contentType: 'application/json',
                  body: JSON.stringify({
                    success: true,
                    data: { id: Date.now(), operation: path },
                    processingTime: delay
                  })
                });
              }, delay);
            });
          }

          const startTime = Date.now();
          
          // Each user performs multiple operations
          const allOperations = pages.map((page, userIndex) =>
            Promise.all(operationTypes.map(async (operation, opIndex) => {
              const operationStart = Date.now();
              
              try {
                switch (operation) {
                  case 'teamCreation':
                    await page.click('[data-testid="create-team-button"]');
                    await page.fill('[data-testid="team-name-input"]', `Team ${userIndex}-${opIndex}`);
                    await page.click('[data-testid="create-team-submit"]');
                    await page.waitForSelector('[data-testid="team-creation-success"]');
                    break;
                    
                  case 'memberInvitation':
                    await page.click('[data-testid="invite-member-button"]');
                    await page.fill('[data-testid="invite-email-input"]', `user${userIndex}-${opIndex}@test.com`);
                    await page.click('[data-testid="send-invitation-button"]');
                    await page.waitForSelector('[data-testid="invitation-sent-success"]');
                    break;
                    
                  case 'sessionCreation':
                    await page.click('[data-testid="ask-view-button"]');
                    await page.fill('[data-testid="ask-input"]', `Question ${userIndex}-${opIndex}`);
                    await page.click('[data-testid="ask-submit-button"]');
                    await page.waitForSelector('[data-testid="ask-response"]');
                    break;
                    
                  case 'searchOperation':
                    await page.fill('[data-testid="global-search"]', `search ${userIndex}-${opIndex}`);
                    await page.press('[data-testid="global-search"]', 'Enter');
                    await page.waitForSelector('[data-testid="search-results"]');
                    break;
                }
                
                return {
                  user: userIndex,
                  operation,
                  duration: Date.now() - operationStart,
                  success: true
                };
              } catch (error) {
                return {
                  user: userIndex,
                  operation,
                  duration: Date.now() - operationStart,
                  success: false,
                  error: error.message
                };
              }
            }))
          );

          const allResults = await Promise.all(allOperations);
          const flatResults = allResults.flat();
          const totalTime = Date.now() - startTime;
          
          // Analyze performance under concurrent load
          const successfulOps = flatResults.filter(r => r.success);
          const failedOps = flatResults.filter(r => !r.success);
          
          const avgDuration = successfulOps.reduce((sum, r) => sum + r.duration, 0) / successfulOps.length;
          const maxDuration = Math.max(...successfulOps.map(r => r.duration));
          const minDuration = Math.min(...successfulOps.map(r => r.duration));
          
          // Performance assertions
          expect(failedOps.length).toBe(0); // No operations should fail
          expect(avgDuration).toBeLessThan(3000); // Average under 3 seconds
          expect(maxDuration).toBeLessThan(8000); // Max under 8 seconds
          expect(totalTime).toBeLessThan(15000); // Total under 15 seconds
          
          console.log(`Concurrent load test - Users: ${concurrentUsers}, Operations: ${flatResults.length}`);
          console.log(`Avg: ${avgDuration}ms, Max: ${maxDuration}ms, Min: ${minDuration}ms, Total: ${totalTime}ms`);
          console.log(`Success rate: ${(successfulOps.length / flatResults.length * 100).toFixed(1)}%`);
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

  test.describe('Memory and Resource Management', () => {
    test('should maintain stable memory usage during extended operations', async ({ browser }) => {
      const context = await browser.newContext();
      const page = await context.newPage();

      await test.step('Setup memory monitoring', async () => {
        await page.goto('http://localhost:3000');
        
        await page.evaluate(() => {
          window.memoryBaseline = performance.memory ? performance.memory.usedJSHeapSize : 0;
          window.memorySnapshots = [];
          
          window.takeMemorySnapshot = (label) => {
            if (performance.memory) {
              window.memorySnapshots.push({
                label,
                timestamp: Date.now(),
                used: performance.memory.usedJSHeapSize,
                total: performance.memory.totalJSHeapSize,
                limit: performance.memory.jsHeapSizeLimit
              });
            }
          };
          
          window.takeMemorySnapshot('baseline');
        });
      });

      await test.step('Test memory usage during intensive operations', async () => {
        // Perform memory-intensive operations
        const operations = [
          'Large team data loading',
          'Bulk member operations', 
          'Extensive session history',
          'Real-time collaboration',
          'Multiple search operations'
        ];

        for (const operation of operations) {
          await page.evaluate((op) => {
            window.takeMemorySnapshot(`before-${op}`);
          }, operation);

          switch (operation) {
            case 'Large team data loading':
              await page.evaluate(() => {
                // Simulate loading large datasets
                window.largeDataSet = Array.from({ length: 10000 }, (_, i) => ({
                  id: i,
                  data: `Large data item ${i}`,
                  timestamp: Date.now(),
                  content: 'Lorem ipsum '.repeat(100)
                }));
              });
              break;
              
            case 'Bulk member operations':
              await page.evaluate(() => {
                // Simulate bulk member processing
                window.bulkMembers = Array.from({ length: 1000 }, (_, i) => ({
                  id: `member-${i}`,
                  profile: {
                    name: `Member ${i}`,
                    email: `member${i}@test.com`,
                    history: Array.from({ length: 50 }, (_, j) => `activity-${j}`)
                  }
                }));
              });
              break;
              
            case 'Extensive session history':
              await page.evaluate(() => {
                // Simulate session history loading
                window.sessionHistory = Array.from({ length: 5000 }, (_, i) => ({
                  id: `session-${i}`,
                  transcript: 'Session transcript content '.repeat(200),
                  metadata: {
                    duration: Math.random() * 3600,
                    participants: Array.from({ length: 5 }, (_, j) => `user-${j}`)
                  }
                }));
              });
              break;
          }

          await page.evaluate((op) => {
            window.takeMemorySnapshot(`after-${op}`);
          }, operation);
          
          // Small delay between operations
          await page.waitForTimeout(500);
        }

        // Cleanup and garbage collection
        await page.evaluate(() => {
          window.takeMemorySnapshot('before-cleanup');
          
          // Clear large datasets
          delete window.largeDataSet;
          delete window.bulkMembers;
          delete window.sessionHistory;
          
          // Force garbage collection if available
          if (window.gc) {
            window.gc();
          }
          
          window.takeMemorySnapshot('after-cleanup');
        });

        // Wait for potential garbage collection
        await page.waitForTimeout(2000);
        
        await page.evaluate(() => {
          window.takeMemorySnapshot('final');
        });
      });

      await test.step('Analyze memory usage patterns', async () => {
        const memoryData = await page.evaluate(() => ({
          baseline: window.memoryBaseline,
          snapshots: window.memorySnapshots
        }));

        if (memoryData.snapshots.length > 0) {
          const baseline = memoryData.snapshots[0].used;
          const peak = Math.max(...memoryData.snapshots.map(s => s.used));
          const final = memoryData.snapshots[memoryData.snapshots.length - 1].used;
          
          const peakIncrease = peak - baseline;
          const finalIncrease = final - baseline;
          
          // Memory usage assertions
          expect(peakIncrease).toBeLessThan(100 * 1024 * 1024); // Peak increase under 100MB
          expect(finalIncrease).toBeLessThan(50 * 1024 * 1024);  // Final increase under 50MB
          
          console.log(`Memory usage - Baseline: ${(baseline / 1024 / 1024).toFixed(2)}MB`);
          console.log(`Peak: ${(peak / 1024 / 1024).toFixed(2)}MB (+${(peakIncrease / 1024 / 1024).toFixed(2)}MB)`);
          console.log(`Final: ${(final / 1024 / 1024).toFixed(2)}MB (+${(finalIncrease / 1024 / 1024).toFixed(2)}MB)`);
          
          // Check for memory leaks (final usage should be close to baseline)
          const memoryLeakThreshold = 20 * 1024 * 1024; // 20MB threshold
          expect(finalIncrease).toBeLessThan(memoryLeakThreshold);
        }
      });

      await page.close();
      await context.close();
    });
  });

  test.afterAll(async () => {
    // Generate final performance report
    const report = performanceMonitor.generateReport();
    
    console.log('\n=== PERFORMANCE TEST REPORT ===');
    console.log(`Generated: ${report.timestamp}`);
    console.log('\nOperation Results:');
    
    for (const [operation, result] of Object.entries(report.results)) {
      const status = result.passed ? '✅ PASS' : '❌ FAIL';
      const margin = result.margin > 0 ? `(${result.margin}ms under)` : `(${Math.abs(result.margin)}ms over)`;
      
      console.log(`${operation}: ${status} ${result.actualDuration}ms / ${result.threshold}ms ${margin}`);
    }
    
    const passCount = Object.values(report.results).filter(r => r.passed).length;
    const totalCount = Object.values(report.results).length;
    
    console.log(`\nOverall: ${passCount}/${totalCount} operations passed performance thresholds`);
    console.log('================================\n');
    
    // Save detailed report for CI/CD
    if (process.env.CI) {
      import fs from 'fs';
      fs.writeFileSync('performance-report.json', JSON.stringify(report, null, 2));
    }
  });
});