/**
 * MindStream Glass Web Dashboard - Type Definitions
 * 
 * Additional types specific to the web dashboard that extend the shared types.
 */

import type {
  User,
  Team,
  Session,
  // Removed unused import: TeamMember
  TeamAnalytics,
  PaginatedResponse,
  APIResponse,
} from '@mindstream/types';

// =============================================================================
// Dashboard-specific Types
// =============================================================================

/**
 * Dashboard user with additional web-specific properties
 */
export interface DashboardUser extends User {
  lastLoginAt?: number;
  loginCount?: number;
  preferredTheme?: 'light' | 'dark' | 'system';
  dashboardSettings?: {
    defaultView: 'overview' | 'sessions' | 'teams' | 'analytics';
    sidebarCollapsed: boolean;
    notifications: {
      email: boolean;
      browser: boolean;
      desktop: boolean;
    };
  };
}

/**
 * Dashboard session with additional metadata
 */
export interface DashboardSession extends Session {
  participantCount?: number;
  isShared?: boolean;
  shareCount?: number;
  lastViewedAt?: number;
  tags?: string[];
  transcript?: {
    wordCount: number;
    duration: number;
    confidence: number;
  };
  summary?: {
    available: boolean;
    wordCount: number;
    keyPoints: string[];
  };
}

/**
 * Team dashboard statistics
 */
export interface TeamDashboardStats {
  team: Team;
  stats: {
    totalMembers: number;
    activeMembersToday: number;
    totalSessions: number;
    sessionsThisWeek: number;
    totalTranscriptionTime: number; // in minutes
    averageSessionDuration: number; // in minutes
    collaborationScore: number; // 0-100
    storageUsed: number; // in MB
    storageLimit: number; // in MB
  };
  recentActivity: Array<{
    type: 'session_created' | 'member_joined' | 'session_shared' | 'note_created';
    user: Pick<User, 'uid' | 'display_name' | 'email'>;
    timestamp: number;
    metadata?: Record<string, unknown>;
  }>;
  topContributors: Array<{
    user: Pick<User, 'uid' | 'display_name' | 'email'>;
    sessionCount: number;
    transcriptionTime: number;
    contributionScore: number;
  }>;
}

/**
 * Dashboard navigation item
 */
export interface NavigationItem {
  id: string;
  label: string;
  href: string;
  icon?: string;
  badge?: {
    text: string;
    variant: 'default' | 'primary' | 'warning' | 'danger';
  };
  children?: NavigationItem[];
  requiresAuth?: boolean;
  requiredRole?: string;
}

/**
 * Dashboard page metadata
 */
export interface PageMetadata {
  title: string;
  description: string;
  breadcrumbs?: Array<{
    label: string;
    href?: string;
  }>;
  actions?: Array<{
    label: string;
    href?: string;
    onClick?: () => void;
    variant: 'primary' | 'secondary' | 'danger';
    icon?: string;
  }>;
}

/**
 * Dashboard widget configuration
 */
export interface DashboardWidget {
  id: string;
  type: 'metric' | 'chart' | 'table' | 'list' | 'activity';
  title: string;
  size: 'small' | 'medium' | 'large' | 'full';
  position: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  config: Record<string, unknown>;
  data?: unknown;
  loading?: boolean;
  error?: string;
}

/**
 * Dashboard layout
 */
export interface DashboardLayout {
  id: string;
  name: string;
  description?: string;
  isDefault: boolean;
  widgets: DashboardWidget[];
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

// =============================================================================
// API Response Types
// =============================================================================

/**
 * Dashboard data response
 */
export interface DashboardDataResponse extends APIResponse {
  data: {
    user: DashboardUser;
    teams: Team[];
    recentSessions: DashboardSession[];
    notifications: Array<{
      id: string;
      type: string;
      title: string;
      message: string;
      read: boolean;
      createdAt: number;
    }>;
    stats: {
      totalSessions: number;
      totalTeams: number;
      transcriptionTime: number;
      storageUsed: number;
    };
  };
}

/**
 * Team sessions response
 */
export interface TeamSessionsResponse extends PaginatedResponse<DashboardSession> {
  filters: {
    dateRange: {
      start: string;
      end: string;
    };
    sessionType?: string;
    sharedOnly?: boolean;
    tags?: string[];
  };
}

/**
 * Team analytics response
 */
export interface TeamAnalyticsResponse extends APIResponse {
  data: TeamAnalytics & {
    charts: {
      sessionsOverTime: Array<{
        date: string;
        sessions: number;
        duration: number;
      }>;
      memberActivity: Array<{
        user: Pick<User, 'uid' | 'display_name'>;
        sessions: number;
        lastActive: number;
      }>;
      topicTrends: Array<{
        topic: string;
        mentions: number;
        trend: 'up' | 'down' | 'stable';
      }>;
    };
  };
}

// =============================================================================
// Form Types
// =============================================================================

/**
 * Team creation form data
 */
export interface TeamCreationForm {
  name: string;
  description?: string;
  settings: {
    privacy: 'public' | 'private' | 'invite-only';
    features: {
      realTimeCollaboration: boolean;
      sessionSharing: boolean;
      knowledgeBase: boolean;
      integrations: boolean;
    };
  };
  initialMembers?: Array<{
    email: string;
    role: 'admin' | 'member' | 'viewer';
  }>;
}

/**
 * User profile update form data
 */
export interface UserProfileUpdateForm {
  display_name?: string;
  email?: string;
  dashboardSettings?: {
    defaultView?: 'overview' | 'sessions' | 'teams' | 'analytics';
    sidebarCollapsed?: boolean;
    notifications?: {
      email?: boolean;
      browser?: boolean;
      desktop?: boolean;
    };
  };
  preferences?: {
    theme?: 'light' | 'dark' | 'system';
    language?: string;
    timezone?: string;
  };
}

/**
 * Session sharing form data
 */
export interface SessionSharingForm {
  sessionId: string;
  shareType: 'view' | 'collaborate';
  recipients: Array<{
    type: 'user' | 'team' | 'email';
    id: string;
    permissions: {
      canEdit: boolean;
      canComment: boolean;
      canShare: boolean;
    };
  }>;
  settings: {
    expiresAt?: number;
    requiresAuth: boolean;
    allowDownload: boolean;
    allowComments: boolean;
    watermark: boolean;
  };
  message?: string;
}

// =============================================================================
// UI Component Types
// =============================================================================

/**
 * Table column definition
 */
export interface TableColumn<T = any> {
  key: keyof T | string;
  title: string;
  sortable?: boolean;
  filterable?: boolean;
  render?: (value: any, record: T) => React.ReactNode;
  width?: string | number;
  align?: 'left' | 'center' | 'right';
}

/**
 * Filter configuration
 */
export interface FilterConfig {
  type: 'text' | 'select' | 'date' | 'dateRange' | 'number' | 'boolean';
  label: string;
  placeholder?: string;
  options?: Array<{
    label: string;
    value: string | number | boolean;
  }>;
  validation?: {
    required?: boolean;
    min?: number;
    max?: number;
    pattern?: RegExp;
  };
}

/**
 * Chart configuration
 */
export interface ChartConfig {
  type: 'line' | 'bar' | 'pie' | 'area' | 'scatter';
  title?: string;
  xAxis?: {
    label?: string;
    type?: 'category' | 'time' | 'value';
  };
  yAxis?: {
    label?: string;
    type?: 'value' | 'log';
  };
  legend?: {
    show: boolean;
    position: 'top' | 'bottom' | 'left' | 'right';
  };
  colors?: string[];
  height?: number;
}

// =============================================================================
// Utility Types
// =============================================================================

/**
 * Loading state for async operations
 */
export interface LoadingState<T = any> {
  loading: boolean;
  data?: T;
  error?: string;
  lastUpdated?: number;
}

/**
 * Pagination state
 */
export interface PaginationState {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

/**
 * Sort state
 */
export interface SortState {
  field: string;
  direction: 'asc' | 'desc';
}

/**
 * Filter state
 */
export interface FilterState {
  [key: string]: any;
}

/**
 * Search state
 */
export interface SearchState {
  query: string;
  filters: FilterState;
  sort: SortState;
  pagination: PaginationState;
}