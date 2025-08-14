// factory.js

/**
 * @typedef {object} ModelOption
 * @property {string} id 
 * @property {string} name
 */

/**
 * @typedef {object} Provider
 * @property {string} name
 * @property {() => any} handler
 * @property {ModelOption[]} llmModels
 * @property {ModelOption[]} sttModels
 */

/**
 * @type {Object.<string, Provider>}
 */
const PROVIDERS = {
  'openai': {
      name: 'OpenAI',
      handler: () => require("./providers/openai"),
      llmModels: [
          { id: 'gpt-4.1', name: 'GPT-4.1' },
      ],
      sttModels: [
          { id: 'gpt-4o-mini-transcribe', name: 'GPT-4o Mini Transcribe' }
      ],
  },

  'openai-glass': {
      name: 'OpenAI (Glass)',
      handler: () => require("./providers/openai"),
      llmModels: [
          { id: 'gpt-4.1-glass', name: 'GPT-4.1 (glass)' },
      ],
      sttModels: [
          { id: 'gpt-4o-mini-transcribe-glass', name: 'GPT-4o Mini Transcribe (glass)' }
      ],
  },
  'gemini': {
      name: 'Gemini',
      handler: () => require("./providers/gemini"),
      llmModels: [
          { id: 'gemini-2.5-flash', name: 'Gemini 2.5 Flash' },
      ],
      sttModels: [
          { id: 'gemini-live-2.5-flash-preview', name: 'Gemini Live 2.5 Flash' }
      ],
  },
  'anthropic': {
      name: 'Anthropic',
      handler: () => require("./providers/anthropic"),
      llmModels: [
          { id: 'claude-3-5-sonnet-20241022', name: 'Claude 3.5 Sonnet' },
      ],
      sttModels: [],
  },
  'deepgram': {
    name: 'Deepgram',
    handler: () => require("./providers/deepgram"),
    llmModels: [],
    sttModels: [
        { id: 'nova-3', name: 'Nova-3 (General)' },
        ],
    },
  'ollama': {
      name: 'Ollama (Local)',
      handler: () => require("./providers/ollama"),
      llmModels: [], // Dynamic models populated from installed Ollama models
      sttModels: [], // Ollama doesn't support STT yet
  },
  'whisper': {
      name: 'Whisper (Local)',
      handler: () => {
          // This needs to remain a function due to its conditional logic for renderer/main process
          if (typeof window === 'undefined') {
              const { WhisperProvider } = require("./providers/whisper");
              return new WhisperProvider();
          }
          // Return a dummy object for the renderer process
          return {
              validateApiKey: async () => ({ success: true }), // Mock validate for renderer
              createSTT: () => { throw new Error('Whisper STT is only available in main process'); },
          };
      },
      llmModels: [],
      sttModels: [
          { id: 'whisper-tiny', name: 'Whisper Tiny (39M)' },
          { id: 'whisper-base', name: 'Whisper Base (74M)' },
          { id: 'whisper-small', name: 'Whisper Small (244M)' },
          { id: 'whisper-medium', name: 'Whisper Medium (769M)' },
      ],
  },
};

/**
 * Storage for dynamically registered custom providers
 * @type {Object.<string, Provider>}
 */
const CUSTOM_PROVIDERS = {};

function sanitizeModelId(model) {
  return (typeof model === 'string') ? model.replace(/-glass$/, '') : model;
}

/**
 * Get all providers (built-in + custom)
 * @returns {Object.<string, Provider>}
 */
function getAllProviders() {
  return { ...PROVIDERS, ...CUSTOM_PROVIDERS };
}

/**
 * Register a custom provider
 * @param {string} id - Unique provider ID
 * @param {string} name - Display name
 * @param {string} baseUrl - Provider base URL
 * @param {string} apiKey - API key
 * @param {ModelOption[]} llmModels - Available LLM models
 * @param {ModelOption[]} sttModels - Available STT models
 * @param {object} [config={}] - Additional configuration
 * @returns {boolean} Success status
 */
function registerCustomProvider(id, name, baseUrl, apiKey, llmModels = [], sttModels = [], config = {}) {
  try {
    if (!id || !name || !baseUrl || !apiKey) {
      throw new Error('Missing required parameters: id, name, baseUrl, apiKey');
    }

    // Validate ID format (alphanumeric + hyphens/underscores)
    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error('Provider ID must contain only alphanumeric characters, hyphens, and underscores');
    }

    // Check for conflicts with built-in providers
    if (PROVIDERS[id]) {
      throw new Error(`Provider ID '${id}' conflicts with built-in provider`);
    }

    CUSTOM_PROVIDERS[id] = {
      name,
      baseUrl,
      apiKey,
      config,
      isCustom: true,
      handler: () => {
        const provider = require("./providers/custom");
        return {
          ...provider,
          // Inject configuration for this specific custom provider
          createLLM: (opts) => provider.createLLM({ ...opts, baseUrl, apiKey, ...config }),
          createSTT: (opts) => provider.createSTT({ ...opts, baseUrl, apiKey, ...config }),
          createStreamingLLM: (opts) => provider.createStreamingLLM({ ...opts, baseUrl, apiKey, ...config }),
        };
      },
      llmModels,
      sttModels,
    };

    console.log(`[AIFactory] Registered custom provider: ${id} (${name})`);
    return true;
  } catch (error) {
    console.error(`[AIFactory] Failed to register custom provider '${id}':`, error.message);
    return false;
  }
}

/**
 * Unregister a custom provider
 * @param {string} id - Provider ID to remove
 * @returns {boolean} Success status
 */
function unregisterCustomProvider(id) {
  if (CUSTOM_PROVIDERS[id]) {
    delete CUSTOM_PROVIDERS[id];
    console.log(`[AIFactory] Unregistered custom provider: ${id}`);
    return true;
  }
  return false;
}

/**
 * Get custom providers only
 * @returns {Object.<string, Provider>}
 */
function getCustomProviders() {
  return { ...CUSTOM_PROVIDERS };
}

/**
 * Update models for a custom provider
 * @param {string} id - Provider ID
 * @param {ModelOption[]} llmModels - LLM models
 * @param {ModelOption[]} sttModels - STT models
 * @returns {boolean} Success status
 */
function updateCustomProviderModels(id, llmModels = [], sttModels = []) {
  if (CUSTOM_PROVIDERS[id]) {
    CUSTOM_PROVIDERS[id].llmModels = llmModels;
    CUSTOM_PROVIDERS[id].sttModels = sttModels;
    console.log(`[AIFactory] Updated models for custom provider: ${id}`);
    return true;
  }
  return false;
}

/**
 * Check if a provider is custom
 * @param {string} id - Provider ID
 * @returns {boolean}
 */
function isCustomProvider(id) {
  return !!CUSTOM_PROVIDERS[id];
}

function createSTT(provider, opts) {
  if (provider === 'openai-glass') provider = 'openai';
  
  const allProviders = getAllProviders();
  const handler = allProviders[provider]?.handler();
  if (!handler?.createSTT) {
      throw new Error(`STT not supported for provider: ${provider}`);
  }
  if (opts && opts.model) {
    opts = { ...opts, model: sanitizeModelId(opts.model) };
  }
  return handler.createSTT(opts);
}

function createLLM(provider, opts) {
  if (provider === 'openai-glass') provider = 'openai';

  const allProviders = getAllProviders();
  const handler = allProviders[provider]?.handler();
  if (!handler?.createLLM) {
      throw new Error(`LLM not supported for provider: ${provider}`);
  }
  if (opts && opts.model) {
    opts = { ...opts, model: sanitizeModelId(opts.model) };
  }
  return handler.createLLM(opts);
}

function createStreamingLLM(provider, opts) {
  if (provider === 'openai-glass') provider = 'openai';
  
  const allProviders = getAllProviders();
  const handler = allProviders[provider]?.handler();
  if (!handler?.createStreamingLLM) {
      throw new Error(`Streaming LLM not supported for provider: ${provider}`);
  }
  if (opts && opts.model) {
    opts = { ...opts, model: sanitizeModelId(opts.model) };
  }
  return handler.createStreamingLLM(opts);
}

function getProviderClass(providerId) {
    const allProviders = getAllProviders();
    const providerConfig = allProviders[providerId];
    if (!providerConfig) return null;
    
    // Handle special cases for glass providers
    let actualProviderId = providerId;
    if (providerId === 'openai-glass') {
        actualProviderId = 'openai';
    }
    
    // For custom providers, return the CustomProvider class
    if (providerConfig.isCustom) {
        const module = require("./providers/custom");
        return module.CustomProvider;
    }
    
    // The handler function returns the module, from which we get the class.
    const module = providerConfig.handler();
    
    // Map provider IDs to their actual exported class names
    const classNameMap = {
        'openai': 'OpenAIProvider',
        'anthropic': 'AnthropicProvider',
        'gemini': 'GeminiProvider',
        'deepgram': 'DeepgramProvider',
        'ollama': 'OllamaProvider',
        'whisper': 'WhisperProvider'
    };
    
    const className = classNameMap[actualProviderId];
    return className ? module[className] : null;
}

function getAvailableProviders() {
  const stt = [];
  const llm = [];
  const allProviders = getAllProviders();
  for (const [id, provider] of Object.entries(allProviders)) {
      if (provider.sttModels.length > 0) stt.push(id);
      if (provider.llmModels.length > 0) llm.push(id);
  }
  return { stt: [...new Set(stt)], llm: [...new Set(llm)] };
}

module.exports = {
  PROVIDERS,
  createSTT,
  createLLM,
  createStreamingLLM,
  getProviderClass,
  getAvailableProviders,
  // Custom provider management
  getAllProviders,
  registerCustomProvider,
  unregisterCustomProvider,
  getCustomProviders,
  updateCustomProviderModels,
  isCustomProvider,
};