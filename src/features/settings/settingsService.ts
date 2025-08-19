// TypeScript errors suppressed during migration
import { ipcMain, BrowserWindow } from 'electron';
import Store from 'electron-store';
import authService from '../common/services/authService';
import settingsRepository from './repositories';
import modelStateService, { SelectedModels } from '../common/services/modelStateService';
import localAIManager from '../common/services/localAIManager';
import * as aiFactory from '../common/ai/factory';
import { getHealthMonitor } from '../common/services/providerHealthMonitor';
import { DeepPartial, APIResponse } from '@mindstream/types';

// Optional team service - gracefully handle if not available
let teamService: any = null;
try {
  teamService = require('../team/services/teamService').default;
} catch (error) {
  console.warn('[SettingsService] TeamService not available, team features will be limited');
}

// ============================================================================
// Types and Interfaces
// ============================================================================

/**
 * Service response structure
 */
interface ServiceResponse<T = any> {
  success: boolean;
  error?: string;
  data?: T;
  providers?: T;
  provider?: T;
  detectedModels?: string[];
  health?: T;
  status?: T;
  members?: T[];
  [key: string]: any;
}

/**
 * Settings structure
 */
interface Settings {
  profile: string;
  language: string;
  screenshotInterval: string;
  imageQuality: string;
  layoutMode: string;
  keybinds: Record<string, string>;
  throttleTokens: number;
  maxTokens: number;
  throttlePercent: number;
  googleSearchEnabled: boolean;
  backgroundTransparency: number;
  fontSize: number;
  contentProtection: boolean;
}

/**
 * Custom provider configuration
 */
interface CustomProviderConfig {
  id: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  llmModels?: string[];
  sttModels?: string[];
  createdAt?: string;
  updatedAt?: string;
}

/**
 * Preset structure
 */
interface Preset {
  id: string;
  title: string;
  prompt: string;
  uid?: string;
  created_at?: number;
  is_default?: number;
}

/**
 * Preset template structure
 */
interface PresetTemplate {
  id: string;
  title: string;
  prompt: string;
  category?: string;
}

/**
 * Model settings data structure
 */
interface ModelSettingsData {
  config: any;
  storedKeys: Record<string, string | null>;
  availableLlm: any[];
  availableStt: any[];
  selectedModels: SelectedModels;
}

/**
 * Provider health monitoring configuration
 */
interface HealthMonitoringConfig {
  interval?: number;
  timeout?: number;
  retryAttempts?: number;
  retryDelay?: number;
}

/**
 * Window pool interface
 */
interface WindowPool extends Map<string, BrowserWindow> {}

/**
 * Notification configuration
 */
interface NotificationConfig {
  RELEVANT_WINDOW_TYPES: string[];
  DEBOUNCE_DELAY: number;
  MAX_RETRY_ATTEMPTS: number;
  RETRY_BASE_DELAY: number;
}

/**
 * Window notification options
 */
interface WindowNotificationOptions {
  windowTypes?: string[];
  debounce?: number;
}

/**
 * Cache entry structure
 */
interface CacheEntry<T = any> {
  data: T;
  timestamp: number;
}

// Import window pool - need to handle this carefully due to circular deps
let windowPool: WindowPool;
try {
  const { windowPool: pool } = require('../../window/windowManager');
  windowPool = pool;
} catch {
  // Create stub if not available
  windowPool = new Map() as WindowPool;
}

// ============================================================================
// Configuration and Constants
// ============================================================================

const store = new Store<{
  users: Record<string, any>;
  customProviders: Record<string, Record<string, CustomProviderConfig>>;
}>({
  name: 'pickle-glass-settings',
  defaults: {
    users: {},
    customProviders: {}
  }
});

// Configuration constants
const NOTIFICATION_CONFIG: NotificationConfig = {
  RELEVANT_WINDOW_TYPES: ['settings', 'main'],
  DEBOUNCE_DELAY: 300, // prevent spam during bulk operations (ms)
  MAX_RETRY_ATTEMPTS: 3,
  RETRY_BASE_DELAY: 1000, // exponential backoff base (ms)
};

// Default keybinds configuration
const DEFAULT_KEYBINDS = {
  mac: {
    moveUp: 'Cmd+Up',
    moveDown: 'Cmd+Down',
    moveLeft: 'Cmd+Left',
    moveRight: 'Cmd+Right',
    toggleVisibility: 'Cmd+\\',
    toggleClickThrough: 'Cmd+M',
    nextStep: 'Cmd+Enter',
    manualScreenshot: 'Cmd+Shift+S',
    previousResponse: 'Cmd+[',
    nextResponse: 'Cmd+]',
    scrollUp: 'Cmd+Shift+Up',
    scrollDown: 'Cmd+Shift+Down',
  },
  windows: {
    moveUp: 'Ctrl+Up',
    moveDown: 'Ctrl+Down',
    moveLeft: 'Ctrl+Left',
    moveRight: 'Ctrl+Right',
    toggleVisibility: 'Ctrl+\\',
    toggleClickThrough: 'Ctrl+M',
    nextStep: 'Ctrl+Enter',
    manualScreenshot: 'Ctrl+Shift+S',
    previousResponse: 'Ctrl+[',
    nextResponse: 'Ctrl+]',
    scrollUp: 'Ctrl+Shift+Up',
    scrollDown: 'Ctrl+Shift+Down',
  }
};

// Service state
let currentSettings: Settings | null = null;

// ============================================================================
// Window Notification Manager
// ============================================================================

/**
 * Manages notifications to specific window types
 */
class WindowNotificationManager {
  private pendingNotifications = new Map<string, NodeJS.Timeout>();

  /**
   * Send notifications only to relevant windows
   * @param event Event name
   * @param data Event data
   * @param options Notification options
   */
  public notifyRelevantWindows(
    event: string, 
    data: any = null, 
    options: WindowNotificationOptions = {}
  ): void {
    const { 
      windowTypes = NOTIFICATION_CONFIG.RELEVANT_WINDOW_TYPES,
      debounce = NOTIFICATION_CONFIG.DEBOUNCE_DELAY 
    } = options;

    if (debounce > 0) {
      this.debounceNotification(event, () => {
        this.sendToTargetWindows(event, data, windowTypes);
      }, debounce);
    } else {
      this.sendToTargetWindows(event, data, windowTypes);
    }
  }

  private sendToTargetWindows(event: string, data: any, windowTypes: string[]): void {
    const relevantWindows = this.getRelevantWindows(windowTypes);
    
    if (relevantWindows.length === 0) {
      console.log(`[WindowNotificationManager] No relevant windows found for event: ${event}`);
      return;
    }

    console.log(`[WindowNotificationManager] Sending ${event} to ${relevantWindows.length} relevant windows`);
    
    relevantWindows.forEach(win => {
      try {
        if (data) {
          win.webContents.send(event, data);
        } else {
          win.webContents.send(event);
        }
      } catch (error: any) {
        console.warn(`[WindowNotificationManager] Failed to send ${event} to window:`, error.message);
      }
    });
  }

  private getRelevantWindows(windowTypes: string[]): BrowserWindow[] {
    const allWindows = BrowserWindow.getAllWindows();
    const relevantWindows: BrowserWindow[] = [];

    allWindows.forEach(win => {
      if (win.isDestroyed()) return;

      for (const [windowName, poolWindow] of windowPool || []) {
        if (poolWindow === win && windowTypes.includes(windowName)) {
          if (windowName === 'settings' || win.isVisible()) {
            relevantWindows.push(win);
          }
          break;
        }
      }
    });

    return relevantWindows;
  }

  private debounceNotification(key: string, fn: () => void, delay: number): void {
    // Clear existing timeout
    if (this.pendingNotifications.has(key)) {
      clearTimeout(this.pendingNotifications.get(key)!);
    }

    // Set new timeout
    const timeoutId = setTimeout(() => {
      fn();
      this.pendingNotifications.delete(key);
    }, delay);

    this.pendingNotifications.set(key, timeoutId);
  }

  public cleanup(): void {
    // Clear all pending notifications
    this.pendingNotifications.forEach(timeoutId => clearTimeout(timeoutId));
    this.pendingNotifications.clear();
  }
}

// Global notification manager instance
const windowNotificationManager = new WindowNotificationManager();

// ============================================================================
// Core Settings Functions
// ============================================================================

/**
 * Get default settings based on platform
 */
function getDefaultSettings(): Settings {
  const isMac = process.platform === 'darwin';
  return {
    profile: 'school',
    language: 'en',
    screenshotInterval: '5000',
    imageQuality: '0.8',
    layoutMode: 'stacked',
    keybinds: isMac ? DEFAULT_KEYBINDS.mac : DEFAULT_KEYBINDS.windows,
    throttleTokens: 500,
    maxTokens: 2000,
    throttlePercent: 80,
    googleSearchEnabled: false,
    backgroundTransparency: 0.5,
    fontSize: 14,
    contentProtection: true
  };
}

/**
 * Get settings from store
 */
export async function getSettings(): Promise<Settings> {
  try {
    const uid = authService.getCurrentUserId();
    const userSettingsKey = uid ? `users.${uid}` : 'users.default';
    
    const defaultSettings = getDefaultSettings();
    const savedSettings = store.get(userSettingsKey, {});
    
    currentSettings = { ...defaultSettings, ...savedSettings };
    return currentSettings;
  } catch (error: any) {
    console.error('[SettingsService] Error getting settings from store:', error);
    return getDefaultSettings();
  }
}

/**
 * Save settings to store
 */
export async function saveSettings(settings: Partial<Settings>): Promise<ServiceResponse> {
  try {
    const uid = authService.getCurrentUserId();
    const userSettingsKey = uid ? `users.${uid}` : 'users.default';
    
    const currentSaved = store.get(userSettingsKey, {});
    const newSettings = { ...currentSaved, ...settings };
    
    store.set(userSettingsKey, newSettings);
    currentSettings = newSettings as Settings;
    
    // Use smart notification system
    windowNotificationManager.notifyRelevantWindows('settings-updated', currentSettings);

    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error saving settings to store:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================================
// Model Settings Functions
// ============================================================================

/**
 * Get model settings from model state service
 */
export async function getModelSettings(): Promise<ServiceResponse<ModelSettingsData>> {
  try {
    const [config, storedKeys, selectedModels, availableLlm, availableStt] = await Promise.all([
      modelStateService.getProviderConfig(),
      modelStateService.getAllApiKeys(),
      modelStateService.getSelectedModels(),
      modelStateService.getAvailableModels('llm'),
      modelStateService.getAvailableModels('stt')
    ]);
    
    return { success: true, data: { config, storedKeys, availableLlm, availableStt, selectedModels } };
  } catch (error: any) {
    console.error('[SettingsService] Error getting model settings:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Clear API key for a provider
 */
export async function clearApiKey(provider: string): Promise<ServiceResponse> {
  const success = await modelStateService.handleRemoveApiKey(provider);
  return { success };
}

/**
 * Set selected model for a provider type
 */
export async function setSelectedModel(type: 'llm' | 'stt', modelId: string): Promise<ServiceResponse> {
  const success = await modelStateService.handleSetSelectedModel(type, modelId);
  return { success };
}

// ============================================================================
// LocalAI Functions
// ============================================================================

/**
 * Get Ollama service status
 */
export async function getOllamaStatus(): Promise<any> {
  return localAIManager.getServiceStatus('ollama');
}

/**
 * Ensure Ollama is ready (install and start if needed)
 */
export async function ensureOllamaReady(): Promise<ServiceResponse> {
  const status = await localAIManager.getServiceStatus('ollama');
  if (!status.installed || !status.running) {
    await localAIManager.startService('ollama');
  }
  return { success: true };
}

/**
 * Shutdown Ollama service
 */
export async function shutdownOllama(): Promise<any> {
  return localAIManager.stopService('ollama');
}

// ============================================================================
// Custom Provider Management
// ============================================================================

/**
 * Get custom providers for current user
 */
export async function getCustomProviders(): Promise<ServiceResponse<Record<string, CustomProviderConfig>>> {
  try {
    const uid = authService.getCurrentUserId();
    const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
    const providers = store.get(userKey, {});
    
    return { success: true, providers };
  } catch (error: any) {
    console.error('[SettingsService] Error getting custom providers:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Save custom provider configuration
 */
export async function saveCustomProvider(config: CustomProviderConfig): Promise<ServiceResponse<CustomProviderConfig>> {
  try {
    const { id, name, baseUrl, apiKey, llmModels = [], sttModels = [] } = config;
    
    if (!id || !name || !baseUrl || !apiKey) {
      return { success: false, error: 'Missing required fields: id, name, baseUrl, apiKey' };
    }

    // Validate the provider first
    const { CustomProvider } = require('../common/ai/providers/custom');
    const validation = await CustomProvider.validateApiKey(apiKey, { baseUrl });
    
    if (!validation.success) {
      return { success: false, error: `Provider validation failed: ${validation.error}` };
    }

    // Use detected models if available, otherwise use provided models
    const finalLlmModels = validation.models || llmModels.map(model => 
      typeof model === 'string' ? { id: model, name: model } : model
    );
    const finalSttModels = sttModels.map(model => 
      typeof model === 'string' ? { id: model, name: model } : model
    ); // STT models need to be manually configured

    // Store in user settings
    const uid = authService.getCurrentUserId();
    const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
    const providers = store.get(userKey, {});
    
    providers[id] = {
      id,
      name,
      baseUrl,
      apiKey, // In production, this should be encrypted
      llmModels: finalLlmModels,
      sttModels: finalSttModels,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    store.set(userKey, providers);

    // Register with the AI factory
    const registered = aiFactory.registerCustomProvider(
      id, 
      name, 
      baseUrl, 
      apiKey, 
      finalLlmModels, 
      finalSttModels
    );

    if (!registered) {
      return { success: false, error: 'Failed to register provider with AI factory' };
    }

    // Notify windows
    windowNotificationManager.notifyRelevantWindows('custom-providers-updated', {
      action: 'created',
      providerId: id,
      name
    });

    return { 
      success: true, 
      provider: providers[id],
      detectedModels: validation.models 
    };
  } catch (error: any) {
    console.error('[SettingsService] Error saving custom provider:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Update custom provider configuration
 */
export async function updateCustomProvider(config: Partial<CustomProviderConfig> & { id: string }): Promise<ServiceResponse<CustomProviderConfig>> {
  try {
    const { id, name, baseUrl, apiKey, llmModels = [], sttModels = [] } = config;
    
    if (!id) {
      return { success: false, error: 'Provider ID is required' };
    }

    // Get existing provider
    const uid = authService.getCurrentUserId();
    const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
    const providers = store.get(userKey, {});
    
    if (!providers[id]) {
      return { success: false, error: 'Provider not found' };
    }

    // Validate if API key or base URL changed
    if (apiKey || baseUrl) {
      const { CustomProvider } = require('../common/ai/providers/custom');
      const validation = await CustomProvider.validateApiKey(
        apiKey || providers[id].apiKey, 
        { baseUrl: baseUrl || providers[id].baseUrl }
      );
      
      if (!validation.success) {
        return { success: false, error: `Provider validation failed: ${validation.error}` };
      }
    }

    // Update provider
    providers[id] = {
      ...providers[id],
      name: name || providers[id].name,
      baseUrl: baseUrl || providers[id].baseUrl,
      apiKey: apiKey || providers[id].apiKey,
      llmModels: llmModels.length > 0 ? llmModels : providers[id].llmModels,
      sttModels: sttModels.length > 0 ? sttModels : providers[id].sttModels,
      updatedAt: new Date().toISOString()
    };
    
    store.set(userKey, providers);

    // Re-register with the AI factory
    aiFactory.unregisterCustomProvider(id);
    const registered = aiFactory.registerCustomProvider(
      id,
      providers[id].name,
      providers[id].baseUrl,
      providers[id].apiKey,
      providers[id].llmModels,
      providers[id].sttModels
    );

    if (!registered) {
      return { success: false, error: 'Failed to re-register provider with AI factory' };
    }

    // Notify windows
    windowNotificationManager.notifyRelevantWindows('custom-providers-updated', {
      action: 'updated',
      providerId: id,
      name: providers[id].name
    });

    return { success: true, provider: providers[id] };
  } catch (error: any) {
    console.error('[SettingsService] Error updating custom provider:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Delete custom provider
 */
export async function deleteCustomProvider(id: string): Promise<ServiceResponse> {
  try {
    if (!id) {
      return { success: false, error: 'Provider ID is required' };
    }

    // Remove from user settings
    const uid = authService.getCurrentUserId();
    const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
    const providers = store.get(userKey, {});
    
    if (!providers[id]) {
      return { success: false, error: 'Provider not found' };
    }

    const providerName = providers[id].name;
    delete providers[id];
    store.set(userKey, providers);

    // Unregister from AI factory
    aiFactory.unregisterCustomProvider(id);

    // Notify windows
    windowNotificationManager.notifyRelevantWindows('custom-providers-updated', {
      action: 'deleted',
      providerId: id,
      name: providerName
    });

    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error deleting custom provider:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Validate custom provider configuration
 */
export async function validateCustomProvider(
  baseUrl: string, 
  apiKey: string, 
  modelId?: string
): Promise<ServiceResponse> {
  try {
    const { CustomProvider } = require('../common/ai/providers/custom');
    const result = await CustomProvider.validateApiKey(apiKey, { baseUrl, modelId });
    return result;
  } catch (error: any) {
    console.error('[SettingsService] Error validating custom provider:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get health status for custom provider
 */
export async function getCustomProviderHealth(id: string): Promise<ServiceResponse> {
  try {
    const uid = authService.getCurrentUserId();
    const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
    const providers = store.get(userKey, {});
    
    if (!providers[id]) {
      return { success: false, error: 'Provider not found' };
    }

    const provider = providers[id];
    const { CustomProvider } = require('../common/ai/providers/custom');
    const health = await CustomProvider.healthCheck({
      baseUrl: provider.baseUrl,
      apiKey: provider.apiKey
    });

    return { success: true, health };
  } catch (error: any) {
    console.error('[SettingsService] Error checking provider health:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================================
// Team Provider Sharing (Stubs - requires implementation)
// ============================================================================

export async function getTeamCustomProviders(): Promise<ServiceResponse<Record<string, CustomProviderConfig>>> {
  try {
    const uid = authService.getCurrentUserId();
    if (!uid) {
      return { success: false, error: 'User not authenticated' };
    }

    // Get team providers from repository (this would need to be implemented in settingsRepository)
    const teamProviders = await settingsRepository.getTeamProviders(uid);
    return { success: true, providers: teamProviders || {} };
  } catch (error: any) {
    console.error('[SettingsService] Error getting team custom providers:', error);
    return { success: false, error: error.message };
  }
}

export async function shareCustomProviderWithTeam(
  providerId: string, 
  teamMembers: string[] = []
): Promise<ServiceResponse> {
  try {
    const uid = authService.getCurrentUserId();
    if (!uid) {
      return { success: false, error: 'User not authenticated' };
    }

    // Get the provider to share
    const userKey = `customProviders.${uid}`;
    const providers = store.get(userKey, {});
    
    if (!providers[providerId]) {
      return { success: false, error: 'Provider not found' };
    }

    const provider = providers[providerId];
    
    // Create a team-shared version (without exposing the API key)
    const sharedProvider = {
      id: providerId,
      name: provider.name,
      baseUrl: provider.baseUrl,
      llmModels: provider.llmModels,
      sttModels: provider.sttModels,
      sharedBy: uid,
      sharedAt: new Date().toISOString(),
      teamMembers: teamMembers,
      isTeamShared: true
    };

    // Get user's current team ID
    const teamId = await getCurrentUserTeamId(uid);
    if (!teamId) {
      return { success: false, error: 'User is not part of any team' };
    }
    
    // Share the provider with the team
    const shareResult = await settingsRepository.shareProviderWithTeam(providerId, teamId);
    if (!shareResult) {
      return { success: false, error: 'Failed to share provider with team' };
    }

    // Notify relevant windows
    windowNotificationManager.notifyRelevantWindows('team-providers-updated', {
      action: 'shared',
      providerId,
      teamMembers
    });

    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error sharing custom provider with team:', error);
    return { success: false, error: error.message };
  }
}

export async function unshareCustomProviderFromTeam(providerId: string): Promise<ServiceResponse> {
  try {
    const uid = authService.getCurrentUserId();
    if (!uid) {
      return { success: false, error: 'User not authenticated' };
    }

    // Get user's current team ID
    const teamId = await getCurrentUserTeamId(uid);
    if (!teamId) {
      return { success: false, error: 'User is not part of any team' };
    }
    
    // Unshare the provider from the team
    const unshareResult = await settingsRepository.unshareProviderFromTeam(providerId, teamId);
    if (!unshareResult) {
      return { success: false, error: 'Failed to unshare provider from team' };
    }

    // Notify relevant windows
    windowNotificationManager.notifyRelevantWindows('team-providers-updated', {
      action: 'unshared',
      providerId
    });

    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error unsharing custom provider from team:', error);
    return { success: false, error: error.message };
  }
}

export async function getAvailableTeamMembers(): Promise<ServiceResponse<any[]>> {
  try {
    const uid = authService.getCurrentUserId();
    if (!uid) {
      return { success: false, error: 'User not authenticated' };
    }

    // Get user's current team ID
    const teamId = await getCurrentUserTeamId(uid);
    if (!teamId) {
      return { success: false, error: 'User is not part of any team' };
    }
    
    // Get team members for the user's team
    const teamMembers = await settingsRepository.getTeamMembers(teamId);
    return { success: true, members: teamMembers || [] };
  } catch (error: any) {
    console.error('[SettingsService] Error getting team members:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================================
// Provider Health Monitoring
// ============================================================================

/**
 * Start provider health monitoring
 */
export async function startProviderHealthMonitoring(
  config: HealthMonitoringConfig = {}
): Promise<ServiceResponse> {
  try {
    const healthMonitor = getHealthMonitor();
    
    // Set up event listeners for health status changes
    healthMonitor.on('provider-healthy', (status: any) => {
      windowNotificationManager.notifyRelevantWindows('provider-health-updated', {
        providerId: status.providerId,
        healthy: true,
        status
      });
    });

    healthMonitor.on('provider-unhealthy', (status: any) => {
      windowNotificationManager.notifyRelevantWindows('provider-health-updated', {
        providerId: status.providerId,
        healthy: false,
        status
      });
    });

    healthMonitor.on('health-check-completed', (summary: any) => {
      windowNotificationManager.notifyRelevantWindows('provider-health-summary', summary);
    });

    // Start monitoring with custom configuration
    const monitoringConfig = {
      interval: 5 * 60 * 1000, // 5 minutes
      timeout: 30 * 1000, // 30 seconds
      retryAttempts: 3,
      retryDelay: 5000,
      ...config
    };

    healthMonitor.startMonitoring(monitoringConfig);
    console.log('[SettingsService] Provider health monitoring started');
    
    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error starting provider health monitoring:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Stop provider health monitoring
 */
export async function stopProviderHealthMonitoring(): Promise<ServiceResponse> {
  try {
    const healthMonitor = getHealthMonitor();
    healthMonitor.stopMonitoring();
    
    console.log('[SettingsService] Provider health monitoring stopped');
    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error stopping provider health monitoring:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get provider health status summary
 */
export async function getProviderHealthStatus(): Promise<ServiceResponse> {
  try {
    const healthMonitor = getHealthMonitor();
    const summary = healthMonitor.getHealthSummary();
    
    return { success: true, health: summary };
  } catch (error: any) {
    console.error('[SettingsService] Error getting provider health status:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Check health of specific provider
 */
export async function checkProviderHealth(providerId: string): Promise<ServiceResponse> {
  try {
    const healthMonitor = getHealthMonitor();
    const status = await healthMonitor.checkProvider(providerId);
    
    // Notify windows of the updated status
    windowNotificationManager.notifyRelevantWindows('provider-health-updated', {
      providerId,
      healthy: status.healthy,
      status
    });
    
    return { success: true, status };
  } catch (error: any) {
    console.error('[SettingsService] Error checking provider health:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get detailed health information for provider
 */
export async function getProviderHealthDetails(providerId: string): Promise<ServiceResponse> {
  try {
    const healthMonitor = getHealthMonitor();
    const status = healthMonitor.getProviderHealth(providerId);
    
    if (!status) {
      return { success: false, error: 'Provider health status not found' };
    }
    
    return { success: true, status };
  } catch (error: any) {
    console.error('[SettingsService] Error getting provider health details:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================================
// Preset Management
// ============================================================================

/**
 * Get presets from repository
 */
export async function getPresets(): Promise<Preset[]> {
  try {
    // The adapter now handles which presets to return based on login state.
    const presets = await settingsRepository.getPresets();
    return presets;
  } catch (error: any) {
    console.error('[SettingsService] Error getting presets:', error);
    return [];
  }
}

/**
 * Get preset templates
 */
export async function getPresetTemplates(): Promise<PresetTemplate[]> {
  try {
    const templates = await settingsRepository.getPresetTemplates();
    return templates;
  } catch (error: any) {
    console.error('[SettingsService] Error getting preset templates:', error);
    return [];
  }
}

/**
 * Create new preset
 */
export async function createPreset(title: string, prompt: string): Promise<ServiceResponse> {
  try {
    // The adapter injects the UID.
    const result = await settingsRepository.createPreset({ title, prompt });
    
    windowNotificationManager.notifyRelevantWindows('presets-updated', {
      action: 'created',
      presetId: result.id,
      title
    });
    
    return { success: true, id: result.id };
  } catch (error: any) {
    console.error('[SettingsService] Error creating preset:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Update existing preset
 */
export async function updatePreset(id: string, title: string, prompt: string): Promise<ServiceResponse> {
  try {
    // The adapter injects the UID.
    await settingsRepository.updatePreset(id, { title, prompt });
    
    windowNotificationManager.notifyRelevantWindows('presets-updated', {
      action: 'updated',
      presetId: id,
      title
    });
    
    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error updating preset:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Delete preset
 */
export async function deletePreset(id: string): Promise<ServiceResponse> {
  try {
    // The adapter injects the UID.
    await settingsRepository.deletePreset(id);
    
    windowNotificationManager.notifyRelevantWindows('presets-updated', {
      action: 'deleted',
      presetId: id
    });
    
    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error deleting preset:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================================
// API Key Management
// ============================================================================

/**
 * Save API key for provider
 */
export async function saveApiKey(apiKey: string, provider: string = 'openai'): Promise<ServiceResponse> {
  try {
    // Use ModelStateService as the single source of truth for API key management
    const modelStateServiceInstance = global.modelStateService;
    if (!modelStateServiceInstance) {
      throw new Error('ModelStateService not initialized');
    }
    
    await modelStateServiceInstance.setApiKey(provider, apiKey);
    
    // Notify windows
    BrowserWindow.getAllWindows().forEach(win => {
      if (!win.isDestroyed()) {
        win.webContents.send('api-key-validated', apiKey);
      }
    });
    
    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error saving API key:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Remove API keys for all providers
 */
export async function removeApiKey(): Promise<ServiceResponse> {
  try {
    // Use ModelStateService as the single source of truth for API key management
    const modelStateServiceInstance = global.modelStateService;
    if (!modelStateServiceInstance) {
      throw new Error('ModelStateService not initialized');
    }
    
    // Remove all API keys for all providers
    const providers = ['openai', 'anthropic', 'gemini', 'ollama', 'whisper'];
    for (const provider of providers) {
      await modelStateServiceInstance.removeApiKey(provider);
    }
    
    // Notify windows
    BrowserWindow.getAllWindows().forEach(win => {
      if (!win.isDestroyed()) {
        win.webContents.send('api-key-removed');
      }
    });
    
    console.log('[SettingsService] API key removed for all providers');
    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error removing API key:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================================
// Content Protection and Auto Update
// ============================================================================

/**
 * Update content protection setting
 */
export async function updateContentProtection(enabled: boolean): Promise<ServiceResponse> {
  try {
    const settings = await getSettings();
    settings.contentProtection = enabled;
    
    // Update content protection in main window
    const mainWindow = windowPool.get('main');
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setContentProtection(enabled);
    }
    
    return await saveSettings(settings);
  } catch (error: any) {
    console.error('[SettingsService] Error updating content protection:', error);
    return { success: false, error: error.message };
  }
}

/**
 * Get auto update setting
 */
export async function getAutoUpdateSetting(): Promise<boolean> {
  try {
    return settingsRepository.getAutoUpdate();
  } catch (error: any) {
    console.error('[SettingsService] Error getting auto update setting:', error);
    return true; // Fallback to enabled
  }
}

/**
 * Set auto update setting
 */
export async function setAutoUpdateSetting(isEnabled: boolean): Promise<ServiceResponse> {
  try {
    await settingsRepository.setAutoUpdate(isEnabled);
    return { success: true };
  } catch (error: any) {
    console.error('[SettingsService] Error setting auto update setting:', error);
    return { success: false, error: error.message };
  }
}

// ============================================================================
// Service Lifecycle
// ============================================================================

/**
 * Initialize custom providers on service start
 */
async function initializeCustomProviders(): Promise<void> {
  try {
    const result = await getCustomProviders();
    if (result.success) {
      for (const [id, config] of Object.entries(result.providers || {})) {
        aiFactory.registerCustomProvider(
          id,
          config.name,
          config.baseUrl,
          config.apiKey,
          (config.llmModels || []).map(model => 
            typeof model === 'string' ? { id: model, name: model } : model
          ),
          (config.sttModels || []).map(model => 
            typeof model === 'string' ? { id: model, name: model } : model
          )
        );
        console.log(`[SettingsService] Initialized custom provider: ${id}`);
      }
    }

    // Also initialize team-shared providers (if user is authenticated)
    const uid = authService.getCurrentUserId();
    if (uid) {
      const teamResult = await getTeamCustomProviders();
      if (teamResult.success) {
        for (const [id, config] of Object.entries(teamResult.providers || {})) {
          // For team providers, we don't have the API key, so this would be read-only
          // or would need a different mechanism for team API key management
          console.log(`[SettingsService] Found team-shared provider: ${id} (${config.name})`);
        }
      }
    }
  } catch (error: any) {
    console.error('[SettingsService] Error initializing custom providers:', error);
  }
}

/**
 * Get the current user's team ID
 * @param uid - User ID
 * @returns Promise resolving to team ID or null if no team
 */
async function getCurrentUserTeamId(uid: string): Promise<string | null> {
  try {
    if (!teamService) {
      console.warn('[SettingsService] TeamService not available, cannot get team ID');
      return null;
    }
    
    // Try to get current team from team service
    const currentTeam = await teamService.getCurrentTeam(uid);
    if (currentTeam?.id) {
      return currentTeam.id;
    }
    
    // Fallback: get user teams and return first one
    const userTeams = await teamService.getUserTeams(uid);
    if (userTeams && userTeams.length > 0) {
      return userTeams[0].id;
    }
    
    console.log('[SettingsService] User has no team association');
    return null;
  } catch (error: any) {
    console.error('[SettingsService] Error getting user team ID:', error);
    return null;
  }
}

/**
 * Initialize the settings service
 */
export async function initialize(): Promise<void> {
  // cleanup 
  windowNotificationManager.cleanup();
  
  // Initialize custom providers
  await initializeCustomProviders();
  
  // Start provider health monitoring (with default settings)
  await startProviderHealthMonitoring();
  
  console.log('[SettingsService] Initialized and ready.');
}

/**
 * Cleanup service resources
 */
export async function cleanup(): Promise<void> {
  windowNotificationManager.cleanup();
  
  // Stop health monitoring
  await stopProviderHealthMonitoring();
  
  console.log('[SettingsService] Cleaned up resources.');
}

/**
 * Notify preset update
 */
export function notifyPresetUpdate(action: string, presetId: string, title?: string): void {
  const data: any = { action, presetId };
  if (title) data.title = title;
  
  windowNotificationManager.notifyRelevantWindows('presets-updated', data);
}

// ============================================================================
// Default Export Object (for compatibility)
// ============================================================================

export default {
  initialize,
  cleanup,
  notifyPresetUpdate,
  getSettings,
  saveSettings,
  getPresets,
  getPresetTemplates,
  createPreset,
  updatePreset,
  deletePreset,
  saveApiKey,
  removeApiKey,
  updateContentProtection,
  getAutoUpdateSetting,
  setAutoUpdateSetting,
  // Model settings facade
  getModelSettings,
  clearApiKey,
  setSelectedModel,
  // Ollama facade
  getOllamaStatus,
  ensureOllamaReady,
  shutdownOllama,
  // Custom provider management
  getCustomProviders,
  saveCustomProvider,
  updateCustomProvider,
  deleteCustomProvider,
  validateCustomProvider,
  getCustomProviderHealth,
  // Team provider sharing
  getTeamCustomProviders,
  shareCustomProviderWithTeam,
  unshareCustomProviderFromTeam,
  getAvailableTeamMembers,
  // Provider health monitoring
  startProviderHealthMonitoring,
  stopProviderHealthMonitoring,
  getProviderHealthStatus,
  checkProviderHealth,
  getProviderHealthDetails
};