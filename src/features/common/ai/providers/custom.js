// Use native fetch (Node.js 18+) or require node-fetch as fallback
const fetch = globalThis.fetch || require('node-fetch');
const WebSocket = require('ws');

/**
 * Custom AI Provider
 * Supports OpenAI-compatible APIs with configurable endpoints
 */
class CustomProvider {
    /**
     * Validates API key for custom provider endpoint
     * @param {string} key - API key
     * @param {object} config - Provider configuration
     * @param {string} config.baseUrl - Base URL for the custom provider
     * @param {string} [config.modelId] - Model ID to test with
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    static async validateApiKey(key, config = {}) {
        if (!key || typeof key !== 'string') {
            return { success: false, error: 'Invalid API key format.' };
        }

        if (!config.baseUrl) {
            return { success: false, error: 'Base URL is required for custom provider.' };
        }

        try {
            // Normalize base URL
            const baseUrl = config.baseUrl.replace(/\/+$/, ''); // Remove trailing slashes
            const modelsEndpoint = `${baseUrl}/v1/models`;

            const response = await fetch(modelsEndpoint, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${key}`,
                    'Content-Type': 'application/json',
                },
                timeout: 10000, // 10 second timeout
            });

            if (response.ok) {
                const data = await response.json();
                
                // Validate that we got a models response
                if (data && Array.isArray(data.data)) {
                    return { 
                        success: true, 
                        models: data.data.map(model => ({
                            id: model.id,
                            name: model.id,
                            object: model.object
                        }))
                    };
                }
                
                return { success: true };
            } else {
                const errorData = await response.json().catch(() => ({}));
                const message = errorData.error?.message || errorData.message || `Validation failed with status: ${response.status}`;
                return { success: false, error: message };
            }
        } catch (error) {
            console.error(`[CustomProvider] Network error during key validation:`, error);
            
            // Provide more specific error messages
            if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
                return { success: false, error: `Cannot connect to ${config.baseUrl}. Please check the URL and network connectivity.` };
            }
            
            if (error.name === 'TimeoutError') {
                return { success: false, error: 'Request timeout. The server may be slow or unreachable.' };
            }
            
            return { success: false, error: `Network error: ${error.message}` };
        }
    }

    /**
     * Health check for the custom provider
     * @param {object} config - Provider configuration
     * @param {string} config.baseUrl - Base URL
     * @param {string} config.apiKey - API key
     * @returns {Promise<{healthy: boolean, latency?: number, error?: string}>}
     */
    static async healthCheck(config) {
        const startTime = Date.now();
        
        try {
            const result = await this.validateApiKey(config.apiKey, config);
            const latency = Date.now() - startTime;
            
            return {
                healthy: result.success,
                latency,
                error: result.error,
                models: result.models
            };
        } catch (error) {
            return {
                healthy: false,
                latency: Date.now() - startTime,
                error: error.message
            };
        }
    }
}

/**
 * Creates a custom STT session (if the provider supports real-time STT)
 * @param {object} opts - Configuration options
 * @param {string} opts.apiKey - API key
 * @param {string} opts.baseUrl - Base URL for the custom provider
 * @param {string} [opts.language='en'] - Language code
 * @param {object} [opts.callbacks] - Event callbacks
 * @param {string} [opts.model] - STT model to use
 * @returns {Promise<object>} STT session
 */
async function createSTT({ apiKey, baseUrl, language = 'en', callbacks = {}, model, ...config }) {
    if (!baseUrl) {
        throw new Error('Base URL is required for custom STT provider');
    }

    // Normalize base URL and create WebSocket URL
    const normalizedBaseUrl = baseUrl.replace(/\/+$/, '').replace(/^http/, 'ws');
    const wsUrl = `${normalizedBaseUrl}/v1/realtime?intent=transcription`;

    const headers = {
        'Authorization': `Bearer ${apiKey}`,
        'OpenAI-Beta': 'realtime=v1',
    };

    const ws = new WebSocket(wsUrl, { headers });

    return new Promise((resolve, reject) => {
        ws.onopen = () => {
            console.log(`[CustomProvider] WebSocket STT session opened for ${baseUrl}`);

            const sessionConfig = {
                type: 'transcription_session.update',
                session: {
                    input_audio_format: 'pcm16',
                    input_audio_transcription: {
                        model: model || 'whisper-1',
                        prompt: config.prompt || '',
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

            // Keep-alive mechanism
            const keepAlive = () => {
                try {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.ping();
                    }
                } catch (err) {
                    console.error('[CustomProvider STT] keepAlive error:', err.message);
                }
            };

            resolve({
                sendRealtimeInput: (audioData) => {
                    if (ws.readyState === WebSocket.OPEN) {
                        const message = {
                            type: 'input_audio_buffer.append',
                            audio: audioData
                        };
                        ws.send(JSON.stringify(message));
                    }
                },
                keepAlive,
                close: () => {
                    if (ws.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ type: 'session.close' }));
                        ws.onmessage = ws.onerror = () => {}; // Remove handlers
                        ws.close(1000, 'Client initiated close.');
                    }
                }
            });
        };

        ws.onmessage = (event) => {
            if (!event.data || event.data === 'null' || event.data === '[DONE]') return;

            let msg;
            try { 
                msg = JSON.parse(event.data); 
            } catch { 
                return; 
            }

            if (!msg || typeof msg !== 'object') return;

            msg.provider = 'custom';
            callbacks.onmessage?.(msg);
        };

        ws.onerror = (error) => {
            console.error(`[CustomProvider] STT WebSocket error for ${baseUrl}:`, error.message);
            callbacks.onerror?.(error);
            reject(error);
        };

        ws.onclose = (event) => {
            console.log(`[CustomProvider] STT WebSocket closed for ${baseUrl}: ${event.code} ${event.reason}`);
            callbacks.onclose?.(event);
        };
    });
}

/**
 * Creates a custom LLM instance
 * @param {object} opts - Configuration options
 * @param {string} opts.apiKey - API key
 * @param {string} opts.baseUrl - Base URL for the custom provider
 * @param {string} [opts.model] - Model name
 * @param {number} [opts.temperature=0.7] - Temperature
 * @param {number} [opts.maxTokens=2048] - Max tokens
 * @returns {object} LLM instance
 */
function createLLM({ apiKey, baseUrl, model, temperature = 0.7, maxTokens = 2048, ...config }) {
    if (!baseUrl) {
        throw new Error('Base URL is required for custom LLM provider');
    }

    const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');
    const completionsUrl = `${normalizedBaseUrl}/v1/chat/completions`;

    const callApi = async (messages) => {
        const response = await fetch(completionsUrl, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                model: model,
                messages: messages,
                temperature: temperature,
                max_tokens: maxTokens,
                ...config // Allow additional provider-specific options
            }),
        });

        if (!response.ok) {
            const errorData = await response.json().catch(() => ({}));
            const errorMessage = errorData.error?.message || errorData.message || `API error: ${response.status} ${response.statusText}`;
            throw new Error(`[CustomProvider] ${errorMessage}`);
        }

        const result = await response.json();
        return {
            content: result.choices[0].message.content.trim(),
            raw: result
        };
    };

    return {
        generateContent: async (parts) => {
            const messages = [];
            let systemPrompt = '';
            let userContent = [];

            for (const part of parts) {
                if (typeof part === 'string') {
                    if (systemPrompt === '' && part.includes('You are')) {
                        systemPrompt = part;
                    } else {
                        userContent.push({ type: 'text', text: part });
                    }
                } else if (part.inlineData) {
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
        chat: async (messages) => {
            return await callApi(messages);
        }
    };
}

/**
 * Creates a custom streaming LLM instance
 * @param {object} opts - Configuration options
 * @param {string} opts.apiKey - API key
 * @param {string} opts.baseUrl - Base URL for the custom provider
 * @param {string} [opts.model] - Model name
 * @param {number} [opts.temperature=0.7] - Temperature
 * @param {number} [opts.maxTokens=2048] - Max tokens
 * @returns {object} Streaming LLM instance
 */
function createStreamingLLM({ apiKey, baseUrl, model, temperature = 0.7, maxTokens = 2048, ...config }) {
    if (!baseUrl) {
        throw new Error('Base URL is required for custom streaming LLM provider');
    }

    const normalizedBaseUrl = baseUrl.replace(/\/+$/, '');
    const completionsUrl = `${normalizedBaseUrl}/v1/chat/completions`;

    return {
        streamChat: async (messages) => {
            const response = await fetch(completionsUrl, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    model: model,
                    messages,
                    temperature,
                    max_tokens: maxTokens,
                    stream: true,
                    ...config // Allow additional provider-specific options
                }),
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                const errorMessage = errorData.error?.message || errorData.message || `API error: ${response.status} ${response.statusText}`;
                throw new Error(`[CustomProvider] ${errorMessage}`);
            }

            return response;
        }
    };
}

module.exports = {
    CustomProvider,
    createSTT,
    createLLM,
    createStreamingLLM
};