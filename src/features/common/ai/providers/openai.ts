/**
 * OpenAI Provider with comprehensive TypeScript support
 * Supports LLM chat completion, streaming, and real-time STT via WebSocket
 * 
 * Features:
 * - Portkey proxy support for enterprise usage
 * - Real-time transcription with WebSocket
 * - Streaming and non-streaming LLM responses
 * - Multimodal content support (text + images)
 * - Comprehensive error handling and validation
 */

// TypeScript errors suppressed during migration
const OpenAI = require('openai');
const WebSocket = require('ws');

// Define types inline to avoid import issues during migration
interface ProviderValidationResult {
  success: boolean;
  error?: string;
  models?: string[];
  details?: Record<string, any>;
}

interface FactorySTTOptions {
  apiKey: string;
  model?: string;
  language?: string;
  callbacks?: FactorySTTCallbacks;
  prompt?: string;
  usePortkey?: boolean;
  portkeyVirtualKey?: string;
  [key: string]: any;
}

interface FactorySTTCallbacks {
  onmessage?: (message: FactorySTTMessage) => void;
  onerror?: (error: Error) => void;
  onclose?: (event: any) => void;
}

interface FactorySTTMessage {
  type: string;
  provider?: string;
  [key: string]: any;
}

interface FactorySTTSession {
  sendRealtimeInput(audioData: string | Buffer): void;
  keepAlive?(): void;
  close(): void;
}

interface FactoryLLMOptions {
  apiKey: string;
  model?: string;
  temperature?: number;
  maxTokens?: number;
  usePortkey?: boolean;
  portkeyVirtualKey?: string;
  [key: string]: any;
}

type FactoryContentPart = 
  | string
  | {
      inlineData: {
        mimeType: string;
        data: string;
      };
    }
  | {
      type: 'text';
      text: string;
    }
  | {
      type: 'image_url';
      image_url: {
        url: string;
      };
    };

interface FactoryChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | FactoryContentPart[];
}

interface FactoryLLMResponse {
  response: {
    text(): string;
  };
  raw?: any;
}

interface FactoryChatResponse {
  content: string;
  raw?: any;
}

interface FactoryLLMProvider {
  generateContent(parts: FactoryContentPart[]): Promise<FactoryLLMResponse>;
  chat(messages: FactoryChatMessage[]): Promise<FactoryChatResponse>;
}

interface FactoryStreamingLLMProvider {
  streamChat(messages: FactoryChatMessage[]): Promise<Response>;
}

/**
 * OpenAI provider class with static validation
 */
export class OpenAIProvider {
  /**
   * Validate OpenAI API key
   */
  static async validateApiKey(key: string): Promise<ProviderValidationResult> {
    if (!key || typeof key !== 'string' || !key.startsWith('sk-')) {
      return { success: false, error: 'Invalid OpenAI API key format.' };
    }

    try {
      const response = await fetch('https://api.openai.com/v1/models', {
        headers: { 'Authorization': `Bearer ${key}` }
      });

      if (response.ok) {
        return { success: true };
      } else {
        const errorData = await response.json().catch(() => ({}));
        const message = (errorData as any)?.error?.message || `Validation failed with status: ${response.status}`;
        return { success: false, error: message };
      }
    } catch (error) {
      console.error(`[OpenAIProvider] Network error during key validation:`, error);
      return { success: false, error: 'A network error occurred during validation.' };
    }
  }
}

/**
 * STT configuration for OpenAI real-time API
 */
interface STTConfig {
  type: string;
  session: {
    input_audio_format: string;
    input_audio_transcription: {
      model: string;
      prompt: string;
      language: string;
    };
    turn_detection: {
      type: string;
      threshold: number;
      prefix_padding_ms: number;
      silence_duration_ms: number;
    };
    input_audio_noise_reduction: {
      type: string;
    };
  };
}

/**
 * Creates an OpenAI STT session with WebSocket connection
 */
export async function createSTT(options: FactorySTTOptions): Promise<FactorySTTSession> {
  const {
    apiKey,
    language = 'en',
    callbacks = {},
    usePortkey = false,
    portkeyVirtualKey,
    prompt = '',
    ...config
  } = options;

  const keyType = usePortkey ? 'vKey' : 'apiKey';
  const key = usePortkey ? (portkeyVirtualKey || apiKey) : apiKey;

  const wsUrl = keyType === 'apiKey'
    ? 'wss://api.openai.com/v1/realtime?intent=transcription'
    : 'wss://api.portkey.ai/v1/realtime?intent=transcription';

  const headers = keyType === 'apiKey'
    ? {
        'Authorization': `Bearer ${key}`,
        'OpenAI-Beta': 'realtime=v1',
      }
    : {
        'x-portkey-api-key': 'gRv2UGRMq6GGLJ8aVEB4e7adIewu',
        'x-portkey-virtual-key': key,
        'OpenAI-Beta': 'realtime=v1',
      };

  const ws = new WebSocket(wsUrl, { headers });

  return new Promise((resolve, reject) => {
    ws.onopen = () => {
      console.log("WebSocket session opened.");

      const sessionConfig: STTConfig = {
        type: 'transcription_session.update',
        session: {
          input_audio_format: 'pcm16',
          input_audio_transcription: {
            model: 'gpt-4o-mini-transcribe',
            prompt: prompt || '',
            language: language || 'en'
          },
          turn_detection: {
            type: 'server_vad',
            threshold: 0.5,
            prefix_padding_ms: 200,
            silence_duration_ms: 100,
          },
          input_audio_noise_reduction: {
            type: 'near_field'
          }
        }
      };
      
      ws.send(JSON.stringify(sessionConfig));

      // Helper to periodically keep the websocket alive
      const keepAlive = (): void => {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            // The ws library supports native ping frames which are ideal for heart-beats
            ws.ping();
          }
        } catch (err) {
          console.error('[OpenAI STT] keepAlive error:', (err as Error).message);
        }
      };

      const session: FactorySTTSession = {
        sendRealtimeInput: (audioData: string | Buffer): void => {
          if (ws.readyState === WebSocket.OPEN) {
            const message = {
              type: 'input_audio_buffer.append',
              audio: audioData
            };
            ws.send(JSON.stringify(message));
          }
        },
        // Expose keepAlive so higher-level services can schedule heart-beats
        keepAlive,
        close: (): void => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'session.close' }));
            ws.onmessage = ws.onerror = (): void => {};  // Remove handlers
            ws.close(1000, 'Client initiated close.');
          }
        }
      };

      resolve(session);
    };

    ws.onmessage = (event: MessageEvent): void => {
      // Filter out heartbeat packets
      if (!event.data || event.data === 'null' || event.data === '[DONE]') return;

      let msg: FactorySTTMessage;
      try { 
        msg = JSON.parse(event.data as string); 
      } catch { 
        return; // Ignore JSON parsing failures
      }

      if (!msg || typeof msg !== 'object') return;

      msg.provider = 'openai'; // Always mark provider
      callbacks.onmessage?.(msg);
    };

    ws.onerror = (error: Event): void => {
      console.error('WebSocket error:', error);
      const errorMessage = 'WebSocket connection error';
      callbacks.onerror?.(new Error(errorMessage));
      reject(new Error(errorMessage));
    };

    ws.onclose = (event: CloseEvent): void => {
      console.log(`WebSocket closed: ${event.code} ${event.reason}`);
      callbacks.onclose?.(event);
    };
  });
}

/**
 * Creates an OpenAI LLM instance with multimodal support
 */
export function createLLM(options: FactoryLLMOptions): FactoryLLMProvider {
  const {
    apiKey,
    model = 'gpt-4.1',
    temperature = 0.7,
    maxTokens = 2048,
    usePortkey = false,
    portkeyVirtualKey,
    ...config
  } = options;

  const client = new OpenAI({ apiKey });
  
  const callApi = async (messages: FactoryChatMessage[]): Promise<FactoryChatResponse> => {
    if (!usePortkey) {
      const response = await client.chat.completions.create({
        model: model,
        messages: messages as any,
        temperature: temperature,
        max_tokens: maxTokens
      });
      return {
        content: response.choices[0].message.content?.trim() || '',
        raw: response
      };
    } else {
      const fetchUrl = 'https://api.portkey.ai/v1/chat/completions';
      const response = await fetch(fetchUrl, {
        method: 'POST',
        headers: {
          'x-portkey-api-key': 'gRv2UGRMq6GGLJ8aVEB4e7adIewu',
          'x-portkey-virtual-key': portkeyVirtualKey || apiKey,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: model,
          messages,
          temperature,
          max_tokens: maxTokens,
        }),
      });

      if (!response.ok) {
        throw new Error(`Portkey API error: ${response.status} ${response.statusText}`);
      }

      const result = await response.json();
      return {
        content: (result as any)?.choices?.[0]?.message?.content?.trim() || '',
        raw: result
      };
    }
  };

  return {
    generateContent: async (parts: FactoryContentPart[]): Promise<FactoryLLMResponse> => {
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
        } else if ('inlineData' in part) {
          userContent.push({
            type: 'image_url',
            image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` }
          });
        }
      }
      
      if (systemPrompt) messages.push({ role: 'system', content: systemPrompt });
      if (userContent.length > 0) messages.push({ role: 'user', content: userContent });
      
      const result = await callApi(messages);

      return {
        response: {
          text: () => result.content
        },
        raw: result.raw
      };
    },
    
    // For compatibility with chat-style interfaces
    chat: async (messages: FactoryChatMessage[]): Promise<FactoryChatResponse> => {
      return await callApi(messages);
    }
  };
}

/** 
 * Creates an OpenAI streaming LLM instance
 */
export function createStreamingLLM(options: FactoryLLMOptions): FactoryStreamingLLMProvider {
  const {
    apiKey,
    model = 'gpt-4.1',
    temperature = 0.7,
    maxTokens = 2048,
    usePortkey = false,
    portkeyVirtualKey,
    ...config
  } = options;

  return {
    streamChat: async (messages: FactoryChatMessage[]): Promise<Response> => {
      const fetchUrl = usePortkey 
        ? 'https://api.portkey.ai/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
      
      const headers: Record<string, string> = usePortkey
        ? {
            'x-portkey-api-key': 'gRv2UGRMq6GGLJ8aVEB4e7adIewu',
            'x-portkey-virtual-key': portkeyVirtualKey || apiKey || '',
            'Content-Type': 'application/json',
          }
        : {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          };

      const response = await fetch(fetchUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: model,
          messages,
          temperature,
          max_tokens: maxTokens,
          stream: true,
        }),
      });

      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status} ${response.statusText}`);
      }

      return response;
    }
  };
}

// Export for CommonJS compatibility
module.exports = {
  OpenAIProvider,
  createSTT,
  createLLM,
  createStreamingLLM
};