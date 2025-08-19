/**
 * Google Gemini Provider with comprehensive TypeScript support
 * Supports Gemini models with streaming, multimodal, and real-time STT capabilities
 * 
 * Features:
 * - Gemini 2.5 Flash and other models
 * - Real-time STT with Gemini Live
 * - Streaming responses with proper SSE formatting
 * - Multimodal support (text + images)
 * - Plain text response enforcement
 * - Comprehensive error handling
 */

import { GoogleGenerativeAI } from "@google/generative-ai";
import { GoogleGenAI } from "@google/genai";
import {
  ProviderValidationResult,
  FactorySTTOptions,
  FactorySTTSession,
  FactorySTTCallbacks,
  FactoryLLMOptions,
  FactoryLLMProvider,
  FactoryLLMResponse,
  FactoryChatResponse,
  FactoryStreamingLLMProvider,
  FactoryChatMessage,
  FactoryContentPart
} from '@mindstream/types';

/**
 * Gemini provider class with static validation
 */
export class GeminiProvider {
  /**
   * Validate Gemini API key
   */
  static async validateApiKey(key: string): Promise<ProviderValidationResult> {
    if (!key || typeof key !== 'string') {
      return { success: false, error: 'Invalid Gemini API key format.' };
    }

    try {
      const validationUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${key}`;
      const response = await fetch(validationUrl);

      if (response.ok) {
        return { success: true };
      } else {
        const errorData = await response.json().catch(() => ({}));
        const message = (errorData as any)?.error?.message || `Validation failed with status: ${response.status}`;
        return { success: false, error: message };
      }
    } catch (error) {
      console.error(`[GeminiProvider] Network error during key validation:`, error);
      return { success: false, error: 'A network error occurred during validation.' };
    }
  }
}

/**
 * Creates a Gemini STT session using Gemini Live
 */
export async function createSTT(options: FactorySTTOptions): Promise<FactorySTTSession> {
  const { 
    apiKey, 
    language = "en-US", 
    callbacks = {}, 
    ...config 
  } = options;

  const liveClient = new GoogleGenAI({ vertexai: false, apiKey });

  // Language code BCP-47 conversion
  const lang = language.includes("-") ? language : `${language}-US`;

  const session = await liveClient.live.connect({
    model: 'gemini-live-2.5-flash-preview',
    callbacks: {
      ...callbacks,
      onmessage: (msg: any) => {
        if (!msg || typeof msg !== 'object') return;
        msg.provider = 'gemini';
        callbacks.onmessage?.(msg);
      },
      onerror: callbacks.onerror ? (e: Event) => {
        const error = new Error((e as any).message || 'Gemini live session error');
        error.name = e.type || 'GeminiError';
        callbacks.onerror?.(error);
      } : undefined
    },
    config: {
      inputAudioTranscription: {},
      speechConfig: { languageCode: lang },
    },
  });

  return {
    sendRealtimeInput: async (payload: string | Buffer): Promise<void> => {
      await session.sendRealtimeInput({ audio: payload as any });
    },
    close: async (): Promise<void> => {
      await session.close();
    },
  };
}

/**
 * Convert content parts to Gemini format
 */
function convertContentPartsForGeneration(parts: FactoryContentPart[]): any[] {
  const content: any[] = [];
  
  for (const part of parts) {
    if (typeof part === "string") {
      content.push(part);
    } else if ('inlineData' in part) {
      content.push({
        inlineData: {
          mimeType: part.inlineData.mimeType,
          data: part.inlineData.data,
        },
      });
    } else if (part.type === 'text') {
      content.push(part.text);
    } else if (part.type === 'image_url' && part.image_url) {
      const base64Data = part.image_url.url.split(",")[1];
      content.push({
        inlineData: {
          mimeType: "image/png",
          data: base64Data,
        },
      });
    }
  }
  
  return content;
}

/**
 * Clean system instructions to prevent JSON responses
 */
function cleanSystemInstruction(instruction: string): string {
  return instruction
    .replace(/respond in json/gi, "")
    .replace(/format.*json/gi, "")
    .replace(/return.*json/gi, "");
}

/**
 * Creates a Gemini LLM instance with proper text response handling
 */
export function createLLM(options: FactoryLLMOptions): FactoryLLMProvider {
  const {
    apiKey,
    model = "gemini-2.5-flash",
    temperature = 0.7,
    maxTokens = 8192,
    ...config
  } = options;

  const client = new GoogleGenerativeAI(apiKey);

  return {
    generateContent: async (parts: FactoryContentPart[]): Promise<FactoryLLMResponse> => {
      const geminiModel = client.getGenerativeModel({
        model: model,
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens,
          // Ensure we get text responses, not JSON
          responseMimeType: "text/plain",
        },
      });

      const userContent = convertContentPartsForGeneration(parts);

      try {
        const result = await geminiModel.generateContent(userContent);
        const response = await result.response;

        // Return plain text, not wrapped in JSON structure
        return {
          response: {
            text: () => response.text(),
          },
          raw: result,
        };
      } catch (error) {
        console.error("Gemini API error:", error);
        throw error;
      }
    },

    chat: async (messages: FactoryChatMessage[]): Promise<FactoryChatResponse> => {
      // Filter out any system prompts that might be causing JSON responses
      let systemInstruction = "";
      const history: any[] = [];
      let lastMessage: FactoryChatMessage | undefined;

      messages.forEach((msg, index) => {
        if (msg.role === "system") {
          // Clean system instruction - avoid JSON formatting requests
          systemInstruction = cleanSystemInstruction(typeof msg.content === 'string' ? msg.content : '');

          // Add explicit instruction for natural text
          if (!systemInstruction.includes("respond naturally")) {
            systemInstruction += "\n\nRespond naturally in plain text, not in JSON or structured format.";
          }
          return;
        }

        const role = msg.role === "user" ? "user" : "model";

        if (index === messages.length - 1) {
          lastMessage = msg;
        } else {
          const content = typeof msg.content === 'string' 
            ? [{ text: msg.content }]
            : convertContentPartsForGeneration(msg.content).map(part => 
                typeof part === 'string' ? { text: part } : part
              );
          history.push({ role, parts: content });
        }
      });

      const geminiModel = client.getGenerativeModel({
        model: model,
        systemInstruction:
          systemInstruction ||
          "Respond naturally in plain text format. Do not use JSON or structured responses unless specifically requested.",
        generationConfig: {
          temperature: temperature,
          maxOutputTokens: maxTokens,
          // Force plain text responses
          responseMimeType: "text/plain",
        },
      });

      const chat = geminiModel.startChat({
        history: history,
      });

      if (!lastMessage) {
        throw new Error("No user message found");
      }

      let content: any;

      // Handle multimodal content
      if (Array.isArray(lastMessage.content)) {
        const geminiContent = convertContentPartsForGeneration(lastMessage.content);
        content = geminiContent;
      } else {
        content = lastMessage.content;
      }

      const result = await chat.sendMessage(content);
      const response = await result.response;

      // Return plain text content
      return {
        content: response.text(),
        raw: result,
      };
    },
  };
}

/**
 * Creates a Gemini streaming LLM instance with text response fix
 */
export function createStreamingLLM(options: FactoryLLMOptions): FactoryStreamingLLMProvider {
  const {
    apiKey,
    model = "gemini-2.5-flash",
    temperature = 0.7,
    maxTokens = 8192,
    ...config
  } = options;

  const client = new GoogleGenerativeAI(apiKey);

  return {
    streamChat: async (messages: FactoryChatMessage[]): Promise<Response> => {
      console.log("[Gemini Provider] Starting streaming request");

      let systemInstruction = "";
      const nonSystemMessages: FactoryChatMessage[] = [];

      for (const msg of messages) {
        if (msg.role === "system") {
          // Clean and modify system instruction
          systemInstruction = cleanSystemInstruction(typeof msg.content === 'string' ? msg.content : '');

          if (!systemInstruction.includes("respond naturally")) {
            systemInstruction += "\n\nRespond naturally in plain text, not in JSON or structured format.";
          }
        } else {
          nonSystemMessages.push(msg);
        }
      }

      const geminiModel = client.getGenerativeModel({
        model: model,
        systemInstruction:
          systemInstruction ||
          "Respond naturally in plain text format. Do not use JSON or structured responses unless specifically requested.",
        generationConfig: {
          temperature,
          maxOutputTokens: maxTokens || 8192,
          // Force plain text responses
          responseMimeType: "text/plain",
        },
      });

      const stream = new ReadableStream({
        async start(controller) {
          try {
            const lastMessage = nonSystemMessages[nonSystemMessages.length - 1];
            if (!lastMessage) {
              throw new Error("No user message found for streaming");
            }

            let geminiContent: any[];

            if (Array.isArray(lastMessage.content)) {
              geminiContent = convertContentPartsForGeneration(lastMessage.content);
            } else {
              geminiContent = [lastMessage.content];
            }

            const contentParts = geminiContent.map((part) => {
              if (typeof part === "string") {
                return { text: part };
              } else if (part.inlineData) {
                return { inlineData: part.inlineData };
              }
              return part;
            });

            const result = await geminiModel.generateContentStream({
              contents: [
                {
                  role: "user",
                  parts: contentParts,
                },
              ],
            });

            for await (const chunk of result.stream) {
              const chunkText = chunk.text() || "";

              // Format as SSE data - this should now be plain text
              const data = JSON.stringify({
                choices: [
                  {
                    delta: {
                      content: chunkText,
                    },
                  },
                ],
              });
              controller.enqueue(new TextEncoder().encode(`data: ${data}\n\n`));
            }

            controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
            controller.close();
          } catch (error) {
            console.error("[Gemini Provider] Streaming error:", error);
            controller.error(error);
          }
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        },
      });
    },
  };
}

// Export for CommonJS compatibility
module.exports = {
  GeminiProvider,
  createSTT,
  createLLM,
  createStreamingLLM
};