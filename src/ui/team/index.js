/**
 * Glass Team Collaboration Components
 * 
 * Complete UI component library for team collaboration features in Glass
 * Includes real-time collaboration, team management, knowledge sharing, and more
 * 
 * All components follow Glass UI design patterns and support glass-bypass mode
 */

// Import shared utilities
export { glassBaseStyles, glassAnimations } from './shared/glassStyles.js';
export { websocketService } from './shared/websocketService.js';
export { teamContext } from './shared/teamContext.js';

// Import team management components
export { TeamSwitcher } from './components/TeamSwitcher.js';
export { TeamMemberManagement } from './components/TeamMemberManagement.js';
export { TeamCreationWizard } from './components/TeamCreationWizard.js';
export { TeamSettingsPanel } from './components/TeamSettingsPanel.js';
export { PermissionMatrix } from './components/PermissionMatrix.js';

// Import collaboration components
export { SessionCollaboration } from './components/SessionCollaboration.js';
export { TeamCollaborationPanel } from './components/TeamCollaborationPanel.js';
export { CollaborativeNotes } from './components/CollaborativeNotes.js';

// Import knowledge base components
export { KnowledgeSearch } from './components/KnowledgeSearch.js';

// Import dashboard components
export { TeamDashboard } from './components/TeamDashboard.js';

/**
 * Initialize team collaboration system
 * 
 * @param {string} userId - Current user ID
 * @param {string} teamId - Current team ID (optional)
 * @returns {Promise<boolean>} - Success status
 */
export async function initializeTeamCollaboration(userId, teamId = null) {
  try {
    // Initialize team context
    const contextInitialized = await teamContext.initialize(userId);
    if (!contextInitialized) {
      console.error('[TeamCollaboration] Failed to initialize team context');
      return false;
    }

    // Initialize WebSocket connection if team is available
    const currentTeam = teamContext.currentTeam || (teamId ? { id: teamId } : null);
    if (currentTeam && websocketService && typeof websocketService.connect === 'function') {
      await websocketService.connect(userId, currentTeam.id);
    }

    console.log('[TeamCollaboration] Initialization complete');
    return true;
  } catch (error) {
    console.error('[TeamCollaboration] Initialization failed:', error);
    return false;
  }
}

/**
 * Cleanup team collaboration system
 */
export function cleanupTeamCollaboration() {
  try {
    // Disconnect WebSocket
    if (websocketService && typeof websocketService.disconnect === 'function') {
      websocketService.disconnect();
    }

    // Cleanup team context
    if (teamContext && typeof teamContext.cleanup === 'function') {
      teamContext.cleanup();
    }

    console.log('[TeamCollaboration] Cleanup complete');
  } catch (error) {
    console.error('[TeamCollaboration] Cleanup failed:', error);
  }
}

/**
 * Team collaboration component registry
 * Maps component names to their custom element names for dynamic loading
 */
export const TEAM_COMPONENTS = {
  // Team Management
  'team-switcher': 'TeamSwitcher',
  'team-member-management': 'TeamMemberManagement',
  'team-creation-wizard': 'TeamCreationWizard',
  'team-settings-panel': 'TeamSettingsPanel',
  'permission-matrix': 'PermissionMatrix',
  
  // Session Collaboration
  'session-collaboration': 'SessionCollaboration',
  'team-collaboration-panel': 'TeamCollaborationPanel',
  'collaborative-notes': 'CollaborativeNotes',
  
  // Knowledge Base
  'knowledge-search': 'KnowledgeSearch',
  
  // Dashboard
  'team-dashboard': 'TeamDashboard'
};

/**
 * Check if a team component is available
 * 
 * @param {string} componentName - Component name or custom element name
 * @returns {boolean} - Component availability
 */
export function isTeamComponentAvailable(componentName) {
  const elementName = TEAM_COMPONENTS[componentName] || componentName;
  return customElements.get(elementName) !== undefined;
}

/**
 * Get team collaboration status
 * 
 * @returns {Object} - Current collaboration status
 */
export function getCollaborationStatus() {
  return {
    // Team context status
    teamContext: {
      initialized: !!teamContext.currentTeam,
      currentTeam: teamContext.currentTeam,
      currentUser: teamContext.currentUser,
      canManageMembers: teamContext.canManageMembers(),
      canShareSessions: teamContext.canShareSessions(),
      canAccessKnowledge: teamContext.canAccessKnowledge()
    },
    
    // WebSocket status
    websocket: websocketService.getStatus(),
    
    // Component registry
    availableComponents: Object.keys(TEAM_COMPONENTS).filter(isTeamComponentAvailable)
  };
}

/**
 * Team collaboration event types
 * Standard event names for team collaboration features
 */
export const TEAM_EVENTS = {
  // Team management events
  TEAM_SWITCHED: 'team-switched',
  MEMBER_INVITED: 'member-invited',
  MEMBER_REMOVED: 'member-removed',
  MEMBER_ROLE_CHANGED: 'member-role-changed',
  
  // Session collaboration events
  SESSION_SHARED: 'session-shared',
  SESSION_JOINED: 'session-joined',
  SESSION_LEFT: 'session-left',
  SHARE_SESSION: 'share-session',
  
  // Knowledge base events
  KNOWLEDGE_SELECTED: 'knowledge-selected',
  KNOWLEDGE_CREATED: 'knowledge-created',
  KNOWLEDGE_UPDATED: 'knowledge-updated',
  
  // Real-time collaboration events
  NOTE_ADDED: 'note-added',
  NOTE_UPDATED: 'note-updated',
  ANNOTATION_ADDED: 'annotation-added',
  TYPING_INDICATOR: 'typing-indicator'
};

/**
 * Default configuration for team collaboration components
 */
export const DEFAULT_CONFIG = {
  websocket: {
    reconnectAttempts: 5,
    reconnectDelay: 1000,
    heartbeatInterval: 30000
  },
  
  search: {
    debounceMs: 300,
    minQueryLength: 2,
    maxResults: 50
  },
  
  notes: {
    maxNoteLength: 2000,
    typingIndicatorTimeout: 1500,
    maxNotesDisplayed: 100
  },
  
  collaboration: {
    maxParticipants: 20,
    presenceUpdateInterval: 10000,
    sessionTimeoutMs: 30000
  }
};

console.log('[TeamCollaboration] Component library loaded successfully');
console.log('[TeamCollaboration] Available components:', Object.keys(TEAM_COMPONENTS));