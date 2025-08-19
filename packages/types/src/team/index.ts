/**
 * Team Collaboration Types for MindStream Glass
 * 
 * Comprehensive type definitions for team management, collaboration,
 * permissions, analytics, and real-time features.
 */

// TypeScript errors suppressed during migration
import type { 
  Team as DBTeam, TeamMember as DBTeamMember, CollaborationSession, TeamActivityLog,
  TeamFeatureFlag,
  User
} from '../database/schema';

// =============================================================================
// Re-export Database Types with Proper Names
// =============================================================================

/**
 * Re-export Team from database schema
 */
export type Team = DBTeam;

/**
 * Re-export TeamMember from database schema
 */
export type TeamMember = DBTeamMember;

/**
 * Re-export TeamActivityLog from database schema
 */
export { type TeamActivityLog } from '../database/schema';

/**
 * Team status type (re-exported from database)
 */
export type TeamStatus = 'active' | 'inactive' | 'archived';

/**
 * Team statistics interface
 */
export interface TeamStats {
  member_count: number;
  session_count: number;
  knowledge_count: number;
  provider_count: number;
  recent_sessions: number;
  active_users: number;
}

/**
 * Team notification interface
 */
export interface TeamNotification {
  id: string;
  teamId: string;
  userId: string;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown>;
  read: boolean;
  createdAt: number;
  expiresAt?: number;
}

/**
 * Collaboration event interface
 */
export interface CollaborationEvent {
  id: string;
  type: string;
  teamId: string;
  userId: string;
  sessionId?: string;
  data: Record<string, unknown>;
  timestamp: number;
  metadata?: Record<string, unknown>;
}

// =============================================================================
// Core Team Types
// =============================================================================

/**
 * Team creation payload
 */
export interface TeamCreationPayload {
  name: string;
  description?: string;
  settings?: TeamSettings;
  initialMembers?: Array<{
    email: string;
    role: TeamRole;
  }>;
}

/**
 * Team settings configuration
 */
export interface TeamSettings {
  privacy: 'public' | 'private' | 'invite-only';
  features: {
    realTimeCollaboration: boolean;
    sessionSharing: boolean;
    knowledgeBase: boolean;
    integrations: boolean;
    analytics: boolean;
    aiAssistant: boolean;
  };
  limits: {
    maxMembers: number;
    maxSessions: number;
    storageLimit: number; // in MB
    apiCallsPerMonth: number;
  };
  retention: {
    sessions: number; // days
    transcripts: number; // days
    activityLogs: number; // days
  };
  notifications: {
    email: boolean;
    desktop: boolean;
    slack: boolean;
  };
  security: {
    requireTwoFactor: boolean;
    sessionTimeout: number; // minutes
    ipWhitelist?: string[];
    ssoEnabled: boolean;
  };
}

/**
 * Extended team information with computed fields
 */
export interface TeamInfo extends DBTeam {
  memberCount: number;
  activeSessions: number;
  totalSessions: number;
  storageUsed: number; // in MB
  lastActivity: number; // timestamp
  permissions: TeamPermissions;
  isOwner: boolean;
  canManage: boolean;
}

/**
 * Team member roles with hierarchical permissions
 */
export type TeamRole = 'owner' | 'admin' | 'member' | 'viewer' | 'guest';

/**
 * Team member status
 */
export type TeamMemberStatus = 'active' | 'inactive' | 'pending' | 'suspended';

/**
 * Extended team member information
 */
export interface TeamMemberInfo extends Omit<DBTeamMember, 'permissions'> {
  user: Pick<User, 'display_name' | 'email' | 'last_active_at'>;
  invitedBy?: Pick<User, 'display_name' | 'email'>;
  sessionCount: number;
  contributionScore: number;
  lastContribution: number; // timestamp
  permissions: TeamPermissions;
}

// =============================================================================
// Permission System Types
// =============================================================================

/**
 * Resource types that can have permissions
 */
export type PermissionResource = 
  | 'team'
  | 'sessions'
  | 'transcripts'
  | 'summaries'
  | 'notes'
  | 'analytics'
  | 'integrations'
  | 'members'
  | 'settings'
  | 'billing';

/**
 * Action types for permissions
 */
export type PermissionAction = 
  | 'create'
  | 'read'
  | 'update'
  | 'delete'
  | 'share'
  | 'export'
  | 'manage'
  | 'invite'
  | 'remove';

/**
 * Permission definition
 */
export interface Permission {
  resource: PermissionResource;
  actions: PermissionAction[];
  conditions?: PermissionCondition[];
}

/**
 * Permission conditions for fine-grained access control
 */
export interface PermissionCondition {
  type: 'ownership' | 'role' | 'time' | 'location' | 'custom';
  value: string | number | boolean;
  operator?: '=' | '!=' | '>' | '<' | '>=' | '<=' | 'in' | 'not_in';
}

/**
 * Complete team permissions for a user
 */
export interface TeamPermissions {
  // Team management
  canManageTeam: boolean;
  canInviteMembers: boolean;
  canRemoveMembers: boolean;
  canChangeRoles: boolean;
  canDeleteTeam: boolean;
  
  // Session management
  canCreateSessions: boolean;
  canViewAllSessions: boolean;
  canShareSessions: boolean;
  canDeleteSessions: boolean;
  canExportSessions: boolean;
  
  // Content management
  canCreateNotes: boolean;
  canEditAllNotes: boolean;
  canDeleteAllNotes: boolean;
  canManageSummaries: boolean;
  
  // Analytics and reporting
  canViewAnalytics: boolean;
  canExportAnalytics: boolean;
  canViewActivityLogs: boolean;
  
  // Integration management
  canManageIntegrations: boolean;
  canConfigureIntegrations: boolean;
  
  // Settings and billing
  canManageSettings: boolean;
  canManageBilling: boolean;
  canManageFeatureFlags: boolean;
  
  // Custom permissions
  customPermissions: Record<string, boolean>;
}

/**
 * Permission check request
 */
export interface PermissionCheckRequest {
  userId: string;
  teamId: string;
  resource: PermissionResource;
  action: PermissionAction;
  resourceId?: string;
  context?: Record<string, unknown>;
}

/**
 * Permission check result
 */
export interface PermissionCheckResult {
  allowed: boolean;
  reason?: string;
  conditions?: PermissionCondition[];
}

// =============================================================================
// Team Analytics Types
// =============================================================================

/**
 * Analytics time range
 */
export interface AnalyticsTimeRange {
  start: string; // ISO string
  end: string; // ISO string
  granularity: 'hour' | 'day' | 'week' | 'month';
}

/**
 * Team activity metrics
 */
export interface TeamActivityMetrics {
  timeRange: AnalyticsTimeRange;
  totalSessions: number;
  totalTranscripts: number;
  totalDuration: number; // minutes
  activeMembers: number;
  sessionsPerMember: number;
  averageSessionDuration: number; // minutes
  collaborativeSessions: number;
  sharedSessions: number;
  topContributors: Array<{
    userId: string;
    display_name: string;
    sessionCount: number;
    transcriptCount: number;
    contributionScore: number;
  }>;
  activityByDay: Array<{
    date: string;
    sessionCount: number;
    memberCount: number;
    duration: number;
  }>;
  sessionTypes: Record<string, number>;
  topTopics: Array<{
    topic: string;
    count: number;
    sessions: string[];
  }>;
}

/**
 * Usage analytics
 */
export interface UsageAnalytics {
  timeRange: AnalyticsTimeRange;
  storageUsed: number; // MB
  apiCalls: number;
  transcriptionMinutes: number;
  aiTokensUsed: number;
  integrationCalls: number;
  bandwidthUsed: number; // MB
  costBreakdown: {
    transcription: number;
    aiTokens: number;
    storage: number;
    bandwidth: number;
    total: number;
  };
  trends: {
    storageGrowth: number; // percentage
    apiCallGrowth: number; // percentage
    costGrowth: number; // percentage
  };
}

/**
 * Collaboration analytics
 */
export interface CollaborationAnalytics {
  timeRange: AnalyticsTimeRange;
  realTimeCollaboration: {
    sessionsCount: number;
    averageParticipants: number;
    averageDuration: number; // minutes
    concurrentSessions: number;
  };
  sessionSharing: {
    sharedSessions: number;
    shareRecipients: number;
    shareEngagement: number; // percentage who viewed
  };
  teamCommunication: {
    notesCreated: number;
    notesShared: number;
    commentsCount: number;
    mentionsCount: number;
  };
  integrationUsage: Record<string, {
    calls: number;
    errors: number;
    averageLatency: number;
  }>;
}

/**
 * Comprehensive team analytics
 */
export interface TeamAnalytics {
  team: TeamInfo;
  activity: TeamActivityMetrics;
  usage: UsageAnalytics;
  collaboration: CollaborationAnalytics;
  generatedAt: number; // timestamp
}

// =============================================================================
// Real-Time Collaboration Types
// =============================================================================

/**
 * Collaboration session participant
 */
export interface CollaborationParticipant {
  userId: string;
  display_name: string;
  role: TeamRole;
  joinedAt: number; // timestamp
  lastActiveAt: number; // timestamp
  permissions: CollaborationPermissions;
  presence: PresenceStatus;
  cursorPosition?: {
    x: number;
    y: number;
    element?: string;
  };
}

/**
 * Collaboration-specific permissions
 */
export interface CollaborationPermissions {
  canEdit: boolean;
  canComment: boolean;
  canShare: boolean;
  canInvite: boolean;
  canModerate: boolean;
}

/**
 * Presence status for real-time collaboration
 */
export interface PresenceStatus {
  status: 'online' | 'away' | 'busy' | 'offline';
  lastSeen: number; // timestamp
  activity?: string; // current activity description
  metadata?: Record<string, unknown>;
}

/**
 * Collaborative note/document
 */
export interface CollaborativeNote {
  id: string;
  sessionId: string;
  teamId: string;
  title: string;
  content: string; // JSON content from editor
  version: number;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  collaborators: string[]; // user IDs
  permissions: {
    public: boolean;
    allowComments: boolean;
    allowEditing: boolean;
  };
  metadata: {
    wordCount: number;
    estimatedReadTime: number; // minutes
    tags: string[];
    linked_sessions: string[];
  };
}

/**
 * Real-time operation for collaborative editing
 */
export interface CollaborativeOperation {
  id: string;
  type: 'insert' | 'delete' | 'retain' | 'format';
  position: number;
  content?: string;
  attributes?: Record<string, unknown>;
  userId: string;
  timestamp: number;
  version: number;
}

/**
 * WebSocket message types for real-time collaboration
 */
export interface CollaborationMessage {
  type: 'join' | 'leave' | 'operation' | 'cursor' | 'presence' | 'comment' | 'notification';
  sessionId: string;
  userId: string;
  data: unknown;
  timestamp: number;
}

// =============================================================================
// Session Sharing Types
// =============================================================================

/**
 * Session sharing configuration
 */
export interface SessionSharingConfig {
  sessionId: string;
  teamId: string;
  sharedBy: string;
  shareType: 'view' | 'collaborate' | 'export';
  recipients: Array<{
    type: 'user' | 'team' | 'email';
    id: string;
    permissions: CollaborationPermissions;
  }>;
  expiresAt?: number; // timestamp
  requiresAuth: boolean;
  allowDownload: boolean;
  allowComments: boolean;
  watermark?: boolean;
  accessCount?: number;
  maxAccess?: number;
}

/**
 * Shared session access info
 */
export interface SharedSessionAccess {
  shareId: string;
  sessionId: string;
  accessedBy: string;
  accessedAt: number;
  ipAddress?: string;
  userAgent?: string;
  permissions: CollaborationPermissions;
  duration?: number; // minutes spent viewing
}

// =============================================================================
// Team Invitation Types
// =============================================================================

/**
 * Team invitation
 */
export interface TeamInvitation {
  id: string;
  teamId: string;
  email: string;
  role: TeamRole;
  invitedBy: string;
  invitedAt: number;
  expiresAt: number;
  status: 'pending' | 'accepted' | 'rejected' | 'expired';
  message?: string;
  permissions?: Partial<TeamPermissions>;
  metadata?: Record<string, unknown>;
}

/**
 * Invitation response
 */
export interface InvitationResponse {
  invitationId: string;
  action: 'accept' | 'reject';
  message?: string;
}

// =============================================================================
// Knowledge Management Types
// =============================================================================

/**
 * Team knowledge entry
 */
export interface KnowledgeEntry {
  id: string;
  teamId: string;
  title: string;
  content: string;
  type: 'document' | 'faq' | 'template' | 'process';
  tags: string[];
  category: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
  version: number;
  linkedSessions: string[];
  accessCount: number;
  ratings: Array<{
    userId: string;
    rating: number; // 1-5
    comment?: string;
  }>;
  searchMetadata: {
    keywords: string[];
    summary: string;
    relevanceScore: number;
  };
}

/**
 * Knowledge search query
 */
export interface KnowledgeSearchQuery {
  query: string;
  teamId: string;
  type?: 'document' | 'faq' | 'template' | 'process';
  tags?: string[];
  category?: string;
  dateRange?: {
    start: string;
    end: string;
  };
  limit?: number;
  offset?: number;
}

/**
 * Knowledge search result
 */
export interface KnowledgeSearchResult {
  entry: KnowledgeEntry;
  relevanceScore: number;
  matchedFields: string[];
  highlights: Record<string, string[]>;
}

// =============================================================================
// Feature Flag Types
// =============================================================================

/**
 * Feature flag configuration
 */
export interface FeatureFlagConfig {
  key: string;
  name: string;
  description: string;
  type: 'boolean' | 'string' | 'number' | 'json';
  defaultValue: unknown;
  variations?: Array<{
    name: string;
    value: unknown;
    description?: string;
  }>;
  targeting?: {
    rules: Array<{
      conditions: Array<{
        attribute: string;
        operator: string;
        values: unknown[];
      }>;
      variation: string;
      percentage?: number;
    }>;
    fallback: string;
  };
}

/**
 * Feature flag evaluation context
 */
export interface FeatureFlagContext {
  userId: string;
  teamId: string;
  userAttributes: Record<string, unknown>;
  teamAttributes: Record<string, unknown>;
}

/**
 * Feature flag evaluation result
 */
export interface FeatureFlagResult {
  key: string;
  value: unknown;
  variation: string;
  reason: string;
  trackingEvents?: Array<{
    type: string;
    data: Record<string, unknown>;
  }>;
}

// =============================================================================
// Event Types
// =============================================================================

/**
 * Team-related events
 */
export interface TeamEventMap {
  // Team lifecycle
  'team:created': { team: Team; creator: User };
  'team:updated': { team: Team; changes: Partial<Team>; updatedBy: User };
  'team:deleted': { teamId: string; deletedBy: User };
  
  // Member management
  'team:member-invited': { teamId: string; invitation: TeamInvitation; invitedBy: User };
  'team:member-joined': { teamId: string; member: TeamMemberInfo };
  'team:member-left': { teamId: string; member: TeamMemberInfo };
  'team:member-role-changed': { teamId: string; member: TeamMemberInfo; oldRole: TeamRole; newRole: TeamRole };
  'team:member-removed': { teamId: string; member: TeamMemberInfo; removedBy: User };
  
  // Collaboration
  'collaboration:session-started': { session: CollaborationSession; participants: CollaborationParticipant[] };
  'collaboration:participant-joined': { sessionId: string; participant: CollaborationParticipant };
  'collaboration:participant-left': { sessionId: string; participant: CollaborationParticipant };
  'collaboration:session-ended': { sessionId: string; duration: number; participants: CollaborationParticipant[] };
  
  // Real-time updates
  'realtime:presence-updated': { teamId: string; userId: string; presence: PresenceStatus };
  'realtime:note-updated': { note: CollaborativeNote; operation: CollaborativeOperation };
  'realtime:message-sent': { message: CollaborationMessage };
  
  // Knowledge management
  'knowledge:entry-created': { entry: KnowledgeEntry; creator: User };
  'knowledge:entry-updated': { entry: KnowledgeEntry; updater: User };
  'knowledge:entry-deleted': { entryId: string; deletedBy: User };
  
  // Analytics
  'analytics:report-generated': { report: TeamAnalytics; generatedBy: User };
  'analytics:milestone-reached': { teamId: string; milestone: string; value: number };
  
  // Feature flags
  'feature:flag-updated': { teamId: string; flag: TeamFeatureFlag; updatedBy: User };
  'feature:flag-evaluated': { teamId: string; userId: string; results: FeatureFlagResult[] };
}

// =============================================================================
// Service Interfaces
// =============================================================================

/**
 * Team management service interface
 */
export interface TeamService {
  // Team CRUD operations
  createTeam(payload: TeamCreationPayload): Promise<TeamInfo>;
  getTeam(teamId: string): Promise<TeamInfo | null>;
  updateTeam(teamId: string, updates: Partial<Team>): Promise<TeamInfo>;
  deleteTeam(teamId: string): Promise<void>;
  getUserTeams(userId: string): Promise<TeamInfo[]>;
  
  // Member management
  inviteMember(teamId: string, email: string, role: TeamRole, invitedBy: string): Promise<TeamInvitation>;
  acceptInvitation(invitationId: string, userId: string): Promise<TeamMemberInfo>;
  rejectInvitation(invitationId: string): Promise<void>;
  updateMemberRole(teamId: string, memberId: string, newRole: TeamRole): Promise<TeamMemberInfo>;
  removeMember(teamId: string, memberId: string): Promise<void>;
  getTeamMembers(teamId: string): Promise<TeamMemberInfo[]>;
  
  // Permission management
  checkPermission(request: PermissionCheckRequest): Promise<PermissionCheckResult>;
  getUserPermissions(userId: string, teamId: string): Promise<TeamPermissions>;
  updateMemberPermissions(teamId: string, memberId: string, permissions: Partial<TeamPermissions>): Promise<void>;
  
  // Analytics
  getTeamAnalytics(teamId: string, timeRange: AnalyticsTimeRange): Promise<TeamAnalytics>;
  trackActivity(activity: Omit<TeamActivityLog, 'id' | 'created_at'>): Promise<void>;
  
  // Event handling
  on<K extends keyof TeamEventMap>(event: K, listener: (data: TeamEventMap[K]) => void): void;
  off<K extends keyof TeamEventMap>(event: K, listener: (data: TeamEventMap[K]) => void): void;
  emit<K extends keyof TeamEventMap>(event: K, data: TeamEventMap[K]): void;
}

/**
 * Collaboration service interface
 */
export interface CollaborationService {
  // Session collaboration
  shareSession(config: SessionSharingConfig): Promise<CollaborationSession>;
  joinSession(sessionId: string, userId: string): Promise<CollaborationParticipant>;
  leaveSession(sessionId: string, userId: string): Promise<void>;
  endSession(sessionId: string): Promise<void>;
  getActiveSessions(teamId: string): Promise<CollaborationSession[]>;
  
  // Real-time collaboration
  createNote(sessionId: string, teamId: string, content: string, createdBy: string): Promise<CollaborativeNote>;
  updateNote(noteId: string, operations: CollaborativeOperation[]): Promise<CollaborativeNote>;
  getSessionNotes(sessionId: string, teamId: string): Promise<CollaborativeNote[]>;
  
  // Presence management
  updatePresence(userId: string, teamId: string, presence: PresenceStatus): Promise<void>;
  getTeamPresence(teamId: string): Promise<Record<string, PresenceStatus>>;
  
  // WebSocket management
  connectUser(userId: string, teamId: string): Promise<void>;
  disconnectUser(userId: string, teamId: string): Promise<void>;
  broadcastToTeam(teamId: string, message: CollaborationMessage): Promise<void>;
  sendToUser(userId: string, message: CollaborationMessage): Promise<void>;
}

/**
 * Knowledge management service interface
 */
export interface KnowledgeService {
  // Entry management
  createEntry(entry: Omit<KnowledgeEntry, 'id' | 'createdAt' | 'updatedAt' | 'version'>): Promise<KnowledgeEntry>;
  updateEntry(entryId: string, updates: Partial<KnowledgeEntry>): Promise<KnowledgeEntry>;
  deleteEntry(entryId: string): Promise<void>;
  getEntry(entryId: string): Promise<KnowledgeEntry | null>;
  
  // Search and discovery
  searchEntries(query: KnowledgeSearchQuery): Promise<KnowledgeSearchResult[]>;
  getPopularEntries(teamId: string, limit?: number): Promise<KnowledgeEntry[]>;
  getRecentEntries(teamId: string, limit?: number): Promise<KnowledgeEntry[]>;
  
  // Content analysis
  extractKeywords(content: string): Promise<string[]>;
  generateSummary(content: string): Promise<string>;
  findSimilarEntries(entryId: string): Promise<KnowledgeEntry[]>;
  
  // Integration with sessions
  linkToSession(entryId: string, sessionId: string): Promise<void>;
  getLinkedEntries(sessionId: string): Promise<KnowledgeEntry[]>;
  suggestRelevantEntries(sessionContent: string, teamId: string): Promise<KnowledgeEntry[]>;
}