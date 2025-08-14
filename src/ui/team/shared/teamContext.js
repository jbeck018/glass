/**
 * Team context utilities for managing team state and permissions
 * Provides centralized team data management for all team collaboration components
 */

class TeamContextManager {
  constructor() {
    this.currentTeam = null;
    this.currentUser = null;
    this.userPermissions = null;
    this.teamMembers = [];
    this.eventListeners = new Map();
  }

  /**
   * Initialize team context
   */
  async initialize(userId) {
    try {
      this.currentUser = await this.getCurrentUser(userId);
      this.currentTeam = await this.getCurrentTeam();
      
      if (this.currentTeam) {
        this.userPermissions = await this.getUserPermissions(this.currentTeam.id, userId);
        this.teamMembers = await this.getTeamMembers(this.currentTeam.id);
      }
      
      this.emit('contextInitialized', {
        user: this.currentUser,
        team: this.currentTeam,
        permissions: this.userPermissions
      });
      
      return true;
    } catch (error) {
      console.error('[TeamContext] Failed to initialize:', error);
      return false;
    }
  }

  /**
   * Get current user information
   */
  async getCurrentUser(userId) {
    if (window.api && window.api.teamView) {
      const result = await window.api.teamView.getCurrentUser(userId);
      return result.success ? result.user : null;
    }
    return null;
  }

  /**
   * Get current team information
   */
  async getCurrentTeam() {
    if (window.api && window.api.teamView) {
      const result = await window.api.teamView.getCurrentTeam();
      return result.success ? result.team : null;
    }
    return null;
  }

  /**
   * Get user permissions for current team
   */
  async getUserPermissions(teamId, userId) {
    if (window.api && window.api.teamView) {
      const result = await window.api.teamView.getUserPermissions(teamId, userId);
      return result.success ? result.permissions : null;
    }
    return null;
  }

  /**
   * Get team members
   */
  async getTeamMembers(teamId) {
    if (window.api && window.api.teamView) {
      const result = await window.api.teamView.getTeamMembers(teamId);
      return result.success ? result.members : [];
    }
    return [];
  }

  /**
   * Switch to different team
   */
  async switchTeam(teamId) {
    try {
      if (window.api && window.api.teamView) {
        const result = await window.api.teamView.switchTeam(teamId);
        if (result.success) {
          this.currentTeam = result.team;
          this.userPermissions = await this.getUserPermissions(teamId, this.currentUser.id);
          this.teamMembers = await this.getTeamMembers(teamId);
          
          this.emit('teamSwitched', {
            team: this.currentTeam,
            permissions: this.userPermissions,
            members: this.teamMembers
          });
          
          return true;
        }
      }
      return false;
    } catch (error) {
      console.error('[TeamContext] Failed to switch team:', error);
      return false;
    }
  }

  /**
   * Check if user has specific permission
   */
  hasPermission(resource, action) {
    if (!this.userPermissions) {
      return false;
    }

    const resourcePermissions = this.userPermissions.find(p => p.resource === resource);
    if (!resourcePermissions) {
      return false;
    }

    return resourcePermissions.actions.includes(action);
  }

  /**
   * Check if user is team admin
   */
  isTeamAdmin() {
    if (!this.currentUser || !this.currentTeam) {
      return false;
    }

    // Check if user is team creator
    if (this.currentTeam.created_by === this.currentUser.id) {
      return true;
    }

    // Check if user has admin role
    const member = this.teamMembers.find(m => m.user_id === this.currentUser.id);
    return member && member.role === 'admin';
  }

  /**
   * Check if user can manage team members
   */
  canManageMembers() {
    return this.isTeamAdmin() || this.hasPermission('team', 'admin');
  }

  /**
   * Check if user can manage team settings
   */
  canManageSettings() {
    return this.isTeamAdmin() || this.hasPermission('team', 'admin');
  }

  /**
   * Check if user can share sessions
   */
  canShareSessions() {
    return this.hasPermission('sessions', 'share') || this.isTeamAdmin();
  }

  /**
   * Check if user can manage AI providers
   */
  canManageProviders() {
    return this.hasPermission('providers', 'admin') || this.isTeamAdmin();
  }

  /**
   * Check if user can access knowledge base
   */
  canAccessKnowledge() {
    return this.hasPermission('knowledge', 'read') || this.isTeamAdmin();
  }

  /**
   * Check if user can write to knowledge base
   */
  canWriteKnowledge() {
    return this.hasPermission('knowledge', 'write') || this.isTeamAdmin();
  }

  /**
   * Get user's role in current team
   */
  getUserRole() {
    if (!this.currentUser || !this.teamMembers) {
      return null;
    }

    const member = this.teamMembers.find(m => m.user_id === this.currentUser.id);
    return member ? member.role : null;
  }

  /**
   * Get team member by user ID
   */
  getTeamMember(userId) {
    return this.teamMembers.find(m => m.user_id === userId);
  }

  /**
   * Get user display name
   */
  getUserDisplayName(userId) {
    if (userId === this.currentUser?.id) {
      return this.currentUser.display_name || this.currentUser.email;
    }

    const member = this.getTeamMember(userId);
    return member?.display_name || member?.email || 'Unknown User';
  }

  /**
   * Get user avatar URL
   */
  getUserAvatarUrl(userId) {
    if (userId === this.currentUser?.id) {
      return this.currentUser.avatar_url;
    }

    const member = this.getTeamMember(userId);
    return member?.avatar_url;
  }

  /**
   * Generate user initials for avatar
   */
  getUserInitials(userId) {
    const displayName = this.getUserDisplayName(userId);
    if (!displayName) return '?';

    const parts = displayName.split(' ');
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return displayName.substring(0, 2).toUpperCase();
  }

  /**
   * Refresh team context data
   */
  async refresh() {
    if (!this.currentTeam || !this.currentUser) {
      return false;
    }

    try {
      this.currentTeam = await this.getCurrentTeam();
      this.userPermissions = await this.getUserPermissions(this.currentTeam.id, this.currentUser.id);
      this.teamMembers = await this.getTeamMembers(this.currentTeam.id);
      
      this.emit('contextRefreshed', {
        team: this.currentTeam,
        permissions: this.userPermissions,
        members: this.teamMembers
      });
      
      return true;
    } catch (error) {
      console.error('[TeamContext] Failed to refresh:', error);
      return false;
    }
  }

  /**
   * Update team member
   */
  updateTeamMember(member) {
    const index = this.teamMembers.findIndex(m => m.user_id === member.user_id);
    if (index !== -1) {
      this.teamMembers[index] = { ...this.teamMembers[index], ...member };
      this.emit('memberUpdated', member);
    }
  }

  /**
   * Add team member
   */
  addTeamMember(member) {
    this.teamMembers.push(member);
    this.emit('memberAdded', member);
  }

  /**
   * Remove team member
   */
  removeTeamMember(userId) {
    const index = this.teamMembers.findIndex(m => m.user_id === userId);
    if (index !== -1) {
      const member = this.teamMembers.splice(index, 1)[0];
      this.emit('memberRemoved', member);
    }
  }

  /**
   * Event listener management
   */
  on(event, callback) {
    if (!this.eventListeners.has(event)) {
      this.eventListeners.set(event, new Set());
    }
    this.eventListeners.get(event).add(callback);
  }

  off(event, callback) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event).delete(callback);
    }
  }

  emit(event, data) {
    if (this.eventListeners.has(event)) {
      this.eventListeners.get(event).forEach(callback => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[TeamContext] Error in event listener for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Get current context state
   */
  getState() {
    return {
      currentTeam: this.currentTeam,
      currentUser: this.currentUser,
      userPermissions: this.userPermissions,
      teamMembers: this.teamMembers,
      userRole: this.getUserRole(),
      isAdmin: this.isTeamAdmin()
    };
  }

  /**
   * Clean up context
   */
  cleanup() {
    this.currentTeam = null;
    this.currentUser = null;
    this.userPermissions = null;
    this.teamMembers = [];
    this.eventListeners.clear();
  }
}

// Singleton instance
export const teamContext = new TeamContextManager();
export default teamContext;