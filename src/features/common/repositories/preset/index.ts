/**
 * Preset Repository Index
 * Provides a unified interface for preset operations
 */

// TypeScript errors suppressed during migration
import sqliteRepository, { type PresetRepository } from './sqlite.repository';

/**
 * Get the appropriate repository implementation
 * Presets are stored locally in SQLite
 */
function getRepository(): PresetRepository {
    return sqliteRepository;
}

/**
 * Preset repository interface with all operations
 */
const presetRepository: PresetRepository = {
    getPresets: (...args) => getRepository().getPresets(...args),
    getPresetTemplates: (...args) => getRepository().getPresetTemplates(...args),
    create: (...args) => getRepository().create(...args),
    update: (...args) => getRepository().update(...args),
    delete: (...args) => getRepository().delete(...args),
    getById: (...args) => getRepository().getById(...args),
    getUserPresets: (...args) => getRepository().getUserPresets(...args),
    markSynced: (...args) => getRepository().markSynced(...args),
    getDirtyPresets: (...args) => getRepository().getDirtyPresets(...args)
};

export default presetRepository;

// Export individual functions for convenience
export const {
    getPresets,
    getPresetTemplates,
    create,
    update,
    delete: deletePreset,
    getById,
    getUserPresets,
    markSynced,
    getDirtyPresets
} = presetRepository;

// Export types
export type { 
    PresetRepository,
    CreatePresetParams,
    UpdatePresetParams,
    CreateResult,
    UpdateResult,
    DeleteResult
} from './sqlite.repository';