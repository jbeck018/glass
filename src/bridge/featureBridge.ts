/**
 * Feature Bridge - IPC Bridge for Core Application Features
 * Handles IPC communication for ask, listen, settings, model management, and other core features
 * Type-safe bridge implementation with comprehensive TypeScript types
 */

import { ipcMain, app, BrowserWindow, IpcMainInvokeEvent } from 'electron';
import type {
  IPCChannelName,
  IPCChannelArgs,
  IPCChannelReturn,
  ModelValidationData,
  ModelSelectionData,
  ApiKeyData,
  LocalAIInstallData,
  LocalAIModelInstallData,
  AudioData,
  ShortcutData,
  SystemPermissions
} from '@mindstream/types';

// Import services with proper TypeScript types
const settingsService = require('../features/settings/settingsService').default;
const authService = require('../features/common/services/authService').default;
const whisperService = require('../features/common/services/whisperService').default;
const ollamaService = require('../features/common/services/ollamaService').default;
const modelStateService = require('../features/common/services/modelStateService').default;
const shortcutsService = require('../features/shortcuts/shortcutsService').default;
const presetRepository = require('../features/common/repositories/preset').default;
const localAIManager = require('../features/common/services/localAIManager').default;
const askService = require('../features/ask/askService').default;
const listenService = require('../features/listen/listenService').default;
const permissionService = require('../features/common/services/permissionService').default;
const encryptionService = require('../features/common/services/encryptionService').default;

/**
 * Type-safe IPC handler registration
 */
type IPCHandler<T extends IPCChannelName> = (
  event: IpcMainInvokeEvent,
  ...args: IPCChannelArgs<T>
) => Promise<IPCChannelReturn<T>> | IPCChannelReturn<T>;

/**
 * Track registered handlers to prevent duplicates
 */
const registeredHandlers = new Set<string>();

/**
 * Register a type-safe IPC handler with duplicate prevention
 */
function registerHandler<T extends IPCChannelName>(
  channel: T,
  handler: IPCHandler<T>
): void {
  if (registeredHandlers.has(channel)) {
    console.warn(`[FeatureBridge] Handler '${channel}' is already registered, skipping duplicate registration`);
    return;
  }
  
  registeredHandlers.add(channel);
  ipcMain.handle(channel, handler);
  console.log(`[FeatureBridge] Registered handler: ${channel}`);
}

/**
 * Register a direct IPC handler with duplicate prevention (for legacy handlers)
 */
function registerDirectHandler(channel: string, handler: (event: IpcMainInvokeEvent, ...args: any[]) => any): void {
  if (registeredHandlers.has(channel)) {
    console.warn(`[FeatureBridge] Handler '${channel}' is already registered, skipping duplicate registration`);
    return;
  }
  
  registeredHandlers.add(channel);
  ipcMain.handle(channel, handler);
  console.log(`[FeatureBridge] Registered direct handler: ${channel}`);
}

/**
 * Broadcast event to all renderer windows
 */
function broadcastToAllWindows(channel: string, data: unknown): void {
  BrowserWindow.getAllWindows().forEach(win => {
    if (win && !win.isDestroyed()) {
      win.webContents.send(channel, data);
    }
  });
}

/**
 * Feature Bridge Interface
 */
interface IFeatureBridge {
  initialize(): Promise<void>;
  sendAskProgress(win: BrowserWindow, progress: unknown): void;
  getRegisteredHandlers(): string[];
  shutdown(): Promise<void>;
}

/**
 * Feature Bridge Implementation
 */
class FeatureBridge implements IFeatureBridge {
  private initialized = false;

  /**
   * Initialize all feature-related IPC handlers
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      console.warn('[FeatureBridge] Already initialized');
      return;
    }

    console.log('[FeatureBridge] Initializing feature IPC handlers...');

    try {
      this.registerSettingsHandlers();
      this.registerAuthHandlers();
      this.registerModelHandlers();
      this.registerLocalAIHandlers();
      this.registerOllamaHandlers();
      this.registerWhisperHandlers();
      this.registerAskHandlers();
      this.registerListenHandlers();
      this.registerPermissionHandlers();
      this.registerShortcutHandlers();
      this.registerAppHandlers();
      this.registerUtilityHandlers();
      this.setupEventListeners();

      this.initialized = true;
      console.log('[FeatureBridge] Initialized with all feature handlers.');
    } catch (error) {
      console.error('[FeatureBridge] Failed to initialize:', error);
      throw error;
    }
  }

  /**
   * Register settings-related IPC handlers
   */
  private registerSettingsHandlers(): void {
    registerHandler('settings:getPresets', async () => {
      return await settingsService.getPresets();
    });

    registerHandler('settings:get-auto-update', async () => {
      return await settingsService.getAutoUpdateSetting();
    });

    registerHandler('settings:set-auto-update', async (event, isEnabled) => {
      await settingsService.setAutoUpdateSetting(isEnabled);
    });

    registerHandler('settings:get-model-settings', async () => {
      return await settingsService.getModelSettings();
    });

    registerHandler('settings:getCurrentShortcuts', async () => {
      return await shortcutsService.loadKeybinds();
    });
  }

  /**
   * Register authentication-related IPC handlers
   */
  private registerAuthHandlers(): void {
    registerHandler('get-current-user', () => {
      return authService.getCurrentUser();
    });

    registerHandler('start-firebase-auth', async () => {
      await authService.startFirebaseAuthFlow();
    });

    registerHandler('firebase-logout', async () => {
      await authService.signOut();
    });

    registerHandler('check-keychain-completed', async (event, uid) => {
      return await permissionService.checkKeychainCompleted();
    });

    registerHandler('mark-keychain-completed', async () => {
      await permissionService.markKeychainCompleted();
    });

    registerHandler('initialize-encryption-key', async () => {
      const userId = authService.getCurrentUserId();
      await encryptionService.initializeKey(userId);
    });
  }

  /**
   * Register model management IPC handlers
   */
  private registerModelHandlers(): void {
    registerHandler('model:validate-key', async (event, data) => {
      return await modelStateService.handleValidateKey(data.provider, data.apiKey);
    });

    registerHandler('model:get-all-keys', async () => {
      return await modelStateService.getAllApiKeys();
    });

    registerHandler('model:save-api-key', async (event, data) => {
      await modelStateService.setApiKey(data.provider, data.apiKey);
    });

    registerHandler('model:remove-api-key', async (event, provider) => {
      await modelStateService.handleRemoveApiKey(provider);
    });

    registerHandler('model:get-selected-models', async () => {
      return await modelStateService.getSelectedModels();
    });

    registerHandler('model:set-selected-model', async (event, data) => {
      await modelStateService.handleSetSelectedModel(data.type, data.model);
    });

    registerHandler('model:get-available-models', async (event, type) => {
      return await modelStateService.getAvailableModels(type);
    });

    registerHandler('model:are-providers-configured', async () => {
      return await modelStateService.areProvidersConfigured();
    });

    registerHandler('model:get-provider-config', () => {
      return modelStateService.getProviderConfig();
    });

    registerHandler('model:re-initialize-state', async () => {
      await modelStateService.initialize();
    });
  }

  /**
   * Register LocalAI management IPC handlers
   */
  private registerLocalAIHandlers(): void {
    registerHandler('localai:install', async (event, data) => {
      return await localAIManager.installService(data.service, data.options);
    });

    registerHandler('localai:get-status', async (event, service) => {
      return await localAIManager.getServiceStatus(service);
    });

    registerHandler('localai:start-service', async (event, service) => {
      return await localAIManager.startService(service);
    });

    registerHandler('localai:stop-service', async (event, service) => {
      return await localAIManager.stopService(service);
    });

    registerHandler('localai:install-model', async (event, data) => {
      return await localAIManager.installModel(data.service, data.modelId, data.options);
    });

    registerHandler('localai:get-installed-models', async (event, service) => {
      return await localAIManager.getInstalledModels(service);
    });
  }

  /**
   * Register Ollama-specific IPC handlers
   */
  private registerOllamaHandlers(): void {
    registerHandler('ollama:get-status', async () => {
      return await ollamaService.handleGetStatus();
    });

    registerHandler('ollama:get-model-suggestions', async () => {
      return await ollamaService.handleGetModelSuggestions();
    });

    registerHandler('ollama:ensure-ready', async () => {
      await ollamaService.handleEnsureReady();
    });

    registerHandler('ollama:pull-model', async (event, modelName) => {
      await ollamaService.handlePullModel(modelName);
    });

    registerHandler('ollama:shutdown', async (event, graceful) => {
      await ollamaService.handleShutdown(graceful);
    });
  }

  /**
   * Register Whisper-specific IPC handlers
   */
  private registerWhisperHandlers(): void {
    registerHandler('whisper:download-model', async (event, modelId) => {
      await whisperService.handleDownloadModel(modelId);
    });

    registerHandler('whisper:get-installed-models', async () => {
      return await whisperService.handleGetInstalledModels();
    });
  }

  /**
   * Register Ask feature IPC handlers
   */
  private registerAskHandlers(): void {
    registerHandler('ask:sendQuestionFromAsk', async (event, userPrompt) => {
      await askService.sendMessage(userPrompt);
    });

    registerHandler('ask:sendQuestionFromSummary', async (event, userPrompt) => {
      await askService.sendMessage(userPrompt);
    });

    registerHandler('ask:toggleAskButton', async () => {
      await askService.toggleAskButton();
    });

    registerHandler('ask:closeAskWindow', async () => {
      await askService.closeAskWindow();
    });
  }

  /**
   * Register Listen feature IPC handlers
   */
  private registerListenHandlers(): void {
    registerHandler('listen:sendMicAudio', async (event, data) => {
      return await listenService.handleSendMicAudioContent(data.data, 'audio/wav');
    });

    registerHandler('listen:sendSystemAudio', async (event, data) => {
      const result = await listenService.sttService.sendSystemAudioContent(data.data, 'audio/wav');
      if (result.success) {
        listenService.sendToRenderer('system-audio-data', { data: data.data });
      }
      return result;
    });

    registerHandler('listen:startMacosSystemAudio', async () => {
      await listenService.handleStartMacosAudio();
    });

    registerHandler('listen:stopMacosSystemAudio', async () => {
      await listenService.handleStopMacosAudio();
    });

    registerHandler('listen:isSessionActive', async () => {
      return await listenService.isSessionActive();
    });

    registerHandler('listen:changeSession', async (event, listenButtonText) => {
      console.log('[FeatureBridge] listen:changeSession from mainheader', listenButtonText);
      try {
        await listenService.handleListenRequest(listenButtonText);
        return { success: true };
      } catch (error) {
        console.error('[FeatureBridge] listen:changeSession failed', (error as Error).message);
        return { success: false, error: (error as Error).message };
      }
    });
  }

  /**
   * Register permission-related IPC handlers
   */
  private registerPermissionHandlers(): void {
    registerHandler('check-system-permissions', async () => {
      return await permissionService.checkSystemPermissions();
    });

    registerHandler('request-microphone-permission', async () => {
      return await permissionService.requestMicrophonePermission();
    });

    registerHandler('open-system-preferences', async (event, preference) => {
      await permissionService.openSystemPreferences(preference);
    });

    registerHandler('check-permissions-completed', async () => {
      return await permissionService.checkKeychainCompleted();
    });

    // Content protection handlers are now properly handled by windowBridge
    // Removed duplicate registrations to prevent "Attempted to register a second handler" errors
  }

  /**
   * Register shortcut-related IPC handlers
   */
  private registerShortcutHandlers(): void {
    registerHandler('shortcut:saveShortcuts', async (event, shortcuts) => {
      await shortcutsService.handleSaveShortcuts(shortcuts);
    });

    registerHandler('shortcut:getDefaultShortcuts', async () => {
      return await shortcutsService.handleRestoreDefaults();
    });

    registerHandler('shortcut:openShortcutSettingsWindow', async () => {
      await shortcutsService.openShortcutSettingsWindow();
    });

    registerHandler('shortcut:closeShortcutSettingsWindow', async () => {
      await shortcutsService.closeShortcutSettingsWindow();
    });

    registerHandler('shortcut:toggleAllWindowsVisibility', async () => {
      await shortcutsService.toggleAllWindowsVisibility();
    });
  }

  /**
   * Register application-level IPC handlers
   */
  private registerAppHandlers(): void {
    registerHandler('quit-application', () => {
      app.quit();
    });

    // open-external handler is now properly handled by windowBridge with URL validation
    // Removed duplicate registration to prevent "Attempted to register a second handler" errors

    // open-personalize-page handler is now properly handled by windowBridge with error handling
    // Removed duplicate registration to prevent "Attempted to register a second handler" errors
  }

  /**
   * Register utility IPC handlers
   */
  private registerUtilityHandlers(): void {
    registerDirectHandler('get-preset-templates', () => {
      return presetRepository.getPresetTemplates();
    });

    registerDirectHandler('get-web-url', () => {
      return process.env.pickleglass_WEB_URL || 'http://localhost:3000';
    });

    // Legacy handlers for backward compatibility
    registerDirectHandler('settings:clear-api-key', async (event, { provider }) => {
      await settingsService.clearApiKey(provider);
    });

    registerDirectHandler('settings:set-selected-model', async (event, { type, modelId }) => {
      await settingsService.setSelectedModel(type, modelId);
    });

    registerDirectHandler('settings:get-ollama-status', async () => {
      return await settingsService.getOllamaStatus();
    });

    registerDirectHandler('settings:ensure-ollama-ready', async () => {
      await settingsService.ensureOllamaReady();
    });

    registerDirectHandler('settings:shutdown-ollama', async () => {
      await settingsService.shutdownOllama();
    });

    registerDirectHandler('update-google-search-setting', async (event, enabled) => {
      await listenService.handleUpdateGoogleSearchSetting(enabled);
    });

    // Additional LocalAI handlers
    registerDirectHandler('localai:run-diagnostics', async (event, service) => {
      return await localAIManager.runDiagnostics(service);
    });

    registerDirectHandler('localai:repair-service', async (event, service) => {
      return await localAIManager.repairService(service);
    });

    registerDirectHandler('localai:handle-error', async (event, { service, errorType, details }) => {
      return await localAIManager.handleError(service, errorType, details);
    });

    registerDirectHandler('localai:get-all-states', async () => {
      return await localAIManager.getAllServiceStates();
    });

    // Additional Ollama handlers
    registerDirectHandler('ollama:install', async () => {
      await ollamaService.handleInstall();
    });

    registerDirectHandler('ollama:start-service', async () => {
      await ollamaService.handleStartService();
    });

    registerDirectHandler('ollama:get-models', async () => {
      return await ollamaService.handleGetModels();
    });

    registerDirectHandler('ollama:is-model-installed', async (event, modelName) => {
      return await ollamaService.handleIsModelInstalled(modelName);
    });

    registerDirectHandler('ollama:warm-up-model', async (event, modelName) => {
      await ollamaService.handleWarmUpModel(modelName);
    });

    registerDirectHandler('ollama:auto-warm-up', async () => {
      await ollamaService.handleAutoWarmUp();
    });

    registerDirectHandler('ollama:get-warm-up-status', async () => {
      return await ollamaService.handleGetWarmUpStatus();
    });

    // Note: Model handlers are registered in registerModelHandlers() method
    // Duplicate handlers removed to prevent "Attempted to register a second handler" errors
  }

  /**
   * Setup event listeners for service events
   */
  private setupEventListeners(): void {
    // LocalAI Manager events
    localAIManager.on('install-progress', (service: string, data: unknown) => {
      const event = { service, ...(data as Record<string, unknown> || {}) };
      broadcastToAllWindows('localai:install-progress', event);
    });

    localAIManager.on('installation-complete', (service: string) => {
      broadcastToAllWindows('localai:installation-complete', { service });
    });

    localAIManager.on('error', (error: Error) => {
      broadcastToAllWindows('localai:error-occurred', error);
    });

    localAIManager.on('error-occurred', (error: Error) => {
      broadcastToAllWindows('localai:error-occurred', error);
    });

    localAIManager.on('model-ready', (data: unknown) => {
      broadcastToAllWindows('localai:model-ready', data);
    });

    localAIManager.on('state-changed', (service: string, state: unknown) => {
      const event = { service, ...(state as Record<string, unknown> || {}) };
      broadcastToAllWindows('localai:service-status-changed', event);
    });

    // Model State Service events
    modelStateService.on('state-updated', (state: unknown) => {
      broadcastToAllWindows('model-state:updated', state);
    });

    modelStateService.on('settings-updated', () => {
      broadcastToAllWindows('settings-updated', {});
    });

    modelStateService.on('force-show-apikey-header', () => {
      broadcastToAllWindows('force-show-apikey-header', {});
    });

    // Start periodic sync for LocalAI Manager
    localAIManager.startPeriodicSync();
  }

  /**
   * Send ask progress to renderer
   */
  sendAskProgress(win: BrowserWindow, progress: unknown): void {
    if (win && !win.isDestroyed()) {
      win.webContents.send('feature:ask:progress', progress);
    }
  }

  /**
   * Check if the bridge is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get bridge status information
   */
  getStatus(): Record<string, unknown> {
    return {
      initialized: this.initialized,
      handlers_registered: registeredHandlers.size,
      services: {
        settings: !!settingsService,
        auth: !!authService,
        model: !!modelStateService,
        localAI: !!localAIManager,
        ask: !!askService,
        listen: !!listenService,
        permissions: !!permissionService
      }
    };
  }

  /**
   * Get list of registered handlers
   */
  getRegisteredHandlers(): string[] {
    return Array.from(registeredHandlers);
  }

  /**
   * Shutdown the bridge and clean up handlers
   */
  async shutdown(): Promise<void> {
    console.log('[FeatureBridge] Shutting down and removing handlers...');
    
    // Clear the handler registry
    registeredHandlers.clear();
    this.initialized = false;
    
    console.log('[FeatureBridge] Shutdown completed');
  }
}

// Create and export singleton instance
const featureBridge = new FeatureBridge();

export default featureBridge;
export { FeatureBridge, type IFeatureBridge };

// Legacy CommonJS export for backward compatibility
module.exports = featureBridge;