/**
 * Integration Factory
 * Central factory for creating and managing integration instances
 */

// TypeScript errors suppressed during migration
import { 
  IntegrationProvider,
  IntegrationConfig,
  IntegrationCapability,
  AuthenticationConfig,
  RateLimitConfig,
  IntegrationDataSchema,
  IntegrationProviderClass
} from '@mindstream/types';

/**
 * Built-in integration providers registry
 */
export const PROVIDERS: Record<string, IntegrationProvider> = {
  slack: {
    name: 'Slack',
    handler: () => import('../providers/slack/SlackProvider'),
    config: {
      id: 'slack',
      name: 'Slack',
      description: 'Slack workspace integration for team collaboration',
      provider: 'slack',
      capabilities: ['webhooks', 'api', 'real_time', 'bidirectional_sync'],
      authConfig: {
        type: 'oauth2',
        authUrl: 'https://slack.com/oauth/v2/authorize',
        tokenUrl: 'https://slack.com/api/oauth.v2.access',
        scopes: ['channels:read', 'chat:write', 'users:read'],
        required_fields: ['client_id', 'client_secret']
      },
      rateLimits: {
        api_calls_per_minute: 60,
        webhook_calls_per_minute: 100,
        bulk_sync_records_per_minute: 1000
      }
    },
    schema: {
      entities: {
        message: {
          fields: {
            id: { type: 'string', required: true },
            text: { type: 'string', required: true },
            user: { type: 'string', required: true },
            channel: { type: 'string', required: true },
            timestamp: { type: 'string', required: true }
          },
          required_fields: ['id', 'text', 'user', 'channel', 'timestamp']
        },
        channel: {
          fields: {
            id: { type: 'string', required: true },
            name: { type: 'string', required: true },
            is_private: { type: 'boolean', required: false },
            members: { type: 'array', required: false }
          },
          required_fields: ['id', 'name']
        }
      }
    }
  },
  
  google_calendar: {
    name: 'Google Calendar',
    handler: () => import('../providers/google/GoogleCalendarProvider'),
    config: {
      id: 'google_calendar',
      name: 'Google Calendar',
      description: 'Google Calendar integration for schedule management',
      provider: 'google_calendar',
      capabilities: ['api', 'webhooks', 'bulk_sync', 'bidirectional_sync'],
      authConfig: {
        type: 'oauth2',
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        scopes: ['https://www.googleapis.com/auth/calendar'],
        required_fields: ['client_id', 'client_secret', 'redirect_uri']
      },
      rateLimits: {
        api_calls_per_minute: 100,
        webhook_calls_per_minute: 50,
        bulk_sync_records_per_minute: 500
      }
    },
    schema: {
      entities: {
        event: {
          fields: {
            id: { type: 'string', required: true },
            summary: { type: 'string', required: true },
            start: { type: 'datetime', required: true },
            end: { type: 'datetime', required: true },
            description: { type: 'string', required: false },
            attendees: { type: 'array', required: false }
          },
          required_fields: ['id', 'summary', 'start', 'end']
        }
      }
    }
  }
};

/**
 * Storage for dynamically registered custom integrations
 */
const CUSTOM_PROVIDERS: Record<string, IntegrationProvider> = {};

/**
 * Get all providers (built-in + custom)
 */
export function getAllProviders(): Record<string, IntegrationProvider> {
  return { ...PROVIDERS, ...CUSTOM_PROVIDERS };
}

/**
 * Register a custom integration provider
 */
export function registerCustomProvider(
  id: string,
  name: string,
  description: string,
  capabilities: IntegrationCapability[],
  authConfig: AuthenticationConfig,
  rateLimits: RateLimitConfig,
  schema: IntegrationDataSchema,
  customHandler?: () => Promise<{ default: new (...args: any[]) => IntegrationProviderClass }>
): boolean {
  try {
    if (!id || !name || !capabilities || !authConfig) {
      throw new Error('Missing required parameters');
    }

    if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
      throw new Error('Provider ID must contain only alphanumeric characters, hyphens, and underscores');
    }

    if (PROVIDERS[id]) {
      throw new Error(`Provider ID '${id}' conflicts with built-in provider`);
    }

    const validCapabilities: IntegrationCapability[] = [
      'webhooks', 'api', 'bulk_sync', 'real_time', 'bidirectional_sync', 'transformation', 'custom_mapping'
    ];
    
    const invalidCapabilities = capabilities.filter(cap => !validCapabilities.includes(cap));
    if (invalidCapabilities.length > 0) {
      throw new Error(`Invalid capabilities: ${invalidCapabilities.join(', ')}`);
    }

    CUSTOM_PROVIDERS[id] = {
      name,
      handler: customHandler || (() => import("../providers/custom/CustomProvider")),
      config: {
        id,
        name,
        description,
        provider: id,
        capabilities,
        authConfig,
        rateLimits
      },
      schema,
      isCustom: true
    };

    console.log(`[IntegrationFactory] Registered custom provider: ${id} (${name})`);
    return true;
  } catch (error) {
    console.error(`[IntegrationFactory] Failed to register custom provider '${id}':`, (error as Error).message);
    return false;
  }
}

/**
 * Unregister a custom provider
 */
export function unregisterCustomProvider(id: string): boolean {
  if (CUSTOM_PROVIDERS[id]) {
    delete CUSTOM_PROVIDERS[id];
    console.log(`[IntegrationFactory] Unregistered custom provider: ${id}`);
    return true;
  }
  return false;
}

/**
 * Create integration instance
 */
export async function createIntegration(
  provider: string,
  config: Record<string, unknown>
): Promise<IntegrationProviderClass> {
  const allProviders = getAllProviders();
  const providerConfig = allProviders[provider];
  
  if (!providerConfig) {
    throw new Error(`Unknown integration provider: ${provider}`);
  }

  try {
    const handlerModule = await providerConfig.handler();
    const Handler = (handlerModule as any).default || handlerModule;
    
    return new Handler(config, providerConfig.config, providerConfig.schema);
  } catch (error) {
    console.error(`[IntegrationFactory] Failed to create integration for provider '${provider}':`, error);
    throw new Error(`Failed to initialize provider '${provider}': ${(error as Error).message}`);
  }
}

/**
 * Get provider configuration
 */
export function getProviderConfig(provider: string): IntegrationConfig | null {
  const allProviders = getAllProviders();
  return allProviders[provider]?.config || null;
}

/**
 * Get provider schema
 */
export function getProviderSchema(provider: string): IntegrationDataSchema | null {
  const allProviders = getAllProviders();
  return allProviders[provider]?.schema || null;
}

/**
 * Check if provider supports capability
 */
export function hasCapability(provider: string, capability: string): boolean {
  const config = getProviderConfig(provider);
  return config?.capabilities?.includes(capability as IntegrationCapability) || false;
}

/**
 * Get available providers filtered by capability
 */
export function getProvidersByCapability(capability: IntegrationCapability): string[] {
  const allProviders = getAllProviders();
  return Object.keys(allProviders).filter(id => 
    hasCapability(id, capability)
  );
}

/**
 * Validate provider configuration
 */
export function validateProviderConfig(config: Partial<IntegrationConfig>): {
  valid: boolean;
  errors: string[];
  warnings: string[];
} {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!config.id) errors.push('Provider ID is required');
  if (!config.name) errors.push('Provider name is required');
  if (!config.capabilities || config.capabilities.length === 0) {
    errors.push('At least one capability is required');
  }
  if (!config.authConfig) errors.push('Authentication configuration is required');
  if (!config.rateLimits) errors.push('Rate limits configuration is required');

  if (config.id && !/^[a-zA-Z0-9_-]+$/.test(config.id)) {
    errors.push('Provider ID must contain only alphanumeric characters, hyphens, and underscores');
  }

  if (config.rateLimits) {
    if (config.rateLimits.api_calls_per_minute < 1) {
      errors.push('API calls per minute must be at least 1');
    }
    if (config.rateLimits.api_calls_per_minute > 10000) {
      warnings.push('API calls per minute is very high, consider rate limiting implications');
    }
  }

  if (config.capabilities) {
    const validCapabilities: IntegrationCapability[] = [
      'webhooks', 'api', 'bulk_sync', 'real_time', 'bidirectional_sync', 'transformation', 'custom_mapping'
    ];
    
    const invalidCapabilities = config.capabilities.filter(
      cap => !validCapabilities.includes(cap)
    );
    
    if (invalidCapabilities.length > 0) {
      errors.push(`Invalid capabilities: ${invalidCapabilities.join(', ')}`);
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings
  };
}

/**
 * Get supported capabilities across all providers
 */
export function getSupportedCapabilities(): IntegrationCapability[] {
  return ['webhooks', 'api', 'bulk_sync', 'real_time', 'bidirectional_sync', 'transformation', 'custom_mapping'];
}

/**
 * Get built-in provider IDs
 */
export function getBuiltInProviders(): string[] {
  return Object.keys(PROVIDERS);
}

/**
 * Get custom provider IDs
 */
export function getCustomProviderIds(): string[] {
  return Object.keys(CUSTOM_PROVIDERS);
}

/**
 * Get custom providers
 */
export function getCustomProviders(): Record<string, IntegrationProvider> {
  return { ...CUSTOM_PROVIDERS };
}

/**
 * Check if provider is custom
 */
export function isCustomProvider(id: string): boolean {
  return !!CUSTOM_PROVIDERS[id];
}

/**
 * Get provider statistics
 */
export function getProviderStatistics(): {
  total: number;
  builtin: number;
  custom: number;
  byCapability: Record<IntegrationCapability, number>;
} {
  const allProviders = getAllProviders();
  const total = Object.keys(allProviders).length;
  const builtin = Object.keys(PROVIDERS).length;
  const custom = Object.keys(CUSTOM_PROVIDERS).length;
  
  const byCapability = getSupportedCapabilities().reduce((acc, capability) => {
    acc[capability] = getProvidersByCapability(capability).length;
    return acc;
  }, {} as Record<IntegrationCapability, number>);

  return {
    total,
    builtin,
    custom,
    byCapability
  };
}

// Export the factory as a default object for compatibility
export const IntegrationFactory = {
  PROVIDERS,
  getAllProviders,
  registerCustomProvider,
  unregisterCustomProvider,
  createIntegration,
  getProviderConfig,
  getProviderSchema,
  hasCapability,
  getProvidersByCapability,
  validateProviderConfig,
  getSupportedCapabilities,
  getBuiltInProviders,
  getCustomProviderIds,
  getCustomProviders,
  isCustomProvider,
  getProviderStatistics
};

export default IntegrationFactory;