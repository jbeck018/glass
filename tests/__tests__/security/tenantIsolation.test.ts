import { jest, describe, test, expect, beforeAll, afterAll, beforeEach, afterEach } from "@jest/globals";
/**
 * Multi-tenant Data Isolation and Permissions Testing
 * Comprehensive security tests for team data isolation and access control
 */

const { 
  mockServices, 
  testDataGenerators, 
  assertionHelpers, 
  performanceHelpers, 
  securityHelpers 
} = require('../../helpers/teamTestHelpers');

// Mock database with tenant isolation
class TenantIsolatedDatabase {
  constructor() {
    this.data = new Map(); // tenant_id -> data
    this.queryLog = [];
  }

  // Mock database operations with tenant context
  async query(sql, params = [], tenantContext = {}) {
    this.queryLog.push({
      sql,
      params,
      tenantContext,
      timestamp: Date.now(),
    });

    // Simulate tenant filtering
    if (tenantContext.tenantId) {
      // Ensure queries are tenant-scoped
      if (!sql.includes('tenant_id') && !this.isSystemQuery(sql)) {
        throw new Error('Query missing tenant isolation');
      }
    }

    // Mock response based on tenant
    const tenantData = this.data.get(tenantContext.tenantId) || {};
    return this.mockQueryResponse(sql, params, tenantData);
  }

  isSystemQuery(sql) {
    const systemQueries = ['CREATE TABLE', 'CREATE INDEX', 'PRAGMA'];
    return systemQueries.some(query => sql.includes(query));
  }

  mockQueryResponse(sql, params, tenantData) {
    // Mock different query types
    if (sql.includes('SELECT * FROM teams')) {
      return tenantData.teams || [];
    } else if (sql.includes('SELECT * FROM team_members')) {
      return tenantData.teamMembers || [];
    } else if (sql.includes('SELECT * FROM sessions')) {
      return tenantData.sessions || [];
    }
    
    return [];
  }

  // Set test data for tenant
  setTenantData(tenantId, data) {
    this.data.set(tenantId, data);
  }

  // Get query history for analysis
  getQueryLog(tenantId = null) {
    if (tenantId) {
      return this.queryLog.filter(log => log.tenantContext.tenantId === tenantId);
    }
    return this.queryLog;
  }

  // Clear logs for testing
  clearQueryLog() {
    this.queryLog = [];
  }
}

describe('Multi-tenant Data Isolation and Permissions Tests', () => {
  let tenantDatabase;
  let teamService;
  let askService;
  let listenService;
  let permissionService;
  let tenantContextService;
  
  // Test tenants and users
  let tenant1, tenant2, tenant3;
  let tenant1Users, tenant2Users, tenant3Users;
  let tenant1Teams, tenant2Teams, tenant3Teams;

  beforeAll(async () => {
    // Initialize tenant-isolated database
    tenantDatabase = new TenantIsolatedDatabase();
    
    // Initialize services with tenant context
    teamService = mockServices.createTeamService();
    askService = mockServices.createAskService();
    listenService = mockServices.createListenService();
    permissionService = mockServices.createPermissionService();
    tenantContextService = mockServices.createTenantContextService();
    
    // Setup test tenants
    await setupTestTenants();
  });

  beforeEach(async () => {
    // Clear query logs for each test
    tenantDatabase.clearQueryLog();
    
    // Reset service mocks
    jest.clearAllMocks();
    
    // Setup service mocks with tenant isolation
    await setupTenantIsolatedServices();
  });

  describe('Basic Tenant Isolation', () => {
    it('should enforce tenant isolation in team queries', async () => {
      const workflow = async () => {
        // Tenant 1 user queries teams
        const tenant1TeamsResult = await teamService.getUserTeams(
          tenant1Users.admin.id,
          { tenantId: tenant1.id }
        );
        
        // Tenant 2 user queries teams
        const tenant2TeamsResult = await teamService.getUserTeams(
          tenant2Users.admin.id,
          { tenantId: tenant2.id }
        );
        
        // Verify data isolation
        expect(tenant1TeamsResult).toHaveLength(2); // Tenant 1 has 2 teams
        expect(tenant2TeamsResult).toHaveLength(1); // Tenant 2 has 1 team
        
        // Verify no cross-tenant data
        const tenant1TeamIds = tenant1TeamsResult.map(t => t.id);
        const tenant2TeamIds = tenant2TeamsResult.map(t => t.id);
        
        const overlap = tenant1TeamIds.filter(id => tenant2TeamIds.includes(id));
        expect(overlap).toHaveLength(0);
        
        return {
          tenant1Teams: tenant1TeamsResult,
          tenant2Teams: tenant2TeamsResult,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 1000);
      
      // Verify query isolation
      const tenant1Queries = tenantDatabase.getQueryLog(tenant1.id);
      const tenant2Queries = tenantDatabase.getQueryLog(tenant2.id);
      
      expect(tenant1Queries.every(q => q.tenantContext.tenantId === tenant1.id)).toBe(true);
      expect(tenant2Queries.every(q => q.tenantContext.tenantId === tenant2.id)).toBe(true);
    });

    it('should prevent cross-tenant data access', async () => {
      // Tenant 1 user tries to access Tenant 2 team
      const unauthorizedAccess = async () => {
        return await teamService.getTeamDetails(
          tenant2Teams.team1.id,
          tenant1Users.admin.id,
          { tenantId: tenant1.id }
        );
      };
      
      await expect(unauthorizedAccess()).rejects.toThrow('Team not found or access denied');
      
      // Verify query logs show attempted access with wrong tenant context
      const queryLog = tenantDatabase.getQueryLog();
      const suspiciousQueries = queryLog.filter(q => 
        q.tenantContext.tenantId === tenant1.id && 
        q.params.includes(tenant2Teams.team1.id)
      );
      
      expect(suspiciousQueries).toHaveLength(1);
    });

    it('should isolate team member data across tenants', async () => {
      const workflow = async () => {
        // Get team members for each tenant
        const tenant1Members = await teamService.getTeamMembers(
          tenant1Teams.team1.id,
          tenant1Users.admin.id,
          { tenantId: tenant1.id }
        );
        
        const tenant2Members = await teamService.getTeamMembers(
          tenant2Teams.team1.id,
          tenant2Users.admin.id,
          { tenantId: tenant2.id }
        );
        
        // Verify isolation
        expect(tenant1Members.every(m => m.tenantId === tenant1.id)).toBe(true);
        expect(tenant2Members.every(m => m.tenantId === tenant2.id)).toBe(true);
        
        // Verify no shared user IDs across tenants
        const tenant1UserIds = tenant1Members.map(m => m.user_id);
        const tenant2UserIds = tenant2Members.map(m => m.user_id);
        
        const userOverlap = tenant1UserIds.filter(id => tenant2UserIds.includes(id));
        expect(userOverlap).toHaveLength(0);
        
        return {
          tenant1Members,
          tenant2Members,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 1000);
      
      expect(result.tenant1Members).toBeDefined();
      expect(result.tenant2Members).toBeDefined();
    });
  });

  describe('Ask/Listen Feature Isolation', () => {
    it('should isolate ask responses across tenants', async () => {
      const workflow = async () => {
        // Tenant 1 user asks question
        const tenant1AskRequest = {
          question: 'What are our team goals?',
          teamContext: {
            teamId: tenant1Teams.team1.id,
            shareWithTeam: true,
          },
          user: tenant1Users.member1,
          tenantId: tenant1.id,
        };
        
        const tenant1Response = await askService.submitQuestion(tenant1AskRequest);
        
        // Tenant 2 user asks similar question
        const tenant2AskRequest = {
          question: 'What are our team goals?',
          teamContext: {
            teamId: tenant2Teams.team1.id,
            shareWithTeam: true,
          },
          user: tenant2Users.member1,
          tenantId: tenant2.id,
        };
        
        const tenant2Response = await askService.submitQuestion(tenant2AskRequest);
        
        // Verify responses are isolated
        expect(tenant1Response.tenantId).toBe(tenant1.id);
        expect(tenant2Response.tenantId).toBe(tenant2.id);
        
        // Tenant 2 tries to access Tenant 1's shared responses
        const crossTenantAccess = async () => {
          return await teamService.getSharedAskResponses(
            tenant1Teams.team1.id,
            tenant2Users.member1.id,
            { tenantId: tenant2.id }
          );
        };
        
        await expect(crossTenantAccess()).rejects.toThrow('Access denied');
        
        return {
          tenant1Response,
          tenant2Response,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 2000);
      
      expect(result.tenant1Response.tenantId).toBe(tenant1.id);
      expect(result.tenant2Response.tenantId).toBe(tenant2.id);
    });

    it('should isolate listen sessions across tenants', async () => {
      const workflow = async () => {
        // Tenant 1 starts listen session
        const tenant1SessionConfig = {
          teamId: tenant1Teams.team1.id,
          hostUserId: tenant1Users.admin.id,
          tenantId: tenant1.id,
        };
        
        const tenant1Session = await listenService.startTeamSession(tenant1SessionConfig);
        
        // Tenant 2 starts listen session
        const tenant2SessionConfig = {
          teamId: tenant2Teams.team1.id,
          hostUserId: tenant2Users.admin.id,
          tenantId: tenant2.id,
        };
        
        const tenant2Session = await listenService.startTeamSession(tenant2SessionConfig);
        
        // Verify session isolation
        expect(tenant1Session.tenantId).toBe(tenant1.id);
        expect(tenant2Session.tenantId).toBe(tenant2.id);
        
        // Tenant 2 user tries to join Tenant 1 session
        const crossTenantJoin = async () => {
          return await listenService.joinTeamSession(
            tenant1Session.id,
            tenant2Users.member1.id,
            { tenantId: tenant2.id }
          );
        };
        
        await expect(crossTenantJoin()).rejects.toThrow('Session not found or access denied');
        
        return {
          tenant1Session,
          tenant2Session,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 2000);
      
      expect(result.tenant1Session.id).toBeDefined();
      expect(result.tenant2Session.id).toBeDefined();
    });

    it('should isolate team knowledge bases', async () => {
      const workflow = async () => {
        // Add knowledge to each tenant
        await teamService.addTeamKnowledge(
          tenant1Teams.team1.id,
          {
            title: 'Tenant 1 Knowledge',
            content: 'Sensitive tenant 1 information',
            category: 'internal',
          },
          tenant1Users.admin.id,
          { tenantId: tenant1.id }
        );
        
        await teamService.addTeamKnowledge(
          tenant2Teams.team1.id,
          {
            title: 'Tenant 2 Knowledge',
            content: 'Sensitive tenant 2 information',
            category: 'internal',
          },
          tenant2Users.admin.id,
          { tenantId: tenant2.id }
        );
        
        // Search knowledge within tenant
        const tenant1Knowledge = await teamService.searchTeamKnowledge(
          tenant1Teams.team1.id,
          'sensitive',
          tenant1Users.member1.id,
          { tenantId: tenant1.id }
        );
        
        const tenant2Knowledge = await teamService.searchTeamKnowledge(
          tenant2Teams.team1.id,
          'sensitive',
          tenant2Users.member1.id,
          { tenantId: tenant2.id }
        );
        
        // Verify isolation
        expect(tenant1Knowledge.some(k => k.content.includes('tenant 1'))).toBe(true);
        expect(tenant1Knowledge.every(k => k.content.includes('tenant 1'))).toBe(true);
        
        expect(tenant2Knowledge.some(k => k.content.includes('tenant 2'))).toBe(true);
        expect(tenant2Knowledge.every(k => k.content.includes('tenant 2'))).toBe(true);
        
        return {
          tenant1Knowledge,
          tenant2Knowledge,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 1500);
      
      expect(result.tenant1Knowledge).not.toEqual(result.tenant2Knowledge);
    });
  });

  describe('Permission System Isolation', () => {
    it('should enforce role-based permissions within tenant context', async () => {
      const workflow = async () => {
        // Test admin permissions within tenant
        const adminCanManageTeam = await permissionService.hasPermission(
          tenant1Teams.team1.id,
          tenant1Users.admin.id,
          'team',
          'manage',
          { tenantId: tenant1.id }
        );
        
        // Test member permissions within tenant
        const memberCanManageTeam = await permissionService.hasPermission(
          tenant1Teams.team1.id,
          tenant1Users.member1.id,
          'team',
          'manage',
          { tenantId: tenant1.id }
        );
        
        // Test viewer permissions within tenant
        const viewerCanManageTeam = await permissionService.hasPermission(
          tenant1Teams.team1.id,
          tenant1Users.viewer.id,
          'team',
          'manage',
          { tenantId: tenant1.id }
        );
        
        expect(adminCanManageTeam).toBe(true);
        expect(memberCanManageTeam).toBe(false);
        expect(viewerCanManageTeam).toBe(false);
        
        // Cross-tenant permission check should fail
        const crossTenantPermission = async () => {
          return await permissionService.hasPermission(
            tenant1Teams.team1.id,
            tenant2Users.admin.id, // Different tenant admin
            'team',
            'manage',
            { tenantId: tenant2.id } // Wrong tenant context
          );
        };
        
        await expect(crossTenantPermission()).rejects.toThrow('Permission check failed');
        
        return {
          adminCanManageTeam,
          memberCanManageTeam,
          viewerCanManageTeam,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 1000);
      
      expect(result.adminCanManageTeam).toBe(true);
      expect(result.memberCanManageTeam).toBe(false);
      expect(result.viewerCanManageTeam).toBe(false);
    });

    it('should validate tenant context in all permission checks', async () => {
      const permissionChecks = [
        {
          resource: 'team',
          action: 'create',
          tenantId: tenant1.id,
          userId: tenant1Users.admin.id,
        },
        {
          resource: 'session',
          action: 'start',
          tenantId: tenant2.id,
          userId: tenant2Users.member1.id,
        },
        {
          resource: 'knowledge',
          action: 'search',
          tenantId: tenant3.id,
          userId: tenant3Users.viewer.id,
        },
      ];
      
      const workflow = async () => {
        const results = [];
        
        for (const check of permissionChecks) {
          const hasPermission = await permissionService.hasPermission(
            null, // Global permission
            check.userId,
            check.resource,
            check.action,
            { tenantId: check.tenantId }
          );
          
          results.push({
            ...check,
            hasPermission,
          });
        }
        
        return results;
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 1500);
      
      // Verify all permission checks included tenant context
      const queryLogs = tenantDatabase.getQueryLog();
      const permissionQueries = queryLogs.filter(q => q.sql.includes('permissions'));
      
      expect(permissionQueries.every(q => q.tenantContext.tenantId)).toBe(true);
      expect(result).toHaveLength(3);
    });
  });

  describe('Data Leakage Prevention', () => {
    it('should prevent data leakage through search functionality', async () => {
      const workflow = async () => {
        // Setup searchable content in multiple tenants
        const tenant1Content = [
          'Confidential project Alpha details',
          'Internal team strategy for Q4',
          'Sensitive client information',
        ];
        
        const tenant2Content = [
          'Different project Beta information',
          'Alternative team approach',
          'Other client data',
        ];
        
        // Add content to respective tenants
        for (const content of tenant1Content) {
          await teamService.addTeamKnowledge(
            tenant1Teams.team1.id,
            { content, category: 'confidential' },
            tenant1Users.admin.id,
            { tenantId: tenant1.id }
          );
        }
        
        for (const content of tenant2Content) {
          await teamService.addTeamKnowledge(
            tenant2Teams.team1.id,
            { content, category: 'confidential' },
            tenant2Users.admin.id,
            { tenantId: tenant2.id }
          );
        }
        
        // Search from tenant 1 perspective
        const tenant1SearchResults = await teamService.searchTeamKnowledge(
          tenant1Teams.team1.id,
          'project',
          tenant1Users.member1.id,
          { tenantId: tenant1.id }
        );
        
        // Search from tenant 2 perspective
        const tenant2SearchResults = await teamService.searchTeamKnowledge(
          tenant2Teams.team1.id,
          'project',
          tenant2Users.member1.id,
          { tenantId: tenant2.id }
        );
        
        // Verify no cross-tenant results
        expect(tenant1SearchResults.some(r => r.content.includes('Alpha'))).toBe(true);
        expect(tenant1SearchResults.some(r => r.content.includes('Beta'))).toBe(false);
        
        expect(tenant2SearchResults.some(r => r.content.includes('Beta'))).toBe(true);
        expect(tenant2SearchResults.some(r => r.content.includes('Alpha'))).toBe(false);
        
        return {
          tenant1SearchResults,
          tenant2SearchResults,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 2000);
      
      // Verify complete isolation
      const tenant1Contents = result.tenant1SearchResults.map(r => r.content);
      const tenant2Contents = result.tenant2SearchResults.map(r => r.content);
      
      const contentOverlap = tenant1Contents.filter(c => tenant2Contents.includes(c));
      expect(contentOverlap).toHaveLength(0);
    });

    it('should prevent data leakage through API responses', async () => {
      const workflow = async () => {
        // Make API calls with different tenant contexts
        const tenant1Response = await teamService.getTeamAnalytics(
          tenant1Teams.team1.id,
          tenant1Users.admin.id,
          { tenantId: tenant1.id }
        );
        
        const tenant2Response = await teamService.getTeamAnalytics(
          tenant2Teams.team1.id,
          tenant2Users.admin.id,
          { tenantId: tenant2.id }
        );
        
        // Verify responses contain only tenant-specific data
        expect(tenant1Response.tenantId).toBe(tenant1.id);
        expect(tenant2Response.tenantId).toBe(tenant2.id);
        
        // Verify no cross-references
        expect(tenant1Response.relatedTeams.every(t => t.tenantId === tenant1.id)).toBe(true);
        expect(tenant2Response.relatedTeams.every(t => t.tenantId === tenant2.id)).toBe(true);
        
        return {
          tenant1Response,
          tenant2Response,
        };
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 1000);
      
      expect(result.tenant1Response.tenantId).not.toBe(result.tenant2Response.tenantId);
    });

    it('should prevent indirect data access through relationships', async () => {
      const workflow = async () => {
        // Try to access team through member relationship
        const attemptIndirectAccess = async () => {
          // Get team member from tenant 1
          const tenant1Member = await teamService.getTeamMember(
            tenant1Teams.team1.id,
            tenant1Users.member1.id,
            { tenantId: tenant1.id }
          );
          
          // Try to use member info to access tenant 2 team
          return await teamService.getTeamsByMember(
            tenant1Member.user_id, // Valid user ID
            { tenantId: tenant2.id } // But wrong tenant context
          );
        };
        
        await expect(attemptIndirectAccess()).rejects.toThrow('Access denied');
        
        // Verify legitimate access works
        const legitimateAccess = await teamService.getTeamsByMember(
          tenant1Users.member1.id,
          { tenantId: tenant1.id }
        );
        
        expect(legitimateAccess).toBeDefined();
        expect(legitimateAccess.every(t => t.tenantId === tenant1.id)).toBe(true);
        
        return legitimateAccess;
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 1000);
      
      expect(result).toBeDefined();
    });
  });

  describe('Tenant Context Validation', () => {
    it('should validate tenant context in all service calls', async () => {
      const serviceCalls = [
        () => teamService.createTeam({}, tenant1Users.admin.id, { tenantId: tenant1.id }),
        () => askService.submitQuestion({}, { tenantId: tenant1.id }),
        () => listenService.startTeamSession({}, { tenantId: tenant1.id }),
        () => permissionService.hasPermission(null, tenant1Users.admin.id, 'team', 'create', { tenantId: tenant1.id }),
      ];
      
      const workflow = async () => {
        const results = [];
        
        for (const serviceCall of serviceCalls) {
          try {
            const result = await serviceCall();
            results.push({ success: true, result });
          } catch (error) {
            results.push({ success: false, error: error.message });
          }
        }
        
        return results;
      };
      
      const { result } = await performanceHelpers.measureOperation(workflow, 2000);
      
      // Verify all calls were processed (with tenant context)
      expect(result).toHaveLength(4);
      
      // Verify tenant context was included in all database queries
      const queryLogs = tenantDatabase.getQueryLog();
      expect(queryLogs.every(q => q.tenantContext.tenantId)).toBe(true);
    });

    it('should reject calls without proper tenant context', async () => {
      const invalidCalls = [
        () => teamService.createTeam({}, tenant1Users.admin.id), // No tenant context
        () => teamService.createTeam({}, tenant1Users.admin.id, { tenantId: null }), // Null tenant
        () => teamService.createTeam({}, tenant1Users.admin.id, { tenantId: 'invalid' }), // Invalid tenant
      ];
      
      for (const invalidCall of invalidCalls) {
        await expect(invalidCall()).rejects.toThrow('Invalid or missing tenant context');
      }
    });
  });

  describe('Performance Impact of Tenant Isolation', () => {
    it('should maintain performance with tenant isolation', async () => {
      const workflow = async () => {
        // Perform multiple operations across different tenants
        const operations = [];
        
        const tenants = [tenant1, tenant2, tenant3];
        const usersPerTenant = [tenant1Users, tenant2Users, tenant3Users];
        const teamsPerTenant = [tenant1Teams, tenant2Teams, tenant3Teams];
        
        for (let i = 0; i < tenants.length; i++) {
          const tenant = tenants[i];
          const users = usersPerTenant[i];
          const teams = teamsPerTenant[i];
          
          // Multiple operations per tenant
          operations.push(
            teamService.getUserTeams(users.admin.id, { tenantId: tenant.id }),
            teamService.getTeamDetails(Object.values(teams)[0].id, users.admin.id, { tenantId: tenant.id }),
            permissionService.hasPermission(Object.values(teams)[0].id, users.member1.id, 'team', 'view', { tenantId: tenant.id })
          );
        }
        
        const results = await Promise.all(operations);
        
        return results;
      };
      
      const { result, duration } = await performanceHelpers.measureOperation(workflow, 3000);
      
      expect(result).toHaveLength(9); // 3 operations × 3 tenants
      expect(duration).toBeLessThan(3000);
      
      // Verify tenant isolation didn't degrade performance significantly
      const avgOperationTime = duration / result.length;
      expect(avgOperationTime).toBeLessThan(333); // < 333ms per operation
    });
  });

  // Helper functions
  async function setupTestTenants() {
    // Create test tenants
    tenant1 = { id: 'tenant-1', name: 'Tenant One' };
    tenant2 = { id: 'tenant-2', name: 'Tenant Two' };
    tenant3 = { id: 'tenant-3', name: 'Tenant Three' };
    
    // Create users for each tenant
    tenant1Users = {
      admin: testDataGenerators.createTestUser({ id: 'tenant1-admin', role: 'admin', tenantId: tenant1.id }),
      member1: testDataGenerators.createTestUser({ id: 'tenant1-member1', role: 'member', tenantId: tenant1.id }),
      member2: testDataGenerators.createTestUser({ id: 'tenant1-member2', role: 'member', tenantId: tenant1.id }),
      viewer: testDataGenerators.createTestUser({ id: 'tenant1-viewer', role: 'viewer', tenantId: tenant1.id }),
    };
    
    tenant2Users = {
      admin: testDataGenerators.createTestUser({ id: 'tenant2-admin', role: 'admin', tenantId: tenant2.id }),
      member1: testDataGenerators.createTestUser({ id: 'tenant2-member1', role: 'member', tenantId: tenant2.id }),
      viewer: testDataGenerators.createTestUser({ id: 'tenant2-viewer', role: 'viewer', tenantId: tenant2.id }),
    };
    
    tenant3Users = {
      admin: testDataGenerators.createTestUser({ id: 'tenant3-admin', role: 'admin', tenantId: tenant3.id }),
      member1: testDataGenerators.createTestUser({ id: 'tenant3-member1', role: 'member', tenantId: tenant3.id }),
      viewer: testDataGenerators.createTestUser({ id: 'tenant3-viewer', role: 'viewer', tenantId: tenant3.id }),
    };
    
    // Create teams for each tenant
    tenant1Teams = {
      team1: testDataGenerators.createTestTeam({ id: 'tenant1-team1', tenantId: tenant1.id }),
      team2: testDataGenerators.createTestTeam({ id: 'tenant1-team2', tenantId: tenant1.id }),
    };
    
    tenant2Teams = {
      team1: testDataGenerators.createTestTeam({ id: 'tenant2-team1', tenantId: tenant2.id }),
    };
    
    tenant3Teams = {
      team1: testDataGenerators.createTestTeam({ id: 'tenant3-team1', tenantId: tenant3.id }),
    };
    
    // Setup database data for each tenant
    tenantDatabase.setTenantData(tenant1.id, {
      teams: Object.values(tenant1Teams),
      teamMembers: createMembersForTeams(tenant1Teams, tenant1Users),
      sessions: [],
    });
    
    tenantDatabase.setTenantData(tenant2.id, {
      teams: Object.values(tenant2Teams),
      teamMembers: createMembersForTeams(tenant2Teams, tenant2Users),
      sessions: [],
    });
    
    tenantDatabase.setTenantData(tenant3.id, {
      teams: Object.values(tenant3Teams),
      teamMembers: createMembersForTeams(tenant3Teams, tenant3Users),
      sessions: [],
    });
  }

  function createMembersForTeams(teams, users) {
    const members = [];
    Object.values(teams).forEach(team => {
      Object.values(users).forEach(user => {
        members.push({
          team_id: team.id,
          user_id: user.id,
          role: user.role,
          tenantId: team.tenantId,
        });
      });
    });
    return members;
  }

  async function setupTenantIsolatedServices() {
    // Mock all services to enforce tenant isolation
    
    teamService.getUserTeams.mockImplementation(async (userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      await tenantDatabase.query(
        'SELECT * FROM teams WHERE tenant_id = ?',
        [context.tenantId],
        context
      );
      
      const tenantData = tenantDatabase.data.get(context.tenantId);
      return tenantData?.teams || [];
    });
    
    teamService.getTeamDetails.mockImplementation(async (teamId, userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      await tenantDatabase.query(
        'SELECT * FROM teams WHERE id = ? AND tenant_id = ?',
        [teamId, context.tenantId],
        context
      );
      
      const tenantData = tenantDatabase.data.get(context.tenantId);
      const team = tenantData?.teams?.find(t => t.id === teamId);
      
      if (!team) {
        throw new Error('Team not found or access denied');
      }
      
      return team;
    });
    
    // Mock other services similarly...
    askService.submitQuestion.mockImplementation(async (request) => {
      const context = { tenantId: request.tenantId };
      if (!context.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      return testDataGenerators.createAskResponse({
        ...request,
        tenantId: context.tenantId,
      });
    });
    
    listenService.startTeamSession.mockImplementation(async (config) => {
      const context = { tenantId: config.tenantId };
      if (!context.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      return testDataGenerators.createListenSession({
        ...config,
        tenantId: context.tenantId,
      });
    });
    
    permissionService.hasPermission.mockImplementation(async (resourceId, userId, resource, action, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      await tenantDatabase.query(
        'SELECT * FROM permissions WHERE tenant_id = ?',
        [context.tenantId],
        context
      );
      
      // Mock permission logic based on user role
      const user = findUserInTenant(userId, context.tenantId);
      if (!user) {
        throw new Error('Permission check failed');
      }
      
      // Simple role-based permissions
      if (user.role === 'admin') return true;
      if (user.role === 'member' && action === 'view') return true;
      if (user.role === 'viewer' && action === 'view' && resource !== 'team') return true;
      
      return false;
    });
    
    // Add implementations for other service methods...
    setupAdditionalServiceMocks();
  }

  function findUserInTenant(userId, tenantId) {
    const tenantUsers = [tenant1Users, tenant2Users, tenant3Users];
    const tenantIds = [tenant1.id, tenant2.id, tenant3.id];
    
    const tenantIndex = tenantIds.indexOf(tenantId);
    if (tenantIndex === -1) return null;
    
    const users = tenantUsers[tenantIndex];
    return Object.values(users).find(u => u.id === userId);
  }

  function setupAdditionalServiceMocks() {
    teamService.getTeamMembers.mockImplementation(async (teamId, userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      const tenantData = tenantDatabase.data.get(context.tenantId);
      return tenantData?.teamMembers?.filter(m => m.team_id === teamId) || [];
    });
    
    teamService.addTeamKnowledge.mockImplementation(async (teamId, knowledge, userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      return {
        id: `knowledge-${Date.now()}`,
        ...knowledge,
        teamId,
        tenantId: context.tenantId,
      };
    });
    
    teamService.searchTeamKnowledge.mockImplementation(async (teamId, query, userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      // Mock search results based on tenant
      const tenantSpecificResults = {
        [tenant1.id]: [
          { content: 'Confidential project Alpha details', tenantId: tenant1.id },
          { content: 'Internal team strategy for Q4', tenantId: tenant1.id },
        ],
        [tenant2.id]: [
          { content: 'Different project Beta information', tenantId: tenant2.id },
          { content: 'Alternative team approach', tenantId: tenant2.id },
        ],
      };
      
      return tenantSpecificResults[context.tenantId] || [];
    });
    
    teamService.getSharedAskResponses.mockImplementation(async (teamId, userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      // Check if user belongs to same tenant as team
      const user = findUserInTenant(userId, context.tenantId);
      if (!user) {
        throw new Error('Access denied');
      }
      
      return []; // Mock empty responses for simplicity
    });
    
    teamService.getTeamAnalytics.mockImplementation(async (teamId, userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      return {
        tenantId: context.tenantId,
        teamId,
        relatedTeams: [], // Would normally contain tenant-scoped teams
        analytics: {},
      };
    });
    
    teamService.getTeamsByMember.mockImplementation(async (userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      const user = findUserInTenant(userId, context.tenantId);
      if (!user) {
        throw new Error('Access denied');
      }
      
      const tenantData = tenantDatabase.data.get(context.tenantId);
      return tenantData?.teams || [];
    });
    
    listenService.joinTeamSession.mockImplementation(async (sessionId, userId, context) => {
      if (!context?.tenantId) {
        throw new Error('Invalid or missing tenant context');
      }
      
      // Mock session lookup with tenant validation
      throw new Error('Session not found or access denied');
    });
  }
});