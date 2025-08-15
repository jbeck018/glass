/**
 * Team Management Test Helpers
 * Reusable utilities specifically for team management testing
 */

/**
 * Mock database response helpers
 */
const mockDatabaseResponses = {
  // Mock successful team creation
  teamCreated: (teamData) => ({
    rows: [{ 
      id: 'team-123',
      ...teamData,
      created_at: new Date(),
      updated_at: new Date()
    }],
    rowCount: 1
  }),
  
  // Mock team member list
  teamMembers: (teamId, count = 3) => ({
    rows: Array.from({ length: count }, (_, i) => ({
      id: `member-${i + 1}`,
      team_id: teamId,
      user_id: `user-${i + 1}`,
      role: i === 0 ? 'admin' : 'member',
      display_name: `User ${i + 1}`,
      email: `user${i + 1}@example.com`,
      joined_at: new Date(),
      last_active: new Date()
    }))
  }),
  
  // Mock user teams
  userTeams: (userId, count = 2) => ({
    rows: Array.from({ length: count }, (_, i) => ({
      id: `team-${i + 1}`,
      name: `Team ${i + 1}`,
      slug: `team-${i + 1}`,
      role: i === 0 ? 'admin' : 'member',
      member_count: Math.floor(Math.random() * 10) + 1
    }))
  }),
  
  // Mock team stats
  teamStats: (teamId) => ({
    rows: [{
      member_count: 5,
      session_count: 42,
      knowledge_count: 18,
      provider_count: 3,
      recent_sessions: 12,
      active_users: 4
    }]
  }),
  
  // Mock empty result
  empty: () => ({ rows: [], rowCount: 0 }),
  
  // Mock single result
  single: (data) => ({ rows: [data], rowCount: 1 })
};

/**
 * Mock service helpers
 */
const mockServices = {
  // Create mock team service
  createTeamService: (overrides = {}) => {
    const mockService = {
      createTeam: jest.fn(),
      getUserTeams: jest.fn(),
      getTeamDetails: jest.fn(),
      updateTeam: jest.fn(),
      archiveTeam: jest.fn(),
      inviteUser: jest.fn(),
      acceptInvitation: jest.fn(),
      updateMemberRole: jest.fn(),
      removeMember: jest.fn(),
      getTeamActivity: jest.fn(),
      switchDefaultTeam: jest.fn(),
      cleanupExpiredInvitations: jest.fn(),
      ...overrides
    };
    
    // Set default implementations
    mockService.createTeam.mockResolvedValue(testUtils.createMockTeam());
    mockService.getUserTeams.mockResolvedValue([testUtils.createMockTeam()]);
    mockService.getTeamDetails.mockResolvedValue({
      ...testUtils.createMockTeam(),
      members: [testUtils.createMockTeamMember()],
      stats: { member_count: 1, session_count: 0 }
    });
    
    return mockService;
  },
  
  // Create mock team repository
  createTeamRepository: (overrides = {}) => {
    const mockRepo = {
      createTeam: jest.fn(),
      findById: jest.fn(),
      findBySlug: jest.fn(),
      updateTeam: jest.fn(),
      deleteTeam: jest.fn(),
      addTeamMember: jest.fn(),
      removeMember: jest.fn(),
      updateMemberRole: jest.fn(),
      getTeamMembers: jest.fn(),
      getUserTeams: jest.fn(),
      getUserRole: jest.fn(),
      hasPermission: jest.fn(),
      getTeamStats: jest.fn(),
      updateMemberActivity: jest.fn(),
      client: testUtils.createMockDatabaseClient(),
      ...overrides
    };
    
    // Set default implementations
    mockRepo.createTeam.mockResolvedValue(testUtils.createMockTeam());
    mockRepo.findById.mockResolvedValue(testUtils.createMockTeam());
    mockRepo.getUserRole.mockResolvedValue({ role: 'member', permissions: [] });
    mockRepo.hasPermission.mockResolvedValue(true);
    
    return mockRepo;
  },
  
  // Create mock permission service
  createPermissionService: (overrides = {}) => ({
    hasPermission: jest.fn(() => Promise.resolve(true)),
    getUserPermissions: jest.fn(() => Promise.resolve([])),
    checkResourceAccess: jest.fn(() => Promise.resolve(true)),
    validateRole: jest.fn(() => true),
    ...overrides
  }),
  
  // Create mock analytics service
  createAnalyticsService: (overrides = {}) => ({
    getTeamAnalytics: jest.fn(() => Promise.resolve({})),
    trackActivity: jest.fn(() => Promise.resolve()),
    generateReport: jest.fn(() => Promise.resolve({})),
    getUsageStats: jest.fn(() => Promise.resolve({})),
    ...overrides
  }),
  
  // Create mock collaboration service
  createCollaborationService: (overrides = {}) => ({
    initializeWebSocket: jest.fn(),
    broadcast: jest.fn(),
    joinTeamChannel: jest.fn(),
    leaveTeamChannel: jest.fn(),
    sendMessage: jest.fn(),
    ...overrides
  })
};

/**
 * Test data generators
 */
const testDataGenerators = {
  // Generate team creation data
  teamCreationData: (overrides = {}) => ({
    name: 'Test Team',
    billing_plan: 'starter',
    settings: {
      session_sharing_default: 'private',
      ai_provider_sharing: true,
      knowledge_base_enabled: true,
      real_time_collaboration: true
    },
    ...overrides
  }),
  
  // Generate invalid team data for validation tests
  invalidTeamData: [
    { case: 'empty name', data: { name: '' } },
    { case: 'null name', data: { name: null } },
    { case: 'undefined name', data: {} },
    { case: 'too long name', data: { name: 'a'.repeat(256) } },
    { case: 'invalid type', data: 'not an object' }
  ],
  
  // Generate invitation data
  invitationData: (overrides = {}) => ({
    teamId: 'team-123',
    email: 'invite@example.com',
    role: 'member',
    ...overrides
  }),
  
  // Generate invalid invitation data
  invalidInvitationData: [
    { case: 'invalid email', data: { email: 'invalid-email' } },
    { case: 'empty email', data: { email: '' } },
    { case: 'invalid role', data: { role: 'invalid-role' } },
    { case: 'missing teamId', data: { email: 'test@example.com' } }
  ],
  
  // Generate update data
  teamUpdateData: (overrides = {}) => ({
    name: 'Updated Team Name',
    settings: {
      session_sharing_default: 'team',
      ai_provider_sharing: false
    },
    ...overrides
  }),
  
  // Generate activity data for tracking
  activityData: (overrides = {}) => ({
    type: 'session_created',
    resource_id: 'session-123',
    metadata: {
      title: 'Test Session',
      duration: 1800
    },
    ...overrides
  })
};

/**
 * Assertion helpers
 */
const assertionHelpers = {
  // Assert team object has required properties
  assertValidTeam: (team) => {
    expect(team).toBeDefined();
    expect(team).toHaveProperty('id');
    expect(team).toHaveProperty('name');
    expect(team).toHaveProperty('slug');
    expect(team).toHaveProperty('created_by');
    expect(team).toHaveProperty('created_at');
    expect(typeof team.name).toBe('string');
    expect(team.name.length).toBeGreaterThan(0);
  },
  
  // Assert team member has required properties
  assertValidTeamMember: (member) => {
    expect(member).toBeDefined();
    expect(member).toHaveProperty('id');
    expect(member).toHaveProperty('team_id');
    expect(member).toHaveProperty('user_id');
    expect(member).toHaveProperty('role');
    expect(['admin', 'member', 'viewer']).toContain(member.role);
  },
  
  // Assert invitation has required properties
  assertValidInvitation: (invitation) => {
    expect(invitation).toBeDefined();
    expect(invitation).toHaveProperty('id');
    expect(invitation).toHaveProperty('team_id');
    expect(invitation).toHaveProperty('email');
    expect(invitation).toHaveProperty('role');
    expect(invitation).toHaveProperty('token');
    expect(invitation).toHaveProperty('expires_at');
  },
  
  // Assert IPC response format
  assertValidIpcResponse: (response) => {
    expect(response).toBeDefined();
    expect(response).toHaveProperty('success');
    expect(typeof response.success).toBe('boolean');
    
    if (response.success) {
      expect(response).toHaveProperty('data');
    } else {
      expect(response).toHaveProperty('error');
      expect(typeof response.error).toBe('string');
    }
  },
  
  // Assert permission object
  assertValidPermission: (permission) => {
    expect(permission).toBeDefined();
    expect(permission).toHaveProperty('resource');
    expect(permission).toHaveProperty('actions');
    expect(Array.isArray(permission.actions)).toBe(true);
  },
  
  // Assert analytics data
  assertValidAnalytics: (analytics) => {
    expect(analytics).toBeDefined();
    expect(typeof analytics).toBe('object');
    // Analytics structure can vary, so just check it's an object
  }
};

/**
 * Performance test helpers
 */
const performanceHelpers = {
  // Measure operation performance
  measureOperation: async (operation, maxTime = 1000) => {
    const start = Date.now();
    const result = await operation();
    const duration = Date.now() - start;
    
    expect(duration).toBeLessThan(maxTime);
    return { result, duration };
  },
  
  // Test bulk operations performance
  measureBulkOperation: async (operation, count, maxTimePerOperation = 100) => {
    const results = [];
    const start = Date.now();
    
    for (let i = 0; i < count; i++) {
      const result = await operation(i);
      results.push(result);
    }
    
    const totalDuration = Date.now() - start;
    const avgTimePerOperation = totalDuration / count;
    
    expect(avgTimePerOperation).toBeLessThan(maxTimePerOperation);
    return { results, totalDuration, avgTimePerOperation };
  }
};

/**
 * Security test helpers
 */
const securityHelpers = {
  // Create user with different tenant
  createUserWithDifferentTenant: (tenantId = 'different-tenant') => ({
    ...testUtils.createMockUser(),
    tenant_id: tenantId
  }),
  
  // Test tenant isolation
  assertTenantIsolation: async (operation, userA, userB) => {
    // UserA should be able to access their resources
    const resultA = await operation(userA);
    expect(resultA).toBeDefined();
    
    // UserB should not be able to access UserA's resources
    try {
      await operation(userB);
      throw new Error('Expected operation to fail due to tenant isolation');
    } catch (error) {
      expect(error.message).toContain('Access denied');
    }
  },
  
  // Test permission enforcement
  assertPermissionEnforcement: async (operation, userWithPermission, userWithoutPermission) => {
    // User with permission should succeed
    const result = await operation(userWithPermission);
    expect(result).toBeDefined();
    
    // User without permission should fail
    await testUtils.expectErrorThrown(
      () => operation(userWithoutPermission),
      'Insufficient permissions'
    );
  }
};

module.exports = {
  mockDatabaseResponses,
  mockServices,
  testDataGenerators,
  assertionHelpers,
  performanceHelpers,
  securityHelpers
};