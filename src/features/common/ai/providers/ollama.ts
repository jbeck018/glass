/**
 * Ollama Provider with comprehensive TypeScript support
 * Supports local Ollama models with request queueing and streaming
 * 
 * Features:
 * - Request queue system to prevent concurrent API calls
 * - Streaming response support with priority handling
 * - Multimodal content support (text + images)
 * - Comprehensive error handling and validation
 * - Model availability checking
 */

// Use global fetch for better compatibility
// TypeScript errors suppressed during migration
const fetch = globalThis.fetch || require('node-fetch');
import {
  ProviderValidationResult,
  FactoryLLMOptions,
  FactoryLLMProvider,
  FactoryLLMResponse,
  FactoryChatResponse,
  FactoryStreamingLLMProvider,
  FactoryChatMessage,
  FactoryContentPart
} from '@mindstream/types';

/**
 * Request function type for queue system
 */
type RequestFunction<T> = () => Promise<T>;

/**
 * Queued request interface
 */
interface QueuedRequest<T> {
  requestFn: RequestFunction<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
}

/**
 * Request Queue System for Ollama API to prevent concurrent requests
 */
class RequestQueue {
  private queue: QueuedRequest<any>[] = [];
  private processing = false;
  private streamingActive = false;

  /**
   * Add streaming request with priority
   */
  async addStreamingRequest<T>(requestFn: RequestFunction<T>): Promise<T> {
    // Streaming requests have priority - wait for current processing to finish
    while (this.processing) {
      await new Promise(resolve => setTimeout(resolve, 50));
    }
    
    this.streamingActive = true;
    console.log('[Ollama Queue] Starting streaming request (priority)');
    
    try {
      const result = await requestFn();
      return result;
    } finally {
      this.streamingActive = false;
      console.log('[Ollama Queue] Streaming request completed');
    }
  }

  /**
   * Add regular request to queue
   */
  async add<T>(requestFn: RequestFunction<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({ requestFn, resolve, reject });
      this.process();
    });
  }

  /**
   * Process the request queue
   */
  private async process(): Promise<void> {
    if (this.processing || this.queue.length === 0) {
      return;
    }

    // Wait if streaming is active
    if (this.streamingActive) {
      setTimeout(() => this.process(), 100);
      return;
    }

    this.processing = true;

    while (this.queue.length > 0) {
      // Check if streaming started while processing queue
      if (this.streamingActive) {
        this.processing = false;
        setTimeout(() => this.process(), 100);
        return;
      }

      const queuedRequest = this.queue.shift();
      if (!queuedRequest) break;

      const { requestFn, resolve, reject } = queuedRequest;
      
      try {
        console.log(`[Ollama Queue] Processing queued request (${this.queue.length} remaining)`);
        const result = await requestFn();
        resolve(result);
      } catch (error) {
        console.error('[Ollama Queue] Request failed:', error);
        reject(error as Error);
      }
    }

    this.processing = false;
  }
}

// Global request queue instance
const requestQueue = new RequestQueue();

/**
 * Ollama provider class with static validation
 */
export class OllamaProvider {
  /**
   * Validate Ollama service availability
   */
  static async validateApiKey(): Promise<ProviderValidationResult> {
    try {
      const response = await fetch('http://localhost:11434/api/tags');
      if (response.ok) {
        return { success: true };
      } else {
        return { 
          success: false, 
          error: 'Ollama service is not running. Please start Ollama first.' 
        };
      }
    } catch (error) {
      return { 
        success: false, 
        error: 'Cannot connect to Ollama. Please ensure Ollama is installed and running.' 
      };
    }
  }
}

/**
 * Ollama message format
 */
interface OllamaMessage {
  role: string;
  content: string;
  images?: string[];
}

/**
 * Ollama API response
 */
interface OllamaResponse {
  message: {
    content: string;
    role: string;
  };
  model: string;
  created_at: string;
  done: boolean;
  total_duration?: number;
  load_duration?: number;
  prompt_eval_count?: number;
  prompt_eval_duration?: number;
  eval_count?: number;
  eval_duration?: number;
}

/**
 * Ollama streaming chunk
 */
interface OllamaStreamChunk {
  message?: {
    content: string;
  };
  done: boolean;
  model?: string;
  created_at?: string;
}

/**
 * Convert messages to Ollama format with multimodal support
 */
function convertMessagesToOllamaFormat(messages: FactoryChatMessage[]): OllamaMessage[] {
  return messages.map(msg => {
    if (Array.isArray(msg.content)) {
      let textContent = '';
      const images: string[] = [];
      
      for (const part of msg.content) {
        if (typeof part === 'string') {
          textContent += part;
        } else if ('type' in part && part.type === 'text' && 'text' in part) {
          textContent += part.text;
        } else if ('type' in part && part.type === 'image_url' && 'image_url' in part && part.image_url) {
          const base64 = part.image_url.url.replace(/^data:image\/[^;]+;base64,/, '');
          images.push(base64);
        } else if ('inlineData' in part) {
          images.push(part.inlineData.data);
        }
      }
      
      return {
        role: msg.role,
        content: textContent,
        ...(images.length > 0 && { images })
      };
    } else {
      return {
        role: msg.role,
        content: msg.content
      };
    }
  });
}

/**
 * Convert content parts to Ollama format
 */
function convertContentPartsToOllama(parts: FactoryContentPart[]): { messages: OllamaMessage[] } {
  let systemPrompt = '';
  const userContent: string[] = [];
  const images: string[] = [];

  for (const part of parts) {
    if (typeof part === 'string') {
      if (systemPrompt === '' && part.includes('You are')) {
        systemPrompt = part;
      } else {
        userContent.push(part);
      }
    } else if ('inlineData' in part) {
      images.push(part.inlineData.data);
    } else if (part.type === 'text') {
      userContent.push(part.text);
    } else if (part.type === 'image_url' && part.image_url) {
      const base64 = part.image_url.url.replace(/^data:image\/[^;]+;base64,/, '');
      images.push(base64);
    }
  }

  const messages: OllamaMessage[] = [];
  if (systemPrompt) {
    messages.push({ role: 'system', content: systemPrompt });
  }
  
  const userMessage: OllamaMessage = {
    role: 'user',
    content: userContent.join('\n')
  };
  
  if (images.length > 0) {
    userMessage.images = images;
  }
  
  messages.push(userMessage);
  return { messages };
}

/**
 * Creates an Ollama LLM instance
 */
export function createLLM(options: FactoryLLMOptions): FactoryLLMProvider {
  const { 
    model, 
    temperature = 0.7, 
    maxTokens = 2048, 
    baseUrl = 'http://localhost:11434',
    ...config 
  } = options;

  if (!model) {
    throw new Error('Model parameter is required for Ollama LLM. Please specify a model name (e.g., "llama3.2:latest", "gemma3:4b")');
  }

  return {
    generateContent: async (parts: FactoryContentPart[]): Promise<FactoryLLMResponse> => {
      const { messages } = convertContentPartsToOllama(parts);

      // Use request queue to prevent concurrent API calls
      return await requestQueue.add(async () => {
        try {
          const response = await fetch(`${baseUrl}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model,
              messages,
              stream: false,
              options: {
                temperature,
                num_predict: maxTokens,
              }
            })
          });

          if (!response.ok) {
            throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
          }

          const result = await response.json() as OllamaResponse;
          
          return {
            response: {
              text: () => result.message.content
            },
            raw: result
          };
        } catch (error) {
          console.error('Ollama LLM error:', error);
          throw error;
        }
      });
    },

    chat: async (messages: FactoryChatMessage[]): Promise<FactoryChatResponse> => {
      const ollamaMessages = convertMessagesToOllamaFormat(messages);

      // Use request queue to prevent concurrent API calls
      return await requestQueue.add(async () => {
        try {
          const response = await fetch(`${baseUrl}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model,
              messages: ollamaMessages,
              stream: false,
              options: {
                temperature,
                num_predict: maxTokens,
              }
            })
          });

          if (!response.ok) {
            throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
          }

          const result = await response.json() as OllamaResponse;
          
          return {
            content: result.message.content,
            raw: result
          };
        } catch (error) {
          console.error('Ollama chat error:', error);
          throw error;
        }
      });
    }
  };
}

/**
 * Creates an Ollama streaming LLM instance
 */
export function createStreamingLLM(options: FactoryLLMOptions): FactoryStreamingLLMProvider {
  const { 
    model, 
    temperature = 0.7, 
    maxTokens = 2048, 
    baseUrl = 'http://localhost:11434',
    ...config 
  } = options;

  if (!model) {
    throw new Error('Model parameter is required for Ollama streaming LLM. Please specify a model name (e.g., "llama3.2:latest", "gemma3:4b")');
  }

  return {
    streamChat: async (messages: FactoryChatMessage[]): Promise<Response> => {
      console.log('[Ollama Provider] Starting streaming request');

      const ollamaMessages = convertMessagesToOllamaFormat(messages);
      console.log('[Ollama Provider] Converted messages for Ollama:', ollamaMessages);

      // Streaming requests have priority over queued requests
      return await requestQueue.addStreamingRequest(async () => {
        try {
          const response = await fetch(`${baseUrl}/api/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model,
              messages: ollamaMessages,
              stream: true,
              options: {
                temperature,
                num_predict: maxTokens,
              }
            })
          });

          if (!response.ok) {
            throw new Error(`Ollama API error: ${response.status} ${response.statusText}`);
          }

          console.log('[Ollama Provider] Got streaming response');

          const stream = new ReadableStream({
            async start(controller) {
              let buffer = '';

              try {
                if (!response.body) {
                  throw new Error('No response body');
                }

                const reader = response.body.getReader();
                const decoder = new TextDecoder();

                while (true) {
                  const { done, value } = await reader.read();
                  
                  if (done) {
                    controller.close();
                    console.log('[Ollama Provider] Streaming completed');
                    break;
                  }

                  buffer += decoder.decode(value, { stream: true });
                  const lines = buffer.split('\n');
                  buffer = lines.pop() || '';

                  for (const line of lines) {
                    if (line.trim() === '') continue;
                    
                    try {
                      const data = JSON.parse(line) as OllamaStreamChunk;
                      
                      if (data.message?.content) {
                        const sseData = JSON.stringify({
                          choices: [{
                            delta: {
                              content: data.message.content
                            }
                          }]
                        });
                        controller.enqueue(new TextEncoder().encode(`data: ${sseData}\n\n`));
                      }
                      
                      if (data.done) {
                        controller.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
                      }
                    } catch (e) {
                      console.error('[Ollama Provider] Failed to parse chunk:', e);
                    }
                  }
                }
                
              } catch (error) {
                console.error('[Ollama Provider] Streaming setup error:', error);
                controller.error(error);
              }
            }
          });

          return new Response(stream, {
            headers: {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              Connection: 'keep-alive',
            },
          });
          
        } catch (error) {
          console.error('[Ollama Provider] Request error:', error);
          throw error;
        }
      });
    }
  };
}

// Export utility functions and classes
export {
  convertMessagesToOllamaFormat,
  RequestQueue
};

// Export for CommonJS compatibility
module.exports = {
  OllamaProvider,
  createLLM,
  createStreamingLLM,
  convertMessagesToOllamaFormat,
  RequestQueue
};