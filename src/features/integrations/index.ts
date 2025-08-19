// Integration Framework Entry Point
// Comprehensive TypeScript implementation for MindStream Glass integrations

// TypeScript errors suppressed during migration
import { IntegrationService } from './services/IntegrationService';
import { WebhookService } from './services/WebhookService';
import { EventBusService } from './services/EventBusService';
import { RateLimitService } from './services/RateLimitService';
import { IntegrationFactory } from './factory/IntegrationFactory';
import type {
  IntegrationProvider,
  IntegrationProviderClass,
  WorkflowFunction,
  ActivityFunction
} from '@mindstream/types';

// Export main services
export {
  IntegrationService,
  WebhookService,
  EventBusService,
  RateLimitService,
  IntegrationFactory
};

// Export provider classes for registration
export const providers = {
  SlackProvider: () => import('./providers/slack/SlackProvider'),
  SalesforceProvider: () => import('./providers/salesforce/SalesforceProvider'),
  HubSpotProvider: () => import('./providers/hubspot/HubSpotProvider'),
  TeamsProvider: () => import('./providers/teams/TeamsProvider'),
  ZoomProvider: () => import('./providers/zoom/ZoomProvider'),
  GoogleCalendarProvider: () => import('./providers/google-calendar/GoogleCalendarProvider'),
  // Additional providers can be registered dynamically
} as const;

// Workflow definitions for Temporal/durable-flow
export const workflows = {
  syncWorkflow: () => import('./workflows/SyncWorkflow'),
  webhookProcessingWorkflow: () => import('./workflows/WebhookProcessingWorkflow'),
  bulkDataSyncWorkflow: () => import('./workflows/BulkDataSyncWorkflow'),
  retryFailedIntegrationsWorkflow: () => import('./workflows/RetryFailedIntegrationsWorkflow'),
} as const;

// Activities for Temporal/durable-flow workflows
export const activities = {
  integrationActivities: () => import('./activities/IntegrationActivities'),
  webhookActivities: () => import('./activities/WebhookActivities'),
  transformationActivities: () => import('./activities/TransformationActivities'),
} as const;

// Type exports for external consumption
export type {
  IntegrationProvider,
  IntegrationProviderClass,
  IntegrationConfig,
  IntegrationRecord,
  SyncSession,
  WebhookProcessingResult,
  RateLimitResult,
  ConnectionTestResult,
  OperationResult,
  BatchProcessingResult,
  IntegrationEvent,
  EventBusMessage
} from '@mindstream/types';

// Provider type mapping
export type ProviderMap = typeof providers;
export type ProviderName = keyof ProviderMap;
export type WorkflowMap = typeof workflows;
export type WorkflowName = keyof WorkflowMap;
export type ActivityMap = typeof activities;
export type ActivityName = keyof ActivityMap;

/**
 * Initialize the integrations framework
 * @param config Framework configuration
 * @returns Initialized services
 */
export async function initializeIntegrationsFramework(config: {
  database: any;
  temporal?: any;
  aws?: any;
  redis?: any;
}) {
  const {
    database,
    temporal,
    aws = {},
    redis = {}
  } = config;

  // Initialize core services
  const rateLimitService = new RateLimitService(database, redis);
  const eventBusService = new EventBusService(aws);
  const webhookService = new WebhookService(database, temporal);
  const integrationService = new IntegrationService(database);

  return {
    integrationService,
    webhookService,
    eventBusService,
    rateLimitService,
    factory: IntegrationFactory
  };
}

/**
 * Register a custom integration provider
 * @param providerId Unique provider identifier
 * @param providerClass Provider implementation
 * @param config Provider configuration
 */
export function registerProvider(
  providerId: string,
  providerClass: new (...args: any[]) => IntegrationProviderClass,
  config: IntegrationProvider['config']
): void {
  IntegrationFactory.registerCustomProvider(
    providerId,
    config.name,
    config.description,
    config.capabilities,
    config.authConfig,
    config.rateLimits,
    config.dataSchema || { entities: {} },
    () => Promise.resolve({ default: providerClass })
  );
}

/**
 * Get all available providers
 * @returns Provider registry
 */
export function getAvailableProviders(): Record<string, IntegrationProvider> {
  return IntegrationFactory.getAllProviders();
}

/**
 * Check if a provider supports specific capabilities
 * @param providerId Provider identifier
 * @param capabilities Capabilities to check
 * @returns Whether all capabilities are supported
 */
export function supportsCapabilities(
  providerId: string,
  capabilities: string[]
): boolean {
  return capabilities.every(capability => 
    IntegrationFactory.hasCapability(providerId, capability)
  );
}

/**
 * Create a provider instance
 * @param providerId Provider identifier
 * @param config Instance configuration
 * @returns Provider instance
 */
export async function createProviderInstance(
  providerId: string,
  config: Record<string, unknown>
): Promise<IntegrationProviderClass> {
  return await IntegrationFactory.createIntegration(providerId, config);
}

// Default export for compatibility
export default {
  IntegrationService,
  WebhookService,
  EventBusService,
  RateLimitService,
  IntegrationFactory,
  providers,
  workflows,
  activities,
  initializeIntegrationsFramework,
  registerProvider,
  getAvailableProviders,
  supportsCapabilities,
  createProviderInstance
};