/**
 * AI Provider Factory with comprehensive TypeScript support
 * Manages all AI providers including OpenAI, Anthropic, Gemini, Ollama, Deepgram, and Whisper
 * 
 * Features:
 * - Type-safe provider registration and management
 * - Custom provider support with full type safety
 * - Model sanitization and provider switching
 * - Comprehensive error handling
 */

import {
  FactoryModelOption,
  FactoryProviderConfig,
  FactoryProviderRegistry,
  ProviderClass,
  ProviderValidationResult,
  FactorySTTOptions,
  FactorySTTSession,
  FactoryLLMOptions,
  FactoryLLMProvider,
  FactoryStreamingLLMProvider,
  FactoryChatMessage,
  AvailableProviders,
  AIProviderFactory
} from '@mindstream/types';

/**
 * Built-in provider configurations with strict typing
 */
const PROVIDERS: FactoryProviderRegistry = {
  'openai': {
    name: 'OpenAI',
    handler: () => require("./providers/openai"),
    llmModels: [
      { id: 'gpt-4-turbo-preview', name: 'GPT-4 Turbo' },
      { id: 'gpt-4o', name: 'GPT-4o' },
      { id: 'gpt-4o-mini', name: 'GPT-4o Mini' },
      { id: 'gpt-3.5-turbo', name: 'GPT-3.5 Turbo' },
    ],
    sttModels: [
      { id: 'gpt-4o-mini-transcribe', name: 'GPT-4o Mini Transcribe' }
    ],
  },

  'openai-glass': {
    name: 'OpenAI (Glass)',
    handler: () => require("./providers/openai"),
    llmModels: [
      { id: 'gpt-4-turbo-preview-glass', name: 'GPT-4 Turbo (glass)' },
      { id: 'gpt-4o-glass', name: 'GPT-4o (glass)' },
      { id: 'gpt-4o-mini-glass', name: 'GPT-4o Mini (glass)' },
      { id: 'gpt-3.5-turbo-glass', name: 'GPT-3.5 Turbo (glass)' },
    ],
    sttModels: [
      { id: 'gpt-4o-mini-transcribe-glass', name: 'GPT-4o Mini Transcribe (glass)' }
    ],
  },

  'gemini': {
    name: 'Gemini',
    handler: () => require("./providers/gemini"),
    llmModels: [
      { id: 'gemini-2.0-flash-exp', name: 'Gemini 2.0 Flash' },
      { id: 'gemini-1.5-pro', name: 'Gemini 1.5 Pro' },
      { id: 'gemini-1.5-flash', name: 'Gemini 1.5 Flash' },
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
      { id: 'claude-3-opus-20240229', name: 'Claude 3 Opus' },
      { id: 'claude-3-haiku-20240307', name: 'Claude 3 Haiku' },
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
      if (typeof globalThis.window === 'undefined') {
        const { WhisperProvider } = require("./providers/whisper");
        return new WhisperProvider();
      }
      // Return a dummy object for the renderer process
      return {
        validateApiKey: async (): Promise<ProviderValidationResult> => ({ success: true }), // Mock validate for renderer
        createSTT: (): never => { 
          throw new Error('Whisper STT is only available in main process'); 
        },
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
 */
const CUSTOM_PROVIDERS: FactoryProviderRegistry = {};

/**
 * Sanitize model ID by removing -glass suffix
 */
function sanitizeModelId(model: string | undefined): string | undefined {
  return typeof model === 'string' ? model.replace(/-glass$/, '') : model;
}

/**
 * Get all providers (built-in + custom)
 */
function getAllProviders(): FactoryProviderRegistry {
  return { ...PROVIDERS, ...CUSTOM_PROVIDERS };
}

/**
 * Register a custom provider with comprehensive validation
 */
function registerCustomProvider(
  id: string,
  name: string,
  baseUrl: string,
  apiKey: string,
  llmModels: FactoryModelOption[] = [],
  sttModels: FactoryModelOption[] = [],
  config: Record<string, any> = {}
): boolean {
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
          createLLM: (opts: FactoryLLMOptions) => provider.createLLM({ ...opts, baseUrl, apiKey, ...config }),
          createSTT: (opts: FactorySTTOptions) => provider.createSTT({ ...opts, baseUrl, apiKey, ...config }),
          createStreamingLLM: (opts: FactoryLLMOptions) => provider.createStreamingLLM({ ...opts, baseUrl, apiKey, ...config }),
        };
      },
      llmModels,
      sttModels,
    };

    console.log(`[AIFactory] Registered custom provider: ${id} (${name})`);
    return true;
  } catch (error) {
    console.error(`[AIFactory] Failed to register custom provider '${id}':`, (error as Error).message);
    return false;
  }
}

/**
 * Unregister a custom provider
 */
function unregisterCustomProvider(id: string): boolean {
  if (CUSTOM_PROVIDERS[id]) {
    delete CUSTOM_PROVIDERS[id];
    console.log(`[AIFactory] Unregistered custom provider: ${id}`);
    return true;
  }
  return false;
}

/**
 * Get custom providers only
 */
function getCustomProviders(): FactoryProviderRegistry {
  return { ...CUSTOM_PROVIDERS };
}

/**
 * Update models for a custom provider
 */
function updateCustomProviderModels(
  id: string,
  llmModels: FactoryModelOption[] = [],
  sttModels: FactoryModelOption[] = []
): boolean {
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
 */
function isCustomProvider(id: string): boolean {
  return !!CUSTOM_PROVIDERS[id];
}

/**
 * Create STT session with type safety
 */
function createSTT(provider: string, opts: FactorySTTOptions): FactorySTTSession {
  if (provider === 'openai-glass') provider = 'openai';
  
  const allProviders = getAllProviders();
  const handler = allProviders[provider]?.handler();
  if (!handler?.createSTT) {
    throw new Error(`STT not supported for provider: ${provider}`);
  }
  
  const sanitizedOpts = opts.model ? { ...opts, model: sanitizeModelId(opts.model) } : opts;
  return handler.createSTT(sanitizedOpts);
}

/**
 * Create LLM instance with type safety
 */
function createLLM(provider: string, opts: FactoryLLMOptions): FactoryLLMProvider {
  if (provider === 'openai-glass') provider = 'openai';

  const allProviders = getAllProviders();
  const handler = allProviders[provider]?.handler();
  if (!handler?.createLLM) {
    throw new Error(`LLM not supported for provider: ${provider}`);
  }
  
  const sanitizedOpts = opts.model ? { ...opts, model: sanitizeModelId(opts.model) } : opts;
  return handler.createLLM(sanitizedOpts);
}

/**
 * Create streaming LLM instance with type safety
 */
function createStreamingLLM(provider: string, opts: FactoryLLMOptions): FactoryStreamingLLMProvider {
  if (provider === 'openai-glass') provider = 'openai';
  
  const allProviders = getAllProviders();
  const handler = allProviders[provider]?.handler();
  if (!handler?.createStreamingLLM) {
    throw new Error(`Streaming LLM not supported for provider: ${provider}`);
  }
  
  const sanitizedOpts = opts.model ? { ...opts, model: sanitizeModelId(opts.model) } : opts;
  return handler.createStreamingLLM(sanitizedOpts);
}

/**
 * Get provider class for validation and health checks
 */
function getProviderClass(providerId: string): ProviderClass | null {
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
  const classNameMap: Record<string, string> = {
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

/**
 * Get available providers by type
 */
function getAvailableProviders(): AvailableProviders {
  const stt: string[] = [];
  const llm: string[] = [];
  const allProviders = getAllProviders();
  
  for (const [id, provider] of Object.entries(allProviders)) {
    if (provider.sttModels.length > 0) stt.push(id);
    if (provider.llmModels.length > 0) llm.push(id);
  }
  
  return { 
    stt: Array.from(new Set(stt)), 
    llm: Array.from(new Set(llm)) 
  };
}

/**
 * Factory implementation with full type safety
 */
const factory: AIProviderFactory = {
  PROVIDERS,
  createSTT,
  createLLM,
  createStreamingLLM,
  getProviderClass,
  getAvailableProviders,
  getAllProviders,
  registerCustomProvider,
  unregisterCustomProvider,
  getCustomProviders,
  updateCustomProviderModels,
  isCustomProvider,
};

// Export both the factory object and individual functions for backward compatibility
export {
  PROVIDERS,
  createSTT,
  createLLM,
  createStreamingLLM,
  getProviderClass,
  getAvailableProviders,
  getAllProviders,
  registerCustomProvider,
  unregisterCustomProvider,
  getCustomProviders,
  updateCustomProviderModels,
  isCustomProvider,
  factory as default
};

// Maintain CommonJS compatibility
module.exports = {
  PROVIDERS,
  createSTT,
  createLLM,
  createStreamingLLM,
  getProviderClass,
  getAvailableProviders,
  getAllProviders,
  registerCustomProvider,
  unregisterCustomProvider,
  getCustomProviders,
  updateCustomProviderModels,
  isCustomProvider,
};