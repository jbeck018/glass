/**
 * Provider Settings SQLite Repository
 * Handles AI provider settings with encryption and type safety
 */

// TypeScript errors suppressed during migration
import type { ProviderSettings } from '@mindstream/types';
import sqliteClient from '../../services/sqliteClient';
import encryptionService from '../../services/encryptionService';

// Provider type for active provider management
export type ProviderType = 'llm' | 'stt';

// Provider settings with decrypted API key
export interface DecryptedProviderSettings extends Omit<ProviderSettings, 'api_key'> {
  api_key?: string; // Decrypted
}

// Active settings interface
export interface ActiveSettings {
  llm: DecryptedProviderSettings | null;
  stt: DecryptedProviderSettings | null;
}

// Upsert operation result
export interface UpsertResult {
  changes: number;
}

// Remove operation result
export interface RemoveResult {
  changes: number;
}

// Set active provider result
export interface SetActiveResult {
  success: boolean;
}

/**
 * Provider Settings Repository Interface
 */
export interface ProviderSettingsRepository {
  getByProvider(provider: string): Promise<DecryptedProviderSettings | null>;
  getAll(): Promise<DecryptedProviderSettings[]>;
  upsert(provider: string, settings: Partial<ProviderSettings>): Promise<UpsertResult>;
  remove(provider: string): Promise<RemoveResult>;
  removeAll(): Promise<RemoveResult>;
  getActiveProvider(type: ProviderType): Promise<DecryptedProviderSettings | null>;
  setActiveProvider(provider: string | null, type: ProviderType): Promise<SetActiveResult>;
  getActiveSettings(): Promise<ActiveSettings>;
  getRawApiKeys(): Promise<{ api_key: string | null }[]>;
}

/**
 * Get provider settings by provider name
 */
async function getByProvider(provider: string): Promise<DecryptedProviderSettings | null> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare('SELECT * FROM provider_settings WHERE provider = ?');
    const result = stmt.get(provider) as ProviderSettings | undefined;
    
    if (!result) {
      return null;
    }

    // Decrypt API key if it exists and is encrypted
    const decryptedResult: DecryptedProviderSettings = {
      ...result,
      api_key: result.api_key ?? undefined // Convert null to undefined for proper typing
    };
    
    if (result.api_key && encryptionService.looksEncrypted(result.api_key)) {
      try {
        const decrypted = encryptionService.decrypt(result.api_key);
        decryptedResult.api_key = decrypted ?? undefined;
      } catch (error) {
        console.warn(`[ProviderSettingsRepository] Failed to decrypt API key for ${provider}:`, error);
        decryptedResult.api_key = undefined;
      }
    }
    
    return decryptedResult;
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error getting provider settings:', error);
    throw new Error(`Failed to get settings for provider ${provider}: ${(error as Error).message}`);
  }
}

/**
 * Get all provider settings
 */
async function getAll(): Promise<DecryptedProviderSettings[]> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare('SELECT * FROM provider_settings ORDER BY provider');
    const results = stmt.all() as ProviderSettings[];
    
    return results.map(result => {
      const decryptedResult: DecryptedProviderSettings = {
        ...result,
        api_key: result.api_key ?? undefined // Convert null to undefined for proper typing
      };
      
      if (result.api_key && encryptionService.looksEncrypted(result.api_key)) {
        try {
          const decrypted = encryptionService.decrypt(result.api_key);
          decryptedResult.api_key = decrypted ?? undefined;
        } catch (error) {
          console.warn(`[ProviderSettingsRepository] Failed to decrypt API key for ${result.provider}:`, error);
          decryptedResult.api_key = undefined;
        }
      }
      return decryptedResult;
    });
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error getting all provider settings:', error);
    throw new Error(`Failed to get all provider settings: ${(error as Error).message}`);
  }
}

/**
 * Insert or update provider settings
 */
async function upsert(provider: string, settings: Partial<ProviderSettings>): Promise<UpsertResult> {
  try {
    // Validate: prevent direct setting of active status
    if (settings.is_active_llm || settings.is_active_stt) {
      console.warn('[ProviderSettingsRepository] Warning: is_active_llm/is_active_stt should not be set directly. Use setActiveProvider() instead.');
    }
    
    const db = sqliteClient.getDb();
    
    // Encrypt API key if provided
    let encryptedApiKey = settings.api_key;
    if (settings.api_key && !encryptionService.looksEncrypted(settings.api_key)) {
      try {
        encryptedApiKey = encryptionService.encrypt(settings.api_key);
      } catch (error) {
        console.warn('[ProviderSettingsRepository] Failed to encrypt API key:', error);
        encryptedApiKey = settings.api_key; // Store unencrypted as fallback
      }
    }
    
    // Use SQLite's UPSERT syntax (INSERT ... ON CONFLICT ... DO UPDATE)
    const stmt = db.prepare(`
        INSERT INTO provider_settings (provider, api_key, selected_llm_model, selected_stt_model, is_active_llm, is_active_stt, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(provider) DO UPDATE SET
            api_key = excluded.api_key,
            selected_llm_model = excluded.selected_llm_model,
            selected_stt_model = excluded.selected_stt_model,
            -- is_active_llm and is_active_stt are NOT updated here
            -- Use setActiveProvider() to change active status
            updated_at = excluded.updated_at
    `);
    
    const result = stmt.run(
      provider,
      encryptedApiKey || null,
      settings.selected_llm_model || null,
      settings.selected_stt_model || null,
      0, // is_active_llm - always 0, use setActiveProvider to activate
      0, // is_active_stt - always 0, use setActiveProvider to activate
      settings.created_at || Date.now(),
      settings.updated_at || Date.now()
    );
    
    console.log(`[ProviderSettingsRepository] Upserted settings for provider: ${provider}`);
    return { changes: result.changes };
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error upserting provider settings:', error);
    throw new Error(`Failed to upsert settings for provider ${provider}: ${(error as Error).message}`);
  }
}

/**
 * Remove provider settings
 */
async function remove(provider: string): Promise<RemoveResult> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare('DELETE FROM provider_settings WHERE provider = ?');
    const result = stmt.run(provider);
    
    console.log(`[ProviderSettingsRepository] Removed settings for provider: ${provider}`);
    return { changes: result.changes };
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error removing provider settings:', error);
    throw new Error(`Failed to remove settings for provider ${provider}: ${(error as Error).message}`);
  }
}

/**
 * Remove all provider settings
 */
async function removeAll(): Promise<RemoveResult> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare('DELETE FROM provider_settings');
    const result = stmt.run();
    
    console.log('[ProviderSettingsRepository] Removed all provider settings');
    return { changes: result.changes };
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error removing all provider settings:', error);
    throw new Error(`Failed to remove all provider settings: ${(error as Error).message}`);
  }
}

/**
 * Get raw API keys (for debugging purposes - keys remain encrypted)
 */
async function getRawApiKeys(): Promise<{ api_key: string | null }[]> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare('SELECT api_key FROM provider_settings');
    return stmt.all() as { api_key: string | null }[];
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error getting raw API keys:', error);
    throw new Error(`Failed to get raw API keys: ${(error as Error).message}`);
  }
}

/**
 * Get active provider for a specific type (llm or stt)
 */
async function getActiveProvider(type: ProviderType): Promise<DecryptedProviderSettings | null> {
  try {
    const db = sqliteClient.getDb();
    const column = type === 'llm' ? 'is_active_llm' : 'is_active_stt';
    const stmt = db.prepare(`SELECT * FROM provider_settings WHERE ${column} = 1`);
    const result = stmt.get() as ProviderSettings | undefined;
    
    if (!result) {
      return null;
    }

    // Decrypt API key if it exists and is encrypted
    const decryptedResult: DecryptedProviderSettings = {
      ...result,
      api_key: result.api_key ?? undefined // Convert null to undefined for proper typing
    };
    
    if (result.api_key && encryptionService.looksEncrypted(result.api_key)) {
      try {
        const decrypted = encryptionService.decrypt(result.api_key);
        decryptedResult.api_key = decrypted ?? undefined;
      } catch (error) {
        console.warn(`[ProviderSettingsRepository] Failed to decrypt API key for active ${type} provider:`, error);
        decryptedResult.api_key = undefined;
      }
    }
    
    return decryptedResult;
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error getting active provider:', error);
    throw new Error(`Failed to get active ${type} provider: ${(error as Error).message}`);
  }
}

/**
 * Set active provider for a specific type
 */
async function setActiveProvider(provider: string | null, type: ProviderType): Promise<SetActiveResult> {
  try {
    const db = sqliteClient.getDb();
    const column = type === 'llm' ? 'is_active_llm' : 'is_active_stt';
    
    // Start transaction to ensure only one provider is active
    const transaction = db.transaction(() => {
      // First, deactivate all providers for this type
      const deactivateStmt = db.prepare(`UPDATE provider_settings SET ${column} = 0`);
      deactivateStmt.run();
      
      // Then activate the specified provider if provided
      if (provider) {
        const activateStmt = db.prepare(`UPDATE provider_settings SET ${column} = 1 WHERE provider = ?`);
        const result = activateStmt.run(provider);
        
        if (result.changes === 0) {
          throw new Error(`Provider ${provider} not found`);
        }
      }
    });
    
    transaction();
    
    console.log(`[ProviderSettingsRepository] Set active ${type} provider to: ${provider || 'none'}`);
    return { success: true };
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error setting active provider:', error);
    throw new Error(`Failed to set active ${type} provider to ${provider}: ${(error as Error).message}`);
  }
}

/**
 * Get all active settings (both llm and stt)
 */
async function getActiveSettings(): Promise<ActiveSettings> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare(`
        SELECT * FROM provider_settings 
        WHERE (is_active_llm = 1 OR is_active_stt = 1)
        ORDER BY provider
    `);
    const results = stmt.all() as ProviderSettings[];
    
    // Decrypt API keys and organize by type
    const activeSettings: ActiveSettings = {
      llm: null,
      stt: null
    };
    
    results.forEach(result => {
      const decryptedResult: DecryptedProviderSettings = {
        ...result,
        api_key: result.api_key ?? undefined // Convert null to undefined for proper typing
      };
      
      if (result.api_key && encryptionService.looksEncrypted(result.api_key)) {
        try {
          const decrypted = encryptionService.decrypt(result.api_key);
          decryptedResult.api_key = decrypted ?? undefined;
        } catch (error) {
          console.warn(`[ProviderSettingsRepository] Failed to decrypt API key for ${result.provider}:`, error);
          decryptedResult.api_key = undefined;
        }
      }
      
      if (result.is_active_llm) {
        activeSettings.llm = decryptedResult;
      }
      if (result.is_active_stt) {
        activeSettings.stt = decryptedResult;
      }
    });
    
    return activeSettings;
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error getting active settings:', error);
    throw new Error(`Failed to get active settings: ${(error as Error).message}`);
  }
}

/**
 * Get provider configuration by provider name (without decryption for security)
 */
async function getProviderConfig(provider: string): Promise<Omit<ProviderSettings, 'api_key'> | null> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare('SELECT provider, selected_llm_model, selected_stt_model, is_active_llm, is_active_stt, created_at, updated_at FROM provider_settings WHERE provider = ?');
    const result = stmt.get(provider) as Omit<ProviderSettings, 'api_key'> | undefined;
    
    return result || null;
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error getting provider config:', error);
    throw new Error(`Failed to get config for provider ${provider}: ${(error as Error).message}`);
  }
}

/**
 * Check if provider has API key configured
 */
async function hasApiKey(provider: string): Promise<boolean> {
  try {
    const db = sqliteClient.getDb();
    const stmt = db.prepare('SELECT api_key FROM provider_settings WHERE provider = ? AND api_key IS NOT NULL');
    const result = stmt.get(provider) as { api_key: string } | undefined;
    
    return !!result?.api_key;
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error checking API key:', error);
    return false;
  }
}

/**
 * Get provider statistics
 */
async function getStatistics(): Promise<{
  totalProviders: number;
  providersWithApiKeys: number;
  activeLlmProviders: number;
  activeSttProviders: number;
}> {
  try {
    const db = sqliteClient.getDb();
    
    const totalResult = await db.prepare('SELECT COUNT(*) as count FROM provider_settings').get() as { count: number };
    const withKeysResult = await db.prepare('SELECT COUNT(*) as count FROM provider_settings WHERE api_key IS NOT NULL').get() as { count: number };
    const activeLlmResult = await db.prepare('SELECT COUNT(*) as count FROM provider_settings WHERE is_active_llm = 1').get() as { count: number };
    const activeSttResult = await db.prepare('SELECT COUNT(*) as count FROM provider_settings WHERE is_active_stt = 1').get() as { count: number };
    
    return {
      totalProviders: totalResult.count,
      providersWithApiKeys: withKeysResult.count,
      activeLlmProviders: activeLlmResult.count,
      activeSttProviders: activeSttResult.count
    };
  } catch (error) {
    console.error('[ProviderSettingsRepository] Error getting statistics:', error);
    throw new Error(`Failed to get provider statistics: ${(error as Error).message}`);
  }
}

// Repository implementation
const providerSettingsRepository: ProviderSettingsRepository = {
  getByProvider,
  getAll,
  upsert,
  remove,
  removeAll,
  getActiveProvider,
  setActiveProvider,
  getActiveSettings,
  getRawApiKeys
};

// Export all functions for individual use
export {
  getByProvider,
  getAll,
  upsert,
  remove,
  removeAll,
  getRawApiKeys,
  getActiveProvider,
  setActiveProvider,
  getActiveSettings,
  getProviderConfig,
  hasApiKey,
  getStatistics
};

// Export default repository
export default providerSettingsRepository;