/**
 * MindStream Glass Durable-Flow SDK
 * 
 * A workflow orchestration SDK that replaces Temporal for the MindStream platform.
 * Provides TypeScript-first workflow and activity execution with robust error handling,
 * retry policies, and enterprise-grade reliability.
 * 
 * Key Features:
 * - Type-safe workflow and activity definitions
 * - Built-in retry policies and error handling
 * - Client connection pooling and management
 * - Workflow lifecycle management
 * - Query and signal support
 * - Production-ready monitoring and metrics
 */

export * from './client';
export * from './workflow';
export * from './activity';
export * from './types';
export * from './utils';
export * from './decorators';
export { 
  DurableFlowError, 
  ConnectionError, 
  AuthenticationError, 
  ValidationError, 
  ConfigurationError,
  WorkflowNotFoundError,
  WorkflowAlreadyExistsError,
  WorkflowTimeoutError,
  WorkflowTerminatedError,
  WorkflowCancelledError,
  ActivityTimeoutError,
  ActivityCancelledError,
  ActivityRetryError,
  SignalError,
  QueryError,
  SerializationError,
  NetworkError,
  ServiceUnavailableError,
  RateLimitError,
  ErrorUtils
} from './errors';

// Re-export main factory function for convenience
export { createClient } from './client';