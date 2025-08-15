// Integration Factory - Following existing AI provider factory pattern

/**
 * @typedef {object} IntegrationConfig
 * @property {string} id 
 * @property {string} name
 * @property {string} description
 * @property {string[]} capabilities - ['webhooks', 'api', 'bulk_sync', 'real_time']
 * @property {object} authConfig - Authentication configuration
 * @property {object} rateLimits - Rate limiting configuration
 */

/**
 * @typedef {object} IntegrationProvider
 * @property {string} name
 * @property {() => any} handler
 * @property {IntegrationConfig} config
 * @property {object} schema - Data schema for mapping
 */

/**
 * Built-in integration providers
 * @type {Object.<string, IntegrationProvider>}
 */
const PROVIDERS = {
    'slack': {
        name: 'Slack',
        handler: () => require("../providers/slack/SlackProvider"),
        config: {
            id: 'slack',
            name: 'Slack',
            description: 'Team communication and collaboration',
            capabilities: ['webhooks', 'api', 'real_time'],
            authConfig: {
                type: 'oauth',
                scopes: ['channels:read', 'chat:write', 'users:read', 'im:read'],
                webhook_events: ['message.channels', 'member_joined_channel']
            },
            rateLimits: {
                api_calls_per_minute: 100,
                webhooks_per_minute: 1000,
                burst_limit: 120
            }
        },
        schema: {
            entities: {
                message: {
                    id: 'string',
                    channel: 'string',
                    user: 'string',
                    text: 'string',
                    timestamp: 'datetime'
                },
                channel: {
                    id: 'string',
                    name: 'string',
                    is_private: 'boolean',
                    members: 'array'
                }
            }
        }
    },

    'salesforce': {
        name: 'Salesforce',
        handler: () => require("../providers/salesforce/SalesforceProvider"),
        config: {
            id: 'salesforce',
            name: 'Salesforce',
            description: 'Customer relationship management',
            capabilities: ['webhooks', 'api', 'bulk_sync'],
            authConfig: {
                type: 'oauth',
                scopes: ['api', 'web', 'refresh_token'],
                webhook_events: ['lead_created', 'opportunity_updated', 'account_modified']
            },
            rateLimits: {
                api_calls_per_minute: 1000,
                bulk_api_calls_per_hour: 10000,
                burst_limit: 1200
            }
        },
        schema: {
            entities: {
                lead: {
                    id: 'string',
                    firstName: 'string',
                    lastName: 'string',
                    email: 'string',
                    company: 'string',
                    status: 'string'
                },
                opportunity: {
                    id: 'string',
                    name: 'string',
                    amount: 'decimal',
                    stage: 'string',
                    closeDate: 'date'
                }
            }
        }
    },

    'hubspot': {
        name: 'HubSpot',
        handler: () => require("../providers/hubspot/HubSpotProvider"),
        config: {
            id: 'hubspot',
            name: 'HubSpot',
            description: 'Marketing, sales, and service platform',
            capabilities: ['webhooks', 'api', 'bulk_sync'],
            authConfig: {
                type: 'oauth',
                scopes: ['contacts', 'content', 'timeline'],
                webhook_events: ['contact.creation', 'deal.propertyChange', 'company.deletion']
            },
            rateLimits: {
                api_calls_per_minute: 200,
                burst_limit: 240
            }
        },
        schema: {
            entities: {
                contact: {
                    id: 'string',
                    email: 'string',
                    firstname: 'string',
                    lastname: 'string',
                    company: 'string'
                },
                deal: {
                    id: 'string',
                    dealname: 'string',
                    amount: 'number',
                    dealstage: 'string'
                }
            }
        }
    },

    'teams': {
        name: 'Microsoft Teams',
        handler: () => require("../providers/teams/TeamsProvider"),
        config: {
            id: 'teams',
            name: 'Microsoft Teams',
            description: 'Microsoft collaboration platform',
            capabilities: ['webhooks', 'api', 'real_time'],
            authConfig: {
                type: 'oauth',
                scopes: ['https://graph.microsoft.com/Chat.Read', 'https://graph.microsoft.com/Team.ReadBasic.All'],
                webhook_events: ['chatMessage', 'channelMessage']
            },
            rateLimits: {
                api_calls_per_minute: 600,
                burst_limit: 720
            }
        },
        schema: {
            entities: {
                message: {
                    id: 'string',
                    body: 'string',
                    from: 'string',
                    createdDateTime: 'datetime'
                },
                team: {
                    id: 'string',
                    displayName: 'string',
                    description: 'string'
                }
            }
        }
    },

    'zoom': {
        name: 'Zoom',
        handler: () => require("../providers/zoom/ZoomProvider"),
        config: {
            id: 'zoom',
            name: 'Zoom',
            description: 'Video conferencing and communication',
            capabilities: ['webhooks', 'api'],
            authConfig: {
                type: 'oauth',
                scopes: ['meeting:read', 'webinar:read', 'recording:read'],
                webhook_events: ['meeting.started', 'meeting.ended', 'recording.completed']
            },
            rateLimits: {
                api_calls_per_minute: 80,
                burst_limit: 100
            }
        },
        schema: {
            entities: {
                meeting: {
                    id: 'string',
                    topic: 'string',
                    start_time: 'datetime',
                    duration: 'number',
                    participants: 'array'
                },
                recording: {
                    id: 'string',
                    meeting_id: 'string',
                    recording_start: 'datetime',
                    file_size: 'number'
                }
            }
        }
    },

    'google-calendar': {
        name: 'Google Calendar',
        handler: () => require("../providers/google-calendar/GoogleCalendarProvider"),
        config: {
            id: 'google-calendar',
            name: 'Google Calendar',
            description: 'Calendar and scheduling',
            capabilities: ['webhooks', 'api'],
            authConfig: {
                type: 'oauth',
                scopes: ['https://www.googleapis.com/auth/calendar.readonly'],
                webhook_events: ['event.created', 'event.updated', 'event.deleted']
            },
            rateLimits: {
                api_calls_per_minute: 1000,
                burst_limit: 1200
            }
        },
        schema: {
            entities: {
                event: {
                    id: 'string',
                    summary: 'string',
                    start: 'datetime',
                    end: 'datetime',
                    attendees: 'array'
                }
            }
        }
    }
};

/**
 * Storage for dynamically registered custom integrations
 * @type {Object.<string, IntegrationProvider>}
 */
const CUSTOM_PROVIDERS = {};

/**
 * Get all providers (built-in + custom)
 * @returns {Object.<string, IntegrationProvider>}
 */
function getAllProviders() {
    return { ...PROVIDERS, ...CUSTOM_PROVIDERS };
}

/**
 * Register a custom integration provider
 * @param {string} id - Unique provider ID
 * @param {string} name - Display name
 * @param {string} description - Provider description
 * @param {string[]} capabilities - Supported capabilities
 * @param {object} authConfig - Authentication configuration
 * @param {object} rateLimits - Rate limiting configuration
 * @param {object} schema - Data schema
 * @param {object} [customHandler] - Custom provider implementation
 * @returns {boolean} Success status
 */
function registerCustomProvider(id, name, description, capabilities, authConfig, rateLimits, schema, customHandler = null) {
    try {
        if (!id || !name || !capabilities || !authConfig) {
            throw new Error('Missing required parameters');
        }

        // Validate ID format
        if (!/^[a-zA-Z0-9_-]+$/.test(id)) {
            throw new Error('Provider ID must contain only alphanumeric characters, hyphens, and underscores');
        }

        // Check for conflicts with built-in providers
        if (PROVIDERS[id]) {
            throw new Error(`Provider ID '${id}' conflicts with built-in provider`);
        }

        CUSTOM_PROVIDERS[id] = {
            name,
            handler: customHandler || (() => require("../providers/custom/CustomProvider")),
            config: {
                id,
                name,
                description,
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
        console.error(`[IntegrationFactory] Failed to register custom provider '${id}':`, error.message);
        return false;
    }
}

/**
 * Unregister a custom provider
 * @param {string} id - Provider ID to remove
 * @returns {boolean} Success status
 */
function unregisterCustomProvider(id) {
    if (CUSTOM_PROVIDERS[id]) {
        delete CUSTOM_PROVIDERS[id];
        console.log(`[IntegrationFactory] Unregistered custom provider: ${id}`);
        return true;
    }
    return false;
}

/**
 * Create integration instance
 * @param {string} provider - Provider ID
 * @param {object} config - Integration configuration
 * @returns {object} Integration instance
 */
function createIntegration(provider, config) {
    const allProviders = getAllProviders();
    const providerConfig = allProviders[provider];
    
    if (!providerConfig) {
        throw new Error(`Unknown integration provider: ${provider}`);
    }

    const handler = providerConfig.handler();
    return new handler(config, providerConfig.config, providerConfig.schema);
}

/**
 * Get provider configuration
 * @param {string} provider - Provider ID
 * @returns {IntegrationConfig|null} Provider configuration
 */
function getProviderConfig(provider) {
    const allProviders = getAllProviders();
    return allProviders[provider]?.config || null;
}

/**
 * Get provider schema
 * @param {string} provider - Provider ID
 * @returns {object|null} Provider schema
 */
function getProviderSchema(provider) {
    const allProviders = getAllProviders();
    return allProviders[provider]?.schema || null;
}

/**
 * Check if provider supports capability
 * @param {string} provider - Provider ID
 * @param {string} capability - Capability to check
 * @returns {boolean} Whether capability is supported
 */
function hasCapability(provider, capability) {
    const config = getProviderConfig(provider);
    return config?.capabilities?.includes(capability) || false;
}

/**
 * Get available providers filtered by capability
 * @param {string} capability - Required capability
 * @returns {string[]} Provider IDs that support the capability
 */
function getProvidersByCapability(capability) {
    const allProviders = getAllProviders();
    return Object.keys(allProviders).filter(id => 
        hasCapability(id, capability)
    );
}

module.exports = {
    PROVIDERS,
    getAllProviders,
    registerCustomProvider,
    unregisterCustomProvider,
    createIntegration,
    getProviderConfig,
    getProviderSchema,
    hasCapability,
    getProvidersByCapability,
    
    // Provider management
    getCustomProviders: () => ({ ...CUSTOM_PROVIDERS }),
    isCustomProvider: (id) => !!CUSTOM_PROVIDERS[id],
    
    // Helper functions
    getSupportedCapabilities: () => ['webhooks', 'api', 'bulk_sync', 'real_time'],
    getBuiltInProviders: () => Object.keys(PROVIDERS),
    getCustomProviderIds: () => Object.keys(CUSTOM_PROVIDERS)
};