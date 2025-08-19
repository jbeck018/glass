/**
 * Custom Provider with comprehensive TypeScript support
 * Supports user-defined AI providers with configurable endpoints and authentication
 * 
 * Features:
 * - Configurable API endpoints and authentication
 * - OpenAI-compatible API format support
 * - Custom header and parameter injection
 * - Streaming and non-streaming responses
 * - Health monitoring and validation
 */

// Use global fetch for better compatibility
const fetch = globalThis.fetch || require('node-fetch');
import {
  ProviderValidationResult,
  FactorySTTOptions,
  FactorySTTSession,
  FactoryLLMOptions,
  FactoryLLMProvider,
  FactoryLLMResponse,
  FactoryChatResponse,
  FactoryStreamingLLMProvider,
  FactoryChatMessage,
  FactoryContentPart
} from '@mindstream/types';

/**
 * Custom provider configuration
 */
interface CustomProviderConfig {
  baseUrl: string;
  apiKey: string;
  headers?: Record<string, string>;
  authType?: 'bearer' | 'apikey' | 'custom';
  modelMapping?: Record<string, string>;
  [key: string]: any;
}

/**
 * Custom provider class with validation and health checking
 */
export class CustomProvider {
  /**
   * Validate custom provider configuration and connectivity
   */
  static async validateApiKey(key: string, options: CustomProviderConfig = {} as CustomProviderConfig): Promise<ProviderValidationResult> {
    const { baseUrl, headers = {}, authType = 'bearer' } = options;
    
    if (!key || typeof key !== 'string') {
      return { success: false, error: 'Invalid API key format for custom provider.' };
    }

    if (!baseUrl) {
      return { success: false, error: 'Base URL is required for custom provider.' };
    }

    try {
      // Attempt to validate by making a test request to a common endpoint
      const testEndpoints = [
        '/v1/models',
        '/api/v1/models', 
        '/models',
        '/api/models',
        '/'
      ];

      let lastError = '';
      
      try {
        for (const endpoint of testEndpoints) {
          const testHeaders = { ...headers };
          
          // Set authentication based on type
          switch (authType) {
            case 'bearer':
              testHeaders['Authorization'] = `Bearer ${key}`;
              break;
            case 'apikey':
              testHeaders['X-API-Key'] = key;
              break;
            case 'custom':
              // For custom auth, expect headers to be pre-configured
              break;
            default:
              testHeaders['Authorization'] = `Bearer ${key}`;
          }

          // Create an AbortController for timeout
          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 10000);
          
          try {
            const response = await fetch(`${baseUrl.replace(/\/$/, '')}${endpoint}`, {
              method: 'GET',
              headers: testHeaders,
              signal: controller.signal
            });
            clearTimeout(timeoutId);

            if (response.ok) {
              return { 
                success: true, 
                details: { 
                  endpoint: `${baseUrl}${endpoint}`,
                  status: response.status
                }
              };
            } else if (response.status === 401 || response.status === 403) {
              return { 
                success: false, 
                error: `Authentication failed: ${response.status} ${response.statusText}` 
              };
            }
            
            lastError = `${response.status} ${response.statusText}`;
          } catch (error) {
            clearTimeout(timeoutId);
            lastError = (error as Error).message;
            continue; // Try next endpoint
          }
        }

        return { 
          success: false, 
          error: `Failed to connect to custom provider: ${lastError}` 
        };
      } catch (error) {
        console.error(`[CustomProvider] Network error during validation:`, error);
        return { 
          success: false, 
          error: `Network error: ${(error as Error).message}` 
        };
      }
    } catch (error) {
      console.error(`[CustomProvider] Outer validation error:`, error);
      return { 
        success: false, 
        error: `Validation error: ${(error as Error).message}` 
      };
    }
  }

  /**
   * Health check for custom provider
   */
  static async healthCheck(options: CustomProviderConfig): Promise<ProviderValidationResult> {
    return await CustomProvider.validateApiKey(options.apiKey, options);
  }
}

/**
 * Creates a custom STT session (placeholder - most custom providers don't support real-time STT)
 */
export async function createSTT(options: FactorySTTOptions): Promise<FactorySTTSession> {
  const { apiKey, baseUrl, language = "en", callbacks = {}, ...config } = options;
  
  console.warn("[CustomProvider] Real-time STT not commonly supported by custom providers");

  // Return a mock STT session
  return {
    sendRealtimeInput: async (audioData: string | Buffer): Promise<void> => {
      console.warn("[CustomProvider] STT sendRealtimeInput called but not implemented for custom provider");
      // Could implement file-based transcription here if the provider supports it
    },
    close: async (): Promise<void> => {
      console.log("[CustomProvider] STT session closed");
    },
  };
}

/**
 * Prepare headers for API requests
 */
function prepareHeaders(options: CustomProviderConfig): Record<string, string> {
  const { apiKey, headers = {}, authType = 'bearer' } = options;
  const requestHeaders = { 
    'Content-Type': 'application/json',
    ...headers 
  };

  // Set authentication based on type
  switch (authType) {
    case 'bearer':
      requestHeaders['Authorization'] = `Bearer ${apiKey}`;
      break;
    case 'apikey':
      requestHeaders['X-API-Key'] = apiKey;
      break;
    case 'custom':
      // For custom auth, expect headers to be pre-configured
      break;
    default:
      requestHeaders['Authorization'] = `Bearer ${apiKey}`;
  }

  return requestHeaders;
}

/**
 * Map model name if mapping is provided
 */
function mapModelName(model: string, modelMapping?: Record<string, string>): string {
  return modelMapping?.[model] || model;
}

/**
 * Creates a custom LLM instance with OpenAI-compatible API
 */
export function createLLM(options: FactoryLLMOptions): FactoryLLMProvider {
  const {
    apiKey,
    baseUrl,
    model = 'gpt-3.5-turbo',
    temperature = 0.7,
    maxTokens = 2048,
    modelMapping,
    ...config
  } = options as FactoryLLMOptions & CustomProviderConfig;

  if (!baseUrl) {
    throw new Error('Base URL is required for custom provider');
  }

  const mappedModel = mapModelName(model, modelMapping);
  const headers = prepareHeaders({ apiKey, baseUrl, ...config });

  return {
    generateContent: async (parts: FactoryContentPart[]): Promise<FactoryLLMResponse> => {
      // Convert parts to messages
      const messages: FactoryChatMessage[] = [];
      let systemPrompt = '';
      const userContent: FactoryContentPart[] = [];
      
      for (const part of parts) {
        if (typeof part === 'string') {
          if (systemPrompt === '' && part.includes('You are')) {
            systemPrompt = part;
          } else {
            userContent.push({ type: 'text', text: part });
          }
        } else {
          userContent.push(part);
        }
      }
      
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      if (userContent.length > 0) messages.push({ role: 'user', content: userContent });
      
      const result = await makeRequest(baseUrl, headers, {
        model: mappedModel,
        messages,
        temperature,
        max_tokens: maxTokens,
      });

      return {
        response: {
          text: () => result.choices[0].message.content.trim()
        },
        raw: result
      };
    },
    
    chat: async (messages: FactoryChatMessage[]): Promise<FactoryChatResponse> => {
      const result = await makeRequest(baseUrl, headers, {
        model: mappedModel,
        messages,
        temperature,
        max_tokens: maxTokens,
      });

      return {
        content: result.choices[0].message.content.trim(),
        raw: result
      };
    }
  };
}

/**
 * Creates a custom streaming LLM instance
 */
export function createStreamingLLM(options: FactoryLLMOptions): FactoryStreamingLLMProvider {
  const {
    apiKey,
    baseUrl,
    model = 'gpt-3.5-turbo',
    temperature = 0.7,
    maxTokens = 2048,
    modelMapping,
    ...config
  } = options as FactoryLLMOptions & CustomProviderConfig;

  if (!baseUrl) {
    throw new Error('Base URL is required for custom provider');
  }

  const mappedModel = mapModelName(model, modelMapping);
  const headers = prepareHeaders({ apiKey, baseUrl, ...config });

  return {
    streamChat: async (messages: FactoryChatMessage[]): Promise<globalThis.Response> => {
      console.log("[CustomProvider] Starting streaming request");

      const endpoint = `${baseUrl.replace(/\/$/, '')}/v1/chat/completions`;
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: mappedModel,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: true,
        }),
      });

      if (!response.ok) {
        throw new Error(`Custom provider API error: ${response.status} ${response.statusText}`);
      }

      return response as globalThis.Response;
    }
  };
}

/**
 * Make API request to custom provider
 */
async function makeRequest(
  baseUrl: string, 
  headers: Record<string, string>, 
  body: any
): Promise<any> {
  const endpoint = `${baseUrl.replace(/\/$/, '')}/v1/chat/completions`;
  
  const response = await fetch(endpoint, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(`Custom provider API error: ${response.status} ${response.statusText}`);
  }

  return await response.json();
}

// Export for CommonJS compatibility
module.exports = {
  CustomProvider,
  createSTT,
  createLLM,
  createStreamingLLM
};