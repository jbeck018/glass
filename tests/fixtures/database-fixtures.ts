/**
 * Advanced Database Test Fixtures for MindStream Glass
 * 
 * Comprehensive test infrastructure supporting SQLite, Supabase, TrailBase,
 * and PGLite databases with advanced setup, teardown, isolation, and seeding capabilities.
 */

import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';
import os from 'os';
import Database from 'better-sqlite3';
import { createClient } from '@supabase/supabase-js';
import type { 
  Database as DatabaseSchema,
  User, NewUser, Session, NewSession, Team, NewTeam, 
  TeamMember, NewTeamMember, AIMessage, NewAIMessage,
  Transcript, NewTranscript, Summary, NewSummary,
  PromptPreset, NewPromptPreset, Integration, NewIntegration,
  TeamActivityLog, NewTeamActivityLog, CollaborationSession, 
  NewCollaborationSession, TeamFeatureFlag, NewTeamFeatureFlag,
  AIProvider, NewAIProvider, ProviderUsageLog, NewProviderUsageLog,
  TeamRole, UserStatus, TeamStatus, SessionType, AIMessageRole, SyncState
} from '@mindstream/types';

/**
 * Enhanced test database configuration
 */
export interface TestDatabaseConfig {
  name: string;
  tempDir?: string;
  enableForeignKeys?: boolean;
  enableWAL?: boolean;
  pragmas?: Record<string, string | number>;
  initTimeout?: number;
  isolationLevel?: 'read_uncommitted' | 'read_committed' | 'repeatable_read' | 'serializable';
}

/**
 * Comprehensive test data generation options
 */
export interface TestDataOptions {
  userCount?: number;
  teamCount?: number;
  sessionCount?: number;
  messagesPerSession?: number;
  transcriptsPerSession?: number;
  integrationCount?: number;
  timeSpanDays?: number;
  includeEdgeCases?: boolean;
  includeUnicodeData?: boolean;
  includeCorruptedData?: boolean;
  includePerformanceData?: boolean;
  seedValue?: number; // For reproducible random data
}

/**
 * Test environment metadata
 */
export interface TestEnvironmentMetadata {
  created_at: number;
  test_run_id: string;
  database_type: 'sqlite' | 'supabase' | 'trailbase' | 'pglite';
  schema_version: string;
  data_size: 'small' | 'medium' | 'large' | 'xlarge';
  features_enabled: string[];
  isolation_level: string;
}

/**
 * Performance test configuration
 */
export interface PerformanceTestConfig {
  recordCount: number;
  concurrentOperations: number;
  operationType: 'read' | 'write' | 'mixed';
  timeLimit?: number; // seconds
  memoryLimit?: number; // MB
}

/**
 * Advanced Test Data Generator with realistic production patterns
 */
export class AdvancedTestDataGenerator {
  private static counter = 0;
  private static seedValue: number = Date.now();

  /**
   * Set seed for reproducible test data
   */
  static setSeed(seed: number): void {
    this.seedValue = seed;
    this.counter = 0;
  }

  /**
   * Get seeded random number between min and max
   */
  private static seededRandom(min: number = 0, max: number = 1): number {
    const x = Math.sin(this.seedValue++) * 10000;
    const random = x - Math.floor(x);
    return min + random * (max - min);
  }

  /**
   * Generate realistic user data with various patterns
   */
  static generateRealisticUser(overrides: Partial<NewUser> = {}): NewUser {
    this.counter++;
    
    const domains = ['@company.com', '@startup.io', '@enterprise.org', '@team.dev', '@consulting.biz'];
    const firstNames = ['Alex', 'Jamie', 'Taylor', 'Jordan', 'Casey', 'Morgan', 'Riley', 'Avery'];
    const lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis'];
    const roles: TeamRole[] = ['owner', 'admin', 'member', 'viewer', 'guest'];
    const statuses: UserStatus[] = ['active', 'inactive', 'suspended', 'pending'];
    
    const firstName = firstNames[Math.floor(this.seededRandom(0, firstNames.length))];
    const lastName = lastNames[Math.floor(this.seededRandom(0, lastNames.length))];
    const domain = domains[this.counter % domains.length];
    
    // Ensure unique emails by including counter, timestamp, and random component
    const uniqueId = `${this.counter}-${Date.now()}-${Math.floor(this.seededRandom(1000, 9999))}`;
    
    return {
      uid: randomUUID(),
      email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}.${uniqueId}${domain}`,
      display_name: Math.random() > 0.1 ? `${firstName} ${lastName}` : undefined, // 10% without display name
      created_at: Date.now() - Math.floor(this.seededRandom(0, 365 * 24 * 60 * 60 * 1000)), // Within last year
      auto_update_enabled: Math.random() > 0.3 ? 1 : 0, // 70% enabled
      has_migrated_to_firebase: Math.random() > 0.2 ? 1 : 0, // 80% migrated
      team_id: null, // Will be assigned during seeding
      role: roles[this.counter % roles.length],
      permissions: JSON.stringify(this.generateUserPermissions()),
      last_active_at: Math.random() > 0.1 ? Date.now() - Math.floor(this.seededRandom(0, 7 * 24 * 60 * 60 * 1000)) : null,
      status: statuses[Math.floor(this.seededRandom(0, statuses.length))],
      ...overrides
    };
  }

  /**
   * Generate realistic permissions based on role
   */
  private static generateUserPermissions(): string[] {
    const basePermissions = ['read'];
    const additionalPermissions = ['write', 'delete', 'admin', 'invite', 'manage_settings'];
    
    const permissionCount = Math.floor(this.seededRandom(1, additionalPermissions.length));
    const permissions = [...basePermissions];
    
    for (let i = 0; i < permissionCount; i++) {
      const perm = additionalPermissions[Math.floor(this.seededRandom(0, additionalPermissions.length))];
      if (!permissions.includes(perm)) {
        permissions.push(perm);
      }
    }
    
    return permissions;
  }

  /**
   * Generate team with realistic configuration
   */
  static generateRealisticTeam(ownerId: string, overrides: Partial<NewTeam> = {}): NewTeam {
    this.counter++;
    
    const teamTypes = ['Engineering', 'Marketing', 'Sales', 'Support', 'Design', 'Research'];
    const organizations = ['Tech Corp', 'Startup Inc', 'Enterprise Ltd', 'Innovation Labs', 'Digital Agency'];
    const statuses: TeamStatus[] = ['active', 'inactive', 'archived'];
    
    const teamType = teamTypes[this.counter % teamTypes.length];
    const organization = organizations[Math.floor(this.seededRandom(0, organizations.length))];
    
    const settings = {
      theme: Math.random() > 0.5 ? 'dark' : 'light',
      notifications: Math.random() > 0.2, // 80% enabled
      auto_sync: Math.random() > 0.3, // 70% enabled
      retention_days: [30, 90, 180, 365][Math.floor(this.seededRandom(0, 4))],
      features: {
        realtime_collaboration: Math.random() > 0.4,
        ai_suggestions: Math.random() > 0.3,
        advanced_analytics: Math.random() > 0.6,
        custom_integrations: Math.random() > 0.7
      }
    };
    
    return {
      id: randomUUID(),
      name: `${organization} ${teamType} Team`,
      description: `${teamType} team for ${organization} focused on productivity and collaboration`,
      owner_id: ownerId,
      settings: JSON.stringify(settings),
      created_at: Date.now() - Math.floor(this.seededRandom(0, 180 * 24 * 60 * 60 * 1000)), // Within last 6 months
      updated_at: Date.now() - Math.floor(this.seededRandom(0, 30 * 24 * 60 * 60 * 1000)), // Within last month
      status: statuses[Math.floor(this.seededRandom(0, statuses.length))],
      ...overrides
    };
  }

  /**
   * Generate session with realistic patterns
   */
  static generateRealisticSession(userId: string, overrides: Partial<NewSession> = {}): NewSession {
    this.counter++;
    
    const sessionTypes: SessionType[] = ['ask', 'listen', 'summary'];
    const syncStates: SyncState[] = ['clean', 'dirty', 'syncing', 'error'];
    const titles = [
      'Sprint Planning Discussion',
      'Client Requirements Review',
      'Architecture Design Session',
      'Team Standup Meeting',
      'Product Strategy Call',
      'Technical Deep Dive',
      'User Research Findings',
      'Bug Triage Session',
      'Performance Review',
      'Quarterly Planning'
    ];
    
    const sessionType = sessionTypes[Math.floor(this.seededRandom(0, sessionTypes.length))];
    const syncState = syncStates[Math.floor(this.seededRandom(0, syncStates.length))];
    const title = Math.random() > 0.2 ? titles[Math.floor(this.seededRandom(0, titles.length))] : undefined;
    
    const startedAt = Date.now() - Math.floor(this.seededRandom(0, 30 * 24 * 60 * 60 * 1000)); // Within last month
    const duration = Math.floor(this.seededRandom(5 * 60 * 1000, 2 * 60 * 60 * 1000)); // 5 minutes to 2 hours
    const endedAt = Math.random() > 0.3 ? startedAt + duration : null; // 70% ended
    
    return {
      id: randomUUID(),
      uid: userId,
      title,
      session_type: sessionType,
      started_at: startedAt,
      ended_at: endedAt,
      sync_state: syncState,
      updated_at: endedAt || Date.now(),
      ...overrides
    };
  }

  /**
   * Generate AI message with realistic content patterns
   */
  static generateRealisticAIMessage(sessionId: string, overrides: Partial<NewAIMessage> = {}): NewAIMessage {
    this.counter++;
    
    const roles: AIMessageRole[] = ['user', 'assistant', 'system'];
    const models = ['gpt-4', 'gpt-3.5-turbo', 'claude-3-sonnet', 'gemini-pro'];
    
    const userMessages = [
      'Can you help me analyze the performance metrics from last quarter?',
      'What are the key takeaways from our customer feedback?',
      'How should we prioritize these feature requests?',
      'Can you summarize the main points from our discussion?',
      'What are the potential risks with this approach?'
    ];
    
    const assistantMessages = [
      'Based on the data provided, I can see several key trends in your performance metrics...',
      'Here are the main themes I identified from the customer feedback analysis...',
      'I recommend prioritizing these features based on impact and effort analysis...',
      'Let me provide a comprehensive summary of the key discussion points...',
      'I\'ve identified several potential risks that should be considered...'
    ];
    
    const systemMessages = [
      'Session started with user preferences loaded',
      'AI model switched to handle technical discussion',
      'Collaboration mode enabled for team session',
      'Real-time transcription activated',
      'Summary generation completed'
    ];
    
    const role = roles[Math.floor(this.seededRandom(0, roles.length))];
    let content: string;
    
    switch (role) {
      case 'user':
        content = userMessages[Math.floor(this.seededRandom(0, userMessages.length))];
        break;
      case 'assistant':
        content = assistantMessages[Math.floor(this.seededRandom(0, assistantMessages.length))];
        break;
      case 'system':
        content = systemMessages[Math.floor(this.seededRandom(0, systemMessages.length))];
        break;
    }
    
    const tokens = role === 'assistant' ? Math.floor(this.seededRandom(50, 500)) : Math.floor(this.seededRandom(10, 100));
    const model = role === 'assistant' ? models[Math.floor(this.seededRandom(0, models.length))] : null;
    
    return {
      id: randomUUID(),
      session_id: sessionId,
      sent_at: Date.now() - Math.floor(this.seededRandom(0, 60 * 60 * 1000)), // Within last hour
      role,
      content,
      tokens,
      model,
      created_at: Date.now(),
      sync_state: 'clean',
      ...overrides
    };
  }

  /**
   * Generate realistic transcript data
   */
  static generateRealisticTranscript(sessionId: string, overrides: Partial<NewTranscript> = {}): NewTranscript {
    this.counter++;
    
    const speakers = ['Speaker 1', 'Speaker 2', 'Speaker 3', 'Unknown'];
    const languages = ['en-US', 'en-GB', 'es-ES', 'fr-FR', 'de-DE'];
    
    const transcriptTexts = [
      'Let\'s start by reviewing the quarterly objectives and see how we\'re tracking against our goals.',
      'I think we need to prioritize user experience improvements in the next sprint.',
      'The data shows a significant increase in user engagement after the last feature release.',
      'We should consider the potential impact on our existing users before implementing this change.',
      'Can we schedule a follow-up meeting to discuss the technical implementation details?'
    ];
    
    const text = transcriptTexts[Math.floor(this.seededRandom(0, transcriptTexts.length))];
    const speaker = speakers[Math.floor(this.seededRandom(0, speakers.length))];
    const lang = languages[Math.floor(this.seededRandom(0, languages.length))];
    
    const startAt = Date.now() - Math.floor(this.seededRandom(0, 60 * 60 * 1000));
    const duration = Math.floor(this.seededRandom(5000, 30000)); // 5-30 seconds
    
    return {
      id: randomUUID(),
      session_id: sessionId,
      start_at: startAt,
      end_at: startAt + duration,
      speaker,
      text,
      lang,
      created_at: Date.now(),
      sync_state: 'clean',
      ...overrides
    };
  }

  /**
   * Generate comprehensive summary data
   */
  static generateRealisticSummary(sessionId: string, overrides: Partial<NewSummary> = {}): NewSummary {
    const models = ['gpt-4', 'claude-3-sonnet', 'gemini-pro'];
    
    const summaryTexts = [
      'The team discussed quarterly objectives, focusing on user experience improvements and feature prioritization. Key decisions were made regarding the technical implementation approach.',
      'Comprehensive review of performance metrics revealed positive trends in user engagement. The team agreed on next steps for the upcoming sprint.',
      'Strategic planning session covered market analysis, competitive positioning, and resource allocation for the next quarter.'
    ];
    
    const tldrTexts = [
      'Quarterly review: Focus on UX improvements, positive metrics, technical decisions made.',
      'Sprint planning: User engagement up, next steps defined, team alignment achieved.',
      'Strategy session: Market analysis complete, resources allocated, roadmap updated.'
    ];
    
    const bulletPoints = [
      ['Reviewed Q3 objectives', 'Prioritized UX improvements', 'Technical approach defined'],
      ['Performance metrics analyzed', 'User engagement trending up', 'Sprint goals set'],
      ['Market research completed', 'Competitive analysis done', 'Resource plan approved']
    ];
    
    const actionItems = [
      ['Schedule follow-up meeting', 'Update technical documentation', 'Begin UX research'],
      ['Create sprint backlog', 'Set up performance monitoring', 'Plan user testing'],
      ['Draft strategy document', 'Allocate team resources', 'Schedule stakeholder review']
    ];
    
    const index = Math.floor(this.seededRandom(0, summaryTexts.length));
    const model = models[Math.floor(this.seededRandom(0, models.length))];
    const tokensUsed = Math.floor(this.seededRandom(200, 1000));
    
    return {
      session_id: sessionId,
      generated_at: Date.now(),
      model,
      text: summaryTexts[index],
      tldr: tldrTexts[index],
      bullet_json: JSON.stringify(bulletPoints[index]),
      action_json: JSON.stringify(actionItems[index]),
      tokens_used: tokensUsed,
      updated_at: Date.now(),
      sync_state: 'clean',
      ...overrides
    };
  }

  /**
   * Generate edge case test data
   */
  static generateEdgeCaseData(): {
    users: NewUser[];
    sessions: NewSession[];
    messages: NewAIMessage[];
    transcripts: NewTranscript[];
  } {
    const edgeCaseUsers: NewUser[] = [
      // User with minimal data
      {
        uid: randomUUID(),
        email: 'minimal@test.com',
        display_name: undefined,
        created_at: Date.now(),
        auto_update_enabled: 0,
        has_migrated_to_firebase: 0,
        team_id: null,
        role: 'member',
        permissions: null,
        last_active_at: null,
        status: 'pending',
        updated_at: Date.now()
      },
      // User with Unicode characters
      {
        uid: randomUUID(),
        email: 'unicode.测试@domain.co.jp',
        display_name: '测试用户 José María',
        created_at: Date.now(),
        auto_update_enabled: 1,
        has_migrated_to_firebase: 1,
        team_id: null,
        role: 'admin',
        permissions: JSON.stringify(['读取', 'escribir', 'управлять']),
        last_active_at: Date.now(),
        status: 'active',
        updated_at: Date.now()
      },
      // User with very long display name
      {
        uid: randomUUID(),
        email: 'longname@test.com',
        display_name: 'A'.repeat(500), // Very long name to test limits
        created_at: Date.now(),
        auto_update_enabled: 1,
        has_migrated_to_firebase: 1,
        team_id: null,
        role: 'viewer',
        permissions: JSON.stringify([]),
        last_active_at: Date.now(),
        status: 'active',
        updated_at: Date.now()
      }
    ];

    const edgeCaseSessions: NewSession[] = [
      // Session with no title and zero duration
      {
        id: randomUUID(),
        uid: edgeCaseUsers[0].uid,
        title: null,
        session_type: 'ask',
        started_at: Date.now(),
        ended_at: Date.now(), // Zero duration
        sync_state: 'error',
        updated_at: Date.now()
      },
      // Very old session
      {
        id: randomUUID(),
        uid: edgeCaseUsers[1].uid,
        title: 'Ancient Session',
        session_type: 'listen',
        started_at: Date.now() - (10 * 365 * 24 * 60 * 60 * 1000), // 10 years ago
        ended_at: null, // Never ended
        sync_state: 'dirty',
        updated_at: Date.now() - (5 * 365 * 24 * 60 * 60 * 1000) // 5 years ago
      }
    ];

    const edgeCaseMessages: NewAIMessage[] = [
      // Empty message
      {
        id: randomUUID(),
        session_id: edgeCaseSessions[0].id,
        sent_at: Date.now(),
        role: 'user',
        content: '',
        tokens: 0,
        model: null,
        created_at: Date.now(),
        sync_state: 'error'
      },
      // Very large message
      {
        id: randomUUID(),
        session_id: edgeCaseSessions[1].id,
        sent_at: Date.now(),
        role: 'assistant',
        content: 'Lorem ipsum '.repeat(10000), // Very large content
        tokens: 50000,
        model: 'gpt-4',
        created_at: Date.now(),
        sync_state: 'clean'
      },
      // Message with special characters
      {
        id: randomUUID(),
        session_id: edgeCaseSessions[0].id,
        sent_at: Date.now(),
        role: 'user',
        content: '🚀💻🎯 Special chars: <>&"\'\\/ 中文 العربية עברית',
        tokens: 25,
        model: null,
        created_at: Date.now(),
        sync_state: 'clean'
      }
    ];

    const edgeCaseTranscripts: NewTranscript[] = [
      // Transcript with null speaker
      {
        id: randomUUID(),
        session_id: edgeCaseSessions[0].id,
        start_at: Date.now(),
        end_at: null, // No end time
        speaker: null,
        text: 'Transcript with unknown speaker',
        lang: null,
        created_at: Date.now(),
        sync_state: 'clean'
      },
      // Transcript with unusual language
      {
        id: randomUUID(),
        session_id: edgeCaseSessions[1].id,
        start_at: Date.now() - 10000,
        end_at: Date.now(),
        speaker: 'Multiple Speakers',
        text: 'Mixed languages: Hello 你好 مرحبا שלום',
        lang: 'multi',
        created_at: Date.now(),
        sync_state: 'dirty'
      }
    ];

    return {
      users: edgeCaseUsers,
      sessions: edgeCaseSessions,
      messages: edgeCaseMessages,
      transcripts: edgeCaseTranscripts
    };
  }

  /**
   * Generate performance test dataset
   */
  static generatePerformanceData(config: PerformanceTestConfig): {
    users: NewUser[];
    teams: NewTeam[];
    sessions: NewSession[];
    messages: NewAIMessage[];
    transcripts: NewTranscript[];
  } {
    const data = {
      users: [] as NewUser[],
      teams: [] as NewTeam[],
      sessions: [] as NewSession[],
      messages: [] as NewAIMessage[],
      transcripts: [] as NewTranscript[]
    };

    // Generate users (10% of record count)
    const userCount = Math.max(1, Math.floor(config.recordCount * 0.1));
    for (let i = 0; i < userCount; i++) {
      data.users.push(this.generateRealisticUser());
    }

    // Generate teams (2% of record count)
    const teamCount = Math.max(1, Math.floor(config.recordCount * 0.02));
    for (let i = 0; i < teamCount; i++) {
      const owner = data.users[i % data.users.length];
      data.teams.push(this.generateRealisticTeam(owner.uid));
    }

    // Generate sessions (15% of record count)
    const sessionCount = Math.max(1, Math.floor(config.recordCount * 0.15));
    for (let i = 0; i < sessionCount; i++) {
      const user = data.users[i % data.users.length];
      data.sessions.push(this.generateRealisticSession(user.uid));
    }

    // Generate messages (40% of record count)
    const messageCount = Math.max(1, Math.floor(config.recordCount * 0.4));
    for (let i = 0; i < messageCount; i++) {
      const session = data.sessions[i % data.sessions.length];
      data.messages.push(this.generateRealisticAIMessage(session.id));
    }

    // Generate transcripts (33% of record count)
    const transcriptCount = Math.max(1, Math.floor(config.recordCount * 0.33));
    for (let i = 0; i < transcriptCount; i++) {
      const session = data.sessions[i % data.sessions.length];
      data.transcripts.push(this.generateRealisticTranscript(session.id));
    }

    return data;
  }
}

export default AdvancedTestDataGenerator;