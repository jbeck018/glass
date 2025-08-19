import { EventEmitter } from 'events';
import Store from 'electron-store';

const { PROVIDERS, getProviderClass } = require('../ai/factory');
const encryptionService = require('./encryptionService').default;
const providerSettingsRepository = require('../repositories/providerSettings');
const authService = require('./authService').default;
const ollamaModelRepository = require('../repositories/ollamaModel');

/**
 * Model type for AI operations
 */
export type ModelType = 'llm' | 'stt';

/**
 * Provider identifier
 */
export type ProviderId = string;

/**
 * Model identifier
 */
export type ModelId = string;

/**
 * API validation result
 */
export interface ValidationResult {
  success: boolean;
  error?: string;
}

/**
 * Selected models state
 */
export interface SelectedModels {
  llm: ModelId | null;
  stt: ModelId | null;
}

/**
 * API keys mapping
 */
export interface ApiKeysMap {
  [provider: string]: string | null;
}

/**
 * Current model info
 */
export interface CurrentModelInfo {
  provider: ProviderId;
  model: ModelId;
  apiKey: string;
}

/**
 * Available model info
 */
export interface AvailableModel {
  id: ModelId;
  name: string;
}

/**
 * Live state of the model service
 */
export interface LiveState {
  apiKeys: ApiKeysMap;
  selectedModels: SelectedModels;
}

/**
 * Provider configuration
 */
export interface ProviderConfig {
  [provider: string]: {
    llmModels?: AvailableModel[];
    sttModels?: AvailableModel[];
    [key: string]: any;
  };
}

/**
 * Legacy user data structure for migration
 */
interface LegacyUserData {
  apiKeys?: { [provider: string]: string };
  selectedModels?: {
    llm?: ModelId;
    stt?: ModelId;
  };
}

/**
 * User model selections from old database schema
 */
interface UserModelSelections {
  uid: string;
  llm_model?: ModelId;
  stt_model?: ModelId;
}

/**
 * SQL query result interface
 */
interface SQLQueryResult {
  uid: string;
  llm_model?: string;
  stt_model?: string;
}

/**
 * Database table existence check result
 */
interface TableExistenceResult {
  name: string;
}

/**
 * LocalAI state change information
 */
interface LocalAIState {
  installed: boolean;
  running: boolean;
  [key: string]: any;
}

/**
 * Manages AI model state, API keys, and provider configurations
 */
class ModelStateService extends EventEmitter {
  private authService: any;
  private store: Store;

  constructor() {
    super();
    this.authService = authService;
    // electron-store is only used for legacy data migration
    this.store = new Store({ name: 'pickle-glass-model-state' });
  }

  /**
   * Initializes the model state service
   */
  async initialize(): Promise<void> {
    console.log('[ModelStateService] Initializing one-time setup...');
    await this._initializeEncryption();
    await this._runMigrations();
    this.setupLocalAIStateSync();
    await this._autoSelectAvailableModels([], true);
    console.log('[ModelStateService] One-time setup complete.');
  }

  /**
   * Initializes encryption for API keys if encrypted keys are detected
   */
  private async _initializeEncryption(): Promise<void> {
    try {
      const rows = await providerSettingsRepository.getRawApiKeys();
      if (rows.some((r: any) => r.api_key && encryptionService.looksEncrypted(r.api_key))) {
        console.log('[ModelStateService] Encrypted keys detected, initializing encryption...');
        const userIdForMigration = this.authService.getCurrentUserId();
        await encryptionService.initializeKey(userIdForMigration);
      } else {
        console.log('[ModelStateService] No encrypted keys detected, skipping encryption initialization.');
      }
    } catch (err: any) {
      console.warn('[ModelStateService] Error while checking encrypted keys:', err.message);
    }
  }

  /**
   * Runs data migrations from legacy storage formats
   */
  private async _runMigrations(): Promise<void> {
    console.log('[ModelStateService] Checking for data migrations...');
    const userId = this.authService.getCurrentUserId();
    
    // Migrate from user_model_selections table
    try {
      const sqliteClient = require('./sqliteClient').default;
      const db = sqliteClient.getDb();
      const tableExists = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='user_model_selections'").get() as TableExistenceResult | undefined;
      
      if (tableExists) {
        const selections = db.prepare('SELECT * FROM user_model_selections WHERE uid = ?').get(userId) as UserModelSelections | undefined;
        if (selections) {
          console.log('[ModelStateService] Migrating from user_model_selections table...');
          if (selections.llm_model) {
            const llmProvider = this.getProviderForModel(selections.llm_model, 'llm');
            if (llmProvider) {
              await this.setSelectedModel('llm', selections.llm_model);
            }
          }
          if (selections.stt_model) {
            const sttProvider = this.getProviderForModel(selections.stt_model, 'stt');
            if (sttProvider) {
              await this.setSelectedModel('stt', selections.stt_model);
            }
          }
          db.prepare('DROP TABLE user_model_selections').run();
          console.log('[ModelStateService] user_model_selections migration complete.');
        }
      }
    } catch (error) {
      console.error('[ModelStateService] user_model_selections migration failed:', error);
    }

    // Migrate from electron-store
    try {
      const legacyData = this.store.get(`users.${userId}`) as LegacyUserData | undefined;
      if (legacyData && legacyData.apiKeys) {
        console.log('[ModelStateService] Migrating from electron-store...');
        for (const [provider, apiKey] of Object.entries(legacyData.apiKeys)) {
          if (apiKey && PROVIDERS[provider]) {
            await this.setApiKey(provider, apiKey);
          }
        }
        if (legacyData.selectedModels?.llm) {
          await this.setSelectedModel('llm', legacyData.selectedModels.llm);
        }
        if (legacyData.selectedModels?.stt) {
          await this.setSelectedModel('stt', legacyData.selectedModels.stt);
        }
        this.store.delete(`users.${userId}`);
        console.log('[ModelStateService] electron-store migration complete.');
      }
    } catch (error) {
      console.error('[ModelStateService] electron-store migration failed:', error);
    }
  }
  
  /**
   * Sets up synchronization with LocalAI state changes
   */
  setupLocalAIStateSync(): void {
    const localAIManager = require('./localAIManager');
    localAIManager.on('state-changed', (service: string, status: LocalAIState) => {
      this.handleLocalAIStateChange(service, status);
    });
  }

  /**
   * Handles LocalAI state changes
   */
  async handleLocalAIStateChange(service: string, state: LocalAIState): Promise<void> {
    console.log(`[ModelStateService] LocalAI state changed: ${service}`, state);
    if (!state.installed || !state.running) {
      const types: ModelType[] = service === 'ollama' ? ['llm'] : service === 'whisper' ? ['stt'] : [];
      await this._autoSelectAvailableModels(types);
    }
    this.emit('state-updated', await this.getLiveState());
  }

  /**
   * Gets the current live state of API keys and selected models
   */
  async getLiveState(): Promise<LiveState> {
    const providerSettings = await providerSettingsRepository.getAll();
    const apiKeys: ApiKeysMap = {};
    Object.keys(PROVIDERS).forEach(provider => {
      const setting = providerSettings.find((s: any) => s.provider === provider);
      apiKeys[provider] = setting?.api_key || null;
    });

    const activeSettings = await providerSettingsRepository.getActiveSettings();
    const selectedModels: SelectedModels = {
      llm: activeSettings.llm?.selected_llm_model || null,
      stt: activeSettings.stt?.selected_stt_model || null
    };
    
    return { apiKeys, selectedModels };
  }

  /**
   * Automatically selects available models when current selections are invalid
   */
  private async _autoSelectAvailableModels(forceReselectionForTypes: ModelType[] = [], isInitialBoot: boolean = false): Promise<void> {
    console.log(`[ModelStateService] Running auto-selection. Force re-selection for: [${forceReselectionForTypes.join(', ')}]`);
    const { apiKeys, selectedModels } = await this.getLiveState();
    const types: ModelType[] = ['llm', 'stt'];

    for (const type of types) {
      const currentModelId = selectedModels[type];
      let isCurrentModelValid = false;
      const forceReselection = forceReselectionForTypes.includes(type);

      if (currentModelId && !forceReselection) {
        const provider = this.getProviderForModel(currentModelId, type);
        const apiKey = provider ? apiKeys[provider] : null;
        if (provider && apiKey) {
          isCurrentModelValid = true;
        }
      }

      if (!isCurrentModelValid) {
        console.log(`[ModelStateService] No valid ${type.toUpperCase()} model selected or selection forced. Finding an alternative...`);
        const availableModels = await this.getAvailableModels(type);
        if (availableModels.length > 0) {
          const apiModel = availableModels.find(model => {
            const provider = this.getProviderForModel(model.id, type);
            return provider && provider !== 'ollama' && provider !== 'whisper';
          });
          const newModel = apiModel || availableModels[0];
          await this.setSelectedModel(type, newModel.id);
          console.log(`[ModelStateService] Auto-selected ${type.toUpperCase()} model: ${newModel.id}`);
        } else {
          await providerSettingsRepository.setActiveProvider(null, type);
          if (!isInitialBoot) {
             this.emit('state-updated', await this.getLiveState());
          }
        }
      }
    }
  }
  
  /**
   * Sets the Firebase virtual key for authenticated users
   */
  async setFirebaseVirtualKey(virtualKey: string | null): Promise<void> {
    console.log(`[ModelStateService] Setting Firebase virtual key.`);

    // Check if openai-glass key was previously configured
    const previousSettings = await providerSettingsRepository.getByProvider('openai-glass');
    const wasPreviouslyConfigured = !!previousSettings?.api_key;

    // Always update with the new virtual key
    await this.setApiKey('openai-glass', virtualKey);

    if (virtualKey) {
      // Only force model changes on first-time setup (initial login)
      if (!wasPreviouslyConfigured) {
        console.log('[ModelStateService] First-time setup for openai-glass, setting default models.');
        const llmModel = PROVIDERS['openai-glass']?.llmModels[0];
        const sttModel = PROVIDERS['openai-glass']?.sttModels[0];
        if (llmModel) await this.setSelectedModel('llm', llmModel.id);
        if (sttModel) await this.setSelectedModel('stt', sttModel.id);
      } else {
        console.log('[ModelStateService] openai-glass key updated, but respecting user\'s existing model selection.');
      }
    } else {
      // On logout, only switch models if currently using openai-glass
      const selected = await this.getSelectedModels();
      const llmProvider = selected.llm ? this.getProviderForModel(selected.llm, 'llm') : null;
      const sttProvider = selected.stt ? this.getProviderForModel(selected.stt, 'stt') : null;
      
      const typesToReselect: ModelType[] = [];
      if (llmProvider === 'openai-glass') typesToReselect.push('llm');
      if (sttProvider === 'openai-glass') typesToReselect.push('stt');

      if (typesToReselect.length > 0) {
        console.log('[ModelStateService] Logged out, re-selecting models for:', typesToReselect.join(', '));
        await this._autoSelectAvailableModels(typesToReselect);
      }
    }
  }

  /**
   * Sets an API key for a provider
   */
  async setApiKey(provider: ProviderId, key: string | null): Promise<ValidationResult> {
    console.log(`[ModelStateService] setApiKey for ${provider}`);
    if (!provider) {
      throw new Error('Provider is required');
    }

    // Skip validation for openai-glass as it uses internal auth keys
    if (provider !== 'openai-glass') {
      const validationResult = await this.validateApiKey(provider, key);
      if (!validationResult.success) {
        console.warn(`[ModelStateService] API key validation failed for ${provider}: ${validationResult.error}`);
        return validationResult;
      }
    }

    const finalKey = (provider === 'ollama' || provider === 'whisper') ? 'local' : key;
    const existingSettings = await providerSettingsRepository.getByProvider(provider) || {};
    await providerSettingsRepository.upsert(provider, { ...existingSettings, api_key: finalKey });
    
    // Auto-select models since a key was added/changed
    await this._autoSelectAvailableModels([]);
    
    this.emit('state-updated', await this.getLiveState());
    this.emit('settings-updated');
    return { success: true };
  }

  /**
   * Gets all API keys (excluding internal openai-glass)
   */
  async getAllApiKeys(): Promise<ApiKeysMap> {
    const allSettings = await providerSettingsRepository.getAll();
    const apiKeys: ApiKeysMap = {};
    allSettings.forEach((s: any) => {
      if (s.provider !== 'openai-glass') {
        apiKeys[s.provider] = s.api_key;
      }
    });
    return apiKeys;
  }

  /**
   * Removes an API key for a provider
   */
  async removeApiKey(provider: ProviderId): Promise<boolean> {
    const setting = await providerSettingsRepository.getByProvider(provider);
    if (setting && setting.api_key) {
      await providerSettingsRepository.upsert(provider, { ...setting, api_key: null });
      await this._autoSelectAvailableModels(['llm', 'stt']);
      this.emit('state-updated', await this.getLiveState());
      this.emit('settings-updated');
      return true;
    }
    return false;
  }

  /**
   * Checks if user is logged in with Firebase
   */
  isLoggedInWithFirebase(): boolean {
    return this.authService.getCurrentUser().isLoggedIn;
  }

  /**
   * Checks if at least one valid API key is configured
   */
  async hasValidApiKey(): Promise<boolean> {
    if (this.isLoggedInWithFirebase()) return true;
    
    const allSettings = await providerSettingsRepository.getAll();
    return allSettings.some((s: any) => s.api_key && s.api_key.trim().length > 0);
  }

  /**
   * Gets the provider for a given model ID and type
   */
  getProviderForModel(arg1: ModelId | ModelType, arg2?: ModelType | ModelId): ProviderId | null {
    // Compatibility: support both (type, modelId) old order and (modelId, type) new order
    let type: ModelType, modelId: ModelId;
    if (arg1 === 'llm' || arg1 === 'stt') {
      type = arg1;
      modelId = arg2 as ModelId;
    } else {
      modelId = arg1;
      type = arg2 as ModelType;
    }
    if (!modelId || !type) return null;
    
    for (const providerId in PROVIDERS) {
      const models = type === 'llm' ? PROVIDERS[providerId].llmModels : PROVIDERS[providerId].sttModels;
      if (models && models.some((m: AvailableModel) => m.id === modelId)) {
        return providerId;
      }
    }
    if (type === 'llm') {
      const installedModels = ollamaModelRepository.getInstalledModels();
      if (installedModels.some((m: any) => m.name === modelId)) return 'ollama';
    }
    return null;
  }

  /**
   * Gets currently selected models
   */
  async getSelectedModels(): Promise<SelectedModels> {
    const active = await providerSettingsRepository.getActiveSettings();
    return {
      llm: active.llm?.selected_llm_model || null,
      stt: active.stt?.selected_stt_model || null,
    };
  }
  
  /**
   * Sets the selected model for a given type
   */
  async setSelectedModel(type: ModelType, modelId: ModelId): Promise<boolean> {
    const provider = this.getProviderForModel(modelId, type);
    if (!provider) {
      console.warn(`[ModelStateService] No provider found for model ${modelId}`);
      return false;
    }

    const existingSettings = await providerSettingsRepository.getByProvider(provider) || {};
    const newSettings = { ...existingSettings };

    if (type === 'llm') {
      newSettings.selected_llm_model = modelId;
    } else {
      newSettings.selected_stt_model = modelId;
    }
    
    await providerSettingsRepository.upsert(provider, newSettings);
    await providerSettingsRepository.setActiveProvider(provider, type);
    
    console.log(`[ModelStateService] Selected ${type} model: ${modelId} (provider: ${provider})`);
    
    if (type === 'llm' && provider === 'ollama') {
      require('./localAIManager').warmUpModel(modelId).catch((err: any) => console.warn(err));
    }
    
    this.emit('state-updated', await this.getLiveState());
    this.emit('settings-updated');
    return true;
  }

  /**
   * Gets available models for a given type
   */
  async getAvailableModels(type: ModelType): Promise<AvailableModel[]> {
    const allSettings = await providerSettingsRepository.getAll();
    const available: AvailableModel[] = [];
    const modelListKey = type === 'llm' ? 'llmModels' : 'sttModels';

    for (const setting of allSettings) {
      if (!setting.api_key) continue;

      const providerId = setting.provider;
      if (providerId === 'ollama' && type === 'llm') {
        const installed = ollamaModelRepository.getInstalledModels();
        available.push(...installed.map((m: any) => ({ id: m.name, name: m.name })));
      } else if (PROVIDERS[providerId]?.[modelListKey]) {
        available.push(...PROVIDERS[providerId][modelListKey]);
      }
    }
    return [...new Map(available.map(item => [item.id, item])).values()];
  }

  /**
   * Gets current model information for a type
   */
  async getCurrentModelInfo(type: ModelType): Promise<CurrentModelInfo | null> {
    const activeSetting = await providerSettingsRepository.getActiveProvider(type);
    if (!activeSetting) return null;
    
    const model = type === 'llm' ? activeSetting.selected_llm_model : activeSetting.selected_stt_model;
    if (!model) return null;

    return {
      provider: activeSetting.provider,
      model: model,
      apiKey: activeSetting.api_key,
    };
  }

  /**
   * Validates an API key for a provider
   */
  async validateApiKey(provider: ProviderId, key: string | null): Promise<ValidationResult> {
    if (!key || (key.trim() === '' && provider !== 'ollama' && provider !== 'whisper')) {
      return { success: false, error: 'API key cannot be empty.' };
    }
    const ProviderClass = getProviderClass(provider);
    if (!ProviderClass || typeof ProviderClass.validateApiKey !== 'function') {
      return { success: true };
    }
    try {
      return await ProviderClass.validateApiKey(key);
    } catch (error) {
      return { success: false, error: 'An unexpected error occurred during validation.' };
    }
  }

  /**
   * Gets provider configuration without handlers
   */
  getProviderConfig(): ProviderConfig {
    const config: ProviderConfig = {};
    for (const key in PROVIDERS) {
      const { handler, ...rest } = PROVIDERS[key];
      config[key] = rest;
    }
    return config;
  }
  
  /**
   * Handles API key removal with UI state updates
   */
  async handleRemoveApiKey(provider: ProviderId): Promise<boolean> {
    const success = await this.removeApiKey(provider);
    if (success) {
      const selectedModels = await this.getSelectedModels();
      if (!selectedModels.llm && !selectedModels.stt) {
        this.emit('force-show-apikey-header');
      }
    }
    return success;
  }

  /*-------------- Compatibility Helpers --------------*/
  
  /**
   * Compatibility method for key validation
   */
  async handleValidateKey(provider: ProviderId, key: string): Promise<ValidationResult> {
    return await this.setApiKey(provider, key);
  }

  /**
   * Compatibility method for model selection
   */
  async handleSetSelectedModel(type: ModelType, modelId: ModelId): Promise<boolean> {
    return await this.setSelectedModel(type, modelId);
  }

  /**
   * Checks if providers are configured for both LLM and STT
   */
  async areProvidersConfigured(): Promise<boolean> {
    if (this.isLoggedInWithFirebase()) return true;
    
    const allSettings = await providerSettingsRepository.getAll();
    const apiKeyMap: { [provider: string]: string } = {};
    allSettings.forEach((s: any) => apiKeyMap[s.provider] = s.api_key);
    
    // LLM
    const hasLlmKey = Object.entries(apiKeyMap).some(([provider, key]) => {
      if (!key) return false;
      if (provider === 'whisper') return false; // whisper has no LLM
      return PROVIDERS[provider]?.llmModels?.length > 0;
    });
    
    // STT
    const hasSttKey = Object.entries(apiKeyMap).some(([provider, key]) => {
      if (!key) return false;
      if (provider === 'ollama') return false; // ollama has no STT
      return PROVIDERS[provider]?.sttModels?.length > 0 || provider === 'whisper';
    });
    
    return hasLlmKey && hasSttKey;
  }
}

const modelStateService = new ModelStateService();

export default modelStateService;
module.exports = modelStateService;
