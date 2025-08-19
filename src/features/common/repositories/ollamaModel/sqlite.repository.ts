/**
 * Ollama Model SQLite Repository
 * 
 * Manages Ollama model metadata including installation status and model information.
 * This repository handles the local SQLite database operations for Ollama models.
 */

// TypeScript errors suppressed during migration
import type { 
  OllamaModel, 
  NewOllamaModel, 
  OllamaModelUpdate,
  BaseRepository,
  RepositoryResult,
  RepositoryError,
  QueryOptions,
  PaginatedResult
} from '@mindstream/types';
import { 
  createNotFoundError, 
  createValidationError, 
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types';

const sqliteClient = require('../../services/sqliteClient').default;

/**
 * Ollama Model repository interface extending base repository
 */
export interface OllamaModelRepository extends BaseRepository<OllamaModel, NewOllamaModel, OllamaModelUpdate> {
  getAllModels(): Promise<OllamaModel[]>;
  getModel(name: string): Promise<OllamaModel | null>;
  upsertModel(model: Omit<NewOllamaModel, 'installed' | 'installing'> & { 
    installed?: boolean; 
    installing?: boolean; 
  }): Promise<RepositoryResult<void>>;
  updateInstallStatus(name: string, installed: boolean, installing?: boolean): Promise<RepositoryResult<{ changes: number }>>;
  initializeDefaultModels(): Promise<RepositoryResult<void>>;
  deleteModel(name: string): Promise<RepositoryResult<{ changes: number }>>;
  getInstalledModels(): Promise<OllamaModel[]>;
  getInstallingModels(): Promise<OllamaModel[]>;
}

/**
 * Get all Ollama models from the database
 */
async function getAllModels(): Promise<OllamaModel[]> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM ollama_models ORDER BY name';
    
    const models = db.prepare(query).all() || [];
    return models.map(convertRowToModel);
  }, 'getAllModels');
}

/**
 * Get a specific model by name
 */
async function getModel(name: string): Promise<OllamaModel | null> {
  if (!name || typeof name !== 'string') {
    throw createValidationError('Model name is required and must be a string', 'name', name);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM ollama_models WHERE name = ?';
    
    const row = db.prepare(query).get(name);
    return row ? convertRowToModel(row) : null;
  }, 'getModel');
}

/**
 * Create or update a model entry
 */
async function upsertModel(model: Omit<NewOllamaModel, 'installed' | 'installing'> & { 
  installed?: boolean; 
  installing?: boolean; 
}): Promise<RepositoryResult<void>> {
  if (!model.name || typeof model.name !== 'string') {
    return {
      success: false,
      error: createValidationError('Model name is required and must be a string', 'name', model.name)
    };
  }

  if (!model.size || typeof model.size !== 'string') {
    return {
      success: false,
      error: createValidationError('Model size is required and must be a string', 'size', model.size)
    };
  }

  try {
    await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const query = `
        INSERT INTO ollama_models (name, size, installed, installing)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(name) DO UPDATE SET 
          size = excluded.size,
          installed = excluded.installed,
          installing = excluded.installing
      `;
      
      db.prepare(query).run(
        model.name, 
        model.size, 
        model.installed ? 1 : 0, 
        model.installing ? 1 : 0
      );
    }, 'upsertModel');

    return { success: true, data: undefined };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'upsertModel') : createValidationError('Unknown error occurred')
    };
  }
}

/**
 * Update installation status for a model
 */
async function updateInstallStatus(
  name: string, 
  installed: boolean, 
  installing: boolean = false
): Promise<RepositoryResult<{ changes: number }>> {
  if (!name || typeof name !== 'string') {
    return {
      success: false,
      error: createValidationError('Model name is required and must be a string', 'name', name)
    };
  }

  try {
    const result = await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const query = 'UPDATE ollama_models SET installed = ?, installing = ? WHERE name = ?';
      
      const updateResult = db.prepare(query).run(installed ? 1 : 0, installing ? 1 : 0, name);
      return { changes: updateResult.changes };
    }, 'updateInstallStatus');

    return { success: true, data: result };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'updateInstallStatus') : createValidationError('Unknown error occurred')
    };
  }
}

/**
 * Initialize default models - maintains compatibility but uses dynamic detection
 */
async function initializeDefaultModels(): Promise<RepositoryResult<void>> {
  try {
    // Default models are now detected dynamically from Ollama installation
    // This function maintains compatibility but doesn't hardcode any models
    console.log('[OllamaModel Repository] Default models initialization skipped - using dynamic detection');
    return { success: true, data: undefined };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'initializeDefaultModels') : createValidationError('Unknown error occurred')
    };
  }
}

/**
 * Delete a model entry
 */
async function deleteModel(name: string): Promise<RepositoryResult<{ changes: number }>> {
  if (!name || typeof name !== 'string') {
    return {
      success: false,
      error: createValidationError('Model name is required and must be a string', 'name', name)
    };
  }

  try {
    const result = await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const query = 'DELETE FROM ollama_models WHERE name = ?';
      
      const deleteResult = db.prepare(query).run(name);
      return { changes: deleteResult.changes };
    }, 'deleteModel');

    return { success: true, data: result };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'deleteModel') : createValidationError('Unknown error occurred')
    };
  }
}

/**
 * Get installed models
 */
async function getInstalledModels(): Promise<OllamaModel[]> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM ollama_models WHERE installed = 1 ORDER BY name';
    
    const models = db.prepare(query).all() || [];
    return models.map(convertRowToModel);
  }, 'getInstalledModels');
}

/**
 * Get models currently being installed
 */
async function getInstallingModels(): Promise<OllamaModel[]> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM ollama_models WHERE installing = 1 ORDER BY name';
    
    const models = db.prepare(query).all() || [];
    return models.map(convertRowToModel);
  }, 'getInstallingModels');
}

/**
 * Base repository methods - not used for Ollama models but required by interface
 */
async function findById(id: string): Promise<OllamaModel | null> {
  return getModel(id);
}

async function findMany(options?: QueryOptions): Promise<PaginatedResult<OllamaModel>> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    
    // Build query with options
    let query = 'SELECT * FROM ollama_models';
    let countQuery = 'SELECT COUNT(*) as total FROM ollama_models';
    const values: any[] = [];
    const countValues: any[] = [];
    
    // Add WHERE clause if provided
    if (options?.where && Object.keys(options.where).length > 0) {
      const conditions = Object.keys(options.where).map((key) => {
        values.push(options.where![key]);
        countValues.push(options.where![key]);
        return `${key} = ?`;
      });
      const whereClause = ' WHERE ' + conditions.join(' AND ');
      query += whereClause;
      countQuery += whereClause;
    }
    
    // Add ORDER BY if provided
    if (options?.orderBy) {
      const direction = options.orderDirection || 'ASC';
      query += ` ORDER BY ${options.orderBy} ${direction}`;
    } else {
      query += ' ORDER BY name ASC';
    }
    
    // Add LIMIT and OFFSET
    const limit = options?.limit || 50;
    const offset = options?.offset || 0;
    query += ` LIMIT ? OFFSET ?`;
    values.push(limit, offset);
    
    // Execute queries
    const models = db.prepare(query).all(values) || [];
    const totalResult = db.prepare(countQuery).get(countValues);
    const total = totalResult?.total || 0;
    
    return {
      data: models.map(convertRowToModel),
      meta: {
        total,
        offset,
        limit,
        hasMore: offset + models.length < total
      }
    };
  }, 'OllamaModel.findMany');
}

async function create(data: NewOllamaModel): Promise<OllamaModel> {
  // Convert number fields to boolean for upsertModel
  const convertedData = {
    ...data,
    installed: data.installed !== undefined ? Boolean(data.installed) : undefined,
    installing: data.installing !== undefined ? Boolean(data.installing) : undefined
  };
  const result = await upsertModel(convertedData);
  if (!result.success) {
    throw (result as { success: false; error: RepositoryError }).error;
  }
  
  const model = await getModel(data.name);
  if (!model) {
    throw createNotFoundError('OllamaModel', data.name);
  }
  
  return model;
}

async function update(id: string, data: OllamaModelUpdate): Promise<OllamaModel> {
  const existingModel = await getModel(id);
  if (!existingModel) {
    throw createNotFoundError('OllamaModel', id);
  }

  const updateData = {
    name: id,
    size: data.size || existingModel.size,
    installed: data.installed !== undefined ? Boolean(data.installed) : Boolean(existingModel.installed),
    installing: data.installing !== undefined ? Boolean(data.installing) : Boolean(existingModel.installing)
  };

  const result = await upsertModel(updateData);
  if (!result.success) {
    throw (result as { success: false; error: RepositoryError }).error;
  }

  const updatedModel = await getModel(id);
  if (!updatedModel) {
    throw createNotFoundError('OllamaModel', id);
  }

  return updatedModel;
}

async function remove(id: string): Promise<void> {
  const result = await deleteModel(id);
  if (!result.success) {
    throw (result as { success: false; error: RepositoryError }).error;
  }

  if (result.data.changes === 0) {
    throw createNotFoundError('OllamaModel', id);
  }
}

// Alias for BaseRepository interface compatibility
async function deleteMethod(id: string): Promise<boolean> {
  try {
    const result = await deleteModel(id);
    if (!result.success) {
      return false;
    }
    return result.data.changes > 0;
  } catch (error) {
    return false;
  }
}

async function exists(id: string): Promise<boolean> {
  return withErrorHandling(async () => {
    const model = await getModel(id);
    return model !== null;
  }, 'OllamaModel.exists');
}

async function count(where?: Record<string, unknown>): Promise<number> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    let query = 'SELECT COUNT(*) as count FROM ollama_models';
    const values: any[] = [];
    
    if (where && Object.keys(where).length > 0) {
      const conditions = Object.keys(where).map((key, index) => {
        values.push(where[key]);
        return `${key} = ?`;
      });
      query += ' WHERE ' + conditions.join(' AND ');
    }
    
    const result = db.prepare(query).get(values);
    return result?.count || 0;
  }, 'OllamaModel.count');
}

/**
 * Convert database row to OllamaModel type
 */
function convertRowToModel(row: any): OllamaModel {
  return {
    name: row.name,
    size: row.size,
    installed: row.installed ? 1 : 0,
    installing: row.installing ? 1 : 0
  };
}

// Export the repository implementation
const ollamaModelRepository: OllamaModelRepository = {
  // Base repository methods
  findById,
  findMany,
  create,
  update,
  delete: deleteMethod,
  exists,
  count,
  
  // Ollama-specific methods
  getAllModels,
  getModel,
  upsertModel,
  updateInstallStatus,
  initializeDefaultModels,
  deleteModel,
  getInstalledModels,
  getInstallingModels
};

export default ollamaModelRepository;