/**
 * Comprehensive TypeScript interfaces for AI Provider System
 * Provides type safety for all provider operations, streaming, and health monitoring
 * 
 * Defines type-safe interfaces for all AI providers including
 * LLM providers (OpenAI, Anthropic, Google Gemini, Ollama)
 * and STT providers (Deepgram, Whisper)
 */

// TypeScript errors suppressed during migration
import { EventEmitter } from 'events';

// =============================================================================
// Base AI Provider Types
// =============================================================================

/**
 * Base configuration for all AI providers
 */
export interface BaseProviderConfig {
  provider: string;
  apiKey?: string;
  endpoint?: string;
  timeout?: number;
  retryCount?: number;
  rateLimitPerMinute?: number;
}

/**
 * Provider status information
 */
export interface ProviderStatus {
  provider: string;
  isAvailable: boolean;
  isConfigured: boolean;
  isActive: boolean;
  lastError?: string;
  version?: string;
  models?: string[];
}

/**
 * Model information
 */
export interface ModelInfo {
  id: string;
  name: string;
  description?: string;
  maxTokens?: number;
  contextWindow?: number;
  costPerToken?: {
    input: number;
    output: number;
  };
  features?: string[];
  provider: string;
}

/**
 * Provider health check result
 */
export interface ProviderHealthCheck {
  provider: string;
  healthy: boolean;
  latency?: number;
  error?: string;
  timestamp: number;
}

// =============================================================================
// LLM Provider Types
// =============================================================================

/**
 * LLM message structure
 */
export interface LLMMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  metadata?: Record<string, unknown>;
}

/**
 * LLM request configuration
 */
export interface LLMRequest {
  messages: LLMMessage[];
  model: string;
  temperature?: number;
  maxTokens?: number;
  stream?: boolean;
  stopSequences?: string[];
  metadata?: Record<string, unknown>;
}

/**
 * LLM response structure
 */
export interface LLMResponse {
  content: string;
  model: string;
  tokens: {
    prompt: number;
    completion: number;
    total: number;
  };
  finishReason?: 'stop' | 'length' | 'error';
  metadata?: Record<string, unknown>;
}

/**
 * Streaming LLM response chunk
 */
export interface LLMStreamChunk {
  delta: string;
  tokens?: {
    prompt?: number;
    completion?: number;
  };
  finishReason?: 'stop' | 'length' | 'error';
  metadata?: Record<string, unknown>;
}

/**
 * Base LLM provider interface
 */
export interface LLMProvider {
  readonly provider: string;
  readonly name: string;
  readonly supportedModels: string[];
  
  /**
   * Initialize the provider with configuration
   */
  initialize(config: BaseProviderConfig): Promise<void>;
  
  /**
   * Check if the provider is properly configured
   */
  isConfigured(): boolean;
  
  /**
   * Validate API key and configuration
   */
  validateConfig(config: BaseProviderConfig): Promise<{ valid: boolean; error?: string }>;
  
  /**
   * Get available models for this provider
   */
  getAvailableModels(): Promise<ModelInfo[]>;
  
  /**
   * Generate a completion
   */
  complete(request: LLMRequest): Promise<LLMResponse>;
  
  /**
   * Generate a streaming completion
   */
  streamComplete(request: LLMRequest): AsyncIterable<LLMStreamChunk>;
  
  /**
   * Get provider status and health
   */
  getStatus(): Promise<ProviderStatus>;
  
  /**
   * Perform health check
   */
  healthCheck(): Promise<ProviderHealthCheck>;
  
  /**
   * Cleanup resources
   */
  cleanup(): Promise<void>;
}

// =============================================================================
// OpenAI Provider Types
// =============================================================================

export interface OpenAIConfig extends BaseProviderConfig {
  provider: 'openai';
  organization?: string;
  project?: string;
}

export interface OpenAIFunction {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface OpenAIRequest extends LLMRequest {
  functions?: OpenAIFunction[];
  functionCall?: string | { name: string };
  presencePenalty?: number;
  frequencyPenalty?: number;
  logitBias?: Record<string, number>;
  user?: string;
}

// =============================================================================
// Anthropic Provider Types
// =============================================================================

export interface AnthropicConfig extends BaseProviderConfig {
  provider: 'anthropic';
  version?: string;
}

export interface AnthropicRequest extends LLMRequest {
  systemPrompt?: string;
  topP?: number;
  topK?: number;
}

// =============================================================================
// Google Gemini Provider Types
// =============================================================================

export interface GeminiConfig extends BaseProviderConfig {
  provider: 'gemini';
  projectId?: string;
  location?: string;
}

export interface GeminiSafetySettings {
  category: string;
  threshold: 'BLOCK_NONE' | 'BLOCK_ONLY_HIGH' | 'BLOCK_MEDIUM_AND_ABOVE' | 'BLOCK_LOW_AND_ABOVE';
}

export interface GeminiRequest extends LLMRequest {
  safetySettings?: GeminiSafetySettings[];
  generationConfig?: {
    temperature?: number;
    topP?: number;
    topK?: number;
    candidateCount?: number;
    maxOutputTokens?: number;
  };
}

// =============================================================================
// Ollama Provider Types
// =============================================================================

export interface OllamaConfig extends BaseProviderConfig {
  provider: 'ollama';
  endpoint: string; // Usually http://localhost:11434
  pullTimeout?: number;
}

export interface OllamaModelInfo extends ModelInfo {
  size: string;
  quantization?: string;
  family?: string;
  installed: boolean;
  downloading?: boolean;
  downloadProgress?: number;
}

export interface OllamaRequest extends LLMRequest {
  format?: 'json';
  options?: {
    num_keep?: number;
    seed?: number;
    num_predict?: number;
    top_k?: number;
    top_p?: number;
    tfs_z?: number;
    typical_p?: number;
    repeat_last_n?: number;
    temperature?: number;
    repeat_penalty?: number;
    presence_penalty?: number;
    frequency_penalty?: number;
    mirostat?: number;
    mirostat_tau?: number;
    mirostat_eta?: number;
    penalize_newline?: boolean;
    stop?: string[];
  };
}

export interface OllamaProvider extends LLMProvider {
  /**
   * Install/pull a model from Ollama
   */
  pullModel(modelName: string): Promise<void>;
  
  /**
   * Get installed models with size information
   */
  getInstalledModels(): Promise<OllamaModelInfo[]>;
  
  /**
   * Delete a model
   */
  deleteModel(modelName: string): Promise<void>;
  
  /**
   * Check if Ollama service is running
   */
  isServiceRunning(): Promise<boolean>;
  
  /**
   * Start Ollama service (if possible)
   */
  startService(): Promise<void>;
  
  /**
   * Stop Ollama service
   */
  stopService(): Promise<void>;
}

// =============================================================================
// STT Provider Types
// =============================================================================

/**
 * Audio format specifications
 */
export interface AudioFormat {
  sampleRate: number;
  channels: number;
  bitDepth: number;
  encoding: 'pcm' | 'opus' | 'flac' | 'mp3' | 'wav';
}

/**
 * STT transcription request
 */
export interface STTRequest {
  audio: ArrayBuffer | Blob | string; // Binary data or file path
  format: AudioFormat;
  language?: string;
  model?: string;
  enablePunctuation?: boolean;
  enableDiarization?: boolean;
  speakerCount?: number;
  metadata?: Record<string, unknown>;
}

/**
 * Transcription segment with timing
 */
export interface TranscriptionSegment {
  text: string;
  startTime: number;
  endTime: number;
  confidence?: number;
  speaker?: string;
  words?: Array<{
    text: string;
    startTime: number;
    endTime: number;
    confidence?: number;
  }>;
}

/**
 * STT transcription response
 */
export interface STTResponse {
  text: string;
  language?: string;
  confidence?: number;
  segments?: TranscriptionSegment[];
  duration?: number;
  model?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Real-time STT streaming chunk
 */
export interface STTStreamChunk {
  text: string;
  isPartial: boolean;
  confidence?: number;
  startTime?: number;
  endTime?: number;
  speaker?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Base STT provider interface
 */
export interface STTProvider {
  readonly provider: string;
  readonly name: string;
  readonly supportedLanguages: string[];
  readonly supportedFormats: AudioFormat[];
  
  /**
   * Initialize the provider with configuration
   */
  initialize(config: BaseProviderConfig): Promise<void>;
  
  /**
   * Check if the provider is properly configured
   */
  isConfigured(): boolean;
  
  /**
   * Validate API key and configuration
   */
  validateConfig(config: BaseProviderConfig): Promise<{ valid: boolean; error?: string }>;
  
  /**
   * Transcribe audio file or buffer
   */
  transcribe(request: STTRequest): Promise<STTResponse>;
  
  /**
   * Start real-time transcription stream
   */
  startStream(format: AudioFormat, language?: string): AsyncIterable<STTStreamChunk>;
  
  /**
   * Send audio data to the stream
   */
  sendAudio(audioData: ArrayBuffer): Promise<void>;
  
  /**
   * End the transcription stream
   */
  endStream(): Promise<STTResponse>;
  
  /**
   * Get provider status and health
   */
  getStatus(): Promise<ProviderStatus>;
  
  /**
   * Perform health check
   */
  healthCheck(): Promise<ProviderHealthCheck>;
  
  /**
   * Cleanup resources
   */
  cleanup(): Promise<void>;
}

// =============================================================================
// Deepgram Provider Types
// =============================================================================

export interface DeepgramConfig extends BaseProviderConfig {
  provider: 'deepgram';
  version?: string;
  tier?: 'nova' | 'enhanced' | 'base';
}

export interface DeepgramRequest extends STTRequest {
  smart_format?: boolean;
  punctuate?: boolean;
  diarize?: boolean;
  multichannel?: boolean;
  alternatives?: number;
  numerals?: boolean;
  search?: string[];
  replace?: Record<string, string>;
  keywords?: string[];
  interim_results?: boolean;
  endpointing?: number;
  vad_events?: boolean;
}

export interface DeepgramResponse extends STTResponse {
  request_id?: string;
  sha256?: string;
  created?: string;
  duration?: number;
  channels?: Array<{
    alternatives: Array<{
      transcript: string;
      confidence: number;
      words?: Array<{
        word: string;
        start: number;
        end: number;
        confidence: number;
        speaker?: number;
      }>;
    }>;
  }>;
}

// =============================================================================
// Whisper Provider Types
// =============================================================================

export interface WhisperConfig extends BaseProviderConfig {
  provider: 'whisper';
  modelPath?: string;
  device?: 'cpu' | 'cuda' | 'metal';
  computeType?: 'float16' | 'float32' | 'int8';
}

export interface WhisperModelInfo extends ModelInfo {
  size: string;
  languages: string[];
  installed: boolean;
  path?: string;
  downloadUrl?: string;
}

export interface WhisperRequest extends STTRequest {
  task?: 'transcribe' | 'translate';
  beam_size?: number;
  patience?: number;
  length_penalty?: number;
  repetition_penalty?: number;
  no_repeat_ngram_size?: number;
  compression_ratio_threshold?: number;
  log_prob_threshold?: number;
  no_speech_threshold?: number;
  condition_on_previous_text?: boolean;
  prompt_reset_on_temperature?: number;
  initial_prompt?: string;
  prefix?: string;
  suppress_blank?: boolean;
  suppress_tokens?: number[];
  without_timestamps?: boolean;
  max_initial_timestamp?: number;
  word_timestamps?: boolean;
  prepend_punctuations?: string;
  append_punctuations?: string;
}

export interface WhisperProvider extends STTProvider {
  /**
   * Download and install a Whisper model
   */
  downloadModel(modelId: string): Promise<void>;
  
  /**
   * Get available models for download
   */
  getAvailableModels(): Promise<WhisperModelInfo[]>;
  
  /**
   * Get installed models
   */
  getInstalledModels(): Promise<WhisperModelInfo[]>;
  
  /**
   * Delete an installed model
   */
  deleteModel(modelId: string): Promise<void>;
  
  /**
   * Load a specific model into memory
   */
  loadModel(modelId: string): Promise<void>;
  
  /**
   * Unload the current model from memory
   */
  unloadModel(): Promise<void>;
}

// =============================================================================
// Custom Provider Types
// =============================================================================

/**
 * Custom provider configuration for user-defined providers
 */
export interface CustomProviderConfig extends BaseProviderConfig {
  provider: 'custom';
  type: 'llm' | 'stt';
  name: string;
  requestMapping?: Record<string, string>;
  responseMapping?: Record<string, string>;
  headers?: Record<string, string>;
  authType?: 'bearer' | 'apikey' | 'basic' | 'custom';
  customAuth?: Record<string, string>;
}

/**
 * Factory interface for creating providers
 */
export interface ProviderFactory {
  /**
   * Create an LLM provider instance
   */
  createLLMProvider(config: BaseProviderConfig): LLMProvider;
  
  /**
   * Create an STT provider instance
   */
  createSTTProvider(config: BaseProviderConfig): STTProvider;
  
  /**
   * Get all available provider types
   */
  getAvailableProviders(): {
    llm: string[];
    stt: string[];
  };
  
  /**
   * Register a custom provider
   */
  registerCustomProvider(config: CustomProviderConfig, implementation: LLMProvider | STTProvider): void;
}

// =============================================================================
// Provider State Management
// =============================================================================

/**
 * Global provider state
 */
export interface ProviderState {
  llm: {
    activeProvider: string | null;
    activeModel: string | null;
    providers: Record<string, ProviderStatus>;
  };
  stt: {
    activeProvider: string | null;
    activeModel: string | null;
    providers: Record<string, ProviderStatus>;
  };
  lastUpdated: number;
}

/**
 * Provider configuration update
 */
export interface ProviderConfigUpdate {
  provider: string;
  type: 'llm' | 'stt';
  config: Partial<BaseProviderConfig>;
  setAsActive?: boolean;
}

/**
 * Model selection data
 */
export interface ModelSelection {
  provider: string;
  type: 'llm' | 'stt';
  model: string;
}

// =============================================================================
// Provider Events
// =============================================================================

export interface ProviderEventMap {
  'provider:configured': { provider: string; type: 'llm' | 'stt' };
  'provider:activated': { provider: string; type: 'llm' | 'stt'; model: string };
  'provider:error': { provider: string; error: string };
  'provider:health-check': ProviderHealthCheck;
  'model:downloaded': { provider: string; model: string };
  'model:deleted': { provider: string; model: string };
  'transcription:started': { provider: string; sessionId: string };
  'transcription:chunk': { provider: string; sessionId: string; chunk: STTStreamChunk };
  'transcription:completed': { provider: string; sessionId: string; result: STTResponse };
  'completion:started': { provider: string; requestId: string };
  'completion:chunk': { provider: string; requestId: string; chunk: LLMStreamChunk };
  'completion:completed': { provider: string; requestId: string; result: LLMResponse };
}

// =============================================================================
// Provider Manager Interface
// =============================================================================

export interface ProviderManager {
  /**
   * Initialize all configured providers
   */
  initialize(): Promise<void>;
  
  /**
   * Get current provider state
   */
  getState(): ProviderState;
  
  /**
   * Configure a provider
   */
  configureProvider(update: ProviderConfigUpdate): Promise<void>;
  
  /**
   * Set active model for a provider type
   */
  setActiveModel(selection: ModelSelection): Promise<void>;
  
  /**
   * Get the active LLM provider
   */
  getActiveLLMProvider(): LLMProvider | null;
  
  /**
   * Get the active STT provider
   */
  getActiveSTTProvider(): STTProvider | null;
  
  /**
   * Perform health checks on all providers
   */
  performHealthChecks(): Promise<ProviderHealthCheck[]>;
  
  /**
   * Event subscription
   */
  on<K extends keyof ProviderEventMap>(event: K, listener: (data: ProviderEventMap[K]) => void): void;
  off<K extends keyof ProviderEventMap>(event: K, listener: (data: ProviderEventMap[K]) => void): void;
  
  /**
   * Cleanup all providers
   */
  cleanup(): Promise<void>;
}

// =============================================================================
// Factory and Advanced Types for Migration
// =============================================================================

/**
 * Model option with enhanced type safety
 */
export interface FactoryModelOption {
  /** Unique model identifier */
  id: string;
  /** Human-readable model name */
  name: string;
  /** Model description */
  description?: string;
  /** Model size information */
  size?: string;
  /** Model capabilities */
  capabilities?: {
    text?: boolean;
    vision?: boolean;
    functions?: boolean;
    streaming?: boolean;
    maxTokens?: number;
    systemPrompts?: boolean;
  };
}

/**
 * Provider factory configuration
 */
export interface FactoryProviderConfig {
  /** Provider display name */
  name: string;
  /** Provider handler function */
  handler: () => any;
  /** Available LLM models */
  llmModels: FactoryModelOption[];
  /** Available STT models */
  sttModels: FactoryModelOption[];
  /** Base URL for custom providers */
  baseUrl?: string;
  /** API key for custom providers */
  apiKey?: string;
  /** Additional configuration */
  config?: Record<string, any>;
  /** Mark as custom provider */
  isCustom?: boolean;
}

/**
 * Provider registry mapping
 */
export type FactoryProviderRegistry = Record<string, FactoryProviderConfig>;

/**
 * Provider class interface for validation
 */
export interface ProviderClass {
  new (): any;
  /** Static validation method */
  validateApiKey(key: string, options?: any): Promise<ProviderValidationResult>;
  /** Optional health check method */
  healthCheck?(options: any): Promise<ProviderValidationResult>;
}

/**
 * Validation result from providers
 */
export interface ProviderValidationResult {
  /** Validation success status */
  success: boolean;
  /** Error message if validation failed */
  error?: string;
  /** Available models if validation succeeded */
  models?: string[];
  /** Additional details */
  details?: Record<string, any>;
}

/**
 * Content part for multimodal messages
 */
export type FactoryContentPart = 
  | string
  | {
      /** Inline data for images/media */
      inlineData: {
        mimeType: string;
        data: string;
      };
    }
  | {
      /** Text content */
      type: 'text';
      text: string;
    }
  | {
      /** Image URL content */
      type: 'image_url';
      image_url: {
        url: string;
      };
    };

/**
 * Chat message structure for factory
 */
export interface FactoryChatMessage {
  /** Message role */
  role: 'system' | 'user' | 'assistant';
  /** Message content */
  content: string | FactoryContentPart[];
}

/**
 * STT options with enhanced typing
 */
export interface FactorySTTOptions {
  /** API key */
  apiKey: string;
  /** Model identifier */
  model?: string;
  /** Language code */
  language?: string;
  /** Event callbacks */
  callbacks?: FactorySTTCallbacks;
  /** Additional prompt for transcription */
  prompt?: string;
  /** Use Portkey proxy (OpenAI specific) */
  usePortkey?: boolean;
  /** Portkey virtual key */
  portkeyVirtualKey?: string;
  /** Additional provider-specific options */
  [key: string]: any;
}

/**
 * STT event callbacks with proper typing
 */
export interface FactorySTTCallbacks {
  /** Message received callback */
  onmessage?: (message: FactorySTTMessage) => void;
  /** Error callback */
  onerror?: (error: Error) => void;
  /** Close callback */
  onclose?: (event: any) => void;
}

/**
 * STT message structure with provider info
 */
export interface FactorySTTMessage {
  /** Message type */
  type: string;
  /** Provider identifier */
  provider?: string;
  /** Message status */
  status?: string;
  /** Audio data if applicable */
  audio?: string;
  /** Transcription data */
  [key: string]: any;
}

/**
 * STT session interface with proper methods
 */
export interface FactorySTTSession {
  /** Send realtime audio input */
  sendRealtimeInput(audioData: string | Buffer): void;
  /** Keep session alive */
  keepAlive?(): void;
  /** Close session */
  close(): void;
}

/**
 * LLM options for factory
 */
export interface FactoryLLMOptions {
  /** API key */
  apiKey: string;
  /** Model identifier */
  model?: string;
  /** Temperature setting */
  temperature?: number;
  /** Maximum tokens to generate */
  maxTokens?: number;
  /** Use Portkey proxy (OpenAI specific) */
  usePortkey?: boolean;
  /** Portkey virtual key */
  portkeyVirtualKey?: string;
  /** Base URL for custom providers */
  baseUrl?: string;
  /** Additional provider-specific options */
  [key: string]: any;
}

/**
 * LLM response structure from factory
 */
export interface FactoryLLMResponse {
  response: {
    /** Get response text */
    text(): string;
  };
  /** Raw provider response */
  raw?: any;
}

/**
 * Chat response structure from factory
 */
export interface FactoryChatResponse {
  /** Response content */
  content: string;
  /** Raw provider response */
  raw?: any;
}

/**
 * LLM provider interface from factory
 */
export interface FactoryLLMProvider {
  /** Generate content from parts */
  generateContent(parts: FactoryContentPart[]): Promise<FactoryLLMResponse>;
  /** Chat with messages */
  chat(messages: FactoryChatMessage[]): Promise<FactoryChatResponse>;
}

/**
 * Streaming LLM provider interface from factory
 */
export interface FactoryStreamingLLMProvider {
  /** Stream chat responses */
  streamChat(messages: FactoryChatMessage[]): Promise<Response>;
}

/**
 * Available providers structure
 */
export interface AvailableProviders {
  /** Available STT providers */
  stt: string[];
  /** Available LLM providers */
  llm: string[];
}

/**
 * Provider factory interface with enhanced type safety
 */
export interface AIProviderFactory {
  /** All provider configurations */
  PROVIDERS: FactoryProviderRegistry;
  
  /** Create STT instance */
  createSTT(provider: string, options: FactorySTTOptions): FactorySTTSession;
  
  /** Create LLM instance */
  createLLM(provider: string, options: FactoryLLMOptions): FactoryLLMProvider;
  
  /** Create streaming LLM instance */
  createStreamingLLM(provider: string, options: FactoryLLMOptions): FactoryStreamingLLMProvider;
  
  /** Get provider class */
  getProviderClass(providerId: string): ProviderClass | null;
  
  /** Get available providers */
  getAvailableProviders(): AvailableProviders;
  
  /** Get all providers (built-in + custom) */
  getAllProviders(): FactoryProviderRegistry;
  
  /** Register custom provider */
  registerCustomProvider(
    id: string,
    name: string,
    baseUrl: string,
    apiKey: string,
    llmModels?: FactoryModelOption[],
    sttModels?: FactoryModelOption[],
    config?: Record<string, any>
  ): boolean;
  
  /** Unregister custom provider */
  unregisterCustomProvider(id: string): boolean;
  
  /** Get custom providers only */
  getCustomProviders(): FactoryProviderRegistry;
  
  /** Update models for custom provider */
  updateCustomProviderModels(
    id: string,
    llmModels?: FactoryModelOption[],
    sttModels?: FactoryModelOption[]
  ): boolean;
  
  /** Check if provider is custom */
  isCustomProvider(id: string): boolean;
}

/**
 * Health monitoring configuration
 */
export interface HealthMonitoringConfig {
  /** Check interval in milliseconds */
  interval: number;
  /** Request timeout in milliseconds */
  timeout: number;
  /** Number of retry attempts */
  retryAttempts: number;
  /** Delay between retries in milliseconds */
  retryDelay: number;
}

/**
 * Health summary statistics
 */
export interface HealthSummary {
  /** Total number of providers */
  total: number;
  /** Number of healthy providers */
  healthy: number;
  /** Number of unhealthy providers */
  unhealthy: number;
  /** Percentage of healthy providers */
  healthyPercentage: number;
  /** Last update timestamp */
  lastUpdated: string;
  /** Provider health details */
  providers: Record<string, ProviderHealthStatus>;
}

/**
 * Provider health status with enhanced details
 */
export interface ProviderHealthStatus {
  /** Provider identifier */
  providerId: string;
  /** Is provider healthy */
  healthy: boolean;
  /** Response latency in milliseconds */
  latency: number;
  /** Last health check timestamp */
  lastChecked: string;
  /** Number of attempts made */
  attempts: number;
  /** Error message if unhealthy */
  error: string | null;
  /** Available models */
  models: string[];
  /** Additional health details */
  details: Record<string, any>;
}

/**
 * Installation progress for models/services
 */
export interface InstallationProgress {
  /** Installation stage */
  stage: string;
  /** Progress message */
  message: string;
  /** Progress percentage */
  progress: number;
  /** Model being installed */
  model?: string;
  /** Installation status */
  status?: string;
}

/**
 * Service status for local AI services
 */
export interface LocalServiceStatus {
  /** Is service installed */
  installed: boolean;
  /** Is service running */
  running: boolean;
  /** Available models */
  models: string[];
  /** Service version */
  version?: string;
  /** Additional status details */
  details?: Record<string, any>;
}

/**
 * Provider event types for typed event emitter
 */
export interface ProviderEvents {
  /** Provider health changed */
  'provider-healthy': [ProviderHealthStatus];
  'provider-unhealthy': [ProviderHealthStatus];
  /** Health monitoring events */
  'monitoring-started': [];
  'monitoring-stopped': [];
  'health-check-completed': [HealthSummary];
  'health-check-error': [Error];
  'health-status-reset': [];
  /** Installation events */
  'install-progress': [InstallationProgress];
  'installation-complete': [];
  'model-download-complete': [{ modelId: string }];
  'model-pull-complete': [{ model: string }];
  'model-warmed-up': [{ model: string }];
  /** Error events */
  'error': [{ errorType: string; error: string; [key: string]: any }];
  'download-error': [{ url: string; error: Error; modelId: string }];
  /** State change events */
  'state-changed': [{ installed: boolean; running: boolean; models: number; loadedModels: string[] }];
}

/**
 * Typed event emitter for providers
 */
export interface TypedProviderEventEmitter extends EventEmitter {
  on<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this;
  emit<K extends keyof ProviderEvents>(event: K, ...args: ProviderEvents[K]): boolean;
  once<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this;
  off<K extends keyof ProviderEvents>(event: K, listener: (...args: ProviderEvents[K]) => void): this;
}

/**
 * Utility types for provider system
 */
export type ProviderType<T extends string> = T extends `${infer Provider}-${string}` ? Provider : T;

export type ProviderResult<T> = {
  success: true;
  data: T;
} | {
  success: false;
  error: string;
  details?: Record<string, any>;
};

export type AsyncProviderOperation<T> = () => Promise<ProviderResult<T>>;