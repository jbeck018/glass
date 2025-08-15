/**
 * Team Context Service
 * Provides team context switching and management utilities throughout the application
 */

class TeamContextService {
    constructor() {
        this.currentTeamId = null;
        this.listeners = new Set();
    }

    /**
     * Get current active team ID
     * @returns {string|null} Current team ID
     */
    getCurrentTeamId() {
        return this.currentTeamId;
    }

    /**
     * Switch to a different team context
     * @param {string} teamId - Team ID to switch to
     * @param {string} userId - User ID performing the switch
     * @returns {Promise<boolean>} Success status
     */
    async switchTeam(teamId, userId) {
        try {
            // Validate team access if team services are available
            if (global.teamServices && global.teamServices.permissionService) {
                const hasAccess = await global.teamServices.permissionService.hasPermission(
                    teamId, userId, 'team', 'read'
                );
                
                if (!hasAccess) {
                    console.warn(`[TeamContext] User ${userId} does not have access to team ${teamId}`);
                    return false;
                }
            }

            const previousTeamId = this.currentTeamId;
            this.currentTeamId = teamId;

            console.log(`[TeamContext] Switched from team ${previousTeamId} to ${teamId} for user ${userId}`);

            // Notify all listeners about team switch
            this.notifyListeners('team-switched', {
                previousTeamId,
                newTeamId: teamId,
                userId,
                timestamp: new Date().toISOString()
            });

            return true;
        } catch (error) {
            console.error('[TeamContext] Failed to switch team:', error);
            return false;
        }
    }

    /**
     * Clear team context (switch to personal context)
     * @param {string} userId - User ID
     */
    clearTeamContext(userId) {
        const previousTeamId = this.currentTeamId;
        this.currentTeamId = null;

        console.log(`[TeamContext] Cleared team context for user ${userId}`);

        this.notifyListeners('team-context-cleared', {
            previousTeamId,
            userId,
            timestamp: new Date().toISOString()
        });
    }

    /**
     * Check if currently in a team context
     * @returns {boolean} Whether in team context
     */
    isInTeamContext() {
        return this.currentTeamId !== null;
    }

    /**
     * Get team context information
     * @returns {Object|null} Team context info
     */
    async getTeamContext() {
        if (!this.currentTeamId) {
            return null;
        }

        try {
            let teamDetails = null;
            
            // Get team details if team services are available
            if (global.teamServices && global.teamServices.teamService) {
                teamDetails = await global.teamServices.teamService.getTeamDetails(this.currentTeamId);
            }

            return {
                teamId: this.currentTeamId,
                teamDetails,
                timestamp: new Date().toISOString()
            };
        } catch (error) {
            console.error('[TeamContext] Failed to get team context:', error);
            return {
                teamId: this.currentTeamId,
                error: error.message,
                timestamp: new Date().toISOString()
            };
        }
    }

    /**
     * Add listener for team context changes
     * @param {Function} listener - Callback function
     */
    addListener(listener) {
        this.listeners.add(listener);
    }

    /**
     * Remove listener for team context changes
     * @param {Function} listener - Callback function
     */
    removeListener(listener) {
        this.listeners.delete(listener);
    }

    /**
     * Notify all listeners about context changes
     * @param {string} event - Event type
     * @param {Object} data - Event data
     * @private
     */
    notifyListeners(event, data) {
        for (const listener of this.listeners) {
            try {
                listener(event, data);
            } catch (error) {
                console.error('[TeamContext] Listener error:', error);
            }
        }
    }

    /**
     * Apply team context to data operations
     * @param {Object} operation - Data operation to contextualize
     * @returns {Object} Contextualized operation
     */
    applyTeamContext(operation) {
        if (!this.currentTeamId) {
            return operation;
        }

        return {
            ...operation,
            teamId: this.currentTeamId,
            contextApplied: true,
            timestamp: new Date().toISOString()
        };
    }

    /**
     * Filter data by team context
     * @param {Array} data - Data to filter
     * @param {string} teamIdField - Field name for team ID (default: 'teamId')
     * @returns {Array} Filtered data
     */
    filterByTeamContext(data, teamIdField = 'teamId') {
        if (!Array.isArray(data) || !this.currentTeamId) {
            return data;
        }

        return data.filter(item => 
            item[teamIdField] === this.currentTeamId || 
            item[teamIdField] === null || 
            item[teamIdField] === undefined
        );
    }

    /**
     * Get context-aware session repository
     * @returns {Object} Repository with team context applied
     */
    getContextualSessionRepository() {
        const sessionRepository = require('./repositories/session');
        
        return {
            ...sessionRepository,
            getAllByUserId: async (userId) => {
                const sessions = await sessionRepository.getAllByUserId(userId);
                return this.filterByTeamContext(sessions, 'team_id');
            },
            create: async (type, options = {}) => {
                const contextualOptions = this.applyTeamContext(options);
                return await sessionRepository.create(type, contextualOptions);
            }
        };
    }

    /**
     * Reset team context service
     */
    reset() {
        this.currentTeamId = null;
        this.listeners.clear();
        console.log('[TeamContext] Service reset');
    }

    /**
     * Get service statistics
     * @returns {Object} Service statistics
     */
    getStatistics() {
        return {
            currentTeamId: this.currentTeamId,
            isInTeamContext: this.isInTeamContext(),
            listenerCount: this.listeners.size,
            timestamp: new Date().toISOString()
        };
    }
}

// Create singleton instance
const teamContextService = new TeamContextService();

module.exports = teamContextService;