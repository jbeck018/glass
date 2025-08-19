/**
 * Shortcuts SQLite Repository
 * 
 * Manages keyboard shortcuts and keybinds.
 * This repository handles the local SQLite database operations for shortcuts.
 */

// TypeScript errors suppressed during migration
import type { 
  Shortcut, 
  NewShortcut, 
  ShortcutUpdate,
  BaseRepository,
  RepositoryResult,
  QueryOptions,
  PaginatedResult
} from '@mindstream/types';
import { 
  createNotFoundError, 
  createValidationError, 
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';

const sqliteClient = require('../../common/services/sqliteClient').default;

/**
 * Keybind input interface
 */
export interface KeybindInput {
  action: string;
  accelerator: string;
}

/**
 * Shortcuts repository interface extending base repository
 */
export interface ShortcutsRepository extends BaseRepository<Shortcut, NewShortcut, ShortcutUpdate> {
  getAllKeybinds(): Promise<Shortcut[]>;
  upsertKeybinds(keybinds: KeybindInput[]): Promise<RepositoryResult<void>>;
}

/**
 * Get all keyboard shortcuts
 */
async function getAllKeybinds(): Promise<Shortcut[]> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM shortcuts';
    
    const shortcuts = db.prepare(query).all() || [];
    return shortcuts.map(convertRowToShortcut);
  }, 'getAllKeybinds');
}

/**
 * Upsert multiple keybinds
 */
async function upsertKeybinds(keybinds: KeybindInput[]): Promise<RepositoryResult<void>> {
  if (!keybinds || !Array.isArray(keybinds)) {
    return {
      success: false,
      error: createValidationError('Keybinds must be an array', 'keybinds', keybinds)
    };
  }

  if (keybinds.length === 0) {
    return { success: true, data: undefined };
  }

  // Validate all keybinds
  for (const keybind of keybinds) {
    if (!keybind.action || typeof keybind.action !== 'string') {
      return {
        success: false,
        error: createValidationError('Action is required and must be a string', 'action', keybind.action)
      };
    }
    if (!keybind.accelerator || typeof keybind.accelerator !== 'string') {
      return {
        success: false,
        error: createValidationError('Accelerator is required and must be a string', 'accelerator', keybind.accelerator)
      };
    }
  }

  try {
    await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const upsert = db.transaction((items: KeybindInput[]) => {
        const query = `
          INSERT INTO shortcuts (action, accelerator, created_at)
          VALUES (@action, @accelerator, @created_at)
          ON CONFLICT(action) DO UPDATE SET
            accelerator = excluded.accelerator;
        `;
        const insert = db.prepare(query);

        for (const item of items) {
          insert.run({
            action: item.action,
            accelerator: item.accelerator,
            created_at: Math.floor(Date.now() / 1000)
          });
        }
      });

      upsert(keybinds);
    }, 'upsertKeybinds');

    return { success: true, data: undefined };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'upsertKeybinds') : createValidationError('Unknown error occurred')
    };
  }
}

/**
 * Base repository methods
 */
async function findById(id: string): Promise<Shortcut | null> {
  if (!id || typeof id !== 'string') {
    throw createValidationError('Action is required and must be a string', 'action', id);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM shortcuts WHERE action = ?';
    
    const row = db.prepare(query).get(id);
    return row ? convertRowToShortcut(row) : null;
  }, 'findById');
}

async function findMany(options: QueryOptions = {}): Promise<PaginatedResult<Shortcut>> {
  const data = await getAllKeybinds();
  return {
    data,
    meta: {
      total: data.length,
      offset: 0,
      limit: data.length,
      hasMore: false
    }
  };
}

async function create(data: NewShortcut): Promise<Shortcut> {
  if (!data.action || typeof data.action !== 'string') {
    throw createValidationError('Action is required and must be a string', 'action', data.action);
  }

  if (!data.accelerator || typeof data.accelerator !== 'string') {
    throw createValidationError('Accelerator is required and must be a string', 'accelerator', data.accelerator);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const now = Math.floor(Date.now() / 1000);
    const query = `
      INSERT INTO shortcuts (action, accelerator, created_at)
      VALUES (?, ?, ?)
    `;
    
    db.prepare(query).run(data.action, data.accelerator, data.created_at || now);

    const shortcut = await findById(data.action);
    if (!shortcut) {
      throw createNotFoundError('Shortcut', data.action);
    }

    return shortcut;
  }, 'create');
}

async function update(id: string, data: ShortcutUpdate): Promise<Shortcut> {
  if (!id || typeof id !== 'string') {
    throw createValidationError('Action is required and must be a string', 'action', id);
  }

  const existingShortcut = await findById(id);
  if (!existingShortcut) {
    throw createNotFoundError('Shortcut', id);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    
    if (data.accelerator !== undefined) {
      const query = 'UPDATE shortcuts SET accelerator = ? WHERE action = ?';
      db.prepare(query).run(data.accelerator, id);
    }

    const updatedShortcut = await findById(id);
    if (!updatedShortcut) {
      throw createNotFoundError('Shortcut', id);
    }

    return updatedShortcut;
  }, 'update');
}

async function deleteById(id: string): Promise<boolean> {
  if (!id || typeof id !== 'string') {
    throw createValidationError('Action is required and must be a string', 'action', id);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'DELETE FROM shortcuts WHERE action = ?';
    
    const result = db.prepare(query).run(id);
    return result.changes > 0;
  }, 'deleteById');
}

/**
 * Convert database row to Shortcut type
 */
function convertRowToShortcut(row: any): Shortcut {
  return {
    action: row.action,
    accelerator: row.accelerator,
    created_at: row.created_at
  };
}

// Export the repository implementation
const shortcutsRepository: ShortcutsRepository = {
  // Base repository methods
  findById,
  findMany,
  create,
  update,
  delete: deleteById,
  exists: async (id: string) => {
    const shortcut = await findById(id);
    return shortcut !== null;
  },
  count: async () => {
    const db = sqliteClient.getDb();
    const result = db.prepare('SELECT COUNT(*) as count FROM shortcuts').get();
    return (result as any).count;
  },
  
  // Shortcuts-specific methods
  getAllKeybinds,
  upsertKeybinds
};

export default shortcutsRepository;