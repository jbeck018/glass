/**
 * Ollama Model SQLite Repository
 * 
 * Manages Ollama model metadata including installation status and model information.
 * This repository handles the local SQLite database operations for Ollama models.
 */

import type { 
  OllamaModel, 
  NewOllamaModel, 
  OllamaModelUpdate,
  BaseRepository,
  RepositoryResult 
} from '@mindstream/types';
import { 
  createNotFoundError, 
  createValidationError, 
  withErrorHandling,
  convertDatabaseError
} from '@mindstream/types/repository';

const sqliteClient = require('../../services/sqliteClient');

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

async function findMany(): Promise<OllamaModel[]> {
  return getAllModels();
}

async function create(data: NewOllamaModel): Promise<OllamaModel> {
  const result = await upsertModel(data);
  if (!result.success) {
    throw result.error;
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
    installed: data.installed !== undefined ? data.installed : Boolean(existingModel.installed),
    installing: data.installing !== undefined ? data.installing : Boolean(existingModel.installing)
  };

  const result = await upsertModel(updateData);
  if (!result.success) {
    throw result.error;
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
    throw result.error;
  }

  if (result.data.changes === 0) {
    throw createNotFoundError('OllamaModel', id);
  }
}

/**
 * Convert database row to OllamaModel type
 */
function convertRowToModel(row: any): OllamaModel {
  return {
    name: row.name,
    size: row.size,
    installed: Boolean(row.installed),
    installing: Boolean(row.installing)
  };
}

// Export the repository implementation
const ollamaModelRepository: OllamaModelRepository = {
  // Base repository methods
  findById,
  findMany,
  create,
  update,
  remove,
  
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