/**
 * Anthropic Provider with comprehensive TypeScript support
 * Supports Claude models with streaming and multimodal capabilities
 * 
 * Features:
 * - Claude 3.5 Sonnet and other models
 * - Streaming responses with proper SSE formatting
 * - Multimodal support (text + images)
 * - System prompts and conversation handling
 * - Comprehensive error handling
 */

import { Anthropic } from "@anthropic-ai/sdk";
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
} from '../../../../packages/types/src/ai/providers';

/**
 * Anthropic provider class with static validation
 */
export class AnthropicProvider {
  /**
   * Validate Anthropic API key
   */
  static async validateApiKey(key: string): Promise<ProviderValidationResult> {
    if (!key || typeof key !== 'string' || !key.startsWith('sk-ant-')) {
      return { success: false, error: 'Invalid Anthropic API key format.' };
    }

    try {
      const response = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-3-haiku-20240307",
          max_tokens: 1,
          messages: [{ role: "user", content: "Hi" }],
        }),
      });

      if (response.ok || response.status === 400) { // 400 is a valid response for a bad request, not a bad key
        return { success: true };
      } else {
        const errorData = await response.json().catch(() => ({}));
        return { 
          success: false, 
          error: errorData.error?.message || `Validation failed with status: ${response.status}` 
        };
      }
    } catch (error) {
      console.error(`[AnthropicProvider] Network error during key validation:`, error);
      return { success: false, error: 'A network error occurred during validation.' };
    }
  }
}

/**
 * Creates an Anthropic STT session
 * Note: Anthropic doesn't have native real-time STT, so this is a placeholder
 */
export async function createSTT(options: FactorySTTOptions): Promise<FactorySTTSession> {
  const { apiKey, language = "en", callbacks = {}, ...config } = options;
  
  console.warn("[Anthropic] STT not natively supported. Consider using OpenAI or Gemini for STT.");

  // Return a mock STT session that doesn't actually do anything
  return {
    sendRealtimeInput: async (audioData: string | Buffer): Promise<void> => {
      console.warn("[Anthropic] STT sendRealtimeInput called but not implemented");
    },
    close: async (): Promise<void> => {
      console.log("[Anthropic] STT session closed");
    },
  };
}

/**
 * Convert content parts to Anthropic format
 */
function convertContentParts(parts: FactoryContentPart[]): any[] {
  const content: any[] = [];
  
  for (const part of parts) {
    if (typeof part === "string") {
      content.push({ type: "text", text: part });
    } else if ('inlineData' in part) {
      content.push({
        type: "image",
        source: {
          type: "base64",
          media_type: part.inlineData.mimeType,
          data: part.inlineData.data,
        },
      });
    } else if (part.type === 'text') {
      content.push({ type: "text", text: part.text });
    } else if (part.type === 'image_url' && part.image_url) {
      // Convert base64 image to Anthropic format
      const imageUrl = part.image_url.url;
      const [mimeInfo, base64Data] = imageUrl.split(",");
      const mimeType = mimeInfo.match(/data:([^;]+)/)?.[1] || "image/jpeg";

      content.push({
        type: "image",
        source: {
          type: "base64",
          media_type: mimeType,
          data: base64Data,
        },
      });
    }
  }
  
  return content;
}

/**
 * Convert chat messages to Anthropic format
 */
function convertChatMessages(messages: FactoryChatMessage[]): { systemPrompt: string; anthropicMessages: any[] } {
  let systemPrompt = "";
  const anthropicMessages: any[] = [];

  for (const msg of messages) {
    if (msg.role === "system") {
      systemPrompt = typeof msg.content === 'string' ? msg.content : '';
    } else {
      let content: any[];
      
      if (Array.isArray(msg.content)) {
        content = convertContentParts(msg.content);
      } else {
        content = [{ type: "text", text: msg.content }];
      }

      anthropicMessages.push({
        role: msg.role === "user" ? "user" : "assistant",
        content: content,
      });
    }
  }

  return { systemPrompt, anthropicMessages };
}

/**
 * Creates an Anthropic LLM instance
 */
export function createLLM(options: FactoryLLMOptions): FactoryLLMProvider {
  const {
    apiKey,
    model = "claude-3-5-sonnet-20241022",
    temperature = 0.7,
    maxTokens = 4096,
    ...config
  } = options;

  const client = new Anthropic({ apiKey });

  return {
    generateContent: async (parts: FactoryContentPart[]): Promise<FactoryLLMResponse> => {
      const messages: any[] = [];
      let systemPrompt = "";
      const userContent = convertContentParts(parts);

      // Extract system prompt if present
      for (const part of parts) {
        if (typeof part === "string" && systemPrompt === "" && part.includes("You are")) {
          systemPrompt = part;
          // Remove system prompt from user content
          const textIndex = userContent.findIndex(c => c.type === "text" && c.text === part);
          if (textIndex !== -1) {
            userContent.splice(textIndex, 1);
          }
        }
      }

      if (userContent.length > 0) {
        messages.push({ role: "user", content: userContent });
      }

      try {
        const response = await client.messages.create({
          model: model,
          max_tokens: maxTokens,
          temperature: temperature,
          system: systemPrompt || undefined,
          messages: messages,
        });

        return {
          response: {
            text: () => (response.content[0] as any).text,
          },
          raw: response,
        };
      } catch (error) {
        console.error("Anthropic API error:", error);
        throw error;
      }
    },

    // For compatibility with chat-style interfaces
    chat: async (messages: FactoryChatMessage[]): Promise<FactoryChatResponse> => {
      const { systemPrompt, anthropicMessages } = convertChatMessages(messages);

      const response = await client.messages.create({
        model: model,
        max_tokens: maxTokens,
        temperature: temperature,
        system: systemPrompt || undefined,
        messages: anthropicMessages,
      });

      return {
        content: (response.content[0] as any).text,
        raw: response,
      };
    },
  };
}

/**
 * Creates an Anthropic streaming LLM instance
 */
export function createStreamingLLM(options: FactoryLLMOptions): FactoryStreamingLLMProvider {
  const {
    apiKey,
    model = "claude-3-5-sonnet-20241022",
    temperature = 0.7,
    maxTokens = 4096,
    ...config
  } = options;

  const client = new Anthropic({ apiKey });

  return {
    streamChat: async (messages: FactoryChatMessage[]): Promise<Response> => {
      console.log("[Anthropic Provider] Starting streaming request");

      const { systemPrompt, anthropicMessages } = convertChatMessages(messages);

      // Create a ReadableStream to handle Anthropic's streaming
      const stream = new ReadableStream({
        async start(controller) {
          try {
            console.log("[Anthropic Provider] Processing messages:", anthropicMessages.length, "messages");

            let chunkCount = 0;
            let totalContent = "";

            // Stream the response
            const responseStream = await client.messages.create({
              model: model,
              max_tokens: maxTokens,
              temperature: temperature,
              system: systemPrompt || undefined,
              messages: anthropicMessages,
              stream: true,
            });

            for await (const chunk of responseStream) {
              if (chunk.type === "content_block_delta" && chunk.delta.type === "text_delta") {
                chunkCount++;
                const chunkText = chunk.delta.text || "";
                totalContent += chunkText;

                // Format as SSE data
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
            }

            console.log(
              `[Anthropic Provider] Streamed ${chunkCount} chunks, total length: ${totalContent.length} chars`,
            );

            // Send the final done message
            controller.enqueue(new TextEncoder().encode("data: [DONE]\n\n"));
            controller.close();
            console.log("[Anthropic Provider] Streaming completed successfully");
          } catch (error) {
            console.error("[Anthropic Provider] Streaming error:", error);
            controller.error(error);
          }
        },
      });

      // Create a Response object with the stream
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
  AnthropicProvider,
  createSTT,
  createLLM,
  createStreamingLLM
};