/**
 * TrailBase Repositories Index
 * Exports all TrailBase-specific repositories and utilities
 */

const TrailBaseClient = require('./trailbaseClient');
const TrailBaseRepository = require('./baseRepository');
const TeamRepository = require('./teamRepository');
const TeamActivityRepository = require('./teamActivityRepository');
const TeamFeatureFlagsRepository = require('./teamFeatureFlagsRepository');

// Singleton instances for commonly used repositories
let clientInstance = null;
let teamRepoInstance = null;
let activityRepoInstance = null;
let featureFlagsRepoInstance = null;

/**
 * Get shared TrailBase client instance
 * @returns {TrailBaseClient} Client instance
 */
function getTrailBaseClient() {
    if (!clientInstance) {
        clientInstance = new TrailBaseClient();
    }
    return clientInstance;
}

/**
 * Get team repository instance
 * @returns {TeamRepository} Repository instance
 */
function getTeamRepository() {
    if (!teamRepoInstance) {
        teamRepoInstance = new TeamRepository(getTrailBaseClient());
    }
    return teamRepoInstance;
}

/**
 * Get team activity repository instance
 * @returns {TeamActivityRepository} Repository instance
 */
function getTeamActivityRepository() {
    if (!activityRepoInstance) {
        activityRepoInstance = new TeamActivityRepository(getTrailBaseClient());
    }
    return activityRepoInstance;
}

/**
 * Get team feature flags repository instance
 * @returns {TeamFeatureFlagsRepository} Repository instance
 */
function getTeamFeatureFlagsRepository() {
    if (!featureFlagsRepoInstance) {
        featureFlagsRepoInstance = new TeamFeatureFlagsRepository(getTrailBaseClient());
    }
    return featureFlagsRepoInstance;
}

/**
 * Initialize all TrailBase repositories
 * @param {Object} config - Configuration options
 * @returns {Promise<void>}
 */
async function initializeRepositories(config = {}) {
    console.log('[TrailBase] Initializing repositories...');
    
    const client = getTrailBaseClient();
    
    // Apply configuration
    if (config.baseUrl) {
        client.config.baseUrl = config.baseUrl;
    }
    if (config.apiKey) {
        client.config.apiKey = config.apiKey;
    }
    
    // Test connection
    await client.connect();
    
    console.log('[TrailBase] Repositories initialized successfully');
}

/**
 * Close all repository connections
 * @returns {Promise<void>}
 */
async function closeRepositories() {
    console.log('[TrailBase] Closing repository connections...');
    
    if (clientInstance) {
        await clientInstance.close();
        clientInstance = null;
    }
    
    // Reset instances
    teamRepoInstance = null;
    activityRepoInstance = null;
    featureFlagsRepoInstance = null;
    
    console.log('[TrailBase] Repository connections closed');
}

/**
 * Get health status of all repositories
 * @returns {Promise<Object>} Health status
 */
async function getRepositoryHealth() {
    const health = {
        status: 'healthy',
        repositories: {},
        client: null
    };
    
    try {
        const client = getTrailBaseClient();
        health.client = await client.healthCheck();
        
        // Test basic operations for each repository
        const repos = {
            teams: getTeamRepository(),
            activity: getTeamActivityRepository(),
            featureFlags: getTeamFeatureFlagsRepository()
        };
        
        for (const [name, repo] of Object.entries(repos)) {
            try {
                await repo.ensureConnection();
                health.repositories[name] = { status: 'healthy' };
            } catch (error) {
                health.repositories[name] = { 
                    status: 'unhealthy', 
                    error: error.message 
                };
                health.status = 'degraded';
            }
        }
        
    } catch (error) {
        health.status = 'unhealthy';
        health.error = error.message;
    }
    
    return health;
}

/**
 * Create a new repository instance for a custom table
 * @param {string} tableName - Table name
 * @param {boolean} teamScoped - Whether the table is team-scoped
 * @returns {TrailBaseRepository} Repository instance
 */
function createCustomRepository(tableName, teamScoped = true) {
    const repo = new TrailBaseRepository(tableName, getTrailBaseClient());
    repo.teamScoped = teamScoped;
    return repo;
}

module.exports = {
    // Classes
    TrailBaseClient,
    TrailBaseRepository,
    TeamRepository,
    TeamActivityRepository,
    TeamFeatureFlagsRepository,
    
    // Instance getters
    getTrailBaseClient,
    getTeamRepository,
    getTeamActivityRepository,
    getTeamFeatureFlagsRepository,
    
    // Utilities
    initializeRepositories,
    closeRepositories,
    getRepositoryHealth,
    createCustomRepository,
    
    // Factory function for creating repositories with shared client
    createRepository: (tableName, teamScoped = true) => {
        return new TrailBaseRepository(tableName, getTrailBaseClient(), teamScoped);
    }
};