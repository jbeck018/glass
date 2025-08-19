/**
 * Custom AI Provider Implementation
 * Supports OpenAI-compatible APIs with flexible base_url and model configuration
 */

// TypeScript errors suppressed during migration
import { randomUUID } from 'crypto';

// =============================================================================
// Types and Interfaces
// =============================================================================

export interface CustomProviderConfig {
  id?: string;
  name: string;
  base_url: string;
  api_key: string;
  model_config?: ModelConfig;
}

export interface ModelConfig {
  headers?: Record<string, string>;
  endpoints?: Partial<ProviderEndpoints>;
  parameters?: Partial<RequestParameters>;
  timeout?: number;
  models?: string[];
  default_model?: string;
}

export interface ProviderEndpoints {
  chat: string;
  completions: string;
  embeddings: string;
  models: string;
  health: string;
}

export interface RequestParameters {
  temperature: number;
  max_tokens: number;
  top_p: number;
  frequency_penalty: number;
  presence_penalty: number;
}

export interface OpenAIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string | MessageContent[];
}

export interface MessageContent {
  type: 'text' | 'image_url';
  text?: string;
  image_url?: {
    url: string;
  };
}

export interface GlassPromptPart {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface GlassPrompt {
  parts: (string | GlassPromptPart)[];
}

export interface GenerationOptions {
  model?: string;
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
  stream?: boolean;
}

export interface StreamingOptions extends GenerationOptions {
  stream: true;
}

export interface AIResponse {
  response: {
    text: () => string;
    content: string;
  };
  raw: unknown;
  usage: TokenUsage;
  finishReason?: string;
  metadata: ResponseMetadata;
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface ResponseMetadata {
  model: string;
  provider: string;
  responseTime: number;
  tokensUsed: number;
}

export interface ModelInfo {
  id: string;
  name: string;
  description: string;
  context_length?: number;
  max_tokens?: number;
}

export interface HealthCheckResult {
  healthy: boolean;
  responseTime: number;
  endpoint?: string;
  error?: string;
  details?: Record<string, unknown>;
}

export interface EmbeddingOptions {
  model?: string;
  [key: string]: unknown;
}

export interface EmbeddingResult {
  embedding: number[];
  index: number;
  object: string;
}

export interface ProviderStats {
  id: string;
  name: string;
  requestCount: number;
  successCount: number;
  successRate: number;
  averageResponseTime: number;
  lastHealthCheck: Date | null;
  isHealthy: boolean | null;
  modelCount: number;
  defaultModel: string | undefined;
}

export interface TestResult {
  success: boolean;
  responseReceived: boolean;
  expectedResponse?: boolean;
  actualResponse?: string;
  responseTime?: number;
  tokensUsed?: number;
  error?: string;
}

// OpenAI API Response Types
interface OpenAIChoice {
  message?: {
    content: string;
  };
  text?: string;
  finish_reason?: string;
}

interface OpenAIResponse {
  choices: OpenAIChoice[];
  usage?: TokenUsage;
}

interface OpenAIModelsResponse {
  data?: Array<{
    id?: string;
    name?: string;
    description?: string;
    context_length?: number;
    max_tokens?: number;
  }>;
}

interface OpenAIEmbeddingsResponse {
  data?: Array<{
    embedding: number[];
    index: number;
    object: string;
  }>;
}

// =============================================================================
// Custom AI Provider Class
// =============================================================================

export class CustomAIProvider {
  public readonly id: string;
  public readonly name: string;
  public readonly baseUrl: string;
  public readonly apiKey: string;
  public readonly modelConfig: ModelConfig;
  public readonly headers: Record<string, string>;
  public readonly endpoints: ProviderEndpoints;
  public readonly defaultParameters: RequestParameters;
  public readonly timeout: number;
  public readonly models: string[];
  public readonly defaultModel: string | undefined;

  // Performance tracking
  public requestCount: number = 0;
  public successCount: number = 0;
  public averageResponseTime: number = 0;
  public lastHealthCheck: Date | null = null;
  public isHealthy: boolean | null = null;

  constructor(config: CustomProviderConfig) {
    this.id = config.id || randomUUID();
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
  }

  /**
   * Generate AI content using chat completions
   */
  async generateContent(
    prompt: OpenAIMessage[] | GlassPrompt | string, 
    options: GenerationOptions = {}
  ): Promise<AIResponse> {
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

      const response = await this.makeRequest(this.endpoints.chat, requestBody) as OpenAIResponse;
      const processedResponse = this.parseResponse(response);
      
      // Track performance
      const responseTime = Date.now() - startTime;
      this.updatePerformanceMetrics(responseTime, true);
      
      return {
        ...processedResponse,
        metadata: {
          model: model || '',
          provider: this.name,
          responseTime,
          tokensUsed: response.usage?.total_tokens || 0
        }
      };
      
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.updatePerformanceMetrics(responseTime, false);
      
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`Custom Provider ${this.name} error:`, errorMessage);
      throw new Error(`AI generation failed: ${errorMessage}`);
    }
  }

  /**
   * Stream chat completions
   */
  async streamChat(
    messages: OpenAIMessage[], 
    options: StreamingOptions = { stream: true }
  ): Promise<Response> {
    const model = options.model || this.defaultModel;
    
    const requestBody = {
      model,
      messages,
      ...this.defaultParameters,
      ...options,
      stream: true // Ensure stream is always true for this method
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
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`Custom Provider ${this.name} streaming error:`, errorMessage);
      throw error;
    }
  }

  /**
   * Get available models from the provider
   */
  async getAvailableModels(): Promise<ModelInfo[]> {
    try {
      const response = await this.makeRequest(this.endpoints.models, null, 'GET') as OpenAIModelsResponse | ModelInfo[];
      
      // Handle different response formats
      let models: ModelInfo[] = [];
      
      if ('data' in response && Array.isArray(response.data)) {
        models = response.data.map(model => ({
          id: model.id || model.name || '',
          name: model.name || model.id || '',
          description: model.description || '',
          context_length: model.context_length,
          max_tokens: model.max_tokens
        }));
      } else if (Array.isArray(response)) {
        models = response.map(model => ({
          id: typeof model === 'string' ? model : model.id,
          name: typeof model === 'string' ? model : model.name,
          description: typeof model === 'object' ? model.description || '' : ''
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
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.warn(`Failed to fetch models from ${this.name}, using configured models:`, errorMessage);
      return this.models.map(model => ({
        id: model,
        name: model,
        description: 'Configured model'
      }));
    }
  }

  /**
   * Validate provider connection and configuration
   */
  async validateConnection(): Promise<HealthCheckResult> {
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
            details: health as Record<string, unknown>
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
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      this.lastHealthCheck = new Date();
      this.isHealthy = false;
      
      return {
        healthy: false,
        responseTime,
        error: errorMessage,
        details: { 
          baseUrl: this.baseUrl,
          hasApiKey: !!this.apiKey
        }
      };
    }
  }

  /**
   * Generate embeddings
   */
  async generateEmbeddings(
    texts: string[], 
    options: EmbeddingOptions = {}
  ): Promise<EmbeddingResult[]> {
    if (!this.endpoints.embeddings) {
      throw new Error('Embeddings not supported by this provider');
    }

    const requestBody = {
      input: texts,
      model: options.model || 'text-embedding-ada-002',
      ...options
    };

    try {
      const response = await this.makeRequest(this.endpoints.embeddings, requestBody) as OpenAIEmbeddingsResponse;
      
      return response.data?.map(item => ({
        embedding: item.embedding,
        index: item.index,
        object: item.object
      })) || [];
      
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      console.error(`Embeddings generation failed for ${this.name}:`, errorMessage);
      throw error;
    }
  }

  /**
   * Make HTTP request to provider API
   */
  private async makeRequest(
    endpoint: string, 
    body: unknown = null, 
    method: 'GET' | 'POST' = 'POST'
  ): Promise<unknown> {
    const url = `${this.baseUrl}${endpoint}`;
    const options: RequestInit = {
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
   */
  private formatPrompt(prompt: OpenAIMessage[] | GlassPrompt | string): OpenAIMessage[] {
    if (Array.isArray(prompt) && prompt[0]?.role) {
      return prompt; // Already in OpenAI format
    }
    
    if (typeof prompt === 'string') {
      return [{ role: 'user', content: prompt }];
    }
    
    // Handle Glass parts format
    if ('parts' in prompt && prompt.parts) {
      const messages: OpenAIMessage[] = [];
      let systemPrompt = '';
      const userContent: MessageContent[] = [];
      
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
        messages.push({ role: 'user', content: userContent[0].text! });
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
   */
  private parseResponse(response: OpenAIResponse): Omit<AIResponse, 'metadata'> {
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
   */
  private updatePerformanceMetrics(responseTime: number, success: boolean): void {
    if (success) {
      this.successCount++;
    }
    
    // Update rolling average response time
    const weight = 0.1; // Weight for new measurement
    this.averageResponseTime = this.averageResponseTime * (1 - weight) + responseTime * weight;
  }

  /**
   * Get provider statistics
   */
  getStats(): ProviderStats {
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
   */
  async test(): Promise<TestResult> {
    try {
      const testPrompt: OpenAIMessage[] = [
        { role: 'user', content: 'Say "Hello" if you can understand this message.' }
      ];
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
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        responseReceived: false,
        error: errorMessage
      };
    }
  }
}

export default CustomAIProvider;