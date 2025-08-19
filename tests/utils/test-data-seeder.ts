/**
 * Test Data Seeding and Cleanup System
 * 
 * Provides utilities for creating, managing, and cleaning up test data
 * across different environments (Supabase, local database, mocks).
 */

import { randomUUID } from 'crypto';
import { SupabaseTestEnvironment } from './supabase-test-environment';

export interface TestDataTemplate {
  id?: string;
  [key: string]: any;
}

export interface TestDataSeedConfig {
  isolateData?: boolean;
  autoCleanup?: boolean;
  prefix?: string;
  timestamp?: boolean;
}

export class TestDataSeeder {
  private static instance: TestDataSeeder;
  private supabaseEnv: SupabaseTestEnvironment;
  private createdData: Map<string, Array<{ table: string; id: string; cleanup: () => Promise<void> }>> = new Map();
  private activeTestSession: string | null = null;

  constructor() {
    this.supabaseEnv = SupabaseTestEnvironment.getInstance();
  }

  static getInstance(): TestDataSeeder {
    if (!TestDataSeeder.instance) {
      TestDataSeeder.instance = new TestDataSeeder();
    }
    return TestDataSeeder.instance;
  }

  /**
   * Start a new test session for data isolation
   */
  startTestSession(sessionId: string = randomUUID()): string {
    this.activeTestSession = sessionId;
    if (!this.createdData.has(sessionId)) {
      this.createdData.set(sessionId, []);
    }
    return sessionId;
  }

  /**
   * End a test session and cleanup all associated data
   */
  async endTestSession(sessionId?: string): Promise<void> {
    const session = sessionId || this.activeTestSession;
    if (!session) return;

    const sessionData = this.createdData.get(session);
    if (sessionData) {
      // Cleanup in reverse order
      for (let i = sessionData.length - 1; i >= 0; i--) {
        try {
          await sessionData[i].cleanup();
        } catch (error) {
          console.warn(`Failed to cleanup test data: ${error.message}`);
        }
      }
      this.createdData.delete(session);
    }

    if (session === this.activeTestSession) {
      this.activeTestSession = null;
    }
  }

  /**
   * Create test users with realistic data
   */
  async createTestUsers(count: number = 1, config: TestDataSeedConfig = {}): Promise<Array<any>> {
    const users = [];
    
    for (let i = 0; i < count; i++) {
      const userData = this.generateUserData(i, config);
      const user = await this.createTestData('users', userData, config);
      users.push(user);
    }
    
    return users;
  }

  /**
   * Create test teams with realistic data
   */
  async createTestTeams(count: number = 1, config: TestDataSeedConfig = {}): Promise<Array<any>> {
    const teams = [];
    
    for (let i = 0; i < count; i++) {
      const teamData = this.generateTeamData(i, config);
      const team = await this.createTestData('teams', teamData, config);
      teams.push(team);
    }
    
    return teams;
  }

  /**
   * Create test team members
   */
  async createTestTeamMembers(teamId: string, userIds: string[], config: TestDataSeedConfig = {}): Promise<Array<any>> {
    const members = [];
    
    for (const userId of userIds) {
      const memberData = this.generateTeamMemberData(teamId, userId, config);
      const member = await this.createTestData('team_members', memberData, config);
      members.push(member);
    }
    
    return members;
  }

  /**
   * Create test sessions with realistic data
   */
  async createTestSessions(userId: string, count: number = 1, config: TestDataSeedConfig = {}): Promise<Array<any>> {
    const sessions = [];
    
    for (let i = 0; i < count; i++) {
      const sessionData = this.generateSessionData(userId, i, config);
      const session = await this.createTestData('sessions', sessionData, config);
      sessions.push(session);
    }
    
    return sessions;
  }

  /**
   * Create test AI messages
   */
  async createTestAIMessages(sessionId: string, count: number = 5, config: TestDataSeedConfig = {}): Promise<Array<any>> {
    const messages = [];
    
    for (let i = 0; i < count; i++) {
      const messageData = this.generateAIMessageData(sessionId, i, config);
      const message = await this.createTestData('ai_messages', messageData, config);
      messages.push(message);
    }
    
    return messages;
  }

  /**
   * Create generic test data
   */
  async createTestData(tableName: string, data: TestDataTemplate, config: TestDataSeedConfig = {}): Promise<any> {
    const processedData = this.processTestData(data, config);
    
    try {
      // Try Supabase first if available
      const client = await this.supabaseEnv.getServiceClient() || await this.supabaseEnv.getClient();
      
      if (client) {
        const { data: createdData, error } = await client
          .from(tableName)
          .insert(processedData)
          .select()
          .single();

        if (error) {
          throw new Error(`Supabase insert failed: ${error.message}`);
        }

        // Add cleanup task
        const cleanup = async () => {
          try {
            await client.from(tableName).delete().eq('id', createdData.id);
          } catch (error) {
            console.warn(`Failed to cleanup ${tableName} data:`, error.message);
          }
        };

        this.trackCreatedData(tableName, createdData.id, cleanup);
        return createdData;
      }
    } catch (error) {
      console.warn(`Supabase data creation failed, falling back to mock: ${error.message}`);
    }

    // Fallback to mock data creation
    return this.createMockData(tableName, processedData, config);
  }

  /**
   * Create data in mock storage
   */
  private createMockData(tableName: string, data: any, config: TestDataSeedConfig): any {
    // Use global mock storage if available
    if (global.testUtils && typeof global.testUtils.createMockDatabaseClient === 'function') {
      const mockClient = global.testUtils.createMockDatabaseClient();
      const createdData = { ...data, id: data.id || randomUUID() };
      
      const cleanup = async () => {
        // Mock cleanup - no actual operation needed
      };
      
      this.trackCreatedData(tableName, createdData.id, cleanup);
      return createdData;
    }

    // Simple in-memory storage fallback
    const createdData = { ...data, id: data.id || randomUUID() };
    const cleanup = async () => {
      // No cleanup needed for simple mock
    };
    
    this.trackCreatedData(tableName, createdData.id, cleanup);
    return createdData;
  }

  /**
   * Track created data for cleanup
   */
  private trackCreatedData(tableName: string, id: string, cleanup: () => Promise<void>): void {
    const session = this.activeTestSession || 'global';
    if (!this.createdData.has(session)) {
      this.createdData.set(session, []);
    }
    
    this.createdData.get(session)!.push({
      table: tableName,
      id: id,
      cleanup: cleanup
    });
  }

  /**
   * Process test data with configuration
   */
  private processTestData(data: TestDataTemplate, config: TestDataSeedConfig): any {
    const processed = { ...data };
    
    // Add ID if not provided
    if (!processed.id) {
      processed.id = randomUUID();
    }
    
    // Add prefix to string fields if configured
    if (config.prefix) {
      Object.keys(processed).forEach(key => {
        if (typeof processed[key] === 'string' && key !== 'id') {
          processed[key] = `${config.prefix}_${processed[key]}`;
        }
      });
    }
    
    // Add timestamp if configured
    if (config.timestamp) {
      const timestamp = new Date().toISOString();
      if (!processed.created_at) {
        processed.created_at = timestamp;
      }
      if (!processed.updated_at) {
        processed.updated_at = timestamp;
      }
    }
    
    return processed;
  }

  /**
   * Generate realistic user data
   */
  private generateUserData(index: number, config: TestDataSeedConfig): TestDataTemplate {
    const baseData = {
      id: randomUUID(),
      email: `test-user-${index}@mindstream-test.local`,
      display_name: `Test User ${index}`,
      is_active: true,
      preferences: {
        theme: 'dark',
        notifications: true,
        language: 'en'
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (config.prefix) {
      baseData.email = `${config.prefix}-${baseData.email}`;
      baseData.display_name = `${config.prefix} ${baseData.display_name}`;
    }

    return baseData;
  }

  /**
   * Generate realistic team data
   */
  private generateTeamData(index: number, config: TestDataSeedConfig): TestDataTemplate {
    const baseData = {
      id: randomUUID(),
      name: `Test Team ${index}`,
      slug: `test-team-${index}`,
      description: `Test team for automated testing purposes - ${index}`,
      billing_plan: 'starter',
      settings: {
        session_sharing_default: 'private',
        ai_provider_sharing: true,
        knowledge_base_enabled: true,
        real_time_collaboration: true
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (config.prefix) {
      baseData.name = `${config.prefix} ${baseData.name}`;
      baseData.slug = `${config.prefix}-${baseData.slug}`;
    }

    return baseData;
  }

  /**
   * Generate realistic team member data
   */
  private generateTeamMemberData(teamId: string, userId: string, config: TestDataSeedConfig): TestDataTemplate {
    return {
      id: randomUUID(),
      team_id: teamId,
      user_id: userId,
      role: 'member',
      permissions: [
        { resource: 'sessions', actions: ['read', 'write'] },
        { resource: 'team', actions: ['read'] }
      ],
      joined_at: new Date().toISOString(),
      last_active: new Date().toISOString()
    };
  }

  /**
   * Generate realistic session data
   */
  private generateSessionData(userId: string, index: number, config: TestDataSeedConfig): TestDataTemplate {
    const baseData = {
      id: randomUUID(),
      user_id: userId,
      title: `Test Session ${index}`,
      type: 'ask',
      status: 'active',
      settings: {
        ai_provider: 'openai',
        model: 'gpt-4',
        temperature: 0.7
      },
      metadata: {
        source: 'test',
        version: '1.0'
      },
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    if (config.prefix) {
      baseData.title = `${config.prefix} ${baseData.title}`;
    }

    return baseData;
  }

  /**
   * Generate realistic AI message data
   */
  private generateAIMessageData(sessionId: string, index: number, config: TestDataSeedConfig): TestDataTemplate {
    const isUser = index % 2 === 0;
    
    return {
      id: randomUUID(),
      session_id: sessionId,
      role: isUser ? 'user' : 'assistant',
      content: isUser 
        ? `This is test user message ${index}` 
        : `This is test assistant response ${index}`,
      metadata: {
        timestamp: new Date().toISOString(),
        tokens: Math.floor(Math.random() * 100) + 10,
        model: 'gpt-4'
      },
      created_at: new Date().toISOString()
    };
  }

  /**
   * Cleanup all test data across all sessions
   */
  async cleanupAllTestData(): Promise<void> {
    const sessions = Array.from(this.createdData.keys());
    
    for (const session of sessions) {
      await this.endTestSession(session);
    }
    
    this.createdData.clear();
    this.activeTestSession = null;
  }

  /**
   * Get statistics about created test data
   */
  getTestDataStats(): { [session: string]: { [table: string]: number } } {
    const stats: { [session: string]: { [table: string]: number } } = {};
    
    for (const [session, data] of this.createdData.entries()) {
      stats[session] = {};
      
      for (const item of data) {
        if (!stats[session][item.table]) {
          stats[session][item.table] = 0;
        }
        stats[session][item.table]++;
      }
    }
    
    return stats;
  }
}

/**
 * Global test data seeder instance
 */
export const testDataSeeder = TestDataSeeder.getInstance();

/**
 * Test decorator that automatically manages test data lifecycle
 */
export function withTestData(
  setupFn: (seeder: TestDataSeeder) => Promise<any>,
  config: TestDataSeedConfig = { autoCleanup: true }
) {
  return (testFn: (data: any) => Promise<void>) => {
    return async () => {
      const sessionId = testDataSeeder.startTestSession();
      
      try {
        const testData = await setupFn(testDataSeeder);
        await testFn(testData);
      } finally {
        if (config.autoCleanup) {
          await testDataSeeder.endTestSession(sessionId);
        }
      }
    };
  };
}

/**
 * Helper function to create a complete test scenario
 */
export async function createTestScenario(config: {
  users?: number;
  teams?: number;
  sessionsPerUser?: number;
  messagesPerSession?: number;
  seedConfig?: TestDataSeedConfig;
}): Promise<{
  users: any[];
  teams: any[];
  members: any[];
  sessions: any[];
  messages: any[];
}> {
  const {
    users: userCount = 2,
    teams: teamCount = 1,
    sessionsPerUser = 2,
    messagesPerSession = 5,
    seedConfig = {}
  } = config;

  const seeder = TestDataSeeder.getInstance();
  
  // Create users
  const users = await seeder.createTestUsers(userCount, seedConfig);
  
  // Create teams
  const teams = await seeder.createTestTeams(teamCount, seedConfig);
  
  // Create team members
  const members = [];
  for (const team of teams) {
    const teamMembers = await seeder.createTestTeamMembers(
      team.id,
      users.map(u => u.id),
      seedConfig
    );
    members.push(...teamMembers);
  }
  
  // Create sessions
  const sessions = [];
  for (const user of users) {
    const userSessions = await seeder.createTestSessions(user.id, sessionsPerUser, seedConfig);
    sessions.push(...userSessions);
  }
  
  // Create messages
  const messages = [];
  for (const session of sessions) {
    const sessionMessages = await seeder.createTestAIMessages(session.id, messagesPerSession, seedConfig);
    messages.push(...sessionMessages);
  }
  
  return {
    users,
    teams,
    members,
    sessions,
    messages
  };
}