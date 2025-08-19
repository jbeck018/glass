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
  teamStats: (_teamId) => ({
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
    
    // Set default implementations with inline mock data
    const mockTeam = {
      id: 'team-123',
      name: 'Test Team',
      slug: 'test-team',
      created_by: 'user-123',
      billing_plan: 'starter',
      settings: {
        session_sharing_default: 'private',
        ai_provider_sharing: true,
        knowledge_base_enabled: true,
        real_time_collaboration: true
      },
      created_at: new Date(),
      updated_at: new Date()
    };
    
    const mockTeamMember = {
      id: 'member-123',
      team_id: 'team-123',
      user_id: 'user-123',
      role: 'member',
      joined_at: new Date(),
      last_active: new Date()
    };
    
    mockService.createTeam.mockResolvedValue(mockTeam);
    mockService.getUserTeams.mockResolvedValue([mockTeam]);
    mockService.getTeamDetails.mockResolvedValue({
      ...mockTeam,
      members: [mockTeamMember],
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
      client: {
        query: jest.fn(),
        insert: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
        transaction: jest.fn(),
        close: jest.fn()
      },
      ...overrides
    };
    
    // Set default implementations
    const mockTeam = {
      id: 'team-123',
      name: 'Test Team',
      slug: 'test-team',
      created_by: 'user-123',
      billing_plan: 'starter',
      created_at: new Date()
    };
    
    mockRepo.createTeam.mockResolvedValue(mockTeam);
    mockRepo.findById.mockResolvedValue(mockTeam);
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
    id: 'user-123',
    email: 'test@example.com',
    display_name: 'Test User',
    is_active: true,
    created_at: new Date(),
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
    try {
      await operation(userWithoutPermission);
      throw new Error('Expected operation to fail due to insufficient permissions');
    } catch (error) {
      expect(error.message).toContain('Insufficient permissions');
    }
  }
};

/**
 * Test utilities (replicated from global testUtils for team tests)
 */
const testUtils = {
  // Helper to create mock user
  createMockUser: (overrides = {}) => ({
    id: 'user-123',
    email: 'test@example.com',
    display_name: 'Test User',
    is_active: true,
    created_at: new Date(),
    ...overrides
  }),
  
  // Helper to create mock team
  createMockTeam: (overrides = {}) => ({
    id: 'team-123',
    name: 'Test Team',
    slug: 'test-team',
    created_by: 'user-123',
    billing_plan: 'starter',
    settings: {
      session_sharing_default: 'private',
      ai_provider_sharing: true,
      knowledge_base_enabled: true,
      real_time_collaboration: true
    },
    created_at: new Date(),
    ...overrides
  }),
  
  // Helper to create mock team member
  createMockTeamMember: (overrides = {}) => ({
    id: 'member-123',
    team_id: 'team-123',
    user_id: 'user-123',
    role: 'member',
    permissions: [
      { resource: 'sessions', actions: ['read', 'write'] },
      { resource: 'team', actions: ['read'] }
    ],
    joined_at: new Date(),
    last_active: new Date(),
    ...overrides
  }),
  
  // Helper to create mock invitation
  createMockInvitation: (overrides = {}) => ({
    id: 'invitation-123',
    team_id: 'team-123',
    email: 'invite@example.com',
    role: 'member',
    invited_by: 'user-123',
    token: 'invitation-token-123',
    expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    created_at: new Date(),
    ...overrides
  }),
  
  // Helper to create mock database client
  createMockDatabaseClient: () => ({
    query: jest.fn(),
    insert: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
    transaction: jest.fn(),
    close: jest.fn()
  }),
  
  // Helper to wait for async operations
  wait: (ms = 0) => new Promise(resolve => setTimeout(resolve, ms)),
  
  // Helper to assert error thrown
  expectErrorThrown: async (fn, expectedMessage) => {
    try {
      await fn();
      throw new Error('Expected function to throw an error');
    } catch (error) {
      expect(error.message).toContain(expectedMessage);
    }
  },
  
  // Helper to create mock IPC event
  createMockIpcEvent: () => ({
    sender: {
      send: jest.fn(),
      webContents: {
        send: jest.fn()
      }
    }
  }),
  
  // Helper for performance testing
  measurePerformance: async (fn, expectedMaxTime = 1000) => {
    const start = Date.now();
    const result = await fn();
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(expectedMaxTime);
    return { result, duration };
  }
};

module.exports = {
  mockDatabaseResponses,
  mockServices,
  testDataGenerators,
  assertionHelpers,
  performanceHelpers,
  securityHelpers,
  testUtils
};