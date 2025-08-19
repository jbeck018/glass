/**
 * Migrations Index
 * Exports migration runner and utilities with full TypeScript support
 */

import { MigrationRunner, type MigrationRunnerDatabase, type MigrationStatus, type MigrationValidation } from './migrationRunner.js';

/**
 * Migration operation result
 */
export interface MigrationResult {
  /** Whether the operation succeeded */
  success: boolean;
  /** Error message if operation failed */
  error?: string;
  /** Additional context or details */
  details?: any;
}

/**
 * Migration utilities and runner exports
 */
export {
  MigrationRunner,
  type MigrationRunnerDatabase,
  type MigrationStatus,
  type MigrationValidation
};

/**
 * Run migrations on a database connection with full error handling
 * @param db - Database connection implementing MigrationRunnerDatabase interface
 * @returns Promise resolving to migration result
 */
export async function runMigrations(db: MigrationRunnerDatabase): Promise<MigrationResult> {
  try {
    const runner = new MigrationRunner(db);
    const validation = await runner.validateMigrations();
    
    if (!validation.valid) {
      const errorMessage = `Migration validation failed: ${validation.errors.join(', ')}`;
      console.error('[Migrations]', errorMessage);
      return {
        success: false,
        error: errorMessage,
        details: validation.errors
      };
    }
    
    const success = await runner.runMigrations();
    return {
      success,
      details: success ? 'All migrations completed successfully' : 'Migration process completed with issues'
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown migration error';
    console.error('[Migrations] Runtime error:', error);
    return {
      success: false,
      error: errorMessage,
      details: error
    };
  }
}

/**
 * Get migration status with error handling
 * @param db - Database connection
 * @returns Promise resolving to migration status or error result
 */
export async function getStatus(db: MigrationRunnerDatabase): Promise<MigrationResult & { status?: MigrationStatus }> {
  try {
    const runner = new MigrationRunner(db);
    const status = await runner.getStatus();
    return {
      success: true,
      status,
      details: `Database at version ${status.currentVersion}, ${status.pendingCount} pending migrations`
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Failed to get migration status';
    console.error('[Migrations] Status check error:', error);
    return {
      success: false,
      error: errorMessage,
      details: error
    };
  }
}

/**
 * Rollback to specific version with error handling
 * @param db - Database connection
 * @param targetVersion - Target version to rollback to
 * @returns Promise resolving to rollback result
 */
export async function rollbackTo(db: MigrationRunnerDatabase, targetVersion: number): Promise<MigrationResult> {
  try {
    if (!Number.isInteger(targetVersion) || targetVersion < 0) {
      return {
        success: false,
        error: 'Invalid target version. Must be a non-negative integer.',
        details: { targetVersion }
      };
    }

    const runner = new MigrationRunner(db);
    const currentVersion = await runner.getCurrentVersion();
    
    if (targetVersion > currentVersion) {
      return {
        success: false,
        error: `Cannot rollback to version ${targetVersion}. Current version is ${currentVersion}.`,
        details: { targetVersion, currentVersion }
      };
    }

    const success = await runner.rollbackTo(targetVersion);
    return {
      success,
      details: success ? `Successfully rolled back to version ${targetVersion}` : 'Rollback completed with issues'
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Rollback failed';
    console.error('[Migrations] Rollback error:', error);
    return {
      success: false,
      error: errorMessage,
      details: error
    };
  }
}

/**
 * Create new migration template with validation
 * @param name - Migration name (will be sanitized)
 * @returns Migration file path or error result
 */
export function createMigration(name: string): MigrationResult & { filePath?: string } {
  try {
    if (!name || typeof name !== 'string' || name.trim().length === 0) {
      return {
        success: false,
        error: 'Migration name is required and must be a non-empty string',
        details: { providedName: name }
      };
    }

    const sanitizedName = name.trim().replace(/[^a-zA-Z0-9\s]/g, '').substring(0, 50);
    if (sanitizedName.length === 0) {
      return {
        success: false,
        error: 'Migration name contains no valid characters after sanitization',
        details: { originalName: name, sanitizedName }
      };
    }

    const runner = new MigrationRunner(null); // No DB needed for template creation
    const filePath = runner.createMigrationTemplate(sanitizedName);
    
    return {
      success: true,
      filePath,
      details: `Created migration template: ${sanitizedName}`
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Failed to create migration template';
    console.error('[Migrations] Template creation error:', error);
    return {
      success: false,
      error: errorMessage,
      details: error
    };
  }
}

/**
 * Validate migrations without running them
 * @param db - Database connection (optional, for loading migrations only)
 * @returns Promise resolving to validation result
 */
export async function validateMigrations(db?: MigrationRunnerDatabase): Promise<MigrationResult & { validation?: MigrationValidation }> {
  try {
    const runner = new MigrationRunner(db || null);
    const validation = await runner.validateMigrations();
    
    return {
      success: validation.valid,
      validation,
      error: validation.valid ? undefined : `Validation failed: ${validation.errors.join(', ')}`,
      details: validation.valid ? 'All migrations are valid' : validation.errors
    };
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Validation failed';
    console.error('[Migrations] Validation error:', error);
    return {
      success: false,
      error: errorMessage,
      details: error
    };
  }
}

/**
 * Check if database needs migrations
 * @param db - Database connection
 * @returns Promise resolving to whether migrations are needed
 */
export async function needsMigrations(db: MigrationRunnerDatabase): Promise<boolean> {
  try {
    const statusResult = await getStatus(db);
    if (!statusResult.success || !statusResult.status) {
      return false; // Assume no migrations needed if we can't check
    }
    return statusResult.status.pendingCount > 0;
  } catch (error) {
    console.error('[Migrations] Error checking if migrations needed:', error);
    return false;
  }
}

/**
 * Get the current schema version
 * @param db - Database connection
 * @returns Promise resolving to current version number
 */
export async function getCurrentVersion(db: MigrationRunnerDatabase): Promise<number> {
  try {
    const runner = new MigrationRunner(db);
    return await runner.getCurrentVersion();
  } catch (error) {
    console.error('[Migrations] Error getting current version:', error);
    return 0; // Assume version 0 if we can't determine
  }
}

// Re-export types for external use
export type { Migration, MigrationDatabase } from './001_initial_schema.js';
