/**
 * Provider Settings Repository Index
 * Provides a unified interface for provider settings operations
 */

// TypeScript errors suppressed during migration
import sqliteRepository, { type ProviderSettingsRepository, type ProviderType } from './sqlite.repository';

/**
 * Get the appropriate repository implementation
 * Provider settings are stored locally in SQLite
 */
function getRepository(): ProviderSettingsRepository {
    return sqliteRepository;
}

/**
 * Provider settings repository interface with all operations
 */
const providerSettingsRepository: ProviderSettingsRepository = {
    getByProvider: (...args) => getRepository().getByProvider(...args),
    getAll: (...args) => getRepository().getAll(...args),
    upsert: (...args) => getRepository().upsert(...args),
    remove: (...args) => getRepository().remove(...args),
    removeAll: (...args) => getRepository().removeAll(...args),
    getActiveProvider: (...args) => getRepository().getActiveProvider(...args),
    setActiveProvider: (...args) => getRepository().setActiveProvider(...args),
    getActiveSettings: (...args) => getRepository().getActiveSettings(...args),
    getRawApiKeys: (...args) => getRepository().getRawApiKeys(...args)
};

export default providerSettingsRepository;

// Export individual functions for convenience
export const {
    getByProvider,
    getAll,
    upsert,
    remove,
    removeAll,
    getActiveProvider,
    setActiveProvider,
    getActiveSettings,
    getRawApiKeys
} = providerSettingsRepository;

// Export types
export type { 
    ProviderSettingsRepository, 
    ProviderType,
    DecryptedProviderSettings,
    ActiveSettings,
    UpsertResult,
    RemoveResult,
    SetActiveResult
} from './sqlite.repository';