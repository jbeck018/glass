/**
 * Realistic Test Data Seeders for MindStream Glass
 * 
 * Production-like test data generators that create realistic scenarios for comprehensive testing.
 * Includes various business domains, user patterns, collaboration workflows, and edge cases.
 */

import { randomUUID } from 'crypto';
import { AdvancedTestDataGenerator } from './database-fixtures';
import type { 
  NewUser, NewTeam, NewSession, NewAIMessage, NewTranscript, 
  NewSummary, NewTeamMember, NewIntegration, NewAIProvider,
  NewTeamActivityLog, NewCollaborationSession, NewTeamFeatureFlag,
  TeamRole, UserStatus, SessionType, AIMessageRole 
} from '@mindstream/types';

/**
 * Business domain configuration for realistic scenarios
 */
export interface BusinessDomain {
  name: string;
  industry: string;
  teamSizes: number[];
  commonRoles: TeamRole[];
  typicalWorkflows: string[];
  integrations: string[];
  aiUsagePatterns: {
    sessionsPerDay: number;
    averageSessionLength: number;
    messageTypes: AIMessageRole[];
    commonPrompts: string[];
  };
}

/**
 * Scenario configuration for complex test cases
 */
export interface TestScenario {
  name: string;
  description: string;
  domain: BusinessDomain;
  userCount: number;
  teamCount: number;
  timeSpanDays: number;
  includeCollaboration: boolean;
  includeIntegrations: boolean;
  complexityLevel: 'simple' | 'moderate' | 'complex' | 'enterprise';
}

/**
 * Pre-defined business domains for realistic testing
 */
export class BusinessDomains {
  static readonly TECH_STARTUP: BusinessDomain = {
    name: 'Tech Startup',
    industry: 'Technology',
    teamSizes: [3, 5, 8, 12],
    commonRoles: ['owner', 'admin', 'member', 'member', 'viewer'],
    typicalWorkflows: [
      'Daily Standups',
      'Sprint Planning',
      'Code Reviews',
      'Product Demos',
      'Technical Discussions',
      'User Research',
      'Bug Triage'
    ],
    integrations: ['slack', 'github', 'notion', 'figma'],
    aiUsagePatterns: {
      sessionsPerDay: 8,
      averageSessionLength: 25 * 60 * 1000, // 25 minutes
      messageTypes: ['user', 'assistant', 'system'],
      commonPrompts: [
        'Summarize the key points from our standup',
        'Help me write technical documentation for this feature',
        'What are the main risks with this architecture approach?',
        'Generate test cases for the new user registration flow',
        'Analyze the performance metrics from last sprint'
      ]
    }
  };

  static readonly CONSULTING_FIRM: BusinessDomain = {
    name: 'Consulting Firm',
    industry: 'Professional Services',
    teamSizes: [4, 6, 10, 15, 20],
    commonRoles: ['owner', 'admin', 'admin', 'member', 'member', 'member', 'viewer'],
    typicalWorkflows: [
      'Client Strategy Sessions',
      'Project Kickoffs',
      'Stakeholder Interviews',
      'Deliverable Reviews',
      'Team Retrospectives',
      'Business Analysis',
      'Proposal Discussions'
    ],
    integrations: ['salesforce', 'hubspot', 'microsoft-teams', 'sharepoint'],
    aiUsagePatterns: {
      sessionsPerDay: 12,
      averageSessionLength: 45 * 60 * 1000, // 45 minutes
      messageTypes: ['user', 'assistant'],
      commonPrompts: [
        'Create an executive summary of our client meeting',
        'What are the key recommendations for this engagement?',
        'Help me structure the project proposal',
        'Analyze the stakeholder feedback and identify themes',
        'Generate action items from the strategy session'
      ]
    }
  };

  static readonly DESIGN_AGENCY: BusinessDomain = {
    name: 'Design Agency',
    industry: 'Creative Services',
    teamSizes: [3, 6, 9, 12],
    commonRoles: ['owner', 'admin', 'member', 'member', 'member', 'guest'],
    typicalWorkflows: [
      'Creative Briefs',
      'Design Reviews',
      'Client Presentations',
      'Brand Strategy Sessions',
      'User Experience Research',
      'Concept Development',
      'Project Critiques'
    ],
    integrations: ['figma', 'adobe-creative', 'dribbble', 'behance'],
    aiUsagePatterns: {
      sessionsPerDay: 6,
      averageSessionLength: 30 * 60 * 1000, // 30 minutes
      messageTypes: ['user', 'assistant'],
      commonPrompts: [
        'Help me refine the creative brief for this campaign',
        'What design trends should we consider for this project?',
        'Summarize the client feedback on the initial concepts',
        'Generate ideas for the brand messaging strategy',
        'Create a project timeline for the design deliverables'
      ]
    }
  };

  static readonly ENTERPRISE_CORP: BusinessDomain = {
    name: 'Enterprise Corporation',
    industry: 'Enterprise',
    teamSizes: [8, 15, 25, 40, 60],
    commonRoles: ['owner', 'admin', 'admin', 'admin', 'member', 'member', 'member', 'member', 'viewer', 'viewer'],
    typicalWorkflows: [
      'Quarterly Business Reviews',
      'Cross-functional Planning',
      'Compliance Reviews',
      'Strategic Initiatives',
      'Risk Assessments',
      'Performance Reviews',
      'Budget Planning',
      'Vendor Evaluations'
    ],
    integrations: ['salesforce', 'sap', 'workday', 'servicenow', 'tableau'],
    aiUsagePatterns: {
      sessionsPerDay: 15,
      averageSessionLength: 60 * 60 * 1000, // 60 minutes
      messageTypes: ['user', 'assistant', 'system'],
      commonPrompts: [
        'Analyze the quarterly performance metrics across all divisions',
        'Create a comprehensive risk assessment for the new initiative',
        'Summarize the key compliance requirements for our industry',
        'Help me structure the budget proposal for next fiscal year',
        'What are the strategic implications of this market trend?'
      ]
    }
  };

  static readonly RESEARCH_LAB: BusinessDomain = {
    name: 'Research Laboratory',
    industry: 'Research & Development',
    teamSizes: [4, 7, 12, 18],
    commonRoles: ['owner', 'admin', 'member', 'member', 'member', 'guest'],
    typicalWorkflows: [
      'Research Proposals',
      'Literature Reviews',
      'Experiment Planning',
      'Data Analysis Sessions',
      'Peer Reviews',
      'Grant Applications',
      'Conference Preparations',
      'Hypothesis Development'
    ],
    integrations: ['mendeley', 'zotero', 'overleaf', 'jupyter'],
    aiUsagePatterns: {
      sessionsPerDay: 10,
      averageSessionLength: 40 * 60 * 1000, // 40 minutes
      messageTypes: ['user', 'assistant'],
      commonPrompts: [
        'Help me analyze these experimental results',
        'What are the key findings from our literature review?',
        'Generate hypotheses based on the preliminary data',
        'Create an outline for the research paper',
        'Identify potential limitations in our methodology'
      ]
    }
  };

  static getAllDomains(): BusinessDomain[] {
    return [
      this.TECH_STARTUP,
      this.CONSULTING_FIRM,
      this.DESIGN_AGENCY,
      this.ENTERPRISE_CORP,
      this.RESEARCH_LAB
    ];
  }
}

/**
 * Realistic scenario generator for comprehensive testing
 */
export class RealisticScenarioGenerator {
  private static scenarioCounter = 0;

  /**
   * Generate a comprehensive business scenario
   */
  static generateBusinessScenario(config: Partial<TestScenario> = {}): TestScenario {
    this.scenarioCounter++;
    
    const domains = BusinessDomains.getAllDomains();
    const domain = config.domain || domains[this.scenarioCounter % domains.length];
    
    const complexityLevels = ['simple', 'moderate', 'complex', 'enterprise'] as const;
    const complexity = config.complexityLevel || complexityLevels[Math.floor(Math.random() * complexityLevels.length)];
    
    // Scale based on complexity
    const scalingFactors = {
      simple: { users: 1, teams: 1, timeSpan: 7 },
      moderate: { users: 2, teams: 1.5, timeSpan: 30 },
      complex: { users: 3, teams: 2, timeSpan: 90 },
      enterprise: { users: 5, teams: 3, timeSpan: 180 }
    };
    
    const scaling = scalingFactors[complexity];
    const baseTeamSize = domain.teamSizes[Math.floor(Math.random() * domain.teamSizes.length)];
    
    return {
      name: config.name || `${domain.name} ${complexity} scenario ${this.scenarioCounter}`,
      description: config.description || `${complexity} complexity scenario for ${domain.name} with ${domain.industry} workflows`,
      domain,
      userCount: Math.floor((config.userCount || baseTeamSize) * scaling.users),
      teamCount: Math.floor((config.teamCount || 1) * scaling.teams),
      timeSpanDays: config.timeSpanDays || scaling.timeSpan,
      includeCollaboration: config.includeCollaboration ?? complexity !== 'simple',
      includeIntegrations: config.includeIntegrations ?? ['complex', 'enterprise'].includes(complexity),
      complexityLevel: complexity
    };
  }

  /**
   * Generate multiple scenarios for comprehensive testing
   */
  static generateTestSuite(): TestScenario[] {
    const scenarios: TestScenario[] = [];
    
    // Generate one scenario for each domain and complexity level
    const domains = BusinessDomains.getAllDomains();
    const complexities = ['simple', 'moderate', 'complex', 'enterprise'] as const;
    
    domains.forEach(domain => {
      complexities.forEach(complexity => {
        scenarios.push(this.generateBusinessScenario({
          domain,
          complexityLevel: complexity,
          name: `${domain.name} - ${complexity}`,
          description: `${complexity} complexity testing scenario for ${domain.name} industry`
        }));
      });
    });
    
    return scenarios;
  }
}

/**
 * Production-like data seeder with realistic business scenarios
 */
export class ProductionDataSeeder {
  private scenario: TestScenario;
  private generatedData: {
    users: NewUser[];
    teams: NewTeam[];
    sessions: NewSession[];
    messages: NewAIMessage[];
    transcripts: NewTranscript[];
    summaries: NewSummary[];
    teamMembers: NewTeamMember[];
    integrations: NewIntegration[];
    aiProviders: NewAIProvider[];
    activityLogs: NewTeamActivityLog[];
    collaborationSessions: NewCollaborationSession[];
    featureFlags: NewTeamFeatureFlag[];
  };

  constructor(scenario: TestScenario) {
    this.scenario = scenario;
    this.generatedData = {
      users: [],
      teams: [],
      sessions: [],
      messages: [],
      transcripts: [],
      summaries: [],
      teamMembers: [],
      integrations: [],
      aiProviders: [],
      activityLogs: [],
      collaborationSessions: [],
      featureFlags: []
    };
  }

  /**
   * Generate comprehensive production-like dataset
   */
  async generateData(): Promise<typeof this.generatedData> {
    console.log(`🎭 Generating ${this.scenario.name} scenario data...`);
    
    // Set seed for reproducible data
    AdvancedTestDataGenerator.setSeed(this.hashScenarioName(this.scenario.name));
    
    // Generate core entities
    await this.generateUsers();
    await this.generateTeams();
    await this.generateTeamMemberships();
    
    // Generate AI providers and integrations
    if (this.scenario.includeIntegrations) {
      await this.generateIntegrations();
      await this.generateAIProviders();
      await this.generateFeatureFlags();
    }
    
    // Generate work sessions and content
    await this.generateWorkSessions();
    await this.generateConversations();
    await this.generateTranscriptsAndSummaries();
    
    // Generate collaboration data
    if (this.scenario.includeCollaboration) {
      await this.generateCollaborationSessions();
      await this.generateActivityLogs();
    }
    
    console.log(`✅ Generated ${this.scenario.name} data:
      - Users: ${this.generatedData.users.length}
      - Teams: ${this.generatedData.teams.length}
      - Sessions: ${this.generatedData.sessions.length}
      - Messages: ${this.generatedData.messages.length}
      - Transcripts: ${this.generatedData.transcripts.length}
      - Collaboration: ${this.generatedData.collaborationSessions.length}`);
    
    return this.generatedData;
  }

  /**
   * Generate realistic users based on domain patterns
   */
  private async generateUsers(): Promise<void> {
    const { userCount } = this.scenario;
    const { commonRoles } = this.scenario.domain;
    
    for (let i = 0; i < userCount; i++) {
      const role = commonRoles[i % commonRoles.length];
      const user = this.generateBusinessUser(role, i);
      this.generatedData.users.push(user);
    }
  }

  /**
   * Generate business user with realistic attributes
   */
  private generateBusinessUser(role: TeamRole, index: number): NewUser {
    const businessNames = this.getBusinessUserNames();
    const domainEmails = this.getBusinessEmailDomains();
    
    const name = businessNames[index % businessNames.length];
    const domain = domainEmails[Math.floor(Math.random() * domainEmails.length)];
    const email = `${name.first.toLowerCase()}.${name.last.toLowerCase()}@${domain}`;
    
    // Realistic activity patterns
    const isActiveUser = Math.random() > 0.1; // 90% active users
    const lastActiveOffset = isActiveUser 
      ? Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000) // Within last week
      : Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000); // Within last month
    
    return {
      uid: randomUUID(),
      email,
      display_name: `${name.first} ${name.last}`,
      created_at: Date.now() - Math.floor(Math.random() * this.scenario.timeSpanDays * 24 * 60 * 60 * 1000),
      auto_update_enabled: Math.random() > 0.2 ? 1 : 0, // 80% have auto-update
      has_migrated_to_firebase: Math.random() > 0.1 ? 1 : 0, // 90% migrated
      team_id: null, // Will be assigned during team generation
      role,
      permissions: JSON.stringify(this.generateRolePermissions(role)),
      last_active_at: isActiveUser ? Date.now() - lastActiveOffset : null,
      status: this.generateUserStatus(role, isActiveUser)
    };
  }

  /**
   * Get realistic business user names
   */
  private getBusinessUserNames(): { first: string; last: string }[] {
    return [
      { first: 'Alex', last: 'Chen' },
      { first: 'Sarah', last: 'Johnson' },
      { first: 'Michael', last: 'Rodriguez' },
      { first: 'Emily', last: 'Davis' },
      { first: 'David', last: 'Kim' },
      { first: 'Jessica', last: 'Thompson' },
      { first: 'Ryan', last: 'Patel' },
      { first: 'Amanda', last: 'Wilson' },
      { first: 'James', last: 'Anderson' },
      { first: 'Michelle', last: 'Garcia' },
      { first: 'Kevin', last: 'Lee' },
      { first: 'Rachel', last: 'Martinez' },
      { first: 'Christopher', last: 'Taylor' },
      { first: 'Nicole', last: 'Brown' },
      { first: 'Brandon', last: 'Jones' }
    ];
  }

  /**
   * Get business email domains based on industry
   */
  private getBusinessEmailDomains(): string[] {
    const industry = this.scenario.domain.industry.toLowerCase();
    
    const domainMappings = {
      technology: ['techcorp.com', 'innovate.io', 'devstudio.dev', 'cloudtech.com'],
      'professional services': ['consulting.biz', 'advisory.com', 'strategy.pro', 'business.group'],
      'creative services': ['designhouse.studio', 'creative.agency', 'artworks.com', 'visual.design'],
      enterprise: ['enterprise.corp', 'global.com', 'solutions.biz', 'corporate.org'],
      'research & development': ['research.edu', 'labs.org', 'institute.ac', 'science.research']
    };
    
    return domainMappings[industry] || ['company.com', 'business.org', 'team.co'];
  }

  /**
   * Generate role-based permissions
   */
  private generateRolePermissions(role: TeamRole): string[] {
    const basePermissions = ['read'];
    
    switch (role) {
      case 'owner':
        return [...basePermissions, 'write', 'delete', 'admin', 'invite', 'manage_team', 'manage_billing', 'manage_integrations'];
      case 'admin':
        return [...basePermissions, 'write', 'delete', 'invite', 'manage_team', 'manage_integrations'];
      case 'member':
        return [...basePermissions, 'write', 'create_sessions', 'collaborate'];
      case 'viewer':
        return [...basePermissions, 'view_sessions'];
      case 'guest':
        return [...basePermissions, 'view_shared'];
      default:
        return basePermissions;
    }
  }

  /**
   * Generate realistic user status
   */
  private generateUserStatus(role: TeamRole, isActive: boolean): UserStatus {
    if (!isActive) return 'inactive';
    if (role === 'guest') return Math.random() > 0.7 ? 'pending' : 'active';
    return Math.random() > 0.95 ? 'suspended' : 'active';
  }

  /**
   * Generate realistic teams based on domain structure
   */
  private async generateTeams(): Promise<void> {
    const { teamCount, domain } = this.scenario;
    
    for (let i = 0; i < teamCount; i++) {
      const owner = this.generatedData.users.find(u => u.role === 'owner') || this.generatedData.users[0];
      const team = this.generateBusinessTeam(owner.uid, domain, i);
      this.generatedData.teams.push(team);
    }
  }

  /**
   * Generate business team with realistic configuration
   */
  private generateBusinessTeam(ownerId: string, domain: BusinessDomain, index: number): NewTeam {
    const teamTypes = this.getTeamTypes(domain);
    const teamType = teamTypes[index % teamTypes.length];
    
    const settings = {
      theme: Math.random() > 0.6 ? 'dark' : 'light',
      notifications: {
        email: Math.random() > 0.3,
        slack: Math.random() > 0.5,
        realtime: Math.random() > 0.2
      },
      collaboration: {
        realtime_enabled: Math.random() > 0.4,
        auto_transcription: Math.random() > 0.3,
        ai_suggestions: Math.random() > 0.4,
        session_recording: Math.random() > 0.6
      },
      security: {
        require_2fa: domain.industry === 'Enterprise',
        data_retention_days: [30, 90, 180, 365][Math.floor(Math.random() * 4)],
        encryption_level: domain.industry === 'Enterprise' ? 'high' : 'standard'
      },
      integrations: {
        enabled_providers: domain.integrations.slice(0, Math.floor(Math.random() * domain.integrations.length) + 1),
        webhook_events: ['session_created', 'message_sent', 'summary_generated'],
        api_access: Math.random() > 0.7
      }
    };
    
    return {
      id: randomUUID(),
      name: `${domain.name} ${teamType}`,
      description: `${teamType} team focused on ${domain.typicalWorkflows[Math.floor(Math.random() * domain.typicalWorkflows.length)].toLowerCase()}`,
      owner_id: ownerId,
      settings: JSON.stringify(settings),
      created_at: Date.now() - Math.floor(Math.random() * this.scenario.timeSpanDays * 24 * 60 * 60 * 1000),
      updated_at: Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000),
      status: Math.random() > 0.95 ? 'inactive' : 'active'
    };
  }

  /**
   * Get team types based on business domain
   */
  private getTeamTypes(domain: BusinessDomain): string[] {
    const typesByIndustry = {
      'Technology': ['Engineering', 'Product', 'Design', 'QA', 'DevOps'],
      'Professional Services': ['Strategy', 'Delivery', 'Sales', 'Operations', 'Research'],
      'Creative Services': ['Creative', 'Account Management', 'Production', 'Strategy', 'Digital'],
      'Enterprise': ['IT', 'Finance', 'HR', 'Operations', 'Compliance'],
      'Research & Development': ['Research', 'Development', 'Analysis', 'Publication', 'Collaboration']
    };
    
    return typesByIndustry[domain.industry] || ['Team A', 'Team B', 'Team C'];
  }

  /**
   * Generate realistic team memberships
   */
  private async generateTeamMemberships(): Promise<void> {
    const teamsWithMembers = this.distributeUsersToTeams();
    
    teamsWithMembers.forEach(({ team, members }) => {
      members.forEach(user => {
        // Update user's team_id
        user.team_id = team.id;
        
        // Create team membership record
        const membership: NewTeamMember = {
          id: randomUUID(),
          team_id: team.id,
          user_id: user.uid,
          role: user.role,
          permissions: user.permissions,
          invited_by: team.owner_id,
          joined_at: Math.max(team.created_at, user.created_at) + Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000),
          last_active_at: user.last_active_at,
          status: user.status
        };
        
        this.generatedData.teamMembers.push(membership);
      });
    });
  }

  /**
   * Distribute users to teams realistically
   */
  private distributeUsersToTeams(): { team: NewTeam; members: NewUser[] }[] {
    const result: { team: NewTeam; members: NewUser[] }[] = [];
    const availableUsers = [...this.generatedData.users];
    
    this.generatedData.teams.forEach(team => {
      const teamSize = this.scenario.domain.teamSizes[Math.floor(Math.random() * this.scenario.domain.teamSizes.length)];
      const members: NewUser[] = [];
      
      // Always include the owner
      const owner = availableUsers.find(u => u.uid === team.owner_id);
      if (owner) {
        members.push(owner);
        availableUsers.splice(availableUsers.indexOf(owner), 1);
      }
      
      // Add other members up to team size
      const remainingSlots = Math.min(teamSize - 1, availableUsers.length);
      for (let i = 0; i < remainingSlots; i++) {
        const randomIndex = Math.floor(Math.random() * availableUsers.length);
        members.push(availableUsers.splice(randomIndex, 1)[0]);
      }
      
      result.push({ team, members });
    });
    
    return result;
  }

  /**
   * Generate work sessions based on domain patterns
   */
  private async generateWorkSessions(): Promise<void> {
    const { aiUsagePatterns, typicalWorkflows } = this.scenario.domain;
    const totalSessions = Math.floor(this.scenario.userCount * aiUsagePatterns.sessionsPerDay * (this.scenario.timeSpanDays / 7));
    
    for (let i = 0; i < totalSessions; i++) {
      const user = this.generatedData.users[Math.floor(Math.random() * this.generatedData.users.length)];
      const workflow = typicalWorkflows[Math.floor(Math.random() * typicalWorkflows.length)];
      const session = this.generateWorkSession(user.uid, workflow, aiUsagePatterns);
      this.generatedData.sessions.push(session);
    }
  }

  /**
   * Generate realistic work session
   */
  private generateWorkSession(userId: string, workflow: string, patterns: any): NewSession {
    const sessionTypes: SessionType[] = ['ask', 'listen', 'summary'];
    const sessionType = sessionTypes[Math.floor(Math.random() * sessionTypes.length)];
    
    const variance = 0.3; // 30% variance
    const baseLength = patterns.averageSessionLength;
    const sessionLength = baseLength * (1 + (Math.random() - 0.5) * variance);
    
    const startedAt = Date.now() - Math.floor(Math.random() * this.scenario.timeSpanDays * 24 * 60 * 60 * 1000);
    const endedAt = Math.random() > 0.2 ? startedAt + sessionLength : null; // 80% completed sessions
    
    return {
      id: randomUUID(),
      uid: userId,
      title: this.generateSessionTitle(workflow, sessionType),
      session_type: sessionType,
      started_at: startedAt,
      ended_at: endedAt,
      sync_state: Math.random() > 0.9 ? 'dirty' : 'clean', // 10% need sync
      updated_at: endedAt || Date.now()
    };
  }

  /**
   * Generate realistic session title
   */
  private generateSessionTitle(workflow: string, sessionType: SessionType): string | null {
    if (Math.random() < 0.2) return null; // 20% have no title
    
    const prefixes = {
      ask: ['Q&A:', 'Discussion:', 'Planning:', 'Review:'],
      listen: ['Meeting:', 'Call:', 'Interview:', 'Presentation:'],
      summary: ['Summary:', 'Notes:', 'Recap:', 'Debrief:']
    };
    
    const prefix = prefixes[sessionType][Math.floor(Math.random() * prefixes[sessionType].length)];
    return `${prefix} ${workflow}`;
  }

  /**
   * Generate realistic conversations
   */
  private async generateConversations(): Promise<void> {
    const { commonPrompts } = this.scenario.domain.aiUsagePatterns;
    
    this.generatedData.sessions.forEach(session => {
      const messageCount = Math.floor(Math.random() * 10) + 3; // 3-12 messages
      
      for (let i = 0; i < messageCount; i++) {
        const isUserMessage = i % 2 === 0; // Alternate user/assistant
        const message = this.generateConversationMessage(session.id, isUserMessage, commonPrompts, i);
        this.generatedData.messages.push(message);
      }
    });
  }

  /**
   * Generate realistic conversation message
   */
  private generateConversationMessage(sessionId: string, isUser: boolean, prompts: string[], index: number): NewAIMessage {
    const role: AIMessageRole = isUser ? 'user' : 'assistant';
    
    let content: string;
    if (isUser) {
      content = index === 0 
        ? prompts[Math.floor(Math.random() * prompts.length)]
        : this.generateFollowUpPrompt();
    } else {
      content = this.generateAIResponse();
    }
    
    const tokens = role === 'assistant' 
      ? Math.floor(Math.random() * 400) + 50  // 50-450 tokens
      : Math.floor(Math.random() * 100) + 10; // 10-110 tokens
    
    return {
      id: randomUUID(),
      session_id: sessionId,
      sent_at: Date.now() - Math.floor(Math.random() * 60 * 60 * 1000), // Within last hour
      role,
      content,
      tokens,
      model: role === 'assistant' ? this.getRandomAIModel() : null,
      created_at: Date.now(),
      sync_state: 'clean'
    };
  }

  /**
   * Generate follow-up prompts
   */
  private generateFollowUpPrompt(): string {
    const followUps = [
      'Can you elaborate on that point?',
      'What are the next steps we should consider?',
      'How does this compare to our previous approach?',
      'What potential challenges should we anticipate?',
      'Can you provide more specific examples?',
      'How would you prioritize these recommendations?',
      'What metrics should we use to measure success?',
      'Are there any alternative approaches to consider?'
    ];
    
    return followUps[Math.floor(Math.random() * followUps.length)];
  }

  /**
   * Generate AI assistant responses
   */
  private generateAIResponse(): string {
    const responses = [
      'Based on the information provided, I can identify several key areas that require attention. Let me break this down into actionable insights.',
      'Here are the main recommendations I would suggest based on our analysis of the current situation and potential outcomes.',
      'I\'ve analyzed the data and identified some interesting patterns. Here\'s what stands out and what it means for your decision-making process.',
      'Let me provide a comprehensive overview of the options available, along with the pros and cons of each approach.',
      'From a strategic perspective, there are several factors to consider. I\'ll outline the most critical ones and their potential impact.',
      'The research suggests that the most effective approach would involve a multi-phase implementation strategy.',
      'Based on industry best practices and current trends, I recommend focusing on these priority areas first.',
      'Here\'s a detailed analysis of the situation, including potential risks and mitigation strategies to consider.'
    ];
    
    return responses[Math.floor(Math.random() * responses.length)];
  }

  /**
   * Get random AI model name
   */
  private getRandomAIModel(): string {
    const models = ['gpt-4', 'gpt-3.5-turbo', 'claude-3-sonnet', 'claude-3-haiku', 'gemini-pro', 'llama-2-70b'];
    return models[Math.floor(Math.random() * models.length)];
  }

  /**
   * Generate transcripts and summaries
   */
  private async generateTranscriptsAndSummaries(): Promise<void> {
    const listenSessions = this.generatedData.sessions.filter(s => s.session_type === 'listen');
    
    listenSessions.forEach(session => {
      // Generate transcripts (2-8 per session)
      const transcriptCount = Math.floor(Math.random() * 7) + 2;
      for (let i = 0; i < transcriptCount; i++) {
        const transcript = this.generateRealisticTranscript(session.id, i, transcriptCount);
        this.generatedData.transcripts.push(transcript);
      }
      
      // Generate summary (70% chance)
      if (Math.random() > 0.3) {
        const summary = this.generateRealisticSummary(session.id);
        this.generatedData.summaries.push(summary);
      }
    });
  }

  /**
   * Generate realistic transcript segment
   */
  private generateRealisticTranscript(sessionId: string, index: number, total: number): NewTranscript {
    const speakers = ['Speaker 1', 'Speaker 2', 'Speaker 3', 'Host', 'Presenter'];
    const transcriptContents = this.getTranscriptContent(this.scenario.domain.typicalWorkflows);
    
    const segmentDuration = Math.floor(Math.random() * 30000) + 5000; // 5-35 seconds
    const startAt = Date.now() - ((total - index) * segmentDuration);
    
    return {
      id: randomUUID(),
      session_id: sessionId,
      start_at: startAt,
      end_at: startAt + segmentDuration,
      speaker: speakers[Math.floor(Math.random() * speakers.length)],
      text: transcriptContents[Math.floor(Math.random() * transcriptContents.length)],
      lang: 'en-US',
      created_at: Date.now(),
      sync_state: 'clean'
    };
  }

  /**
   * Get transcript content based on workflow type
   */
  private getTranscriptContent(workflows: string[]): string[] {
    return [
      'Let\'s start by reviewing the agenda for today\'s discussion and making sure we cover all the key points.',
      'I think we need to take a step back and consider the broader implications of this decision on our overall strategy.',
      'The data we\'ve collected so far suggests that we\'re on the right track, but there are a few areas where we can improve.',
      'Can everyone see the presentation? I want to make sure we\'re all looking at the same information.',
      'Based on the feedback from stakeholders, it seems like we need to adjust our approach slightly.',
      'Let me share my screen so we can walk through these numbers together and identify any potential issues.',
      'I appreciate everyone taking the time to join this call. I know schedules are tight, but this is important.',
      'Does anyone have questions about what we\'ve discussed so far before we move on to the next topic?',
      'I\'d like to get everyone\'s input on this proposal before we make a final decision.',
      'The timeline is aggressive, but I believe it\'s achievable if we allocate resources appropriately.'
    ];
  }

  /**
   * Generate realistic summary with business context
   */
  private generateRealisticSummary(sessionId: string): NewSummary {
    const summaryTemplates = this.getSummaryTemplates(this.scenario.domain.typicalWorkflows);
    const template = summaryTemplates[Math.floor(Math.random() * summaryTemplates.length)];
    
    return {
      session_id: sessionId,
      generated_at: Date.now(),
      model: this.getRandomAIModel(),
      text: template.text,
      tldr: template.tldr,
      bullet_json: JSON.stringify(template.bullets),
      action_json: JSON.stringify(template.actions),
      tokens_used: Math.floor(Math.random() * 800) + 200,
      updated_at: Date.now(),
      sync_state: 'clean'
    };
  }

  /**
   * Get summary templates based on workflow
   */
  private getSummaryTemplates(workflows: string[]): any[] {
    return [
      {
        text: 'The team discussed quarterly objectives and reviewed progress against key milestones. Several strategic initiatives were evaluated, with consensus reached on priority areas for the upcoming period.',
        tldr: 'Quarterly planning session: priorities set, milestones reviewed, strategic direction confirmed.',
        bullets: [
          'Reviewed Q3 performance metrics and KPIs',
          'Identified key challenges and opportunities',
          'Established priorities for Q4 initiatives',
          'Allocated resources and assigned ownership'
        ],
        actions: [
          'Schedule follow-up meetings with individual teams',
          'Create detailed project plans for priority initiatives',
          'Update stakeholder communication materials',
          'Set up tracking mechanisms for new KPIs'
        ]
      },
      {
        text: 'Comprehensive project review covering technical requirements, timeline constraints, and resource allocation. The team identified several optimization opportunities and potential risk mitigation strategies.',
        tldr: 'Project review: technical scope defined, risks identified, timeline optimized.',
        bullets: [
          'Analyzed technical requirements and dependencies',
          'Assessed current resource allocation and capacity',
          'Identified potential risks and mitigation strategies',
          'Optimized project timeline and deliverable schedule'
        ],
        actions: [
          'Update project documentation with new requirements',
          'Coordinate with external vendors on dependencies',
          'Implement risk monitoring and reporting process',
          'Communicate timeline changes to stakeholders'
        ]
      }
    ];
  }

  /**
   * Generate collaboration sessions for team scenarios
   */
  private async generateCollaborationSessions(): Promise<void> {
    if (!this.scenario.includeCollaboration) return;
    
    const teams = this.generatedData.teams.filter(t => t.status === 'active');
    
    teams.forEach(team => {
      const teamMembers = this.generatedData.teamMembers.filter(tm => tm.team_id === team.id);
      const collaborationCount = Math.floor(Math.random() * 5) + 1; // 1-5 collaboration sessions per team
      
      for (let i = 0; i < collaborationCount; i++) {
        const session = this.generateCollaborationSession(team.id, teamMembers);
        this.generatedData.collaborationSessions.push(session);
      }
    });
  }

  /**
   * Generate realistic collaboration session
   */
  private generateCollaborationSession(teamId: string, teamMembers: NewTeamMember[]): NewCollaborationSession {
    const participantCount = Math.min(teamMembers.length, Math.floor(Math.random() * 5) + 2); // 2-5 participants
    const participants = teamMembers
      .sort(() => Math.random() - 0.5)
      .slice(0, participantCount)
      .map(tm => tm.user_id);
    
    const creator = participants[0];
    const sessionId = this.generatedData.sessions[Math.floor(Math.random() * this.generatedData.sessions.length)]?.id || randomUUID();
    
    const startedAt = Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000);
    const duration = Math.floor(Math.random() * 2 * 60 * 60 * 1000) + 30 * 60 * 1000; // 30min - 2.5 hours
    const endedAt = Math.random() > 0.3 ? startedAt + duration : null; // 70% completed
    
    return {
      id: randomUUID(),
      team_id: teamId,
      session_id: sessionId,
      creator_id: creator,
      participants: JSON.stringify(participants),
      session_type: 'ask',
      settings: JSON.stringify({
        real_time_sync: true,
        auto_save: true,
        permissions: { edit: participants, view: participants }
      }),
      status: endedAt ? 'completed' : 'active',
      started_at: startedAt,
      ended_at: endedAt,
      last_activity_at: endedAt || Date.now() - Math.floor(Math.random() * 60 * 60 * 1000),
      sync_state: 'clean'
    };
  }

  /**
   * Generate activity logs for audit trail
   */
  private async generateActivityLogs(): Promise<void> {
    const actionTypes = [
      'session_created', 'session_shared', 'session_deleted',
      'user_invited', 'user_joined', 'user_removed',
      'team_settings_updated', 'integration_added', 'integration_removed',
      'collaboration_started', 'collaboration_ended',
      'message_sent', 'summary_generated', 'transcript_created'
    ];
    
    const logCount = Math.floor(this.generatedData.sessions.length * 2.5); // ~2.5 logs per session
    
    for (let i = 0; i < logCount; i++) {
      const user = this.generatedData.users[Math.floor(Math.random() * this.generatedData.users.length)];
      const team = this.generatedData.teams.find(t => t.id === user.team_id);
      
      if (team) {
        const log = this.generateActivityLog(team.id, user.uid, actionTypes);
        this.generatedData.activityLogs.push(log);
      }
    }
  }

  /**
   * Generate realistic activity log entry
   */
  private generateActivityLog(teamId: string, userId: string, actionTypes: string[]): NewTeamActivityLog {
    const action = actionTypes[Math.floor(Math.random() * actionTypes.length)];
    const resourceTypes = ['session', 'user', 'team', 'integration', 'collaboration'];
    const resourceType = resourceTypes[Math.floor(Math.random() * resourceTypes.length)];
    
    return {
      id: randomUUID(),
      team_id: teamId,
      user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: randomUUID(),
      metadata: JSON.stringify({
        timestamp: Date.now(),
        user_agent: 'MindStream Glass v1.0.0',
        source: 'desktop_app',
        session_duration: Math.floor(Math.random() * 3600000) // Up to 1 hour
      }),
      ip_address: this.generateRandomIP(),
      user_agent: 'MindStream Glass/1.0.0 (Desktop Application)',
      created_at: Date.now() - Math.floor(Math.random() * this.scenario.timeSpanDays * 24 * 60 * 60 * 1000),
      session_id: this.generatedData.sessions[Math.floor(Math.random() * this.generatedData.sessions.length)]?.id || null
    };
  }

  /**
   * Generate random IP address for logs
   */
  private generateRandomIP(): string {
    return [
      Math.floor(Math.random() * 255) + 1,
      Math.floor(Math.random() * 256),
      Math.floor(Math.random() * 256),
      Math.floor(Math.random() * 256)
    ].join('.');
  }

  /**
   * Generate integrations based on domain
   */
  private async generateIntegrations(): Promise<void> {
    const { integrations } = this.scenario.domain;
    
    this.generatedData.teams.forEach(team => {
      const integrationCount = Math.floor(Math.random() * integrations.length) + 1;
      const selectedIntegrations = integrations.slice(0, integrationCount);
      
      selectedIntegrations.forEach(provider => {
        const integration = this.generateIntegration(team.id, team.owner_id, provider);
        this.generatedData.integrations.push(integration);
      });
    });
  }

  /**
   * Generate realistic integration
   */
  private generateIntegration(teamId: string, createdBy: string, provider: string): NewIntegration {
    const authTypes = ['oauth', 'api_key', 'webhook'];
    const authType = authTypes[Math.floor(Math.random() * authTypes.length)];
    
    return {
      id: randomUUID(),
      team_id: teamId,
      provider,
      name: `${provider.charAt(0).toUpperCase() + provider.slice(1)} Integration`,
      description: `Integration with ${provider} for enhanced collaboration`,
      config: JSON.stringify({
        sync_frequency: 3600,
        auto_sync: true,
        data_types: ['messages', 'sessions', 'summaries']
      }),
      auth_type: authType,
      auth_data: 'encrypted_credentials_placeholder',
      webhook_url: authType === 'webhook' ? `https://mindstream.app/webhooks/${randomUUID()}` : null,
      webhook_secret: authType === 'webhook' ? randomUUID() : null,
      status: Math.random() > 0.1 ? 'active' : 'error', // 90% active
      last_sync_at: Date.now() - Math.floor(Math.random() * 24 * 60 * 60 * 1000),
      next_sync_at: Date.now() + Math.floor(Math.random() * 24 * 60 * 60 * 1000),
      sync_frequency: 3600,
      rate_limit_per_minute: 60,
      retry_count: 0,
      last_error: null,
      created_by: createdBy,
      created_at: Date.now() - Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000),
      updated_at: Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000)
    };
  }

  /**
   * Generate AI providers for teams
   */
  private async generateAIProviders(): Promise<void> {
    this.generatedData.teams.forEach(team => {
      const providerCount = Math.floor(Math.random() * 3) + 1; // 1-3 providers per team
      
      for (let i = 0; i < providerCount; i++) {
        const provider = this.generateAIProvider(team.id, team.owner_id);
        this.generatedData.aiProviders.push(provider);
      }
    });
  }

  /**
   * Generate realistic AI provider
   */
  private generateAIProvider(teamId: string, createdBy: string): NewAIProvider {
    const providers = ['openai', 'anthropic', 'google', 'custom-llm'];
    const providerType = providers[Math.floor(Math.random() * providers.length)];
    
    return {
      id: randomUUID(),
      team_id: teamId,
      created_by: createdBy,
      name: `${providerType.charAt(0).toUpperCase() + providerType.slice(1)} Provider`,
      provider_type: providerType,
      base_url: providerType === 'custom-llm' ? 'https://api.custom-llm.com/v1' : null,
      api_key_encrypted: 'encrypted_api_key_placeholder',
      model_config: JSON.stringify({
        default_model: this.getRandomAIModel(),
        temperature: 0.7,
        max_tokens: 1000,
        top_p: 0.9
      }),
      is_active: Math.random() > 0.2 ? 1 : 0, // 80% active
      is_shared: Math.random() > 0.6 ? 1 : 0, // 40% shared
      last_health_check: Date.now() - Math.floor(Math.random() * 60 * 60 * 1000),
      health_status: Math.random() > 0.1 ? 'healthy' : 'degraded',
      health_details: JSON.stringify({
        response_time: Math.floor(Math.random() * 1000) + 100,
        uptime: Math.random() * 100,
        error_rate: Math.random() * 0.05
      }),
      usage_stats: JSON.stringify({
        total_requests: Math.floor(Math.random() * 10000),
        total_tokens: Math.floor(Math.random() * 1000000),
        avg_response_time: Math.floor(Math.random() * 500) + 200
      }),
      created_at: Date.now() - Math.floor(Math.random() * 30 * 24 * 60 * 60 * 1000),
      updated_at: Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000)
    };
  }

  /**
   * Generate feature flags for teams
   */
  private async generateFeatureFlags(): Promise<void> {
    const features = [
      'realtime_collaboration',
      'ai_suggestions',
      'advanced_analytics',
      'custom_integrations',
      'voice_commands',
      'auto_summarization',
      'smart_transcription',
      'team_insights'
    ];
    
    this.generatedData.teams.forEach(team => {
      const flagCount = Math.floor(Math.random() * features.length) + 2; // 2-8 flags per team
      const selectedFeatures = features.slice(0, flagCount);
      
      selectedFeatures.forEach(feature => {
        const flag = this.generateFeatureFlag(team.id, team.owner_id, feature);
        this.generatedData.featureFlags.push(flag);
      });
    });
  }

  /**
   * Generate realistic feature flag
   */
  private generateFeatureFlag(teamId: string, createdBy: string, featureKey: string): NewTeamFeatureFlag {
    return {
      id: randomUUID(),
      team_id: teamId,
      feature_key: featureKey,
      enabled: Math.random() > 0.3 ? 1 : 0, // 70% enabled
      config: JSON.stringify({
        rollout_strategy: 'percentage',
        dependencies: [],
        experimental: Math.random() > 0.7
      }),
      rollout_percentage: Math.floor(Math.random() * 101), // 0-100%
      target_users: Math.random() > 0.8 ? JSON.stringify([]) : null, // 20% have specific targets
      created_at: Date.now() - Math.floor(Math.random() * 60 * 24 * 60 * 60 * 1000),
      updated_at: Date.now() - Math.floor(Math.random() * 7 * 24 * 60 * 60 * 1000),
      created_by: createdBy
    };
  }

  /**
   * Hash scenario name for consistent seeding
   */
  private hashScenarioName(name: string): number {
    let hash = 0;
    for (let i = 0; i < name.length; i++) {
      const char = name.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash; // Convert to 32-bit integer
    }
    return Math.abs(hash);
  }

  /**
   * Get generated data
   */
  getData(): typeof this.generatedData {
    return this.generatedData;
  }

  /**
   * Get scenario metadata
   */
  getScenarioMetadata(): TestScenario {
    return this.scenario;
  }
}

export { BusinessDomains, RealisticScenarioGenerator, ProductionDataSeeder };