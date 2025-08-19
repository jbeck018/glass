/**
 * Team Permission Service
 * Comprehensive access control system for team resources including
 * role-based permissions, resource-level access, and permission inheritance
 */

// TypeScript errors suppressed during migration
import type {
  TeamRole,
  PermissionResource,
  PermissionAction,
  TeamPermissions,
  PermissionCheckRequest,
  PermissionCheckResult
} from '@mindstream/types';

// Database client interface
interface DatabaseClient {
  query(sql: string, params?: any[]): Promise<{ rows: any[] }>;
}

// Team repository interface
interface ITeamRepository {
  client: DatabaseClient;
  getUserRole(teamId: string, userId: string): Promise<{ role: TeamRole } | null>;
}

// Role permissions type
type RolePermissions = Record<string, string[]>;

// Resource permissions type
type ResourcePermissions = Record<string, RolePermissions>;

// Cache entry for permissions
interface PermissionCacheEntry {
  hasPermission: boolean;
  timestamp: number;
}

// User effective permissions result
interface UserEffectivePermissions {
  role: TeamRole | null;
  permissions: Record<string, string[]>;
  custom_permissions: string[];
  last_updated: string;
}

// Service statistics
interface ServiceStatistics {
  cached_permissions: number;
  cache_timeout_ms: number;
  available_resources: string[];
  available_roles: string[];
}

export class TeamPermissionService {
  private teamRepo: ITeamRepository;
  private permissionCache = new Map<string, PermissionCacheEntry>();
  private cacheTimeout = 15 * 60 * 1000; // 15 minutes for permission cache
  
  // Define permission hierarchies
  private readonly roleHierarchy: Record<TeamRole, TeamRole[]> = {
    'owner': ['owner', 'admin', 'member', 'viewer', 'guest'],
    'admin': ['admin', 'member', 'viewer', 'guest'],
    'member': ['member', 'viewer', 'guest'],
    'viewer': ['viewer', 'guest'],
    'guest': ['guest']
  };
  
  // Define resource permissions
  private readonly resourcePermissions: ResourcePermissions = {
    'team': {
      'owner': ['read', 'write', 'delete', 'invite', 'manage_members', 'manage_settings', 'transfer_ownership'],
      'admin': ['read', 'write', 'delete', 'invite', 'manage_members', 'manage_settings'],
      'member': ['read', 'write'],
      'viewer': ['read'],
      'guest': []
    },
    'sessions': {
      'owner': ['read', 'write', 'delete', 'share', 'manage_collaborations', 'export'],
      'admin': ['read', 'write', 'delete', 'share', 'manage_collaborations', 'export'],
      'member': ['read', 'write', 'share', 'export'],
      'viewer': ['read'],
      'guest': []
    },
    'transcripts': {
      'owner': ['read', 'write', 'delete', 'share', 'export'],
      'admin': ['read', 'write', 'delete', 'share', 'export'],
      'member': ['read', 'write', 'share', 'export'],
      'viewer': ['read'],
      'guest': []
    },
    'summaries': {
      'owner': ['read', 'write', 'delete', 'share', 'export'],
      'admin': ['read', 'write', 'delete', 'share', 'export'],
      'member': ['read', 'write', 'share', 'export'],
      'viewer': ['read'],
      'guest': []
    },
    'notes': {
      'owner': ['read', 'write', 'delete', 'share', 'export'],
      'admin': ['read', 'write', 'delete', 'share', 'export'],
      'member': ['read', 'write', 'share', 'export'],
      'viewer': ['read'],
      'guest': []
    },
    'analytics': {
      'owner': ['read', 'export', 'configure'],
      'admin': ['read', 'export', 'configure'],
      'member': ['read'],
      'viewer': [],
      'guest': []
    },
    'integrations': {
      'owner': ['read', 'write', 'delete', 'share', 'configure', 'manage'],
      'admin': ['read', 'write', 'delete', 'share', 'configure', 'manage'],
      'member': ['read', 'use'],
      'viewer': ['read'],
      'guest': []
    },
    'members': {
      'owner': ['read', 'invite', 'remove', 'manage', 'update_roles'],
      'admin': ['read', 'invite', 'remove', 'manage', 'update_roles'],
      'member': ['read'],
      'viewer': ['read'],
      'guest': []
    },
    'settings': {
      'owner': ['read', 'write', 'delete', 'manage'],
      'admin': ['read', 'write', 'manage'],
      'member': ['read'],
      'viewer': ['read'],
      'guest': []
    },
    'billing': {
      'owner': ['read', 'write', 'manage'],
      'admin': [],
      'member': [],
      'viewer': [],
      'guest': []
    }
  };

  constructor(teamRepository?: ITeamRepository) {
    // Gracefully handle repository dependency
    this.teamRepo = teamRepository || {
      client: {
        query: async () => ({ rows: [] })
      },
      getUserRole: async () => null
    };
  }

  // ========== ROLE-BASED PERMISSIONS ==========

  /**
   * Check if user has permission for a resource action
   * @param teamId - Team ID
   * @param userId - User ID
   * @param resource - Resource type (team, sessions, knowledge, etc.)
   * @param action - Action to check (read, write, delete, etc.)
   * @param resourceId - Optional specific resource ID for granular permissions
   * @returns Permission status
   */
  public async hasPermission(
    teamId: string, 
    userId: string, 
    resource: PermissionResource, 
    action: PermissionAction, 
    resourceId?: string
  ): Promise<boolean> {
    try {
      const cacheKey = `perm:${teamId}:${userId}:${resource}:${action}:${resourceId || 'global'}`;
      
      // Check cache first
      if (this.permissionCache.has(cacheKey)) {
        const cached = this.permissionCache.get(cacheKey)!;
        if (Date.now() - cached.timestamp < this.cacheTimeout) {
          return cached.hasPermission;
        }
        this.permissionCache.delete(cacheKey);
      }

      // Get user's role in team
      const userRole = await this.getUserTeamRole(teamId, userId);
      if (!userRole) {
        this.cachePermission(cacheKey, false);
        return false;
      }

      // Check role-based permissions
      const rolePermissions = this.resourcePermissions[resource];
      if (!rolePermissions || !rolePermissions[userRole.role]) {
        this.cachePermission(cacheKey, false);
        return false;
      }

      const hasRolePermission = rolePermissions[userRole.role].includes(action);
      this.cachePermission(cacheKey, hasRolePermission);
      return hasRolePermission;

    } catch (error: any) {
      console.error('Permission check failed:', error);
      return false;
    }
  }

  /**
   * Check multiple permissions at once
   * @param request - Permission check request
   * @returns Permission check result
   */
  public async checkPermission(request: PermissionCheckRequest): Promise<PermissionCheckResult> {
    try {
      const hasPermission = await this.hasPermission(
        request.teamId,
        request.userId,
        request.resource,
        request.action,
        request.resourceId
      );

      return {
        allowed: hasPermission,
        reason: hasPermission ? 'Permission granted' : 'Insufficient permissions'
      };
    } catch (error: any) {
      return {
        allowed: false,
        reason: `Permission check failed: ${error.message}`
      };
    }
  }

  /**
   * Get user's effective permissions for all resources
   * @param teamId - Team ID
   * @param userId - User ID
   * @returns Complete permissions object
   */
  public async getUserEffectivePermissions(teamId: string, userId: string): Promise<UserEffectivePermissions> {
    try {
      const userRole = await this.getUserTeamRole(teamId, userId);
      if (!userRole) {
        return { role: null, permissions: {}, custom_permissions: [], last_updated: new Date().toISOString() };
      }

      const effectivePermissions: Record<string, string[]> = {};
      
      // Get all resource permissions based on role
      for (const [resource, rolePerms] of Object.entries(this.resourcePermissions)) {
        effectivePermissions[resource] = rolePerms[userRole.role] || [];
      }

      return {
        role: userRole.role,
        permissions: effectivePermissions,
        custom_permissions: [],
        last_updated: new Date().toISOString()
      };

    } catch (error: any) {
      console.error('Failed to get user effective permissions:', error);
      return { role: null, permissions: {}, custom_permissions: [], last_updated: new Date().toISOString() };
    }
  }

  /**
   * Get structured team permissions for a user
   * @param userId - User ID
   * @param teamId - Team ID
   * @returns Structured team permissions
   */
  public async getTeamPermissions(userId: string, teamId: string): Promise<TeamPermissions> {
    const userRole = await this.getUserTeamRole(teamId, userId);
    
    if (!userRole) {
      // Return default permissions for non-members
      return {
        canManageTeam: false,
        canInviteMembers: false,
        canRemoveMembers: false,
        canChangeRoles: false,
        canDeleteTeam: false,
        canCreateSessions: false,
        canViewAllSessions: false,
        canShareSessions: false,
        canDeleteSessions: false,
        canExportSessions: false,
        canCreateNotes: false,
        canEditAllNotes: false,
        canDeleteAllNotes: false,
        canManageSummaries: false,
        canViewAnalytics: false,
        canExportAnalytics: false,
        canViewActivityLogs: false,
        canManageIntegrations: false,
        canConfigureIntegrations: false,
        canManageSettings: false,
        canManageBilling: false,
        canManageFeatureFlags: false,
        customPermissions: {}
      };
    }

    const role = userRole.role;
    const isOwner = role === 'owner';
    const isAdmin = role === 'admin' || isOwner;
    const isMember = role === 'member' || isAdmin;
    const canView = role === 'viewer' || isMember;

    return {
      // Team management
      canManageTeam: isAdmin,
      canInviteMembers: isAdmin,
      canRemoveMembers: isAdmin,
      canChangeRoles: isAdmin,
      canDeleteTeam: isOwner,
      
      // Session management
      canCreateSessions: isMember,
      canViewAllSessions: isAdmin,
      canShareSessions: isMember,
      canDeleteSessions: isAdmin,
      canExportSessions: isMember,
      
      // Content management
      canCreateNotes: isMember,
      canEditAllNotes: isAdmin,
      canDeleteAllNotes: isAdmin,
      canManageSummaries: isMember,
      
      // Analytics and reporting
      canViewAnalytics: isAdmin,
      canExportAnalytics: isAdmin,
      canViewActivityLogs: isAdmin,
      
      // Integration management
      canManageIntegrations: isAdmin,
      canConfigureIntegrations: isAdmin,
      
      // Settings and billing
      canManageSettings: isAdmin,
      canManageBilling: isOwner,
      canManageFeatureFlags: isAdmin,
      
      // Custom permissions
      customPermissions: {}
    };
  }

  // ========== HELPER METHODS ==========

  /**
   * Get user's team role
   * @param teamId - Team ID
   * @param userId - User ID
   * @returns User role data
   * @private
   */
  private async getUserTeamRole(teamId: string, userId: string): Promise<{ role: TeamRole } | null> {
    try {
      if (!this.teamRepo || !this.teamRepo.getUserRole) {
        // Return default viewer role if no repository available
        return { role: 'viewer' };
      }
      
      return await this.teamRepo.getUserRole(teamId, userId);
    } catch (error: any) {
      console.warn('Failed to get user team role:', error.message);
      // Return default viewer role on error
      return { role: 'viewer' };
    }
  }

  /**
   * Cache permission result
   * @param cacheKey - Cache key
   * @param hasPermission - Permission result
   * @private
   */
  private cachePermission(cacheKey: string, hasPermission: boolean): void {
    this.permissionCache.set(cacheKey, {
      hasPermission,
      timestamp: Date.now()
    });
  }

  /**
   * Clear user permission cache
   * @param teamId - Team ID
   * @param userId - User ID
   */
  public clearUserPermissionCache(teamId: string, userId: string): void {
    const keysToDelete: string[] = [];
    for (const key of this.permissionCache.keys()) {
      if (key.includes(`${teamId}:${userId}`)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => this.permissionCache.delete(key));
  }

  /**
   * Clear all team permission cache
   * @param teamId - Team ID
   */
  public clearTeamPermissionCache(teamId: string): void {
    const keysToDelete: string[] = [];
    for (const key of this.permissionCache.keys()) {
      if (key.includes(`perm:${teamId}:`)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => this.permissionCache.delete(key));
  }

  /**
   * Clean up expired permissions
   * @returns Number of cleaned up permissions
   */
  public async cleanupExpiredPermissions(): Promise<number> {
    try {
      console.log('[TeamPermissionService] Cleaning up expired permissions...');
      // Clear old cache entries
      const now = Date.now();
      let cleanedCount = 0;
      
      for (const [key, value] of this.permissionCache.entries()) {
        if (now - value.timestamp > this.cacheTimeout) {
          this.permissionCache.delete(key);
          cleanedCount++;
        }
      }
      
      if (cleanedCount > 0) {
        console.log(`[TeamPermissionService] Cleaned up ${cleanedCount} expired cache entries`);
      }
      
      return cleanedCount;
    } catch (error: any) {
      console.warn('Failed to cleanup expired permissions:', error.message);
      return 0;
    }
  }

  /**
   * Get service statistics
   * @returns Service statistics
   */
  public getStatistics(): ServiceStatistics {
    return {
      cached_permissions: this.permissionCache.size,
      cache_timeout_ms: this.cacheTimeout,
      available_resources: Object.keys(this.resourcePermissions),
      available_roles: Object.keys(this.roleHierarchy)
    };
  }

  /**
   * Check if role has higher privileges than another role
   * @param role1 - First role to compare
   * @param role2 - Second role to compare
   * @returns True if role1 has higher or equal privileges than role2
   */
  public roleHasHigherPrivileges(role1: TeamRole, role2: TeamRole): boolean {
    const role1Hierarchy = this.roleHierarchy[role1] || [];
    return role1Hierarchy.includes(role2);
  }

  /**
   * Get available actions for a role on a resource
   * @param role - Team role
   * @param resource - Resource type
   * @returns Array of available actions
   */
  public getAvailableActions(role: TeamRole, resource: PermissionResource): PermissionAction[] {
    const resourcePerms = this.resourcePermissions[resource];
    if (!resourcePerms || !resourcePerms[role]) {
      return [];
    }
    return resourcePerms[role] as PermissionAction[];
  }
}

// Export singleton instance
const teamPermissionService = new TeamPermissionService();
export default teamPermissionService;