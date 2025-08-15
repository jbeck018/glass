// Integration Framework Entry Point

const { IntegrationService } = require('./services/IntegrationService');
const { WebhookService } = require('./services/WebhookService');
const { EventBusService } = require('./services/EventBusService');
const { RateLimitService } = require('./services/RateLimitService');
const { IntegrationFactory } = require('./factory/IntegrationFactory');

// Export main services
module.exports = {
    IntegrationService,
    WebhookService,
    EventBusService,
    RateLimitService,
    IntegrationFactory,
    
    // Export provider classes for registration
    providers: {
        SlackProvider: require('./providers/slack/SlackProvider'),
        SalesforceProvider: require('./providers/salesforce/SalesforceProvider'),
        HubSpotProvider: require('./providers/hubspot/HubSpotProvider'),
        TeamsProvider: require('./providers/teams/TeamsProvider'),
        ZoomProvider: require('./providers/zoom/ZoomProvider'),
        GoogleCalendarProvider: require('./providers/google-calendar/GoogleCalendarProvider'),
        // Additional providers can be registered dynamically
    },
    
    // Workflow definitions for Temporal
    workflows: {
        syncWorkflow: require('./workflows/SyncWorkflow'),
        webhookProcessingWorkflow: require('./workflows/WebhookProcessingWorkflow'),
        bulkDataSyncWorkflow: require('./workflows/BulkDataSyncWorkflow'),
        retryFailedIntegrationsWorkflow: require('./workflows/RetryFailedIntegrationsWorkflow'),
    },
    
    // Activities for Temporal workflows
    activities: {
        integrationActivities: require('./activities/IntegrationActivities'),
        webhookActivities: require('./activities/WebhookActivities'),
        transformationActivities: require('./activities/TransformationActivities'),
    }
};