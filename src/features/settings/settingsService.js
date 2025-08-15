"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getSettings = getSettings;
exports.saveSettings = saveSettings;
exports.getModelSettings = getModelSettings;
exports.clearApiKey = clearApiKey;
exports.setSelectedModel = setSelectedModel;
exports.getOllamaStatus = getOllamaStatus;
exports.ensureOllamaReady = ensureOllamaReady;
exports.shutdownOllama = shutdownOllama;
exports.getCustomProviders = getCustomProviders;
exports.saveCustomProvider = saveCustomProvider;
exports.updateCustomProvider = updateCustomProvider;
exports.deleteCustomProvider = deleteCustomProvider;
exports.validateCustomProvider = validateCustomProvider;
exports.getCustomProviderHealth = getCustomProviderHealth;
exports.getTeamCustomProviders = getTeamCustomProviders;
exports.shareCustomProviderWithTeam = shareCustomProviderWithTeam;
exports.unshareCustomProviderFromTeam = unshareCustomProviderFromTeam;
exports.getAvailableTeamMembers = getAvailableTeamMembers;
exports.startProviderHealthMonitoring = startProviderHealthMonitoring;
exports.stopProviderHealthMonitoring = stopProviderHealthMonitoring;
exports.getProviderHealthStatus = getProviderHealthStatus;
exports.checkProviderHealth = checkProviderHealth;
exports.getProviderHealthDetails = getProviderHealthDetails;
exports.getPresets = getPresets;
exports.getPresetTemplates = getPresetTemplates;
exports.createPreset = createPreset;
exports.updatePreset = updatePreset;
exports.deletePreset = deletePreset;
exports.saveApiKey = saveApiKey;
exports.removeApiKey = removeApiKey;
exports.updateContentProtection = updateContentProtection;
exports.getAutoUpdateSetting = getAutoUpdateSetting;
exports.setAutoUpdateSetting = setAutoUpdateSetting;
exports.initialize = initialize;
exports.cleanup = cleanup;
exports.notifyPresetUpdate = notifyPresetUpdate;
const electron_1 = require("electron");
const electron_store_1 = __importDefault(require("electron-store"));
const authService_1 = __importDefault(require("../common/services/authService"));
const repositories_1 = __importDefault(require("./repositories"));
const modelStateService_1 = __importDefault(require("../common/services/modelStateService"));
const localAIManager_1 = __importDefault(require("../common/services/localAIManager"));
const aiFactory = __importStar(require("../common/ai/factory"));
const providerHealthMonitor_1 = require("../common/services/providerHealthMonitor");
// Import window pool - need to handle this carefully due to circular deps
let windowPool;
try {
    const { windowPool: pool } = require('../../window/windowManager');
    windowPool = pool;
}
catch {
    // Create stub if not available
    windowPool = new Map();
}
// ============================================================================
// Configuration and Constants
// ============================================================================
const store = new electron_store_1.default({
    name: 'pickle-glass-settings',
    defaults: {
        users: {},
        customProviders: {}
    }
});
// Configuration constants
const NOTIFICATION_CONFIG = {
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
let currentSettings = null;
// ============================================================================
// Window Notification Manager
// ============================================================================
/**
 * Manages notifications to specific window types
 */
class WindowNotificationManager {
    constructor() {
        this.pendingNotifications = new Map();
    }
    /**
     * Send notifications only to relevant windows
     * @param event Event name
     * @param data Event data
     * @param options Notification options
     */
    notifyRelevantWindows(event, data = null, options = {}) {
        const { windowTypes = NOTIFICATION_CONFIG.RELEVANT_WINDOW_TYPES, debounce = NOTIFICATION_CONFIG.DEBOUNCE_DELAY } = options;
        if (debounce > 0) {
            this.debounceNotification(event, () => {
                this.sendToTargetWindows(event, data, windowTypes);
            }, debounce);
        }
        else {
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
                }
                else {
                    win.webContents.send(event);
                }
            }
            catch (error) {
                console.warn(`[WindowNotificationManager] Failed to send ${event} to window:`, error.message);
            }
        });
    }
    getRelevantWindows(windowTypes) {
        const allWindows = electron_1.BrowserWindow.getAllWindows();
        const relevantWindows = [];
        allWindows.forEach(win => {
            if (win.isDestroyed())
                return;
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
// Global notification manager instance
const windowNotificationManager = new WindowNotificationManager();
// ============================================================================
// Core Settings Functions
// ============================================================================
/**
 * Get default settings based on platform
 */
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
/**
 * Get settings from store
 */
async function getSettings() {
    try {
        const uid = authService_1.default.getCurrentUserId();
        const userSettingsKey = uid ? `users.${uid}` : 'users.default';
        const defaultSettings = getDefaultSettings();
        const savedSettings = store.get(userSettingsKey, {});
        currentSettings = { ...defaultSettings, ...savedSettings };
        return currentSettings;
    }
    catch (error) {
        console.error('[SettingsService] Error getting settings from store:', error);
        return getDefaultSettings();
    }
}
/**
 * Save settings to store
 */
async function saveSettings(settings) {
    try {
        const uid = authService_1.default.getCurrentUserId();
        const userSettingsKey = uid ? `users.${uid}` : 'users.default';
        const currentSaved = store.get(userSettingsKey, {});
        const newSettings = { ...currentSaved, ...settings };
        store.set(userSettingsKey, newSettings);
        currentSettings = newSettings;
        // Use smart notification system
        windowNotificationManager.notifyRelevantWindows('settings-updated', currentSettings);
        return { success: true };
    }
    catch (error) {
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
async function getModelSettings() {
    try {
        const [config, storedKeys, selectedModels, availableLlm, availableStt] = await Promise.all([
            modelStateService_1.default.getProviderConfig(),
            modelStateService_1.default.getAllApiKeys(),
            modelStateService_1.default.getSelectedModels(),
            modelStateService_1.default.getAvailableModels('llm'),
            modelStateService_1.default.getAvailableModels('stt')
        ]);
        return { success: true, data: { config, storedKeys, availableLlm, availableStt, selectedModels } };
    }
    catch (error) {
        console.error('[SettingsService] Error getting model settings:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Clear API key for a provider
 */
async function clearApiKey(provider) {
    const success = await modelStateService_1.default.handleRemoveApiKey(provider);
    return { success };
}
/**
 * Set selected model for a provider type
 */
async function setSelectedModel(type, modelId) {
    const success = await modelStateService_1.default.handleSetSelectedModel(type, modelId);
    return { success };
}
// ============================================================================
// LocalAI Functions
// ============================================================================
/**
 * Get Ollama service status
 */
async function getOllamaStatus() {
    return localAIManager_1.default.getServiceStatus('ollama');
}
/**
 * Ensure Ollama is ready (install and start if needed)
 */
async function ensureOllamaReady() {
    const status = await localAIManager_1.default.getServiceStatus('ollama');
    if (!status.installed || !status.running) {
        await localAIManager_1.default.startService('ollama');
    }
    return { success: true };
}
/**
 * Shutdown Ollama service
 */
async function shutdownOllama() {
    return localAIManager_1.default.stopService('ollama');
}
// ============================================================================
// Custom Provider Management
// ============================================================================
/**
 * Get custom providers for current user
 */
async function getCustomProviders() {
    try {
        const uid = authService_1.default.getCurrentUserId();
        const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
        const providers = store.get(userKey, {});
        return { success: true, providers };
    }
    catch (error) {
        console.error('[SettingsService] Error getting custom providers:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Save custom provider configuration
 */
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
        const uid = authService_1.default.getCurrentUserId();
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
        const registered = aiFactory.registerCustomProvider(id, name, baseUrl, apiKey, finalLlmModels, finalSttModels);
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
    }
    catch (error) {
        console.error('[SettingsService] Error saving custom provider:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Update custom provider configuration
 */
async function updateCustomProvider(config) {
    try {
        const { id, name, baseUrl, apiKey, llmModels = [], sttModels = [] } = config;
        if (!id) {
            return { success: false, error: 'Provider ID is required' };
        }
        // Get existing provider
        const uid = authService_1.default.getCurrentUserId();
        const userKey = uid ? `customProviders.${uid}` : 'customProviders.default';
        const providers = store.get(userKey, {});
        if (!providers[id]) {
            return { success: false, error: 'Provider not found' };
        }
        // Validate if API key or base URL changed
        if (apiKey || baseUrl) {
            const { CustomProvider } = require('../common/ai/providers/custom');
            const validation = await CustomProvider.validateApiKey(apiKey || providers[id].apiKey, { baseUrl: baseUrl || providers[id].baseUrl });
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
        const registered = aiFactory.registerCustomProvider(id, providers[id].name, providers[id].baseUrl, providers[id].apiKey, providers[id].llmModels, providers[id].sttModels);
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
    }
    catch (error) {
        console.error('[SettingsService] Error updating custom provider:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Delete custom provider
 */
async function deleteCustomProvider(id) {
    try {
        if (!id) {
            return { success: false, error: 'Provider ID is required' };
        }
        // Remove from user settings
        const uid = authService_1.default.getCurrentUserId();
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
    }
    catch (error) {
        console.error('[SettingsService] Error deleting custom provider:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Validate custom provider configuration
 */
async function validateCustomProvider(baseUrl, apiKey, modelId) {
    try {
        const { CustomProvider } = require('../common/ai/providers/custom');
        const result = await CustomProvider.validateApiKey(apiKey, { baseUrl, modelId });
        return result;
    }
    catch (error) {
        console.error('[SettingsService] Error validating custom provider:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Get health status for custom provider
 */
async function getCustomProviderHealth(id) {
    try {
        const uid = authService_1.default.getCurrentUserId();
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
    }
    catch (error) {
        console.error('[SettingsService] Error checking provider health:', error);
        return { success: false, error: error.message };
    }
}
// ============================================================================
// Team Provider Sharing (Stubs - requires implementation)
// ============================================================================
async function getTeamCustomProviders() {
    try {
        const uid = authService_1.default.getCurrentUserId();
        if (!uid) {
            return { success: false, error: 'User not authenticated' };
        }
        // Get team providers from repository (this would need to be implemented in settingsRepository)
        const teamProviders = await repositories_1.default.getTeamProviders(uid);
        return { success: true, providers: teamProviders || {} };
    }
    catch (error) {
        console.error('[SettingsService] Error getting team custom providers:', error);
        return { success: false, error: error.message };
    }
}
async function shareCustomProviderWithTeam(providerId, teamMembers = []) {
    try {
        const uid = authService_1.default.getCurrentUserId();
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
        await repositories_1.default.shareProviderWithTeam(providerId, sharedProvider, teamMembers);
        // Notify relevant windows
        windowNotificationManager.notifyRelevantWindows('team-providers-updated', {
            action: 'shared',
            providerId,
            teamMembers
        });
        return { success: true };
    }
    catch (error) {
        console.error('[SettingsService] Error sharing custom provider with team:', error);
        return { success: false, error: error.message };
    }
}
async function unshareCustomProviderFromTeam(providerId) {
    try {
        const uid = authService_1.default.getCurrentUserId();
        if (!uid) {
            return { success: false, error: 'User not authenticated' };
        }
        // This would need to be implemented in settingsRepository
        await repositories_1.default.unshareProviderFromTeam(providerId, uid);
        // Notify relevant windows
        windowNotificationManager.notifyRelevantWindows('team-providers-updated', {
            action: 'unshared',
            providerId
        });
        return { success: true };
    }
    catch (error) {
        console.error('[SettingsService] Error unsharing custom provider from team:', error);
        return { success: false, error: error.message };
    }
}
async function getAvailableTeamMembers() {
    try {
        const uid = authService_1.default.getCurrentUserId();
        if (!uid) {
            return { success: false, error: 'User not authenticated' };
        }
        // This would get team members from the user's team/organization
        // Implementation would depend on the team structure in the database
        const teamMembers = await repositories_1.default.getTeamMembers(uid);
        return { success: true, members: teamMembers || [] };
    }
    catch (error) {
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
async function startProviderHealthMonitoring(config = {}) {
    try {
        const healthMonitor = (0, providerHealthMonitor_1.getHealthMonitor)();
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
    }
    catch (error) {
        console.error('[SettingsService] Error starting provider health monitoring:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Stop provider health monitoring
 */
async function stopProviderHealthMonitoring() {
    try {
        const healthMonitor = (0, providerHealthMonitor_1.getHealthMonitor)();
        healthMonitor.stopMonitoring();
        console.log('[SettingsService] Provider health monitoring stopped');
        return { success: true };
    }
    catch (error) {
        console.error('[SettingsService] Error stopping provider health monitoring:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Get provider health status summary
 */
async function getProviderHealthStatus() {
    try {
        const healthMonitor = (0, providerHealthMonitor_1.getHealthMonitor)();
        const summary = healthMonitor.getHealthSummary();
        return { success: true, health: summary };
    }
    catch (error) {
        console.error('[SettingsService] Error getting provider health status:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Check health of specific provider
 */
async function checkProviderHealth(providerId) {
    try {
        const healthMonitor = (0, providerHealthMonitor_1.getHealthMonitor)();
        const status = await healthMonitor.checkProvider(providerId);
        // Notify windows of the updated status
        windowNotificationManager.notifyRelevantWindows('provider-health-updated', {
            providerId,
            healthy: status.healthy,
            status
        });
        return { success: true, status };
    }
    catch (error) {
        console.error('[SettingsService] Error checking provider health:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Get detailed health information for provider
 */
async function getProviderHealthDetails(providerId) {
    try {
        const healthMonitor = (0, providerHealthMonitor_1.getHealthMonitor)();
        const status = healthMonitor.getProviderHealth(providerId);
        if (!status) {
            return { success: false, error: 'Provider health status not found' };
        }
        return { success: true, status };
    }
    catch (error) {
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
async function getPresets() {
    try {
        // The adapter now handles which presets to return based on login state.
        const presets = await repositories_1.default.getPresets();
        return presets;
    }
    catch (error) {
        console.error('[SettingsService] Error getting presets:', error);
        return [];
    }
}
/**
 * Get preset templates
 */
async function getPresetTemplates() {
    try {
        const templates = await repositories_1.default.getPresetTemplates();
        return templates;
    }
    catch (error) {
        console.error('[SettingsService] Error getting preset templates:', error);
        return [];
    }
}
/**
 * Create new preset
 */
async function createPreset(title, prompt) {
    try {
        // The adapter injects the UID.
        const result = await repositories_1.default.createPreset({ title, prompt });
        windowNotificationManager.notifyRelevantWindows('presets-updated', {
            action: 'created',
            presetId: result.id,
            title
        });
        return { success: true, id: result.id };
    }
    catch (error) {
        console.error('[SettingsService] Error creating preset:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Update existing preset
 */
async function updatePreset(id, title, prompt) {
    try {
        // The adapter injects the UID.
        await repositories_1.default.updatePreset(id, { title, prompt });
        windowNotificationManager.notifyRelevantWindows('presets-updated', {
            action: 'updated',
            presetId: id,
            title
        });
        return { success: true };
    }
    catch (error) {
        console.error('[SettingsService] Error updating preset:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Delete preset
 */
async function deletePreset(id) {
    try {
        // The adapter injects the UID.
        await repositories_1.default.deletePreset(id);
        windowNotificationManager.notifyRelevantWindows('presets-updated', {
            action: 'deleted',
            presetId: id
        });
        return { success: true };
    }
    catch (error) {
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
async function saveApiKey(apiKey, provider = 'openai') {
    try {
        // Use ModelStateService as the single source of truth for API key management
        const modelStateServiceInstance = global.modelStateService;
        if (!modelStateServiceInstance) {
            throw new Error('ModelStateService not initialized');
        }
        await modelStateServiceInstance.setApiKey(provider, apiKey);
        // Notify windows
        electron_1.BrowserWindow.getAllWindows().forEach(win => {
            if (!win.isDestroyed()) {
                win.webContents.send('api-key-validated', apiKey);
            }
        });
        return { success: true };
    }
    catch (error) {
        console.error('[SettingsService] Error saving API key:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Remove API keys for all providers
 */
async function removeApiKey() {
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
        electron_1.BrowserWindow.getAllWindows().forEach(win => {
            if (!win.isDestroyed()) {
                win.webContents.send('api-key-removed');
            }
        });
        console.log('[SettingsService] API key removed for all providers');
        return { success: true };
    }
    catch (error) {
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
async function updateContentProtection(enabled) {
    try {
        const settings = await getSettings();
        settings.contentProtection = enabled;
        // Update content protection in main window
        const mainWindow = windowPool.get('main');
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setContentProtection(enabled);
        }
        return await saveSettings(settings);
    }
    catch (error) {
        console.error('[SettingsService] Error updating content protection:', error);
        return { success: false, error: error.message };
    }
}
/**
 * Get auto update setting
 */
async function getAutoUpdateSetting() {
    try {
        return repositories_1.default.getAutoUpdate();
    }
    catch (error) {
        console.error('[SettingsService] Error getting auto update setting:', error);
        return true; // Fallback to enabled
    }
}
/**
 * Set auto update setting
 */
async function setAutoUpdateSetting(isEnabled) {
    try {
        await repositories_1.default.setAutoUpdate(isEnabled);
        return { success: true };
    }
    catch (error) {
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
async function initializeCustomProviders() {
    try {
        const result = await getCustomProviders();
        if (result.success) {
            for (const [id, config] of Object.entries(result.providers || {})) {
                aiFactory.registerCustomProvider(id, config.name, config.baseUrl, config.apiKey, config.llmModels || [], config.sttModels || []);
                console.log(`[SettingsService] Initialized custom provider: ${id}`);
            }
        }
        // Also initialize team-shared providers (if user is authenticated)
        const uid = authService_1.default.getCurrentUserId();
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
    }
    catch (error) {
        console.error('[SettingsService] Error initializing custom providers:', error);
    }
}
/**
 * Initialize the settings service
 */
async function initialize() {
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
async function cleanup() {
    windowNotificationManager.cleanup();
    // Stop health monitoring
    await stopProviderHealthMonitoring();
    console.log('[SettingsService] Cleaned up resources.');
}
/**
 * Notify preset update
 */
function notifyPresetUpdate(action, presetId, title) {
    const data = { action, presetId };
    if (title)
        data.title = title;
    windowNotificationManager.notifyRelevantWindows('presets-updated', data);
}
// ============================================================================
// Default Export Object (for compatibility)
// ============================================================================
exports.default = {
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
