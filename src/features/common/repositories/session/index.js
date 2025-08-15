const sqliteRepository = require('./sqlite.repository');
const pgliteRepository = require('./pglite.repository');
const SupabaseSessionRepository = require('../supabase/sessionRepository');
const { supabaseClient } = require('../../services/supabaseClient');

let authService = null;
let supabaseRepository = null;

// Database provider constants
const DB_PROVIDERS = {
    SQLITE: 'sqlite',
    PGLITE: 'pglite',
    SUPABASE: 'supabase'
};

function setAuthService(service) {
    authService = service;
}

function getConfiguredProvider() {
    // Check environment variable for database provider preference
    // This allows switching between providers during migration
    const provider = process.env.MINDSTREAM_DB_PROVIDER || 'auto';
    
    if (provider === DB_PROVIDERS.SUPABASE) {
        return DB_PROVIDERS.SUPABASE;
    } else if (provider === DB_PROVIDERS.PGLITE) {
        return DB_PROVIDERS.PGLITE;
    } else if (provider === DB_PROVIDERS.SQLITE) {
        return DB_PROVIDERS.SQLITE;
    }
    
    // Default to PGLite for new installs
    if (provider === 'auto') {
        return process.env.USE_SQLITE === 'true' ? DB_PROVIDERS.SQLITE : DB_PROVIDERS.PGLITE;
    }
    
    // Auto-detection based on auth state
    return 'auto';
}

function getBaseRepository() {
    const configuredProvider = getConfiguredProvider();
    
    // If explicitly configured, use that provider
    if (configuredProvider === DB_PROVIDERS.SUPABASE) {
        // Check if Supabase is actually available
        if (!supabaseClient.isAvailable()) {
            console.warn('[SessionRepository] Supabase configured but not available, falling back to PGLite');
            return pgliteRepository;
        }
        
        if (!supabaseRepository) {
            supabaseRepository = new SupabaseSessionRepository();
        }
        return supabaseRepository;
    } else if (configuredProvider === DB_PROVIDERS.PGLITE) {
        return pgliteRepository;
    } else if (configuredProvider === DB_PROVIDERS.SQLITE) {
        return sqliteRepository;
    }
    
    // Auto-detection logic
    if (!authService) {
        // Fallback during initial load - default to PGLite for new installations
        return pgliteRepository;
    }
    
    const user = authService.getCurrentUser();
    if (user && user.isLoggedIn) {
        // During migration period, check if we should use Supabase
        const useSupabase = process.env.MINDSTREAM_USE_SUPABASE === 'true' || 
                           process.env.MINDSTREAM_MIGRATION_PHASE === 'supabase';
        
        if (useSupabase) {
            // Check if Supabase is actually available
            if (!supabaseClient.isAvailable()) {
                console.warn('[SessionRepository] Supabase migration enabled but Supabase not available, using PGLite');
                return pgliteRepository;
            }
            
            if (!supabaseRepository) {
                supabaseRepository = new SupabaseSessionRepository();
            }
            return supabaseRepository;
        } else {
            // Use PGLite by default instead of SQLite
            return process.env.USE_SQLITE === 'true' ? sqliteRepository : pgliteRepository;
        }
    }
    
    // Default to PGLite for better PostgreSQL compatibility
    return pgliteRepository;
}

// The adapter layer that injects the UID and handles async operations
const sessionRepositoryAdapter = {
    setAuthService, // Expose the setter

    getById: async (id) => {
        const repository = getBaseRepository();
        return await repository.getById(id);
    },
    
    create: async (type = 'ask') => {
        const uid = authService.getCurrentUserId();
        const repository = getBaseRepository();
        return await repository.create(uid, type);
    },
    
    getAllByUserId: async () => {
        const uid = authService.getCurrentUserId();
        const repository = getBaseRepository();
        return await repository.getAllByUserId(uid);
    },

    updateTitle: async (id, title) => {
        const repository = getBaseRepository();
        return await repository.updateTitle(id, title);
    },
    
    deleteWithRelatedData: async (id) => {
        const repository = getBaseRepository();
        return await repository.deleteWithRelatedData(id);
    },

    end: async (id) => {
        const repository = getBaseRepository();
        return await repository.end(id);
    },

    updateType: async (id, type) => {
        const repository = getBaseRepository();
        return await repository.updateType(id, type);
    },

    touch: async (id) => {
        const repository = getBaseRepository();
        return await repository.touch(id);
    },

    getOrCreateActive: async (requestedType = 'ask') => {
        const uid = authService.getCurrentUserId();
        const repository = getBaseRepository();
        return await repository.getOrCreateActive(uid, requestedType);
    },

    endAllActiveSessions: async () => {
        const uid = authService.getCurrentUserId();
        const repository = getBaseRepository();
        return await repository.endAllActiveSessions(uid);
    },
};

module.exports = sessionRepositoryAdapter; 