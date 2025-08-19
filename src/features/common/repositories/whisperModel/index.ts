/**
 * Whisper Model Repository
 * 
 * Manages Whisper model metadata including installation status and model information.
 * This repository extends the base model repository functionality.
 */

// TypeScript errors suppressed during migration
import type { 
  WhisperModel, 
  NewWhisperModel, 
  WhisperModelUpdate,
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
import { randomUUID } from 'crypto';

const sqliteClient = require('../../services/sqliteClient').default;

/**
 * Available model information interface
 */
export interface AvailableModelInfo {
  name: string;
  size: string;
}

/**
 * Available models map type
 */
export type AvailableModels = Record<string, AvailableModelInfo>;

/**
 * Whisper Model repository interface extending base repository
 */
export interface WhisperModelRepository extends BaseRepository<WhisperModel, NewWhisperModel, WhisperModelUpdate> {
  initializeModels(availableModels: AvailableModels): Promise<void>;
  getInstalledModels(): Promise<WhisperModel[]>;
  setInstalled(modelId: string, installed?: boolean): Promise<RepositoryResult<void>>;
  setInstalling(modelId: string, installing?: boolean): Promise<RepositoryResult<void>>;
  isInstalled(modelId: string): Promise<boolean>;
  isInstalling(modelId: string): Promise<boolean>;
  getAll(): Promise<WhisperModel[]>;
}

/**
 * Initialize models from available models list
 */
async function initializeModels(availableModels: AvailableModels): Promise<void> {
  if (!availableModels || typeof availableModels !== 'object') {
    throw createValidationError('Available models is required and must be an object', 'availableModels', availableModels);
  }

  return withErrorHandling(async () => {
    const existingModels = await getAll();
    const existingIds = new Set(existingModels.map(m => m.id));
    
    for (const [modelId, modelInfo] of Object.entries(availableModels)) {
      if (!existingIds.has(modelId)) {
        await create({
          id: modelId,
          name: modelInfo.name,
          size: modelInfo.size,
          installed: 0,
          installing: 0
        });
      }
    }
  }, 'initializeModels');
}

/**
 * Get all models from the database
 */
async function getAll(): Promise<WhisperModel[]> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM whisper_models ORDER BY name';
    
    const models = db.prepare(query).all() || [];
    return models.map(convertRowToModel);
  }, 'getAll');
}

/**
 * Get installed models only
 */
async function getInstalledModels(): Promise<WhisperModel[]> {
  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM whisper_models WHERE installed = 1 ORDER BY name';
    
    const models = db.prepare(query).all() || [];
    return models.map(convertRowToModel);
  }, 'getInstalledModels');
}

/**
 * Set model installation status
 */
async function setInstalled(modelId: string, installed: boolean = true): Promise<RepositoryResult<void>> {
  if (!modelId || typeof modelId !== 'string') {
    return {
      success: false,
      error: createValidationError('Model ID is required and must be a string', 'modelId', modelId)
    };
  }

  try {
    await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const query = 'UPDATE whisper_models SET installed = ?, installing = 0 WHERE id = ?';
      const result = db.prepare(query).run(installed ? 1 : 0, modelId);
      
      if (result.changes === 0) {
        throw createNotFoundError('WhisperModel', modelId);
      }
    }, 'setInstalled');

    return { success: true, data: undefined };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'setInstalled') : createValidationError('Unknown error occurred')
    };
  }
}

/**
 * Set model installing status
 */
async function setInstalling(modelId: string, installing: boolean = true): Promise<RepositoryResult<void>> {
  if (!modelId || typeof modelId !== 'string') {
    return {
      success: false,
      error: createValidationError('Model ID is required and must be a string', 'modelId', modelId)
    };
  }

  try {
    await withErrorHandling(async () => {
      const db = sqliteClient.getDb();
      const query = 'UPDATE whisper_models SET installing = ? WHERE id = ?';
      const result = db.prepare(query).run(installing ? 1 : 0, modelId);
      
      if (result.changes === 0) {
        throw createNotFoundError('WhisperModel', modelId);
      }
    }, 'setInstalling');

    return { success: true, data: undefined };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? convertDatabaseError(error, 'setInstalling') : createValidationError('Unknown error occurred')
    };
  }
}

/**
 * Check if model is installed
 */
async function isInstalled(modelId: string): Promise<boolean> {
  if (!modelId || typeof modelId !== 'string') {
    throw createValidationError('Model ID is required and must be a string', 'modelId', modelId);
  }

  return withErrorHandling(async () => {
    const model = await findById(modelId);
    return model ? Boolean(model.installed) : false;
  }, 'isInstalled');
}

/**
 * Check if model is currently installing
 */
async function isInstalling(modelId: string): Promise<boolean> {
  if (!modelId || typeof modelId !== 'string') {
    throw createValidationError('Model ID is required and must be a string', 'modelId', modelId);
  }

  return withErrorHandling(async () => {
    const model = await findById(modelId);
    return model ? Boolean(model.installing) : false;
  }, 'isInstalling');
}

/**
 * Base repository methods
 */
async function findById(id: string): Promise<WhisperModel | null> {
  if (!id || typeof id !== 'string') {
    throw createValidationError('Model ID is required and must be a string', 'id', id);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'SELECT * FROM whisper_models WHERE id = ?';
    
    const row = db.prepare(query).get(id);
    return row ? convertRowToModel(row) : null;
  }, 'findById');
}

async function findMany(options: QueryOptions = {}): Promise<PaginatedResult<WhisperModel>> {
  const data = await getAll();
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

async function create(data: NewWhisperModel): Promise<WhisperModel> {
  if (!data.id || typeof data.id !== 'string') {
    throw createValidationError('Model ID is required and must be a string', 'id', data.id);
  }

  if (!data.name || typeof data.name !== 'string') {
    throw createValidationError('Model name is required and must be a string', 'name', data.name);
  }

  if (!data.size || typeof data.size !== 'string') {
    throw createValidationError('Model size is required and must be a string', 'size', data.size);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = `
      INSERT INTO whisper_models (id, name, size, installed, installing)
      VALUES (?, ?, ?, ?, ?)
    `;
    
    db.prepare(query).run(
      data.id,
      data.name,
      data.size,
      data.installed || 0,
      data.installing || 0
    );

    const model = await findById(data.id);
    if (!model) {
      throw createNotFoundError('WhisperModel', data.id);
    }

    return model;
  }, 'create');
}

async function update(id: string, data: WhisperModelUpdate): Promise<WhisperModel> {
  if (!id || typeof id !== 'string') {
    throw createValidationError('Model ID is required and must be a string', 'id', id);
  }

  const existingModel = await findById(id);
  if (!existingModel) {
    throw createNotFoundError('WhisperModel', id);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    
    const updates: string[] = [];
    const values: any[] = [];

    if (data.name !== undefined) {
      updates.push('name = ?');
      values.push(data.name);
    }
    if (data.size !== undefined) {
      updates.push('size = ?');
      values.push(data.size);
    }
    if (data.installed !== undefined) {
      updates.push('installed = ?');
      values.push(data.installed ? 1 : 0);
    }
    if (data.installing !== undefined) {
      updates.push('installing = ?');
      values.push(data.installing ? 1 : 0);
    }

    values.push(id);

    const query = `UPDATE whisper_models SET ${updates.join(', ')} WHERE id = ?`;
    db.prepare(query).run(...values);

    const updatedModel = await findById(id);
    if (!updatedModel) {
      throw createNotFoundError('WhisperModel', id);
    }

    return updatedModel;
  }, 'update');
}

async function remove(id: string): Promise<boolean> {
  if (!id || typeof id !== 'string') {
    throw createValidationError('Model ID is required and must be a string', 'id', id);
  }

  return withErrorHandling(async () => {
    const db = sqliteClient.getDb();
    const query = 'DELETE FROM whisper_models WHERE id = ?';
    
    const result = db.prepare(query).run(id);
    return result.changes > 0;
  }, 'remove');
}

/**
 * Convert database row to WhisperModel type
 */
function convertRowToModel(row: any): WhisperModel {
  return {
    id: row.id,
    name: row.name,
    size: row.size,
    installed: row.installed ? 1 : 0,
    installing: row.installing ? 1 : 0
  };
}

// Export the repository implementation
const whisperModelRepository: WhisperModelRepository = {
  // Base repository methods
  findById,
  findMany,
  create,
  update,
  delete: remove,
  exists: async (id: string) => (await findById(id)) !== null,
  count: async () => (await getAll()).length,
  
  // Whisper-specific methods
  initializeModels,
  getInstalledModels,
  setInstalled,
  setInstalling,
  isInstalled,
  isInstalling,
  getAll
};

export default whisperModelRepository;