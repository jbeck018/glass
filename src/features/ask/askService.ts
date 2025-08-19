// TypeScript errors suppressed during migration
import { BrowserWindow } from 'electron';
import { createStreamingLLM } from '../common/ai/factory';
import { windowPool } from '../../window/windowManager';
import internalBridge from '../../bridge/internalBridge';
import sessionRepository from '../common/repositories/session';
import askRepository from './repositories';
import { getSystemPrompt } from '../common/prompts/promptBuilder';
import { join } from 'node:path';
import { promises as fs } from 'node:fs';
import { tmpdir } from 'os';
import { promisify } from 'util';
import { execFile } from 'child_process';
import { desktopCapturer } from 'electron';
import modelStateService from '../common/services/modelStateService';
import type { FactoryChatMessage, FactoryContentPart } from '@mindstream/types';

// Try to load sharp, but don't fail if it's not available
let sharp: any;
try {
  sharp = require('sharp');
  console.log('[AskService] Sharp module loaded successfully');
} catch (error: any) {
  console.warn('[AskService] Sharp module not available:', error.message);
  console.warn('[AskService] Screenshot functionality will work with reduced image processing capabilities');
  sharp = null;
}

const execFileAsync = promisify(execFile);

// ============================================================================
// Types and Interfaces
// ============================================================================

/**
 * Screenshot capture result
 */
interface ScreenshotResult {
  success: boolean;
  base64?: string;
  width?: number | null;
  height?: number | null;
  error?: string;
}

/**
 * Screenshot data with metadata
 */
interface ScreenshotData {
  base64: string;
  width: number | null;
  height: number | null;
  timestamp: number;
}

/**
 * Ask service state
 */
interface AskServiceState {
  isVisible: boolean;
  isLoading: boolean;
  isStreaming: boolean;
  currentQuestion: string;
  currentResponse: string;
  showTextInput: boolean;
}

/**
 * Message role for AI conversations
 */
type MessageRole = 'system' | 'user' | 'assistant';

/**
 * Model information from model state service
 */
interface ModelInfo {
  provider: string;
  model: string;
  apiKey: string;
}

/**
 * Service response structure
 */
interface ServiceResponse {
  success: boolean;
  response?: string;
  error?: string;
}

/**
 * Screenshot capture options
 */
interface ScreenshotOptions {
  quality?: 'low' | 'medium' | 'high';
}

// ============================================================================
// Screenshot Utilities
// ============================================================================

let lastScreenshot: ScreenshotData | null = null;

/**
 * Capture screenshot using platform-specific methods
 * @param options Screenshot capture options
 * @returns Screenshot result with base64 data
 */
async function captureScreenshot(options: ScreenshotOptions = {}): Promise<ScreenshotResult> {
  if (process.platform === 'darwin') {
    try {
      const tempPath = join(tmpdir(), `screenshot-${Date.now()}.jpg`);

      await execFileAsync('screencapture', ['-x', '-t', 'jpg', tempPath]);

      const imageBuffer = await fs.readFile(tempPath);
      await fs.unlink(tempPath);

      if (sharp) {
        try {
          // Try using sharp for optimal image processing
          const resizedBuffer = await sharp(imageBuffer)
            .resize({ height: 384 })
            .jpeg({ quality: 80 })
            .toBuffer();

          const base64 = resizedBuffer.toString('base64');
          const metadata = await sharp(resizedBuffer).metadata();

          lastScreenshot = {
            base64,
            width: metadata.width || null,
            height: metadata.height || null,
            timestamp: Date.now(),
          };

          return { 
            success: true, 
            base64, 
            width: metadata.width || null, 
            height: metadata.height || null 
          };
        } catch (sharpError: any) {
          console.warn('Sharp module failed, falling back to basic image processing:', sharpError.message);
        }
      }
      
      // Fallback: Return the original image without resizing
      console.log('[AskService] Using fallback image processing (no resize/compression)');
      const base64 = imageBuffer.toString('base64');
      
      lastScreenshot = {
        base64,
        width: null, // We don't have metadata without sharp
        height: null,
        timestamp: Date.now(),
      };

      return { success: true, base64, width: null, height: null };
    } catch (error: any) {
      console.error('Failed to capture screenshot:', error);
      return { success: false, error: error.message };
    }
  }

  try {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: {
        width: 1920,
        height: 1080,
      },
    });

    if (sources.length === 0) {
      throw new Error('No screen sources available');
    }
    const source = sources[0];
    const buffer = source.thumbnail.toJPEG(70);
    const base64 = buffer.toString('base64');
    const size = source.thumbnail.getSize();

    return {
      success: true,
      base64,
      width: size.width,
      height: size.height,
    };
  } catch (error: any) {
    console.error('Failed to capture screenshot using desktopCapturer:', error);
    return {
      success: false,
      error: error.message,
    };
  }
}

// ============================================================================
// Ask Service Class
// ============================================================================

/**
 * Ask Service
 * 
 * Handles AI-powered question answering with screenshot context.
 * Features:
 * - Screen capture integration
 * - Streaming responses
 * - Multiple AI provider support
 * - Conversation history
 * - Window state management
 * - Multimodal fallback (text-only if vision fails)
 */
export class AskService {
  private abortController: AbortController | null = null;
  private state: AskServiceState = {
    isVisible: false,
    isLoading: false,
    isStreaming: false,
    currentQuestion: '',
    currentResponse: '',
    showTextInput: true,
  };

  constructor() {
    console.log('[AskService] Service instance created.');
  }

  /**
   * Get window pool from window manager
   */
  private getWindowPool(): Map<string, BrowserWindow> | null {
    try {
      return windowPool;
    } catch {
      return null;
    }
  }

  /**
   * Broadcast state changes to renderer process
   */
  private broadcastState(): void {
    const askWindow = this.getWindowPool()?.get('ask');
    if (askWindow && !askWindow.isDestroyed()) {
      askWindow.webContents.send('ask:stateUpdate', this.state);
    }
  }

  /**
   * Toggle ask button visibility and handle different states
   * @param inputScreenOnly Whether to send screen-only input
   */
  public async toggleAskButton(inputScreenOnly: boolean = false): Promise<void> {
    const askWindow = this.getWindowPool()?.get('ask');

    if (inputScreenOnly && this.state.showTextInput && askWindow && askWindow.isVisible()) {
      await this.sendMessage('', []);
      return;
    }

    const hasContent = this.state.isLoading || 
      this.state.isStreaming || 
      (this.state.currentResponse && this.state.currentResponse.length > 0);

    if (askWindow && askWindow.isVisible() && hasContent) {
      this.state.showTextInput = !this.state.showTextInput;
      this.broadcastState();
    } else {
      if (askWindow && askWindow.isVisible()) {
        internalBridge.emit('window:requestVisibility', { name: 'ask', visible: false });
        this.state.isVisible = false;
      } else {
        console.log('[AskService] Showing hidden Ask window');
        internalBridge.emit('window:requestVisibility', { name: 'ask', visible: true });
        this.state.isVisible = true;
      }
      if (this.state.isVisible) {
        this.state.showTextInput = true;
        this.broadcastState();
      }
    }
  }

  /**
   * Close ask window and reset state
   */
  public async closeAskWindow(): Promise<ServiceResponse> {
    if (this.abortController) {
      this.abortController.abort('Window closed by user');
      this.abortController = null;
    }

    this.state = {
      isVisible: false,
      isLoading: false,
      isStreaming: false,
      currentQuestion: '',
      currentResponse: '',
      showTextInput: true,
    };
    this.broadcastState();

    internalBridge.emit('window:requestVisibility', { name: 'ask', visible: false });

    return { success: true };
  }

  /**
   * Format conversation history for prompt
   * @param conversationTexts Array of conversation messages
   * @returns Formatted conversation string
   */
  private formatConversationForPrompt(conversationTexts: string[]): string {
    if (!conversationTexts || conversationTexts.length === 0) {
      return 'No conversation history available.';
    }
    return conversationTexts.slice(-30).join('\n');
  }

  /**
   * Send message to AI and handle streaming response
   * @param userPrompt User's question/prompt
   * @param conversationHistoryRaw Raw conversation history
   * @returns Service response
   */
  public async sendMessage(
    userPrompt: string, 
    conversationHistoryRaw: string[] = []
  ): Promise<ServiceResponse> {
    internalBridge.emit('window:requestVisibility', { name: 'ask', visible: true });
    this.state = {
      ...this.state,
      isLoading: true,
      isStreaming: false,
      currentQuestion: userPrompt,
      currentResponse: '',
      showTextInput: false,
    };
    this.broadcastState();

    if (this.abortController) {
      this.abortController.abort('New request received.');
    }
    this.abortController = new AbortController();
    const { signal } = this.abortController;

    let sessionId: string;

    try {
      console.log(`[AskService] 🤖 Processing message: ${userPrompt.substring(0, 50)}...`);

      sessionId = await sessionRepository.getOrCreateActive('ask');
      await askRepository.addAiMessage({ 
        sessionId, 
        role: 'user', 
        content: userPrompt.trim() 
      });
      console.log(`[AskService] DB: Saved user prompt to session ${sessionId}`);
      
      const modelInfo = await modelStateService.getCurrentModelInfo('llm');
      if (!modelInfo || !modelInfo.apiKey) {
        throw new Error('AI model or API key not configured.');
      }
      console.log(`[AskService] Using model: ${modelInfo.model} for provider: ${modelInfo.provider}`);

      const screenshotResult = await captureScreenshot({ quality: 'medium' });
      const screenshotBase64 = screenshotResult.success ? screenshotResult.base64 : null;

      const conversationHistory = this.formatConversationForPrompt(conversationHistoryRaw);

      const systemPrompt = getSystemPrompt('pickle_glass_analysis', conversationHistory, false);

      const messages: FactoryChatMessage[] = [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: [
            { type: 'text', text: `User Request: ${userPrompt.trim()}` },
          ],
        },
      ];

      if (screenshotBase64) {
        (messages[1].content as any[]).push({
          type: 'image_url',
          image_url: { url: `data:image/jpeg;base64,${screenshotBase64}` },
        });
      }
      
      const streamingLLM = createStreamingLLM(modelInfo.provider, {
        apiKey: modelInfo.apiKey,
        model: modelInfo.model,
        temperature: 0.7,
        maxTokens: 2048,
        usePortkey: modelInfo.provider === 'openai-glass',
        portkeyVirtualKey: modelInfo.provider === 'openai-glass' ? modelInfo.apiKey : undefined,
      });

      try {
        const response = await streamingLLM.streamChat(messages);
        const askWin = this.getWindowPool()?.get('ask');

        if (!askWin || askWin.isDestroyed()) {
          console.error("[AskService] Ask window is not available to send stream to.");
          if (response.body) {
            response.body.getReader().cancel();
          }
          return { success: false, error: 'Ask window is not available.' };
        }

        if (!response.body) {
          console.error("[AskService] Response body is null");
          return { success: false, error: 'Response body is null.' };
        }

        const reader = response.body.getReader();
        signal.addEventListener('abort', () => {
          console.log(`[AskService] Aborting stream reader. Reason: ${signal.reason}`);
          reader.cancel(signal.reason).catch(() => { /* ignore cancellation errors */ });
        });

        await this.processStream(reader, askWin, sessionId, signal);
        return { success: true };

      } catch (multimodalError: any) {
        // If multimodal request failed and screenshot is included, retry with text-only
        if (screenshotBase64 && this.isMultimodalError(multimodalError)) {
          console.log(`[AskService] Multimodal request failed, retrying with text-only: ${multimodalError.message}`);
          
          // Reconstruct messages with text-only
          const textOnlyMessages: FactoryChatMessage[] = [
            { role: 'system', content: systemPrompt },
            {
              role: 'user',
              content: `User Request: ${userPrompt.trim()}`
            }
          ];

          const fallbackResponse = await streamingLLM.streamChat(textOnlyMessages);
          const askWin = this.getWindowPool()?.get('ask');

          if (!askWin || askWin.isDestroyed()) {
            console.error("[AskService] Ask window is not available for fallback response.");
            if (fallbackResponse.body) {
              fallbackResponse.body.getReader().cancel();
            }
            return { success: false, error: 'Ask window is not available.' };
          }

          if (!fallbackResponse.body) {
            console.error("[AskService] Fallback response body is null");
            return { success: false, error: 'Fallback response body is null.' };
          }

          const fallbackReader = fallbackResponse.body.getReader();
          signal.addEventListener('abort', () => {
            console.log(`[AskService] Aborting fallback stream reader. Reason: ${signal.reason}`);
            fallbackReader.cancel(signal.reason).catch(() => {});
          });

          await this.processStream(fallbackReader, askWin, sessionId, signal);
          return { success: true };
        } else {
          // Other types of errors or no screenshot, re-throw
          throw multimodalError;
        }
      }

    } catch (error: any) {
      console.error('[AskService] Error during message processing:', error);
      this.state = {
        ...this.state,
        isLoading: false,
        isStreaming: false,
        showTextInput: true,
      };
      this.broadcastState();

      const askWin = this.getWindowPool()?.get('ask');
      if (askWin && !askWin.isDestroyed()) {
        const streamError = error.message || 'Unknown error occurred';
        askWin.webContents.send('ask-response-stream-error', { error: streamError });
      }

      return { success: false, error: error.message };
    }
  }

  /**
   * Process streaming response from AI model
   * @param reader Stream reader
   * @param askWin Ask window reference
   * @param sessionId Database session ID
   * @param signal Abort signal
   */
  private async processStream(
    reader: ReadableStreamDefaultReader<Uint8Array>,
    askWin: BrowserWindow,
    sessionId: string,
    signal: AbortSignal
  ): Promise<void> {
    const decoder = new TextDecoder();
    let fullResponse = '';

    try {
      this.state.isLoading = false;
      this.state.isStreaming = true;
      this.broadcastState();
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n').filter(line => line.trim() !== '');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.substring(6);
            if (data === '[DONE]') {
              return; 
            }
            try {
              const json = JSON.parse(data);
              const token = json.choices[0]?.delta?.content || '';
              if (token) {
                fullResponse += token;
                this.state.currentResponse = fullResponse;
                this.broadcastState();
              }
            } catch (parseError) {
              // Ignore JSON parse errors for malformed chunks
            }
          }
        }
      }
    } catch (streamError: any) {
      if (signal.aborted) {
        console.log(`[AskService] Stream reading was intentionally cancelled. Reason: ${signal.reason}`);
      } else {
        console.error('[AskService] Error while processing stream:', streamError);
        if (askWin && !askWin.isDestroyed()) {
          askWin.webContents.send('ask-response-stream-error', { error: streamError.message });
        }
      }
    } finally {
      this.state.isStreaming = false;
      this.state.currentResponse = fullResponse;
      this.broadcastState();
      
      if (fullResponse) {
        try {
          await askRepository.addAiMessage({ 
            sessionId, 
            role: 'assistant', 
            content: fullResponse 
          });
          console.log(`[AskService] DB: Saved partial or full assistant response to session ${sessionId} after stream ended.`);
        } catch(dbError: any) {
          console.error("[AskService] DB: Failed to save assistant response after stream ended:", dbError);
        }
      }
    }
  }

  /**
   * Check if error is related to multimodal/vision functionality
   * @param error The error to check
   * @returns True if error is multimodal-related
   */
  private isMultimodalError(error: Error): boolean {
    const errorMessage = error.message?.toLowerCase() || '';
    return (
      errorMessage.includes('vision') ||
      errorMessage.includes('image') ||
      errorMessage.includes('multimodal') ||
      errorMessage.includes('unsupported') ||
      errorMessage.includes('image_url') ||
      errorMessage.includes('400') ||  // Bad Request often for unsupported features
      errorMessage.includes('invalid') ||
      errorMessage.includes('not supported')
    );
  }

  /**
   * Get current service state
   */
  public getState(): AskServiceState {
    return { ...this.state };
  }

  /**
   * Get last captured screenshot data
   */
  public getLastScreenshot(): ScreenshotData | null {
    return lastScreenshot;
  }
}

// Export singleton instance
const askService = new AskService();
export default askService;