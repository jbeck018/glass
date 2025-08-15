"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AskService = void 0;
const factory_1 = require("../common/ai/factory");
const windowManager_1 = require("../../window/windowManager");
const internalBridge_1 = __importDefault(require("../../bridge/internalBridge"));
const session_1 = __importDefault(require("../common/repositories/session"));
const repositories_1 = __importDefault(require("./repositories"));
const promptBuilder_1 = require("../common/prompts/promptBuilder");
const node_path_1 = require("node:path");
const node_fs_1 = require("node:fs");
const os_1 = require("os");
const util_1 = require("util");
const child_process_1 = require("child_process");
const electron_1 = require("electron");
const modelStateService_1 = __importDefault(require("../common/services/modelStateService"));
// Try to load sharp, but don't fail if it's not available
let sharp;
try {
    sharp = require('sharp');
    console.log('[AskService] Sharp module loaded successfully');
}
catch (error) {
    console.warn('[AskService] Sharp module not available:', error.message);
    console.warn('[AskService] Screenshot functionality will work with reduced image processing capabilities');
    sharp = null;
}
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
// ============================================================================
// Screenshot Utilities
// ============================================================================
let lastScreenshot = null;
/**
 * Capture screenshot using platform-specific methods
 * @param options Screenshot capture options
 * @returns Screenshot result with base64 data
 */
async function captureScreenshot(options = {}) {
    if (process.platform === 'darwin') {
        try {
            const tempPath = (0, node_path_1.join)((0, os_1.tmpdir)(), `screenshot-${Date.now()}.jpg`);
            await execFileAsync('screencapture', ['-x', '-t', 'jpg', tempPath]);
            const imageBuffer = await node_fs_1.promises.readFile(tempPath);
            await node_fs_1.promises.unlink(tempPath);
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
                }
                catch (sharpError) {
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
        }
        catch (error) {
            console.error('Failed to capture screenshot:', error);
            return { success: false, error: error.message };
        }
    }
    try {
        const sources = await electron_1.desktopCapturer.getSources({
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
    }
    catch (error) {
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
class AskService {
    constructor() {
        this.abortController = null;
        this.state = {
            isVisible: false,
            isLoading: false,
            isStreaming: false,
            currentQuestion: '',
            currentResponse: '',
            showTextInput: true,
        };
        console.log('[AskService] Service instance created.');
    }
    /**
     * Get window pool from window manager
     */
    getWindowPool() {
        try {
            return (0, windowManager_1.getWindowManager)().windowPool;
        }
        catch {
            return null;
        }
    }
    /**
     * Broadcast state changes to renderer process
     */
    broadcastState() {
        const askWindow = this.getWindowPool()?.get('ask');
        if (askWindow && !askWindow.isDestroyed()) {
            askWindow.webContents.send('ask:stateUpdate', this.state);
        }
    }
    /**
     * Toggle ask button visibility and handle different states
     * @param inputScreenOnly Whether to send screen-only input
     */
    async toggleAskButton(inputScreenOnly = false) {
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
        }
        else {
            if (askWindow && askWindow.isVisible()) {
                internalBridge_1.default.emit('window:requestVisibility', { name: 'ask', visible: false });
                this.state.isVisible = false;
            }
            else {
                console.log('[AskService] Showing hidden Ask window');
                internalBridge_1.default.emit('window:requestVisibility', { name: 'ask', visible: true });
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
    async closeAskWindow() {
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
        internalBridge_1.default.emit('window:requestVisibility', { name: 'ask', visible: false });
        return { success: true };
    }
    /**
     * Format conversation history for prompt
     * @param conversationTexts Array of conversation messages
     * @returns Formatted conversation string
     */
    formatConversationForPrompt(conversationTexts) {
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
    async sendMessage(userPrompt, conversationHistoryRaw = []) {
        internalBridge_1.default.emit('window:requestVisibility', { name: 'ask', visible: true });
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
        let sessionId;
        try {
            console.log(`[AskService] 🤖 Processing message: ${userPrompt.substring(0, 50)}...`);
            sessionId = await session_1.default.getOrCreateActive('ask');
            await repositories_1.default.addAiMessage({
                sessionId,
                role: 'user',
                content: userPrompt.trim()
            });
            console.log(`[AskService] DB: Saved user prompt to session ${sessionId}`);
            const modelInfo = await modelStateService_1.default.getCurrentModelInfo('llm');
            if (!modelInfo || !modelInfo.apiKey) {
                throw new Error('AI model or API key not configured.');
            }
            console.log(`[AskService] Using model: ${modelInfo.model} for provider: ${modelInfo.provider}`);
            const screenshotResult = await captureScreenshot({ quality: 'medium' });
            const screenshotBase64 = screenshotResult.success ? screenshotResult.base64 : null;
            const conversationHistory = this.formatConversationForPrompt(conversationHistoryRaw);
            const systemPrompt = (0, promptBuilder_1.getSystemPrompt)('pickle_glass_analysis', conversationHistory, false);
            const messages = [
                { role: 'system', content: systemPrompt },
                {
                    role: 'user',
                    content: [
                        { type: 'text', text: `User Request: ${userPrompt.trim()}` },
                    ],
                },
            ];
            if (screenshotBase64) {
                messages[1].content.push({
                    type: 'image_url',
                    image_url: { url: `data:image/jpeg;base64,${screenshotBase64}` },
                });
            }
            const streamingLLM = (0, factory_1.createStreamingLLM)(modelInfo.provider, {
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
                    response.body.getReader().cancel();
                    return { success: false, error: 'Ask window is not available.' };
                }
                const reader = response.body.getReader();
                signal.addEventListener('abort', () => {
                    console.log(`[AskService] Aborting stream reader. Reason: ${signal.reason}`);
                    reader.cancel(signal.reason).catch(() => { });
                });
                await this.processStream(reader, askWin, sessionId, signal);
                return { success: true };
            }
            catch (multimodalError) {
                // If multimodal request failed and screenshot is included, retry with text-only
                if (screenshotBase64 && this.isMultimodalError(multimodalError)) {
                    console.log(`[AskService] Multimodal request failed, retrying with text-only: ${multimodalError.message}`);
                    // Reconstruct messages with text-only
                    const textOnlyMessages = [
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
                        fallbackResponse.body.getReader().cancel();
                        return { success: false, error: 'Ask window is not available.' };
                    }
                    const fallbackReader = fallbackResponse.body.getReader();
                    signal.addEventListener('abort', () => {
                        console.log(`[AskService] Aborting fallback stream reader. Reason: ${signal.reason}`);
                        fallbackReader.cancel(signal.reason).catch(() => { });
                    });
                    await this.processStream(fallbackReader, askWin, sessionId, signal);
                    return { success: true };
                }
                else {
                    // Other types of errors or no screenshot, re-throw
                    throw multimodalError;
                }
            }
        }
        catch (error) {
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
    async processStream(reader, askWin, sessionId, signal) {
        const decoder = new TextDecoder();
        let fullResponse = '';
        try {
            this.state.isLoading = false;
            this.state.isStreaming = true;
            this.broadcastState();
            while (true) {
                const { done, value } = await reader.read();
                if (done)
                    break;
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
                        }
                        catch (parseError) {
                            // Ignore JSON parse errors for malformed chunks
                        }
                    }
                }
            }
        }
        catch (streamError) {
            if (signal.aborted) {
                console.log(`[AskService] Stream reading was intentionally cancelled. Reason: ${signal.reason}`);
            }
            else {
                console.error('[AskService] Error while processing stream:', streamError);
                if (askWin && !askWin.isDestroyed()) {
                    askWin.webContents.send('ask-response-stream-error', { error: streamError.message });
                }
            }
        }
        finally {
            this.state.isStreaming = false;
            this.state.currentResponse = fullResponse;
            this.broadcastState();
            if (fullResponse) {
                try {
                    await repositories_1.default.addAiMessage({
                        sessionId,
                        role: 'assistant',
                        content: fullResponse
                    });
                    console.log(`[AskService] DB: Saved partial or full assistant response to session ${sessionId} after stream ended.`);
                }
                catch (dbError) {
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
    isMultimodalError(error) {
        const errorMessage = error.message?.toLowerCase() || '';
        return (errorMessage.includes('vision') ||
            errorMessage.includes('image') ||
            errorMessage.includes('multimodal') ||
            errorMessage.includes('unsupported') ||
            errorMessage.includes('image_url') ||
            errorMessage.includes('400') || // Bad Request often for unsupported features
            errorMessage.includes('invalid') ||
            errorMessage.includes('not supported'));
    }
    /**
     * Get current service state
     */
    getState() {
        return { ...this.state };
    }
    /**
     * Get last captured screenshot data
     */
    getLastScreenshot() {
        return lastScreenshot;
    }
}
exports.AskService = AskService;
// Export singleton instance
const askService = new AskService();
exports.default = askService;
