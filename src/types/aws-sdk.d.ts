/**
 * Type declarations for AWS SDK modules
 */

declare module 'aws-sdk' {
  export interface AWSConfig {
    region?: string;
    accessKeyId?: string;
    secretAccessKey?: string;
    endpoint?: string;
  }
  
  export class EventBridge {
    constructor(config?: AWSConfig);
    putEvents(params: any): { promise(): Promise<any> };
    describeEventBus(params: any): { promise(): Promise<any> };
    createEventBus(params: any): { promise(): Promise<any> };
    putRule(params: any): { promise(): Promise<any> };
    putTargets(params: any): { promise(): Promise<any> };
  }
  
  export class CloudWatchEvents {
    constructor(config?: AWSConfig);
    putEvents(params: any): { promise(): Promise<any> };
  }
  
  export const config: {
    update(config: AWSConfig): void;
  };
}