const sqliteRepository = require('./sqlite.repository');
const firebaseRepository = require('./firebase.repository');
const SupabaseSessionRepository = require('../supabase/sessionRepository');
const { supabaseClient } = require('../../services/supabaseClient');

let authService = null;
let supabaseRepository = null;

// Database provider constants
const DB_PROVIDERS = {
    SQLITE: 'sqlite',
    FIREBASE: 'firebase',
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
    } else if (provider === DB_PROVIDERS.FIREBASE) {
        return DB_PROVIDERS.FIREBASE;
    } else if (provider === DB_PROVIDERS.SQLITE) {
        return DB_PROVIDERS.SQLITE;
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
            console.warn('[SessionRepository] Supabase configured but not available, falling back to SQLite');
            return sqliteRepository;
        }
        
        if (!supabaseRepository) {
            supabaseRepository = new SupabaseSessionRepository();
        }
        return supabaseRepository;
    } else if (configuredProvider === DB_PROVIDERS.FIREBASE) {
        return firebaseRepository;
    } else if (configuredProvider === DB_PROVIDERS.SQLITE) {
        return sqliteRepository;
    }
    
    // Auto-detection logic (existing behavior)
    if (!authService) {
        // Fallback or error if authService is not set, to prevent crashes.
        // During initial load, it might not be set, so we default to sqlite.
        return sqliteRepository;
    }
    
    const user = authService.getCurrentUser();
    if (user && user.isLoggedIn) {
        // During migration period, check if we should use Supabase
        const useSupabase = process.env.MINDSTREAM_USE_SUPABASE === 'true' || 
                           process.env.MINDSTREAM_MIGRATION_PHASE === 'supabase';
        
        if (useSupabase) {
            // Check if Supabase is actually available
            if (!supabaseClient.isAvailable()) {
                console.warn('[SessionRepository] Supabase migration enabled but Supabase not available, using Firebase');
                return firebaseRepository;
            }
            
            if (!supabaseRepository) {
                supabaseRepository = new SupabaseSessionRepository();
            }
            return supabaseRepository;
        } else {
            return firebaseRepository;
        }
    }
    
    return sqliteRepository;
}

// The adapter layer that injects the UID
const sessionRepositoryAdapter = {
    setAuthService, // Expose the setter

    getById: (id) => getBaseRepository().getById(id),
    
    create: (type = 'ask') => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().create(uid, type);
    },
    
    getAllByUserId: () => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().getAllByUserId(uid);
    },

    updateTitle: (id, title) => getBaseRepository().updateTitle(id, title),
    
    deleteWithRelatedData: (id) => getBaseRepository().deleteWithRelatedData(id),

    end: (id) => getBaseRepository().end(id),

    updateType: (id, type) => getBaseRepository().updateType(id, type),

    touch: (id) => getBaseRepository().touch(id),

    getOrCreateActive: (requestedType = 'ask') => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().getOrCreateActive(uid, requestedType);
    },

    endAllActiveSessions: () => {
        const uid = authService.getCurrentUserId();
        return getBaseRepository().endAllActiveSessions(uid);
    },
};

module.exports = sessionRepositoryAdapter; 