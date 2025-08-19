/**
 * Ollama Model Repository Factory
 * 
 * Provides a unified interface for accessing Ollama model data.
 * Currently only supports SQLite implementation.
 */

// TypeScript errors suppressed during migration
import type { OllamaModelRepository } from './sqlite.repository.js';
import sqliteRepository from './sqlite.repository.js';

// For now, we only use SQLite repository
// In the future, we could add cloud sync support

/**
 * Get the appropriate repository implementation
 */
function getRepository(): OllamaModelRepository {
  return sqliteRepository;
}

/**
 * Repository interface that delegates to the active implementation
 */
export const ollamaModelRepository: OllamaModelRepository = {
  // Base repository methods
  findById: (...args) => getRepository().findById(...args),
  findMany: (...args) => getRepository().findMany(...args),
  create: (...args) => getRepository().create(...args),
  update: (...args) => getRepository().update(...args),
  delete: (...args) => getRepository().delete(...args),
  exists: (...args) => getRepository().exists(...args),
  count: (...args) => getRepository().count(...args),
  
  // Ollama-specific methods
  getAllModels: (...args) => getRepository().getAllModels(...args),
  getModel: (...args) => getRepository().getModel(...args),
  upsertModel: (...args) => getRepository().upsertModel(...args),
  updateInstallStatus: (...args) => getRepository().updateInstallStatus(...args),
  initializeDefaultModels: (...args) => getRepository().initializeDefaultModels(...args),
  deleteModel: (...args) => getRepository().deleteModel(...args),
  getInstalledModels: (...args) => getRepository().getInstalledModels(...args),
  getInstallingModels: (...args) => getRepository().getInstallingModels(...args)
};

export default ollamaModelRepository;