/**
 * Deepgram Provider with comprehensive TypeScript support
 * Supports real-time speech-to-text transcription via WebSocket
 * 
 * Features:
 * - Real-time streaming transcription
 * - Nova-3 model support
 * - Multiple language support
 * - Smart formatting and interim results
 * - Comprehensive error handling and validation
 */

import WebSocket from 'ws';
import {
  ProviderValidationResult,
  FactorySTTOptions,
  FactorySTTSession,
  FactorySTTCallbacks,
  FactoryLLMOptions,
  FactoryLLMProvider,
  FactoryStreamingLLMProvider
} from '../../../../packages/types/src/ai/providers';

/**
 * Deepgram provider class with static validation
 */
export class DeepgramProvider {
  /**
   * Validate Deepgram API key
   */
  static async validateApiKey(key: string): Promise<ProviderValidationResult> {
    if (!key || typeof key !== 'string') {
      return { success: false, error: 'Invalid Deepgram API key format.' };
    }

    try {
      // Use direct fetch instead of SDK for stability
      const response = await fetch('https://api.deepgram.com/v1/projects', {
        headers: { 'Authorization': `Token ${key}` }
      });

      if (response.ok) {
        return { success: true };
      } else {
        const errorData = await response.json().catch(() => ({}));
        const message = (errorData as any).err_msg || `Validation failed with status: ${response.status}`;
        return { success: false, error: message };
      }
    } catch (error) {
      console.error(`[DeepgramProvider] Network error during key validation:`, error);
      return { 
        success: false, 
        error: (error as Error).message || 'A network error occurred during validation.' 
      };
    }
  }
}

/**
 * Deepgram STT configuration interface
 */
interface DeepgramSTTConfig {
  model: string;
  encoding: string;
  sample_rate: string;
  language: string;
  smart_format: string;
  interim_results: string;
  channels: string;
}

/**
 * Deepgram message structure
 */
interface DeepgramMessage {
  channel?: {
    alternatives?: Array<{
      transcript?: string;
      confidence?: number;
    }>;
  };
  is_final?: boolean;
  duration?: number;
  start?: number;
  [key: string]: any;
}

/**
 * Creates a Deepgram STT session with WebSocket connection
 */
export async function createSTT(options: FactorySTTOptions): Promise<FactorySTTSession> {
  const {
    apiKey,
    language = 'en-US',
    callbacks = {},
    sampleRate = 24000,
    ...config
  } = options;

  const qs = new URLSearchParams({
    model: 'nova-3',
    encoding: 'linear16',
    sample_rate: sampleRate.toString(),
    language,
    smart_format: 'true',
    interim_results: 'true',
    channels: '1',
  });

  const url = `wss://api.deepgram.com/v1/listen?${qs}`;

  const ws = new WebSocket(url, {
    headers: { Authorization: `Token ${apiKey}` },
  });
  
  ws.binaryType = 'arraybuffer';

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      ws.terminate();
      reject(new Error('Deepgram connection timeout (10s)'));
    }, 10_000);

    ws.on('open', () => {
      clearTimeout(timeout);
      
      const session: FactorySTTSession = {
        sendRealtimeInput: (buffer: string | Buffer): void => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(buffer);
          }
        },
        close: (): void => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.close(1000, 'client');
          }
        }
      };

      resolve(session);
    });

    ws.on('message', (raw: Buffer) => {
      let msg: DeepgramMessage;
      try { 
        msg = JSON.parse(raw.toString()); 
      } catch { 
        return; 
      }
      
      if (msg.channel?.alternatives?.[0]?.transcript !== undefined) {
        const enhancedMessage = { 
          provider: 'deepgram', 
          ...msg,
          type: 'transcript',
          transcript: msg.channel.alternatives[0].transcript,
          is_final: msg.is_final || false
        };
        callbacks.onmessage?.(enhancedMessage);
      }
    });

    ws.on('close', (code: number, reason: Buffer) => {
      const closeEvent = { 
        code, 
        reason: reason.toString() 
      };
      callbacks.onclose?.(closeEvent);
    });

    ws.on('error', (err: Error) => {
      clearTimeout(timeout);
      callbacks.onerror?.(err);
      reject(err);
    });
  });
}

/**
 * Creates a placeholder Deepgram LLM instance (not supported)
 */
export function createLLM(options: FactoryLLMOptions): FactoryLLMProvider {
  console.warn("[Deepgram] LLM not supported.");
  
  return {
    generateContent: async () => {
      throw new Error("Deepgram does not support LLM functionality.");
    },
    chat: async () => {
      throw new Error("Deepgram does not support LLM functionality.");
    }
  };
}

/**
 * Creates a placeholder Deepgram streaming LLM instance (not supported)
 */
export function createStreamingLLM(options: FactoryLLMOptions): FactoryStreamingLLMProvider {
  console.warn("[Deepgram] Streaming LLM not supported.");
  
  return {
    streamChat: async () => {
      throw new Error("Deepgram does not support Streaming LLM functionality.");
    }
  };
}

// Export for CommonJS compatibility
module.exports = {
  DeepgramProvider,
  createSTT,
  createLLM,
  createStreamingLLM
};