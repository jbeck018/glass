/**
 * Permission SQLite Repository
 * Handles permission-related database operations with type safety
 */

// TypeScript errors suppressed during migration
import type { Permission } from '@mindstream/types';
import sqliteClient from '../../services/sqliteClient';

/**
 * Permission repository interface
 */
export interface PermissionRepository {
  markKeychainCompleted(uid: string): Promise<void>;
  checkKeychainCompleted(uid: string): Promise<boolean>;
  getPermission(uid: string): Promise<Permission | null>;
  updatePermission(uid: string, updates: Partial<Permission>): Promise<Permission>;
  deletePermission(uid: string): Promise<boolean>;
}

/**
 * Mark keychain setup as completed for a user
 */
async function markKeychainCompleted(uid: string): Promise<void> {
  try {
    await sqliteClient.query(
      'INSERT OR REPLACE INTO permissions (uid, keychain_completed) VALUES (?, 1)',
      [uid]
    );
    console.log(`[PermissionRepository] Marked keychain completed for user: ${uid}`);
  } catch (error) {
    console.error('[PermissionRepository] Error marking keychain completed:', error);
    throw new Error(`Failed to mark keychain completed for user ${uid}: ${(error as Error).message}`);
  }
}

/**
 * Check if keychain setup is completed for a user
 */
async function checkKeychainCompleted(uid: string): Promise<boolean> {
  try {
    const rows = await sqliteClient.query(
      'SELECT keychain_completed FROM permissions WHERE uid = ?', 
      [uid]
    ) as Permission[];
    
    const isCompleted = rows.length > 0 && rows[0].keychain_completed === 1;
    console.log(`[PermissionRepository] Keychain completed status for ${uid}: ${isCompleted}`);
    return isCompleted;
  } catch (error) {
    console.error('[PermissionRepository] Error checking keychain completed:', error);
    return false;
  }
}

/**
 * Get permission record for a user
 */
async function getPermission(uid: string): Promise<Permission | null> {
  try {
    const rows = await sqliteClient.query(
      'SELECT * FROM permissions WHERE uid = ?',
      [uid]
    ) as Permission[];
    
    return rows.length > 0 ? rows[0] : null;
  } catch (error) {
    console.error('[PermissionRepository] Error getting permission:', error);
    throw new Error(`Failed to get permission for user ${uid}: ${(error as Error).message}`);
  }
}

/**
 * Update permission record for a user
 */
async function updatePermission(uid: string, updates: Partial<Permission>): Promise<Permission> {
  try {
    // Get current permission or create default
    let permission = await getPermission(uid);
    
    if (!permission) {
      permission = {
        uid,
        keychain_completed: 0
      };
    }

    // Apply updates
    const updatedPermission = { ...permission, ...updates };

    // Save to database
    await sqliteClient.query(
      'INSERT OR REPLACE INTO permissions (uid, keychain_completed) VALUES (?, ?)',
      [updatedPermission.uid, updatedPermission.keychain_completed ? 1 : 0]
    );

    console.log(`[PermissionRepository] Updated permission for user: ${uid}`);
    return updatedPermission;
  } catch (error) {
    console.error('[PermissionRepository] Error updating permission:', error);
    throw new Error(`Failed to update permission for user ${uid}: ${(error as Error).message}`);
  }
}

/**
 * Delete permission record for a user
 */
async function deletePermission(uid: string): Promise<boolean> {
  try {
    const result = await sqliteClient.query(
      'DELETE FROM permissions WHERE uid = ?',
      [uid]
    );

    console.log(`[PermissionRepository] Deleted permission for user: ${uid}`);
    return true;
  } catch (error) {
    console.error('[PermissionRepository] Error deleting permission:', error);
    return false;
  }
}

/**
 * Initialize permissions for a new user
 */
async function initializeUserPermissions(uid: string): Promise<Permission> {
  try {
    const permission: Permission = {
      uid,
      keychain_completed: 0
    };

    await sqliteClient.query(
      'INSERT OR IGNORE INTO permissions (uid, keychain_completed) VALUES (?, ?)',
      [permission.uid, permission.keychain_completed]
    );

    console.log(`[PermissionRepository] Initialized permissions for user: ${uid}`);
    return permission;
  } catch (error) {
    console.error('[PermissionRepository] Error initializing permissions:', error);
    throw new Error(`Failed to initialize permissions for user ${uid}: ${(error as Error).message}`);
  }
}

/**
 * Get all users with specific permission status
 */
async function getUsersByKeychainStatus(completed: boolean): Promise<Permission[]> {
  try {
    const rows = await sqliteClient.query(
      'SELECT * FROM permissions WHERE keychain_completed = ?',
      [completed ? 1 : 0]
    ) as Permission[];

    return rows;
  } catch (error) {
    console.error('[PermissionRepository] Error getting users by keychain status:', error);
    throw new Error(`Failed to get users by keychain status: ${(error as Error).message}`);
  }
}

/**
 * Check if user exists in permissions table
 */
async function userExists(uid: string): Promise<boolean> {
  try {
    const rows = await sqliteClient.query(
      'SELECT uid FROM permissions WHERE uid = ?',
      [uid]
    ) as { uid: string }[];

    return rows.length > 0;
  } catch (error) {
    console.error('[PermissionRepository] Error checking user existence:', error);
    return false;
  }
}

/**
 * Get permission statistics
 */
async function getPermissionStatistics(): Promise<{
  totalUsers: number;
  keychainCompletedUsers: number;
  keychainPendingUsers: number;
}> {
  try {
    const totalResult = await sqliteClient.query(
      'SELECT COUNT(*) as count FROM permissions'
    ) as { count: number }[];

    const completedResult = await sqliteClient.query(
      'SELECT COUNT(*) as count FROM permissions WHERE keychain_completed = 1'
    ) as { count: number }[];

    const totalUsers = totalResult[0]?.count || 0;
    const keychainCompletedUsers = completedResult[0]?.count || 0;

    return {
      totalUsers,
      keychainCompletedUsers,
      keychainPendingUsers: totalUsers - keychainCompletedUsers
    };
  } catch (error) {
    console.error('[PermissionRepository] Error getting permission statistics:', error);
    throw new Error(`Failed to get permission statistics: ${(error as Error).message}`);
  }
}

// Repository implementation
const permissionRepository: PermissionRepository = {
  markKeychainCompleted,
  checkKeychainCompleted,
  getPermission,
  updatePermission,
  deletePermission
};

// Export all functions for individual use
export {
  markKeychainCompleted,
  checkKeychainCompleted,
  getPermission,
  updatePermission,
  deletePermission,
  initializeUserPermissions,
  getUsersByKeychainStatus,
  userExists,
  getPermissionStatistics
};

// Export default repository
export default permissionRepository;