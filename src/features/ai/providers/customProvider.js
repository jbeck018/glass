/**
 * Custom AI Provider Implementation
 * Supports OpenAI-compatible APIs with flexible base_url and model configuration
 */

const crypto = require('crypto');

class CustomAIProvider {
    constructor(config) {
        this.id = config.id || crypto.randomUUID();
        this.name = config.name;
        this.baseUrl = config.base_url?.replace(/\/$/, ''); // Remove trailing slash
        this.apiKey = config.api_key;
        this.modelConfig = config.model_config || {};
        this.headers = {
            'Content-Type': 'application/json',
            'User-Agent': 'Glass-AI-Client/1.0',
            'Authorization': `Bearer ${this.apiKey}`,
            ...this.modelConfig.headers
        };
        
        this.endpoints = {
            chat: '/v1/chat/completions',
            completions: '/v1/completions',
            embeddings: '/v1/embeddings',
            models: '/v1/models',
            health: '/health',
            ...this.modelConfig.endpoints
        };
        
        this.defaultParameters = {
            temperature: 0.7,
            max_tokens: 4096,
            top_p: 1.0,
            frequency_penalty: 0,
            presence_penalty: 0,
            ...this.modelConfig.parameters
        };
        
        this.timeout = this.modelConfig.timeout || 30000;
        this.models = this.modelConfig.models || [];
        this.defaultModel = this.modelConfig.default_model || this.models[0];
        
        // Performance tracking
        this.requestCount = 0;
        this.successCount = 0;
        this.averageResponseTime = 0;
        this.lastHealthCheck = null;
        this.isHealthy = null;
    }

    /**
     * Generate AI content using chat completions
     * @param {Array|Object} prompt - Prompt in Glass format
     * @param {Object} options - Generation options
     * @returns {Promise<Object>} AI response
     */
    async generateContent(prompt, options = {}) {
        const startTime = Date.now();
        this.requestCount++;
        
        try {
            const messages = this.formatPrompt(prompt);
            const model = options.model || this.defaultModel;
            
            const requestBody = {
                model,
                messages,
                ...this.defaultParameters,
                ...options,
                stream: false // Non-streaming for generateContent
            };

            const response = await this.makeRequest(this.endpoints.chat, requestBody);
            const processedResponse = this.parseResponse(response);
            
            // Track performance
            const responseTime = Date.now() - startTime;
            this.updatePerformanceMetrics(responseTime, true);
            
            return {
                ...processedResponse,
                metadata: {
                    model,
                    provider: this.name,
                    responseTime,
                    tokensUsed: response.usage?.total_tokens || 0
                }
            };
            
        } catch (error) {
            const responseTime = Date.now() - startTime;
            this.updatePerformanceMetrics(responseTime, false);
            
            console.error(`Custom Provider ${this.name} error:`, error.message);
            throw new Error(`AI generation failed: ${error.message}`);
        }
    }

    /**
     * Stream chat completions
     * @param {Array} messages - Chat messages
     * @param {Object} options - Streaming options
     * @returns {Promise<ReadableStream>} Streaming response
     */
    async streamChat(messages, options = {}) {
        const model = options.model || this.defaultModel;
        
        const requestBody = {
            model,
            messages,
            stream: true,
            ...this.defaultParameters,
            ...options
        };

        try {
            const response = await fetch(`${this.baseUrl}${this.endpoints.chat}`, {
                method: 'POST',
                headers: this.headers,
                body: JSON.stringify(requestBody),
                signal: AbortSignal.timeout(this.timeout)
            });

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}: ${response.statusText}`);
            }

            return response; // Return the streaming response
        } catch (error) {
            console.error(`Custom Provider ${this.name} streaming error:`, error.message);
            throw error;
        }
    }

    /**
     * Get available models from the provider
     * @returns {Promise<Array>} Available models
     */
    async getAvailableModels() {
        try {
            const response = await this.makeRequest(this.endpoints.models, null, 'GET');
            
            // Handle different response formats
            let models = [];
            if (response.data && Array.isArray(response.data)) {
                models = response.data.map(model => ({
                    id: model.id || model.name,
                    name: model.name || model.id,
                    description: model.description || '',
                    context_length: model.context_length,
                    max_tokens: model.max_tokens
                }));
            } else if (Array.isArray(response)) {
                models = response.map(model => ({
                    id: typeof model === 'string' ? model : model.id,
                    name: typeof model === 'string' ? model : model.name,
                    description: typeof model === 'object' ? model.description : ''
                }));
            }
            
            // Fall back to configured models if API doesn't return any
            if (models.length === 0) {
                models = this.models.map(model => ({
                    id: model,
                    name: model,
                    description: 'Configured model'
                }));
            }
            
            return models;
            
        } catch (error) {
            console.warn(`Failed to fetch models from ${this.name}, using configured models:`, error.message);
            return this.models.map(model => ({
                id: model,
                name: model,
                description: 'Configured model'
            }));
        }
    }

    /**
     * Validate provider connection and configuration
     * @returns {Promise<Object>} Health check result
     */
    async validateConnection() {
        const startTime = Date.now();
        
        try {
            // Try health endpoint first
            if (this.endpoints.health) {
                try {
                    const health = await this.makeRequest(this.endpoints.health, null, 'GET');
                    const responseTime = Date.now() - startTime;
                    
                    this.lastHealthCheck = new Date();
                    this.isHealthy = true;
                    
                    return {
                        healthy: true,
                        responseTime,
                        endpoint: 'health',
                        details: health
                    };
                } catch (healthError) {
                    console.log(`Health endpoint failed for ${this.name}, trying models endpoint`);
                }
            }
            
            // Fallback to models endpoint
            const models = await this.getAvailableModels();
            const responseTime = Date.now() - startTime;
            
            this.lastHealthCheck = new Date();
            this.isHealthy = models.length > 0;
            
            return {
                healthy: this.isHealthy,
                responseTime,
                endpoint: 'models',
                details: { 
                    modelsAvailable: models.length,
                    models: models.slice(0, 3) // First 3 models
                }
            };
            
        } catch (error) {
            const responseTime = Date.now() - startTime;
            
            this.lastHealthCheck = new Date();
            this.isHealthy = false;
            
            return {
                healthy: false,
                responseTime,
                error: error.message,
                details: { 
                    baseUrl: this.baseUrl,
                    hasApiKey: !!this.apiKey
                }
            };
        }
    }

    /**
     * Generate embeddings
     * @param {Array<string>} texts - Texts to embed
     * @param {Object} options - Embedding options
     * @returns {Promise<Array>} Embeddings
     */
    async generateEmbeddings(texts, options = {}) {
        if (!this.endpoints.embeddings) {
            throw new Error('Embeddings not supported by this provider');
        }

        const requestBody = {
            input: texts,
            model: options.model || 'text-embedding-ada-002',
            ...options
        };

        try {
            const response = await this.makeRequest(this.endpoints.embeddings, requestBody);
            
            return response.data?.map(item => ({
                embedding: item.embedding,
                index: item.index,
                object: item.object
            })) || [];
            
        } catch (error) {
            console.error(`Embeddings generation failed for ${this.name}:`, error.message);
            throw error;
        }
    }

    /**
     * Make HTTP request to provider API
     * @param {string} endpoint - API endpoint
     * @param {Object} body - Request body
     * @param {string} method - HTTP method
     * @returns {Promise<Object>} API response
     */
    async makeRequest(endpoint, body = null, method = 'POST') {
        const url = `${this.baseUrl}${endpoint}`;
        const options = {
            method,
            headers: this.headers,
            signal: AbortSignal.timeout(this.timeout)
        };

        if (body) {
            options.body = JSON.stringify(body);
        }

        const response = await fetch(url, options);
        
        if (!response.ok) {
            let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
            
            try {
                const errorBody = await response.text();
                if (errorBody) {
                    const parsed = JSON.parse(errorBody);
                    errorMessage = parsed.error?.message || parsed.message || errorMessage;
                }
            } catch (parseError) {
                // Use status message if body can't be parsed
            }
            
            throw new Error(errorMessage);
        }

        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
            return await response.json();
        } else {
            const text = await response.text();
            return { data: text };
        }
    }

    /**
     * Format Glass prompt to OpenAI messages format
     * @param {Array|Object|string} prompt - Input prompt
     * @returns {Array} OpenAI messages array
     */
    formatPrompt(prompt) {
        if (Array.isArray(prompt) && prompt[0]?.role) {
            return prompt; // Already in OpenAI format
        }
        
        if (typeof prompt === 'string') {
            return [{ role: 'user', content: prompt }];
        }
        
        // Handle Glass parts format
        if (prompt.parts) {
            const messages = [];
            let systemPrompt = '';
            const userContent = [];
            
            for (const part of prompt.parts) {
                if (typeof part === 'string') {
                    // Detect system prompts
                    if (systemPrompt === '' && (
                        part.includes('You are') || 
                        part.includes('Act as') ||
                        part.includes('Your role')
                    )) {
                        systemPrompt = part;
                    } else {
                        userContent.push({ type: 'text', text: part });
                    }
                } else if (part.inlineData) {
                    // Handle image data
                    userContent.push({
                        type: 'image_url',
                        image_url: {
                            url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`
                        }
                    });
                } else if (part.text) {
                    userContent.push({ type: 'text', text: part.text });
                }
            }
            
            if (systemPrompt) {
                messages.push({ role: 'system', content: systemPrompt });
            }
            
            if (userContent.length === 1 && userContent[0].type === 'text') {
                messages.push({ role: 'user', content: userContent[0].text });
            } else if (userContent.length > 0) {
                messages.push({ role: 'user', content: userContent });
            }
            
            return messages;
        }
        
        // Default case
        return [{ role: 'user', content: String(prompt) }];
    }

    /**
     * Parse provider response to Glass format
     * @param {Object} response - Provider response
     * @returns {Object} Parsed response
     */
    parseResponse(response) {
        if (response.choices && response.choices[0]) {
            const choice = response.choices[0];
            const content = choice.message?.content || choice.text || '';
            
            return {
                response: {
                    text: () => content,
                    content: content
                },
                raw: response,
                usage: response.usage || {
                    prompt_tokens: 0,
                    completion_tokens: 0,
                    total_tokens: 0
                },
                finishReason: choice.finish_reason
            };
        }
        
        throw new Error('Invalid response format from custom provider');
    }

    /**
     * Update performance metrics
     * @param {number} responseTime - Response time in ms
     * @param {boolean} success - Whether request succeeded
     * @private
     */
    updatePerformanceMetrics(responseTime, success) {
        if (success) {
            this.successCount++;
        }
        
        // Update rolling average response time
        const weight = 0.1; // Weight for new measurement
        this.averageResponseTime = this.averageResponseTime * (1 - weight) + responseTime * weight;
    }

    /**
     * Get provider statistics
     * @returns {Object} Provider stats
     */
    getStats() {
        return {
            id: this.id,
            name: this.name,
            requestCount: this.requestCount,
            successCount: this.successCount,
            successRate: this.requestCount > 0 ? this.successCount / this.requestCount : 0,
            averageResponseTime: Math.round(this.averageResponseTime),
            lastHealthCheck: this.lastHealthCheck,
            isHealthy: this.isHealthy,
            modelCount: this.models.length,
            defaultModel: this.defaultModel
        };
    }

    /**
     * Test provider with a simple request
     * @returns {Promise<Object>} Test result
     */
    async test() {
        try {
            const testPrompt = [{ role: 'user', content: 'Say "Hello" if you can understand this message.' }];
            const result = await this.generateContent(testPrompt, { max_tokens: 10 });
            
            const responseText = result.response.text().toLowerCase();
            const containsHello = responseText.includes('hello');
            
            return {
                success: true,
                responseReceived: true,
                expectedResponse: containsHello,
                actualResponse: result.response.text(),
                responseTime: result.metadata.responseTime,
                tokensUsed: result.metadata.tokensUsed
            };
            
        } catch (error) {
            return {
                success: false,
                responseReceived: false,
                error: error.message
            };
        }
    }
}

module.exports = CustomAIProvider;