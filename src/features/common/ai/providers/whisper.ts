/**
 * Whisper Provider with comprehensive TypeScript support
 * Integrates with local Whisper service for speech-to-text functionality
 * 
 * Features:
 * - Integration with WhisperService for local STT
 * - Model validation and availability checking
 * - Session management through service layer
 * - Comprehensive error handling
 */

import {
  ProviderValidationResult,
  FactorySTTOptions,
  FactorySTTSession,
  FactoryLLMOptions,
  FactoryLLMProvider,
  FactoryStreamingLLMProvider
} from '../../../../packages/types/src/ai/providers';

// Import the whisper service (only available in main process)
let whisperService: any = null;
try {
  if (typeof window === 'undefined') {
    whisperService = require('../services/whisperService');
  }
} catch (error) {
  console.warn('[WhisperProvider] WhisperService not available:', (error as Error).message);
}

/**
 * Whisper provider class with static validation
 */
export class WhisperProvider {
  /**
   * Validate Whisper installation and service availability
   */
  static async validateApiKey(key?: string): Promise<ProviderValidationResult> {
    // For local Whisper, no API key is needed
    try {
      if (!whisperService) {
        return { 
          success: false, 
          error: 'Whisper service is only available in main process' 
        };
      }

      const isInstalled = await whisperService.isInstalled();
      if (!isInstalled) {
        return { 
          success: false, 
          error: 'Whisper is not installed. Please install Whisper first.' 
        };
      }

      const isRunning = await whisperService.isServiceRunning();
      if (!isRunning) {
        // Try to initialize the service
        try {
          await whisperService.initialize();
          return { success: true };
        } catch (error) {
          return { 
            success: false, 
            error: `Whisper service failed to initialize: ${(error as Error).message}` 
          };
        }
      }

      return { success: true };
    } catch (error) {
      return { 
        success: false, 
        error: `Whisper validation failed: ${(error as Error).message}` 
      };
    }
  }

  /**
   * Health check for Whisper service
   */
  static async healthCheck(): Promise<ProviderValidationResult> {
    if (!whisperService) {
      return { 
        success: false, 
        error: 'Whisper service not available' 
      };
    }

    try {
      const verification = await whisperService.verifyInstallation();
      if (!verification.success) {
        return {
          success: false,
          error: verification.error || 'Whisper installation verification failed'
        };
      }

      // Check available models
      const models = await whisperService.getInstalledModels();
      const installedModels = models.filter((m: any) => m.installed);

      return {
        success: true,
        models: installedModels.map((m: any) => m.id),
        details: {
          installedModels: installedModels.length,
          totalModels: models.length,
          service: 'whisper'
        }
      };
    } catch (error) {
      return {
        success: false,
        error: `Health check failed: ${(error as Error).message}`
      };
    }
  }
}

/**
 * Creates a Whisper STT session through the service layer
 */
export async function createSTT(options: FactorySTTOptions): Promise<FactorySTTSession> {
  if (!whisperService) {
    throw new Error('Whisper service is only available in main process');
  }

  const {
    model = 'whisper-base',
    language = 'en',
    callbacks = {},
    ...config
  } = options;

  try {
    // Ensure the service is initialized
    if (!whisperService.isServiceRunning()) {
      await whisperService.initialize();
    }

    // Ensure the specified model is available
    await whisperService.ensureModelAvailable(model);

    // Get a session from the service
    const session = await whisperService.getSession({
      model,
      language,
      ...config
    });

    // Wrap the session to match the expected interface
    return {
      sendRealtimeInput: async (audioData: string | Buffer): Promise<void> => {
        // For Whisper, we might need to handle audio differently
        // This is a placeholder - actual implementation would depend on
        // how the WhisperService handles real-time audio
        console.log('[WhisperProvider] Received audio data for transcription');
        
        // TODO: Implement actual audio processing through WhisperService
        // This might involve buffering audio and triggering transcription
        // when enough audio is collected
      },
      
      close: async (): Promise<void> => {
        if (session && session.id) {
          await whisperService.releaseSession(session.id);
        }
      }
    };
  } catch (error) {
    console.error('[WhisperProvider] Failed to create STT session:', error);
    throw new Error(`Failed to create Whisper STT session: ${(error as Error).message}`);
  }
}

/**
 * Creates a placeholder Whisper LLM instance (not supported)
 */
export function createLLM(options: FactoryLLMOptions): FactoryLLMProvider {
  console.warn("[Whisper] LLM not supported.");
  
  return {
    generateContent: async () => {
      throw new Error("Whisper does not support LLM functionality. Use for STT only.");
    },
    chat: async () => {
      throw new Error("Whisper does not support LLM functionality. Use for STT only.");
    }
  };
}

/**
 * Creates a placeholder Whisper streaming LLM instance (not supported)
 */
export function createStreamingLLM(options: FactoryLLMOptions): FactoryStreamingLLMProvider {
  console.warn("[Whisper] Streaming LLM not supported.");
  
  return {
    streamChat: async () => {
      throw new Error("Whisper does not support Streaming LLM functionality. Use for STT only.");
    }
  };
}

// Export for CommonJS compatibility
module.exports = {
  WhisperProvider,
  createSTT,
  createLLM,
  createStreamingLLM
};