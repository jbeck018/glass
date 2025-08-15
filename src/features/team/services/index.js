/**
 * Team Services Integration
 * Exports and integrates all team management services for MindStream Glass
 */

// Check if team services exist before requiring them
let TeamService, TeamCollaborationService, TeamAnalyticsService, TeamPermissionService, TeamWebSocketService;

try {
    TeamService = require('./teamService').default;
    TeamCollaborationService = require('./teamCollaborationService');
    TeamAnalyticsService = require('./teamAnalyticsService');
    TeamPermissionService = require('./teamPermissionService');
    TeamWebSocketService = require('./teamWebSocketService');
} catch (error) {
    console.warn('[TeamServices] Some team services not found, using stubs:', error.message);
    
    // Provide stub implementations to prevent app crash
    class StubService {
        constructor() {
            console.log(`[${this.constructor.name}] Stub service created`);
        }
    }
    
    TeamService = TeamService || StubService;
    TeamCollaborationService = TeamCollaborationService || StubService;
    TeamAnalyticsService = TeamAnalyticsService || StubService;
    TeamPermissionService = TeamPermissionService || StubService;
    TeamWebSocketService = TeamWebSocketService || StubService;
}

// Repository dependencies - check if they exist
let TeamRepository;
try {
    TeamRepository = require('../repositories/teamRepository');
} catch (error) {
    console.warn('[TeamServices] TeamRepository not found, using stub');
    TeamRepository = class {
        constructor() {
            console.log('[TeamRepository] Stub repository created');
        }
    };
}

/**
 * Team Services Factory
 * Creates and configures all team management services with proper dependencies
 */
class TeamServicesFactory {
    constructor() {
        this.services = {};
        this.initialized = false;
    }

    /**
     * Initialize all team services with dependencies
     * @param {Object} options - Configuration options
     * @returns {Promise<Object>} Initialized services
     */
    async initialize(options = {}) {
        if (this.initialized) {
            return this.services;
        }

        try {
            console.log('[TeamServices] Initializing team management services...');

            // Initialize repositories
            const teamRepository = new TeamRepository();

            // Initialize permission service first (needed by others)
            const permissionService = new TeamPermissionService(teamRepository);
            
            // Initialize WebSocket service
            const webSocketService = new TeamWebSocketService(permissionService);
            
            // Initialize collaboration service
            const collaborationService = new TeamCollaborationService(
                teamRepository,
                options.sessionRepository, // Will be injected
                webSocketService
            );
            
            // Initialize analytics service
            const analyticsService = new TeamAnalyticsService(teamRepository);
            
            // Initialize main team service
            const teamService = new TeamService(
                teamRepository,
                options.userService, // Will be injected
                options.emailService // Will be injected
            );

            // Store services
            this.services = {
                teamService,
                collaborationService,
                analyticsService,
                permissionService,
                webSocketService,
                // Repositories
                teamRepository
            };

            // Set up service cross-references
            this.setupServiceIntegration();

            this.initialized = true;
            console.log('[TeamServices] Team management services initialized successfully');

            return this.services;

        } catch (error) {
            console.error('[TeamServices] Failed to initialize team services:', error);
            // Return empty services to prevent app crash
            this.services = {};
            this.initialized = true;
            return this.services;
        }
    }

    /**
     * Set up cross-service integration and event handling
     * @private
     */
    setupServiceIntegration() {
        const {
            teamService,
            collaborationService,
            analyticsService,
            permissionService,
            webSocketService
        } = this.services;

        // Only set up integration if services have the required methods
        if (webSocketService && typeof webSocketService.on === 'function') {
            // WebSocket service event handlers
            webSocketService.on('presence_changed', async (presence) => {
                // Broadcast presence changes to team members
                if (webSocketService.broadcastToTeam) {
                    await webSocketService.broadcastToTeam(presence.team_id, {
                        type: 'user_presence_updated',
                        data: presence
                    }, [presence.user_id]);
                }
            });

            webSocketService.on('message', async ({ connection, message }) => {
                // Handle custom message types from collaboration service
                if (message.type && message.type.startsWith('collaboration_')) {
                    await this.handleCollaborationMessage(connection, message);
                }
            });
        }

        // Set up periodic cleanup - but check if methods exist
        setInterval(() => {
            if (webSocketService && webSocketService.cleanup) {
                webSocketService.cleanup();
            }
            if (permissionService && permissionService.cleanupExpiredPermissions) {
                permissionService.cleanupExpiredPermissions();
            }
            if (teamService && teamService.cleanupExpiredInvitations) {
                teamService.cleanupExpiredInvitations();
            }
        }, 60 * 60 * 1000); // Every hour

        console.log('[TeamServices] Service integration configured');
    }

    /**
     * Handle collaboration-specific WebSocket messages
     * @param {Object} connection - WebSocket connection
     * @param {Object} message - Message data
     * @private
     */
    async handleCollaborationMessage(connection, message) {
        const { collaborationService } = this.services;
        
        if (!collaborationService) {
            return;
        }
        
        const { userId, teamId } = connection || {};

        try {
            switch (message.type) {
                case 'collaboration_annotation_add':
                    if (collaborationService.addSessionAnnotation) {
                        await collaborationService.addSessionAnnotation(
                            message.session_id,
                            teamId,
                            userId,
                            message.annotation
                        );
                    }
                    break;

                case 'collaboration_note_add':
                    if (collaborationService.addCollaborativeNote) {
                        await collaborationService.addCollaborativeNote(
                            message.session_id,
                            userId,
                            message.note
                        );
                    }
                    break;

                case 'collaboration_state_sync':
                    if (collaborationService.syncSessionState) {
                        await collaborationService.syncSessionState(
                            message.session_id,
                            userId,
                            message.state_update
                        );
                    }
                    break;

                default:
                    console.log(`Unknown collaboration message type: ${message.type}`);
            }
        } catch (error) {
            console.error('Failed to handle collaboration message:', error);
            if (connection && connection.ws && connection.ws.send) {
                connection.ws.send(JSON.stringify({
                    type: 'error',
                    message: 'Failed to process collaboration message'
                }));
            }
        }
    }

    /**
     * Get service by name
     * @param {string} serviceName - Service name
     * @returns {Object|null} Service instance
     */
    getService(serviceName) {
        return this.services[serviceName] || null;
    }

    /**
     * Get all services
     * @returns {Object} All services
     */
    getAllServices() {
        return this.services;
    }

    /**
     * Check if services are initialized
     * @returns {boolean} Initialization status
     */
    isInitialized() {
        return this.initialized;
    }

    /**
     * Shutdown all services gracefully
     * @returns {Promise<void>}
     */
    async shutdown() {
        console.log('[TeamServices] Shutting down team services...');
        
        try {
            const { webSocketService, analyticsService } = this.services;
            
            // Close all WebSocket connections
            if (webSocketService && webSocketService.getStatistics) {
                const stats = webSocketService.getStatistics();
                console.log(`[TeamServices] Closing ${stats.total_connections} WebSocket connections`);
                
                // Close all rooms
                if (stats.rooms && webSocketService.closeRoom) {
                    for (const roomData of stats.rooms) {
                        await webSocketService.closeRoom(roomData.room_id);
                    }
                }
            }
            
            this.services = {};
            this.initialized = false;
            
            console.log('[TeamServices] Team services shutdown completed');
            
        } catch (error) {
            console.error('[TeamServices] Error during shutdown:', error);
        }
    }
}

// Create singleton factory instance
const teamServicesFactory = new TeamServicesFactory();

/**
 * Convenience function to get initialized team services
 * @param {Object} options - Initialization options
 * @returns {Promise<Object>} Team services
 */
async function getTeamServices(options = {}) {
    return await teamServicesFactory.initialize(options);
}

/**
 * Get specific team service
 * @param {string} serviceName - Service name
 * @returns {Object|null} Service instance
 */
function getTeamService(serviceName) {
    return teamServicesFactory.getService(serviceName);
}

module.exports = {
    // Individual service classes
    TeamService,
    TeamCollaborationService,
    TeamAnalyticsService,
    TeamPermissionService,
    TeamWebSocketService,
    
    // Factory and convenience functions
    TeamServicesFactory,
    teamServicesFactory,
    getTeamServices,
    getTeamService,
    
    // Service initialization helper
    initializeTeamServices: getTeamServices
};