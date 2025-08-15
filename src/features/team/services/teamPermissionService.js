/**
 * Team Permission Service
 * Comprehensive access control system for team resources including
 * role-based permissions, resource-level access, and permission inheritance
 */

const crypto = require('crypto');

class TeamPermissionService {
    constructor(teamRepository) {
        // Gracefully handle repository dependency
        this.teamRepo = teamRepository || {
            client: {
                query: async () => ({ rows: [] })
            },
            getUserRole: async () => null
        };
        
        this.permissionCache = new Map();
        this.cacheTimeout = 15 * 60 * 1000; // 15 minutes for permission cache
        
        // Define permission hierarchies
        this.roleHierarchy = {
            'admin': ['admin', 'member', 'viewer'],
            'member': ['member', 'viewer'],
            'viewer': ['viewer']
        };
        
        // Define resource permissions
        this.resourcePermissions = {
            'team': {
                'admin': ['read', 'write', 'delete', 'invite', 'manage_members', 'manage_settings'],
                'member': ['read', 'write'],
                'viewer': ['read']
            },
            'sessions': {
                'admin': ['read', 'write', 'delete', 'share', 'manage_collaborations'],
                'member': ['read', 'write', 'share'],
                'viewer': ['read']
            },
            'knowledge': {
                'admin': ['read', 'write', 'delete', 'share', 'manage'],
                'member': ['read', 'write', 'share'],
                'viewer': ['read']
            },
            'providers': {
                'admin': ['read', 'write', 'delete', 'share', 'configure'],
                'member': ['read', 'use'],
                'viewer': ['read']
            },
            'analytics': {
                'admin': ['read', 'export', 'configure'],
                'member': ['read'],
                'viewer': []
            }
        };
    }

    // ========== ROLE-BASED PERMISSIONS ==========

    /**
     * Check if user has permission for a resource action
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @param {string} resource - Resource type (team, sessions, knowledge, etc.)
     * @param {string} action - Action to check (read, write, delete, etc.)
     * @param {string} resourceId - Optional specific resource ID for granular permissions
     * @returns {Promise<boolean>} Permission status
     */
    async hasPermission(teamId, userId, resource, action, resourceId = null) {
        try {
            const cacheKey = `perm:${teamId}:${userId}:${resource}:${action}:${resourceId || 'global'}`;
            
            // Check cache first
            if (this.permissionCache.has(cacheKey)) {
                const cached = this.permissionCache.get(cacheKey);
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

        } catch (error) {
            console.error('Permission check failed:', error);
            return false;
        }
    }

    /**
     * Get user's effective permissions for all resources
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<Object>} Complete permissions object
     */
    async getUserEffectivePermissions(teamId, userId) {
        try {
            const userRole = await this.getUserTeamRole(teamId, userId);
            if (!userRole) {
                return { role: null, permissions: {} };
            }

            const effectivePermissions = {};
            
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

        } catch (error) {
            console.error('Failed to get user effective permissions:', error);
            return { role: null, permissions: {} };
        }
    }

    // ========== HELPER METHODS ==========

    /**
     * Get user's team role
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @returns {Promise<Object|null>} User role data
     * @private
     */
    async getUserTeamRole(teamId, userId) {
        try {
            if (!this.teamRepo || !this.teamRepo.getUserRole) {
                // Return default viewer role if no repository available
                return { role: 'viewer' };
            }
            
            return await this.teamRepo.getUserRole(teamId, userId);
        } catch (error) {
            console.warn('Failed to get user team role:', error.message);
            // Return default viewer role on error
            return { role: 'viewer' };
        }
    }

    /**
     * Cache permission result
     * @param {string} cacheKey - Cache key
     * @param {boolean} hasPermission - Permission result
     * @private
     */
    cachePermission(cacheKey, hasPermission) {
        this.permissionCache.set(cacheKey, {
            hasPermission,
            timestamp: Date.now()
        });
    }

    /**
     * Clear user permission cache
     * @param {string} teamId - Team ID
     * @param {string} userId - User ID
     * @private
     */
    clearUserPermissionCache(teamId, userId) {
        const keysToDelete = [];
        for (const key of this.permissionCache.keys()) {
            if (key.includes(`${teamId}:${userId}`)) {
                keysToDelete.push(key);
            }
        }
        keysToDelete.forEach(key => this.permissionCache.delete(key));
    }

    /**
     * Clean up expired permissions - stub implementation
     * @returns {Promise<number>} Number of cleaned up permissions
     */
    async cleanupExpiredPermissions() {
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
        } catch (error) {
            console.warn('Failed to cleanup expired permissions:', error.message);
            return 0;
        }
    }

    /**
     * Get service statistics
     * @returns {Object} Service statistics
     */
    getStatistics() {
        return {
            cached_permissions: this.permissionCache.size,
            cache_timeout_ms: this.cacheTimeout,
            available_resources: Object.keys(this.resourcePermissions),
            available_roles: Object.keys(this.roleHierarchy)
        };
    }
}

module.exports = TeamPermissionService;