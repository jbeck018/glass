/**
 * HubSpot Integration Provider
 * Stub implementation for TypeScript compilation
 */

import type { 
  IntegrationProviderClass,
  ConnectionTestResult,
  RecordBatch,
  IntegrationRecord,
  WebhookProcessingResult,
  OperationResult
} from '@mindstream/types';

export default class HubSpotProvider implements IntegrationProviderClass {
  async testConnection(): Promise<ConnectionTestResult> {
    return {
      success: false,
      error: 'HubSpotProvider not yet implemented'
    };
  }

  async fetchChangedRecords(lastSyncTime: number, offset: number, limit: number): Promise<RecordBatch> {
    throw new Error('HubSpotProvider.fetchChangedRecords not yet implemented');
  }

  async fetchAllRecords(offset: number, limit: number): Promise<RecordBatch> {
    throw new Error('HubSpotProvider.fetchAllRecords not yet implemented');
  }

  async processWebhook(payload: unknown, headers: Record<string, string>): Promise<WebhookProcessingResult> {
    return {
      success: false,
      errors: [{
        code: 'NOT_IMPLEMENTED',
        message: 'HubSpotProvider.processWebhook not yet implemented'
      }]
    };
  }

  async createRecord(record: IntegrationRecord, entityType: string): Promise<OperationResult> {
    return {
      success: false,
      error: 'HubSpotProvider.createRecord not yet implemented'
    };
  }

  async updateRecord(record: IntegrationRecord, entityType: string, existingId: string): Promise<OperationResult> {
    return {
      success: false,
      error: 'HubSpotProvider.updateRecord not yet implemented'
    };
  }

  async deleteRecord(id: string, entityType: string): Promise<OperationResult> {
    return {
      success: false,
      error: 'HubSpotProvider.deleteRecord not yet implemented'
    };
  }
}