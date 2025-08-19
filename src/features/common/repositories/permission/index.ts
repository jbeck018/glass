/**
 * Permission Repository Index
 * Provides a unified interface for permission operations
 */

// TypeScript errors suppressed during migration
import sqliteRepository, { type PermissionRepository } from './sqlite.repository';

/**
 * Get the appropriate repository implementation
 * This repository is not user-specific, so we always return SQLite
 */
function getRepository(): PermissionRepository {
    return sqliteRepository;
}

/**
 * Permission repository interface with all operations
 */
const permissionRepository: PermissionRepository = {
    markKeychainCompleted: (...args) => getRepository().markKeychainCompleted(...args),
    checkKeychainCompleted: (...args) => getRepository().checkKeychainCompleted(...args),
    getPermission: (...args) => getRepository().getPermission(...args),
    updatePermission: (...args) => getRepository().updatePermission(...args),
    deletePermission: (...args) => getRepository().deletePermission(...args),
};

export default permissionRepository;
module.exports = permissionRepository;

// Export individual functions for convenience
export const {
    markKeychainCompleted,
    checkKeychainCompleted,
    getPermission,
    updatePermission,
    deletePermission
} = permissionRepository;

// Export types
export type { PermissionRepository } from './sqlite.repository';