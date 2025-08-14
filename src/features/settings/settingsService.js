const { ipcMain, BrowserWindow } = require('electron');
const Store = require('electron-store');
const authService = require('../common/services/authService');
const settingsRepository = require('./repositories');
const { getStoredApiKey, getStoredProvider, windowPool } = require('../../window/windowManager');

// New imports for common services
const modelStateService = require('../common/services/modelStateService');
const localAIManager = require('../common/services/localAIManager');
const aiFactory = require('../common/ai/factory');
const { getHealthMonitor } = require('../common/services/providerHealthMonitor');

const store = new Store({
    name: 'pickle-glass-settings',
    defaults: {
        users: {}
    }
});

// Configuration constants
const NOTIFICATION_CONFIG = {
    RELEVANT_WINDOW_TYPES: ['settings', 'main'],
    DEBOUNCE_DELAY: 300, // prevent spam during bulk operations (ms)
    MAX_RETRY_ATTEMPTS: 3,
    RETRY_BASE_DELAY: 1000, // exponential backoff base (ms)
};

// New facade functions for model state management
async function getModelSettings() {
    try {
        const [config, storedKeys, selectedModels, availableLlm, availableStt] = await Promise.all([
            modelStateService.getProviderConfig(),
            modelStateService.getAllApiKeys(),
            modelStateService.getSelectedModels(),
            modelStateService.getAvailableModels('llm'),
            modelStateService.getAvailableModels('stt')
        ]);
        
        return { success: true, data: { config, storedKeys, availableLlm, availableStt, selectedModels } };
    } catch (error) {
        console.error('[SettingsService] Error getting model settings:', error);
        return { success: false, error: error.message };
    }
}

async function clearApiKey(provider) {
    const success = await modelStateService.handleRemoveApiKey(provider);
    return { success };
}

async function setSelectedModel(type, modelId) {
    const success = await modelStateService.handleSetSelectedModel(type, modelId);
    return { success };
}

// LocalAI facade functions
async function getOllamaStatus() {
    return localAIManager.getServiceStatus('ollama');
}

async function ensureOllamaReady() {
    const status = await localAIManager.getServiceStatus('ollama');
    if (!status.installed || !status.running) {
        await localAIManager.startService('ollama');
    }
    return { success: true };
}

async function shutdownOllama() {
    return localAIManager.stopService('ollama');
}

// Custom Provider Management
async function getCustomProviders() {
    try {
        const uid = authService.getCurrentUserId();
        const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
        const providers = store.get(userKey, {});
        
        return { success: true, providers };
    } catch (error) {
        console.error('[SettingsService] Error getting custom providers:', error);
        return { success: false, error: error.message };
    }
}

async function saveCustomProvider(config) {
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
        const finalLlmModels = validation.models || llmModels;
        const finalSttModels = sttModels; // STT models need to be manually configured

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
    } catch (error) {
        console.error('[SettingsService] Error saving custom provider:', error);
        return { success: false, error: error.message };
    }
}

async function updateCustomProvider(config) {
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
    } catch (error) {
        console.error('[SettingsService] Error updating custom provider:', error);
        return { success: false, error: error.message };
    }
}

async function deleteCustomProvider(id) {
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
    } catch (error) {
        console.error('[SettingsService] Error deleting custom provider:', error);
        return { success: false, error: error.message };
    }
}

async function validateCustomProvider(baseUrl, apiKey, modelId) {
    try {
        const { CustomProvider } = require('../common/ai/providers/custom');
        const result = await CustomProvider.validateApiKey(apiKey, { baseUrl, modelId });
        return result;
    } catch (error) {
        console.error('[SettingsService] Error validating custom provider:', error);
        return { success: false, error: error.message };
    }
}

async function getCustomProviderHealth(id) {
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
    } catch (error) {
        console.error('[SettingsService] Error checking provider health:', error);
        return { success: false, error: error.message };
    }
}

// Team Provider Sharing
async function getTeamCustomProviders() {
    try {
        const uid = authService.getCurrentUserId();
        if (!uid) {
            return { success: false, error: 'User not authenticated' };
        }

        // Get team providers from repository (this would need to be implemented in settingsRepository)
        const teamProviders = await settingsRepository.getTeamProviders(uid);
        return { success: true, providers: teamProviders || {} };
    } catch (error) {
        console.error('[SettingsService] Error getting team custom providers:', error);
        return { success: false, error: error.message };
    }
}

async function shareCustomProviderWithTeam(providerId, teamMembers = []) {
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

        // This would need to be implemented in settingsRepository
        await settingsRepository.shareProviderWithTeam(providerId, sharedProvider, teamMembers);

        // Notify relevant windows
        windowNotificationManager.notifyRelevantWindows('team-providers-updated', {
            action: 'shared',
            providerId,
            teamMembers
        });

        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error sharing custom provider with team:', error);
        return { success: false, error: error.message };
    }
}

async function unshareCustomProviderFromTeam(providerId) {
    try {
        const uid = authService.getCurrentUserId();
        if (!uid) {
            return { success: false, error: 'User not authenticated' };
        }

        // This would need to be implemented in settingsRepository
        await settingsRepository.unshareProviderFromTeam(providerId, uid);

        // Notify relevant windows
        windowNotificationManager.notifyRelevantWindows('team-providers-updated', {
            action: 'unshared',
            providerId
        });

        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error unsharing custom provider from team:', error);
        return { success: false, error: error.message };
    }
}

async function getAvailableTeamMembers() {
    try {
        const uid = authService.getCurrentUserId();
        if (!uid) {
            return { success: false, error: 'User not authenticated' };
        }

        // This would get team members from the user's team/organization
        // Implementation would depend on the team structure in the database
        const teamMembers = await settingsRepository.getTeamMembers(uid);
        return { success: true, members: teamMembers || [] };
    } catch (error) {
        console.error('[SettingsService] Error getting team members:', error);
        return { success: false, error: error.message };
    }
}

// Provider Health Monitoring
async function startProviderHealthMonitoring(config = {}) {
    try {
        const healthMonitor = getHealthMonitor();
        
        // Set up event listeners for health status changes
        healthMonitor.on('provider-healthy', (status) => {
            windowNotificationManager.notifyRelevantWindows('provider-health-updated', {
                providerId: status.providerId,
                healthy: true,
                status
            });
        });

        healthMonitor.on('provider-unhealthy', (status) => {
            windowNotificationManager.notifyRelevantWindows('provider-health-updated', {
                providerId: status.providerId,
                healthy: false,
                status
            });
        });

        healthMonitor.on('health-check-completed', (summary) => {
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
    } catch (error) {
        console.error('[SettingsService] Error starting provider health monitoring:', error);
        return { success: false, error: error.message };
    }
}

async function stopProviderHealthMonitoring() {
    try {
        const healthMonitor = getHealthMonitor();
        healthMonitor.stopMonitoring();
        
        console.log('[SettingsService] Provider health monitoring stopped');
        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error stopping provider health monitoring:', error);
        return { success: false, error: error.message };
    }
}

async function getProviderHealthStatus() {
    try {
        const healthMonitor = getHealthMonitor();
        const summary = healthMonitor.getHealthSummary();
        
        return { success: true, health: summary };
    } catch (error) {
        console.error('[SettingsService] Error getting provider health status:', error);
        return { success: false, error: error.message };
    }
}

async function checkProviderHealth(providerId) {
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
    } catch (error) {
        console.error('[SettingsService] Error checking provider health:', error);
        return { success: false, error: error.message };
    }
}

async function getProviderHealthDetails(providerId) {
    try {
        const healthMonitor = getHealthMonitor();
        const status = healthMonitor.getProviderHealth(providerId);
        
        if (!status) {
            return { success: false, error: 'Provider health status not found' };
        }
        
        return { success: true, status };
    } catch (error) {
        console.error('[SettingsService] Error getting provider health details:', error);
        return { success: false, error: error.message };
    }
}

// Initialize custom providers on service start
async function initializeCustomProviders() {
    try {
        const result = await getCustomProviders();
        if (result.success) {
            for (const [id, config] of Object.entries(result.providers)) {
                aiFactory.registerCustomProvider(
                    id,
                    config.name,
                    config.baseUrl,
                    config.apiKey,
                    config.llmModels || [],
                    config.sttModels || []
                );
                console.log(`[SettingsService] Initialized custom provider: ${id}`);
            }
        }

        // Also initialize team-shared providers (if user is authenticated)
        const uid = authService.getCurrentUserId();
        if (uid) {
            const teamResult = await getTeamCustomProviders();
            if (teamResult.success) {
                for (const [id, config] of Object.entries(teamResult.providers)) {
                    // For team providers, we don't have the API key, so this would be read-only
                    // or would need a different mechanism for team API key management
                    console.log(`[SettingsService] Found team-shared provider: ${id} (${config.name})`);
                }
            }
        }
    } catch (error) {
        console.error('[SettingsService] Error initializing custom providers:', error);
    }
}


// window targeting system
class WindowNotificationManager {
    constructor() {
        this.pendingNotifications = new Map();
    }

    /**
     * Send notifications only to relevant windows
     * @param {string} event - Event name
     * @param {*} data - Event data
     * @param {object} options - Notification options
     */
    notifyRelevantWindows(event, data = null, options = {}) {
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

    sendToTargetWindows(event, data, windowTypes) {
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
            } catch (error) {
                console.warn(`[WindowNotificationManager] Failed to send ${event} to window:`, error.message);
            }
        });
    }

    getRelevantWindows(windowTypes) {
        const allWindows = BrowserWindow.getAllWindows();
        const relevantWindows = [];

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

    debounceNotification(key, fn, delay) {
        // Clear existing timeout
        if (this.pendingNotifications.has(key)) {
            clearTimeout(this.pendingNotifications.get(key));
        }

        // Set new timeout
        const timeoutId = setTimeout(() => {
            fn();
            this.pendingNotifications.delete(key);
        }, delay);

        this.pendingNotifications.set(key, timeoutId);
    }

    cleanup() {
        // Clear all pending notifications
        this.pendingNotifications.forEach(timeoutId => clearTimeout(timeoutId));
        this.pendingNotifications.clear();
    }
}

// Global instance
const windowNotificationManager = new WindowNotificationManager();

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
let currentSettings = null;

function getDefaultSettings() {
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

async function getSettings() {
    try {
        const uid = authService.getCurrentUserId();
        const userSettingsKey = uid ? `users.${uid}` : 'users.default';
        
        const defaultSettings = getDefaultSettings();
        const savedSettings = store.get(userSettingsKey, {});
        
        currentSettings = { ...defaultSettings, ...savedSettings };
        return currentSettings;
    } catch (error) {
        console.error('[SettingsService] Error getting settings from store:', error);
        return getDefaultSettings();
    }
}

async function saveSettings(settings) {
    try {
        const uid = authService.getCurrentUserId();
        const userSettingsKey = uid ? `users.${uid}` : 'users.default';
        
        const currentSaved = store.get(userSettingsKey, {});
        const newSettings = { ...currentSaved, ...settings };
        
        store.set(userSettingsKey, newSettings);
        currentSettings = newSettings;
        
        // Use smart notification system
        windowNotificationManager.notifyRelevantWindows('settings-updated', currentSettings);

        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error saving settings to store:', error);
        return { success: false, error: error.message };
    }
}

async function getPresets() {
    try {
        // The adapter now handles which presets to return based on login state.
        const presets = await settingsRepository.getPresets();
        return presets;
    } catch (error) {
        console.error('[SettingsService] Error getting presets:', error);
        return [];
    }
}

async function getPresetTemplates() {
    try {
        const templates = await settingsRepository.getPresetTemplates();
        return templates;
    } catch (error) {
        console.error('[SettingsService] Error getting preset templates:', error);
        return [];
    }
}

async function createPreset(title, prompt) {
    try {
        // The adapter injects the UID.
        const result = await settingsRepository.createPreset({ title, prompt });
        
        windowNotificationManager.notifyRelevantWindows('presets-updated', {
            action: 'created',
            presetId: result.id,
            title
        });
        
        return { success: true, id: result.id };
    } catch (error) {
        console.error('[SettingsService] Error creating preset:', error);
        return { success: false, error: error.message };
    }
}

async function updatePreset(id, title, prompt) {
    try {
        // The adapter injects the UID.
        await settingsRepository.updatePreset(id, { title, prompt });
        
        windowNotificationManager.notifyRelevantWindows('presets-updated', {
            action: 'updated',
            presetId: id,
            title
        });
        
        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error updating preset:', error);
        return { success: false, error: error.message };
    }
}

async function deletePreset(id) {
    try {
        // The adapter injects the UID.
        await settingsRepository.deletePreset(id);
        
        windowNotificationManager.notifyRelevantWindows('presets-updated', {
            action: 'deleted',
            presetId: id
        });
        
        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error deleting preset:', error);
        return { success: false, error: error.message };
    }
}

async function saveApiKey(apiKey, provider = 'openai') {
    try {
        // Use ModelStateService as the single source of truth for API key management
        const modelStateService = global.modelStateService;
        if (!modelStateService) {
            throw new Error('ModelStateService not initialized');
        }
        
        await modelStateService.setApiKey(provider, apiKey);
        
        // Notify windows
        BrowserWindow.getAllWindows().forEach(win => {
            if (!win.isDestroyed()) {
                win.webContents.send('api-key-validated', apiKey);
            }
        });
        
        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error saving API key:', error);
        return { success: false, error: error.message };
    }
}

async function removeApiKey() {
    try {
        // Use ModelStateService as the single source of truth for API key management
        const modelStateService = global.modelStateService;
        if (!modelStateService) {
            throw new Error('ModelStateService not initialized');
        }
        
        // Remove all API keys for all providers
        const providers = ['openai', 'anthropic', 'gemini', 'ollama', 'whisper'];
        for (const provider of providers) {
            await modelStateService.removeApiKey(provider);
        }
        
        // Notify windows
        BrowserWindow.getAllWindows().forEach(win => {
            if (!win.isDestroyed()) {
                win.webContents.send('api-key-removed');
            }
        });
        
        console.log('[SettingsService] API key removed for all providers');
        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error removing API key:', error);
        return { success: false, error: error.message };
    }
}

async function updateContentProtection(enabled) {
    try {
        const settings = await getSettings();
        settings.contentProtection = enabled;
        
        // Update content protection in main window
        const { app } = require('electron');
        const mainWindow = windowPool.get('main');
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setContentProtection(enabled);
        }
        
        return await saveSettings(settings);
    } catch (error) {
        console.error('[SettingsService] Error updating content protection:', error);
        return { success: false, error: error.message };
    }
}

async function getAutoUpdateSetting() {
    try {
        return settingsRepository.getAutoUpdate();
    } catch (error) {
        console.error('[SettingsService] Error getting auto update setting:', error);
        return true; // Fallback to enabled
    }
}

async function setAutoUpdateSetting(isEnabled) {
    try {
        await settingsRepository.setAutoUpdate(isEnabled);
        return { success: true };
    } catch (error) {
        console.error('[SettingsService] Error setting auto update setting:', error);
        return { success: false, error: error.message };
    }
}

async function initialize() {
    // cleanup 
    windowNotificationManager.cleanup();
    
    // Initialize custom providers
    await initializeCustomProviders();
    
    // Start provider health monitoring (with default settings)
    await startProviderHealthMonitoring();
    
    console.log('[SettingsService] Initialized and ready.');
}

// Cleanup function
async function cleanup() {
    windowNotificationManager.cleanup();
    
    // Stop health monitoring
    await stopProviderHealthMonitoring();
    
    console.log('[SettingsService] Cleaned up resources.');
}

function notifyPresetUpdate(action, presetId, title = null) {
    const data = { action, presetId };
    if (title) data.title = title;
    
    windowNotificationManager.notifyRelevantWindows('presets-updated', data);
}

module.exports = {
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