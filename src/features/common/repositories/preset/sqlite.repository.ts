/**
 * Preset SQLite Repository
 * Handles prompt preset operations with type safety
 */

// TypeScript errors suppressed during migration
import { randomUUID } from 'crypto';
import type { PromptPreset, SyncState } from '@mindstream/types';
import sqliteClient from '../../services/sqliteClient';

// Create preset parameters interface
export interface CreatePresetParams {
  uid: string;
  title: string;
  prompt: string;
}

// Update preset parameters interface
export interface UpdatePresetParams {
  title?: string;
  prompt?: string;
}

// Create result interface
export interface CreateResult {
  id: string;
}

// Update result interface
export interface UpdateResult {
  changes: number;
}

// Delete result interface
export interface DeleteResult {
  changes: number;
}

/**
 * Preset Repository Interface
 */
export interface PresetRepository {
  getPresets(uid: string): Promise<PromptPreset[]>;
  getPresetTemplates(): Promise<PromptPreset[]>;
  create(params: CreatePresetParams): Promise<CreateResult>;
  update(id: string, params: UpdatePresetParams, uid: string): Promise<UpdateResult>;
  delete(id: string, uid: string): Promise<DeleteResult>;
  getById(id: string): Promise<PromptPreset | null>;
  getUserPresets(uid: string): Promise<PromptPreset[]>;
  markSynced(id: string): Promise<void>;
  getDirtyPresets(): Promise<PromptPreset[]>;
}

/**
 * Get all presets for a user (including default templates)
 */
async function getPresets(uid: string): Promise<PromptPreset[]> {
  try {
    const db = sqliteClient.getDb();
    const query = `
        SELECT * FROM prompt_presets 
        WHERE uid = ? OR is_default = 1 
        ORDER BY is_default DESC, title ASC
    `;
    
    const results = db.prepare(query).all(uid) as PromptPreset[];
    console.log(`[PresetRepository] Retrieved ${results.length} presets for user: ${uid}`);
    return results;
  } catch (error) {
    console.error('[PresetRepository] Failed to get presets:', error);
    throw new Error(`Failed to get presets for user ${uid}: ${(error as Error).message}`);
  }
}

/**
 * Get default preset templates (system-wide presets)
 */
async function getPresetTemplates(): Promise<PromptPreset[]> {
  try {
    const db = sqliteClient.getDb();
    const query = `
        SELECT * FROM prompt_presets 
        WHERE is_default = 1 
        ORDER BY title ASC
    `;
    
    const results = db.prepare(query).all() as PromptPreset[];
    console.log(`[PresetRepository] Retrieved ${results.length} preset templates`);
    return results;
  } catch (error) {
    console.error('[PresetRepository] Failed to get preset templates:', error);
    throw new Error(`Failed to get preset templates: ${(error as Error).message}`);
  }
}

/**
 * Create a new preset for a user
 */
async function create(params: CreatePresetParams): Promise<CreateResult> {
  try {
    const db = sqliteClient.getDb();
    const presetId = randomUUID();
    const now = Math.floor(Date.now() / 1000);
    const query = `
        INSERT INTO prompt_presets (id, uid, title, prompt, is_default, created_at, sync_state) 
        VALUES (?, ?, ?, ?, 0, ?, 'dirty')
    `;
    
    db.prepare(query).run(presetId, params.uid, params.title, params.prompt, now);
    
    console.log(`[PresetRepository] Created preset ${presetId} for user: ${params.uid}`);
    return { id: presetId };
  } catch (error) {
    console.error('[PresetRepository] Failed to create preset:', error);
    throw new Error(`Failed to create preset: ${(error as Error).message}`);
  }
}

/**
 * Update an existing preset
 */
async function update(id: string, params: UpdatePresetParams, uid: string): Promise<UpdateResult> {
  try {
    const db = sqliteClient.getDb();
    
    // Build dynamic query based on provided parameters
    const updateFields: string[] = [];
    const values: any[] = [];
    
    if (params.title !== undefined) {
      updateFields.push('title = ?');
      values.push(params.title);
    }
    
    if (params.prompt !== undefined) {
      updateFields.push('prompt = ?');
      values.push(params.prompt);
    }
    
    if (updateFields.length === 0) {
      throw new Error('No fields to update');
    }
    
    // Always mark as dirty when updating
    updateFields.push('sync_state = ?');
    values.push('dirty');
    
    // Add WHERE clause parameters
    values.push(id, uid);
    
    const query = `
        UPDATE prompt_presets 
        SET ${updateFields.join(', ')} 
        WHERE id = ? AND uid = ? AND is_default = 0
    `;

    const result = db.prepare(query).run(...values);
    
    if (result.changes === 0) {
      throw new Error("Preset not found or permission denied");
    }
    
    console.log(`[PresetRepository] Updated preset ${id} for user: ${uid}`);
    return { changes: result.changes };
  } catch (error) {
    console.error('[PresetRepository] Failed to update preset:', error);
    throw new Error(`Failed to update preset ${id}: ${(error as Error).message}`);
  }
}

/**
 * Delete a preset
 */
async function deletePreset(id: string, uid: string): Promise<DeleteResult> {
  try {
    const db = sqliteClient.getDb();
    const query = `DELETE FROM prompt_presets WHERE id = ? AND uid = ? AND is_default = 0`;

    const result = db.prepare(query).run(id, uid);
    
    if (result.changes === 0) {
      throw new Error("Preset not found or permission denied");
    }
    
    console.log(`[PresetRepository] Deleted preset ${id} for user: ${uid}`);
    return { changes: result.changes };
  } catch (error) {
    console.error('[PresetRepository] Failed to delete preset:', error);
    throw new Error(`Failed to delete preset ${id}: ${(error as Error).message}`);
  }
}

/**
 * Get preset by ID
 */
async function getById(id: string): Promise<PromptPreset | null> {
  try {
    const db = sqliteClient.getDb();
    const query = `SELECT * FROM prompt_presets WHERE id = ?`;
    
    const result = db.prepare(query).get(id) as PromptPreset | undefined;
    return result || null;
  } catch (error) {
    console.error('[PresetRepository] Failed to get preset by ID:', error);
    throw new Error(`Failed to get preset ${id}: ${(error as Error).message}`);
  }
}

/**
 * Get only user-created presets (excluding default templates)
 */
async function getUserPresets(uid: string): Promise<PromptPreset[]> {
  try {
    const db = sqliteClient.getDb();
    const query = `
        SELECT * FROM prompt_presets 
        WHERE uid = ? AND is_default = 0 
        ORDER BY title ASC
    `;
    
    const results = db.prepare(query).all(uid) as PromptPreset[];
    console.log(`[PresetRepository] Retrieved ${results.length} user presets for: ${uid}`);
    return results;
  } catch (error) {
    console.error('[PresetRepository] Failed to get user presets:', error);
    throw new Error(`Failed to get user presets for ${uid}: ${(error as Error).message}`);
  }
}

/**
 * Mark preset as synced (clean sync state)
 */
async function markSynced(id: string): Promise<void> {
  try {
    const db = sqliteClient.getDb();
    const query = `UPDATE prompt_presets SET sync_state = 'clean' WHERE id = ?`;
    
    const result = db.prepare(query).run(id);
    
    if (result.changes === 0) {
      console.warn(`[PresetRepository] No preset found to mark as synced: ${id}`);
    } else {
      console.log(`[PresetRepository] Marked preset ${id} as synced`);
    }
  } catch (error) {
    console.error('[PresetRepository] Failed to mark preset as synced:', error);
    throw new Error(`Failed to mark preset ${id} as synced: ${(error as Error).message}`);
  }
}

/**
 * Get all presets that need to be synced (dirty state)
 */
async function getDirtyPresets(): Promise<PromptPreset[]> {
  try {
    const db = sqliteClient.getDb();
    const query = `
        SELECT * FROM prompt_presets 
        WHERE sync_state = 'dirty' AND is_default = 0
        ORDER BY created_at ASC
    `;
    
    const results = db.prepare(query).all() as PromptPreset[];
    console.log(`[PresetRepository] Found ${results.length} dirty presets`);
    return results;
  } catch (error) {
    console.error('[PresetRepository] Failed to get dirty presets:', error);
    throw new Error(`Failed to get dirty presets: ${(error as Error).message}`);
  }
}

/**
 * Update sync state for a preset
 */
async function updateSyncState(id: string, syncState: SyncState): Promise<void> {
  try {
    const db = sqliteClient.getDb();
    const query = `UPDATE prompt_presets SET sync_state = ? WHERE id = ?`;
    
    const result = db.prepare(query).run(syncState, id);
    
    if (result.changes === 0) {
      console.warn(`[PresetRepository] No preset found to update sync state: ${id}`);
    } else {
      console.log(`[PresetRepository] Updated sync state for preset ${id} to: ${syncState}`);
    }
  } catch (error) {
    console.error('[PresetRepository] Failed to update sync state:', error);
    throw new Error(`Failed to update sync state for preset ${id}: ${(error as Error).message}`);
  }
}

/**
 * Count presets by user
 */
async function countByUser(uid: string): Promise<number> {
  try {
    const db = sqliteClient.getDb();
    const query = `SELECT COUNT(*) as count FROM prompt_presets WHERE uid = ? AND is_default = 0`;
    
    const result = db.prepare(query).get(uid) as { count: number };
    return result.count;
  } catch (error) {
    console.error('[PresetRepository] Failed to count user presets:', error);
    throw new Error(`Failed to count presets for user ${uid}: ${(error as Error).message}`);
  }
}

/**
 * Search presets by title or content
 */
async function search(uid: string, searchTerm: string): Promise<PromptPreset[]> {
  try {
    const db = sqliteClient.getDb();
    const query = `
        SELECT * FROM prompt_presets 
        WHERE (uid = ? OR is_default = 1) 
        AND (title LIKE ? OR prompt LIKE ?)
        ORDER BY is_default DESC, title ASC
    `;
    
    const searchPattern = `%${searchTerm}%`;
    const results = db.prepare(query).all(uid, searchPattern, searchPattern) as PromptPreset[];
    
    console.log(`[PresetRepository] Found ${results.length} presets matching "${searchTerm}"`);
    return results;
  } catch (error) {
    console.error('[PresetRepository] Failed to search presets:', error);
    throw new Error(`Failed to search presets: ${(error as Error).message}`);
  }
}

/**
 * Get preset statistics
 */
async function getStatistics(): Promise<{
  totalPresets: number;
  userPresets: number;
  defaultTemplates: number;
  dirtyPresets: number;
}> {
  try {
    const db = sqliteClient.getDb();
    
    const totalResult = db.prepare('SELECT COUNT(*) as count FROM prompt_presets').get() as { count: number };
    const userResult = db.prepare('SELECT COUNT(*) as count FROM prompt_presets WHERE is_default = 0').get() as { count: number };
    const defaultResult = db.prepare('SELECT COUNT(*) as count FROM prompt_presets WHERE is_default = 1').get() as { count: number };
    const dirtyResult = db.prepare('SELECT COUNT(*) as count FROM prompt_presets WHERE sync_state = "dirty"').get() as { count: number };
    
    return {
      totalPresets: totalResult.count,
      userPresets: userResult.count,
      defaultTemplates: defaultResult.count,
      dirtyPresets: dirtyResult.count
    };
  } catch (error) {
    console.error('[PresetRepository] Failed to get statistics:', error);
    throw new Error(`Failed to get preset statistics: ${(error as Error).message}`);
  }
}

// Repository implementation
const presetRepository: PresetRepository = {
  getPresets,
  getPresetTemplates,
  create,
  update,
  delete: deletePreset,
  getById,
  getUserPresets,
  markSynced,
  getDirtyPresets
};

// Export all functions for individual use
export {
  getPresets,
  getPresetTemplates,
  create,
  update,
  deletePreset as delete,
  getById,
  getUserPresets,
  markSynced,
  getDirtyPresets,
  updateSyncState,
  countByUser,
  search,
  getStatistics
};

// Export default repository
export default presetRepository;