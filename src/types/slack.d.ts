/**
 * Type declarations for Slack SDK modules
 */

declare module '@slack/web-api' {
  export interface WebClient {
    conversations: any;
    users: any;
    auth: any;
    chat: any;
    files: any;
    team: any;
  }
  
  export class WebClient {
    constructor(token?: string, options?: any);
  }
}

declare module '@slack/events-api' {
  export interface SlackEventAdapter {
    start(): Promise<void>;
    stop(): Promise<void>;
    on(event: string, listener: (...args: any[]) => void): this;
  }
  
  export function createEventAdapter(signingSecret: string, options?: any): SlackEventAdapter;
}