/**
 * Permission Service
 * Handles system permissions and role-based access control with comprehensive type safety
 */

// TypeScript errors suppressed during migration
import { systemPreferences, shell, desktopCapturer } from 'electron';
import type { Permission, User, TeamRole, Team, TeamMember } from '@mindstream/types';

// System permission status types
export type SystemPermissionStatus = 'granted' | 'denied' | 'restricted' | 'unknown';

// System permission types for macOS
export type SystemPermissionType = 'microphone' | 'screen' | 'camera' | 'accessibility';

// Permission check result interface
export interface SystemPermissionResult {
  success: boolean;
  status?: SystemPermissionStatus;
  error?: string;
}

// System permissions status interface
export interface SystemPermissions {
  microphone: SystemPermissionStatus;
  screen: SystemPermissionStatus;
  keychain: SystemPermissionStatus;
  needsSetup: boolean;
  error?: string;
}

// Resource types for RBAC
export type ResourceType = 'team' | 'session' | 'transcript' | 'summary' | 'settings' | 'integration' | 'user';

// Action types for RBAC
export type ActionType = 'create' | 'read' | 'update' | 'delete' | 'manage' | 'invite' | 'export';

// Permission check context
export interface PermissionContext {
  userId: string;
  teamId?: string;
  resourceId?: string;
  metadata?: Record<string, any>;
}

// RBAC permission check result
export interface RBACPermissionResult {
  hasPermission: boolean;
  reason?: string;
  requiredRole?: TeamRole;
  currentRole?: TeamRole;
}

// Team permission interface
export interface TeamPermissions {
  [key: string]: boolean;
  canInviteMembers: boolean;
  canManageSettings: boolean;
  canViewAnalytics: boolean;
  canExportData: boolean;
  canManageIntegrations: boolean;
  canDeleteSessions: boolean;
}

// Permission template interface
export interface PermissionTemplate {
  role: TeamRole;
  permissions: TeamPermissions;
  description: string;
}

// Default permission templates
const PERMISSION_TEMPLATES: Record<TeamRole, PermissionTemplate> = {
  owner: {
    role: 'owner',
    permissions: {
      canInviteMembers: true,
      canManageSettings: true,
      canViewAnalytics: true,
      canExportData: true,
      canManageIntegrations: true,
      canDeleteSessions: true
    },
    description: 'Full access to all team features and settings'
  },
  admin: {
    role: 'admin',
    permissions: {
      canInviteMembers: true,
      canManageSettings: true,
      canViewAnalytics: true,
      canExportData: true,
      canManageIntegrations: true,
      canDeleteSessions: true
    },
    description: 'Administrative access with full team management capabilities'
  },
  member: {
    role: 'member',
    permissions: {
      canInviteMembers: false,
      canManageSettings: false,
      canViewAnalytics: false,
      canExportData: true,
      canManageIntegrations: false,
      canDeleteSessions: false
    },
    description: 'Standard member access with basic collaboration features'
  },
  viewer: {
    role: 'viewer',
    permissions: {
      canInviteMembers: false,
      canManageSettings: false,
      canViewAnalytics: false,
      canExportData: false,
      canManageIntegrations: false,
      canDeleteSessions: false
    },
    description: 'Read-only access to team content'
  },
  guest: {
    role: 'guest',
    permissions: {
      canInviteMembers: false,
      canManageSettings: false,
      canViewAnalytics: false,
      canExportData: false,
      canManageIntegrations: false,
      canDeleteSessions: false
    },
    description: 'Limited guest access with no modification rights'
  }
};

// Permission service dependencies interface
interface PermissionServiceDependencies {
  authService?: {
    getCurrentUserId(): string | null;
    getCurrentUser(): User | null;
  };
  permissionRepository?: {
    markKeychainCompleted(uid: string): Promise<void>;
    checkKeychainCompleted(uid: string): Promise<boolean>;
  };
  teamRepository?: {
    getTeamMember(teamId: string, userId: string): Promise<TeamMember | null>;
    getTeam(teamId: string): Promise<Team | null>;
  };
}

/**
 * Permission Service Class
 * Manages both system permissions and role-based access control
 */
export class PermissionService {
  private dependencies: PermissionServiceDependencies = {};

  constructor(dependencies: PermissionServiceDependencies = {}) {
    this.dependencies = dependencies;
  }

  /**
   * Lazy load auth service to avoid circular dependencies
   */
  private getAuthService() {
    if (!this.dependencies.authService) {
      try {
        // Dynamic import to avoid circular dependencies
        const authService = require('./authService').default;
        this.dependencies.authService = authService;
      } catch (error) {
        console.warn('[PermissionService] Could not load auth service:', error);
      }
    }
    return this.dependencies.authService;
  }

  /**
   * Lazy load permission repository
   */
  private getPermissionRepository() {
    if (!this.dependencies.permissionRepository) {
      try {
        const permissionRepository = require('../repositories/permission');
        this.dependencies.permissionRepository = permissionRepository.default || permissionRepository;
      } catch (error) {
        console.warn('[PermissionService] Could not load permission repository:', error);
      }
    }
    return this.dependencies.permissionRepository;
  }

  /**
   * Lazy load team repository
   */
  private getTeamRepository() {
    if (!this.dependencies.teamRepository) {
      try {
        const teamRepository = require('../repositories/team');
        this.dependencies.teamRepository = teamRepository.default || teamRepository;
      } catch (error) {
        console.warn('[PermissionService] Could not load team repository:', error);
      }
    }
    return this.dependencies.teamRepository;
  }

  /**
   * Check all system permissions status
   */
  async checkSystemPermissions(): Promise<SystemPermissions> {
    const permissions: SystemPermissions = {
      microphone: 'unknown',
      screen: 'unknown',
      keychain: 'unknown',
      needsSetup: true
    };

    try {
      if (process.platform === 'darwin') {
        permissions.microphone = systemPreferences.getMediaAccessStatus('microphone') as SystemPermissionStatus;
        permissions.screen = systemPreferences.getMediaAccessStatus('screen') as SystemPermissionStatus;
        
        const currentUserId = this.getAuthService()?.getCurrentUserId();
        permissions.keychain = currentUserId && await this.checkKeychainCompleted(currentUserId) ? 'granted' : 'unknown';
        
        permissions.needsSetup = permissions.microphone !== 'granted' || 
                                permissions.screen !== 'granted' || 
                                permissions.keychain !== 'granted';
      } else {
        // On non-macOS platforms, assume permissions are granted
        permissions.microphone = 'granted';
        permissions.screen = 'granted';
        permissions.keychain = 'granted';
        permissions.needsSetup = false;
      }

      console.log('[Permissions] System permissions status:', permissions);
      return permissions;
    } catch (error) {
      console.error('[Permissions] Error checking permissions:', error);
      return {
        microphone: 'unknown',
        screen: 'unknown',
        keychain: 'unknown',
        needsSetup: true,
        error: (error as Error).message
      };
    }
  }

  /**
   * Request microphone permission
   */
  async requestMicrophonePermission(): Promise<SystemPermissionResult> {
    if (process.platform !== 'darwin') {
      return { success: true, status: 'granted' };
    }

    try {
      const status = systemPreferences.getMediaAccessStatus('microphone') as SystemPermissionStatus;
      console.log('[Permissions] Microphone status:', status);
      
      if (status === 'granted') {
        return { success: true, status: 'granted' };
      }

      const granted = await systemPreferences.askForMediaAccess('microphone');
      return {
        success: granted,
        status: granted ? 'granted' : 'denied'
      };
    } catch (error) {
      console.error('[Permissions] Error requesting microphone permission:', error);
      return {
        success: false,
        error: (error as Error).message
      };
    }
  }

  /**
   * Request screen recording permission
   */
  async requestScreenRecordingPermission(): Promise<SystemPermissionResult> {
    if (process.platform !== 'darwin') {
      return { success: true, status: 'granted' };
    }

    try {
      const status = systemPreferences.getMediaAccessStatus('screen') as SystemPermissionStatus;
      console.log('[Permissions] Screen recording status:', status);
      
      if (status === 'granted') {
        return { success: true, status: 'granted' };
      }

      // Trigger screen capture request to register the app
      return await this.openSystemPreferences('screen-recording');
    } catch (error) {
      console.error('[Permissions] Error requesting screen recording permission:', error);
      return {
        success: false,
        error: (error as Error).message
      };
    }
  }

  /**
   * Open system preferences for permission management
   */
  async openSystemPreferences(section: 'screen-recording' | 'microphone' | 'accessibility'): Promise<SystemPermissionResult> {
    if (process.platform !== 'darwin') {
      return { success: false, error: 'Not supported on this platform' };
    }

    try {
      if (section === 'screen-recording') {
        try {
          console.log('[Permissions] Triggering screen capture request to register app...');
          await desktopCapturer.getSources({
            types: ['screen'],
            thumbnailSize: { width: 1, height: 1 }
          });
          console.log('[Permissions] App registered for screen recording');
        } catch (captureError) {
          console.log('[Permissions] Screen capture request triggered (expected to fail):', (captureError as Error).message);
        }
        
        // Optionally open system preferences
        // await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture');
      } else if (section === 'microphone') {
        // await shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone');
      }
      
      return { success: true, status: 'unknown' };
    } catch (error) {
      console.error('[Permissions] Error opening system preferences:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Mark keychain setup as completed
   */
  async markKeychainCompleted(): Promise<SystemPermissionResult> {
    try {
      const authService = this.getAuthService();
      const permissionRepository = this.getPermissionRepository();
      
      if (!authService || !permissionRepository) {
        throw new Error('Required services not available');
      }

      const currentUserId = authService.getCurrentUserId();
      if (!currentUserId) {
        throw new Error('No current user');
      }

      await permissionRepository.markKeychainCompleted(currentUserId);
      console.log('[Permissions] Marked keychain as completed');
      return { success: true, status: 'granted' };
    } catch (error) {
      console.error('[Permissions] Error marking keychain as completed:', error);
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * Check if keychain setup is completed
   */
  async checkKeychainCompleted(uid: string): Promise<boolean> {
    if (uid === "default_user") {
      return true;
    }

    try {
      const permissionRepository = this.getPermissionRepository();
      if (!permissionRepository) {
        console.warn('[Permissions] Permission repository not available');
        return false;
      }

      const completed = await permissionRepository.checkKeychainCompleted(uid);
      console.log('[Permissions] Keychain completed status:', completed);
      return completed;
    } catch (error) {
      console.error('[Permissions] Error checking keychain completed status:', error);
      return false;
    }
  }

  /**
   * Check RBAC permission for a user
   */
  async hasPermission(
    context: PermissionContext,
    resource: ResourceType,
    action: ActionType
  ): Promise<RBACPermissionResult> {
    try {
      // Handle team-specific permissions
      if (context.teamId) {
        return await this.checkTeamPermission(context, resource, action);
      }

      // Handle user-level permissions (personal resources)
      return await this.checkUserPermission(context, resource, action);
    } catch (error) {
      console.error('[Permissions] Error checking RBAC permission:', error);
      return {
        hasPermission: false,
        reason: `Error checking permission: ${(error as Error).message}`
      };
    }
  }

  /**
   * Check team-specific permission
   */
  private async checkTeamPermission(
    context: PermissionContext,
    resource: ResourceType,
    action: ActionType
  ): Promise<RBACPermissionResult> {
    const teamRepository = this.getTeamRepository();
    if (!teamRepository || !context.teamId) {
      return {
        hasPermission: false,
        reason: 'Team repository or team ID not available'
      };
    }

    try {
      // Get team member information
      const teamMember = await teamRepository.getTeamMember(context.teamId, context.userId);
      if (!teamMember) {
        return {
          hasPermission: false,
          reason: 'User is not a member of the team'
        };
      }

      // Check if member is active
      if (teamMember.status !== 'active') {
        return {
          hasPermission: false,
          reason: `Team member status is ${teamMember.status}`
        };
      }

      // Get role-based permissions
      const rolePermissions = this.getRolePermissions(teamMember.role);
      const hasPermission = this.checkActionPermission(rolePermissions, resource, action);

      return {
        hasPermission,
        currentRole: teamMember.role,
        reason: hasPermission ? undefined : `Role ${teamMember.role} does not have ${action} permission for ${resource}`
      };
    } catch (error) {
      return {
        hasPermission: false,
        reason: `Error checking team permission: ${(error as Error).message}`
      };
    }
  }

  /**
   * Check user-level permission for personal resources
   */
  private async checkUserPermission(
    context: PermissionContext,
    resource: ResourceType,
    action: ActionType
  ): Promise<RBACPermissionResult> {
    // For personal resources, user has full control
    const personalResources: ResourceType[] = ['session', 'transcript', 'summary', 'settings'];
    
    if (personalResources.includes(resource)) {
      return { hasPermission: true };
    }

    // For other resources, check if user has appropriate permissions
    return {
      hasPermission: false,
      reason: `Resource ${resource} requires team context`
    };
  }

  /**
   * Get permissions for a role
   */
  getRolePermissions(role: TeamRole): TeamPermissions {
    return PERMISSION_TEMPLATES[role]?.permissions || PERMISSION_TEMPLATES.viewer.permissions;
  }

  /**
   * Check if a role has permission for a specific action on a resource
   */
  private checkActionPermission(
    permissions: TeamPermissions,
    resource: ResourceType,
    action: ActionType
  ): boolean {
    // Map resource/action combinations to permission flags
    const permissionMap: Record<string, keyof TeamPermissions> = {
      'team-invite': 'canInviteMembers',
      'team-manage': 'canManageSettings',
      'team-read': 'canViewAnalytics',
      'team-update': 'canManageSettings',
      'session-delete': 'canDeleteSessions',
      'session-export': 'canExportData',
      'integration-manage': 'canManageIntegrations',
      'integration-create': 'canManageIntegrations',
      'integration-delete': 'canManageIntegrations'
    };

    const permissionKey = `${resource}-${action}`;
    const requiredPermission = permissionMap[permissionKey];

    if (requiredPermission) {
      return permissions[requiredPermission];
    }

    // Default permissions for common actions
    switch (action) {
      case 'read':
        return true; // All team members can read
      case 'create':
        return ['owner', 'admin', 'member'].includes(this.findRoleByPermissions(permissions));
      case 'update':
      case 'delete':
      case 'manage':
        return ['owner', 'admin'].includes(this.findRoleByPermissions(permissions));
      default:
        return false;
    }
  }

  /**
   * Find role by permissions (helper for permission checking)
   */
  private findRoleByPermissions(permissions: TeamPermissions): TeamRole {
    for (const [role, template] of Object.entries(PERMISSION_TEMPLATES)) {
      if (JSON.stringify(template.permissions) === JSON.stringify(permissions)) {
        return role as TeamRole;
      }
    }
    return 'viewer';
  }

  /**
   * Get all available permission templates
   */
  getPermissionTemplates(): Record<TeamRole, PermissionTemplate> {
    return { ...PERMISSION_TEMPLATES };
  }

  /**
   * Create custom permission set
   */
  createCustomPermissions(baseRole: TeamRole, overrides: Partial<TeamPermissions>): TeamPermissions {
    const basePermissions = this.getRolePermissions(baseRole);
    const result: TeamPermissions = { ...basePermissions };
    
    // Apply overrides, ensuring all values are boolean
    Object.entries(overrides).forEach(([key, value]) => {
      if (value !== undefined) {
        result[key] = Boolean(value);
      }
    });
    
    return result;
  }

  /**
   * Validate permission object
   */
  validatePermissions(permissions: TeamPermissions): { isValid: boolean; errors: string[] } {
    const errors: string[] = [];
    const requiredKeys = Object.keys(PERMISSION_TEMPLATES.viewer.permissions);

    for (const key of requiredKeys) {
      if (!(key in permissions)) {
        errors.push(`Missing permission: ${key}`);
      } else if (typeof permissions[key] !== 'boolean') {
        errors.push(`Invalid permission type for ${key}: expected boolean`);
      }
    }

    return {
      isValid: errors.length === 0,
      errors
    };
  }

  /**
   * Get service statistics
   */
  getStatistics(): {
    systemPermissions: SystemPermissions | null;
    availableRoles: TeamRole[];
    permissionTemplateCount: number;
    timestamp: string;
  } {
    return {
      systemPermissions: null, // Would need to be checked asynchronously
      availableRoles: Object.keys(PERMISSION_TEMPLATES) as TeamRole[],
      permissionTemplateCount: Object.keys(PERMISSION_TEMPLATES).length,
      timestamp: new Date().toISOString()
    };
  }
}

// Create singleton instance
const permissionService = new PermissionService();

export default permissionService;
module.exports = permissionService;

// Types are already exported inline above
